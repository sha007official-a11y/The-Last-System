# WEB DEPLOYMENT GUIDE – THE LAST SYSTEM v1.0.0

> **Status:** Production configuration prepared and validated locally (**PHASE 14**). **NO deployment, upload, or public access has been enabled.** Do not run deployment or upload commands until explicitly approved.

---

## 1. Confirmed Production Architecture

| Target / Layer | Chosen Platform | Configuration Template |
| --- | --- | --- |
| **Public Frontend** | **Vercel** (Static Vite build + rewrites) | `vercel.json.example`, `.env.production.example`, `.vercelignore.example` |
| **Large 3D Assets (`931.8 MB`)** | **Cloudflare R2** (Object Storage + CDN) | `r2-cors.json.example` |
| **Backend API & Python Sandbox** | **Railway** (Docker, Node 22-alpine, **1 replica**) | `Dockerfile`, `railway.toml.example`, `server/.env.production.example` |
| **Production Database** | **Fresh empty JSON DB** on Railway Persistent Volume | `TEAMS_DB_PATH=/data/teams-db.json` (volume mounted at `/data`) |
| **Local Dev Database** | Local `server/data/teams-db.json` | Preserved untouched — **NOT migrated** |
| **Windows Local Release** | `release\THE_LAST_SYSTEM_v1.0.0_Windows\` | Untouched, 100% local/offline (zero public URL dependency) |

```
Player Browser (HTTPS)
   │
   └── Vercel (https://<production-domain>)
          ├── /assets/* ──► Cloudflare R2 Public Bucket (zero egress, immutable cache)
          ├── /api/*    ──► Railway Backend HTTPS Proxy (first-party HttpOnly SameSite=Lax cookies!)
          └── /*        ──► dist/index.html (SPA fallback)
                                 │
                                 ▼
                    Railway Container (Dockerfile, numReplicas = 1)
                         └── Persistent Volume: /data/teams-db.json (starts completely EMPTY)
```

---

## 2. Fresh Production Database Initialization Procedure

**Decision:** Production starts **fresh and completely empty**. Local `server/data/teams-db.json` is **never copied, imported, or migrated**.

1. In **Railway**, attach a **Persistent Volume** to the backend service with **Mount Path: `/data`**.
2. Set `TEAMS_DB_PATH=/data/teams-db.json`.
3. Leave `/data` empty on first launch.
4. When `server/index.mjs` starts:
   - `loadDb()` detects that `/data/teams-db.json` does not exist and initializes `{ version: 2, teams: {} }` safely in memory (zero errors).
   - On the very first team entry (`POST /api/team/enter`), `saveDb()` writes a temp file and atomically renames it to `/data/teams-db.json` inside the persistent `/data` volume.
   - All subsequent restarts/redeploys load the saved `/data/teams-db.json` and mark any previously `active` sessions as `interrupted` without fabricating end times.
5. **Important:** Keep **`numReplicas = 1`** in Railway (`railway.toml.example`) so only one Node process writes to `/data/teams-db.json`. (If multi-replica horizontal scaling is needed in the future, migrate `loadDb()` / `saveDb()` to managed PostgreSQL.)

---

## 3. Cloudflare R2 Asset Preparation (Do NOT Upload Yet)

### Inspected `public/assets/` Manifest
- **Total files:** `1,674` files (`931.8 MB`)
- **Files with spaces in path:** `840` (must preserve exact UTF-8 object keys; game loaders already call `encodeURI()`)
- **Largest files (> 20 MB):**
  - `characters/test/Male_Ranger_Walking_Test.glb` (`47.3 MB`)
  - `nature/BirchTree_Bark_Normal.png` (`21.7 MB`)
  - `nature/MapleTree_Bark_Normal.png` (`21.0 MB`)
- **File extensions:** `.fbx` (378), `.gltf` (354), `.bin` (354), `.png` (234), `.obj` (152), `.mtl` (152), `.glb` (22), `.jpg` (12), `.txt` (12), `.hdr` (3), `.zip` (1)

### Bucket Settings Required
1. **Bucket name:** e.g. `the-last-system-assets` (private by default until user enables public custom domain / `r2.dev` URL).
2. **Object key structure:** Preserve exact prefix `/assets/<subfolder>/<filename>` matching `public/assets/`.
3. **Cache header on upload:** `Cache-Control: public, max-age=31536000, immutable`.
4. **CORS policy:** Apply `r2-cors.json.example` (replacing `REPLACE_WITH_VERCEL_PRODUCTION_DOMAIN` with the actual Vercel HTTPS origin; allows `GET`/`HEAD` and `Range`).
5. **Upload command (run ONLY after approval):**
   ```powershell
   # Example using rclone or aws CLI configured for your R2 endpoint (do NOT run until approved):
   # rclone sync "C:\Code Warriors\public\assets" r2:the-last-system-assets/assets --header-upload "Cache-Control: public, max-age=31536000, immutable"
   ```

---

## 4. Railway Backend Configuration

1. Deploy from repository using `Dockerfile` (and rename `railway.toml.example` → `railway.toml` when approved).
2. Attach **Persistent Volume** at mount path **`/data`** (1 GB is ample for thousands of JSON team records; expandable).
3. **DO NOT set `API_PORT`** on Railway — `server/index.mjs` reads `process.env.API_PORT || process.env.PORT || 8787`, and `Dockerfile` leaves `API_PORT` unset so Railway's injected `$PORT` is used automatically.
4. Set required **Railway Environment Variables** (`server/.env.production.example`):
   - `NODE_ENV=production`
   - `HOST=0.0.0.0`
   - `TEAMS_DB_PATH=/data/teams-db.json`
   - `SESSION_SECRET=<generate 64-hex random string>` (never commit; generate via `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `ALLOWED_ORIGIN=https://<your-vercel-production-domain>` (exact origin, no trailing slash)
   - `COOKIE_SECURE=1`
   - `RATE_LIMIT_ENABLED=1`
   - `SESSION_TTL_MS=86400000` (optional, 24h)
5. Confirm health check path: `/api/health` (returns `200 { ok: true, service: "the-last-system-backend", ... }`).
6. Keep **`numReplicas = 1`**.

---

## 5. Vercel Frontend Configuration

1. When approved, rename:
   - `vercel.json.example` → `vercel.json` (replace `REPLACE_WITH_RAILWAY_BACKEND_DOMAIN` and `REPLACE_WITH_CLOUDFLARE_R2_PUBLIC_DOMAIN`).
   - `.vercelignore.example` → `.vercelignore` (prevents uploading `931.8 MB` `public/assets/` to Vercel).
2. Set Vercel Environment Variable (`.env.production.example`):
   - `VITE_API_BASE_URL=` *(empty — routes `/api/*` through Vercel's same-origin rewrite so `HttpOnly` `SameSite=Lax` cookies remain first-party!)*
3. Build settings:
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`

---

## 6. Estimated Monthly Cost & Billing Risks

| Service | Tier | Est. Monthly Cost | Free-Tier Limits & Billing Risks |
| --- | --- | --- | --- |
| **Vercel (Frontend)** | Hobby (personal/non-commercial) or Pro | **`$0/mo`** (Hobby) / `$20/mo` (Pro) | Hobby: 100 GB Fast Data Transfer/mo & non-commercial use. **Important:** proxying `/assets/*` through Vercel counts toward Vercel Fast Origin/Data Transfer; if traffic grows, switch asset URLs directly to an R2 custom domain (`assets.<domain>`) to keep Vercel transfer near zero! |
| **Cloudflare R2 (Assets)** | Standard (`931.8 MB` stored) | **`$0/mo`** | Free tier: **10 GB/mo storage**, **1M Class A writes/mo**, **10M Class B reads/mo**, **`$0` egress fees**. Overages billed at `$0.015/GB-mo` storage, `$0.36/M` Class B reads. |
| **Railway (Backend + Volume)** | Hobby Plan | **`~$5–$8/mo`** | `$5/mo` base includes `$5` usage credit; lightweight single Node 22 container (~64–128 MB RAM) + 1 GB `/data` volume (`~$0.15/GB-mo`) typically stays near `$5–$6/mo`. High CPU/traffic scales usage-based; set Railway **Usage Limits / Alerts**. |
| **Custom Domain (Optional)** | Registrar | `$0` (using `.vercel.app`) or `~$10–$15/yr` | Optional; free `*.vercel.app` HTTPS domain works for launch. |
| **Total Estimated Monthly Cost** | — | **`~$5–$8/mo`** | **No paid resources have been created.** |

---

## 7. Security Checklist

- [x] `HttpOnly` + `SameSite=Lax` + `Secure` cookies (`setSessionCookie` & `clearSessionCookie`)
- [x] Exact `ALLOWED_ORIGIN` CORS allowlist & CSRF Origin/Referer checks
- [x] Per-IP rate limiting (`30/min` login, `40/min` Python submit, `300/min` general API; `429` + `Retry-After`)
- [x] Graceful `SIGTERM` / `SIGINT` shutdown
- [x] Server-authoritative progression, fragments, Python validation & RPG economy
- [x] Restricted Python sandbox (`import`, `open`, dunders, loop/step/time limits)
- [x] Sanitized server error logs (`err?.message`)
- [x] Zero secrets, zero `localhost`, zero dev tools (`debug-mission-bar`, `KeyO`) in frontend production bundle
- [ ] **Manual at deploy time:** Generate unique `SESSION_SECRET` in Railway env vars; set exact `ALLOWED_ORIGIN` matching Vercel HTTPS domain; set Railway spend alert.

---

## 8. Rollback Procedure

1. **Frontend:** Roll back immediately to the prior deployment in Vercel dashboard.
2. **Backend:** Redeploy previous Docker image tag in Railway; `/data/teams-db.json` persists independently on the volume.
3. **Database Recovery:** Export/snapshot `/data/teams-db.json` prior to schema changes; restore snapshot while service is stopped if needed.
4. **Windows Fallback:** `release\THE_LAST_SYSTEM_v1.0.0_Windows\` runs 100% locally and is completely unaffected by web deployments.
