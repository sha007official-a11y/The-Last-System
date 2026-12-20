# SETUP GUIDE – THE LAST SYSTEM (Windows)

## Prerequisites

- **Operating System:** Windows 10 or Windows 11 (64-bit)
- **Runtime:** [Node.js](https://nodejs.org/) **20 LTS or newer** (verified on Node.js `v24.15.0`)
- **Browser:** Modern Chromium-based browser (Chrome, Edge) or Firefox with **WebGL2 / hardware acceleration** enabled
- **External Services:** None required (no Python install, no SQL database, no API keys needed)

---

## Option A: Running the Packaged Windows Local Release (Recommended for Players)

Location: `release\THE_LAST_SYSTEM_v1.0.0_Windows\`

1. Copy the entire `THE_LAST_SYSTEM_v1.0.0_Windows` folder to any location on the Windows computer.
2. Double-click **`START_THE_LAST_SYSTEM.bat`**.
   - Checks that Node.js is installed.
   - Starts the local backend API (`server/index.mjs` on `http://127.0.0.1:8787`).
   - Starts the zero-dependency static server & `/api` proxy (`release-server.mjs` on `http://127.0.0.1:4173`).
   - Opens your default browser to `http://127.0.0.1:4173/`.
3. **Stopping the game:** Press `Ctrl+C` in the launcher terminal window or close the window. Both frontend and backend shut down cleanly.

No `npm install` or `node_modules` folder is needed for the packaged release.

### Optional Configuration (`.env`)

Copy `.env.example` to `.env` inside the release folder to customize ports or database location:

| Variable | Default | Purpose |
| --- | --- | --- |
| `RELEASE_HOST` | `127.0.0.1` | Host interface for the packaged frontend (`0.0.0.0` for LAN access) |
| `RELEASE_PORT` | `4173` | Port for the packaged frontend |
| `HOST` | `127.0.0.1` | Backend loopback binding (keep on `127.0.0.1`; proxied via `/api`) |
| `API_PORT` | `8787` | Backend API port |
| `TEAMS_DB_PATH` | `./server/data/teams-db.json` | Custom JSON file path for saved team progress |
| `SESSION_SECRET` | Auto-generated | Optional HMAC session signing secret |
| `SESSION_TTL_MS` | `86400000` | Team session TTL in milliseconds (24 hours) |
| `ALLOWED_ORIGIN` | Empty | Extra allowed origins (comma-separated) for reverse proxies |
| `COOKIE_SECURE` | `0` | Set to `1` only when serving behind HTTPS |

---

## Option B: Running From Source (Developers)

1. Open PowerShell in the project folder (`C:\Code Warriors`).
2. Install dependencies:
   ```powershell
   npm install
   ```
3. Start development mode (auto-starts backend API on port `8787`):
   ```powershell
   npm run dev
   ```
   Open `http://127.0.0.1:5173/`.
4. **LAN Mode (optional):**
   ```powershell
   npm run dev:lan
   ```
   or for production preview on LAN:
   ```powershell
   npm run build
   npm run preview:lan
   ```
5. **Developer Testing / Debug Control Panel (dev mode only):**
   - Press **`O`** during dev gameplay to toggle the debug panel (hidden by default; also auto-opens with `?debugMissionTest=1`).
   - Completely removed from `npm run build` production bundles.

## Data Persistence & Backup

- Team progress, session timings, fragments, inventory, equipment, and RPG upgrades are persisted automatically to `server/data/teams-db.json`.
- To back up player progress, copy `server/data/teams-db.json` while the server is stopped.
- To start completely fresh with zero saved teams, stop the server and remove `server/data/teams-db.json` (it is recreated automatically on next launch).

## Configuration Separation

- **Local Development:** `.env.development.example` (uses Vite's `/api` proxy on `127.0.0.1:5173` → `127.0.0.1:8787`).
- **Windows Local Release:** `release\THE_LAST_SYSTEM_v1.0.0_Windows\.env.example` (completely local; never connects to any public backend).
- **Public Web Deployment (prepared, NOT deployed):** `.env.production.example` (frontend), `server/.env.production.example` (backend), `Dockerfile`, `vercel.json.example`, and [WEB_DEPLOYMENT_GUIDE.md](WEB_DEPLOYMENT_GUIDE.md).

## Troubleshooting

- **Node.js not found:** Install Node.js 20 LTS or newer and reopen the terminal/launcher.
- **Port already in use (`4173` or `8787`):** Close any previous server window or set `RELEASE_PORT` / `API_PORT` in `.env`.
- **Slow 3D loading or low FPS:** Enable Hardware Acceleration in browser settings so WebGL uses the GPU instead of software rendering.
- **Team Login shows backend offline / 502:** Make sure you started via `START_THE_LAST_SYSTEM.bat` (release) or `npm run dev` (source) rather than opening `index.html` directly from disk.
