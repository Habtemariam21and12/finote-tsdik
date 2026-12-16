/* Minimal no-op service worker: prevents a 404 for sw.js and never caches
   app files, so Firebase Auth/Firestore always run against the live server. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* network-only */ });
