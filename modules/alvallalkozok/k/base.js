/* Konstruo önálló modulok közös segédei (Alvállalkozók, Anyagpiac). Mindkét modulban ugyanez a fájl.
   - mintaadat + saját módosítások tárolása a böngészőben (localStorage, ha nem érhető el: memória)
   - dátumok a mai naphoz képest, magyar formázás
   - letöltés (a claude.ai keretben az artifact-shim veszi át), vágólap, értesítés
   - saját párbeszédablak és megerősítés (böngésző-alert, -confirm, -prompt nincs)
   - oldalsáv telefonon, egyszerű hash-útvonalak */
(function () {
  'use strict';
  var A = window.KApp = {};

  /* ---- szöveg */
  A.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  A.fold = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
  A.uid = function (p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  /* ---- dátumok: ISO (ÉÉÉÉ-HH-NN) helyi idő szerint */
  function iso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  A.today = function () { return iso(new Date()); };
  A.addDays = function (n, from) {
    var d = from ? new Date(from + 'T12:00:00') : new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + n);
    return iso(d);
  };
  A.daysFromToday = function (s) {
    if (!s) return null;
    var a = new Date(s + 'T12:00:00'), b = new Date(A.today() + 'T12:00:00');
    return Math.round((a - b) / 864e5);
  };
  var MONTHS = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
  A.fmtDate = function (s) {
    if (!s) return '';
    var p = s.split('-');
    return p[0] + '. ' + p[1] + '. ' + p[2] + '.';
  };
  A.fmtDateLong = function (s) {
    if (!s) return '';
    var p = s.split('-');
    return p[0] + '. ' + MONTHS[+p[1] - 1] + ' ' + (+p[2]) + '.';
  };
  /* „2026. december 22-ig”, de „2027. január 1-jéig” (elsejéig): a magyar toldalék a nap számához igazodik */
  A.fmtDateIg = function (s) {
    if (!s) return '';
    var p = s.split('-'), d = +p[2];
    return p[0] + '. ' + MONTHS[+p[1] - 1] + ' ' + d + (d === 1 ? '-jéig' : '-ig');
  };
  /* „2026. december 28-ától”: a rag a nap sorszámnevének hangrendjéhez igazodik
     (elsejétől, másodikától, negyedikétől, huszonegyedikétől, harmincadikától) */
  var TOL_BACK = [2, 3, 6, 8, 13, 16, 18, 20, 23, 26, 28, 30];
  A.dayTol = function (d) { d = +d; return d + '-' + (d === 1 ? 'jétől' : TOL_BACK.indexOf(d) > -1 ? 'ától' : 'étől'); };
  A.fmtDateTol = function (s) {
    if (!s) return '';
    var p = s.split('-');
    return p[0] + '. ' + MONTHS[+p[1] - 1] + ' ' + A.dayTol(p[2]);
  };
  /* relatív idő a mai naphoz képest: „Most szabad”, „5 nap múlva”, „3 hét múlva” (toldalék nélkül, mindig helyes) */
  A.relDays = function (n) {
    if (n == null) return '';
    if (n <= 0) return 'most';
    if (n === 1) return 'holnap';
    if (n < 14) return n + ' nap múlva';
    if (n < 63) return Math.round(n / 7) + ' hét múlva';
    return Math.round(n / 30) + ' hónap múlva';
  };

  /* ---- számok, pénz */
  A.fmtNum = function (n) {
    if (n == null || n === '' || isNaN(n)) return '';
    var s = (Math.round(n * 100) / 100).toString().split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return s.join(',');
  };
  A.fmtFt = function (n) { return A.fmtNum(n) + ' Ft'; };

  /* ---- tároló: a mintaadat minden betöltéskor frissen készül (a dátumok a mai naphoz igazodnak),
     a böngészőben csak a felhasználó módosításai maradnak meg: szerkesztett, törölt és új elemek. */
  A.store = function (key, seedFn) {
    var mem = null;
    function read() {
      if (mem) return mem;
      var raw = null;
      try { raw = localStorage.getItem(key); } catch (e) { raw = null; }
      try { mem = raw ? JSON.parse(raw) : null; } catch (e) { mem = null; }
      if (!mem || typeof mem !== 'object') mem = {};
      mem.edited = mem.edited || {}; mem.deleted = mem.deleted || []; mem.added = mem.added || [];
      return mem;
    }
    function write() {
      try { localStorage.setItem(key, JSON.stringify(mem)); } catch (e) { /* privát ablak: memóriában marad */ }
    }
    var api = {
      all: function () {
        var s = read(), out = [];
        seedFn().forEach(function (it) {
          if (s.deleted.indexOf(it.id) > -1) return;
          out.push(s.edited[it.id] ? Object.assign({}, it, s.edited[it.id]) : it);
        });
        return out.concat(s.added);
      },
      get: function (id) { return api.all().filter(function (x) { return x.id === id; })[0] || null; },
      save: function (obj) {
        var s = read();
        var isSeed = seedFn().some(function (x) { return x.id === obj.id; });
        if (isSeed) s.edited[obj.id] = obj;
        else {
          var i = s.added.findIndex(function (x) { return x.id === obj.id; });
          if (i > -1) s.added[i] = obj; else s.added.push(obj);
        }
        write();
        return obj;
      },
      remove: function (id) {
        var s = read();
        if (seedFn().some(function (x) { return x.id === id; })) { s.deleted.push(id); delete s.edited[id]; }
        else s.added = s.added.filter(function (x) { return x.id !== id; });
        write();
      },
      reset: function () {
        mem = { edited: {}, deleted: [], added: [] };
        try { localStorage.removeItem(key); } catch (e) {}
      },
      changed: function () { var s = read(); return Object.keys(s.edited).length + s.deleted.length + s.added.length; }
    };
    return api;
  };

  /* ---- letöltés: <a download> + blob. A claude.ai keretben az artifact-shim a mentési párbeszédre cseréli. */
  A.download = function (name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var u = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = u; a.download = name; a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); URL.revokeObjectURL(u); }, 1500);
  };
  A.copy = function (text) {
    function legacy() {
      var t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(t); t.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      t.remove();
      return ok;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacy(); });
    }
    return Promise.resolve(legacy());
  };
  A.slug = function (s) {
    return A.fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'konstruo';
  };
  /* .eml: a levelezőprogram piszkozatként nyitja meg (X-Unsent), elküldeni semmit nem küld */
  A.eml = function (to, subject, body) {
    var b64 = btoa(unescape(encodeURIComponent(subject)));
    return ['To: ' + to, 'Subject: =?UTF-8?B?' + b64 + '?=', 'X-Unsent: 1', 'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit', '', body.replace(/\r?\n/g, '\r\n')].join('\r\n');
  };
  /* Excel-kompatibilis CSV: UTF-8 BOM, pontosvessző, idézőjelezés. A =, +, -, @ kezdetű cella elé ' kerül,
     így a táblázatkezelő szövegnek veszi (a telefonszám nem lesz képlet, a beírt képlet nem fut le). */
  A.csv = function (rows) {
    return '﻿' + rows.map(function (r) {
      return r.map(function (c) {
        var v = c == null ? '' : String(c);
        if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
        return /[";\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      }).join(';');
    }).join('\r\n') + '\r\n';
  };

  /* ---- értesítés */
  var toastEl = null, toastT = 0;
  var live = null;
  A.toast = function (text) {
    if (!live) {
      live = document.createElement('div');
      live.className = 'sr-only';
      live.setAttribute('role', 'status');
      live.setAttribute('aria-live', 'polite');
      document.body.appendChild(live);
    }
    live.textContent = '';
    setTimeout(function () { live.textContent = text; }, 60);
    if (toastEl) toastEl.remove();
    toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.setAttribute('aria-hidden', 'true');
    toastEl.textContent = text;
    document.body.appendChild(toastEl);
    clearTimeout(toastT);
    toastT = setTimeout(function () { if (toastEl) { toastEl.remove(); toastEl = null; } }, 3600);
  };

  /* ---- ikonok (24×24, vonalas, a modulok Lucide-stílusához igazítva) */
  var I = {
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    rows: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9Z"/><circle cx="8" cy="8" r="1.5"/>',
    gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v7h14v-7M12 8v12M12 8S10.5 3.5 8 4.5 9 8 12 8Zm0 0s1.5-4.5 4-3.5S15 8 12 8Z"/>',
    box: '<path d="m3.5 7.5 8.5-4.5 8.5 4.5v9L12 21l-8.5-4.5Z"/><path d="m3.5 7.5 8.5 4.5 8.5-4.5M12 12v9"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
    truck: '<path d="M2 6h11v10H2zM13 10h4.5l3.5 3.5V16h-8"/><circle cx="6" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>',
    shop: '<path d="M4 9h16l-1.2-4.2A1 1 0 0 0 17.8 4H6.2a1 1 0 0 0-1 .8Z"/><path d="M5 9v11h14V9M9.5 20v-6h5v6"/>'
  };
  A.icon = function (name, cls) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' +
      (cls ? ' class="' + cls + '"' : '') + '>' + (I[name] || '') + '</svg>';
  };
  A.stars = function (n) {
    var h = '<span class="stars" role="img" aria-label="Saját értékelés ' + n + ' az 5-ből">';
    for (var i = 1; i <= 5; i++) {
      h += '<svg viewBox="0 0 24 24" aria-hidden="true"' + (i > n ? ' class="off"' : '') + '><path fill="currentColor" d="' +
        'm12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z"/></svg>';
    }
    return h + '</span>';
  };

  /* ---- párbeszédablak: role=dialog, fókusz bent marad, Esc bezárja, a fókusz visszakerül */
  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  A.dialog = function (o) {
    var prev = document.activeElement;
    var scrim = document.createElement('div');
    scrim.className = 'dlg-scrim';
    var id = A.uid('dlg');
    scrim.innerHTML = '<div class="dlg' + (o.small ? ' dlg-sm' : '') + '" role="' + (o.alert ? 'alertdialog' : 'dialog') + '" aria-modal="true" aria-labelledby="' + id + '"' + (o.text ? ' aria-describedby="' + id + '-d"' : '') + ' style="position:relative">' +
      '<button type="button" class="btn btn-quiet btn-sm dlg-x" data-close aria-label="Bezárás">' + A.icon('x') + '</button>' +
      '<h2 id="' + id + '">' + A.esc(o.title) + '</h2>' + (o.text ? '<p id="' + id + '-d">' + A.esc(o.text) + '</p>' : '') +
      '<div class="dlg-body">' + (o.body || '') + '</div>' +
      '<div class="dlg-acts">' + (o.actions || []).map(function (a, i) {
        return '<button type="button" class="btn ' + (a.kind ? 'btn-' + a.kind : '') + '" data-act="' + i + '">' + (a.icon ? A.icon(a.icon) : '') + '<span>' + A.esc(a.label) + '</span></button>';
      }).join('') + '</div></div>';
    document.body.appendChild(scrim);
    var box = scrim.firstChild;
    var behind = [].slice.call(document.querySelectorAll('.app, .k-rail')).filter(function (el) { return !el.inert; });
    behind.forEach(function (el) { el.setAttribute('aria-hidden', 'true'); el.inert = true; });
    function close(val) {
      document.removeEventListener('keydown', onKey, true);
      scrim.remove();
      behind.forEach(function (el) { el.removeAttribute('aria-hidden'); el.inert = false; });
      if (prev && prev.focus && document.contains(prev)) prev.focus();
      if (o.onClose) o.onClose(val);
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); }
      else if (e.key === 'Tab') {
        var f = [].slice.call(box.querySelectorAll(FOCUSABLE)).filter(function (x) { return x.offsetParent !== null; });
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
        else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
      }
    }
    document.addEventListener('keydown', onKey, true);
    scrim.addEventListener('mousedown', function (e) { if (e.target === scrim) close(false); });
    box.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) return close(false);
      var b = e.target.closest('[data-act]');
      if (b) {
        var a = o.actions[+b.getAttribute('data-act')];
        var r = a.onClick ? a.onClick(box) : undefined;
        if (r !== false && !a.keep) close(a.value != null ? a.value : true);
      }
    });
    var target = (o.focus && box.querySelector(o.focus)) || box.querySelector('.dlg-acts .btn') || box;
    setTimeout(function () { target.focus(); }, 30);
    if (o.onOpen) o.onOpen(box);
    return { el: box, close: close };
  };
  A.confirm = function (o) {
    return new Promise(function (res) {
      A.dialog({ title: o.title, text: o.text, small: true, alert: true, onClose: function (v) { res(v === 'ok'); },
        actions: [{ label: 'Mégse', value: 'no' }, { label: o.ok || 'Rendben', kind: o.danger ? 'danger' : 'primary', value: 'ok' }] });
    });
  };
  /* levélvázlat: címzett és tárgy külön mezőben, a szöveg szerkeszthető; másolás, .txt és .eml letöltés */
  A.draftDialog = function (o) {
    var body = '<div class="field"><label class="lbl" for="dl-to">Címzett</label><input class="input" id="dl-to" type="text" readonly value="' + A.esc(o.to) + '"></div>' +
      '<div class="field"><label for="dl-subj">Tárgy</label><input id="dl-subj" class="input" value="' + A.esc(o.subject) + '"></div>' +
      '<div class="field"><label for="dl-body">Levél</label><textarea id="dl-body" class="input draft">' + A.esc(o.body) + '</textarea></div>' +
      '<p class="hint">' + A.esc(o.hint || 'Az eszköz nem küld levelet. A vázlatot a saját levelezőprogramjából küldheti el.') + '</p>';
    function cur(box) {
      return { subj: box.querySelector('#dl-subj').value, text: box.querySelector('#dl-body').value };
    }
    function txt(box) { var c = cur(box); return 'Címzett\n' + o.to + '\n\nTárgy\n' + c.subj + '\n\n' + c.text; }
    return A.dialog({
      title: o.title, body: body, focus: '#dl-body',
      actions: [
        { label: 'Másolás', icon: 'copy', keep: true, onClick: function (box) {
          A.copy(txt(box)).then(function (ok) { A.toast(ok ? 'A levél a vágólapra került.' : 'A másolás nem sikerült. Jelölje ki a szöveget, és másolja ki.'); });
          return false; } },
        { label: 'Letöltés (.txt)', icon: 'download', keep: true, onClick: function (box) {
          A.download(o.file + '.txt', '﻿' + txt(box).replace(/\n/g, '\r\n'), 'text/plain;charset=utf-8'); A.toast('A szövegfájl letöltése elindult.'); return false; } },
        { label: 'Letöltés (.eml)', icon: 'mail', kind: 'primary', keep: true, onClick: function (box) {
          var c = cur(box); A.download(o.file + '.eml', A.eml(o.to, c.subj, c.text), 'message/rfc822'); A.toast('A levélvázlat letöltése elindult.'); return false; } }
      ]
    });
  };

  /* ---- váz: oldalsáv telefonon, hash-útvonalak, fókusz a nézetváltáskor */
  A.shell = function (render) {
    var body = document.body;
    var menuBtn = document.querySelector('.menu-btn'), side = document.querySelector('aside.side');
    function setSide(open) {
      body.classList.toggle('side-open', open);
      if (menuBtn) menuBtn.setAttribute('aria-expanded', String(open));
      document.querySelectorAll('main.main, .k-rail').forEach(function (el) { el.inert = open; });
      if (open) { var f = side.querySelector('.nav-btn[aria-current]') || side.querySelector('.nav-btn'); if (f) f.focus(); }
    }
    A.closeSide = function () { if (body.classList.contains('side-open')) { setSide(false); if (menuBtn) menuBtn.focus(); } };
    if (menuBtn) menuBtn.addEventListener('click', function () { setSide(!body.classList.contains('side-open')); });
    document.querySelectorAll('[data-side-close]').forEach(function (b) { b.addEventListener('click', A.closeSide); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && body.classList.contains('side-open') && !document.querySelector('.dlg-scrim')) A.closeSide(); });
    var first = true;
    A.route = function () {
      var h = location.hash.replace(/^#\/?/, '');
      var p = h.split('/');
      return { name: p[0] || '', id: p[1] ? decodeURIComponent(p[1]) : '' };
    };
    A.go = function (path) {
      if (location.hash === '#/' + path) { render(A.route(), true); }
      else location.hash = '#/' + path;
    };
    window.addEventListener('hashchange', function () { render(A.route(), true); });
    side.addEventListener('click', function (e) {
      var b = e.target.closest('.nav-btn[data-go]');
      if (!b) return;
      if (body.classList.contains('side-open')) setSide(false);
      A.go(b.getAttribute('data-go'));
    });
    render(A.route(), false);
    first = false;
    return function () { return first; };
  };
  A.setNav = function (name) {
    document.querySelectorAll('aside.side .nav-btn[data-go]').forEach(function (b) {
      if (b.getAttribute('data-go') === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  };
  A.focusTitle = function () {
    var h = document.querySelector('.top h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    var m = document.querySelector('main.main'); if (m) m.scrollTop = 0;
  };

  /* űrlapmezők kiolvasása */
  A.formData = function (form) {
    var o = {};
    [].forEach.call(form.elements, function (el) {
      if (!el.name) return;
      if (el.type === 'checkbox') { (o[el.name] = o[el.name] || []); if (el.checked) o[el.name].push(el.value); }
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.value.trim();
    });
    return o;
  };
  A.fieldError = function (form, name, msg) {
    var el = form.elements[name];
    if (!el) return;
    var id = 'err-' + name, old = document.getElementById(id);
    if (old) old.remove();
    if (!msg) { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); return; }
    el.setAttribute('aria-invalid', 'true');
    el.setAttribute('aria-describedby', id);
    var p = document.createElement('p');
    p.className = 'err'; p.id = id; p.textContent = msg;
    el.insertAdjacentElement('afterend', p);
  };
  A.options = function (list, sel, empty) {
    return (empty ? '<option value="">' + A.esc(empty) + '</option>' : '') + list.map(function (x) {
      var v = typeof x === 'string' ? x : x[0], t = typeof x === 'string' ? x : x[1];
      return '<option value="' + A.esc(v) + '"' + (v === sel ? ' selected' : '') + '>' + A.esc(t) + '</option>';
    }).join('');
  };
  A.MEGYEK = ['Budapest', 'Baranya', 'Bács-Kiskun', 'Békés', 'Borsod-Abaúj-Zemplén', 'Csongrád-Csanád', 'Fejér', 'Győr-Moson-Sopron',
    'Hajdú-Bihar', 'Heves', 'Jász-Nagykun-Szolnok', 'Komárom-Esztergom', 'Nógrád', 'Pest', 'Somogy', 'Szabolcs-Szatmár-Bereg',
    'Tolna', 'Vas', 'Veszprém', 'Zala'];
})();
