import { Pool } from '@neondatabase/serverless';

const TRANSIENT_PG_CODES = new Set([
  '08000', // connection_exception
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  '53300', // too_many_connections
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now (e.g. Neon scale-to-zero waking up)
  '40001', // serialization_failure
  '40P01', // deadlock_detected
]);

const TRANSIENT_NODE_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  'ENETUNREACH',
  'EAI_AGAIN',
]);

let _sharedPool = null;
let _sharedPoolUrl = null;
const _poolsWithErrorListener = new WeakSet();

function attachSafePoolErrorListener(pool) {
  if (!pool || typeof pool.on !== 'function' || _poolsWithErrorListener.has(pool)) {
    return;
  }
  _poolsWithErrorListener.add(pool);
  pool.on('error', (err) => {
    // Log strictly a safe error code — never log URLs, credentials, tokens, SQL, or raw messages.
    const rawCode = typeof err?.code === 'string' ? err.code : '';
    const safeCode = /^[A-Z0-9_]{2,24}$/i.test(rawCode) ? rawCode.toUpperCase() : 'POOL_ERROR';
    console.error('[pg-pool] Idle client error:', safeCode);
  });
}

function getOrCreateSharedPool(connectionString) {
  if (_sharedPool && _sharedPoolUrl === connectionString) {
    return _sharedPool;
  }
  _sharedPool = new Pool({
    connectionString,
    // Keep per-lambda pool tiny when paired with Neon's pooled `-pooler` endpoint.
    max: 2,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 8000,
  });
  attachSafePoolErrorListener(_sharedPool);
  _sharedPoolUrl = connectionString;
  return _sharedPool;
}

function isTransientDbError(err) {
  if (!err) return false;
  if (TRANSIENT_PG_CODES.has(err.code) || TRANSIENT_NODE_CODES.has(err.code)) {
    return true;
  }
  const msg = String(err.message || '').toLowerCase();
  return (
    msg.includes('connection terminated') ||
    msg.includes('connection timeout') ||
    msg.includes('socket hang up') ||
    msg.includes('fetch failed') ||
    msg.includes('network error') ||
    msg.includes('websocket')
  );
}

/**
 * Neon PostgreSQL storage adapter for production serverless deployments.
 *
 * Guarantees:
 * - Zero filesystem access (never reads/creates/touches server/data/teams-db.json).
 * - Strictly parameterized SQL queries ($1, $2, ...).
 * - Stores ONLY SHA-256 token hashes in `sessions` (never raw cookie tokens).
 * - Row-level locking (`SELECT ... FOR UPDATE`) inside explicit BEGIN/COMMIT transactions
 *   prevents lost updates, duplicate rewards, and double-spending under concurrent requests.
 * - Never falls back to JSON if the database is unreachable.
 */
export function createPostgresStore({
  connectionString = String(process.env.DATABASE_URL || '').trim(),
  pool = null,
  rateLimitEnabled = process.env.RATE_LIMIT_ENABLED !== '0',
} = {}) {
  if (!pool && !connectionString) {
    throw new Error(
      'PostgreSQL storage mode requires DATABASE_URL (pooled Neon connection string).'
    );
  }

  const dbPool = pool || getOrCreateSharedPool(connectionString);
  attachSafePoolErrorListener(dbPool);

  return {
    mode: 'postgres',

    async initialize() {
      // Serverless-safe: do NOT run filesystem setup or global interrupted-session sweeps.
      // Migrations are executed explicitly via server/db/migrations/001_initial.sql.
    },

    async close() {
      if (pool) {
        if (typeof pool.end === 'function') await pool.end();
        return;
      }
      if (_sharedPool) {
        const p = _sharedPool;
        _sharedPool = null;
        _sharedPoolUrl = null;
        await p.end();
      }
    },

    async checkRateLimit(bucketKey, maxRequests, windowMs, now = Date.now()) {
      if (!rateLimitEnabled) return { ok: true };
      const windowSec = Math.max(1, windowMs / 1000);
      const res = await dbPool.query(
        `INSERT INTO rate_limits (bucket_key, window_start, request_count)
         VALUES ($1, to_timestamp($2 / 1000.0), 1)
         ON CONFLICT (bucket_key) DO UPDATE SET
           window_start = CASE
             WHEN EXTRACT(EPOCH FROM (to_timestamp($2 / 1000.0) - rate_limits.window_start)) >= $3
               THEN to_timestamp($2 / 1000.0)
             ELSE rate_limits.window_start
           END,
           request_count = CASE
             WHEN EXTRACT(EPOCH FROM (to_timestamp($2 / 1000.0) - rate_limits.window_start)) >= $3
               THEN 1
             ELSE rate_limits.request_count + 1
           END
         RETURNING request_count, EXTRACT(EPOCH FROM window_start) * 1000.0 AS window_start_ms`,
        [bucketKey, now, windowSec]
      );
      const row = res.rows[0];
      const count = Number(row?.request_count || 1);
      const startMs = Number(row?.window_start_ms ?? now);
      if (count > maxRequests) {
        return {
          ok: false,
          retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - startMs)) / 1000)),
        };
      }
      return { ok: true };
    },

    async getSession(tokenHash, now = Date.now()) {
      const res = await dbPool.query(
        `SELECT s.token_hash, s.team_id, s.session_id,
                EXTRACT(EPOCH FROM s.expires_at) * 1000.0 AS expires_at_ms
         FROM sessions s
         INNER JOIN teams t ON t.team_id = s.team_id
         WHERE s.token_hash = $1
           AND s.status = 'active'
           AND s.expires_at > to_timestamp($2 / 1000.0)`,
        [tokenHash, now]
      );
      if (!res.rows || res.rows.length === 0) return null;
      const row = res.rows[0];
      return {
        tokenHash: row.token_hash,
        teamId: row.team_id,
        sessionId: row.session_id,
        expiresAt: Number(row.expires_at_ms),
      };
    },

    async enterTeam({
      teamNameKey,
      now,
      sessionTtlMs,
      tokenHash,
      createTeam,
      onExistingTeam,
      startSession,
    }) {
      const client = await dbPool.connect();
      try {
        await client.query('BEGIN');

        // Race-safe team creation: unique constraint on team_name_key guarantees no duplicates.
        const candidate = createTeam();
        const ins = await client.query(
          `INSERT INTO teams (team_id, team_name, team_name_key, data, created_at, updated_at)
           VALUES ($1, $2, $3, $4::jsonb, to_timestamp($5 / 1000.0), to_timestamp($5 / 1000.0))
           ON CONFLICT (team_name_key) DO NOTHING
           RETURNING team_id`,
          [candidate.teamId, candidate.teamName, teamNameKey, JSON.stringify(candidate), now]
        );
        const isNewTeam = ins.rows.length > 0;

        // Acquire row-level lock on the authoritative team row.
        const sel = await client.query(
          `SELECT team_id, data
           FROM teams
           WHERE team_name_key = $1
           FOR UPDATE`,
          [teamNameKey]
        );
        if (!sel.rows || sel.rows.length === 0) {
          throw new Error('TEAM_LOCK_FAILED');
        }
        const row = sel.rows[0];
        const team = typeof row.data === 'string' ? JSON.parse(row.data) : row.data;

        if (!isNewTeam) {
          onExistingTeam(team);
        }

        const { currentSession, previousSession } = startSession(team);

        // Interrupt ONLY this team's previous active session(s) — never touch other teams.
        await client.query(
          `UPDATE sessions
           SET status = 'interrupted', last_activity_at = to_timestamp($2 / 1000.0)
           WHERE team_id = $1 AND status = 'active'`,
          [team.teamId, now]
        );

        await client.query(
          `INSERT INTO sessions (token_hash, team_id, session_id, status, created_at, last_activity_at, expires_at)
           VALUES ($1, $2, $3, 'active', to_timestamp($4 / 1000.0), to_timestamp($4 / 1000.0), to_timestamp($5 / 1000.0))`,
          [tokenHash, team.teamId, currentSession.sessionId, now, now + sessionTtlMs]
        );

        await client.query(
          `UPDATE teams
           SET data = $1::jsonb, updated_at = to_timestamp($2 / 1000.0)
           WHERE team_id = $3`,
          [JSON.stringify(team), now, team.teamId]
        );

        await client.query('COMMIT');
        return { team, isNewTeam, currentSession, previousSession };
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Ignore rollback failure on broken socket.
        }
        throw err;
      } finally {
        client.release();
      }
    },

    async withTeamTransaction(teamId, fn, { requireActiveSessionTokenHash = null, now = Date.now() } = {}) {
      const client = await dbPool.connect();
      try {
        await client.query('BEGIN');
        // Lock ordering strictly preserved: teams FIRST, then sessions.
        const sel = await client.query(
          `SELECT team_id, data
           FROM teams
           WHERE team_id = $1
           FOR UPDATE`,
          [teamId]
        );
        if (!sel.rows || sel.rows.length === 0) {
          await client.query('ROLLBACK');
          return { found: false, reason: 'TEAM_NOT_FOUND', result: undefined };
        }

        // Revalidate session INSIDE the transaction after acquiring the team row lock.
        if (requireActiveSessionTokenHash) {
          const sessCheck = await client.query(
            `SELECT 1
             FROM sessions
             WHERE token_hash = $1
               AND team_id = $2
               AND status = 'active'
               AND expires_at > to_timestamp($3 / 1000.0)
             LIMIT 1`,
            [requireActiveSessionTokenHash, teamId, now]
          );
          if (!sessCheck.rows || sessCheck.rows.length === 0) {
            await client.query('ROLLBACK');
            return { found: false, reason: 'SESSION_INVALID', result: undefined };
          }
        }

        const raw = sel.rows[0].data;
        const team = typeof raw === 'string' ? JSON.parse(raw) : raw;

        let dirty = false;
        let touchedToken = null;
        let touchedAtMs = null;
        let endedTokenHash = null;
        let interruptedTokenHash = null;

        const tx = {
          markDirty() {
            dirty = true;
          },
          touchSession(tokenHash, atMs) {
            dirty = true;
            touchedToken = tokenHash;
            touchedAtMs = atMs;
          },
          endSession(tokenHash, atMs) {
            dirty = true;
            endedTokenHash = tokenHash;
            touchedAtMs = atMs;
          },
          interruptSession(tokenHash, atMs) {
            dirty = true;
            interruptedTokenHash = tokenHash;
            touchedAtMs = atMs;
          },
        };

        const result = await fn(team, tx);

        if (dirty) {
          await client.query(
            `UPDATE teams
             SET data = $1::jsonb, updated_at = NOW()
             WHERE team_id = $2`,
            [JSON.stringify(team), teamId]
          );
        }
        if (endedTokenHash) {
          await client.query(
            `UPDATE sessions
             SET status = 'ended', last_activity_at = to_timestamp($2 / 1000.0)
             WHERE token_hash = $1 AND status = 'active'`,
            [endedTokenHash, touchedAtMs ?? Date.now()]
          );
        } else if (interruptedTokenHash) {
          await client.query(
            `UPDATE sessions
             SET status = 'interrupted', last_activity_at = to_timestamp($2 / 1000.0)
             WHERE token_hash = $1 AND status = 'active'`,
            [interruptedTokenHash, touchedAtMs ?? Date.now()]
          );
        } else if (touchedToken) {
          await client.query(
            `UPDATE sessions
             SET last_activity_at = to_timestamp($2 / 1000.0)
             WHERE token_hash = $1 AND status = 'active'`,
            [touchedToken, touchedAtMs ?? Date.now()]
          );
        }

        await client.query('COMMIT');
        return { found: true, result };
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Ignore rollback failure on broken socket.
        }
        throw err;
      } finally {
        client.release();
      }
    },

    isTransientError: isTransientDbError,
  };
}
