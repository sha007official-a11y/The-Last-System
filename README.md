# THE LAST SYSTEM

**THE LAST SYSTEM** is a 3D dark-fantasy action-RPG and Python debugging adventure built with **Three.js**, **Vite**, and a lightweight **Node.js** server-authoritative backend.

Fight alongside the Female Ranger across five escalating missions, defeat each sector's boss, debug real Python programs to earn four canonical code fragments, and assemble them in the Royal Fortress to shut down the dimensional breach and save the city.

## Highlights

- **5 Hand-Crafted 3D Mission Environments:** City Under Attack (M1), Awakened Dungeon (M2), The Dark Forest (M3), Ancient Sci-Fi Temple (M4), and The Ashen Fortress (M5).
- **Real-Time Action Combat & Companion AI:** Male Ranger (Rusher melee combos, heavy attacks) & Female Ranger (Arcane ranged support, autonomous AI, retreat & recovery, character switching).
- **5 Boss Encounters:** Invasion Leader, Arcane Guardian, Elder Grove Keeper, Sanctum Architect Construct, and Malakor, the Ashen King (all with Phase II enraged transitions).
- **Python Debugging Gate System:** Each mission unlocks its exit portal after repairing 1–3 simple intentional bugs in a complete Python program executed inside a restricted server-side/client-side sandbox (with visible and hidden test cases).
- **Server-Authoritative RPG Economy & Team Sessions:** Team-name-only login/resume with isolated per-team progress, session timings, coins, XP, upgrade points, materials, consumables, equipment evolution, and independent Hero / Female Ranger HP upgrades (capped at `400` HP).
- **Repeatable Cinematic Ending & Post-Credit Teaser:** Return to the original city, full 3D portal collapse and removal, celebrating citizens, credits, nighttime lightning sequence, and `GAME N CODE 2.0 WILL RETURN SOON` typewriter reveal.

## Technology Stack

- **Frontend:** Vanilla ES Modules, Three.js (`^0.187.0`), HTML5 / CSS3, Vite (`^8.4.4`)
- **Backend:** Node.js built-in HTTP/crypto/fs (`server/index.mjs`), JSON persistence (`server/data/teams-db.json`)
- **Python Validation:** Custom restricted JS AST Python interpreter (`src/python/PythonSandbox.js`) — no external Python installation required.

## Quick Start (Development)

```bash
npm install
npm run dev
```

`npm run dev` starts Vite on `http://127.0.0.1:5173/` and automatically starts the local Team API backend on `http://127.0.0.1:8787/`.

## Production Build

```bash
npm run build
npm run preview
```

All developer-only controls (including the `O`-key Developer Testing / Debug Control Panel) are gated behind `import.meta.env.DEV` and automatically stripped from `dist/`.

## Documentation

- [SETUP_GUIDE.md](SETUP_GUIDE.md) — Windows installation, local release package, LAN mode, and configuration.
- [PLAYER_GUIDE.md](PLAYER_GUIDE.md) — Controls, combat, RPG upgrades, Python debugging challenges, and campaign flow.
- [WEB_DEPLOYMENT_GUIDE.md](WEB_DEPLOYMENT_GUIDE.md) — Dual-platform web hosting architecture, CDN asset offloading, persistence, and security checklist (not deployed).
- [RELEASE_NOTES.md](RELEASE_NOTES.md) — Version `1.0.0` completed features, verification summary, and known limitations.
