import { createApp } from '../server/app.mjs';
import { createPostgresStore } from '../server/db/postgresStore.mjs';

// Cached across warm Vercel serverless invocations (never starts an HTTP server or reads disk).
let _cachedApp = null;

function getServerlessApp() {
  if (_cachedApp) return _cachedApp;

  const requestedBackend = String(process.env.DATA_BACKEND || '').trim().toLowerCase();
  if (requestedBackend && requestedBackend !== 'postgres' && requestedBackend !== 'postgresql') {
    throw new Error(`Invalid DATA_BACKEND "${requestedBackend}" for Vercel serverless mode.`);
  }
  const databaseUrl = String(process.env.DATABASE_URL || '').trim();
  const sessionSecret = String(process.env.SESSION_SECRET || '').trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not configured.');
  }
  if (!sessionSecret) {
    throw new Error('SESSION_SECRET is not configured.');
  }

  const store = createPostgresStore({
    connectionString: databaseUrl,
    rateLimitEnabled: process.env.RATE_LIMIT_ENABLED !== '0',
  });

  _cachedApp = createApp({
    store,
    env: process.env,
    isServerless: true,
    hostBinding: 'serverless',
  });
  return _cachedApp;
}

export default async function handler(req, res) {
  try {
    const app = getServerlessApp();
    return await app.handleRequest(req, res);
  } catch (err) {
    console.error('[api/index] Initialization error:', err?.message || 'Unknown error');
    res.writeHead(500, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(
      JSON.stringify({
        error: 'Server configuration error.',
        code: 'SERVER_NOT_CONFIGURED',
      })
    );
  }
}
