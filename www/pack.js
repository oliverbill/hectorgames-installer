(function () {
  'use strict';

  var CACHE_SHELL = 'hecior-arcade-v12';
  var CACHE_GAMES = 'hecior-games-v1';
  var overlay = document.getElementById('pack');
  var msg = document.getElementById('pack-msg');
  var bar = document.getElementById('pack-bar');
  var detail = document.getElementById('pack-detail');
  var errEl = document.getElementById('pack-error');
  var retry = document.getElementById('pack-retry');
  var installBtn = document.getElementById('pack-install');
  var confirmBox = document.getElementById('pack-confirm');
  var confirmText = document.getElementById('pack-confirm-text');
  var confirmYes = document.getElementById('pack-confirm-yes');
  var confirmNo = document.getElementById('pack-confirm-no');
  var uninstallBtn = document.getElementById('uninstall');
  var updateBtn = document.getElementById('update');
  var menuActions = document.getElementById('menu-actions');
  var lastAction = 'install';
  var lockForm = document.getElementById('pack-lock');
  var pinInput = document.getElementById('pack-pin');
  var lockError = document.getElementById('pack-lock-error');
  var KEY = 'heciorPack';
  var UNLOCK_KEY = 'heciorUnlock';
  var PIN = '260683';
  var HOME_KEY = 'heciorHome';
  var pendingPack = null;
  var homeBox = document.getElementById('pack-home');
  var homeText = document.getElementById('pack-home-text');
  var homeAdd = document.getElementById('pack-home-add');
  var homeChrome = document.getElementById('pack-home-chrome');
  var homeHint = document.getElementById('pack-home-hint');
  var homeSkip = document.getElementById('pack-home-skip');
  var goneBox = document.getElementById('pack-gone');
  var goneText = document.getElementById('pack-gone-text');
  var goneSteps = document.getElementById('pack-gone-steps');
  var goneClose = document.getElementById('pack-gone-close');

  function isStandalone() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }
  function isIOS() {
    return /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isAndroid() {
    return /Android/i.test(navigator.userAgent);
  }
  function isWebView() {
    var ua = navigator.userAgent || '';
    return /; wv\)/.test(ua) || /\bWV\b/.test(ua);
  }
  function homeDone() {
    try { return localStorage.getItem(HOME_KEY) === '1'; } catch (e) { return false; }
  }
  function markHomeDone() {
    try { localStorage.setItem(HOME_KEY, '1'); } catch (e) {}
  }
  function hideHome() {
    if (homeBox) homeBox.hidden = true;
    if (goneBox) goneBox.hidden = true;
  }
  function installEvent() {
    return window.__heciorInstall || null;
  }

  function fmt(n) {
    if (n >= 1073741824) return (n / 1073741824).toFixed(1).replace('.', ',') + ' GB';
    if (n >= 1048576) return Math.round(n / 1048576) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }

  function fail(text) {
    overlay.classList.add('pack-fail');
    errEl.hidden = false;
    errEl.textContent = text;
    retry.hidden = false;
    bar.hidden = true;
    installBtn.hidden = true;
    confirmBox.hidden = true;
    if (lockForm) lockForm.hidden = true;
    hideHome();
    msg.textContent = lastAction !== 'install' ? 'Não foi possível atualizar' : 'Não foi possível instalar';
  }

  function unlocked() {
    try { return sessionStorage.getItem(UNLOCK_KEY) === '1'; } catch (e) { return false; }
  }

  function markUnlocked() {
    try { sessionStorage.setItem(UNLOCK_KEY, '1'); } catch (e) {}
  }

  function showLock(pack) {
    pendingPack = pack;
    overlay.hidden = false;
    overlay.classList.remove('pack-fail');
    errEl.hidden = true;
    retry.hidden = true;
    bar.hidden = true;
    bar.value = 0;
    confirmBox.hidden = true;
    installBtn.hidden = true;
    hideHome();
    lockForm.hidden = false;
    lockError.hidden = true;
    pinInput.value = '';
    msg.textContent = 'Digite a senha para abrir';
    detail.textContent = '';
    setTimeout(function () {
      try { pinInput.focus(); } catch (e) {}
    }, 50);
  }

  function showOffer(pack) {
    pendingPack = pack;
    overlay.hidden = false;
    overlay.classList.remove('pack-fail');
    errEl.hidden = true;
    retry.hidden = true;
    bar.hidden = true;
    bar.value = 0;
    confirmBox.hidden = true;
    if (lockForm) lockForm.hidden = true;
    hideHome();
    installBtn.hidden = false;
    installBtn.textContent = 'Instalar (' + fmt(pack.bytes) + ')';
    msg.textContent = 'Instalar os jogos neste aparelho';
    detail.textContent = fmt(pack.bytes) + ' no total';
  }

  function showConfirm(pack) {
    installBtn.hidden = true;
    confirmBox.hidden = false;
    confirmText.textContent =
      'Baixar todos os jogos do GitHub para este aparelho? São ' + fmt(pack.bytes) +
      '. Precisa de internet nesta primeira vez.';
  }

  function setProgress(done, total, label) {
    var pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
    bar.value = pct;
    bar.max = 100;
    detail.textContent = label || (fmt(done) + ' de ' + fmt(total) + ' · ' + pct + '%');
  }

  function encodePath(file) {
    return String(file).split('/').map(encodeURIComponent).join('/');
  }

  function sourceUrl(pack, gameId, file) {
    var origin = (pack && pack.pagesOrigin) || 'https://oliverbill.github.io';
    return origin.replace(/\/$/, '') + '/' + encodePath(gameId) + '/' + encodePath(file);
  }

  function destUrl(gameId, file) {
    return new URL('games/' + gameId + '/' + (file || 'index.html'), location.href).href;
  }

  function persistStore() {
    if (!navigator.storage || !navigator.storage.persist) return Promise.resolve(false);
    return navigator.storage.persist().catch(function () { return false; });
  }

  function checkSpace(need) {
    if (!navigator.storage || !navigator.storage.estimate) {
      return Promise.resolve({ ok: true, unknown: true, need: need });
    }
    return navigator.storage.estimate().then(function (est) {
      var quota = est.quota || 0;
      var usage = est.usage || 0;
      var free = Math.max(0, quota - usage);
      var known = quota > 0;
      return {
        ok: !known || free >= need,
        unknown: !known,
        quota: quota,
        usage: usage,
        free: free,
        need: need
      };
    });
  }

  function spaceError(need, free) {
    return (
      'Não há espaço suficiente neste dispositivo.\n' +
      'Precisa de ' + fmt(need) + ' livres e só há ' + fmt(free) + '.\n' +
      'Libera espaço e tenta de novo.'
    );
  }

  function putAll(cache, items, onOne) {
    var i = 0;
    var running = 0;
    var limit = 3;
    var done = 0;
    var bytes = 0;

    return new Promise(function (resolve, reject) {
      function next() {
        if (done === items.length) {
          resolve(bytes);
          return;
        }
        if (i >= items.length || running >= limit) return;
        var item = items[i++];
        running++;
        fetch(item.src, { cache: 'no-store' }).then(function (res) {
          if (res.status === 404) return null;
          if (!res.ok) throw new Error('falhou ' + item.src + ' (' + res.status + ')');
          return res.blob().then(function (blob) {
            var headers = new Headers(res.headers);
            var stored = new Response(blob, {
              status: res.status,
              statusText: res.statusText,
              headers: headers
            });
            var puts = [cache.put(item.dest, stored.clone())];
            if (item.alias) {
              puts.push(cache.put(item.alias, stored));
            }
            return Promise.all(puts);
          });
        }).then(function () {
          running--;
          done++;
          bytes += item.bytes || 0;
          if (onOne) onOne(bytes, item);
          next();
          next();
        }).catch(function (err) {
          reject(err);
        });
        if (running < limit) next();
      }
      next();
    });
  }

  function alreadyInstalled(pack) {
    try {
      if (localStorage.getItem(KEY) === pack.version) return Promise.resolve(true);
    } catch (e) {}
    return caches.open(CACHE_GAMES).then(function (c) {
      return c.match(destUrl(pack.games[0].id, 'index.html'));
    }).then(function (hit) { return !!hit; });
  }

  function bust(url, token) {
    if (!token) return url;
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + 't=' + token;
  }

  function packItems(pack, token) {
    var items = [];
    pack.shell.files.forEach(function (f) {
      var dest = new URL(f.path, location.href).href;
      items.push({
        src: bust(dest, token),
        dest: dest,
        bytes: f.bytes,
        label: f.path
      });
    });
    pack.games.forEach(function (g) {
      g.files.forEach(function (f) {
        var dest = destUrl(g.id, f.path);
        var item = {
          src: bust(sourceUrl(pack, g.id, f.path), token),
          dest: dest,
          bytes: f.bytes,
          label: g.title
        };
        if (f.path === 'index.html') {
          item.alias = new URL('games/' + g.id + '/', location.href).href;
        }
        items.push(item);
      });
    });
    return items;
  }

  function applyPack(pack, mode) {
    lastAction = mode;
    overlay.hidden = false;
    errEl.hidden = true;
    retry.hidden = true;
    installBtn.hidden = true;
    confirmBox.hidden = true;
    if (lockForm) lockForm.hidden = true;
    hideHome();
    bar.hidden = false;
    overlay.classList.remove('pack-fail');
    msg.textContent = mode === 'update'
      ? 'A atualizar os jogos. O progresso fica neste aparelho…'
      : 'Verificando espaço neste aparelho…';
    bar.value = 0;
    detail.textContent = 'precisa de ' + fmt(pack.bytes);

    var overhead = Math.ceil(pack.bytes * 0.15) + 8 * 1024 * 1024;
    var need = pack.bytes + overhead;
    var token = mode === 'update' ? String(Date.now()) : '';

    return persistStore().then(function () {
      return checkSpace(need);
    }).then(function (sp) {
      if (!sp.ok) {
        fail(spaceError(need, sp.free));
        return;
      }
      msg.textContent = mode === 'update'
        ? 'A baixar a última versão dos jogos…'
        : 'Copiando os jogos para este aparelho…';
      var items = packItems(pack, token);
      return caches.open(CACHE_SHELL).then(function (shellCache) {
        return caches.open(CACHE_GAMES).then(function (gameCache) {
          var total = items.reduce(function (s, it) { return s + (it.bytes || 0); }, 0);
          var lastLabel = '';
          return putAll({
            put: function (dest, res) {
              var path = String(dest);
              var cache = path.indexOf('/games/') >= 0 ? gameCache : shellCache;
              return cache.put(dest, res);
            }
          }, items, function (bytes, item) {
            if (item.label !== lastLabel) lastLabel = item.label;
            setProgress(bytes, total, lastLabel + ' · ' + fmt(bytes) + ' / ' + fmt(total));
          }).catch(function (err) {
            if (err && (err.name === 'QuotaExceededError' || /quota/i.test(String(err)))) {
              fail(
                'Não há espaço suficiente neste dispositivo.\n' +
                'O Safari recusou gravar os jogos. Libera espaço e tenta de novo.'
              );
              return Promise.reject({ handled: true });
            }
            fail(
              (mode === 'update' ? 'A atualização falhou: ' : 'A cópia falhou: ') +
              (err && err.message ? err.message : err) +
              '\nPrecisa de internet.'
            );
            return Promise.reject({ handled: true });
          });
        });
      }).then(function () {
        try { localStorage.setItem(KEY, pack.version); } catch (e) {}
        if (navigator.storage && navigator.storage.persist) {
          navigator.storage.persist().catch(function () {});
        }
        if (mode === 'update') {
          msg.textContent = 'Jogos atualizados. O progresso ficou neste aparelho.';
          detail.textContent = '';
          bar.hidden = true;
          setTimeout(function () { location.reload(); }, 900);
          return;
        }
        finishCopy();
      });
    });
  }

  function install(pack) {
    return applyPack(pack, 'install');
  }

  function runUpdate() {
    lastAction = 'update';
    overlay.hidden = false;
    errEl.hidden = true;
    retry.hidden = true;
    installBtn.hidden = true;
    confirmBox.hidden = true;
    if (lockForm) lockForm.hidden = true;
    hideHome();
    bar.hidden = true;
    overlay.classList.remove('pack-fail');
    msg.textContent = 'A procurar a última versão…';
    detail.textContent = '';
    return fetch('pack.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('pack.json ' + r.status);
      return r.json();
    }).then(function (pack) {
      pendingPack = pack;
      return applyPack(pack, 'update');
    }).catch(function (err) {
      if (err && err.handled) return;
      fail('Não consegui ler a lista de jogos. Liga a internet e tenta de novo.');
    });
  }

  // No Mac quem atualiza é o servidor local (bin/update.py); aqui só se pede e se espera.
  function runLocalUpdate() {
    lastAction = 'local';
    document.documentElement.dataset.updating = '1';
    // O vídeo e os sons ocupam as poucas ligações que o Safari abre ao servidor:
    // solta-os, senão o pedido do progresso fica na fila. A página recarrega no fim.
    Array.prototype.forEach.call(document.querySelectorAll('video, audio'), function (m) {
      m.pause();
      m.removeAttribute('src');
      m.innerHTML = '';
      m.load();
    });
    overlay.hidden = false;
    overlay.classList.remove('pack-fail');
    errEl.hidden = retry.hidden = installBtn.hidden = confirmBox.hidden = true;
    bar.hidden = false;
    bar.value = 0;
    if (lockForm) lockForm.hidden = true;
    hideHome();
    msg.textContent = 'A atualizar os jogos neste computador…';
    detail.textContent = 'Pode levar alguns minutos.';
    function esperar() {
      // ?t= único: um service worker antigo guardaria a 1.ª resposta e repetia-a para sempre.
      return fetch('atualizar?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (st) {
        if (st.total) {
          bar.value = Math.round(st.done / st.total * 100);
          if (st.running && st.title) detail.textContent = st.title + ' · ' + (st.done + 1) + ' de ' + st.total;
        }
        if (st.running) return new Promise(function (ok) { setTimeout(ok, 700); }).then(esperar);
        if (!st.ok) throw new Error('update');
      });
    }
    return fetch('atualizar', { method: 'POST' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return esperar();
    }).then(function () {
      msg.textContent = 'Jogos atualizados.';
      detail.textContent = '';
      bar.value = 100;
      setTimeout(function () { location.reload(); }, 1500);
    }).catch(function () {
      fail('A atualização falhou. Os jogos que já tinhas continuam aqui. Liga a internet e tenta de novo, ou recarrega a página para voltar ao menu.');
    });
  }

  function paintHome() {
    var ev = installEvent();
    if (homeChrome) {
      homeChrome.hidden = !(isAndroid() && isWebView());
      homeChrome.href = 'intent://oliverbill.github.io/hectorgames-installer/#Intent;scheme=https;package=com.android.chrome;end';
    }
    if (isIOS()) {
      if (homeAdd) homeAdd.hidden = true;
      if (homeText) {
        homeText.textContent =
          'Os jogos já estão neste aparelho. No Safari: Compartilhar → Adicionar à Tela de Início → Hecior games.';
      }
      if (homeHint) homeHint.textContent = '';
      return;
    }
    if (isAndroid() && isWebView()) {
      if (homeAdd) homeAdd.hidden = true;
      if (homeText) {
        homeText.textContent =
          'Este browser não cria o ícone. Abre no Chrome e toca em Adicionar à tela inicial.';
      }
      if (homeHint) homeHint.textContent = '';
      return;
    }
    if (homeAdd) homeAdd.hidden = false;
    if (ev) {
      if (homeText) homeText.textContent = 'Os jogos já estão neste aparelho. Toca para criar o ícone na tela inicial.';
      if (homeHint) homeHint.textContent = '';
    } else {
      if (homeText) homeText.textContent = 'Os jogos já estão neste aparelho. Toca para criar o ícone na tela inicial.';
      if (homeHint) {
        homeHint.textContent = isAndroid()
          ? 'Se não abrir a janela: no Chrome toca em ⋮ e escolhe Instalar app.'
          : '';
      }
    }
  }

  function showHomeStep() {
    if (isStandalone() || homeDone()) {
      ready(true);
      return;
    }
    overlay.hidden = false;
    overlay.classList.remove('pack-fail');
    errEl.hidden = true;
    retry.hidden = true;
    bar.hidden = true;
    installBtn.hidden = true;
    confirmBox.hidden = true;
    if (lockForm) lockForm.hidden = true;
    if (goneBox) goneBox.hidden = true;
    homeBox.hidden = false;
    msg.textContent = 'Criar o ícone na tela inicial';
    detail.textContent = '';
    paintHome();
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      paintHome();
      if (installEvent() || tries >= 8) clearInterval(timer);
    }, 500);
  }

  function finishCopy() {
    showHomeStep();
  }

  function ready(installed, justCopied) {
    overlay.hidden = true;
    document.documentElement.dataset.pack = 'ready';
    if (installed) document.documentElement.dataset.installed = '1';
    else delete document.documentElement.dataset.installed;
    if (justCopied) document.documentElement.dataset.justInstalled = '1';
    else delete document.documentElement.dataset.justInstalled;
    if (uninstallBtn) uninstallBtn.hidden = !installed;
    if (updateBtn) updateBtn.hidden = !installed;
    if (menuActions) menuActions.hidden = !installed;
    document.dispatchEvent(new Event('hecior-ready'));
  }

  function wipeSite() {
    var jobs = [];
    if (window.caches && caches.keys) {
      jobs.push(caches.keys().then(function (keys) {
        return Promise.all(keys.map(function (k) { return caches.delete(k); }));
      }));
    }
    if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
      jobs.push(navigator.serviceWorker.getRegistrations().then(function (regs) {
        return Promise.all(regs.map(function (r) { return r.unregister(); }));
      }));
    }
    try {
      localStorage.removeItem(KEY);
      localStorage.removeItem(UNLOCK_KEY);
      localStorage.removeItem(HOME_KEY);
    } catch (e) {}
    delete document.documentElement.dataset.installed;
    delete document.documentElement.dataset.justInstalled;
    delete document.documentElement.dataset.pack;
    if (uninstallBtn) uninstallBtn.hidden = true;
    if (updateBtn) updateBtn.hidden = true;
    if (menuActions) menuActions.hidden = true;
    return Promise.all(jobs);
  }

  function showGone() {
    var boot = document.getElementById('boot');
    var menu = document.getElementById('menu');
    var play = document.getElementById('play');
    if (boot) boot.hidden = true;
    if (menu) menu.hidden = true;
    if (play) play.hidden = true;
    overlay.hidden = false;
    overlay.classList.remove('pack-fail');
    errEl.hidden = true;
    retry.hidden = true;
    bar.hidden = true;
    installBtn.hidden = true;
    confirmBox.hidden = true;
    if (lockForm) lockForm.hidden = true;
    if (homeBox) homeBox.hidden = true;
    goneBox.hidden = false;
    msg.textContent = 'Tirar o ícone da tela inicial';
    detail.textContent = '';
    if (isStandalone() && isAndroid()) {
      goneText.textContent = 'Os jogos foram apagados. Para tirar o ícone, confirma no menu desta janela:';
      goneSteps.innerHTML =
        '<li>Toca nos <b>três pontos</b> (⋮) no canto desta janela</li>' +
        '<li>Escolhe <b>Desinstalar</b></li>' +
        '<li>Confirma</li>';
    } else if (isAndroid()) {
      goneText.textContent = 'Os jogos foram apagados. Para tirar o ícone da tela inicial:';
      goneSteps.innerHTML =
        '<li>Segura o ícone <b>Hecior</b> na tela inicial</li>' +
        '<li>Escolhe <b>Desinstalar</b></li>' +
        '<li>Confirma</li>';
    } else if (isIOS()) {
      goneText.textContent = 'Os jogos foram apagados. Para tirar o ícone da tela inicial:';
      goneSteps.innerHTML =
        '<li>Segura o ícone <b>Hecior</b> na tela inicial</li>' +
        '<li>Escolhe <b>Remover o App</b></li>' +
        '<li>Confirma</li>';
    } else {
      goneText.textContent = 'Os jogos foram apagados neste aparelho.';
      goneSteps.innerHTML = '';
    }
  }

  function uninstall() {
    if (!window.confirm('Apagar os jogos neste aparelho? Depois mostramos como tirar o ícone da tela inicial.')) return;
    wipeSite().then(showGone).catch(showGone);
  }

  function proceed(pack) {
    return alreadyInstalled(pack).then(function (yes) {
      if (yes) {
        if (!isStandalone() && !homeDone()) showHomeStep();
        else ready(true);
        return;
      }
      showOffer(pack);
    });
  }

  function start() {
    var host = location.hostname;
    if ((host === '127.0.0.1' || host === 'localhost') && location.search.indexOf('instalar') < 0) {
      ready(false);
      return;
    }
    if (!unlocked()) showLock(null);
    fetch('pack.json', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('pack.json ' + r.status);
      return r.json();
    }).then(function (pack) {
      pendingPack = pack;
      if (unlocked()) return proceed(pack);
      if (lockForm && !lockForm.hidden) return;
      showLock(pack);
    }).catch(function (err) {
      if (err && err.handled) return;
      fail('Não consegui ler a lista de jogos. Liga a internet e tenta de novo.');
    });
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__heciorInstall = e;
    paintHome();
  });
  window.addEventListener('appinstalled', function () {
    window.__heciorInstall = null;
    markHomeDone();
    ready(true);
  });
  if (homeAdd) {
    homeAdd.addEventListener('click', function () {
      var ev = installEvent();
      if (!ev) {
        paintHome();
        return;
      }
      ev.prompt();
      ev.userChoice.then(function (choice) {
        window.__heciorInstall = null;
        if (choice && choice.outcome === 'accepted') {
          markHomeDone();
          ready(true);
        } else {
          paintHome();
        }
      }).catch(function () {
        paintHome();
      });
    });
  }
  if (homeSkip) {
    homeSkip.addEventListener('click', function () {
      markHomeDone();
      ready(true);
    });
  }
  if (goneClose) {
    goneClose.addEventListener('click', function () {
      try { window.close(); } catch (e) {}
      location.reload();
    });
  }
  if (lockForm) {
    lockForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var typed = String(pinInput.value || '').replace(/\s/g, '');
      if (typed === PIN) {
        markUnlocked();
        lockError.hidden = true;
        pinInput.value = '';
        if (pendingPack) proceed(pendingPack);
        else {
          msg.textContent = 'A abrir…';
          lockForm.hidden = true;
        }
        return;
      }
      lockError.hidden = false;
      pinInput.value = '';
      try { pinInput.focus(); } catch (err) {}
    });
  }
  installBtn.addEventListener('click', function () {
    if (pendingPack) showConfirm(pendingPack);
  });
  confirmYes.addEventListener('click', function () {
    if (pendingPack) install(pendingPack);
  });
  confirmNo.addEventListener('click', function () {
    confirmBox.hidden = true;
    installBtn.hidden = false;
  });
  retry.addEventListener('click', function () {
    if (lastAction === 'local') runLocalUpdate();
    else if (lastAction === 'update') runUpdate();
    else start();
  });
  if (updateBtn) {
    updateBtn.addEventListener('click', function () {
      if (!window.confirm('Baixar a última versão de todos os jogos? O teu progresso fica neste aparelho.')) return;
      if (document.documentElement.dataset.skipPack === '1') runLocalUpdate();
      else runUpdate();
    });
  }
  if (uninstallBtn) {
    uninstallBtn.addEventListener('click', uninstall);
  }

  // No app instalado na tela inicial (standalone), reabrir o ícone retoma o
  // WKWebView da sessão anterior em memória — não é uma navegação nova, então
  // o browser nunca refaz o byte-check do sw.js sozinho (só faz isso em
  // navegação, e no máximo 1x/24h). Sem isto, o shell (index.html/pack.js/
  // menu.js, incluindo o próprio botão "Atualizar jogos") fica preso na
  // versão do dia da instalação para sempre — só uma navegação de verdade
  // (abrir pelo Safari normal, fora do modo standalone) pedia o sw.js de
  // novo e via a versão nova. checarAtualizacao() força esse byte-check toda
  // vez que o app volta ao primeiro plano.
  var swReg = null;
  function checarAtualizacao() {
    if (swReg && swReg.update) swReg.update().catch(function () {});
  }
  if (document.documentElement.dataset.skipPack === '1') {
    // No Mac os ficheiros já são locais: sem service worker (o menu.js tira os antigos).
    start();
  } else if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).then(function (reg) {
      swReg = reg;
      checarAtualizacao();
    }).finally(start);
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') checarAtualizacao();
    });
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) checarAtualizacao();
    });
    // WindowClient.navigate() (usado em sw.js no 'activate') não é
    // confiável no Safari — o controllerchange é o caminho que funciona em
    // todo browser: assim que o novo SW assume, recarrega esta janela uma
    // única vez para trocar o código em memória pelo recém-ativado.
    var recarregando = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (recarregando) return;
      recarregando = true;
      location.reload();
    });
  } else {
    fail('Este browser não guarda apps HTML. Abre no Safari ou no Chrome.');
  }
})();
