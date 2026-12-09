/* Talk Cards service worker. Registered with scope "./" (the /talk/ folder only, never the site root).
   Precaches the whole core app; the optional camera pack is cached the first time it is used. No network calls of its own. */
var VERSION = '__VERSION__';
var CORE = 'talkcards-core-' + VERSION, CAMERA = 'talkcards-camera-v1';
var PRECACHE = __PRECACHE__;
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CORE).then(function (c) { return c.addAll(PRECACHE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('talkcards-core-') === 0 && k !== CORE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || req.url.indexOf(self.registration.scope) !== 0) return;
  if (url.pathname.indexOf('/camera/') >= 0) { // optional camera pack: cache on first use
    e.respondWith(caches.open(CAMERA).then(function (c) { return c.match(req).then(function (hit) { return hit || fetch(req).then(function (r) { if (r.ok) c.put(req, r.clone()); return r; }); }); }));
    return;
  }
  if (req.headers.get('range')) { // audio/video range requests: answer with the full cached file
    e.respondWith(caches.match(req.url, { ignoreSearch: true }).then(function (hit) { return hit || fetch(req); }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then(function (hit) {
    if (hit) return hit;
    if (req.mode === 'navigate') return caches.match('./', { ignoreSearch: true }).then(function (h) { return h || fetch(req); });
    return fetch(req);
  }));
});
