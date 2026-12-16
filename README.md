# ፍኖተ ፅድቅ (Finote Tsdik) — Sunday School Platform

Plain HTML/JS + Firebase (Auth, Firestore) + Netlify hosting. No build step.

## Project structure

```
/
├── index.html              Members/public site (registration, feedback, published lessons)
├── members/index.html      Member account signup / login / password reset
├── leaders/index.html      Staff app: admin, dept_head and leader all log in here
├── firebase-config.js      Firebase config (paste your real values here)
├── firestore.rules        Security rules (paste into Firebase Console → Publish)
├── lessons-data.js        Offline fallback only — lessons live in Firestore
├── sw.js                  No-op service worker (prevents a 404)
├── netlify.toml           Netlify config: /admin/ redirects to /leaders/
├── robots.txt             Hides /leaders/ from search engines
├── FIREBASE_SETUP.txt     Amharic setup notes
└── README.md              This file
```

`/admin/` is the **same application** as `/leaders/`; `netlify.toml` redirects it.
The two original prototype files (`index (1).html`, `index (3).html`) are kept in
the folder as untouched backups; deployment uses `index.html` and `leaders/index.html`.

## Roles

| Role | Where | Can do |
|---|---|---|
| admin | /leaders/ | Everything: users, approvals, registrations, feedback, audit, backup, all data |
| dept_head | /leaders/ | Manage lessons, prayers, rota, announcements; view members |
| leader | /leaders/ | View members/reports/lessons; record attendance; send messages; no edits |
| member | /members/ | Website account; sees published lessons after admin approval |
| visitor | / | Register for membership, send feedback, read published lessons, announcements, events, FAQ |

## How accounts and approvals work

1. A person signs up at `/members/` with name, email, password.
2. Firebase Authentication creates the login; the page writes `users/{uid}` with
   `role:"member"`, `status:"pending"`, `active:true`.
3. The signup page never lets anyone choose admin/leader roles — the Firestore
   rules reject any signup that tries (`role` must equal `member`).
4. An admin signs in at `/leaders/` → 👤 ተጠቃሚዎች → sees the pending member →
   clicks «✓ አጸድቅ». The account becomes `status:"approved"` and can read
   published lessons.
5. Staff accounts (leader / dept_head / admin) are created **only** by an admin
   from the same users card, with a temporary password that the user changes via
   «🔑 የይለፍ ቃል መቀየሪያ».

Membership application (the Amharic «ተመዝገብ» form on `/`) is a separate workflow:
it writes to `registrations` and an admin accepts/rejects it with a reference-code
reply. A person may hold both a website account and a membership application.

## Where data lives (single shared Firestore)

- `users` — account profiles (role, status, department)
- `registrations`, `feedback`, `replies` — public form submissions + reference-code replies
- `members`, `leaders`, `att` — Sunday-school member records, staff list, attendance
- `lessons` — **single source of truth for ትምህርት**; published flag controls member visibility
- `prayers`, `rota`, `meta` — prayers, duty roster, settings
- `announcements`, `events`, `faq`, `public/info` — content shown on the members site
- `audit` — change history (admin-readable, append-only)

## Lessons flow (one source of truth)

- Leaders app saves each lesson edit straight to Firestore (`cloudLessons()`),
  including `published`, `ord`, `department`, `updatedAt`.
- The first admin login seeds the built-in starter lessons into Firestore once
  (marker doc `meta/seed`).
- The members site reads `lessons` where `published == true` only, and renders
  category chips from those documents.
- `lessons-data.js` stays empty on purpose: it is only an offline fallback.
- Lesson bodies are text plus links (YouTube/Drive). Never store images, audio or
  video inside Firestore — the free Spark plan has a 1 MB per-document limit.

## Deploy (choose one)

- **Netlify** — drag & drop this folder (see the section below).
- **Render** — follow `RENDER_DEPLOYMENT_GUIDE.md`: the repo's `render.yaml`
  creates the static site (`/`, `/members/`, `/leaders/`) and the Node backend
  in `server/` (`/health`, `/api/me`, `/api/users`, `/api/users/:uid/approve`,
  `/api/users/:uid/role`). The backend verifies Firebase ID tokens and re-reads
  roles from Firestore; it stores nothing locally. `window.API_BASE` in
  `firebase-config.js` points the frontend at it.

## Run locally

Just open `index.html` in a browser, or run `npx serve .` in this folder.
Firebase Auth redirect flows need an origin such as `http://localhost:3000`,
so prefer `npx serve` over `file://` when testing login.

## Deploy to Netlify (click-by-click)

1. https://app.netlify.com → **Add new site → Deploy manually**.
2. Drag this whole folder onto the drop area. Done: `/`, `/members/`, `/leaders/`.
3. Copy your site URL (e.g. `https://finote-tsdik.netlify.app`).
4. Firebase Console → Authentication → Settings (⚙) → **Authorized domains** →
   **Add domain** → paste the Netlify URL. Without this, login fails with
   `auth/unauthorized-domain`.
5. Optional custom domain: Netlify → Domain management → add `finotetsidiq.com`,
   then add that domain to Authorized domains too, and update `window.SITES` in
   `firebase-config.js`.

## First-time Firebase setup

See `FIREBASE_SETUP.txt` (Amharic, step by step). Short version:

1. console.firebase.google.com → Create project (Analytics off).
2. Authentication → Get started → Email/Password → Enable.
3. Firestore Database → Create database → Production mode → location `eur3`.
4. Firestore → Rules → paste `firestore.rules` → **Publish**.
5. Authentication → Users → Add user (first admin) → copy its UID.
6. Firestore → Start collection `users` → document ID = that UID → fields
   `role:"admin"`, `name`, `email`, `active:true` (+ optional `department`).
7. Project settings → Your apps → `</>` → copy `firebaseConfig` into
   `firebase-config.js`, replacing every `PASTE_YOUR_..._HERE` placeholder.

## Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Every page says «ለጊዜው አልተገናኘም» | `firebase-config.js` still has placeholder values — paste real config |
| Login fails with `auth/unauthorized-domain` | Add your Netlify domain under Authentication → Authorized domains |
| «ፈቃድ የለውም» right after login | No `users/{uid}` doc for that UID, or `active:false`, or role missing — create/fix the doc |
| Writes fail with permission-denied | Rules not published, or the account is not `active:true` — republish rules |
| Lesson edits do not reach the members page | Check the lesson has «🌐 ለአባላት ክፍት» (published) set; Firestore is the only source |
| 404 `/access-control/...` | Not produced by this codebase (no such routes). It comes from an old deploy or an external script; redeploy this folder cleanly and check the Netlify deploy log for the requester |
| `/admin/` opens the staff app | Intentional: it 301-redirects to `/leaders/`, where role checks apply |

## Security notes

- All permissions are enforced in `firestore.rules`, not only by hiding buttons.
- Signup cannot grant itself a staff role or approve itself (rules force
  `role == 'member'` and `status == 'pending'` on create).
- Only admins can update or delete `users` documents, so nobody can change their
  own role, status or active flag.
- Members' private data (`members` collection) is readable by staff only.
- Audit entries are append-only; even admins cannot rewrite history.
