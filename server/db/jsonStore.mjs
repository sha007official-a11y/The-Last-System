import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DB_PATH = path.resolve(__dirname, '..', 'data', 'teams-db.json');

function deepCloneJson(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function createEmptyDb() {
  return { version: 2, teams: {} };
}

/**
 * Local JSON file storage adapter (default for local dev & Windows release).
 * Preserves existing v1 -> v2 migration, atomic temp-file-and-rename persistence,
 * startup interrupted-session sweep, and process-local session/rate-limit Maps.
 */
export function createJsonStore({
  dbPath = process.env.TEAMS_DB_PATH
    ? path.resolve(process.env.TEAMS_DB_PATH)
    : DEFAULT_DB_PATH,
  rateLimitEnabled = process.env.RATE_LIMIT_ENABLED !== '0',
  ensureTeamDefaults = null,
} = {}) {
  const activeTokens = new Map();
  const rateBuckets = new Map();
  let db = createEmptyDb();
  let initialized = false;
  // Async mutex serializes concurrent team transactions inside this single process.
  let txChain = Promise.resolve();

  function runExclusive(fn) {
    const next = txChain.then(fn, fn);
    txChain = next.catch(() => {});
    return next;
  }

  function ensureDbDir() {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  function saveDb(nextDb) {
    ensureDbDir();
    const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextDb, null, 2), 'utf8');
    fs.renameSync(tmpPath, dbPath);
  }

  function migrateDbIfNeeded(rawText, parsed) {
    const teams = parsed.teams || {};
    let needsMigration = Number(parsed.version || 1) < 2;
    for (const team of Object.values(teams)) {
      if (!team || typeof team !== 'object') continue;
      if (Object.prototype.hasOwnProperty.call(team, 'codeHash') || !Array.isArray(team.sessions)) {
        needsMigration = true;
        break;
      }
    }
    if (!needsMigration) {
      return { db: parsed, migrated: false, backupPath: null };
    }

    ensureDbDir();
    const backupPath = `${dbPath}.v1-backup-${Date.now()}.json`;
    fs.writeFileSync(backupPath, rawText, 'utf8');

    let migratedTeamsCount = 0;
    for (const [teamId, team] of Object.entries(teams)) {
      if (!team || typeof team !== 'object') continue;
      if (!team.teamId) team.teamId = teamId;
      if (!team.teamNameKey && typeof team.teamName === 'string') {
        team.teamNameKey = team.teamName.trim().replace(/\s+/g, ' ').toLowerCase();
      }
      if (Object.prototype.hasOwnProperty.call(team, 'codeHash')) {
        delete team.codeHash;
      }
      if (!Array.isArray(team.sessions)) {
        team.sessions = [];
      }
      if (typeof ensureTeamDefaults === 'function') {
        ensureTeamDefaults(team);
      }
      migratedTeamsCount += 1;
    }

    const migratedDb = { version: 2, migratedAt: Date.now(), teams };
    saveDb(migratedDb);
    console.log(
      `[THE LAST SYSTEM API] Migrated ${migratedTeamsCount} existing team(s) to v2 team-name-only schema. Backup: ${backupPath}`
    );
    return { db: migratedDb, migrated: true, backupPath };
  }

  function loadDb() {
    try {
      if (!fs.existsSync(dbPath)) return createEmptyDb();
      const raw = fs.readFileSync(dbPath, 'utf8');
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || typeof parsed.teams !== 'object') {
        return createEmptyDb();
      }
      return migrateDbIfNeeded(raw, parsed).db;
    } catch (err) {
      console.error('[server] Failed to read teams DB:', err?.message || err);
      return createEmptyDb();
    }
  }

  function findTeamByNameKey(teamNameKey) {
    for (const team of Object.values(db.teams)) {
      if (team.teamNameKey === teamNameKey) return team;
    }
    return null;
  }

  return {
    mode: 'json',
    dbPath,

    async initialize() {
      if (initialized) return;
      db = loadDb();

      // Single-process startup sweep: any session left 'active' from a previous crash/restart
      // becomes 'interrupted' without fabricating endedAt/durationMs.
      let startupInterruptedCount = 0;
      for (const team of Object.values(db.teams)) {
        if (!Array.isArray(team.sessions)) continue;
        for (const s of team.sessions) {
          if (s && s.status === 'active') {
            s.status = 'interrupted';
            s.endedAt = null;
            s.durationMs = null;
            startupInterruptedCount += 1;
          }
        }
      }
      if (startupInterruptedCount > 0) {
        saveDb(db);
        console.log(
          `[THE LAST SYSTEM API] Marked ${startupInterruptedCount} unconfirmed prior session(s) as interrupted.`
        );
      }
      initialized = true;
    },

    async close() {
      // No external sockets to close in JSON mode.
    },

    async checkRateLimit(bucketKey, maxRequests, windowMs, now = Date.now()) {
      if (!rateLimitEnabled) return { ok: true };
      let entry = rateBuckets.get(bucketKey);
      if (!entry || now - entry.startMs >= windowMs) {
        entry = { startMs: now, count: 1 };
        rateBuckets.set(bucketKey, entry);
        if (rateBuckets.size > 5000) {
          for (const [k, v] of rateBuckets.entries()) {
            if (now - v.startMs >= windowMs) rateBuckets.delete(k);
          }
        }
        return { ok: true };
      }
      entry.count += 1;
      if (entry.count > maxRequests) {
        return {
          ok: false,
          retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - entry.startMs)) / 1000)),
        };
      }
      return { ok: true };
    },

    async getSession(tokenHash, now = Date.now()) {
      const rec = activeTokens.get(tokenHash);
      if (!rec) return null;
      if (now > rec.expiresAt) {
        activeTokens.delete(tokenHash);
        return null;
      }
      if (!db.teams[rec.teamId]) {
        activeTokens.delete(tokenHash);
        return null;
      }
      return {
        tokenHash,
        teamId: rec.teamId,
        sessionId: rec.sessionId,
        expiresAt: rec.expiresAt,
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
      return runExclusive(async () => {
        let team = findTeamByNameKey(teamNameKey);
        let isNewTeam = false;
        const snapshot = team ? deepCloneJson(team) : null;

        try {
          if (!team) {
            isNewTeam = true;
            team = createTeam();
            db.teams[team.teamId] = team;
          } else {
            onExistingTeam(team);
          }

          const { currentSession, previousSession } = startSession(team);
          saveDb(db);

          // Invalidate any prior active in-memory token for this same team only.
          for (const [k, v] of activeTokens.entries()) {
            if (v.teamId === team.teamId) {
              activeTokens.delete(k);
            }
          }
          activeTokens.set(tokenHash, {
            teamId: team.teamId,
            sessionId: currentSession.sessionId,
            createdAt: now,
            expiresAt: now + sessionTtlMs,
          });

          return { team, isNewTeam, currentSession, previousSession };
        } catch (err) {
          if (isNewTeam && team?.teamId) {
            delete db.teams[team.teamId];
          } else if (snapshot && team?.teamId) {
            db.teams[team.teamId] = snapshot;
          }
          throw err;
        }
      });
    },

    async withTeamTransaction(teamId, fn, { requireActiveSessionTokenHash = null, now = Date.now() } = {}) {
      return runExclusive(async () => {
        const team = db.teams[teamId];
        if (!team) return { found: false, reason: 'TEAM_NOT_FOUND', result: undefined };

        if (requireActiveSessionTokenHash) {
          const rec = activeTokens.get(requireActiveSessionTokenHash);
          if (!rec || rec.teamId !== teamId || now > rec.expiresAt) {
            if (rec && now > rec.expiresAt) {
              activeTokens.delete(requireActiveSessionTokenHash);
            }
            return { found: false, reason: 'SESSION_INVALID', result: undefined };
          }
        }

        const snapshot = deepCloneJson(team);
        let dirty = false;
        let endedTokenHash = null;
        let interruptedTokenHash = null;

        const tx = {
          markDirty() {
            dirty = true;
          },
          touchSession(_tokenHash, _atMs) {
            dirty = true;
          },
          endSession(tokenHash) {
            endedTokenHash = tokenHash;
            dirty = true;
          },
          interruptSession(tokenHash) {
            interruptedTokenHash = tokenHash;
            dirty = true;
          },
        };

        try {
          const result = await fn(team, tx);
          if (dirty) {
            saveDb(db);
          }
          if (endedTokenHash) {
            activeTokens.delete(endedTokenHash);
          }
          if (interruptedTokenHash) {
            activeTokens.delete(interruptedTokenHash);
          }
          return { found: true, result };
        } catch (err) {
          db.teams[teamId] = snapshot;
          throw err;
        }
      });
    },

    isTransientError() {
      return false;
    },
  };
}
