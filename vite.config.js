import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_TARGET = process.env.VITE_API_TARGET || 'http://127.0.0.1:8787';
const IS_DEFAULT_LOCAL_API = API_TARGET === 'http://127.0.0.1:8787';

async function isApiHealthy(url) {
  try {
    const res = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(400) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Vite dev/preview plugin that automatically starts `server/index.mjs` when running
 * against the default local API target and port 8787 is not already listening.
 * Prevents 502 Bad Gateway errors when running `npm run dev` alone while still
 * allowing a separately started `npm run server` process to be reused cleanly.
 */
function autoStartTeamApiPlugin() {
  let child = null;

  const ensureBackendRunning = async () => {
    if (!IS_DEFAULT_LOCAL_API || child) return;
    if (await isApiHealthy(API_TARGET)) return;

    child = spawn(process.execPath, [path.join(__dirname, 'server', 'index.mjs')], {
      cwd: __dirname,
      stdio: 'inherit',
      env: { ...process.env },
    });

    const cleanup = () => {
      if (child && !child.killed) {
        child.kill();
      }
      child = null;
    };

    child.on('exit', () => {
      child = null;
    });
    process.once('exit', cleanup);

    // Wait briefly so the very first /api/team/enter request doesn't race startup
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline) {
      if (await isApiHealthy(API_TARGET)) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    return cleanup;
  };

  return {
    name: 'the-last-system-auto-team-api',
    async configureServer(server) {
      const cleanup = await ensureBackendRunning();
      if (cleanup) server.httpServer?.once('close', cleanup);
    },
    async configurePreviewServer(server) {
      const cleanup = await ensureBackendRunning();
      if (cleanup) server.httpServer?.once('close', cleanup);
    },
  };
}

export default defineConfig({
  plugins: [autoStartTeamApiPlugin()],
  server: {
    host: process.env.VITE_HOST || '127.0.0.1',
    port: Number(process.env.VITE_PORT || 5173),
    proxy: {
      '/api': {
        target: API_TARGET,
        // Keep browser Host header so backend CSRF origin validation matches localhost & LAN IPs accurately.
        changeOrigin: false,
      },
    },
  },
  preview: {
    host: process.env.VITE_HOST || '127.0.0.1',
    port: Number(process.env.VITE_PORT || 4173),
    allowedHosts: [
      'character-officials-experienced-files.trycloudflare.com',
      'identical-saturday-born-pressing.trycloudflare.com',
      'obtain-details-tonight-bios.trycloudflare.com',
    ],
    proxy: {
      '/api': {
        target: API_TARGET,
        changeOrigin: false,
      },
    },
  },
});
