/**
 * lessons-data.js — offline fallback for the members page (ፍኖተ ፅድቅ).
 *
 * The single source of truth for lessons is the Firestore `lessons` collection.
 * This file only provides the offline fallback categories (window.EDU / window.EV)
 * that the members page uses when there is no internet connection.
 * Keep it EMPTY unless you deliberately want offline lesson summaries.
 * Any lesson saved in the leaders app goes straight to Firestore, never here.
 */
window.EDU = window.EDU || {};
window.EV = window.EV || {};
