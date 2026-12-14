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
  var somHint = document.getElementById('som-hint');
  var ambienceWanted = true;
  var somLiberado = false;
  if (agua) agua.volume = 0.55;
  if (fogo) fogo.volume = 0.42;

  function playAmbience() {
    if (!ambienceWanted) return;
    [agua, fogo].forEach(function (a) {
      if (!a) return;
      var p = a.play();
      if (p && p.catch) p.catch(function () {});
    });
  }
  function stopAmbience() {
    [agua, fogo].forEach(function (a) {
      if (a) a.pause();
    });
  }
  function setHint(on) {
    if (somHint) somHint.hidden = !on;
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
          playAmbience();
        });
      }
    } else if (opened) {
      playAmbience();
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
    ambienceWanted = true;
    if (somLiberado) playAmbience();
    else setHint(false);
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

  function beginArcade() {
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
    ambienceWanted = true;
    playAmbience();
  }

  function abrir(id) {
    ambienceWanted = false;
    stopAmbience();
    menu.hidden = true;
    play.hidden = false;
    frame.src = 'games/' + id + '/';
  }

  fetch('games.json').then(function (r) { return r.json(); }).then(function (games) {
    games.forEach(function (g, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'icon-btn';
      b.style.setProperty('--accent', g.accent);
      b.innerHTML =
        '<img class="game-icon" src="' + (g.icon || ('icons/' + g.id + '.png')) + '" alt="' + g.title + '" width="160" height="160">' +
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

  var qrPanel = document.getElementById('qr-panel');
  var installPanel = document.getElementById('install-panel');
  var installBtn = document.getElementById('install');
  var iosHelp = document.getElementById('ios-help');
  var standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  var mobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  var deferredPrompt = null;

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
    if (!standalone) {
      installPanel.hidden = false;
      if (mobile) qrPanel.hidden = true;
    }
  });

  installBtn.addEventListener('click', function () {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.finally(function () { deferredPrompt = null; });
      return;
    }
    iosHelp.hidden = false;
  });
  document.getElementById('ios-ok').addEventListener('click', function () {
    iosHelp.hidden = true;
  });

  fetch('status.json', { cache: 'no-store' }).then(function (r) {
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
