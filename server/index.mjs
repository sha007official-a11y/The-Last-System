import http from 'node:http';
import { createApp, ensureTeamDefaults } from './app.mjs';
import { createStore } from './db/createStore.mjs';

const PORT = Number(process.env.API_PORT || process.env.PORT || 8787);
// Keep backend bound to loopback by default; Vite proxies /api for LAN clients.
const HOST = process.env.HOST || '127.0.0.1';

const store = createStore({ ensureTeamDefaults });
await store.initialize();

const app = createApp({ store, isServerless: false, hostBinding: HOST });
const server = http.createServer(app.handleRequest);

server.listen(PORT, HOST, () => {
  console.log(`[THE LAST SYSTEM API] Listening on http://${HOST}:${PORT}`);
  console.log(`[THE LAST SYSTEM API] Storage mode: ${store.mode}`);
  if (store.mode === 'json' && store.dbPath) {
    console.log(`[THE LAST SYSTEM API] Database file: ${store.dbPath}`);
  }
});

let _isShuttingDown = false;
async function gracefulShutdown(signal) {
  if (_isShuttingDown) return;
  _isShuttingDown = true;
  console.log(`[THE LAST SYSTEM API] Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    try {
      await store.close();
    } finally {
      process.exit(0);
    }
  });
  setTimeout(() => process.exit(0), 5000).unref();
}

process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.once('SIGINT', () => gracefulShutdown('SIGINT'));
