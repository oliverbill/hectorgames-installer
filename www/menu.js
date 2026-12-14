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

  function showMenu() {
    if (opened) return;
    opened = true;
    boot.hidden = true;
    menu.hidden = false;
    play.hidden = true;
    try { intro.pause(); } catch (e) {}
  }

  intro.addEventListener('ended', function () {
    if (intro.duration && intro.duration > 0.4) showMenu();
  });
  skip.addEventListener('click', showMenu);
  intro.addEventListener('canplay', function () {
    var p = intro.play();
    if (p && p.catch) p.catch(function () {});
  });
  if (intro.readyState >= 2) {
    var p0 = intro.play();
    if (p0 && p0.catch) p0.catch(function () {});
  }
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
  }

  function abrir(id) {
    menu.hidden = true;
    play.hidden = false;
    frame.src = 'games/' + id + '/';
  }

  fetch('games.json').then(function (r) { return r.json(); }).then(function (games) {
    games.forEach(function (g, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'card';
      b.style.setProperty('--accent', g.accent);
      b.innerHTML = '<h2>' + g.title + '</h2><p>' + g.blurb + '</p>';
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
