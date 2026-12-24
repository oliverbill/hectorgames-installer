(function () {
  'use strict';

  var boot = document.getElementById('boot');
  var menu = document.getElementById('menu');
  var play = document.getElementById('play');
  var intro = document.getElementById('intro');
  var skip = document.getElementById('skip');
  var back = document.getElementById('back');
  var frame = document.getElementById('frame');
  var grid = document.getElementById('grid');
  var statusEl = document.getElementById('status');
  var opened = false;
  var agua = document.getElementById('sfx-agua');
  var fogo = document.getElementById('sfx-fogo');
  var menuMusic = document.getElementById('menu-music');
  var somHint = document.getElementById('som-hint');
  var uninstallBtn = document.getElementById('uninstall');
  var somLiberado = false;
  if (agua) agua.volume = 0.55;
  if (fogo) fogo.volume = 0.42;
  if (menuMusic) menuMusic.volume = 0.5;

  function playEl(a) {
    if (!a) return;
    var p = a.play();
    if (p && p.catch) p.catch(function () {});
  }
  function stopEl(a) {
    if (!a) return;
    a.pause();
    try { a.currentTime = 0; } catch (e) {}
  }
  function playOpeningSfx() {
    if (opened || !boot || boot.hidden) return;
    playEl(agua);
    playEl(fogo);
  }
  function stopOpeningSfx() {
    stopEl(agua);
    stopEl(fogo);
  }
  function playMenuMusic() {
    stopOpeningSfx();
    playEl(menuMusic);
  }
  function stopMenuMusic() {
    if (menuMusic) menuMusic.pause();
  }
  function setHint(on) {
    if (somHint) somHint.hidden = !on;
  }
  function syncUninstall() {
    var on = document.documentElement.dataset.installed === '1';
    var local = document.documentElement.dataset.skipPack === '1';
    var actions = document.getElementById('menu-actions');
    if (actions) actions.hidden = !on && !local;
    if (uninstallBtn) uninstallBtn.hidden = !on;
    var updateBtn = document.getElementById('update');
    if (updateBtn) updateBtn.hidden = !on && !local;
  }
  function liberarSom() {
    somLiberado = true;
    setHint(false);
    if (!opened && intro && !boot.hidden) {
      intro.muted = false;
      var p = intro.play();
      if (p && p.catch) {
        p.catch(function () {
          intro.muted = true;
          if (!opened && intro && !boot.hidden) playOpeningSfx();
        });
      }
    } else if (opened) {
      playMenuMusic();
    }
  }

  function showMenu() {
    if (opened) return;
    opened = true;
    boot.hidden = true;
    menu.hidden = false;
    play.hidden = true;
    try { intro.pause(); } catch (e) {}
    intro.muted = true;
    stopOpeningSfx();
    setHint(false);
    syncUninstall();
    if (somLiberado) playMenuMusic();
  }

  intro.addEventListener('ended', function () {
    if (intro.duration && intro.duration > 0.4) showMenu();
  });
  skip.addEventListener('click', showMenu);
  intro.addEventListener('canplay', function () {
    if (boot.hidden) return;
    var p = intro.play();
    if (p && p.catch) p.catch(function () {});
  });

  var qrPanel = document.getElementById('qr-panel');
  var installPanel = document.getElementById('install-panel');
  var installBtn = document.getElementById('install');
  var iosHelp = document.getElementById('ios-help');
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  var mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  var deferredPrompt = null;
  var waitingHome = false;
  var isiOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isAndroid = /Android/i.test(navigator.userAgent);
  function fillAndroidHelp() {
    var title = document.getElementById('home-help-title');
    var steps = document.getElementById('home-help-steps');
    if (title) title.textContent = 'Para o ícone aparecer na tela inicial:';
    if (steps) {
      steps.innerHTML =
        '<li>No Chrome, toca nos <b>três pontos</b> (⋮) no canto</li>' +
        '<li>Escolhe <b>Instalar app</b> ou <b>Adicionar à tela inicial</b></li>' +
        '<li>Confirma o nome <b>Hecior games</b></li>';
    }
  }
  function beginArcade() {
    if (!standalone && document.documentElement.dataset.justInstalled === '1' && !waitingHome && isiOS) {
      waitingHome = true;
      iosHelp.hidden = false;
      return;
    }
    boot.hidden = false;
    setHint(!somLiberado);
    if (somLiberado) intro.muted = false;
    if (intro.readyState >= 2) {
      var p0 = intro.play();
      if (p0 && p0.catch) p0.catch(function () {});
    }
  }

  document.addEventListener('pointerdown', function () {
    if (!somLiberado) liberarSom();
  }, true);
  document.addEventListener('keydown', function () {
    if (!somLiberado) liberarSom();
  }, true);
  document.addEventListener('hecior-ready', beginArcade);
  if (document.documentElement.dataset.pack === 'ready') beginArcade();
  document.addEventListener('keydown', function (e) {
    if (!opened && (e.code === 'Enter' || e.code === 'Escape')) {
      e.preventDefault();
      showMenu();
    } else if (opened && !play.hidden && e.code === 'Escape') {
      voltar();
    }
  });

  back.addEventListener('click', voltar);
  function voltar() {
    frame.src = 'about:blank';
    play.hidden = true;
    menu.hidden = false;
    playMenuMusic();
  }

  // No Mac os jogos vêm do servidor local. Um jogo aberto antes pode ter deixado
  // o seu próprio service worker, e versões antigas do menu também: tira-os antes de abrir.
  function limparCopiasLocais() {
    if (document.documentElement.dataset.skipPack !== '1') return Promise.resolve();
    var jobs = [];
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      jobs.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
        return Promise.all(regs.map(function (x) { return x.unregister(); }));
      }));
    }
    if (window.caches) {
      jobs.push(caches.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) { return caches.delete(k); }));
      }));
    }
    var limite = new Promise(function (ok) { setTimeout(ok, 1500); });
    return Promise.race([Promise.all(jobs).catch(function () {}), limite]);
  }
  limparCopiasLocais();

  function abrir(id) {
    stopMenuMusic();
    stopOpeningSfx();
    menu.hidden = true;
    play.hidden = false;
    limparCopiasLocais().then(function () {
      // No Mac usa /jogos/ (a mesma pasta): um service worker antigo ainda ativo
      // desviava /games/ para o GitHub e abria a versão publicada.
      var pasta = document.documentElement.dataset.skipPack === '1' ? 'jogos/' : 'games/';
      if (!play.hidden) frame.src = pasta + id + '/';
    });
  }

  var catalogo = document.documentElement.dataset.skipPack === '1' ? 'games.json?t=' + Date.now() : 'games.json';
  fetch(catalogo).then(function (r) { return r.json(); }).then(function (games) {
    games.forEach(function (g, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'icon-btn';
      b.style.setProperty('--accent', g.accent);
      b.innerHTML =
        '<img class="game-icon" src="' + (g.icon || ('icons/' + g.id + '.png')) + '?v=16" alt="' + g.title + '" width="160" height="160">' +
        '<span class="game-name">' + g.title + '</span>';
      b.addEventListener('click', function () { abrir(g.id); });
      b.title = (i + 1) + ' · ' + g.title;
      grid.appendChild(b);
    });
    document.addEventListener('keydown', function (e) {
      if (play.hidden === false) return;
      var n = parseInt(e.key, 10);
      if (n >= 1 && n <= games.length) abrir(games[n - 1].id);
    });
  });

  if (standalone) {
    qrPanel.hidden = true;
    installPanel.hidden = true;
  } else if (mobile) {
    qrPanel.hidden = true;
    installPanel.hidden = false;
  } else {
    qrPanel.hidden = false;
    installPanel.hidden = true;
  }

  var pagesUrl = 'https://oliverbill.github.io/hectorgames-installer/';
  document.getElementById('lan-url').textContent = pagesUrl;

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    window.__heciorInstall = e;
    if (!standalone) {
      installPanel.hidden = false;
      if (mobile) qrPanel.hidden = true;
    }
  });

  installBtn.addEventListener('click', function () {
    var ev = deferredPrompt || window.__heciorInstall;
    if (ev) {
      ev.prompt();
      ev.userChoice.finally(function () {
        deferredPrompt = null;
        window.__heciorInstall = null;
      });
      return;
    }
    if (isAndroid) fillAndroidHelp();
    iosHelp.hidden = false;
  });
  document.getElementById('ios-ok').addEventListener('click', function () {
    iosHelp.hidden = true;
    if (waitingHome) {
      waitingHome = false;
      delete document.documentElement.dataset.justInstalled;
      beginArcade();
    }
  });

  fetch('status.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
    return r.ok ? r.json() : null;
  }).then(function (st) {
    if (!st) { statusEl.textContent = 'jogos locais · atualização diária pelo GitHub Pages'; return; }
    var when = st.checkedAt ? new Date(st.checkedAt * 1000) : null;
    var txt = when ? ('última atualização: ' + when.toLocaleString('pt-BR')) : 'ainda não atualizado';
    if (st.ok === false) txt += ' · falhou, a usar a cópia local';
    statusEl.textContent = txt;
  }).catch(function () {
    statusEl.textContent = 'jogos locais · atualização diária pelo GitHub Pages';
  });
})();
