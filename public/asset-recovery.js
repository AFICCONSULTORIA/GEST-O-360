(function () {
  var STORAGE_KEY = 'gestao360_stale_chunk_reload_at';
  var COOLDOWN_MS = 30000;
  var recovering = false;

  function canReload() {
    try {
      var last = Number(sessionStorage.getItem(STORAGE_KEY) || '0');
      if (Date.now() - last < COOLDOWN_MS) return false;
      sessionStorage.setItem(STORAGE_KEY, String(Date.now()));
      return true;
    } catch (e) {
      return true;
    }
  }

  function recover(failedUrl) {
    if (recovering) return;
    if (!canReload()) return;
    recovering = true;

    var tasks = [];

    // Revalida o asset que falhou direto na rede para sobrescrever eventual 404 em cache HTTP
    if (failedUrl && typeof fetch === 'function') {
      tasks.push(
        fetch(failedUrl, { cache: 'reload', credentials: 'same-origin' }).catch(function () {})
      );
    }

    // Limpa caches legados de Service Worker que possam reter index.html ou assets antigos
    if ('caches' in window) {
      tasks.push(
        window.caches
          .keys()
          .then(function (keys) {
            return Promise.all(
              keys.map(function (k) {
                if (k === 'gestao360-hashed-assets' || k.indexOf('workbox-precache') === 0) {
                  return window.caches.delete(k).catch(function () {});
                }
              })
            );
          })
          .catch(function () {})
      );
    }

    // Pede atualização do Service Worker antes do reload
    if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
      tasks.push(
        navigator.serviceWorker
          .getRegistrations()
          .then(function (regs) {
            return Promise.all(
              regs.map(function (reg) {
                return reg.update().catch(function () {});
              })
            );
          })
          .catch(function () {})
      );
    }

    Promise.all(tasks).finally(function () {
      window.location.reload();
    });
  }

  window.addEventListener(
    'error',
    function (event) {
      var target = event && event.target;
      if (!target || !target.tagName) return;
      if (target.tagName === 'LINK') {
        var href = target.getAttribute('href') || target.href || '';
        if (target.rel === 'stylesheet' && href.indexOf('/assets/') !== -1) {
          recover(target.href || href);
        }
      } else if (target.tagName === 'SCRIPT') {
        var src = target.getAttribute('src') || target.src || '';
        if (src.indexOf('/assets/') !== -1) {
          recover(target.src || src);
        }
      }
    },
    true
  );
})();
