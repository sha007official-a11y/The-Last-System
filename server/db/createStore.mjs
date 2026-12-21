import { createJsonStore } from './jsonStore.mjs';
import { createPostgresStore } from './postgresStore.mjs';

/**
 * Selects the authoritative storage backend explicitly.
 *
 * - Default (no DATABASE_URL and DATA_BACKEND unset or 'json'): JSON file mode
 *   (preserves existing local development and Windows release behavior).
 * - PostgreSQL mode: selected when DATA_BACKEND='postgres' OR DATABASE_URL is set.
 *   Never falls back to JSON if PostgreSQL configuration is invalid or unreachable.
 */
export function resolveStorageMode(env = process.env) {
  const requested = String(env.DATA_BACKEND || '').trim().toLowerCase();
  if (requested === 'postgres' || requested === 'postgresql') return 'postgres';
  if (requested === 'json') return 'json';
  if (requested) {
    throw new Error(`Unsupported DATA_BACKEND "${requested}". Expected "json" or "postgres".`);
  }
  return String(env.DATABASE_URL || '').trim() ? 'postgres' : 'json';
}

export function createStore({ env = process.env, ensureTeamDefaults = null, postgresPool = null } = {}) {
  const mode = resolveStorageMode(env);
  if (mode === 'postgres') {
    const connectionString = String(env.DATABASE_URL || '').trim();
    if (!postgresPool && !connectionString) {
      throw new Error(
        'DATA_BACKEND=postgres requires DATABASE_URL. Refusing to fall back to JSON storage.'
      );
    }
    return createPostgresStore({
      connectionString,
      pool: postgresPool,
      rateLimitEnabled: env.RATE_LIMIT_ENABLED !== '0',
    });
  }
  return createJsonStore({
    dbPath: env.TEAMS_DB_PATH || undefined,
    rateLimitEnabled: env.RATE_LIMIT_ENABLED !== '0',
    ensureTeamDefaults,
  });
}
