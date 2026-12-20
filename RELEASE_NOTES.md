# RELEASE NOTES – THE LAST SYSTEM v1.0.0

**Status:** Local Release Package Prepared (Pending Final User Approval — Not Deployed Online)

## What's Included in v1.0.0

### Core Game & Missions
- Full 5-mission 3D campaign with distinct environments, lighting, props, and progressive wave pacing:
  - M1: City Under Attack (`Invasion Leader`, 680 HP)
  - M2: The Awakened Gate / Dungeon (`Arcane Guardian`, 920 HP)
  - M3: The Dark Forest (`Elder Grove Keeper`, 1200 HP)
  - M4: The Hidden Truth / Ancient Sci-Fi Temple (`Sanctum Architect Construct`, 1520 HP)
  - M5: The Ashen Fortress (`Malakor, the Ashen King`, 1950 HP)
- Male Ranger (Rusher melee combos) and Female Ranger (Arcane ranged companion AI) with independent switching, retreat/regen, and combat stat scaling.

### Python Debugging Challenges & Canonical Fragments
- Complete debugging-based Python programs (no writing from scratch) validated by the built-in restricted Python sandbox (`src/python/PythonSandbox.js` — `import`, `open`, dunders, and infinite loops blocked):
  - M1 Voting Eligibility (1 bug) → Fragment 1 – Player Details
  - M2 Multiplication Table (2 bugs) → Fragment 2 – Mission Verification
  - M3 Highest Score Finder (2 bugs, live `stdin` via `list(map(int, input().split()))`) → Fragment 3 – Energy Calculation
  - M4 Missing Number (3 bugs, live `stdin`, general `n = len(numbers) + 1` logic) → Fragment 4 – Portal Shutdown
  - M5 Final Code Assembly (3 bugs across assembled fragments 1–4, awards no 5th fragment)

### Team Persistence & Server-Authoritative RPG Economy
- Team-name-only login/resume (no admin dashboard, no passwords, no access codes).
- Isolated per-team progress, session start/end timestamps & duration tracking, and safe `END SESSION` flush before clearing session cookie.
- Server-authoritative economy preventing forged coins, XP, upgrade points, materials, consumables, equipment tiers, and HP ranks.
- Inventory, equipment evolution, and independent Hero / Female Ranger HP upgrades capped at `400` HP.

### Ending Cinematic & Post-Credit Teaser
- Repeatable Mission 5 ending (works on both first completion and replays without losing saved campaign progress or fragments).
- Full 3D Magic Gate collapse, opacity fade, inward mote pull, scene removal, and collider cleanup.
- Restored Mission 1 city citizen celebration (`cheer`, `clap`, `wave`), credits screen, nighttime lightning scene with autoplay-safe thunder audio, and wall-clock-driven `GAME N CODE 2.0 WILL RETURN SOON` typewriter teaser returning cleanly to the Title Screen.

### Phase 10 Stabilization Highlights
- Fixed missing `import * as THREE from 'three';` in `src/main.js` that had crashed the nighttime lightning post-credit sequence.
- Replaced render-`delta`-clamped post-credit timing with a wall-clock `setInterval` controller so transitions never stall on low-FPS/software WebGL.
- Completely removed the obsolete Hacking System Live Box.
- Mission-scoped enemy/boss preloading, parallel `CityScene` loading, GLB/OBJ/MTL promise caching, and honest stage-based loading indicators.
- Developer Testing / Debug Control Panel (`O` key) strictly gated behind `import.meta.env.DEV` and dead-code eliminated from production builds.

## Verified Results Summary
- **Production Build (`npm run build`):** Exited `0` (`dist/assets/index-o5NP_NI0.js`, `1,422.68 kB`; `dist/assets/index-uCebTukv.css`, `81.00 kB`).
- **Debug Isolation Check:** Confirmed `debug-mission-bar`, `debug-test-complete`, `debug-test-clear-wave`, `debug-test-post-credit`, and `KeyO` are absent from the production bundle.
- **Live Browser Verification:** Team login, `O`-key toggle (dev mode), `I`/`ESC` shortcuts, Missions 1–5 environments/waves/bosses, M1–M4 live Python debugging challenges (`3/3` each), M1→M5 portal transitions, and the fixed post-credit typewriter teaser verified with `0` console errors and `0` failed network requests.
- **Automated Suites:** Team Login/Sessions (`7/7`), Economy Integrity (`14/14`), Python Challenges & Security, M5 Replay & Loading Cache, Final Ending, Combat Integration, and Companion AI all passed.

## Phase 13 – Dual Platform Infrastructure Preparation
- Added `VITE_API_BASE_URL` optional override in `src/team/TeamApiClient.js` (defaults to relative `/api/*`).
- Hardened `server/index.mjs` for hosted deployments: graceful `SIGTERM`/`SIGINT` shutdown, per-IP rate limiting (`enter`, `challenge`, general API), `COOKIE_SECURE` parity on `clearSessionCookie()`, and sanitized error logging.
- Added separated config templates (`.env.development.example`, `.env.production.example`, `server/.env.production.example`), backend `Dockerfile`, `vercel.json.example`, and `WEB_DEPLOYMENT_GUIDE.md`.
- Windows package `release\THE_LAST_SYSTEM_v1.0.0_Windows\` preserved untouched (runs strictly locally).
- **No deployment, push, or public hosting was performed.**

## Known Limitations
- **Vite bundle-size advisory:** Main JS chunk exceeds `500 kB` (`1.42 MB` minified / `371.7 kB` gzip); non-blocking.
- **Software WebGL load times:** Cold `M2 → M3` Dark Forest loading took `~26 s` on headless software WebGL; hardware GPUs load significantly faster.
- **Post-credit thunder audio:** Depends on browser autoplay policies (visual lightning always plays cleanly).
- **Minor visual polish:** M5 spawn arrival wisps briefly fill the lower foreground camera right at spawn; stale offline backend error text in `src/main.js` still mentions "Admin Dashboard sync" when the backend is completely unreachable.
- **Node.js requirement:** The packaged Windows local release requires Node.js 20 LTS or newer on the target machine to run the local API and static server.
