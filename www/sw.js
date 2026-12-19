/* Cache-first: o arcade e os jogos ficam neste aparelho depois da 1.ª cópia. */
const CACHE_SHELL = 'hecior-arcade-v10';
const CACHE_GAMES = 'hecior-games-v1';
const PAGES = 'https://oliverbill.github.io';
const SHELL = [
  './',
  './index.html',
  './menu.css',
  './menu.js',
  './pack.js',
  './pack.json',
  './games.json',
  './icon.png',
  './apple-touch-icon.png',
  './icons/app-180.png',
  './icons/app-192.png',
  './icons/app-512.png',
  './icons/app-512-maskable.png',
  './icons/app-1024.png',
  './manifest.webmanifest'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE_SHELL).then(function (c) {
      return Promise.all(SHELL.map(function (url) {
        return c.add(url).catch(function () {});
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (e) {
  var keep = [CACHE_SHELL, CACHE_GAMES];
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return keep.indexOf(k) === -1; }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); }).then(function () {
      return self.clients.matchAll({ type: 'window' }).then(function (list) {
        return Promise.all(list.map(function (c) {
          return c.navigate ? c.navigate(c.url) : Promise.resolve();
        }));
      });
    })
  );
});

function gameParts(pathname) {
  var i = pathname.indexOf('/games/');
  if (i < 0) return null;
  var rest = pathname.slice(i + 7);
  var slash = rest.indexOf('/');
  if (slash < 0) return { id: rest, file: 'index.html' };
  return { id: rest.slice(0, slash), file: rest.slice(slash + 1) || 'index.html' };
}

function lookup(request) {
  return caches.match(request).then(function (hit) {
    if (hit) return hit;
    var url = new URL(request.url);
    if (url.pathname.endsWith('/')) {
      return caches.match(url.href + 'index.html');
    }
    return undefined;
  });
}

function bypassCache(request) {
  var mode = request.cache;
  if (mode === 'no-store' || mode === 'reload' || mode === 'no-cache') return true;
  try {
    return new URL(request.url).searchParams.has('t');
  } catch (err) {
    return false;
  }
}

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  if (bypassCache(e.request)) {
    e.respondWith(
      fetch(e.request).catch(function () { return lookup(e.request); })
    );
    return;
  }

  e.respondWith(
    lookup(e.request).then(function (hit) {
      if (hit) return hit;
      var g = gameParts(url.pathname);
      var network = g
        ? fetch(PAGES + '/' + g.id + '/' + g.file.split('/').map(encodeURIComponent).join('/'))
        : fetch(e.request);
      return network.then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          var cacheName = g ? CACHE_GAMES : CACHE_SHELL;
          caches.open(cacheName).then(function (c) { c.put(e.request, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match('./index.html');
      });
    })
  );
});
