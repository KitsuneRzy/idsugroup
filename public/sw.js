/* IDSU PWA service worker: network-first pass-through, no private data caching. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Deliberately do not cache pages, API calls, auth sessions, or employee data.
  event.respondWith(fetch(request));
});
