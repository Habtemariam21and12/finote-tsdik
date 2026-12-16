/**
 * firebase-config.js — ፍኖተ ፅድቅ ሰንበት ትምህርት ቤት
 *
 * COMPAT SDK format: both applications load firebase-app/auth/firestore
 * *-compat.js and read the global window.FBCFG. Do NOT convert this file to
 * ES-module "import" syntax — classic <script> tags cannot run imports and
 * the apps would lose their configuration (that was the earlier bug).
 *
 * These web-app keys are public by design; Firestore security is enforced by
 * firestore.rules (server side) and, for privileged server operations, by the
 * Firebase Admin SDK inside the backend (never in the browser).
 */

window.FBCFG = {
  apiKey: "AIzaSyBJA64Y5S03zbyyaXkK9Nwhpg_hXj45J2Y",
  authDomain: "finotetsidiq.firebaseapp.com",
  projectId: "finotetsidiq",
  storageBucket: "finotetsidiq.firebasestorage.app",
  messagingSenderId: "661354037350",
  appId: "1:661354037350:web:027328f721e86a80292da7"
};

/**
 * SITES — routes of the deployed site. Default values work on Render/Netlify
 * subdomains. For a custom domain, switch to full URLs, e.g.:
 *   members: "https://finotetsidiq.com/",
 *   leaders: "https://finotetsidiq.com/leaders/"
 */
window.SITES = {
  members: "/",
  leaders: "/leaders/"
  // /admin/ is the same page as /leaders/ — no separate entry needed
};

/**
 * API_BASE — Render Web Service URL, used only for server-verified calls.
 * After deploying the backend, paste its URL, e.g.:
 *   window.API_BASE = "https://finote-tsdik-api.onrender.com";
 * Leave it empty ("") to run purely on Firestore Rules; everything keeps working.
 */
window.API_BASE = "";
