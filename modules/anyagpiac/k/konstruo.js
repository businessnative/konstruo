/* Konstruo közös réteg (v3.1): felső modulsáv a tíz modullal, gyorsváltó (Cmd/Ctrl+K), bemutató-útmutató.
   A modul saját (lefordított React) felületéhez nem nyúl: csak a <body> végére tesz saját elemeket,
   és a modul meglévő menügombjaira kattint, amikor egy nézetet meg kell nyitni. */
(function () {
  'use strict';
  var script = document.currentScript;
  var CUR = (script && script.dataset.module) || '';
  var M = [
    { s: 'jegyzokonyv', n: 'Jegyzőkönyv', d: 'Kooperációs jegyzőkönyvkezelő' },
    { s: 'szabvanytar', n: 'Szabványtár', d: 'Kereshető magyar szabványtár' },
    { s: 'szabvany-utkozes', n: 'Szabványütközés', d: 'Szabványütközés-vizsgáló' },
    { s: 'artukor', n: 'Ártükör', d: 'Alvállalkozó-kereső és ártükör' },
    { s: 'fejlesztes', n: 'Fejlesztés', d: 'Fejlesztési javaslatok gyűjtője' },
    { s: 'csapat', n: 'Csapat', d: 'Közös csapatfelület' },
    { s: 'projektvezeto', n: 'Projektvezető', d: 'A projektvezető nézete' },
    { s: 'mernok', n: 'Mérnök', d: 'A műszaki előkészítő nézete' },
    /* x: önálló statikus modul (nem Next-build); amíg nincs közzétett címe, a sáv a projekt leírására mutat */
    { s: 'alvallalkozok', n: 'Alvállalkozók', d: 'Alvállalkozói és szakipari adatbázis', x: 1 },
    { s: 'anyagpiac', n: 'Anyagpiac', d: 'Felesleges építőanyagok piactere', x: 1 }
  ];
  var CASE = 'https://www.leandigital.hu/megoldasok/';
  var LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
  function url(i) {
    return LOCAL ? 'http://' + location.hostname + ':' + (4911 + i) + '/' : M[i].x ? (i === curIdx ? '#' : CASE) : 'https://konstruo-' + M[i].s + '.vercel.app/';
  }
  var curIdx = M.findIndex(function (m) { return m.s === CUR; });
  document.documentElement.setAttribute('data-k', CUR);

  /* Útmutató: modulonként három dolog, amit érdemes megnézni. A harmadik elem a modul
     menüpontjának eleje; ha van, a Megnyitás gomb arra a menüpontra kattint. */
  var GUIDE = {
    'jegyzokonyv': ['Egy egyeztetés útja a hangfelvételtől a jóváhagyott jegyzőkönyvig, nyolc lépésben.', [
      ['Tölts be egy mintát', 'Öt előkészített egyeztetés a Horizont Irodaház projektből, résztvevőkkel, felvétellel és leirattal.', 'Alapozási'],
      ['Nézd meg a feldolgozást', 'Az átiratból napirendi pontok, határozatok és vállalkozónként bontott feladatok lesznek.', 'Feldolgozás'],
      ['Exportáld a jegyzőkönyvet', 'A kész dokumentum letölthető és továbbküldhető.', 'Exportálás']]],
    'szabvanytar': ['Hatvan építőipari szabvány hét szakágba rendezve, kereséssel és asszisztenssel.', [
      ['Böngéssz szakágak szerint', 'Az építészettől a munkavédelemig, alszakágakra bontva.', 'Szabványtár'],
      ['Keress rá egy előírásra', 'Szabványszám vagy kulcsszó alapján, például hőszigetelés.', 'Keresés'],
      ['Kérdezd az asszisztenst', 'Szakmai kérdésre a kapcsolódó szabványokkal válaszol.', 'AI Asszisztens']]],
    'szabvany-utkozes': ['Megmutatja, hol tér el a magyar előírás a megrendelő által kért külföldi szabványtól.', [
      ['Nyisd meg az ütközéseket', 'Szakág és súlyosság szerint, a két előírás egymás mellett.', 'Ütközések'],
      ['Nézd meg az összefoglalót', 'Az eltérések száma és becsült költséghatása projektenként.', 'Összefoglaló'],
      ['Kérj elemzést', 'Az asszisztens megoldási javaslatot ad az ütközésekre.', 'AI Elemzés']]],
    'artukor': ['Alvállalkozói ajánlatok munkanemenként, egymás mellett, öt mintaprojekten.', [
      ['Hasonlítsd össze az ajánlatokat', 'Munkanemenként látszik a legjobb ár és a többi ajánlat eltérése.', 'Ártükör'],
      ['Nézd át az alvállalkozókat', 'Értékeléssel, referenciákkal és árkategóriával.', 'Alvállalkozók'],
      ['Keress a cégek között', 'Szabad szavas keresés munkanemre vagy cégnévre.', 'Keresés']]],
    'fejlesztes': ['A munkatársak itt jelzik, mit javítanának a modulokon. Négy lépés, néhány perc.', [
      ['Add meg a neved és a szerepköröd', 'A kérdések a szerepkörhöz igazodnak.', ''],
      ['Válassz modult', 'Arról kérdez, amelyikkel a legtöbbet dolgozol.', ''],
      ['Küldd be a javaslatot', 'A végén összefoglalót kapsz. A korábbi beküldéseket a Korábbi gomb mutatja.', '']]],
    'csapat': ['Feladatok, üzenetek, dokumentumok és napi jelentések egy helyen, tizenkét mintaprofillal.', [
      ['Lépj be egy profillal', 'Válassz egy munkatársat, majd kattints a Belépés gombra.', ''],
      ['Nézd meg a feladatokat', 'Állapot és felelős szerint szűrhető lista, készültséggel.', 'Feladatok'],
      ['Olvasd el a napi jelentéseket', 'A helyszíni csapatok beszámolói egy nézetben.', 'Napi Jelentések']]],
    'projektvezeto': ['A projektvezető nézete a Horizont Irodaház projektről, az ütemtervtől a döntésnaplóig.', [
      ['Nyisd meg az ütemtervet', 'Tizenhat mérföldkő idővonalon, készültséggel.', 'Ütemterv'],
      ['Nézd át a kockázatokat', 'Kockázati mátrix valószínűség és hatás szerint.', 'Kockázatok'],
      ['Kérj riportot', 'Állapot, pénzügy, kockázat vagy heti jelentés egy kattintással.', 'Riportok']]],
    'mernok': ['A műszaki előkészítő nézete három projektről, anyagokkal, költségekkel és alvállalkozókkal.', [
      ['Nézd meg az anyagokat', 'Tételenként mennyiség, ár, beszállító és állapot.', 'Anyagok'],
      ['Nyisd meg a költségtervezést', 'Tervezett és tényleges költség egymás mellett.', 'Költségtervezés'],
      ['Lapozd át a specifikációkat', 'Műszaki előírások projektenként.', 'Specifikációk']]],
    'alvallalkozok': ['Az alvállalkozók és szakipari partnerek saját nyilvántartása, huszonnégy mintacéggel.', [
      ['Szűrjön szakmára és kapacitásra', 'Szakma, megye és szabad kapacitás szerint, szöveges kereséssel.', 'Partnerek'],
      ['Kérjen ajánlatot', 'A partner részletlapján egy gombbal elkészül az ajánlatkérő levél vázlata.', ''],
      ['Vegyen fel új partnert', 'Az adatok ebben a böngészőben maradnak meg.', 'Új partner']]],
    'anyagpiac': ['Kivitelezők felesleges építőanyagai egy helyen, harminc mintahirdetéssel.', [
      ['Böngésszen a hirdetések között', 'Kategória, megye és ár szerint, az ingyen elvihetőkkel együtt.', 'Hirdetések'],
      ['Adjon fel hirdetést', 'A megmaradt anyag néhány mezővel meghirdethető.', 'Új hirdetés'],
      ['Kezelje a saját hirdetéseit', 'Szerkesztés, elkelt jelölés és törlés egy helyen.', 'Saját hirdetéseim']]]
  };
  /* az önálló modulok magázó, rövidebb megjegyzést kapnak (nincs bennük átírás vagy AI-válasz) */
  var NOTE = M[curIdx] && M[curIdx].x ? 'Bemutató mintaadatokkal. Amit módosít, csak ebben a böngészőben marad meg. ' :
    'Bemutató rendszer mintaadatokkal. Az átírás és az AI-válaszok előre elkészített minták. Amit módosítasz, csak ebben a böngészőben marad meg. ';

  function h(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function fold(s) { return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  /* A modul saját menüpontjai (oldalsáv). Csak olvassuk és kattintjuk őket. */
  function views() {
    var main = document.querySelector('main'), root = main && main.parentElement, side = null, out = [], seen = {};
    if (!root) return out;
    for (var i = 0; i < root.children.length; i++) {
      var c = root.children[i];
      if (c === main) break;
      if (/^(HEADER|BUTTON|SCRIPT)$/.test(c.tagName) || c.classList.contains('k-ui')) continue;
      side = c; break;
    }
    if (!side) return out;
    side.querySelectorAll('button, a').forEach(function (b) {
      if (b.disabled) return;
      var t = (b.innerText || '').replace(/\s+/g, ' ').trim()
        .replace(/^#?\d+\s*/, '').replace(/\s+\d+$/, '').replace(/\s*\(\d+\)$/, '');
      if (t.length < 3 || t.length > 44 || seen[t] || /kijelentkez|összecsuk|^«/i.test(t)) return;
      seen[t] = 1; out.push({ t: t, el: b });
    });
    return out;
  }
  function openView(prefix) {
    var p = fold(prefix), v = views().filter(function (x) { return fold(x.t).indexOf(p) === 0; })[0];
    if (v) { v.el.click(); return true; }
    return false;
  }

  var MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#4179D2"/>' +
    '<path d="M23 17v30M26 33 41.5 17M30.2 28.6 42.5 47" fill="none" stroke="#fff" stroke-width="6"/></svg>';
  var ICO_S = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>';

  var rail, pop, scrim;

  function mount() {
    if (document.querySelector('.k-rail')) return;
    rail = h('div', { 'class': 'k-rail k-ui k-enter', role: 'navigation', 'aria-label': 'Konstruo modulok' });
    var brand = h('a', { 'class': 'k-brand', href: CASE, target: '_top', title: 'A Konstruo projekt bemutatója', 'aria-label': 'Konstruo' }, MARK);
    var axis = h('div', { 'class': 'k-axis' });
    M.forEach(function (m, i) {
      var a = h('a', { 'class': 'k-mod', href: url(i), title: m.d, style: '--i:' + i },
        '<span>' + esc(m.n) + '</span>');
      if (i === curIdx) a.setAttribute('aria-current', 'page');
      axis.appendChild(a);
    });
    var seen = false;
    try { seen = localStorage.getItem('konstruo-utmutato') === '1'; } catch (e) {}
    var guide = h('button', { 'class': 'k-btn k-guide' + (seen ? '' : ' k-new'), type: 'button', 'aria-haspopup': 'dialog' }, 'Bemutató');
    var mac = /Mac|iPhone|iPad/.test(navigator.platform || '');
    var cmd = h('button', { 'class': 'k-btn k-cmd', type: 'button', 'aria-label': 'Gyorsváltó megnyitása' },
      ICO_S + '<span class="k-lbl">Ugrás</span><kbd>' + (mac ? '⌘K' : 'Ctrl K') + '</kbd>');
    var all = h('button', { 'class': 'k-btn k-all', type: 'button' }, 'Modulok');
    axis.appendChild(all);
    all.addEventListener('click', openPalette);
    rail.appendChild(brand); rail.appendChild(axis); rail.appendChild(guide); rail.appendChild(cmd);
    document.body.appendChild(rail);
    setTimeout(function () { rail.classList.remove('k-enter'); }, 1800);

    guide.addEventListener('click', function (e) {
      e.stopPropagation();
      guide.classList.remove('k-new');
      try { localStorage.setItem('konstruo-utmutato', '1'); } catch (er) {}
      pop ? closeGuide() : openGuide();
    });
    cmd.addEventListener('click', openPalette);
  }

  /* ---- útmutató ---- */
  function openGuide() {
    var m = M[curIdx] || { n: 'Konstruo', d: '' }, g = GUIDE[CUR] || ['', []];
    var items = g[1].map(function (s, i) {
      return '<li><div><b>' + esc(s[0]) + '</b><span>' + esc(s[1]) + '</span></div>' +
        (s[2] ? '<button class="k-btn k-go" type="button" data-go="' + esc(s[2]) + '">Megnyitás</button>' : '') + '</li>';
    }).join('');
    pop = h('div', { 'class': 'k-pop k-ui', role: 'dialog', 'aria-label': 'Bemutató' },
      '<button class="k-x" type="button" aria-label="Bezárás">×</button>' +
      '<h2>' + esc(m.n) + '</h2><p>' + esc(g[0]) + '</p>' +
      '<ul class="k-steps">' + items + '</ul>' +
      '<p class="k-note">' + NOTE +
      '<a href="' + CASE + '" target="_top">A projekt leírása</a></p>');
    document.body.appendChild(pop);
    pop.addEventListener('click', function (e) {
      e.stopPropagation();
      var b = e.target.closest('[data-go]');
      if (b) {
        if (openView(b.getAttribute('data-go'))) closeGuide();
        else { b.textContent = CUR === 'csapat' ? 'Előbb lépj be' : CUR === 'jegyzokonyv' ? 'Előbb tölts be egy mintát' : 'Most nem érhető el'; b.disabled = true; }
      }
      if (e.target.closest('.k-x')) closeGuide();
    });
  }
  function closeGuide() { if (pop) { pop.remove(); pop = null; } }

  /* ---- gyorsváltó ---- */
  function openPalette() {
    if (scrim) return;
    closeGuide();
    palPrev = document.activeElement;
    var vs = views(), rows = [], sel = 0;
    scrim = h('div', { 'class': 'k-scrim k-ui' });
    var pal = h('div', { 'class': 'k-pal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Gyorsváltó' });
    var inp = h('input', { type: 'text', placeholder: 'Modul vagy nézet neve', 'aria-label': 'Keresés', autocomplete: 'off', spellcheck: 'false' });
    var list = h('div', { 'class': 'k-list' });
    pal.appendChild(inp); pal.appendChild(list); scrim.appendChild(pal); document.body.appendChild(scrim);

    function draw() {
      var q = fold(inp.value.trim()), html = '', n = 0;
      rows = [];
      var mv = vs.filter(function (v) { return !q || fold(v.t).indexOf(q) > -1; });
      var mm = M.map(function (m, i) { return { m: m, i: i }; })
        .filter(function (x) { return !q || fold(x.m.n + ' ' + x.m.d).indexOf(q) > -1; });
      if (mv.length) {
        html += '<div class="k-group">Nézetek ebben a modulban</div>';
        mv.forEach(function (v) {
          html += '<button class="k-item" type="button" data-r="' + n + '"><i class="k-dot"></i>' + esc(v.t) + '</button>';
          rows.push(function () { v.el.click(); }); n++;
        });
      }
      if (mm.length) {
        html += '<div class="k-group">Modulok</div>';
        mm.forEach(function (x) {
          html += '<button class="k-item" type="button" data-r="' + n + '"><i class="k-dot"></i>' + esc(x.m.n) +
            '<small>' + (x.i === curIdx ? (x.m.x ? 'ez a modul' : 'itt vagy') : esc(x.m.d)) + '</small></button>';
          rows.push(function () { if (x.i !== curIdx) location.href = url(x.i); }); n++;
        });
      }
      list.innerHTML = html || '<div class="k-empty">Nincs ilyen modul vagy nézet.</div>';
      sel = Math.min(sel, Math.max(0, n - 1));
      mark();
    }
    function mark() {
      list.querySelectorAll('.k-item').forEach(function (b, i) {
        b.classList.toggle('k-on', i === sel);
        if (i === sel) b.scrollIntoView({ block: 'nearest' });
      });
    }
    function run(i) { var f = rows[i]; closePalette(); if (f) f(); }
    inp.addEventListener('input', function () { sel = 0; draw(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { sel = Math.min(rows.length - 1, sel + 1); mark(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); mark(); e.preventDefault(); }
      else if (e.key === 'Enter') { run(sel); e.preventDefault(); }
    });
    list.addEventListener('click', function (e) { var b = e.target.closest('[data-r]'); if (b) run(+b.getAttribute('data-r')); });
    list.addEventListener('mousemove', function (e) {
      var b = e.target.closest('[data-r]');
      if (b && +b.getAttribute('data-r') !== sel) { sel = +b.getAttribute('data-r'); mark(); }
    });
    scrim.addEventListener('mousedown', function (e) { if (e.target === scrim) closePalette(); });
    draw(); inp.focus();
  }
  var palPrev = null;
  function closePalette() {
    if (!scrim) return;
    scrim.remove(); scrim = null;
    if (palPrev && palPrev.focus && document.contains(palPrev)) palPrev.focus();
    palPrev = null;
  }

  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault(); scrim ? closePalette() : openPalette();
    } else if (e.key === 'Escape') { closePalette(); closeGuide(); }
  }, true);
  document.addEventListener('click', function (e) { if (pop && !e.target.closest('.k-ui')) closeGuide(); });

  /* A sáv a hidratálás után kerül a lapra, hogy a React ne lássa idegen elemnek. */
  function start() { setTimeout(mount, 350); }
  if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
})();
