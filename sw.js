/* Budget : fonctionnement hors connexion.
   La page est d'abord demandée au réseau (pour recevoir les mises à jour),
   et la copie gardée sur le téléphone sert si le réseau manque ou traîne. */
var CACHE = 'budget-shell-v1';
var FONTS = 'budget-fonts-v1';
var SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE && k !== FONTS; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function networkFirst(req, key) {
  return new Promise(function (resolve) {
    var done = false;
    var fallback = function () {
      if (done) return; done = true;
      caches.match(key || req, { ignoreSearch: true }).then(function (r) { resolve(r || fetch(req)); });
    };
    var t = setTimeout(fallback, 3000);
    fetch(req).then(function (res) {
      clearTimeout(t);
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(key || req, copy); });
      }
      if (!done) { done = true; resolve(res); }
    }).catch(function () { clearTimeout(t); fallback(); });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin === location.origin) {
    var key = (req.mode === 'navigate' || url.pathname.endsWith('/')) ? './index.html' : null;
    e.respondWith(networkFirst(req, key));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(function (c) {
      return c.match(req).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) { if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone()); return res; });
      });
    }));
  }
  /* le reste (Google Apps Script) passe directement au réseau */
});
