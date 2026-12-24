/* O arcade e os jogos ficam neste aparelho depois da 1.ª cópia. */
const CACHE_SHELL = 'hecior-arcade-v12';
const CACHE_GAMES = 'hecior-games-v1';
const PAGES = 'https://oliverbill.github.io';
const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(self.location.hostname);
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
  var keep = LOCAL ? [] : [CACHE_SHELL, CACHE_GAMES];
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return keep.indexOf(k) === -1; }).map(function (k) {
        return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); }).then(function () {
      return self.clients.matchAll({ type: 'window' }).then(function (list) {
        // Não esperar pelo navigate(): a página nova só carrega depois de este
        // SW ativar, e esperar por ela aqui bloqueava os dois.
        list.forEach(function (c) {
          if (c.navigate) c.navigate(c.url).catch(function () {});
        });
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
      return caches.match(url.origin + url.pathname + 'index.html');
    }
    if (url.search && url.pathname.indexOf('/games/') < 0) return caches.match(url.origin + url.pathname);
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

/* Menu, código e catálogo: rede primeiro, para um jogo novo aparecer sem
   depender de mudar a versão da cache. Sem rede (ou lenta), usa a cópia. */
const ESPERA_REDE = 4000;
function isShellCode(request, url) {
  if (url.pathname.indexOf('/games/') >= 0) return false;
  return request.mode === 'navigate' || /\.(html|js|css|json|webmanifest)$/.test(url.pathname);
}
function networkFirst(e) {
  var network = fetch(e.request.url, { cache: 'no-cache' }).then(function (res) {
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var copy = res.clone();
    e.waitUntil(caches.open(CACHE_SHELL).then(function (c) { return c.put(e.request.url, copy); }));
    return res;
  });
  var cached = function () {
    return lookup(e.request).then(function (hit) {
      return hit || (e.request.mode === 'navigate' ? caches.match('./index.html') : undefined);
    });
  };
  var slow = new Promise(function (resolve) { setTimeout(resolve, ESPERA_REDE); })
    .then(cached).then(function (hit) { return hit || network; });
  return Promise.race([
    network.catch(function () {
      return cached().then(function (hit) { return hit || Response.error(); });
    }),
    slow
  ]);
}

self.addEventListener('fetch', function (e) {
  if (LOCAL) return; // no Mac, o servidor local tem sempre a cópia certa
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  if (bypassCache(e.request)) {
    e.respondWith(
      fetch(e.request).catch(function () { return lookup(e.request); })
    );
    return;
  }

  if (isShellCode(e.request, url)) {
    e.respondWith(networkFirst(e));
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
