/**
 * Finote Tsdik — backend Web Service (Render).
 *
 * Responsibilities (deliberately minimal — Firestore rules remain the primary
 * enforcement layer for the browser apps):
 *   - GET  /health            : Render health check (no auth)
 *   - GET  /api/health        : same, versioned
 *   - GET  /api/me            : verifies the caller's Firebase ID token and
 *                               returns role/status read server-side from Firestore
 *   - GET  /api/users         : admin only — safe projection of users/{uid}
 *   - POST /api/users/:uid/approve : admin only — sets status:'approved'
 *   - POST /api/users/:uid/role    : admin only — sets a whitelisted role
 *
 * Security model:
 *   - Roles/status are ALWAYS read from Firestore by the server; the frontend's
 *     claims about a user's role are never trusted.
 *   - The Firebase Admin SDK credential arrives via the FIREBASE_SERVICE_ACCOUNT_B64
 *     environment variable (base64 of the service-account JSON). It is never
 *     written to disk and never exposed to the browser.
 */

'use strict';

const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');

// ---------- configuration -------------------------------------------------
const PORT = Number(process.env.PORT || 3000);
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || '')
  .split(',').map(s => s.trim()).filter(Boolean);

const UID_RE = /^[A-Za-z0-9_-]{20,128}$/;
const ROLES = new Set(['member', 'leader', 'dept_head', 'admin']);

// ---------- Firebase Admin initialisation ---------------------------------
function initFirebase() {
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_B64;
  const path = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (b64) {
    const json = Buffer.from(b64, 'base64').toString('utf8');
    const cred = JSON.parse(json);
    admin.initializeApp({ credential: admin.credential.cert(cred) });
    return;
  }
  if (path) {
    // Local development convenience only; Render uses the env var above.
    admin.initializeApp({ credential: admin.credential.applicationDefault() });
    return;
  }
  // No credential: start anyway so /health answers, but protected routes fail closed.
  admin.initializeApp();
}
initFirebase();
const db = admin.firestore();
const auth = admin.auth();

// ---------- request validation helpers ------------------------------------
function bad(res, code, msg) {
  return res.status(code).json({ error: msg });
}
function validUid(uid) {
  return typeof uid === 'string' && UID_RE.test(uid);
}

// ---------- authentication + authorization middleware ---------------------
// Reads "Authorization: Bearer <firebase-id-token>", verifies it with the
// Admin SDK, then loads users/{uid} to obtain role/status/active server-side.
async function requireAuth(req, res, next) {
  try {
    const h = req.headers.authorization || '';
    const m = /^Bearer\s+(.+)$/.exec(h);
    if (!m) return bad(res, 401, 'missing_token');
    let dec;
    try {
      dec = await auth.verifyIdToken(m[1], true);
    } catch (e) {
      return bad(res, 401, 'invalid_token');
    }
    const snap = await db.collection('users').doc(dec.uid).get();
    if (!snap.exists) return bad(res, 403, 'no_profile');
    const u = snap.data() || {};
    if (u.active === false) return bad(res, 403, 'account_disabled');
    req.authUser = {
      uid: dec.uid,
      email: dec.email || u.email || '',
      role: u.role || '',
      status: u.status || '',
      department: u.department || '',
      name: u.name || ''
    };
    next();
  } catch (e) {
    console.error('auth error', e && e.message);
    return bad(res, 500, 'server_error');
  }
}
function requireRole(role) {
  return (req, res, next) => {
    if (req.authUser.role !== role) return bad(res, 403, 'forbidden');
    next();
  };
}

// ---------- app ------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // Render terminates TLS in front of this service.

// CORS: only the origins listed in ALLOWED_ORIGINS may call the API.
app.use(cors({
  origin(origin, cb) {
    if (!origin) return cb(null, true);                 // curl / health checks
    if (ALLOWED_ORIGINS.length === 0) return cb(null);  // unset: deny browsers
    return cb(null, ALLOWED_ORIGINS.includes(origin));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Authorization', 'Content-Type'],
  maxAge: 600
}));
app.use(express.json({ limit: '32kb' })); // bounded body; validation per route below

// ---------- health ---------------------------------------------------------
app.get(['/health', '/api/health'], (req, res) => {
  res.json({ ok: true, service: 'finote-tsdik-api', time: new Date().toISOString() });
});

// ---------- authenticated endpoints ----------------------------------------
app.get('/api/me', requireAuth, (req, res) => {
  const u = req.authUser;
  res.json({ uid: u.uid, email: u.email, name: u.name, role: u.role, status: u.status, department: u.department });
});

app.get('/api/users', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const snap = await db.collection('users').limit(500).get();
    const users = snap.docs.map(d => {
      const x = d.data() || {};
      return {
        uid: d.id,
        name: x.name || '',
        email: x.email || '',
        role: x.role || '',
        status: x.status || '',
        active: x.active !== false,
        department: x.department || ''
      };
    });
    res.json({ users });
  } catch (e) {
    console.error('list users error', e && e.message);
    res.status(500).json({ error: 'server_error' });
  }
});

app.post('/api/users/:uid/approve', requireAuth, requireRole('admin'), async (req, res) => {
  const uid = req.params.uid;
  if (!validUid(uid)) return bad(res, 400, 'invalid_uid');
  try {
    const ref = db.collection('users').doc(uid);
    const snap = await ref.get();
    if (!snap.exists) return bad(res, 404, 'user_not_found');
    const x = snap.data() || {};
    if (x.role === 'admin') return bad(res, 400, 'cannot_approve_admin');
    await ref.update({
      role: 'member',
      status: 'approved',
      active: true,
      approvedAt: admin.firestore.FieldValue.serverTimestamp(),
      approvedBy: req.authUser.email || req.authUser.uid
    });
    res.json({ ok: true, uid });
  } catch (e) {
    console.error('approve error', e && e.message);
    res.status(500).json({ error: 'server_error' });
  }
});

app.post('/api/users/:uid/role', requireAuth, requireRole('admin'), async (req, res) => {
  const uid = req.params.uid;
  if (!validUid(uid)) return bad(res, 400, 'invalid_uid');
  const role = req.body && req.body.role;
  const department = req.body && req.body.department;
  if (!ROLES.has(role)) return bad(res, 400, 'invalid_role');
  if (department !== undefined && (typeof department !== 'string' || department.length > 80)) {
    return bad(res, 400, 'invalid_department');
  }
  try {
    const ref = db.collection('users').doc(uid);
    const snap = await ref.get();
    if (!snap.exists) return bad(res, 404, 'user_not_found');
    if (snap.data().role === 'admin' && role !== 'admin') {
      // Demoting the last admin would lock the project out.
      const admins = await db.collection('users').where('role', '==', 'admin').get();
      const others = admins.docs.filter(d => d.id !== uid && (d.data() || {}).active !== false);
      if (others.length === 0) return bad(res, 409, 'last_admin');
    }
    const patch = { role, active: true };
    if (role === 'dept_head' && typeof department === 'string' && department) patch.department = department;
    await ref.update(patch);
    res.json({ ok: true, uid, role });
  } catch (e) {
    console.error('role error', e && e.message);
    res.status(500).json({ error: 'server_error' });
  }
});

// ---------- 404 + error handling (no internals leaked) ---------------------
app.use((req, res) => bad(res, 404, 'not_found'));
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('unhandled error', err && err.message);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'server_error' });
});

// ---------- start -----------------------------------------------------------
app.listen(PORT, '0.0.0.0', () => {
  console.log(`finote-tsdik-api listening on 0.0.0.0:${PORT}`);
});

// Note on persistence: this service stores nothing locally. All durable data
// lives in Firebase Firestore; restarting the Web Service loses no user data.
