/* Konstruo artifact shim: runs first, before the module's own code.
   - file downloads (xlsx/docx exports) go through the artifact `downloads` capability,
     because the artifact frame ignores <a download> links
   - the sample recordings are embedded and served as blob: URLs
   - an install button appears in the module bar when the Claude desktop app offers it */
(function () {
  'use strict';
  // looked up lazily: outside claude.ai (a plain file or any web host) there is no window.claude,
  // and the browser's own download handling is left alone
  var inClaude = function () { var c = window.claude; return !!(c && typeof c.use === 'function'); };
  var use = function (name) {
    try { return inClaude() ? window.claude.use(name).catch(function () { return null; }) : Promise.resolve(null); }
    catch (e) { return Promise.resolve(null); }
  };

  /* ---- downloads */
  var blobs = new Map();
  var origCreate = URL.createObjectURL;
  URL.createObjectURL = function (obj) {
    var u = origCreate.call(URL, obj);
    if (obj instanceof Blob) blobs.set(u, obj);
    return u;
  };
  var origRevoke = URL.revokeObjectURL;
  URL.revokeObjectURL = function (u) {
    setTimeout(function () { blobs.delete(u); origRevoke.call(URL, u); }, 60000);
  };
  function dataUrlToBlob(href) {
    var m = /^data:([^;,]*)(;base64)?,(.*)$/.exec(href);
    if (!m) return null;
    var raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    var a = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) a[i] = raw.charCodeAt(i);
    return new Blob([a], { type: m[1] || 'application/octet-stream' });
  }
  function notify(text) {
    var n = document.createElement('div');
    n.className = 'k-ui k-toast';
    n.setAttribute('role', 'status');
    n.textContent = text;
    n.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483000;padding:10px 16px;border-radius:10px;background:#1b1f27;color:#e7eaf0;border:1px solid #2c323d;font:500 13px/1.4 Inter,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4)';
    document.body.appendChild(n);
    setTimeout(function () { n.remove(); }, 4200);
  }
  function save(filename, blob) {
    use('downloads').then(function (d) {
      if (!d) { notify('A letöltés itt nem érhető el. Nyisd meg a modult a claude.ai-on vagy a telepített appban.'); return; }
      d.save({ filename: filename, data: blob }).catch(function (e) {
        var c = e && e.code;
        if (c === 'declined') return;
        if (c === 'rate_limited') notify('Egy letöltés már folyamatban van. Próbáld újra pár másodperc múlva.');
        else notify('A fájlt nem sikerült menteni (' + (c || 'ismeretlen hiba') + ').');
      });
    });
  }
  var origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var href = this.getAttribute('href') || '';
    if (inClaude() && this.hasAttribute('download') && /^(blob:|data:)/.test(href)) {
      var blob = blobs.get(href) || (href.indexOf('data:') === 0 ? dataUrlToBlob(href) : null);
      var name = this.getAttribute('download') || 'konstruo-export';
      if (blob) { save(name, blob); return; }
    }
    return origClick.apply(this, arguments);
  };
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest && ev.target.closest('a[download]');
    if (!a || !inClaude()) return;
    var href = a.getAttribute('href') || '';
    if (!/^(blob:|data:)/.test(href)) return;
    var blob = blobs.get(href) || (href.indexOf('data:') === 0 ? dataUrlToBlob(href) : null);
    if (!blob) return;
    ev.preventDefault();
    save(a.getAttribute('download') || 'konstruo-export', blob);
  }, true);

  /* ---- embedded sample recordings (Jegyzőkönyv) */
  var audio = window.__KONSTRUO_AUDIO || {};
  var audioUrls = {};
  window.__KAUDIO_BLOB = function (n) { return audio[n] ? dataUrlToBlob(audio[n]) : null; };
  window.__KAUDIO_URL = function (n) {
    if (!audio[n]) return null;
    if (!audioUrls[n]) audioUrls[n] = origCreate.call(URL, window.__KAUDIO_BLOB(n));
    return audioUrls[n];
  };

  /* ---- install button in the module bar */
  function addInstall() {
    use('desktop').then(function (desktop) {
      var inst = desktop && desktop.install;
      if (!inst) return;
      inst.state().then(function (state) {
        if (state !== 'available' && state !== 'installed') return;
        var bar = document.querySelector('.k-guide');
        if (!bar || document.querySelector('.k-install')) return;
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'k-btn k-install';
        var label = function (s) { b.textContent = s === 'installed' ? 'Megnyitás appként' : 'Telepítés'; b.dataset.state = s; };
        label(state);
        b.addEventListener('click', function () {
          var open = b.dataset.state === 'installed' && inst.open;
          (open ? inst.open() : inst.request()).then(function (r) {
            if (r === 'installed') label('installed');
          }).catch(function () {});
        });
        bar.parentNode.insertBefore(b, bar);
      }).catch(function () {});
    });
  }
  var tries = 0;
  (function wait() {
    if (document.querySelector('.k-guide')) return addInstall();
    if (++tries < 40) setTimeout(wait, 250);
  })();
})();
