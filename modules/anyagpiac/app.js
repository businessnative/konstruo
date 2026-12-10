/* Konstruo Anyagpiac: kivitelezők felesleges, megmaradt építőanyagai egy helyen, webshopszerűen.
   Vevő oldalon egyszerű piactér; a saját cég oldalán telephelyek, készlet és foglalás, árlépcső, kategóriánkénti
   tulajdonságok, érdeklődések és ügyletek bizonylattal, megbízható partnerek, szállítási díj, CSV-import és -export,
   áttekintés és kínálatlap. Mintaadatos bemutató, szerver nélkül: semmit nem küld el, minden a böngészőben marad. */
(function () {
  'use strict';
  var A = window.KApp, M = window.APM, esc = A.esc, ic = A.icon;
  var OWN = { nev: 'Konstruo Kft.', szerep: 'Projektvezető', telefon: '+36 1 000 0200', email: 'projektvezeto@konstruo.hu' };
  var APP_TITLE = document.title; // a brand name lives only in index.html <title> (customize.py / --title rename it)
  var LEGAL = 'Az anyag állapotáért és az adásvételért az átadó és az átvevő felel. Az Anyagpiac a feleket köti össze, fizetést nem kezel.';

  /* ---- tárolás: verziózott kulcsok; a v1 (első változat) adatai egyszer átkerülnek a v2-be */
  var KEY = 'konstruo-anyagpiac-v2', KEY_V1 = 'konstruo-anyagpiac-v1', KEY_SET = KEY + '-beallitas';
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function cleanStore(o) {
    if (!isObj(o)) return null;
    var ed = {}, src = isObj(o.edited) ? o.edited : {};
    Object.keys(src).forEach(function (k) { if (isObj(src[k])) ed[k] = src[k]; });
    return { edited: ed, deleted: (Array.isArray(o.deleted) ? o.deleted : []).filter(function (x) { return typeof x === 'string'; }),
      added: (Array.isArray(o.added) ? o.added : []).filter(function (x) { return isObj(x) && typeof x.id === 'string'; }) };
  }
  (function migrate() {
    function read(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return undefined; } }
    try {
      if (localStorage.getItem(KEY) == null) {
        var o = cleanStore(read(KEY_V1));
        if (o) localStorage.setItem(KEY, JSON.stringify(Object.assign(o, { from: 'v1' })));
      }
      /* a hibás szerkezetű tárolt adat nem állíthatja meg az appot: ami javítható, megmarad, a többi helyén a mintaadat indul */
      [KEY, KEY + '-telephely', KEY + '-partner', KEY + '-ugylet'].forEach(function (k) {
        var raw = localStorage.getItem(k);
        if (raw == null) return;
        var c = cleanStore(read(k));
        if (!c) localStorage.removeItem(k);
        else if (JSON.stringify(c) !== JSON.stringify({ edited: read(k).edited, deleted: read(k).deleted, added: read(k).added })) localStorage.setItem(k, JSON.stringify(c));
      });
    } catch (e) { /* a tárhely nem érhető el: a mintaadat indul */ }
  })();
  var store = A.store(KEY, function () { return M.seedListings(OWN); });
  var siteStore = A.store(KEY + '-telephely', M.seedSites);
  var partnerStore = A.store(KEY + '-partner', M.seedPartners);
  var dealStore = A.store(KEY + '-ugylet', function () { return M.seedDeals(OWN); });
  var setMem = null;
  function settings() {
    if (setMem) return setMem;
    var def = M.DEFAULT_SETTINGS(), raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY_SET) || 'null'); } catch (e) { raw = null; }
    setMem = def;
    var r = raw && isObj(raw.szallitas) ? raw.szallitas : null;
    if (r) {
      var sv = Array.isArray(r.savok) ? r.savok.filter(function (b) { return Array.isArray(b) && +b[0] > 0 && +b[1] >= 0; }).map(function (b) { return [+b[0], +b[1]]; }) : def.szallitas.savok;
      var mg = {}; if (isObj(r.megye)) Object.keys(r.megye).forEach(function (k) { var v = r.megye[k]; if (v === '' || (typeof v === 'number' && v >= 0)) mg[k] = v; });
      setMem.szallitas = { mod: r.mod === 'sav' ? 'sav' : 'megye', megye: Object.assign(def.szallitas.megye, mg), savok: sv,
        ingyenesFelett: +r.ingyenesFelett >= 0 ? +r.ingyenesFelett : def.szallitas.ingyenesFelett };
    }
    return setMem;
  }
  function saveSettings(s) { setMem = s; try { localStorage.setItem(KEY_SET, JSON.stringify(s)); } catch (e) {} dirty(); }

  /* ---- pillanatkép: egy rajzolásnyi számítás (készlet, helyszín), írás és napváltás után újraszámol */
  var snap = null;
  function dirty() { snap = null; }
  function D() {
    var today = A.today();
    if (snap && snap.today === today) return snap;
    var s = { today: today, sites: siteStore.all(), partners: partnerStore.all(), deals: dealStore.all() };
    s.siteById = {}; s.sites.forEach(function (x) { s.siteById[x.id] = x; });
    s.partnerById = {}; s.partners.forEach(function (x) { s.partnerById[x.id] = x; });
    s.listings = store.all().map(function (raw) {
      var h = M.normalize(raw), site = h.sajat ? s.siteById[h.telephely] : null;
      if (site) { h.megye = site.megye; h.telepules = site.telepules; }
      h._site = site || null;
      h._st = M.stock(h, s.deals);
      return h;
    });
    s.byId = {}; s.listings.forEach(function (h) { s.byId[h.id] = h; });
    snap = s;
    return s;
  }
  function getL(id) { return D().byId[id] || null; }
  function getDeal(id) { return D().deals.filter(function (d) { return d.id === id; })[0] || null; }
  function saveL(h) { var o = Object.assign({}, h); delete o._site; delete o._st; store.save(o); dirty(); }
  function saveDeal(d) { dealStore.save(d); dirty(); }

  /* ---- állapot */
  var S = { q: '', kat: '', megye: '', ar: '', sort: 'uj', elkelt: false, preset: false, attr: {}, from: '', site: '', ownState: '', deal: '', kin: { site: '', pa: false, eddig: '' }, imp: null };
  var $ = function (s) { return document.querySelector(s); };
  var view = $('#view');

  function isSold(h) { return !!h.elkelt || h._st.soldOut; }
  function expired(h) { return !isSold(h) && !!h.eddig && A.daysFromToday(h.eddig) < 0; }
  function live(h) { return !isSold(h) && !expired(h); }
  function onMarket(h) { return live(h) && h._st.avail > 0; }
  function qtyOf(n, h) { return A.fmtNum(n) + ' ' + h.egyseg; }
  function place(h) { return h.megye === 'Budapest' ? 'Budapest, ' + h.telepules : h.telepules + ', ' + h.megye + ' megye'; }
  function placeShort(h) { return h.megye === 'Budapest' ? 'Budapest ' + String(h.telepules || '').replace(' kerület', '') : h.telepules; }
  function atvText(a) { a = a || []; return a.length === 2 ? 'Személyesen vagy szállítással' : a[0] === 'szallitas' ? 'Szállítással' : 'Személyesen'; }
  function rel(n) { return n === 0 ? 'ma' : n === 1 ? 'tegnap' : n + ' napja'; }
  function ago(s) { return rel(Math.max(0, -A.daysFromToday(s))); }
  /* az árak nettó árak: minden nem nulla Ft-összeg mellett „+ áfa” áll */
  var VAT = ' + áfa';
  function siteLabel(s) { var tn = (M.TIPUSN[s.tipus] || '').toLowerCase(); return s.nev + (tn && A.fold(s.nev).indexOf(A.fold(tn)) < 0 ? ' (' + tn + ')' : ''); }
  function ft(n) { return n == null ? 'megegyezés szerint' : A.fmtFt(n) + (+n ? VAT : ''); }
  function unitOf(h, m) { m = m || h.armod; return m === 'egyben' ? ' egyben' : m === 'csomag' ? '/csomag' : '/' + h.egyseg; }
  /* ügylet összege: az ingyen elvitt tételnél „Ingyen”, nem „0 Ft” */
  function amt(n) { return n === 0 ? 'Ingyen' : ft(n); }
  function forMe(h) { return !h.sajat && h.partnerNekem > 0 ? Object.assign({}, h, { partnerAr: h.partnerNekem }) : h; }
  function marketPrice(h) { return M.priceFor(forMe(h), h._st.avail, !h.sajat && h.partnerNekem > 0); }
  function total(h) { return marketPrice(h).sub; }
  function prioActive(h) { return !!h.elsobbseg && A.daysFromToday(h.elsobbseg) >= 0; }
  function isPartner(id) { return !!D().partnerById[id]; }

  function priceHtml(h, big) {
    var st = h._st, p = marketPrice(h), extra = [];
    var main;
    if (h.armod === 'ingyen') main = '<div class="ad-price"><b class="free">Ingyen elvihető</b></div>';
    else if (h.armod === 'megegyezes') main = '<div class="ad-price"><b class="deal">Ár megegyezés szerint</b><small>Kérjen ajánlatot a hirdetőtől</small></div>';
    else if (h.armod === 'egyben') main = '<div class="ad-price"><b class="price">' + A.fmtFt(h.ar) + '</b><span class="per">egyben' + VAT + '</span>' + (big ? '' : '<small>A teljes tétel ára</small>') + '</div>';
    else if (h.armod === 'csomag') main = '<div class="ad-price"><b class="price">' + A.fmtFt(h.ar) + '</b><span class="per">/csomag' + VAT + '</span><small>Csomagonként ' + esc(qtyOf(h.csomag, h)) + ', összesen ' + esc(ft(M.priceFor(h, st.avail, false).sub)) + '</small></div>';
    else main = '<div class="ad-price"><b class="price">' + A.fmtFt(h.ar) + '</b><span class="per">/' + esc(h.egyseg) + VAT + '</span><small>Összesen ' + esc(ft(M.priceFor(h, st.avail, false).sub)) + '</small></div>';
    if (h.armod === 'egyseg') (h.lepcso || []).forEach(function (t) { if (+t[0] > 0 && +t[1] > 0) extra.push('<span>' + esc(qtyOf(t[0], h)) + '-től ' + esc(A.fmtFt(t[1]) + '/' + h.egyseg + VAT) + '</span>'); });
    if (!h.sajat && h.partnerNekem > 0) extra.push('<span class="pa">Partnerár Önnek ' + esc(A.fmtFt(h.partnerNekem) + unitOf(h) + VAT) + (p.sub != null ? ', összesen ' + esc(ft(p.sub)) : '') + '</span>');
    if (h.sajat && big && h.partnerAr > 0) extra.push('<span class="pa">Megbízható partnereknek ' + esc(A.fmtFt(h.partnerAr) + unitOf(h) + VAT) + '</span>');
    return main + (extra.length ? '<div class="ad-extra">' + extra.join('') + '</div>' : '');
  }
  function priceText(h) {
    return h.armod === 'ingyen' ? 'ingyen elvihető' : h.armod === 'megegyezes' ? 'ár megegyezés szerint' : h.armod === 'egyben' ? A.fmtFt(h.ar) + ' egyben' + VAT :
      h.armod === 'csomag' ? A.fmtFt(h.ar) + '/csomag' + VAT + ' (' + qtyOf(h.csomag, h) + ')' : A.fmtFt(h.ar) + '/' + h.egyseg + VAT;
  }
  function stateBadges(h) {
    var st = h._st;
    return '<span class="tag tag-gray">' + esc(M.ALLN[h.allapot] || h.allapot) + '</span>' +
      (isSold(h) ? '<span class="badge badge-rust">Elkelt</span>' : expired(h) ? '<span class="badge badge-warn">Lejárt</span>' :
        st.reserved > 0 ? '<span class="badge badge-warn">' + (st.avail > 0 ? 'Részben foglalt' : 'Foglalva') + '</span>' : '') +
      (h.sajat ? '<span class="badge">Saját hirdetés</span>' : '') +
      (h.sajat && prioActive(h) && !isSold(h) ? '<span class="badge badge-ok">Partnereknek elsőként</span>' : '');
  }
  function attrTags(h, n) {
    return M.attrsOf(h.kat).filter(function (d) { return d.type !== 'date' && h.attr[d.key] != null && h.attr[d.key] !== ''; }).slice(0, n || 3)
      .map(function (d) { return '<span class="tag">' + esc(M.attrText(d, h.attr[d.key])) + '</span>'; }).join('');
  }

  function setTop(title, sub, actions) {
    $('#title').textContent = title;
    $('#subtitle').textContent = sub || '';
    $('#subtitle').hidden = !sub;
    $('#actions').innerHTML = actions || '';
    document.title = title === 'Hirdetések' ? APP_TITLE : title + ' · ' + APP_TITLE;
  }
  function counts() {
    var d = D(), act = d.listings.filter(onMarket);
    var set = function (k, v) { var el = document.querySelector('[data-cnt="' + k + '"]'); if (el) el.textContent = v; };
    set('all', act.length);
    set('free', act.filter(function (h) { return h.armod === 'ingyen'; }).length);
    set('own', d.listings.filter(function (h) { return h.sajat; }).length);
    set('erd', d.deals.filter(function (x) { return x.allapot === 'erdeklodes'; }).length);
    set('site', d.sites.length);
    set('partner', d.partners.length);
  }
  function topBtn(label, icon, attrs, kind) {
    return '<button type="button" class="btn ' + (kind || '') + '" aria-label="' + esc(label) + '" ' + attrs + '>' + ic(icon) + '<span class="lbl">' + esc(label) + '</span></button>';
  }
  function kv(k, v, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>'; }
  function kvh(k, html, cls) { return '<div' + (cls ? ' class="' + cls + '"' : '') + '><dt>' + esc(k) + '</dt><dd>' + html + '</dd></div>'; }
  function sec(id, title, body, head) {
    return '<section class="card card-pad" aria-labelledby="' + id + '"><div class="card-head"><h2 id="' + id + '">' + esc(title) + '</h2>' + (head || '') + '</div>' + body + '</section>';
  }
  function backBtn(go, label) { return '<button type="button" class="btn btn-quiet back no-print" data-go="' + esc(go) + '">' + ic('back') + esc(label) + '</button>'; }
  function notice(text, kind, icon) { return '<div class="notice ' + (kind || '') + '">' + ic(icon || 'info') + '<div>' + text + '</div></div>'; }
  function stockBar(h) {
    var st = h._st, t = st.total || 1, pct = function (n) { return Math.max(0, Math.min(100, n / t * 100)).toFixed(1) + '%'; };
    return '<div class="stock" role="img" aria-label="Készlet ' + esc(qtyOf(st.total, h)) + ', eladva ' + esc(qtyOf(st.sold, h)) + ', foglalva ' + esc(qtyOf(st.reserved, h)) + ', szabad ' + esc(qtyOf(st.avail, h)) + '">' +
      '<i class="s-sold" style="width:' + pct(st.sold) + '"></i><i class="s-res" style="width:' + pct(st.reserved) + '"></i><i class="s-free" style="width:' + pct(st.avail) + '"></i></div>';
  }
  function stockLegend(h) {
    var st = h._st;
    return '<div class="stock-legend"><span><i style="background:var(--a-ok)"></i>Szabad <b>' + esc(qtyOf(st.avail, h)) + '</b></span>' +
      '<span><i style="background:var(--a-warn)"></i>Foglalva <b>' + esc(qtyOf(st.reserved, h)) + '</b></span>' +
      '<span><i style="background:var(--a-rust)"></i>Eladva <b>' + esc(qtyOf(st.sold, h)) + '</b></span></div>';
  }

  /* =========================================================== piactér (vevő oldal) */
  function filtered() {
    var q = A.fold(S.q);
    var list = D().listings.filter(function (h) {
      if (expired(h)) return false; // expired listings leave the market, the owner still sees them under Saját hirdetéseim
      if (!S.elkelt && isSold(h)) return false;
      if (!isSold(h) && h._st.avail <= 0) return false; // fully reserved: only the owner sees it until the reservation ends
      if (S.kat && h.kat !== S.kat) return false;
      if (S.megye && h.megye !== S.megye) return false;
      if (S.ar === 'ingyen' && h.armod !== 'ingyen') return false;
      if (S.ar && S.ar !== 'ingyen') { var t = total(h); if (t == null || t > +S.ar) return false; }
      if (S.kat) {
        var defs = M.attrsOf(S.kat);
        for (var k in S.attr) {
          var v = S.attr[k]; if (!v) continue;
          var d = defs.filter(function (x) { return x.key === k; })[0]; if (!d) continue;
          if (d.type === 'date') { if (!h.attr[k] || A.daysFromToday(h.attr[k]) < +v) return false; }
          else if (String(h.attr[k] == null ? '' : h.attr[k]) !== v) return false;
        }
      }
      if (q) {
        var hay = A.fold([h.cim, h.leiras, M.katName(h.kat), h.telepules, h.megye, h.hirdeto, M.ALLN[h.allapot]].concat(Object.keys(h.attr).map(function (k) { return h.attr[k]; })).join(' '));
        if (q.split(/\s+/).some(function (w) { return hay.indexOf(w) < 0; })) return false;
      }
      return true;
    });
    var big = 1e15;
    var by = {
      uj: function (a, b) { return (b.feladva || '').localeCompare(a.feladva || '') || a.cim.localeCompare(b.cim, 'hu'); },
      olcso: function (a, b) { var x = total(a), y = total(b); return (x == null ? big : x) - (y == null ? big : y) || a.cim.localeCompare(b.cim, 'hu'); },
      lejar: function (a, b) { return (a.eddig || '').localeCompare(b.eddig || ''); }
    }[S.sort];
    return list.sort(by);
  }

  function attrFilters() {
    if (!S.kat) return '';
    var pool = D().listings.filter(function (h) { return h.kat === S.kat && !expired(h); });
    return M.attrsOf(S.kat).filter(function (d) { return d.filter; }).map(function (d) {
      var opts;
      if (d.type === 'date') opts = [['30', 'Legalább 30 napig felhasználható'], ['60', 'Legalább 60 napig felhasználható'], ['90', 'Legalább 90 napig felhasználható']];
      else {
        var seen = {};
        pool.forEach(function (h) { var v = h.attr[d.key]; if (v != null && v !== '') seen[String(v)] = M.attrText(d, v); });
        opts = Object.keys(seen).sort(function (a, b) { return d.type === 'num' ? a - b : a.localeCompare(b, 'hu'); }).map(function (k) { return [k, seen[k]]; });
        if (!opts.length) return '';
      }
      return '<div class="field"><label for="fa-' + d.key + '">' + esc(d.label) + '</label><select id="fa-' + d.key + '" class="input" data-attr="' + d.key + '">' +
        A.options(opts, S.attr[d.key] || '', 'Mindegy') + '</select></div>';
    }).join('');
  }
  function renderList(ingyen) {
    if (ingyen) { S.ar = 'ingyen'; S.preset = true; }
    else if (S.preset) { S.ar = ''; S.preset = false; }
    setTop(ingyen ? 'Ingyen elvihető' : 'Hirdetések', ingyen ? 'Megmaradt anyagok, amelyeket a hirdető ingyen odaad' : 'Kivitelezők felesleges építőanyagai',
      topBtn('Új hirdetés', 'plus', 'data-go="uj"', 'btn-primary'));
    view.innerHTML =
      '<form class="filters ap" role="search" aria-label="Szűrés és keresés" onsubmit="return false">' +
        '<div class="field f-search"><label for="f-q">Keresés</label><div class="search">' + ic('search') +
          '<input id="f-q" class="input" type="search" placeholder="Anyag, méret, település, hirdető" value="' + esc(S.q) + '" autocomplete="off"></div></div>' +
        '<div class="field"><label for="f-kat">Kategória</label><select id="f-kat" class="input">' + A.options(M.KAT.map(function (k) { return [k[0], k[1]]; }), S.kat, 'Minden kategória') + '</select></div>' +
        '<div class="field"><label for="f-megye">Megye</label><select id="f-megye" class="input">' + A.options(A.MEGYEK, S.megye, 'Minden megye') + '</select></div>' +
        '<div class="field"><label for="f-ar">Ár (teljes tétel)</label><select id="f-ar" class="input">' +
          A.options([['', 'Bármilyen ár'], ['ingyen', 'Csak ingyenes'], ['10000', 'Legfeljebb 10 000 Ft'], ['50000', 'Legfeljebb 50 000 Ft'], ['100000', 'Legfeljebb 100 000 Ft'], ['300000', 'Legfeljebb 300 000 Ft']], S.ar) + '</select></div>' +
        '<div class="field"><label for="f-sort">Rendezés</label><select id="f-sort" class="input">' +
          A.options([['uj', 'Legújabb elöl'], ['olcso', 'Legolcsóbb elöl (teljes tétel)'], ['lejar', 'Hamarosan lejár']], S.sort) + '</select></div>' +
        '<div class="filters-attr" id="f-attr" role="group" aria-label="A kategória tulajdonságai">' + attrFilters() + '</div>' +
        '<div class="f-check"><label class="check"><input type="checkbox" id="f-elkelt"' + (S.elkelt ? ' checked' : '') + '>Elkelt hirdetések mutatása</label></div>' +
      '</form>' +
      '<div class="bar"><p class="count" id="count" aria-live="polite"></p></div>' +
      '<div id="results"></div>' +
      '<p class="legal">' + esc(LEGAL) + '</p>';
    ['q', 'kat', 'megye', 'ar', 'sort'].forEach(function (k) {
      var el = document.getElementById('f-' + k);
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', function () {
        S[k] = el.value; if (k === 'ar') S.preset = false;
        if (k === 'kat') { S.attr = {}; document.getElementById('f-attr').innerHTML = attrFilters(); }
        renderResults();
      });
    });
    document.getElementById('f-attr').addEventListener('change', function (e) {
      var k = e.target.getAttribute('data-attr'); if (!k) return;
      S.attr[k] = e.target.value; renderResults();
    });
    document.getElementById('f-elkelt').addEventListener('change', function (e) { S.elkelt = e.target.checked; renderResults(); });
    renderResults();
  }

  /* fénykép: a jelölésbe csak az azonosító kerül, a képet a fillPhotos teszi be a kirajzolás után
     (így a több száz kilobájtos kép nem megy át minden szűréskor az innerHTML-en) */
  function photoImg(ph, lazy) {
    return '<img data-photo="' + esc(ph.id) + '" alt="' + esc(ph.alt) + '" width="800" height="600"' + (lazy ? ' loading="lazy"' : '') + ' decoding="async">';
  }
  function photoHtml(ph) {
    return ph ? '<div class="ad-photo">' + photoImg(ph, true) + '</div>' : '';
  }
  function fillPhotos(root) {
    Array.prototype.forEach.call(root.querySelectorAll('img[data-photo]'), function (img) {
      var p = window.APIMG && window.APIMG[img.getAttribute('data-photo')];
      if (p && !img.getAttribute('src')) img.src = p[2];
    });
  }
  function card(h) {
    var left = A.daysFromToday(h.eddig), st = h._st;
    var ph = M.photo(h);
    return '<article class="card item' + (isSold(h) ? ' is-off' : '') + (ph ? ' has-photo' : '') + '">' + photoHtml(ph) +
      '<div class="ad-top">' + (ph ? '' : '<div class="ad-ico">' + M.katIcon(h.kat) + '</div>') + '<div style="min-width:0">' +
        '<p class="item-sub" style="margin:0 0 2px">' + esc(M.katName(h.kat)) + '</p>' +
        '<h2 class="item-title"><button type="button" class="stretch" data-open="' + esc(h.id) + '">' + esc(h.cim) + '</button></h2>' +
        '<p class="item-sub">' + esc(h.leiras) + '</p></div></div>' +
      '<div class="tags">' + stateBadges(h) + attrTags(h, 2) + '</div>' +
      priceHtml(h) +
      '<div class="mini"><span>Mennyiség <b class="num">' + esc(qtyOf(st.avail, h)) + '</b></span><span>Átvétel <b>' + esc(placeShort(h)) + '</b></span>' +
        (isSold(h) || left < 0 ? '' : '<span>Elérhető <b>' + (left === 0 ? 'ma még' : 'még ' + left + ' napig') + '</b></span>') + '</div>' +
      '<div class="item-foot"><span>' + esc(h.hirdeto) + '</span><span>Feladva ' + esc(ago(h.feladva)) + '</span></div></article>';
  }
  function renderResults() {
    var list = filtered(), box = document.getElementById('results');
    var anyAttr = Object.keys(S.attr).some(function (k) { return S.attr[k]; });
    document.getElementById('count').textContent = list.length + ' hirdetés' + (S.q || S.kat || S.megye || S.ar || anyAttr ? ' a szűrés szerint' : '');
    box.innerHTML = list.length ? '<div class="grid">' + list.map(card).join('') + '</div>' :
      '<div class="empty"><b>Nincs a szűrésnek megfelelő hirdetés</b>Módosítsa a szűrést, vagy adjon fel saját hirdetést.</div>';
    fillPhotos(box);
  }

  /* =========================================================== hirdetésrészlet */
  function renderDetail(id) {
    var h = getL(id);
    if (!h) return notFound();
    setTop('Hirdetés', h.cim, '');
    var back = h.sajat && S.from === 'sajat' ? 'sajat' : S.from === 'ugylet' && S.dealBack ? 'ugylet/' + S.dealBack : S.preset ? 'ingyen' : 'hirdetesek';
    var backLbl = back === 'sajat' ? 'Vissza a saját hirdetéseihez' : back.indexOf('ugylet/') === 0 ? 'Vissza az ügylethez' : 'Vissza a hirdetésekhez';
    var st = h._st, soldOut = st.soldOut;
    var acts = h.sajat ?
      '<button type="button" class="btn" data-go="szerkesztes/' + esc(h.id) + '">' + ic('edit') + 'Szerkesztés</button>' +
      (soldOut ? '<button type="button" class="btn" data-act="elkelt" disabled>' + ic('check') + 'Elfogyott</button>' :
        '<button type="button" class="btn" data-act="elkelt">' + ic(h.elkelt ? 'undo' : 'check') + (h.elkelt ? 'Újra elérhető' : 'Elkeltnek jelölöm') + '</button>') +
      '<button type="button" class="btn" data-act="torles">' + ic('trash') + 'Törlés</button>' :
      '<button type="button" class="btn btn-primary" data-act="erdeklodes"' + (isSold(h) ? ' disabled' : '') + '>' + ic('mail') + (isSold(h) ? 'Már elkelt' : 'Érdeklődöm') + '</button>';
    var attrs = M.attrsOf(h.kat).map(function (d) {
      var v = h.attr[d.key];
      if (v == null || v === '') return '';
      if (d.type === 'date') {
        var exp = A.daysFromToday(v);
        return kvh(d.label, esc(A.fmtDateIg(v)) + (exp <= 30 ? ' <span class="badge ' + (exp < 0 ? 'badge-rust' : 'badge-warn') + '">' + esc(exp < 0 ? 'Lejárt' : exp === 0 ? 'Ma lejár' : 'Még ' + exp + ' napig felhasználható') + '</span>' : ''));
      }
      return kv(d.label, M.attrText(d, v));
    }).join('');
    var deals = h.sajat ? D().deals.filter(function (x) { return x.hirdetes === h.id; }).sort(function (a, b) { return (b.letrehozva || '').localeCompare(a.letrehozva || ''); }) : [];
    var site = h._site, ph = M.photo(h);
    view.innerHTML =
      backBtn(back, backLbl) +
      '<div class="d-head"><div class="d-hero">' + (ph ? '' : '<div class="ad-ico lg">' + M.katIcon(h.kat) + '</div>') + '<div style="min-width:0">' +
        '<p class="item-sub">' + esc(M.katName(h.kat)) + '</p><h2 class="d-title">' + esc(h.cim) + '</h2>' +
        '<div class="tags" style="margin-top:8px">' + stateBadges(h) + '</div></div></div>' +
        '<div class="d-actions">' + acts + '</div></div>' +
      '<div class="detail"><div class="col">' +
        (ph ? '<figure class="d-photo' + (isSold(h) ? ' is-sold' : '') + '">' + photoImg(ph, false) +
          '<figcaption>Szemléltető fotó a mintahirdetéshez</figcaption></figure>' : '') +
        sec('h-tetel', 'A tétel', priceHtml(h, true) +
          '<dl class="kv" style="margin-top:16px">' +
          kv(h.sajat ? 'Teljes készlet' : 'Mennyiség', qtyOf(h.menny, h)) + kv('Állapot', M.ALLN[h.allapot] || h.allapot) +
          kv('Méret, típus', h.leiras || '–', 'wide') + attrs +
          kv('Elérhető', expired(h) ? 'Lejárt, ' + A.fmtDate(h.eddig) + ' óta nem látszik a hirdetések között' : A.fmtDateIg(h.eddig)) + kv('Feladás dátuma', A.fmtDate(h.feladva)) + '</dl>') +
        (h.sajat ? sec('h-keszlet', 'Készlet és foglalás', stockBar(h) + stockLegend(h) +
          '<dl class="stock-nums">' + kv('Teljes', qtyOf(st.total, h)) + kv('Eladva', qtyOf(st.sold, h)) + kv('Foglalva', qtyOf(st.reserved, h)) + kv('Szabad', qtyOf(st.avail, h)) + '</dl>' +
          (soldOut ? '<p class="hint" style="margin-top:12px">A teljes mennyiség elkelt, ezért a hirdetés elkeltként látszik. Ha még van készlet, növelje a mennyiséget a szerkesztésben.</p>' : '') +
          (prioActive(h) ? '<p class="hint" style="margin-top:12px">A megbízható partnerek ' + esc(A.fmtDateIg(h.elsobbseg)) + ' elsőbbséget kapnak erre a tételre.</p>' : '') +
          '<div class="btn-row">' +
            '<button type="button" class="btn btn-primary" data-go="foglalas/' + esc(h.id) + '"' + (st.avail > 0 && !isSold(h) ? '' : ' disabled') + '>' + ic('calendar') + 'Foglalás rögzítése</button>' +
            '<button type="button" class="btn" data-go="eladas/' + esc(h.id) + '"' + (st.avail > 0 && !isSold(h) ? '' : ' disabled') + '>' + ic('check') + 'Eladás rögzítése</button>' +
            '<button type="button" class="btn" data-go="erdfelvetel/' + esc(h.id) + '">' + ic('mail') + 'Érdeklődés felvétele</button>' +
          '</div>') : '') +
        (h.sajat ? sec('h-ugyletek', 'Ügyletek erre a tételre', deals.length ? '<div class="deal-list">' + deals.map(dealRow).join('') + '</div>' :
          '<p class="muted" style="font-size:14px">Erre a tételre még nincs érdeklődés vagy foglalás.</p>') : '') +
      '</div><div class="col">' +
        sec('h-atv', 'Átvétel', '<dl class="kv" style="grid-template-columns:1fr">' +
          (h.sajat ? kv('Telephely', site ? siteLabel(site) : 'Nincs megadva') : '') +
          kv('Helyszín', place(h)) + (site ? kv('Átvételi idő', site.ido || '–') : '') + kv('Módja', atvText(h.atvetel)) +
          (site && site.megj ? kv('Tudnivaló', site.megj) : '') + '</dl>') +
        sec('h-hird', 'Hirdető', '<dl class="kv" style="grid-template-columns:1fr">' +
          kv('Cég', h.hirdeto) + kv('Kapcsolattartó', h.szerep || '–') + kv('Telefon', h.telefon || '–') + kv('E-mail', h.email || '–') + '</dl>') +
        '<p class="legal">' + esc(LEGAL) + '</p>' +
      '</div></div>';
    fillPhotos(view);
  }

  /* =========================================================== saját hirdetéseim */
  function renderOwn() {
    var d = D();
    var all = d.listings.filter(function (h) { return h.sajat; });
    var mine = all.filter(function (h) {
      if (S.site && h.telephely !== S.site) return false;
      if (S.ownState === 'aktiv' && !live(h)) return false;
      if (S.ownState === 'elkelt' && !isSold(h)) return false;
      if (S.ownState === 'lejart' && !expired(h)) return false;
      return true;
    }).sort(function (a, b) { return (isSold(a) - isSold(b)) || (b.feladva || '').localeCompare(a.feladva || ''); });
    var active = all.filter(live).length, sold = all.filter(isSold).length;
    setTop('Saját hirdetéseim', all.length ? active + ' aktív, ' + sold + ' elkelt' + (all.length - active - sold ? ', ' + (all.length - active - sold) + ' lejárt' : '') : 'Még nincs saját hirdetése', topBtn('Új hirdetés', 'plus', 'data-go="uj"', 'btn-primary'));
    view.innerHTML =
      '<div class="seg-wrap"><div class="sheet-opts">' +
        '<div class="field" style="min-width:200px"><label for="o-site">Telephely</label><select id="o-site" class="input">' + A.options(d.sites.map(function (s) { return [s.id, s.nev]; }), S.site, 'Minden telephely') + '</select></div>' +
        '<div class="field" style="min-width:160px"><label for="o-state">Állapot</label><select id="o-state" class="input">' + A.options([['aktiv', 'Aktív'], ['elkelt', 'Elkelt'], ['lejart', 'Lejárt']], S.ownState, 'Mind') + '</select></div>' +
      '</div><div class="tools">' +
        '<button type="button" class="btn" data-go="kinalat">' + ic('file') + 'Kínálatlap</button>' +
        '<button type="button" class="btn" data-go="import">' + ic('download') + 'Tömeges feltöltés</button>' +
        '<button type="button" class="btn" data-act="csv-hirdetes">' + ic('download') + 'CSV-export</button>' +
      '</div></div>' +
      (mine.length ? '<div class="grid">' + mine.map(ownCard).join('') + '</div>' : all.length ?
        '<div class="empty"><b>Ezzel a szűréssel nincs hirdetés</b>Válasszon másik telephelyet vagy állapotot.</div>' :
        '<div class="empty"><b>Még nincs saját hirdetése</b>A megmaradt anyagot néhány mező kitöltésével meghirdetheti.<div style="margin-top:14px"><button type="button" class="btn btn-primary" data-go="uj">' + ic('plus') + 'Új hirdetés</button></div></div>') +
      resetCard();
    fillPhotos(view);
    document.getElementById('o-site').addEventListener('change', function (e) { S.site = e.target.value; renderOwn(); document.getElementById('o-site').focus(); });
    document.getElementById('o-state').addEventListener('change', function (e) { S.ownState = e.target.value; renderOwn(); document.getElementById('o-state').focus(); });
  }
  function ownCard(h) {
    var st = h._st, soldOut = st.soldOut, ph = M.photo(h);
    return '<article class="card item' + (isSold(h) ? ' is-off' : '') + (ph ? ' has-photo' : '') + '">' + photoHtml(ph) +
      '<div class="ad-top">' + (ph ? '' : '<div class="ad-ico">' + M.katIcon(h.kat) + '</div>') + '<div style="min-width:0">' +
        '<h2 class="item-title"><button type="button" class="title-link" data-open="' + esc(h.id) + '">' + esc(h.cim) + '</button></h2>' +
        '<p class="item-sub">' + esc(h._site ? h._site.nev : 'Telephely nélkül') + ' · ' + esc(placeShort(h)) + '</p></div></div>' +
      '<div class="tags">' + (isSold(h) ? '<span class="badge badge-rust">Elkelt</span>' : expired(h) ? '<span class="badge badge-warn">Lejárt</span>' : '<span class="badge badge-ok">Aktív</span>') +
        (st.reserved > 0 && !isSold(h) ? '<span class="badge badge-warn">Foglalás ' + esc(qtyOf(st.reserved, h)) + '</span>' : '') +
        (prioActive(h) && !isSold(h) ? '<span class="badge">Partnereknek elsőként</span>' : '') +
        '<span class="tag tag-gray">' + esc(M.ALLN[h.allapot] || '') + '</span></div>' +
      '<div>' + stockBar(h) + stockLegend(h) + '</div>' +
      priceHtml(h) +
      '<div class="own-acts">' +
        '<button type="button" class="btn btn-sm" data-go="szerkesztes/' + esc(h.id) + '" aria-label="' + esc(h.cim) + ' szerkesztése">' + ic('edit') + 'Szerkesztés</button>' +
        (soldOut ? '<button type="button" class="btn btn-sm" data-act="elkelt" data-id="' + esc(h.id) + '" disabled aria-label="' + esc(h.cim) + ' elfogyott">' + ic('check') + 'Elfogyott</button>' :
          '<button type="button" class="btn btn-sm" data-act="elkelt" data-id="' + esc(h.id) + '" aria-label="' + esc(h.cim) + (h.elkelt ? ' újra elérhető' : ' elkeltnek jelölése') + '">' + ic(h.elkelt ? 'undo' : 'check') + (h.elkelt ? 'Újra elérhető' : 'Elkelt') + '</button>') +
        '<button type="button" class="btn btn-sm" data-act="torles" data-id="' + esc(h.id) + '" aria-label="' + esc(h.cim) + ' törlése">' + ic('trash') + 'Törlés</button>' +
      '</div></article>';
  }
  function resetCard() {
    var n = store.changed() + siteStore.changed() + partnerStore.changed() + dealStore.changed();
    return '<section class="card card-pad" aria-labelledby="h-reset" style="margin-top:8px"><div class="card-head"><h2 id="h-reset">Mintaadatok</h2></div>' +
      '<p class="muted" style="font-size:14px">' + (n ? 'Eddig ' + n + ' módosítást mentett ebben a böngészőben. A visszaállítás után újra az eredeti 30 mintahirdetés, 4 telephely, 5 partner és 10 mintaügylet jelenik meg.' :
        'Most az eredeti mintaadatok látszanak (30 hirdetés, 4 telephely, 5 partner, 10 ügylet), saját módosítás nélkül.') + '</p>' +
      '<div style="margin-top:16px"><button type="button" class="btn btn-danger" data-act="reset">' + ic('reset') + 'Mintaadatok visszaállítása</button></div></section>';
  }

  /* =========================================================== hirdetés feladása, szerkesztése */
  function attrFields(kat, vals) {
    var defs = M.attrsOf(kat);
    if (!defs.length) return '<p class="hint wide">Válasszon kategóriát, és megjelennek a hozzá tartozó tulajdonságok.</p>';
    return defs.map(function (d) {
      var v = vals[d.key] == null ? '' : vals[d.key], id = 'i-a-' + d.key, inp;
      if (d.type === 'select') inp = '<select id="' + id + '" name="a-' + d.key + '" class="input">' + A.options(d.opts, String(v), 'Nincs megadva') + '</select>';
      else if (d.type === 'date') inp = '<input id="' + id + '" name="a-' + d.key + '" class="input" type="date" value="' + esc(v) + '">';
      else if (d.type === 'num') inp = '<input id="' + id + '" name="a-' + d.key + '" class="input" type="number" min="0" step="any" inputmode="decimal" value="' + esc(v) + '">';
      else inp = '<input id="' + id + '" name="a-' + d.key + '" class="input" type="text" value="' + esc(v) + '"' + (d.ph ? ' placeholder="Például ' + esc(d.ph) + '"' : '') + '>';
      return '<div class="field"><label for="' + id + '">' + esc(d.label + (d.unit ? ' (' + d.unit + ')' : '')) + '</label>' + inp + '</div>';
    }).join('');
  }
  function renderForm(id) {
    var h = id ? getL(id) : null;
    if (id && (!h || !h.sajat)) return notFound();
    var d = h || { cim: '', kat: '', leiras: '', menny: '', egyseg: 'db', allapot: 'bontatlan', armod: 'egyseg', ar: '', telephely: D().sites.length === 1 ? D().sites[0].id : '',
      atvetel: ['szemelyes'], eddig: A.addDays(30), attr: {}, lepcso: [], csomag: '', partnerAr: '', elsobbseg: '', szerep: OWN.szerep, telefon: OWN.telefon, email: OWN.email };
    setTop(h ? 'Hirdetés szerkesztése' : 'Új hirdetés', h ? h.cim : 'A hirdetés ebben a böngészőben marad meg', '');
    var f = function (name, label, input, cls, hint) { return '<div class="field ' + (cls || '') + '"><label for="i-' + name + '">' + esc(label) + '</label>' + input + (hint ? '<p class="hint" id="hint-' + name + '">' + hint + '</p>' : '') + '</div>'; };
    var inp = function (name, val, type, extra) { return '<input id="i-' + name + '" name="' + name + '" class="input" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + '>'; };
    var roles = M.ROLES.slice(); if (d.szerep && roles.indexOf(d.szerep) < 0) roles.push(d.szerep);
    var back = h ? 'hirdetes/' + esc(h.id) : 'sajat', tier = (d.lepcso || [])[0] || ['', ''];
    var sites = D().sites, used = h ? h._st.sold + h._st.reserved : 0;
    view.innerHTML =
      backBtn(back, h ? 'Vissza a hirdetéshez' : 'Vissza a saját hirdetéseihez') +
      '<form class="card card-pad" id="hform" novalidate aria-labelledby="title"><div class="form">' +
        '<h2 class="wide form-sec">Az anyag</h2>' +
        f('cim', 'Megnevezés', inp('cim', d.cim, 'text', 'required placeholder="Például OSB-lap 18 mm"'), 'wide') +
        f('kat', 'Kategória', '<select id="i-kat" name="kat" class="input" required>' + A.options(M.KAT.map(function (k) { return [k[0], k[1]]; }), d.kat, 'Válasszon kategóriát') + '</select>') +
        f('allapot', 'Állapot', '<select id="i-allapot" name="allapot" class="input">' + A.options(M.ALLAPOT, d.allapot) + '</select>') +
        f('leiras', 'Méret, típus', inp('leiras', d.leiras, 'text', 'placeholder="Például 125×250 cm, nútféderes"'), 'wide') +
        '<div class="wide form" id="attr-box" role="group" aria-label="A kategória tulajdonságai">' + attrFields(d.kat, d.attr || {}) + '</div>' +
        '<h2 class="wide form-sec">Készlet és átvétel</h2>' +
        f('menny', 'Mennyiség (teljes készlet)', inp('menny', d.menny, 'number', 'required min="0" step="any" inputmode="decimal"'), '', used ? 'Ebből már ' + esc(qtyOf(h._st.sold, h)) + ' eladva és ' + esc(qtyOf(h._st.reserved, h)) + ' foglalva.' : '') +
        f('egyseg', 'Egység', '<select id="i-egyseg" name="egyseg" class="input">' + A.options(M.EGYSEG, d.egyseg) + '</select>') +
        f('telephely', 'Telephely', '<select id="i-telephely" name="telephely" class="input" required>' + A.options(sites.map(function (s) { return [s.id, s.nev + ', ' + placeShort(s)]; }), d.telephely, 'Válasszon telephelyet') + '</select>', '',
          sites.length ? '' : 'Még nincs telephelye. <button type="button" class="link-btn" data-go="telephely/uj">Vegyen fel egyet.</button>') +
        f('eddig', 'Elérhető eddig', inp('eddig', d.eddig, 'date', 'required min="' + A.today() + '"')) +
        '<fieldset class="wide"><legend>Átvétel módja</legend><div class="checks" id="atv">' +
          [['szemelyes', 'Személyesen a telephelyen'], ['szallitas', 'Szállítással (a díjat a Beállításokban adja meg)']].map(function (o) {
            return '<label class="check"><input type="checkbox" name="atvetel" value="' + o[0] + '"' + ((d.atvetel || []).indexOf(o[0]) > -1 ? ' checked' : '') + '>' + esc(o[1]) + '</label>';
          }).join('') + '</div></fieldset>' +
        '<fieldset class="wide"><legend>Ár</legend><div class="checks" role="radiogroup" aria-label="Ár módja">' +
          [['egyseg', 'Egységár'], ['egyben', 'Egyben, a teljes tétel'], ['csomag', 'Csomagár'], ['ingyen', 'Ingyen elvihető'], ['megegyezes', 'Megegyezés szerint']].map(function (o) {
            return '<label class="check"><input type="radio" name="armod" value="' + o[0] + '"' + (d.armod === o[0] ? ' checked' : '') + '>' + esc(o[1]) + '</label>';
          }).join('') + '</div></fieldset>' +
        f('ar', 'Ár (Ft + áfa)', inp('ar', d.armod === 'ingyen' || d.armod === 'megegyezes' ? '' : d.ar, 'number', 'min="0" step="1" inputmode="numeric"' + (d.armod === 'ingyen' || d.armod === 'megegyezes' ? ' disabled' : '')), '', '<span id="ar-hint"></span>') +
        f('csomag', 'Csomagméret (egységben)', inp('csomag', d.csomag || '', 'number', 'min="0" step="any" inputmode="decimal"'), 'p-csomag', 'Hány egység van egy csomagban, például 10 m².') +
        f('lepcsoMin', 'Mennyiségi kedvezmény ettől', inp('lepcsoMin', tier[0], 'number', 'min="0" step="any" inputmode="decimal"'), 'p-lepcso', 'Ennyi egységtől érvényes a kedvezményes ár. Üresen hagyható.') +
        f('lepcsoAr', 'Kedvezményes egységár (Ft + áfa)', inp('lepcsoAr', tier[1], 'number', 'min="0" step="1" inputmode="numeric"'), 'p-lepcso') +
        f('partnerAr', 'Ár megbízható partnereknek (Ft + áfa)', inp('partnerAr', d.partnerAr || '', 'number', 'min="0" step="1" inputmode="numeric"'), 'p-partner', 'A Partnerek között felvett cégek ezt az árat kapják. Üresen hagyható.') +
        f('elsobbseg', 'Elsőbbség a partnereknek eddig', inp('elsobbseg', d.elsobbseg || '', 'date', 'min="' + A.today() + '"'), '', 'Eddig a napig a megbízható partnerek foglalhatnak elsőként. Üresen hagyható.') +
        '<h2 class="wide form-sec">Kapcsolattartó</h2>' +
        f('szerep', 'Kapcsolattartó szerepköre', '<select id="i-szerep" name="szerep" class="input">' + A.options(roles, d.szerep) + '</select>') +
        f('telefon', 'Telefon', inp('telefon', d.telefon, 'tel', 'autocomplete="off"')) +
        f('email', 'E-mail', inp('email', d.email, 'email', 'autocomplete="off"'), 'wide') +
      '</div>' +
      '<p class="legal" style="margin-top:16px">' + esc(LEGAL) + '</p>' +
      '<div class="form-actions" style="margin-top:12px"><button type="button" class="btn" data-go="' + back + '">Mégse</button>' +
        '<button type="submit" class="btn btn-primary">' + ic('check') + (h ? 'Mentés' : 'Hirdetés feladása') + '</button></div></form>';
    var form = document.getElementById('hform');
    function modeUi() {
      var m = (form.querySelector('input[name=armod]:checked') || {}).value || 'egyseg', ar = form.elements.ar;
      ar.disabled = m === 'ingyen' || m === 'megegyezes';
      if (ar.disabled) { ar.value = ''; A.fieldError(form, 'ar', ''); }
      form.querySelectorAll('.p-csomag').forEach(function (e) { e.hidden = m !== 'csomag'; });
      form.querySelectorAll('.p-lepcso').forEach(function (e) { e.hidden = m !== 'egyseg'; });
      form.querySelectorAll('.p-partner').forEach(function (e) { e.hidden = m === 'ingyen' || m === 'megegyezes'; });
      document.getElementById('ar-hint').textContent = { egyseg: 'Egy egység ára.', egyben: 'A teljes tétel ára.', csomag: 'Egy csomag ára.', ingyen: 'Ingyen elvihető anyaghoz nem kell ár.', megegyezes: 'Az árat az érdeklődővel egyezteti.' }[m];
      document.querySelector('label[for="i-partnerAr"]').textContent = m === 'egyben' ? 'Partnerár a teljes tételre (Ft + áfa)' : m === 'csomag' ? 'Csomagár megbízható partnereknek (Ft + áfa)' : 'Egységár megbízható partnereknek (Ft + áfa)';
    }
    modeUi();
    form.addEventListener('change', function (e) {
      if (e.target.name === 'armod') modeUi();
      if (e.target.name === 'kat') {
        var cur = {}; form.querySelectorAll('[name^="a-"]').forEach(function (x) { cur[x.name.slice(2)] = x.value; });
        document.getElementById('attr-box').innerHTML = attrFields(e.target.value, Object.assign({}, d.attr || {}, cur));
      }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = A.formData(form), bad = null;
      ['cim', 'kat', 'menny', 'ar', 'telephely', 'eddig', 'email', 'csomag', 'lepcsoMin', 'lepcsoAr', 'partnerAr', 'elsobbseg'].forEach(function (k) { A.fieldError(form, k, ''); });
      var atvBox = document.getElementById('atv'), old = document.getElementById('err-atvetel');
      if (old) old.remove();
      function err(k, m) { A.fieldError(form, k, m); bad = bad || k; }
      var mode = v.armod || 'egyseg', menny = parseFloat(v.menny), ar = parseFloat(v.ar);
      if (!v.cim) err('cim', 'Adja meg, milyen anyagot hirdet.');
      if (!v.kat) err('kat', 'Válasszon kategóriát.');
      if (!(menny > 0)) err('menny', 'A mennyiség legyen nullánál nagyobb.');
      else if (h && menny < used - 1e-9) err('menny', 'A mennyiség nem lehet kevesebb a már eladott vagy lefoglalt mennyiségnél (' + qtyOf(used, h) + ').');
      if (mode !== 'ingyen' && mode !== 'megegyezes' && !(ar > 0)) err('ar', 'Adja meg az árat, vagy jelölje ingyen elvihetőnek.');
      if (mode === 'csomag' && !(parseFloat(v.csomag) > 0)) err('csomag', 'Adja meg, hány egység van egy csomagban.');
      var tq = parseFloat(v.lepcsoMin), tp = parseFloat(v.lepcsoAr), lepcso = [];
      if (mode === 'egyseg' && (v.lepcsoMin || v.lepcsoAr)) {
        if (!(tq > 0)) err('lepcsoMin', 'Adja meg, mekkora mennyiségtől jár a kedvezmény.');
        else if (!(tp > 0)) err('lepcsoAr', 'Adja meg a kedvezményes egységárat.');
        else if (ar > 0 && tp >= ar) err('lepcsoAr', 'A kedvezményes ár legyen alacsonyabb az egységárnál.');
        else lepcso = [[tq, Math.round(tp)]];
      }
      var pa = parseFloat(v.partnerAr);
      if (v.partnerAr && mode !== 'ingyen' && mode !== 'megegyezes') {
        if (!(pa > 0)) err('partnerAr', 'A partnerár legyen nullánál nagyobb, vagy hagyja üresen.');
        else if (ar > 0 && pa > ar) err('partnerAr', 'A partnerár ne legyen magasabb a normál árnál.');
      }
      if (!v.telephely) err('telephely', 'Válassza ki, melyik telephelyen van az anyag.');
      if (!v.eddig) err('eddig', 'Adja meg, meddig elérhető az anyag.');
      else if (v.eddig < A.today()) err('eddig', 'Az elérhetőség vége ne legyen múltbeli dátum.');
      if (v.elsobbseg && v.elsobbseg < A.today()) err('elsobbseg', 'Az elsőbbség vége ne legyen múltbeli dátum.');
      if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) err('email', 'Az e-mail-cím formája nem megfelelő.');
      if (!(v.atvetel || []).length) {
        var p = document.createElement('p'); p.className = 'err'; p.id = 'err-atvetel'; p.textContent = 'Jelöljön meg legalább egy átvételi módot.';
        atvBox.insertAdjacentElement('afterend', p); bad = bad || 'atvetel';
      }
      if (bad) { var el = bad === 'atvetel' ? atvBox.querySelector('input') : form.elements[bad]; if (el) el.focus(); return; }
      var attr = {};
      M.attrsOf(v.kat).forEach(function (dd) {
        var x = v['a-' + dd.key];
        if (x == null || x === '') return;
        attr[dd.key] = dd.type === 'num' ? parseFloat(x) : x;
      });
      var site = D().siteById[v.telephely];
      var obj = Object.assign({}, h || {}, {
        id: h ? h.id : A.uid('s'), cim: v.cim, kat: v.kat, leiras: v.leiras, menny: menny, egyseg: v.egyseg, allapot: v.allapot,
        armod: mode, ar: mode === 'ingyen' || mode === 'megegyezes' ? 0 : Math.round(ar), csomag: mode === 'csomag' ? parseFloat(v.csomag) : 0,
        lepcso: lepcso, partnerAr: mode !== 'ingyen' && mode !== 'megegyezes' && pa > 0 ? Math.round(pa) : 0, elsobbseg: v.elsobbseg || '',
        telephely: v.telephely, megye: site ? site.megye : '', telepules: site ? site.telepules : '', atvetel: v.atvetel,
        eddig: v.eddig, attr: attr, sajat: true, elkelt: h ? !!h.elkelt : false,
        feladva: h ? h.feladva : A.today(), hirdeto: OWN.nev, szerep: v.szerep, telefon: v.telefon, email: v.email
      });
      saveL(obj);
      counts();
      A.toast(h ? 'A módosítás mentve.' : 'A hirdetés megjelent az Anyagpiacon.');
      S.from = 'sajat';
      A.go('hirdetes/' + obj.id);
    });
  }

  function notFound(what) {
    setTop(what === 'ugylet' ? 'Nincs ilyen ügylet' : what === 'telephely' ? 'Nincs ilyen telephely' : what === 'partner' ? 'Nincs ilyen partner' : 'Nincs ilyen hirdetés', '', '');
    var back = what === 'ugylet' ? ['erdeklodesek', 'Vissza az érdeklődésekhez'] : what === 'telephely' ? ['telephelyek', 'Vissza a telephelyekhez'] : what === 'partner' ? ['partnerek', 'Vissza a partnerekhez'] : ['hirdetesek', 'Vissza a hirdetésekhez'];
    view.innerHTML = '<div class="empty"><b>Ez az elem már nem elérhető</b>Lehet, hogy törölték, vagy Ön visszaállította a mintaadatokat.<div style="margin-top:14px"><button type="button" class="btn" data-go="' + back[0] + '">' + back[1] + '</button></div></div>';
  }

  /* =========================================================== érdeklődések és ügyletek */
  function dealState(x) {
    if (x.allapot === 'foglalva' && !M.reservationLive(x)) return ['Lejárt foglalás', 'badge-gray'];
    return [M.UGYN[x.allapot] || x.allapot, { erdeklodes: '', foglalva: 'badge-warn', atadva: 'badge-ok', lemondva: 'badge-rust' }[x.allapot]];
  }
  function dealRow(x) {
    var h = getL(x.hirdetes), st = dealState(x), u = h ? h.egyseg : '';
    return '<div class="deal-row"><div class="c1"><button type="button" class="stretch" data-deal-open="' + esc(x.id) + '">' + esc(x.vevo) + '</button>' +
        '<div class="t2">' + esc(h ? h.cim : 'Törölt hirdetés') + '</div></div>' +
      '<div class="c2 t2">' + esc(A.fmtNum(x.menny) + ' ' + u) + (x.atvetel === 'szallitas' ? ', szállítással' : ', személyesen') +
        (x.allapot === 'foglalva' ? '<br>' + (M.reservationLive(x) ? 'Foglalva ' + esc(A.fmtDateIg(x.foglalvaEddig)) : 'A foglalás lejárt (' + esc(A.fmtDate(x.foglalvaEddig)) + ')') : '') + '</div>' +
      '<div class="c3 amt">' + esc(amt(x.vegosszeg)) + '<small>' + esc(ago(x.letrehozva)) + '</small></div>' +
      '<div class="c4"><span class="badge ' + st[1] + '">' + esc(st[0]) + '</span>' + (isPartner(x.partner) ? ' <span class="badge badge-ok">Partner</span>' : '') + '</div></div>';
  }
  function renderDeals() {
    var d = D(), all = d.deals.slice().sort(function (a, b) { return (b.letrehozva || '').localeCompare(a.letrehozva || '') || b.id.localeCompare(a.id); });
    var c = function (k) { return all.filter(function (x) { return x.allapot === k; }).length; };
    var list = S.deal ? all.filter(function (x) { return x.allapot === S.deal; }) : all;
    var openN = c('erdeklodes'), resN = all.filter(function (x) { return M.reservationLive(x); }).length, expN = c('foglalva') - resN;
    setTop('Érdeklődések', openN + ' új érdeklődés, ' + resN + ' érvényes foglalás' + (expN ? ', ' + expN + ' lejárt foglalás' : ''), topBtn('CSV-export', 'download', 'data-act="csv-ugylet"'));
    var segs = [['', 'Mind', all.length], ['erdeklodes', 'Érdeklődés', openN], ['foglalva', 'Foglalva', c('foglalva')], ['atadva', 'Átadva', c('atadva')], ['lemondva', 'Lemondva', c('lemondva')]];
    view.innerHTML =
      '<p class="muted" style="font-size:14px">Itt követheti a hirdetéseire érkezett érdeklődéseket. Minden ügylet az érdeklődéstől a foglaláson át az átadásig halad, és közben bármikor lemondható. A lejárt foglalás mennyisége automatikusan újra szabad lesz.</p>' +
      '<div class="seg-wrap"><div class="seg f" role="group" aria-label="Szűrés állapot szerint">' + segs.map(function (s) {
        return '<button type="button" data-deal-filter="' + s[0] + '" aria-pressed="' + (S.deal === s[0]) + '">' + esc(s[1]) + ' <span class="n">' + s[2] + '</span></button>';
      }).join('') + '</div></div>' +
      (list.length ? '<div class="card deal-list" id="deal-list">' + list.map(dealRow).join('') + '</div>' :
        '<div class="empty"><b>Ebben az állapotban nincs ügylet</b>Válasszon másik szűrőt.</div>');
  }

  function unitText(x, h) {
    if (x.egysegar != null) return A.fmtFt(Math.round(x.egysegar * 100) / 100) + (h && h.egyseg ? '/' + h.egyseg : '') + (+x.egysegar ? VAT : '');
    return (x.armod || (h && h.armod)) === 'egyben' ? 'egyben, a teljes tétel ára' : 'megegyezés szerint';
  }
  function stepper(x) {
    var order = ['erdeklodes', 'foglalva', 'atadva'], i = order.indexOf(x.allapot);
    if (x.allapot === 'atadva') i = 2;
    var labels = ['Érdeklődés', 'Foglalva', 'Átadva'];
    return '<ol class="steps' + (x.allapot === 'lemondva' ? ' off' : '') + '" aria-label="Az ügylet állapota">' + labels.map(function (l, k) {
      var cls = x.allapot === 'lemondva' ? '' : k < i || (k === 2 && i === 2) ? 'done' : k === i ? 'cur' : '';
      return '<li class="' + cls + '"' + (k === i && x.allapot !== 'lemondva' ? ' aria-current="step"' : '') + '>' + esc(l) + '</li>';
    }).join('') + '</ol>';
  }
  function renderDeal(id) {
    var x = getDeal(id);
    if (!x) return notFound('ugylet');
    var h = getL(x.hirdetes), st = dealState(x), liveRes = M.reservationLive(x), p = D().partnerById[x.partner];
    setTop('Ügylet', x.vevo + (h ? ' · ' + h.cim : ''), '');
    var acts = '';
    if (x.allapot === 'erdeklodes') acts = '<button type="button" class="btn btn-primary" data-go="ugyletfoglal/' + esc(x.id) + '">' + ic('calendar') + 'Foglalás</button>' +
      '<button type="button" class="btn" data-go="ugyletatad/' + esc(x.id) + '">' + ic('check') + 'Átadás rögzítése</button>';
    else if (x.allapot === 'foglalva') acts = '<button type="button" class="btn btn-primary" data-go="ugyletatad/' + esc(x.id) + '">' + ic('check') + 'Átadás rögzítése</button>' +
      '<button type="button" class="btn" data-deal="hosszabbit">' + ic('calendar') + (liveRes ? 'Foglalás meghosszabbítása' : 'Újrafoglalás') + '</button>';
    else if (x.allapot === 'atadva') acts = '<button type="button" class="btn btn-primary" data-go="bizonylat/' + esc(x.id) + '">' + ic('file') + 'Bizonylat</button>' +
      '<button type="button" class="btn" data-deal="bizonylat-txt">' + ic('download') + 'Letöltés (.txt)</button>' +
      '<button type="button" class="btn" data-deal="visszavon">' + ic('undo') + 'Átadás visszavonása</button>';
    else if (x.allapot === 'lemondva') acts = '<button type="button" class="btn" data-deal="ujranyit">' + ic('undo') + 'Újranyitás érdeklődésként</button>';
    if (x.allapot !== 'atadva') acts += '<button type="button" class="btn" data-go="ugyletszerk/' + esc(x.id) + '">' + ic('edit') + 'Szerkesztés</button>';
    if (x.allapot === 'erdeklodes' || x.allapot === 'foglalva') acts += '<button type="button" class="btn" data-deal="lemond">' + ic('x') + 'Lemondás</button>';
    if (x.allapot !== 'atadva') acts += '<button type="button" class="btn" data-deal="valasz">' + ic('mail') + 'Válaszlevél</button>';
    view.innerHTML =
      backBtn('erdeklodesek', 'Vissza az érdeklődésekhez') +
      '<div class="d-head"><div style="min-width:0"><p class="item-sub">Ügylet' + (x.szam ? ', bizonylatszám ' + esc(x.szam) : '') + '</p><h2 class="d-title">' + esc(x.vevo) + '</h2>' +
        '<p class="d-sub">' + esc(h ? h.cim : 'Törölt hirdetés') + ', ' + esc(A.fmtNum(x.menny) + ' ' + (h ? h.egyseg : '')) + '</p>' +
        '<div class="tags" style="margin-top:8px"><span class="badge ' + st[1] + '">' + esc(st[0]) + '</span>' + (p ? '<span class="badge badge-ok">Megbízható partner</span>' : '') + '</div></div>' +
        '<div class="d-actions">' + acts + '</div></div>' +
      '<section class="card card-pad" aria-label="Állapot">' + stepper(x) +
        (x.allapot === 'foglalva' && !liveRes ? '<div style="margin-top:16px">' + notice('A foglalás lejárt (' + esc(A.fmtDate(x.foglalvaEddig)) + '), a mennyiség visszakerült a szabad készletbe. Foglalja újra, vagy rögzítse az átadást, ha közben elvitték.') + '</div>' : '') +
        (x.allapot === 'lemondva' ? '<p class="hint" style="margin-top:12px">Az ügyletet lemondták, a mennyiség nem foglal készletet.' +
          (x.szamErvenytelen ? ' Az átadást visszavonták, ezért a bizonylat érvénytelen (száma ' + esc(x.szamErvenytelen) + '). Ezt a számot az eszköz nem adja ki újra.' : '') + '</p>' : '') + '</section>' +
      '<div class="detail"><div class="col">' +
        sec('u-adat', 'Az ügylet', '<dl class="kv">' +
          kv('Mennyiség', A.fmtNum(x.menny) + ' ' + (h ? h.egyseg : '')) + kv('Egységár', unitText(x, h)) +
          kv('Anyag ára', amt(x.osszeg)) + kv('Szállítási díj', x.atvetel === 'szallitas' ? ft(x.szallDij || 0) : 'Nincs, személyes átvétel') +
          kvh('Összesen', '<b class="strong">' + esc(amt(x.vegosszeg)) + '</b>') + kv('Megjegyzés az árhoz', x.arMegj || '–') +
          kv('Átvétel módja', x.atvetel === 'szallitas' ? 'Szállítással' + (x.celMegye ? ', ' + x.celMegye + (x.celMegye === 'Budapest' ? '' : ' megye') : x.km ? ', ' + x.km + ' km' : '') : 'Személyesen' + (h && h._site ? ', ' + h._site.nev : '')) +
          (x.allapot === 'foglalva' ? kv('Foglalás vége', A.fmtDateLong(x.foglalvaEddig) + ' (' + M.weekday(x.foglalvaEddig) + ')') : '') +
          kv('Létrehozva', A.fmtDate(x.letrehozva)) + (x.atadva ? kv('Átadva', A.fmtDate(x.atadva)) : '') + (x.szam ? kv('Bizonylatszám', x.szam) : '') + '</dl>' +
          (x.uzenet ? '<h3 style="margin:18px 0 8px">Üzenet, megjegyzés</h3><div class="note-box">' + esc(x.uzenet) + '</div>' : '')) +
      '</div><div class="col">' +
        sec('u-vevo', 'Vevő', '<dl class="kv" style="grid-template-columns:1fr">' + kv('Cég', x.vevo) + kv('Kapcsolattartó', x.szerep || '–') + kv('Telefon', x.telefon || '–') + kv('E-mail', x.email || '–') +
          (p ? kv('Partner óta', A.fmtDate(p.ota)) : '') + '</dl>') +
        (h ? sec('u-tetel', 'A tétel', '<p><button type="button" class="link-btn" data-open="' + esc(h.id) + '">' + esc(h.cim) + '</button></p>' +
          '<p class="hint" style="margin:4px 0 12px">' + esc(h._site ? h._site.nev : place(h)) + '</p>' + stockBar(h) + stockLegend(h)) : '') +
      '</div></div>';
  }

  /* ügylet űrlap: új (foglalás, eladás, érdeklődés) vagy meglévő szerkesztése, foglalása, átadása */
  function renderDealForm(kind, id) {
    var x = kind.indexOf('ugylet') === 0 ? getDeal(id) : null;
    if (kind.indexOf('ugylet') === 0 && !x) return notFound('ugylet');
    var h = getL(x ? x.hirdetes : id);
    if (!h || !h.sajat) return notFound();
    var target = { foglalas: 'foglalva', eladas: 'atadva', erdfelvetel: 'erdeklodes', ugyletfoglal: 'foglalva', ugyletatad: 'atadva', ugyletszerk: x ? x.allapot : '' }[kind];
    var d = D(), set = settings(), mod = set.szallitas.mod;
    var st = M.stock(h, d.deals, x ? x.id : null), avail = st.avail;
    var title = { foglalva: 'Foglalás rögzítése', atadva: 'Átadás rögzítése', erdeklodes: 'Érdeklődés felvétele' }[target] || 'Ügylet szerkesztése';
    if (kind === 'ugyletszerk') title = 'Ügylet szerkesztése';
    setTop(title, h.cim, '');
    var v = x || { partner: '', vevo: '', szerep: 'Projektvezető', telefon: '', email: '', menny: h.armod === 'egyben' ? avail : '', atvetel: (h.atvetel || ['szemelyes'])[0], celMegye: '', km: '', uzenet: '', foglalvaEddig: '' };
    var eddig = v.foglalvaEddig && v.foglalvaEddig >= A.today() ? v.foglalvaEddig : M.nextFriday();
    var back = x ? 'ugylet/' + x.id : 'hirdetes/' + h.id;
    var f = function (name, label, input, cls, hint) { return '<div class="field ' + (cls || '') + '"><label for="i-' + name + '">' + esc(label) + '</label>' + input + (hint ? '<p class="hint">' + hint + '</p>' : '') + '</div>'; };
    var inp = function (name, val, type, extra) { return '<input id="i-' + name + '" name="' + name + '" class="input" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + '>'; };
    var roles = M.ROLES.slice(); if (v.szerep && roles.indexOf(v.szerep) < 0) roles.push(v.szerep);
    var atvs = h.atvetel && h.atvetel.length ? h.atvetel : ['szemelyes'];
    var needPrice = h.armod === 'megegyezes' && target !== 'erdeklodes';
    view.innerHTML =
      backBtn(back, x ? 'Vissza az ügylethez' : 'Vissza a hirdetéshez') +
      '<form class="card card-pad" id="uform" novalidate aria-labelledby="title"><div class="form">' +
        '<div class="wide">' + notice('<b class="strong">' + esc(h.cim) + '</b><br>' + esc(h._site ? h._site.nev : place(h)) + ', szabad ' + esc(qtyOf(avail, h)) + ', ' + esc(priceText(h)) +
          (h.partnerAr > 0 ? ', partnereknek ' + esc(A.fmtFt(h.partnerAr) + unitOf(h) + VAT) : ''), 'ok', 'box') + '</div>' +
        f('vevo', 'Vevő', '<select id="i-vevo" name="vevo" class="input">' + A.options(d.partners.map(function (p) { return [p.id, p.nev + ' (megbízható partner)']; }), v.partner || '', 'Más cég') + '</select>') +
        f('vevonev', 'A vevő cég neve', inp('vevonev', v.partner ? '' : v.vevo, 'text', 'placeholder="Például Minta Kft."'), 'p-vevonev') +
        f('szerep', 'Kapcsolattartó szerepköre', '<select id="i-szerep" name="szerep" class="input">' + A.options(roles, v.szerep) + '</select>') +
        f('telefon', 'Telefon', inp('telefon', v.telefon, 'tel', 'autocomplete="off"')) +
        f('email', 'E-mail', inp('email', v.email, 'email', 'autocomplete="off"')) +
        f('menny', 'Mennyiség (' + h.egyseg + ')', inp('menny', v.menny, 'number', 'min="0" step="any" inputmode="decimal"' + (h.armod === 'egyben' ? ' readonly' : '')), '',
          h.armod === 'egyben' ? 'Egyben hirdetett tétel, csak a teljes mennyiség adható el.' : 'Legfeljebb ' + esc(qtyOf(avail, h)) + ' szabad.') +
        (needPrice ? f('alkuar', 'Megállapodott ár (Ft, a teljes mennyiségre)', inp('alkuar', x && x.osszeg != null ? x.osszeg : '', 'number', 'min="0" step="1" inputmode="numeric"')) : '') +
        (target === 'foglalva' ? f('fogl', 'Foglalva eddig', inp('fogl', eddig, 'date', 'min="' + A.today() + '"'), '', 'Ha nem módosítja, a következő péntek. Lejárat után a mennyiség automatikusan újra szabad lesz.') : '') +
        '<fieldset class="wide"><legend>Átvétel</legend><div class="checks" role="radiogroup" aria-label="Átvétel módja">' + atvs.map(function (a) {
          return '<label class="check"><input type="radio" name="atv" value="' + a + '"' + (v.atvetel === a || (atvs.length === 1) ? ' checked' : '') + '>' + (a === 'szallitas' ? 'Szállítással' : 'Személyesen' + (h._site ? ', ' + esc(h._site.nev) : '')) + '</label>';
        }).join('') + '</div></fieldset>' +
        (mod === 'sav' ? f('km', 'Távolság (km)', inp('km', v.km, 'number', 'min="0" step="any" inputmode="decimal"'), 'p-ship', 'A díj a Beállításokban megadott távolságsávok szerint alakul.') :
          f('celmegye', 'Szállítás ide (megye)', '<select id="i-celmegye" name="celmegye" class="input">' + A.options(A.MEGYEK, v.celMegye || h.megye, 'Válasszon megyét') + '</select>', 'p-ship', 'A Beállításokban erre a megyére megadott díj érvényes.')) +
        f('uzenet', 'Megjegyzés', '<textarea id="i-uzenet" name="uzenet" class="input" rows="3">' + esc(v.uzenet || '') + '</textarea>', 'wide') +
        '<div class="wide" id="prio"></div>' +
        '<div class="wide"><div class="sum" id="sum" aria-live="polite"></div></div>' +
      '</div>' +
      '<div class="form-actions" style="margin-top:16px"><button type="button" class="btn" data-go="' + back + '">Mégse</button>' +
        '<button type="submit" class="btn btn-primary">' + ic('check') + (kind === 'ugyletszerk' ? 'Mentés' : title) + '</button></div></form>';
    var form = document.getElementById('uform');
    function cur() {
      var fd = A.formData(form), pid = fd.vevo, p = d.partnerById[pid];
      return { fd: fd, p: p, q: parseFloat(fd.menny) || 0, atv: fd.atv || atvs[0] };
    }
    function calc() {
      var c = cur(), q = M.quote(h, c.q, { partner: !!(c.p && c.p.ar), atvetel: c.atv, megye: c.fd.celmegye, km: c.fd.km }, set);
      if (needPrice) { var al = parseFloat(c.fd.alkuar); q.sub = al >= 0 ? Math.round(al) : null; q.unit = q.sub != null && c.q > 0 ? q.sub / c.q : null; q.note = 'Megállapodott ár';
        if (c.atv === 'szallitas') { var sh = M.shipFee(set, c.fd.celmegye, c.fd.km, q.sub); q.fee = sh.fee; q.feeOk = sh.ok; q.feeNote = sh.note; }
        q.total = q.sub == null ? null : q.sub + (q.fee || 0); }
      return q;
    }
    function ui() {
      var c = cur();
      form.querySelectorAll('.p-vevonev').forEach(function (e) { e.hidden = !!c.p; });
      form.querySelectorAll('.p-ship').forEach(function (e) { e.hidden = c.atv !== 'szallitas'; });
      var q = calc();
      document.getElementById('sum').innerHTML =
        '<div><span>Egységár</span><b>' + (q.unit == null ? (h.armod === 'egyben' ? 'egyben' : 'megegyezés szerint') : esc(A.fmtFt(Math.round(q.unit * 100) / 100) + '/' + h.egyseg + VAT)) + '</b></div>' +
        '<div><span>Anyag ára</span><b>' + esc(ft(q.sub)) + '</b></div>' +
        (c.atv === 'szallitas' ? '<div><span>Szállítási díj</span><b>' + (q.feeOk ? esc(ft(q.fee)) : 'nincs beállítva') + '</b></div>' : '') +
        '<div class="tot"><span>Összesen</span><b>' + esc(ft(q.total)) + '</b></div>' +
        (q.note || (c.atv === 'szallitas' && q.feeNote) ? '<p>' + esc([q.note, c.atv === 'szallitas' ? q.feeNote : ''].filter(Boolean).join('. ')) + '</p>' : '');
      var pr = document.getElementById('prio');
      pr.innerHTML = prioActive(h) && !(c.p && c.p.elso) && target !== 'erdeklodes' ? notice('Ez a tétel ' + esc(A.fmtDateIg(h.elsobbseg)) + ' a megbízható partnereknek van fenntartva. Az ügyletet így is rögzítheti, de érdemes előbb a partnereknek szólni.') : '';
    }
    form.addEventListener('input', ui);
    form.addEventListener('change', function (e) {
      if (e.target.name === 'vevo') {
        var p = d.partnerById[e.target.value];
        if (p) { form.elements.szerep.value = M.ROLES.indexOf(p.szerep) > -1 ? p.szerep : form.elements.szerep.value; form.elements.telefon.value = p.telefon; form.elements.email.value = p.email; }
      }
      ui();
    });
    ui();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = cur(), fd = c.fd, bad = null;
      ['vevonev', 'menny', 'email', 'fogl', 'celmegye', 'km', 'alkuar'].forEach(function (k) { A.fieldError(form, k, ''); });
      function err(k, m) { A.fieldError(form, k, m); bad = bad || k; }
      if (!c.p && !fd.vevonev) err('vevonev', 'Adja meg a vevő cég nevét, vagy válasszon partnert.');
      if (fd.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fd.email)) err('email', 'Az e-mail-cím formája nem megfelelő.');
      var needsStock = target === 'foglalva' || target === 'atadva';
      if (needsStock && h.elkelt) err('menny', 'A tétel elkeltként van jelölve. Ha még van belőle, előbb tegye újra elérhetővé a hirdetésnél.');
      else if (h.armod === 'csomag' && c.q > 0 && Math.abs(c.q / h.csomag - Math.round(c.q / h.csomag)) > 1e-6 && Math.abs(c.q - avail) > 1e-6)
        err('menny', 'Csomagáras tétel, ezért ' + qtyOf(h.csomag, h) + ' többszörösét adja meg, vagy a teljes szabad mennyiséget (' + qtyOf(avail, h) + ').');
      if (!(c.q > 0)) err('menny', 'Adja meg a mennyiséget.');
      else if (needsStock && c.q > avail + 1e-9) err('menny', 'Legfeljebb ' + qtyOf(avail, h) + ' adható, ennyi a szabad készlet.');
      if (needPrice && !(parseFloat(fd.alkuar) >= 0 && fd.alkuar !== '')) err('alkuar', 'Adja meg a megállapodott árat.');
      if (target === 'foglalva') { if (!fd.fogl) err('fogl', 'Adja meg, meddig szól a foglalás.'); else if (fd.fogl < A.today()) err('fogl', 'A foglalás vége ne legyen múltbeli dátum.'); }
      var q = calc();
      if (c.atv === 'szallitas' && !q.feeOk) err(mod === 'sav' ? 'km' : 'celmegye', q.feeNote + ' A díjakat a Beállításokban adhatja meg.');
      if (bad) { var el = form.elements[bad]; if (el) el.focus(); return; }
      var now = A.today();
      var obj = Object.assign({}, x || { id: A.uid('d'), letrehozva: now, hirdetes: h.id, szam: '', atadva: '' }, {
        partner: c.p ? c.p.id : '', vevo: c.p ? c.p.nev : fd.vevonev, szerep: fd.szerep, telefon: fd.telefon, email: fd.email,
        menny: c.q, atvetel: c.atv, celMegye: c.atv === 'szallitas' && mod !== 'sav' ? fd.celmegye : '', km: c.atv === 'szallitas' && mod === 'sav' ? fd.km : '',
        armod: h.armod, egysegar: q.unit, osszeg: q.sub, szallDij: c.atv === 'szallitas' ? q.fee : 0, vegosszeg: q.total, arMegj: q.note, uzenet: fd.uzenet,
        allapot: target || (x && x.allapot) || 'erdeklodes'
      });
      if (target === 'foglalva') obj.foglalvaEddig = fd.fogl;
      if (obj.allapot === 'atadva' && !obj.szam) { obj.atadva = now; obj.szam = nextReceipt(now); delete obj.szamErvenytelen; }
      saveDeal(obj);
      counts();
      var hh = getL(h.id);
      A.toast(obj.allapot === 'atadva' ? (hh && hh._st.soldOut ? 'Az átadás rögzítve. A tétel elfogyott, elkeltként látszik.' : 'Az átadás rögzítve, a készlet csökkent.') :
        obj.allapot === 'foglalva' ? 'A foglalás rögzítve ' + A.fmtDateIg(obj.foglalvaEddig) + '.' : 'Az ügylet mentve.');
      A.go('ugylet/' + obj.id);
    });
  }
  function nextReceipt(date) {
    var y = String(date).slice(0, 4), max = 0;
    D().deals.forEach(function (d) { [d.szam, d.szamErvenytelen].forEach(function (n) { var m = /^ÁB-(\d{4})-(\d+)$/.exec(n || ''); if (m && m[1] === y) max = Math.max(max, +m[2]); }); });
    return M.receiptNo(date, max + 1);
  }

  /* ---- átadás-átvételi bizonylat: szöveg (.txt) és nyomtatható nézet */
  function receiptData(x) {
    var h = getL(x.hirdetes) || { cim: 'Törölt hirdetés', egyseg: '', kat: '', attr: {}, leiras: '' }, site = h._site;
    /* a „Méret, típus” sorban már leírt tulajdonság (pl. „60×60 cm”, „szürke”) nem ismétlődik külön sorban */
    var leirasKis = (h.leiras || '').toLowerCase();
    var attrs = M.attrsOf(h.kat).filter(function (d) { return h.attr && h.attr[d.key] != null && h.attr[d.key] !== ''; }).map(function (d) { return [d.label, M.attrText(d, h.attr[d.key])]; })
      .filter(function (a) {
        /* csak egész szóként egyezzen: a „6 mm” ne essen ki a „16 mm” miatt */
        var t = String(a[1] || '').toLowerCase(), i = t ? leirasKis.indexOf(t) : -1;
        for (; i > -1; i = leirasKis.indexOf(t, i + 1)) {
          var pre = leirasKis.charAt(i - 1), post = leirasKis.charAt(i + t.length);
          if (!/[0-9a-zà-ž,.×]/.test(pre) && !/[0-9a-zà-ž]/.test(post)) return false;
        }
        return true;
      });
    return {
      h: h, site: site,
      rows: [['Megnevezés', h.cim], ['Kategória', M.katName(h.kat)], ['Méret, típus', h.leiras || '–']].concat(attrs).concat([
        ['Állapot', M.ALLN[h.allapot] || '–'], ['Mennyiség', A.fmtNum(x.menny) + ' ' + h.egyseg],
        ['Egységár', unitText(x, h)],
        ['Anyag ára', ft(x.osszeg)], ['Szállítási díj', x.atvetel === 'szallitas' ? ft(x.szallDij || 0) : '0 Ft, személyes átvétel']]),
      total: ft(x.vegosszeg),
      atv: x.atvetel === 'szallitas' ? 'Szállítással' + (x.celMegye ? ', ' + x.celMegye + (x.celMegye === 'Budapest' ? '' : ' megye') : x.km ? ', ' + x.km + ' km' : '') : 'Személyesen' + (site ? ', ' + site.nev + ', ' + place(site) : '')
    };
  }
  function receiptText(x) {
    var r = receiptData(x), pad = function (s) { s = String(s); return s + new Array(Math.max(2, 20 - s.length)).join(' '); };
    var L = ['ÁTADÁS-ÁTVÉTELI BIZONYLAT', '', pad('Bizonylatszám') + x.szam, pad('Kelt') + A.fmtDate(x.atadva || A.today()), '',
      'ÁTADÓ', OWN.nev, r.site ? r.site.nev + ', ' + place(r.site) : '', OWN.szerep + ', ' + OWN.telefon + ', ' + OWN.email, '',
      'ÁTVEVŐ', x.vevo, [x.szerep, x.telefon, x.email].filter(Boolean).join(', '), '',
      'ÁTADOTT ANYAG'].concat(r.rows.map(function (a) { return pad(a[0]) + a[1]; })).concat([pad('Összesen') + r.total, '', pad('Átvétel módja') + r.atv]);
    if (x.uzenet) L.push('', 'Megjegyzés', x.uzenet);
    L.push('', 'Az átvevő az anyagot megtekintette, a mennyiséget és az állapotot rendben találta.',
      'Ez a bizonylat az anyag átadását rögzíti, nem számla. ' + LEGAL, '', '',
      'Átadó aláírása ............................        Átvevő aláírása ............................');
    return L.filter(function (l, i) { return !(l === '' && L[i - 1] === ''); }).join('\r\n') + '\r\n';
  }
  function renderReceipt(id) {
    var x = getDeal(id);
    if (!x || x.allapot !== 'atadva') return notFound('ugylet');
    var r = receiptData(x);
    setTop('Bizonylat', x.szam + ' · ' + x.vevo, '');
    view.innerHTML = backBtn('ugylet/' + x.id, 'Vissza az ügylethez') +
      '<div class="sheet-tools no-print"><p class="hint">Nyomtatáskor csak a bizonylat kerül a lapra. Ha a nyomtatás nem indul el, töltse le a szövegfájlt.</p><div class="tools">' +
        '<button type="button" class="btn" data-deal="bizonylat-txt">' + ic('download') + 'Letöltés (.txt)</button>' +
        '<button type="button" class="btn btn-primary" data-act="print">' + ic('file') + 'Nyomtatás</button></div></div>' +
      '<div class="sheet-wrap"><article class="sheet" aria-label="Átadás-átvételi bizonylat">' +
        '<div class="sh-head"><div><h2>Átadás-átvételi bizonylat</h2><p class="sh-sub">' + esc(r.h.cim) + '</p></div>' +
          '<div class="sh-meta">Bizonylatszám<br><b>' + esc(x.szam) + '</b><br>Kelt ' + esc(A.fmtDate(x.atadva)) + '</div></div>' +
        '<dl class="sh-kv" style="margin-top:18px">' +
          '<div><dt>Átadó</dt><dd><b>' + esc(OWN.nev) + '</b><br>' + esc(r.site ? r.site.nev + ', ' + place(r.site) : '') + '<br>' + esc(OWN.szerep + ', ' + OWN.telefon) + '<br>' + esc(OWN.email) + '</dd></div>' +
          '<div><dt>Átvevő</dt><dd><b>' + esc(x.vevo) + '</b><br>' + esc(x.szerep || '') + '<br>' + esc([x.telefon, x.email].filter(Boolean).join(', ')) + '</dd></div></dl>' +
        '<h3>Átadott anyag</h3><table><tbody>' + r.rows.map(function (a) { return '<tr><td>' + esc(a[0]) + '</td><td class="r">' + esc(a[1]) + '</td></tr>'; }).join('') +
          '<tr class="sh-tot"><td>Összesen</td><td class="r">' + esc(r.total) + '</td></tr></tbody></table>' +
        '<h3>Átvétel</h3><p>' + esc(r.atv) + '</p>' + (x.uzenet ? '<h3>Megjegyzés</h3><p>' + esc(x.uzenet) + '</p>' : '') +
        '<p class="sh-foot">Az átvevő az anyagot megtekintette, a mennyiséget és az állapotot rendben találta. Ez a bizonylat az anyag átadását rögzíti, nem számla. ' + esc(LEGAL) + '</p>' +
        '<div class="sign"><div>Átadó aláírása</div><div>Átvevő aláírása</div></div>' +
      '</article></div>';
  }

  /* =========================================================== telephelyek */
  function renderSites() {
    var d = D();
    setTop('Telephelyek', d.sites.length + ' raktár, telephely vagy építkezés', topBtn('Új telephely', 'plus', 'data-go="telephely/uj"', 'btn-primary'));
    view.innerHTML = '<p class="muted" style="font-size:14px">Minden telephelynek saját készlete, átvételi címe és átvételi ideje van. Hirdetés feladásakor válassza ki, melyik telephelyen van az anyag.</p>' +
      (d.sites.length ? '<div class="grid">' + d.sites.map(function (s) {
        var ls = d.listings.filter(function (h) { return h.sajat && h.telephely === s.id; }), act = ls.filter(live);
        var value = act.reduce(function (a, h) { var t = M.priceFor(h, h._st.avail, false).sub; return a + (t || 0); }, 0);
        var res = ls.reduce(function (a, h) { return a + (h._st.reserved > 0 ? 1 : 0); }, 0);
        return '<article class="card item">' +
          '<div class="ad-top"><div class="ad-ico">' + ic(s.tipus === 'epitkezes' ? 'box' : 'pin') + '</div><div style="min-width:0">' +
            '<p class="item-sub" style="margin:0 0 2px">' + esc(M.TIPUSN[s.tipus] || '') + '</p>' +
            '<h2 class="item-title"><button type="button" class="title-link" data-go="telephely/' + esc(s.id) + '">' + esc(s.nev) + '</button></h2>' +
            '<p class="item-sub">' + esc(place(s)) + '</p></div></div>' +
          '<dl class="kv">' + kv('Átvételi idő', s.ido || '–', 'wide') + kv('Kapcsolattartó', (s.szerep || '–') + (s.telefon ? ', ' + s.telefon : ''), 'wide') + (s.megj ? kv('Tudnivaló', s.megj, 'wide') : '') + '</dl>' +
          '<div class="mini"><span>Aktív tétel <b class="num">' + act.length + '</b></span><span>Szabad készlet értéke <b class="num">' + esc(ft(value)) + '</b></span><span>Foglalt tétel <b class="num">' + res + '</b></span></div>' +
          '<div class="own-acts">' +
            '<button type="button" class="btn btn-sm" data-act="site-ads" data-id="' + esc(s.id) + '">' + ic('tag') + 'Hirdetései (' + ls.length + ')</button>' +
            '<button type="button" class="btn btn-sm" data-go="telephely/' + esc(s.id) + '" aria-label="' + esc(s.nev) + ' szerkesztése">' + ic('edit') + 'Szerkesztés</button>' +
            '<button type="button" class="btn btn-sm" data-act="site-del" data-id="' + esc(s.id) + '" aria-label="' + esc(s.nev) + ' törlése">' + ic('trash') + 'Törlés</button>' +
          '</div></article>';
      }).join('') + '</div>' : '<div class="empty"><b>Még nincs telephelye</b>Vegye fel a raktárát vagy az építkezést, ahonnan az anyag elvihető.</div>');
  }
  function renderSiteForm(id) {
    var s = id === 'uj' ? null : D().siteById[id];
    if (id !== 'uj' && !s) return notFound('telephely');
    var v = s || { nev: '', tipus: 'raktar', megye: '', telepules: '', ido: 'Hétköznap 7 és 15 óra között', szerep: 'Raktárvezető', telefon: '', megj: '' };
    setTop(s ? 'Telephely szerkesztése' : 'Új telephely', s ? s.nev : 'Raktár, telephely vagy építkezés', '');
    var f = function (name, label, input, cls, hint) { return '<div class="field ' + (cls || '') + '"><label for="i-' + name + '">' + esc(label) + '</label>' + input + (hint ? '<p class="hint">' + hint + '</p>' : '') + '</div>'; };
    var inp = function (name, val, type, extra) { return '<input id="i-' + name + '" name="' + name + '" class="input" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + '>'; };
    var roles = M.ROLES.slice(); if (v.szerep && roles.indexOf(v.szerep) < 0) roles.push(v.szerep);
    view.innerHTML = backBtn('telephelyek', 'Vissza a telephelyekhez') +
      '<form class="card card-pad" id="sform" novalidate aria-labelledby="title"><div class="form">' +
        f('nev', 'Név', inp('nev', v.nev, 'text', 'required placeholder="Például Központi raktár"'), 'wide') +
        f('tipus', 'Típus', '<select id="i-tipus" name="tipus" class="input">' + A.options(M.TIPUS, v.tipus) + '</select>') +
        f('megye', 'Megye', '<select id="i-megye" name="megye" class="input" required>' + A.options(A.MEGYEK, v.megye, 'Válasszon megyét') + '</select>') +
        f('telepules', 'Település vagy kerület', inp('telepules', v.telepules, 'text', 'required placeholder="Például Budaörs"')) +
        f('ido', 'Átvételi idő', inp('ido', v.ido, 'text', 'required placeholder="Például hétköznap 7 és 15 óra között"')) +
        f('szerep', 'Kapcsolattartó szerepköre', '<select id="i-szerep" name="szerep" class="input">' + A.options(roles, v.szerep) + '</select>') +
        f('telefon', 'Telefon', inp('telefon', v.telefon, 'tel', 'autocomplete="off"')) +
        f('megj', 'Tudnivaló az átvételhez', '<textarea id="i-megj" name="megj" class="input" rows="3">' + esc(v.megj || '') + '</textarea>', 'wide', 'Például rakodás, targonca, védőfelszerelés.') +
      '</div><div class="form-actions" style="margin-top:16px"><button type="button" class="btn" data-go="telephelyek">Mégse</button>' +
        '<button type="submit" class="btn btn-primary">' + ic('check') + (s ? 'Mentés' : 'Telephely felvétele') + '</button></div></form>';
    var form = document.getElementById('sform');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = A.formData(form), bad = null;
      ['nev', 'megye', 'telepules', 'ido'].forEach(function (k) { A.fieldError(form, k, ''); });
      function err(k, m) { A.fieldError(form, k, m); bad = bad || k; }
      if (!fd.nev) err('nev', 'Adja meg a telephely nevét.');
      if (!fd.megye) err('megye', 'Válasszon megyét.');
      if (!fd.telepules) err('telepules', 'Adja meg a települést vagy a kerületet.');
      if (!fd.ido) err('ido', 'Adja meg, mikor lehet átvenni az anyagot.');
      if (bad) { form.elements[bad].focus(); return; }
      var obj = Object.assign({}, s || { id: A.uid('tp') }, { nev: fd.nev, tipus: fd.tipus, megye: fd.megye, telepules: fd.telepules, ido: fd.ido, szerep: fd.szerep, telefon: fd.telefon, megj: fd.megj });
      siteStore.save(obj); dirty(); counts();
      A.toast(s ? 'A telephely mentve.' : 'A telephely felvéve.');
      A.go('telephelyek');
    });
  }

  /* =========================================================== megbízható partnerek */
  function renderPartners() {
    var d = D();
    setTop('Partnerek', d.partners.length + ' megbízható partner', topBtn('Új partner', 'plus', 'data-go="partner/uj"', 'btn-primary'));
    view.innerHTML = '<p class="muted" style="font-size:14px">A megbízható partnerek a hirdetésben megadott partnerárat kapják, és ha a tételnél elsőbbséget állított be, ők foglalhatnak elsőként. Ha az ügyletnél partnert választ, a partnerár automatikusan bekerül.</p>' +
      '<div class="tools"><button type="button" class="btn" data-go="kinalat">' + ic('file') + 'Kínálatlap partnereknek</button></div>' +
      (d.partners.length ? '<div class="grid">' + d.partners.map(function (p) {
        var ds = d.deals.filter(function (x) { return x.partner === p.id; }), done = ds.filter(function (x) { return x.allapot === 'atadva'; });
        var sum = done.reduce(function (a, x) { return a + (x.osszeg || 0); }, 0);
        return '<article class="card item">' +
          '<div class="ad-top"><div class="ad-ico">' + ic('users') + '</div><div style="min-width:0">' +
            '<h2 class="item-title"><button type="button" class="title-link" data-go="partner/' + esc(p.id) + '">' + esc(p.nev) + '</button></h2>' +
            '<p class="item-sub">' + esc(p.szerep) + ', ' + esc(p.megye) + '</p></div></div>' +
          '<div class="tags">' + (p.ar ? '<span class="badge badge-ok">Partnerár</span>' : '') + (p.elso ? '<span class="badge">Elsőbbség</span>' : '') + '</div>' +
          '<dl class="kv">' + kv('Telefon', p.telefon || '–') + kv('E-mail', p.email || '–') + (p.megj ? kv('Megjegyzés', p.megj, 'wide') : '') + '</dl>' +
          '<div class="mini"><span>Partner óta <b>' + esc(A.fmtDate(p.ota)) + '</b></span><span>Ügylet <b class="num">' + ds.length + '</b></span><span>Átvett érték <b class="num">' + esc(ft(sum)) + '</b></span></div>' +
          '<div class="own-acts">' +
            '<button type="button" class="btn btn-sm" data-go="partner/' + esc(p.id) + '" aria-label="' + esc(p.nev) + ' szerkesztése">' + ic('edit') + 'Szerkesztés</button>' +
            '<button type="button" class="btn btn-sm" data-act="partner-del" data-id="' + esc(p.id) + '" aria-label="' + esc(p.nev) + ' törlése">' + ic('trash') + 'Törlés</button>' +
          '</div></article>';
      }).join('') + '</div>' : '<div class="empty"><b>Még nincs megbízható partnere</b>Vegye fel azokat a cégeket, amelyeknek kedvezményt vagy elsőbbséget ad.</div>');
  }
  function renderPartnerForm(id) {
    var p = id === 'uj' ? null : D().partnerById[id];
    if (id !== 'uj' && !p) return notFound('partner');
    var v = p || { nev: '', szerep: 'Projektvezető', megye: '', telefon: '', email: '', ota: A.today(), ar: true, elso: false, megj: '' };
    setTop(p ? 'Partner szerkesztése' : 'Új partner', p ? p.nev : 'Megbízható partner felvétele', '');
    var f = function (name, label, input, cls) { return '<div class="field ' + (cls || '') + '"><label for="i-' + name + '">' + esc(label) + '</label>' + input + '</div>'; };
    var inp = function (name, val, type, extra) { return '<input id="i-' + name + '" name="' + name + '" class="input" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + '>'; };
    var roles = M.ROLES.slice(); if (v.szerep && roles.indexOf(v.szerep) < 0) roles.push(v.szerep);
    view.innerHTML = backBtn('partnerek', 'Vissza a partnerekhez') +
      '<form class="card card-pad" id="pform" novalidate aria-labelledby="title"><div class="form">' +
        f('nev', 'Cégnév', inp('nev', v.nev, 'text', 'required placeholder="Például Minta Építő Kft."'), 'wide') +
        f('szerep', 'Kapcsolattartó szerepköre', '<select id="i-szerep" name="szerep" class="input">' + A.options(roles, v.szerep) + '</select>') +
        f('megye', 'Megye', '<select id="i-megye" name="megye" class="input">' + A.options(A.MEGYEK, v.megye, 'Nincs megadva') + '</select>') +
        f('telefon', 'Telefon', inp('telefon', v.telefon, 'tel', 'autocomplete="off"')) +
        f('email', 'E-mail', inp('email', v.email, 'email', 'autocomplete="off"')) +
        f('ota', 'Partner óta', inp('ota', v.ota, 'date')) +
        '<fieldset class="wide"><legend>Mit kap</legend><div class="checks">' +
          '<label class="check"><input type="checkbox" name="elony" value="ar"' + (v.ar ? ' checked' : '') + '>Partnerárat, ha a hirdetésben van ilyen</label>' +
          '<label class="check"><input type="checkbox" name="elony" value="elso"' + (v.elso ? ' checked' : '') + '>Elsőbbséget a foglalásnál</label></div></fieldset>' +
        f('megj', 'Megjegyzés', '<textarea id="i-megj" name="megj" class="input" rows="3">' + esc(v.megj || '') + '</textarea>', 'wide') +
      '</div><div class="form-actions" style="margin-top:16px"><button type="button" class="btn" data-go="partnerek">Mégse</button>' +
        '<button type="submit" class="btn btn-primary">' + ic('check') + (p ? 'Mentés' : 'Partner felvétele') + '</button></div></form>';
    var form = document.getElementById('pform');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var fd = A.formData(form), bad = null;
      ['nev', 'email'].forEach(function (k) { A.fieldError(form, k, ''); });
      if (!fd.nev) { A.fieldError(form, 'nev', 'Adja meg a cég nevét.'); bad = 'nev'; }
      if (fd.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fd.email)) { A.fieldError(form, 'email', 'Az e-mail-cím formája nem megfelelő.'); bad = bad || 'email'; }
      if (bad) { form.elements[bad].focus(); return; }
      var el = fd.elony || [];
      var obj = Object.assign({}, p || { id: A.uid('pa') }, { nev: fd.nev, szerep: fd.szerep, megye: fd.megye, telefon: fd.telefon, email: fd.email, ota: fd.ota || A.today(),
        ar: el.indexOf('ar') > -1, elso: el.indexOf('elso') > -1, megj: fd.megj });
      partnerStore.save(obj); dirty(); counts();
      A.toast(p ? 'A partner mentve.' : 'A partner felvéve.');
      A.go('partnerek');
    });
  }

  /* =========================================================== áttekintés: csak a saját (itt a minta-) adatokból */
  function overview() {
    var d = D(), done = d.deals.filter(function (x) { return x.allapot === 'atadva'; });
    var money = done.reduce(function (a, x) { return a + (x.osszeg || 0); }, 0);
    var ship = done.reduce(function (a, x) { return a + (x.szallDij || 0); }, 0);
    var items = {}; done.forEach(function (x) { items[x.hirdetes] = 1; });
    var free = Object.keys(items).filter(function (id) { var h = d.byId[id]; return h && h.armod === 'ingyen'; }).length;
    var byUnit = {}; done.forEach(function (x) { var h = d.byId[x.hirdetes]; var u = h ? h.egyseg : '?'; byUnit[u] = (byUnit[u] || 0) + (+x.menny || 0); });
    var own = d.listings.filter(function (h) { return h.sajat; }), act = own.filter(live);
    var stockVal = act.reduce(function (a, h) { return a + (M.priceFor(h, h._st.avail, false).sub || 0); }, 0);
    var res = d.deals.filter(function (x) { return M.reservationLive(x); });
    /* csak a pénzt hozó átadások: az ingyen elvitt tétel nem ad 0 Ft-os sávot */
    var byKat = {}; done.forEach(function (x) { var h = d.byId[x.hirdetes]; if (!h || !(x.osszeg > 0)) return; var k = M.katName(h.kat); byKat[k] = (byKat[k] || 0) + x.osszeg; });
    return { done: done, money: money, ship: ship, items: Object.keys(items).length, free: free, byUnit: byUnit, act: act, stockVal: stockVal, res: res,
      open: d.deals.filter(function (x) { return x.allapot === 'erdeklodes'; }).length, soldOut: own.filter(isSold).length, byKat: byKat };
  }
  function renderOverview() {
    var o = overview(), d = D();
    setTop('Áttekintés', 'A saját hirdetéseiből és ügyleteiből számolva', '');
    var units = Object.keys(o.byUnit).map(function (u) { return A.fmtNum(o.byUnit[u]) + ' ' + u; }).join(', ') || 'még nincs';
    var kats = Object.keys(o.byKat).map(function (k) { return [k, o.byKat[k]]; }).sort(function (a, b) { return b[1] - a[1]; });
    var maxK = kats.reduce(function (a, k) { return Math.max(a, k[1]); }, 0) || 1;
    var sites = d.sites.map(function (s) {
      var ls = d.listings.filter(function (h) { return h.sajat && h.telephely === s.id; });
      var val = ls.filter(live).reduce(function (a, h) { return a + (M.priceFor(h, h._st.avail, false).sub || 0); }, 0);
      var sold = o.done.filter(function (x) { var h = d.byId[x.hirdetes]; return h && h.telephely === s.id; }).reduce(function (a, x) { return a + (x.osszeg || 0); }, 0);
      return [s, ls.filter(live).length, val, sold];
    });
    var recent = o.done.slice().sort(function (a, b) { return (b.atadva || '').localeCompare(a.atadva || ''); }).slice(0, 6);
    view.innerHTML =
      '<div class="stats ap">' +
        '<div class="card stat" data-stat="atadas"><span>Elkelt anyag</span><b class="big">' + o.done.length + ' átadás</b><small>' + esc(units) + '</small></div>' +
        '<div class="card stat" data-stat="penz"><span>Bevétel az eladott anyagból</span><b class="big">' + esc(A.fmtFt(o.money)) + '</b><small>Szállítási díjjal együtt ' + esc(A.fmtFt(o.money + o.ship)) + '</small></div>' +
        '<div class="card stat" data-stat="ujra"><span>Új gazdához került tétel</span><b class="big">' + o.items + ' tétel</b><small>Nem került hulladékba, ebből ' + o.free + ' ingyen</small></div>' +
        '<div class="card stat" data-stat="keszlet"><span>Szabad készlet értéke</span><b class="big">' + esc(A.fmtFt(o.stockVal)) + '</b><small>' + o.act.length + ' aktív tétel, ' + o.res.length + ' érvényes foglalás, ' + o.open + ' új érdeklődés</small></div>' +
      '</div>' +
      '<div class="two">' +
        sec('o-kat', 'Bevétel kategóriánként', kats.length ? '<ul class="bars">' + kats.map(function (k) {
          return '<li><span class="bt">' + esc(k[0]) + '</span><span class="bb"><i style="width:' + Math.max(2, k[1] / maxK * 100).toFixed(1) + '%"></i></span><span class="bv">' + esc(A.fmtFt(k[1])) + '</span></li>';
        }).join('') + '</ul>' : '<p class="muted">' + (o.done.length ? 'Az eddigi átadások mind ingyenesek voltak, ezért még nincs belőlük bevétel.' : 'Még nincs átadott tétel.') + '</p>') +
        sec('o-site', 'Telephelyenként', '<table class="mini-t"><thead><tr><th scope="col">Telephely</th><th scope="col" class="r">Aktív</th><th scope="col" class="r">Szabad érték</th><th scope="col" class="r">Eladva</th></tr></thead><tbody>' +
          sites.map(function (r) { return '<tr><td>' + esc(r[0].nev) + '</td><td class="r">' + r[1] + '</td><td class="r">' + esc(A.fmtFt(r[2])) + '</td><td class="r">' + esc(A.fmtFt(r[3])) + '</td></tr>'; }).join('') + '</tbody></table>') +
      '</div>' +
      sec('o-last', 'Legutóbbi átadások', recent.length ? '<div class="deal-list">' + recent.map(dealRow).join('') + '</div>' : '<p class="muted">Még nincs átadás.</p>',
        '<button type="button" class="btn btn-sm" data-go="erdeklodesek">Összes ügylet</button>') +
      '<p class="legal">Az összesítés csak az ebben a böngészőben tárolt saját hirdetéseiből és ügyleteiből számol, most a mintaadatokból. Az átadott ügyletek anyagárát adja össze, a szállítási díjat külön mutatja. Az összegek áfa nélkül értendők.</p>';
  }

  /* =========================================================== beállítások: szállítási díjak, import/export, mintaadat */
  function renderSettings() {
    var s = settings().szallitas;
    setTop('Beállítások', 'Szállítási díjak, tömeges feltöltés és mintaadatok', '');
    view.innerHTML =
      '<form class="card card-pad" id="shipform" novalidate aria-labelledby="h-ship"><div class="card-head"><h2 id="h-ship">Szállítási díjak</h2></div>' +
        '<p class="muted" style="font-size:14px;margin-bottom:14px">A díjakat Ön állítja be, áfa nélkül. Az ügyletnél szállítás esetén ez kerül az összegbe. Ahová nem szállít, ott hagyja üresen a mezőt.</p>' +
        '<fieldset><legend>Díj számítása</legend><div class="checks" role="radiogroup" aria-label="Díj számítása">' +
          '<label class="check"><input type="radio" name="mod" value="megye"' + (s.mod !== 'sav' ? ' checked' : '') + '>Megyénként</label>' +
          '<label class="check"><input type="radio" name="mod" value="sav"' + (s.mod === 'sav' ? ' checked' : '') + '>Távolságsávok szerint</label></div></fieldset>' +
        '<div id="p-megye" style="margin-top:14px"' + (s.mod === 'sav' ? ' hidden' : '') + '><div class="fee-grid">' + A.MEGYEK.map(function (m, i) {
          return '<div class="field"><label for="fm-' + i + '">' + esc(m) + ' (Ft)</label><input id="fm-' + i + '" class="input" type="number" min="0" step="100" inputmode="numeric" data-megye="' + esc(m) + '" value="' + esc(s.megye[m] == null ? '' : s.megye[m]) + '"></div>';
        }).join('') + '</div></div>' +
        '<div id="p-sav" style="margin-top:14px"' + (s.mod === 'sav' ? '' : ' hidden') + '><div class="bands" id="bands">' + (s.savok || []).map(bandRow).join('') + '</div>' +
          '<div style="margin-top:10px"><button type="button" class="btn btn-sm" data-act="band-add">' + ic('plus') + 'Sáv hozzáadása</button></div>' +
          '<p class="hint" style="margin-top:8px">Az utolsó sávon túli távolságra az eszköz nem számol díjat, ezt egyedileg egyeztesse a vevővel.</p></div>' +
        '<div class="form" style="margin-top:16px"><div class="field"><label for="i-ingyenes">Ingyenes szállítás ennyi ügyletérték felett (Ft)</label>' +
          '<input id="i-ingyenes" name="ingyenes" class="input" type="number" min="0" step="1000" inputmode="numeric" value="' + esc(s.ingyenesFelett || '') + '"><p class="hint">Ha üresen hagyja, a szállításért mindig díjat számol fel.</p></div></div>' +
        '<div class="form-actions" style="margin-top:12px"><button type="submit" class="btn btn-primary">' + ic('check') + 'Díjak mentése</button></div></form>' +
      sec('h-csv', 'Tömeges feltöltés és export', '<p class="muted" style="font-size:14px">A készletlistát Excelből vagy más táblázatból egyszerre feltöltheti, és a hirdetéseit, ügyleteit Excelben megnyitható CSV-fájlba mentheti.</p>' +
        '<div class="btn-row">' +
          '<button type="button" class="btn btn-primary" data-go="import">' + ic('download') + 'Tömeges feltöltés</button>' +
          '<button type="button" class="btn" data-act="csv-minta">' + ic('file') + 'Mintafájl letöltése (CSV)</button>' +
          '<button type="button" class="btn" data-act="csv-hirdetes">' + ic('download') + 'Hirdetések exportja</button>' +
          '<button type="button" class="btn" data-act="csv-ugylet">' + ic('download') + 'Ügyletek exportja</button></div>') +
      resetCard();
    var form = document.getElementById('shipform');
    form.addEventListener('change', function (e) {
      if (e.target.name === 'mod') { document.getElementById('p-megye').hidden = e.target.value === 'sav'; document.getElementById('p-sav').hidden = e.target.value !== 'sav'; }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var mod = (form.querySelector('input[name=mod]:checked') || {}).value || 'megye', megye = {}, bad = null;
      form.querySelectorAll('.err').forEach(function (x) { x.remove(); });
      form.querySelectorAll('[aria-invalid]').forEach(function (x) { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); });
      function err(el, m) {
        el.setAttribute('aria-invalid', 'true'); var p = document.createElement('p'); p.className = 'err'; p.id = 'err-' + el.id; p.textContent = m;
        el.setAttribute('aria-describedby', p.id); el.insertAdjacentElement('afterend', p); bad = bad || el;
      }
      var prev = settings().szallitas;
      if (mod !== 'megye') megye = Object.assign({}, prev.megye);
      else form.querySelectorAll('[data-megye]').forEach(function (el) {
        var v = el.value.trim();
        if (v === '') megye[el.getAttribute('data-megye')] = '';
        else if (!(parseFloat(v) >= 0)) err(el, 'Nullát vagy pozitív számot adjon meg.');
        else megye[el.getAttribute('data-megye')] = Math.round(parseFloat(v));
      });
      var savok = mod === 'sav' ? [] : (prev.savok || []).slice();
      if (mod === 'sav') form.querySelectorAll('.band').forEach(function (b) {
        var km = b.querySelector('[data-km]'), fee = b.querySelector('[data-fee]');
        if (km.value === '' && fee.value === '') return;
        if (!(parseFloat(km.value) > 0)) return err(km, 'A sáv vége legyen nullánál nagyobb.');
        if (!(parseFloat(fee.value) >= 0)) return err(fee, 'Adja meg a díjat.');
        savok.push([parseFloat(km.value), Math.round(parseFloat(fee.value))]);
      });
      savok.sort(function (a, b) { return a[0] - b[0]; });
      if (mod === 'sav' && !savok.length && !bad) err(form.querySelector('[data-km]') || form.querySelector('#i-ingyenes'), 'Adjon meg legalább egy távolságsávot.');
      var ing = form.elements.ingyenes.value.trim();
      if (ing !== '' && !(parseFloat(ing) >= 0)) err(form.elements.ingyenes, 'Nullát vagy pozitív számot adjon meg.');
      if (bad) { bad.focus(); return; }
      var all = settings();
      all.szallitas = { mod: mod, megye: megye, savok: savok, ingyenesFelett: ing === '' ? 0 : Math.round(parseFloat(ing)) };
      saveSettings(all);
      A.toast('A szállítási díjak mentve.');
    });
  }
  var bandSeq = 0;
  function bandRow(b) {
    var n = ++bandSeq;
    return '<div class="band"><div class="field"><label for="bk-' + n + '">Eddig a távolságig (km)</label><input id="bk-' + n + '" class="input" type="number" min="0" step="1" inputmode="numeric" data-km value="' + esc(b ? b[0] : '') + '"></div>' +
      '<div class="field"><label for="bf-' + n + '">Díj (Ft)</label><input id="bf-' + n + '" class="input" type="number" min="0" step="100" inputmode="numeric" data-fee value="' + esc(b ? b[1] : '') + '"></div>' +
      '<button type="button" class="btn btn-sm" data-act="band-del" aria-label="Sáv törlése">' + ic('trash') + 'Törlés</button></div>';
  }

  /* =========================================================== tömeges feltöltés (CSV) */
  function renderImport() {
    var d = D();
    setTop('Tömeges feltöltés', 'Készletlista feltöltése CSV-fájlból', '');
    var r = S.imp;
    view.innerHTML = backBtn('sajat', 'Vissza a saját hirdetéseihez') +
      '<section class="card card-pad" aria-labelledby="h-imp"><div class="card-head"><h2 id="h-imp">Három lépésben</h2></div><ol class="steps-v">' +
        '<li><span class="no" aria-hidden="true">1</span><div><h3>Töltse le a mintafájlt</h3><p class="hint">Excelben is megnyitható, pontosvesszővel tagolt CSV-fájl. Az első sor a fejléc, alatta három példasor. A telephely neve egyezzen meg a Telephelyek között felvett névvel (' + esc(d.sites.map(function (s) { return '„' + s.nev + '”'; }).join(', ')) + ').</p>' +
          '<div class="btn-row" style="margin-top:10px"><button type="button" class="btn" data-act="csv-minta">' + ic('file') + 'Mintafájl letöltése (CSV)</button></div></div></li>' +
        '<li><span class="no" aria-hidden="true">2</span><div><h3>Töltse ki a saját készletével</h3><p class="hint">Soronként egy tétel. A kategóriához tartozó tulajdonságokat (például szín, gyártási tétel, átmérő) a saját oszlopukba írja, a többit hagyja üresen. A számokat ezres tagolás nélkül vagy szóközzel írja (1200 vagy 1 200), a tizedesjegyeket pedig vesszővel válassza el (1,5). Mentse CSV-ként, UTF-8 kódolással.</p></div></li>' +
        '<li><span class="no" aria-hidden="true">3</span><div><h3>Töltse fel, és nézze át az eredményt</h3>' +
          '<div class="field" style="margin-top:6px"><label for="imp-file">CSV-fájl</label><input id="imp-file" class="file-in" type="file" accept=".csv,.txt,text/csv,text/plain"></div>' +
          '<div class="field" style="margin-top:12px"><label for="imp-text">Vagy illessze be a táblázat sorait, a fejléccel együtt</label><textarea id="imp-text" class="input csv" spellcheck="false"></textarea></div>' +
          '<div class="btn-row"><button type="button" class="btn btn-primary" data-act="imp-check">' + ic('check') + 'Ellenőrzés</button></div></div></li>' +
      '</ol></section>' +
      '<div id="imp-result" aria-live="polite">' + (r ? importResult(r) : '') + '</div>';
    document.getElementById('imp-file').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var rd = new FileReader();
      rd.onload = function () { runImport(String(rd.result || '')); };
      rd.onerror = function () { A.toast('A fájl nem olvasható be.'); };
      rd.readAsText(file, 'utf-8');
    });
  }
  function runImport(text) {
    var d = D();
    S.imp = M.importCSV(text, d.sites);
    document.getElementById('imp-result').innerHTML = importResult(S.imp);
    var h = document.getElementById('h-impres'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
  }
  function importResult(r) {
    var d = D();
    var head = r.items.length + ' sor rendben, ' + r.errors.filter(function (e) { return e.line > 1; }).length + ' hibás';
    var errs = r.errors.length ? '<ul class="err-list">' + r.errors.map(function (e) {
      return '<li><b>' + (e.line > 1 ? e.line + '. sor' + (e.title ? ', ' + esc(e.title) : '') : e.line === 1 ? 'Fejléc' : 'Fájl') + '</b><br>' + esc(e.msgs.map(function (m) { return m.charAt(0).toUpperCase() + m.slice(1); }).join('. ')) + '.</li>';
    }).join('') + '</ul>' : '';
    var warn = r.warnings.length ? '<p class="hint" style="margin-top:10px">' + esc(r.warnings.join('. ')) + '.</p>' : '';
    var ok = r.items.length ? '<table class="mini-t" style="margin-top:14px"><thead><tr><th scope="col">Megnevezés</th><th scope="col">Kategória</th><th scope="col" class="r">Mennyiség</th><th scope="col">Telephely</th></tr></thead><tbody>' +
      r.items.map(function (h) { var s = d.siteById[h.telephely]; return '<tr><td>' + esc(h.cim) + '</td><td>' + esc(M.katName(h.kat)) + '</td><td class="r">' + esc(A.fmtNum(h.menny) + ' ' + h.egyseg) + '</td><td>' + esc(s ? s.nev : '') + '</td></tr>'; }).join('') + '</tbody></table>' +
      '<div class="btn-row"><button type="button" class="btn btn-primary" data-act="imp-save">' + ic('plus') + r.items.length + ' hirdetés felvétele</button></div>' : '';
    return '<section class="card card-pad" aria-labelledby="h-impres"><div class="card-head"><h2 id="h-impres">Az ellenőrzés eredménye</h2><span class="card-note" id="imp-sum">' + esc(head) + '</span></div>' +
      (r.errors.length ? '<p class="muted" style="font-size:14px;margin-bottom:10px">A hibás sorok nem kerülnek fel. Javítsa ki őket a fájlban, és töltse fel újra, vagy vegye fel most a hibátlan sorokat.</p>' : notice('Minden sor rendben van.', 'ok', 'check')) +
      errs + warn + ok + '</section>';
  }

  /* =========================================================== kínálatlap partnereknek */
  function offerItems() {
    var d = D(), k = S.kin;
    return d.listings.filter(function (h) { return h.sajat && live(h) && h._st.avail > 0 && (!k.site || h.telephely === k.site); })
      .sort(function (a, b) { return (a.telephely || '').localeCompare(b.telephely || '') || a.cim.localeCompare(b.cim, 'hu'); });
  }
  function offerPrice(h, partner) {
    var pa = partner && h.partnerAr > 0, p = pa ? h.partnerAr : h.ar;
    if (h.armod === 'ingyen') return 'Ingyen elvihető';
    if (h.armod === 'megegyezes') return 'Megegyezés szerint';
    if (h.armod === 'egyben') return A.fmtFt(p) + ' egyben' + VAT;
    if (h.armod === 'csomag') return A.fmtFt(p) + '/csomag' + VAT + ' (' + qtyOf(h.csomag, h) + ')';
    var t = (h.lepcso || [])[0];
    return A.fmtFt(p) + '/' + h.egyseg + VAT + (!pa && t ? ', ' + qtyOf(t[0], h) + '-től ' + A.fmtFt(t[1]) + '/' + h.egyseg + VAT : '');
  }
  function offerAttr(h) {
    var have = A.fold([h.cim, h.leiras].join(' '));
    return M.attrsOf(h.kat).filter(function (d) { var v = h.attr[d.key]; return v != null && v !== '' && have.indexOf(A.fold(M.attrText(d, v))) < 0; })
      .map(function (d) { return d.label.toLowerCase() + ' ' + M.attrText(d, h.attr[d.key]); }).join(', ');
  }
  function offerDesc(h) { return [h.leiras, offerAttr(h), (M.ALLN[h.allapot] || '').toLowerCase()].filter(Boolean).join(', '); }
  function offerGroups() {
    var d = D(), g = [], idx = {};
    offerItems().forEach(function (h) { var s = h._site, k = s ? s.id : '-'; if (idx[k] == null) { idx[k] = g.length; g.push([s, []]); } g[idx[k]][1].push(h); });
    return g;
  }
  function priceCell(t) { var i = t.indexOf(', '); return '<span class="nw">' + esc(i > 0 ? t.slice(0, i) : t) + '</span>' + (i > 0 ? '<small>' + esc(t.slice(i + 2)) + '</small>' : ''); }
  function offerSheet() {
    var k = S.kin, g = offerGroups(), eddig = k.eddig || A.addDays(14);
    return '<div class="sh-head"><div><h2>' + esc(OWN.nev) + '</h2><p class="sh-sub">Felesleges építőanyag, ajánlat partnereinknek' + (k.pa ? ', partnerárakkal' : '') + '</p></div>' +
      '<div class="sh-meta">Kelt ' + esc(A.fmtDate(A.today())) + '<br>Érvényes ' + esc(A.fmtDateIg(eddig)) + '<br>' + esc(OWN.szerep + ', ' + OWN.telefon) + '<br>' + esc(OWN.email) + '</div></div>' +
      (g.length ? g.map(function (gr) {
        var s = gr[0];
        return '<h3>' + esc(s ? s.nev + ', ' + place(s) : 'Telephely nélkül') + '</h3>' + (s && s.ido ? '<p class="sh-sub" style="margin:-4px 0 8px">Átvétel ' + esc(s.ido.charAt(0).toLowerCase() + s.ido.slice(1)) + '</p>' : '') +
          '<table><thead><tr><th scope="col">Anyag</th><th scope="col" class="r">Mennyiség</th><th scope="col" class="r">' + (k.pa ? 'Partnerár' : 'Ár') + '</th></tr></thead><tbody>' +
          gr[1].map(function (h) {
            var pa = k.pa && h.partnerAr > 0;
            return '<tr><td><b>' + esc(h.cim) + '</b><small>' + esc(offerDesc(h)) + '</small></td>' +
              '<td class="r">' + esc(qtyOf(h._st.avail, h)) + '</td><td class="r' + (pa ? ' pa' : '') + '">' + priceCell(offerPrice(h, k.pa)) + (k.pa && prioActive(h) ? '<small>Partnereknek elsőként ' + esc(A.fmtDateIg(h.elsobbseg)) + '</small>' : '') + '</td></tr>';
          }).join('') + '</tbody></table>';
      }).join('') : '<p style="margin-top:16px">Jelenleg nincs olyan aktív hirdetés, amelyben van még szabad készlet.</p>') +
      '<p class="sh-foot">Az árak megegyeznek a hirdetésekben megadott árakkal, és nem tartalmazzák az áfát. Az anyag a megadott telephelyen vehető át, a szállítás külön díjért kérhető. Foglalást telefonon vagy e-mailben fogadunk.</p>';
  }
  function offerText() {
    var k = S.kin, g = offerGroups(), eddig = k.eddig || A.addDays(14);
    var L = [OWN.nev, 'Felesleges építőanyag, ajánlat partnereinknek' + (k.pa ? ', partnerárakkal' : ''), 'Kelt ' + A.fmtDate(A.today()) + ', érvényes ' + A.fmtDateIg(eddig),
      OWN.szerep + ', ' + OWN.telefon + ', ' + OWN.email, ''];
    g.forEach(function (gr) {
      var s = gr[0];
      L.push((s ? s.nev + ', ' + place(s) : 'Telephely nélkül').toUpperCase());
      if (s && s.ido) L.push('Átvétel ' + s.ido.charAt(0).toLowerCase() + s.ido.slice(1));
      gr[1].forEach(function (h) {
        L.push('- ' + h.cim + ', ' + qtyOf(h._st.avail, h) + ', ' + offerPrice(h, k.pa));
        var ex = offerDesc(h);
        if (ex) L.push('  ' + ex);
      });
      L.push('');
    });
    if (!g.length) L.push('Jelenleg nincs olyan aktív hirdetés, amelyben van még szabad készlet.', '');
    L.push('Az árak megegyeznek a hirdetésekben megadott árakkal, és nem tartalmazzák az áfát. Az anyag a megadott telephelyen vehető át, a szállítás külön díjért kérhető.');
    return L.join('\r\n') + '\r\n';
  }
  function offerHtml() {
    var css = 'body{margin:0;background:#f3f4f7;font:14px/1.5 -apple-system,"Segoe UI",Arial,sans-serif;color:#1d2026}' +
      '.sheet{background:#fff;max-width:880px;margin:24px auto;padding:36px 40px;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.08)}' +
      'h2{font-size:22px;margin:0}h3{font-size:12px;letter-spacing:.07em;text-transform:uppercase;color:#4b5260;margin:22px 0 10px}' +
      '.sh-head{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;padding-bottom:16px;border-bottom:2px solid #11141a}' +
      '.sh-meta{font-size:12.5px;color:#4b5260;text-align:right}.sh-sub{color:#4b5260;margin:4px 0 0}' +
      'table{width:100%;border-collapse:collapse}th{text-align:left;font-size:11px;letter-spacing:.05em;text-transform:uppercase;color:#4b5260;padding:8px 8px 8px 0;border-bottom:1px solid #c9ced8}' +
      'td{padding:9px 8px 9px 0;border-bottom:1px solid #e3e6ec;vertical-align:top}.r{text-align:right;padding-right:0;white-space:nowrap}td small{display:block;color:#5b6270;font-size:12px}' +
      'th+th,td+td{padding-left:10px}.nw{white-space:nowrap}.pa{color:#1f7a53;font-weight:600}.sh-foot{margin-top:24px;padding-top:12px;border-top:1px solid #c9ced8;font-size:12px;color:#5b6270}' +
      '@media (max-width:640px){.sheet{margin:0;padding:22px 16px;border-radius:0}td.r{white-space:normal;min-width:72px}}@media print{body{background:#fff}.sheet{box-shadow:none;margin:0;max-width:none;padding:0}}';
    return '<!DOCTYPE html>\n<html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc('Kínálat · ' + OWN.nev) + '</title><style>' + css + '</style></head><body><article class="sheet">' + offerSheet() + '</article></body></html>\n';
  }
  function renderOffer() {
    var d = D(), k = S.kin;
    if (!k.eddig || k.eddig < A.today()) k.eddig = A.addDays(14);
    setTop('Kínálatlap', 'Nyomtatható és menthető ajánlat a saját aktív hirdetéseiből', '');
    view.innerHTML = backBtn('sajat', 'Vissza a saját hirdetéseihez') +
      '<div class="card card-pad no-print"><div class="sheet-tools"><div class="sheet-opts">' +
        '<div class="field" style="min-width:200px"><label for="k-site">Telephely</label><select id="k-site" class="input">' + A.options(d.sites.map(function (s) { return [s.id, s.nev]; }), k.site, 'Minden telephely') + '</select></div>' +
        '<div class="field"><label for="k-eddig">Érvényes eddig</label><input id="k-eddig" class="input" type="date" min="' + A.today() + '" value="' + esc(k.eddig) + '"></div>' +
        '<label class="check"><input type="checkbox" id="k-pa"' + (k.pa ? ' checked' : '') + '>Partnerárakkal</label></div>' +
        '<div class="tools"><button type="button" class="btn" data-act="kin-txt">' + ic('download') + 'Letöltés (.txt)</button>' +
          '<button type="button" class="btn" data-act="kin-html">' + ic('download') + 'Letöltés (.html)</button>' +
          '<button type="button" class="btn btn-primary" data-act="print">' + ic('file') + 'Nyomtatás</button></div></div>' +
        '<p class="hint" style="margin-top:10px">A lapot továbbadhatja a partnereinek. Az eszköz nem küldi el, a letöltött fájlt a saját levelezőjéből küldheti tovább.</p></div>' +
      '<div class="sheet-wrap"><article class="sheet" id="kin-sheet" aria-label="Kínálatlap">' + offerSheet() + '</article></div>';
    var redraw = function () { document.getElementById('kin-sheet').innerHTML = offerSheet(); };
    document.getElementById('k-site').addEventListener('change', function (e) { k.site = e.target.value; redraw(); });
    document.getElementById('k-pa').addEventListener('change', function (e) { k.pa = e.target.checked; redraw(); });
    document.getElementById('k-eddig').addEventListener('change', function (e) { if (e.target.value && e.target.value >= A.today()) { k.eddig = e.target.value; redraw(); } });
  }

  /* =========================================================== exportok */
  function plain(n) { return n == null || n === '' ? '' : String(Math.round(+n * 1000) / 1000).replace('.', ','); }
  function exportListings() {
    var d = D(), own = d.listings.filter(function (h) { return h.sajat; });
    var rows = [M.CSV_COLS.concat(M.EXPORT_EXTRA)].concat(own.map(function (h) {
      return M.listingRow(h, h._site ? h._site.nev : '').concat([plain(h._st.sold), plain(h._st.reserved), plain(h._st.avail),
        isSold(h) ? 'Elkelt' : expired(h) ? 'Lejárt' : 'Aktív', h.feladva]);
    }));
    A.download('anyagpiac-hirdetesek-' + A.today() + '.csv', A.csv(rows), 'text/csv;charset=utf-8');
    A.toast('A CSV-fájl letöltése elindult (' + own.length + ' hirdetés).');
  }
  function exportDeals() {
    var d = D();
    var rows = [['Bizonylatszám', 'Állapot', 'Létrehozva', 'Átadva', 'Vevő', 'Megbízható partner', 'Kapcsolattartó', 'Telefon', 'E-mail', 'Tétel', 'Telephely', 'Mennyiség', 'Egység',
      'Egységár (Ft + áfa)', 'Anyag ára (Ft + áfa)', 'Szállítási díj (Ft + áfa)', 'Összesen (Ft + áfa)', 'Átvétel', 'Foglalva eddig', 'Megjegyzés']].concat(d.deals.map(function (x) {
      var h = d.byId[x.hirdetes];
      return [x.szam || '', dealState(x)[0], x.letrehozva, x.atadva || '', x.vevo, isPartner(x.partner) ? 'igen' : 'nem', x.szerep || '', x.telefon || '', x.email || '',
        h ? h.cim : '', h && h._site ? h._site.nev : '', plain(x.menny), h ? h.egyseg : '', x.egysegar == null ? '' : plain(Math.round(x.egysegar * 100) / 100),
        x.osszeg == null ? '' : x.osszeg, x.szallDij || 0, x.vegosszeg == null ? '' : x.vegosszeg, x.atvetel === 'szallitas' ? 'szállítással' : 'személyesen', x.allapot === 'foglalva' ? x.foglalvaEddig : '', x.uzenet || ''];
    }));
    A.download('anyagpiac-ugyletek-' + A.today() + '.csv', A.csv(rows), 'text/csv;charset=utf-8');
    A.toast('A CSV-fájl letöltése elindult (' + d.deals.length + ' ügylet).');
  }

  /* =========================================================== műveletek */
  function interest(h) {
    var a = h.atvetel || [];
    var how = a.indexOf('szemelyes') > -1 ? 'Az anyagért személyesen mennénk el a megadott helyszínre.' : 'A szállítás részleteit egyeztetnénk Önökkel.';
    var body = 'Tisztelt ' + h.szerep + '!\n\n' +
      'Az Anyagpiacon láttuk a hirdetésüket (' + h.cim + (h.leiras ? ', ' + h.leiras : '') + ', ' + A.fmtNum(h._st.avail) + ' ' + h.egyseg + ', ' + priceText(h) + ').\n\n' +
      'Érdeklődnénk, hogy elérhető-e még a teljes mennyiség. ' + how + (h.partnerNekem > 0 ? ' Megbízható partnerként a hirdetésben jelzett ' + A.fmtFt(h.partnerNekem) + (h.armod === 'egyben' ? '' : unitOf(h)) + VAT + ' partnerárral számolnánk.' : '') + '\n\n' +
      'Kérjük, jelezzék, mikor lehetne megnézni és átvenni az anyagot.\n\nÜdvözlettel\n' + OWN.szerep + '\n' + OWN.nev;
    A.draftDialog({
      title: 'Érdeklődő üzenet', to: h.email, subject: 'Érdeklődés – ' + h.cim + ' (Anyagpiac)', body: body,
      file: 'erdeklodes-' + A.slug(h.cim), hint: 'Az eszköz nem küld levelet. A szöveget a saját levelezőjéből küldheti el, vagy fel is hívhatja a hirdetőt.'
    });
  }
  function replyDraft(x) {
    var h = getL(x.hirdetes);
    var body = 'Tisztelt ' + (x.szerep || 'Partnerünk') + '!\n\nKöszönjük az érdeklődésüket' + (h ? ' (' + h.cim + ', ' + A.fmtNum(x.menny) + ' ' + h.egyseg + ')' : '') + '.\n\n' +
      (x.allapot === 'foglalva' && M.reservationLive(x) ? 'A kért mennyiséget ' + A.fmtDateIg(x.foglalvaEddig) + ' lefoglaltuk Önöknek. ' : 'A kért mennyiség jelenleg rendelkezésre áll. ') +
      (x.vegosszeg != null ? 'Ennek ára ' + ft(x.vegosszeg) + (x.szallDij ? ', ebből a szállítási díj ' + ft(x.szallDij) : '') + '. ' : '') +
      (h && h._site ? 'Az átvétel helye ' + (/^[aáeéiíoóöőuúüű]/i.test(h._site.nev) ? 'az ' : 'a ') + h._site.nev + ' (' + place(h._site) + '), ' + String(h._site.ido || '').toLowerCase() + '.' : '') +
      '\n\nKérjük, jelezzék, mikor jönnének érte.\n\nÜdvözlettel\n' + OWN.szerep + '\n' + OWN.nev + '\n' + OWN.telefon;
    A.draftDialog({ title: 'Válaszlevél', to: x.email || '', subject: 'Válasz az érdeklődésre – ' + (h ? h.cim : 'Anyagpiac'), body: body, file: 'valasz-' + A.slug(x.vevo) });
  }
  function toggleSold(h) {
    var o = Object.assign({}, h, { elkelt: !h.elkelt });
    saveL(o);
    counts();
    A.toast(o.elkelt ? 'A hirdetés elkeltként látszik.' : 'A hirdetés újra elérhető.');
  }
  function resetAll() {
    store.reset(); siteStore.reset(); partnerStore.reset(); dealStore.reset();
    try { localStorage.removeItem(KEY_SET); localStorage.removeItem(KEY_V1); } catch (e) {}
    setMem = null; S.site = ''; S.ownState = ''; S.imp = null; S.kin = { site: '', pa: false, eddig: '' }; dirty();
  }
  function doPrint() {
    try { window.print(); } catch (e) { A.toast('A nyomtatás itt nem indítható. Töltse le a fájlt, és a letöltött fájlból nyomtasson.'); }
  }
  function extend(x) {
    var def = M.reservationLive(x) ? M.nextFriday(x.foglalvaEddig) : M.nextFriday();
    var h = getL(x.hirdetes);
    A.dialog({ title: M.reservationLive(x) ? 'Foglalás meghosszabbítása' : 'Újrafoglalás', small: true, focus: '#dx-date',
      body: '<div class="field"><label for="dx-date">Foglalva eddig</label><input id="dx-date" class="input" type="date" min="' + A.today() + '" value="' + esc(def) + '"></div><p class="hint" id="dx-msg"></p>',
      actions: [{ label: 'Mégse', value: 'no' }, { label: 'Mentés', kind: 'primary', onClick: function (box) {
        var v = box.querySelector('#dx-date').value, msg = box.querySelector('#dx-msg');
        if (!v || v < A.today()) { msg.textContent = 'Adjon meg mai vagy későbbi dátumot.'; msg.className = 'err'; return false; }
        if (!M.reservationLive(x) && h) {
          var st = M.stock(h, D().deals, x.id);
          if (x.menny > st.avail + 1e-9) { msg.textContent = 'Időközben csak ' + qtyOf(st.avail, h) + ' maradt szabadon. Írjon be kisebb mennyiséget az ügyletnél.'; msg.className = 'err'; return false; }
        }
        saveDeal(Object.assign({}, x, { foglalvaEddig: v, allapot: 'foglalva' })); counts();
        A.toast('A foglalás ' + A.fmtDateIg(v) + ' érvényes.');
        setTimeout(function () { render(A.route(), false); A.focusTitle(); }, 0);
      } }] });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-open],[data-go],[data-act],[data-deal],[data-deal-open],[data-deal-filter]');
    if (!t || t.disabled || t.closest('aside.side') || t.closest('.dlg-scrim') || t.closest('.k-ui')) return;
    var r = A.route();
    if (t.hasAttribute('data-open')) { S.from = r.name === 'sajat' ? 'sajat' : r.name === 'ugylet' ? 'ugylet' : ''; S.dealBack = r.name === 'ugylet' ? r.id : ''; return A.go('hirdetes/' + t.getAttribute('data-open')); }
    if (t.hasAttribute('data-deal-open')) return A.go('ugylet/' + t.getAttribute('data-deal-open'));
    if (t.hasAttribute('data-deal-filter')) { S.deal = t.getAttribute('data-deal-filter'); renderDeals(); var b = view.querySelector('[data-deal-filter="' + S.deal + '"]'); if (b) b.focus(); return; }
    if (t.hasAttribute('data-go')) return A.go(t.getAttribute('data-go'));
    if (t.hasAttribute('data-deal')) {
      var x = getDeal(r.id), da = t.getAttribute('data-deal');
      if (!x) return;
      if (da === 'bizonylat-txt') { A.download('bizonylat-' + A.slug(x.szam) + '.txt', '﻿' + receiptText(x), 'text/plain;charset=utf-8'); A.toast('A bizonylat letöltése elindult.'); }
      else if (da === 'lemond') A.confirm({ title: 'Ügylet lemondása', text: 'Biztosan lemondja ezt az ügyletet (' + x.vevo + ')? A foglalt mennyiség visszakerül a szabad készletbe.', ok: 'Lemondás', danger: true })
        .then(function (ok) { if (!ok) return; saveDeal(Object.assign({}, x, { allapot: 'lemondva' })); counts(); A.toast('Az ügylet lemondva.'); render(A.route(), false); A.focusTitle(); });
      else if (da === 'visszavon') A.confirm({ title: 'Átadás visszavonása', text: 'Visszavonja ezt az átadást (' + x.szam + ', ' + x.vevo + ')? A mennyiség visszakerül a szabad készletbe, a bizonylat érvénytelenné válik, a számát az eszköz nem adja ki újra.', ok: 'Visszavonás', danger: true })
        .then(function (ok) { if (!ok) return; saveDeal(Object.assign({}, x, { allapot: 'lemondva', szamErvenytelen: x.szam, szam: '', atadva: '' })); counts(); A.toast('Az átadás visszavonva, a készlet visszaállt.'); render(A.route(), false); A.focusTitle(); });
      else if (da === 'ujranyit') { saveDeal(Object.assign({}, x, { allapot: 'erdeklodes' })); counts(); A.toast('Az ügylet újra érdeklődésként látszik.'); render(A.route(), false); A.focusTitle(); }
      else if (da === 'hosszabbit') extend(x);
      else if (da === 'valasz') replyDraft(x);
      return;
    }
    var act = t.getAttribute('data-act'), id = t.getAttribute('data-id') || r.id, h = id ? getL(id) : null;
    if (act === 'erdeklodes' && h && !isSold(h)) interest(h);
    else if (act === 'elkelt' && h && h.sajat) {
      toggleSold(h); render(A.route(), false);
      var again = view.querySelector('[data-act="elkelt"]' + (t.hasAttribute('data-id') ? '[data-id="' + h.id + '"]' : ''));
      if (again && !again.disabled) again.focus(); else A.focusTitle();
    }
    else if (act === 'torles' && h && h.sajat) {
      var nd = D().deals.filter(function (x) { return x.hirdetes === h.id; }).length;
      A.confirm({ title: 'Hirdetés törlése', text: 'Biztosan törli ezt a hirdetést (' + h.cim + ')? A hirdetés végleg törlődik ebből a böngészőből' + (nd ? ', a hozzá tartozó ' + nd + ' ügylet viszont a listában marad.' : '.'), ok: 'Törlés', danger: true })
        .then(function (ok) { if (!ok) return; store.remove(h.id); dirty(); counts(); A.toast('A hirdetés törölve.'); if (r.name === 'sajat') { renderOwn(); A.focusTitle(); } else A.go('sajat'); });
    } else if (act === 'reset') {
      A.confirm({ title: 'Mintaadatok visszaállítása', text: 'A saját hirdetései, telephelyei, partnerei, ügyletei és beállításai törlődnek, és az eredeti mintaadatok állnak vissza.', ok: 'Visszaállítás', danger: true })
        .then(function (ok) { if (!ok) return; resetAll(); counts(); A.toast('A mintaadatok visszaálltak.'); render(A.route(), false); A.focusTitle(); });
    } else if (act === 'csv-hirdetes') exportListings();
    else if (act === 'csv-ugylet') exportDeals();
    else if (act === 'csv-minta') { var d0 = D(); A.download('anyagpiac-minta.csv', A.csv(M.templateRows(d0.sites[0] ? d0.sites[0].nev : '')), 'text/csv;charset=utf-8'); A.toast('A mintafájl letöltése elindult.'); }
    else if (act === 'imp-check') {
      var txt = (document.getElementById('imp-text') || {}).value || '';
      if (!txt.trim()) { A.toast('Válasszon fájlt, vagy illessze be a sorokat.'); var ti = document.getElementById('imp-text'); if (ti) ti.focus(); return; }
      runImport(txt);
    } else if (act === 'imp-save' && S.imp && S.imp.items.length) {
      var n = S.imp.items.length, now = A.today();
      S.imp.items.forEach(function (it, i) {
        saveL(Object.assign({}, it, { id: A.uid('s') + i, sajat: true, elkelt: false, feladva: now, hirdeto: OWN.nev, szerep: OWN.szerep, telefon: OWN.telefon, email: OWN.email,
          megye: (D().siteById[it.telephely] || {}).megye || '', telepules: (D().siteById[it.telephely] || {}).telepules || '' }));
      });
      S.imp = null; counts(); A.toast(n + ' hirdetés felkerült az Anyagpiacra.'); S.site = ''; S.ownState = ''; A.go('sajat');
    } else if (act === 'site-ads') { S.site = id; S.ownState = ''; A.go('sajat'); }
    else if (act === 'site-del') {
      var s = D().siteById[id]; if (!s) return;
      var cnt = D().listings.filter(function (x) { return x.sajat && x.telephely === id; }).length;
      if (cnt) A.dialog({ title: 'A telephely nem törölhető', text: 'Ezen a telephelyen (' + s.nev + ') ' + cnt + ' hirdetés van. Előbb helyezze át őket egy másik telephelyre, vagy törölje a hirdetéseket.', small: true, alert: true, actions: [{ label: 'Rendben', kind: 'primary' }] });
      else A.confirm({ title: 'Telephely törlése', text: 'Biztosan törli ezt a telephelyet (' + s.nev + ')?', ok: 'Törlés', danger: true })
        .then(function (ok) { if (!ok) return; siteStore.remove(id); dirty(); counts(); A.toast('A telephely törölve.'); renderSites(); A.focusTitle(); });
    } else if (act === 'partner-del') {
      var p = D().partnerById[id]; if (!p) return;
      A.confirm({ title: 'Partner törlése', text: 'Biztosan törli ezt a céget a megbízható partnerek közül (' + p.nev + ')? A korábbi ügyletei megmaradnak.', ok: 'Törlés', danger: true })
        .then(function (ok) { if (!ok) return; partnerStore.remove(id); dirty(); counts(); A.toast('A partner törölve.'); renderPartners(); A.focusTitle(); });
    } else if (act === 'band-add') { document.getElementById('bands').insertAdjacentHTML('beforeend', bandRow(null)); var ins = document.querySelectorAll('#bands [data-km]'); ins[ins.length - 1].focus(); }
    else if (act === 'band-del') { var row = t.closest('.band'); if (row) row.remove(); var nb = document.querySelector('[data-act="band-add"]'); if (nb) nb.focus(); }
    else if (act === 'print') doPrint();
    else if (act === 'kin-txt') { A.download('kinalat-' + A.slug(OWN.nev) + '-' + A.today() + '.txt', '﻿' + offerText(), 'text/plain;charset=utf-8'); A.toast('A kínálatlap letöltése elindult.'); }
    else if (act === 'kin-html') { A.download('kinalat-' + A.slug(OWN.nev) + '-' + A.today() + '.html', offerHtml(), 'text/html;charset=utf-8'); A.toast('A kínálatlap letöltése elindult.'); }
  });

  var NAV = { hirdetes: null, szerkesztes: null, ugylet: 'erdeklodesek', foglalas: null, eladas: null, erdfelvetel: null, ugyletfoglal: 'erdeklodesek', ugyletatad: 'erdeklodesek', ugyletszerk: 'erdeklodesek',
    bizonylat: 'erdeklodesek', telephely: 'telephelyek', partner: 'partnerek', import: 'sajat', kinalat: 'sajat' };
  function render(r, user) {
    var nav = r.name || 'hirdetesek';
    if (nav in NAV) nav = NAV[nav] || (S.from === 'sajat' || ['foglalas', 'eladas', 'erdfelvetel'].indexOf(r.name) > -1 ? 'sajat' : S.preset ? 'ingyen' : 'hirdetesek');
    A.setNav(nav);
    var n = r.name;
    if (n === 'hirdetes') renderDetail(r.id);
    else if (n === 'sajat') renderOwn();
    else if (n === 'uj') renderForm('');
    else if (n === 'szerkesztes') renderForm(r.id);
    else if (n === 'erdeklodesek') renderDeals();
    else if (n === 'ugylet') renderDeal(r.id);
    else if (['foglalas', 'eladas', 'erdfelvetel', 'ugyletfoglal', 'ugyletatad', 'ugyletszerk'].indexOf(n) > -1) renderDealForm(n, r.id);
    else if (n === 'bizonylat') renderReceipt(r.id);
    else if (n === 'telephelyek') renderSites();
    else if (n === 'telephely') renderSiteForm(r.id);
    else if (n === 'partnerek') renderPartners();
    else if (n === 'partner') renderPartnerForm(r.id);
    else if (n === 'attekintes') renderOverview();
    else if (n === 'beallitasok') renderSettings();
    else if (n === 'import') renderImport();
    else if (n === 'kinalat') renderOffer();
    else renderList(n === 'ingyen');
    counts();
    if (user) A.focusTitle();
  }
  /* tesztelhetőség: a nyers állapot olvasható (az áttekintés számai ebből visszaszámolhatók) */
  window.KAnyagpiac = { state: function () { var d = D(); return { listings: d.listings.map(function (h) { var o = Object.assign({}, h, { stock: h._st }); delete o._site; delete o._st; return o; }), deals: d.deals, sites: d.sites, partners: d.partners, settings: settings() }; } };
  A.shell(render);
})();
