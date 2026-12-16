# Render Deployment Guide — ፍኖተ ፅድቅ (Finote Tsdik)

Audited architecture (from the actual files, not assumptions):

| Piece | Technology | Location |
|---|---|---|
| Frontend | Plain HTML/CSS/vanilla JS, Firebase JS SDK 10.14.1 **compat** | `index.html`, `members/index.html`, `leaders/index.html` |
| Backend (new) | Node.js 18 + Express + firebase-admin | `server/server.js` |
| Database | Firebase Cloud Firestore (unchanged) | project `finotetsidiq` |
| Auth | Firebase Authentication, Email/Password | verified server-side via ID tokens |
| Blueprint | `render.yaml` | static site + web service |

There was no previous backend of any language (no `package.json`, no server file,
no `fetch()` calls) — that is also why the `/access-control/...` 404s cannot come
from this codebase: the string appears nowhere in it. Those requests belong to
the old deployment; deploying this folder cleanly removes them.

Roles are never trusted from the browser: the backend re-reads `users/{uid}`
from Firestore after verifying the ID token. Signup stays locked to
`role:"member"`, `status:"pending"` by `firestore.rules`.

---

## 1. Create the GitHub repository

1. Sign in at https://github.com → click **+** (top right) → **New repository**.
2. Repository name: `finote-tsdik`. Visibility: **Private** (recommended —
   `firebase-config.js` contains your public web keys; a private repo is safest).
3. Do **not** tick "Add a README", ".gitignore" or "license" (we already have them).
4. Click **Create repository**. GitHub shows a URL like
   `https://github.com/<your-username>/finote-tsdik.git` — copy it.

## 2. Upload the project

In PowerShell, inside this project folder:

```powershell
cd "c:\Users\Hp\OneDrive\Desktop\ፍኖተ ፅድቅ"
git init
git add .
git commit -m "Finote Tsdik: frontend apps, Firebase backend API, Render blueprint"
git branch -M main
git remote add origin https://github.com/<your-username>/finote-tsdik.git
git push -u origin main
```

`.gitignore` already excludes `.env`, service-account keys (`*.json` matching
`serviceAccount*`/`firebase-adminsdk*`), `*.pem`, `*.key` and `node_modules/`.
Before pushing you can verify with:

```powershell
git status --porcelain          # review the list
git check-ignore -v server/.env  # should report it is ignored, if present
```

## 3. Create the Render account and connect GitHub

1. Go to https://render.com → **Get Started** → sign up with **GitHub**.
2. Authorize Render to access your repositories (you can limit it to
   `finote-tsdik` only).

## 4. Deploy with the Blueprint (both services at once)

1. Render dashboard → **New → Blueprint**.
2. Select the `finote-tsdik` repository. Render reads `render.yaml` and shows
   two services: `finote-tsdik-api` (web) and `finote-tsdik-site` (static).
3. Render asks for the values marked `sync: false` — fill them in now:

   * `FIREBASE_SERVICE_ACCOUNT_B64` (backend secret)
   * `ALLOWED_ORIGINS` — leave for the second pass (see step 6).

4. Click **Apply**. Wait for both services to finish building.

### How to produce FIREBASE_SERVICE_ACCOUNT_B64 (one paste, never committed)

1. Firebase Console → Project settings (⚙) → **Service accounts** tab.
2. Click **Generate new private key** → save `serviceAccount.json` somewhere
   outside the project folder.
3. In PowerShell, encode it:

   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\serviceAccount.json"))
   ```

4. Copy the printed base64 string into the Render env var
   `FIREBASE_SERVICE_ACCOUNT_B64`. Delete the JSON file afterwards if you like;
   Render stores the value for you.

## 5. Exact service settings (as codified in render.yaml)

Backend — Web Service `finote-tsdik-api`:

| Field | Value |
|---|---|
| Runtime | Node |
| Root directory | `server` |
| Build command | `npm install` |
| Start command | `node server.js` |
| Health check path | `/health` |
| Plan | Free |
| Env vars | `FIREBASE_SERVICE_ACCOUNT_B64` (secret), `ALLOWED_ORIGINS`, `NODE_ENV=production` |

Frontend — Static Site `finote-tsdik-site`:

| Field | Value |
|---|---|
| Root directory | `.` (repo root) |
| Build command | (empty — no build step) |
| Publish directory | `.` |
| Routes | `/admin` → `/leaders/` (redirect); `/admin/*` → `/leaders/index.html` |

The backend binds `0.0.0.0` and uses `process.env.PORT`; it stores nothing on
disk, so restarts lose no data (Firestore is the database).

## 6. Connect frontend and backend

1. Copy the static site URL, e.g. `https://finote-tsdik-site.onrender.com`
   (exact URL is shown on the service page).
2. Render → `finote-tsdik-api` → **Environment** → edit `ALLOWED_ORIGINS`:

   ```text
   https://finote-tsdik-site.onrender.com,http://localhost:3000
   ```

   Save (the service redeploys automatically).
3. In `firebase-config.js`, set:

   ```js
   window.API_BASE = "https://finote-tsdik-api.onrender.com";
   ```

   Then commit + push:

   ```powershell
   git add firebase-config.js
   git commit -m "Point frontend at Render backend"
   git push
   ```

   Render redeploys the static site from the push.

## 7. Firebase configuration for Render

1. Firebase Console → Authentication → Settings → **Authorized domains** →
   **Add domain** → paste `finote-tsdik-site.onrender.com`
   (and any custom domain you attach later). Without it, login fails with
   `auth/unauthorized-domain`.
2. Firestore → Rules → confirm the published rules match `firestore.rules`
   (re-paste and Publish if you changed anything).
3. Nothing else changes: the same `finotetsidiq` project serves Auth and
   Firestore for the frontend, and the Admin SDK for the backend.

## 8. Test the production website

Backend (from any terminal):

```powershell
curl https://finote-tsdik-api.onrender.com/health
# expected: {"ok":true,"service":"finote-tsdik-api","time":"..."}

curl https://finote-tsdik-api.onrender.com/api/me
# expected: {"error":"missing_token"}
```

Frontend checks (browser):

| Step | Expected |
|---|---|
| Open `https://finote-tsdik-site.onrender.com/` | Members page loads; announcements/events/FAQ come from Firestore |
| `/members/` → signup | Pending-approval message appears |
| `/leaders/` → first admin login | Dashboard loads; users card shows the pending member |
| Click «✓ አጸድቅ» | Member becomes approved; `/members/` login shows the verified badge |
| `/admin/` | Redirects to `/leaders/` |
| Browser DevTools → Network | No `/access-control/...` requests; no 404s besides none |
| DevTools → Console | No Firebase config errors; no CORS errors |

## 9. Inspect Render logs when errors occur

1. Render dashboard → click the failing service.
2. **Logs** tab (or the "Events" stream) shows build and runtime output.
3. The backend logs `auth error`, `approve error`, `role error` etc. with
   messages only — responses to clients always say just `server_error`, so no
   internals leak. Paste those log lines into any support request.
4. Static-site 404s list the requested path; if `/access-control/...` ever
   reappears there, the request came from a browser extension or an old cached
   tab — the path does not exist in this repository.

## 10. Redeploy after future code changes

```powershell
git add .
git commit -m "Describe your change"
git push
```

Both Render services rebuild automatically from `main`. Manual redeploy is
also available on each service page: **Manual Deploy → Deploy latest commit**.

## Local testing (optional but recommended)

```powershell
cd server
npm install
copy .env.example .env   # then fill FIREBASE_SERVICE_ACCOUNT_B64
npm start
# health: http://localhost:3000/health
```

Serve the frontend on http://localhost:3000 with `npx serve ..` (login flows
need a real origin, not file://).
