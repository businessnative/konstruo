/* Konstruo Alvállalkozók: alvállalkozók és szakipari partnerek saját nyilvántartása.
   Mintaadatos bemutató: kitalált mintacégek, szerver nélkül; a módosítások a böngészőben maradnak. */
(function () {
  'use strict';
  var A = window.KApp, esc = A.esc, ic = A.icon;
  var OWN = 'Konstruo Kft.'; // a saját cég neve; a testreszabás a cég nevére cseréli
  var APP_TITLE = document.title; // a brand name lives only in index.html <title> (customize.py / --title rename it)
  var PROJECT = { name: 'Horizont Irodaház', place: 'Budapest, XIII. kerület' };

  var SZAKMAK = ['Burkolás', 'Villanyszerelés', 'Gépészet', 'Ácsmunka és tetőfedés', 'Festés', 'Gipszkarton és szárazépítés',
    'Víz- és csatornaszerelés', 'Kőművesmunka', 'Homlokzati hőszigetelés', 'Nyílászáró-beépítés', 'Térkövezés', 'Bádogozás', 'Földmunka'];
  var JOG = ['Villamos biztonsági felülvizsgáló', 'Villanyszerelő mestervizsga', 'Gázszerelő igazolvány', 'Hűtő- és klímaszerelői képesítés',
    'Hegesztői minősítés', 'Magasban dolgozók képzése', 'Emelőgép-kezelői jogosítvány', 'Tűzvédelmi szakvizsga', 'Munkavédelmi oktatás',
    'Felelős műszaki vezetői jogosultság'];
  var ROLES = ['Ügyvezető', 'Projektvezető', 'Művezető', 'Irodavezető', 'Ajánlatkészítő'];
  var WORK = {
    'Burkolás': 'padló- és falburkolás az irodaszinteken és a vizesblokkokban',
    'Villanyszerelés': 'erősáramú szerelés, szerelvényezés és világítás az irodaszinteken',
    'Gépészet': 'fűtés-, hűtés- és szellőzésszerelés az irodaszinteken',
    'Ácsmunka és tetőfedés': 'tetőszerkezet és tetőfedés a lépcsőházi felépítményeken',
    'Festés': 'belső festés és mázolás az irodaszinteken és a közlekedőkben',
    'Gipszkarton és szárazépítés': 'gipszkarton válaszfalak, előtétfalak és álmennyezetek az irodaszinteken',
    'Víz- és csatornaszerelés': 'víz- és csatornahálózat szerelése a vizesblokkokban',
    'Kőművesmunka': 'falazás és vakolás a földszinten és a mélygarázsban',
    'Homlokzati hőszigetelés': 'homlokzati hőszigetelő rendszer kivitelezése',
    'Nyílászáró-beépítés': 'homlokzati és belső nyílászárók beépítése',
    'Térkövezés': 'térburkolat és szegélyezés a parkolóban és a bejáratnál',
    'Bádogozás': 'tetőszegélyek, párkányok és lefolyók bádogozása',
    'Földmunka': 'munkagödör kiemelése és tereprendezés'
  };

  /* mintacégek: név, szakma, megye, létszám, szabad kapacitás (hány nap múlva, hány fő), igazolások, közös munkák,
     belső megjegyzés, saját értékelés, utolsó közös munka (hány napja), kapcsolattartó szerepköre */
  var SEED = [
    ['Minta Burkoló Kft.', 0, 'Pest', 12, 5, 4, [8], ['Horizont Irodaház', 'Folyópart Lakópark'], 'Nagy formátumú lapnál is pontos. Fugázás után mindig kitakarít.', 5, 40, 2],
    ['Példa Villszer Bt.', 1, 'Budapest', 8, 21, 2, [0, 1], ['Keleti Logisztikai Központ'], 'Gyors és megbízható, de előre kell foglalni.', 4, 95, 0],
    ['Minta Gépész Kft.', 2, 'Győr-Moson-Sopron', 18, 9, 6, [2, 3], ['Aurora Rendelőintézet', 'Horizont Irodaház'], 'Hűtés-fűtésben erős, a beszabályozást is vállalja.', 4, 60, 1],
    ['Példa Tetőfedő Bt.', 3, 'Fejér', 6, -3, 3, [5], ['Tölgyes Társasház'], 'Kis csapat, rugalmasan beugrik.', 4, 210, 0],
    ['Minta Festő Kft.', 4, 'Budapest', 10, 2, 5, [8], ['Horizont Irodaház', 'Napfény Óvoda', 'Belvárosi irodafelújítás'], 'Átadás előtti javításokra is jól hívható.', 5, 25, 2],
    ['Példa Gipszkarton Kft.', 5, 'Pest', 14, 30, 6, [8], ['Folyópart Lakópark'], 'Ára kedvező, a határidőket figyelni kell.', 3, 150, 1],
    ['Minta Szárazépítő Bt.', 5, 'Csongrád-Csanád', 7, 12, 3, [], ['Városi uszoda felújítása'], 'Tűzgátló falakban van tapasztalata.', 4, 320, 3],
    ['Példa Vízszer Kft.', 6, 'Hajdú-Bihar', 9, 1, 2, [2], ['Iskolai tornacsarnok bővítése'], 'Vizesblokkokat egyben vállal, burkolóval együtt dolgozik.', 4, 120, 0],
    ['Minta Kőműves Bt.', 7, 'Bács-Kiskun', 5, 45, 2, [8], ['Malom Loft lakóépület'], 'Pontos, de tavaszig tele van.', 3, 400, 0],
    ['Példa Homlokzat Kft.', 8, 'Borsod-Abaúj-Zemplén', 16, 6, 8, [5, 6], ['Keleti Logisztikai Központ', 'Tölgyes Társasház'], 'Saját állvánnyal dolgozik.', 5, 70, 1],
    ['Minta Ablakbeépítő Kft.', 9, 'Veszprém', 8, 18, 4, [5], ['Aurora Rendelőintézet'], 'Szerelés után a csatlakozó szigetelést is megoldja.', 4, 180, 2],
    ['Példa Térkő Bt.', 10, 'Pest', 6, -1, 4, [6], ['Napfény Óvoda', 'Ipari csarnok bővítése'], 'Saját géppel jön, kisebb munkát is elvállal.', 4, 55, 0],
    ['Minta Bádogos Bt.', 11, 'Zala', 4, 60, 2, [5], ['Kastélypark Szálloda'], 'Egyedi lemezmunkákra ajánlott.', 5, 260, 0],
    ['Példa Földmunka Kft.', 12, 'Komárom-Esztergom', 11, 4, 5, [6], ['Ipari csarnok bővítése', 'Horizont Irodaház'], 'Gépparkja nagy, a talajszállítást is intézi.', 4, 85, 1],
    ['Minta Villamos Kft.', 1, 'Baranya', 22, 35, 6, [0, 1, 7], ['Kastélypark Szálloda', 'Városi uszoda felújítása'], 'Gyengeáramú és tűzjelző rendszereket is vállal.', 5, 140, 1],
    ['Példa Burkolat Bt.', 0, 'Győr-Moson-Sopron', 5, 10, 3, [], ['Tölgyes Társasház'], 'Lakásfelújításokban erős, irodában még nem dolgozott nekünk.', 3, 230, 0],
    ['Minta Klíma-Gépész Bt.', 2, 'Budapest', 7, 14, 3, [3], ['Belvárosi irodafelújítás'], 'Klímaszerelésben gyors, a karbantartást is vállalja.', 4, 35, 2],
    ['Példa Ács Kft.', 3, 'Somogy', 13, 25, 5, [5, 6], ['Kastélypark Szálloda', 'Malom Loft lakóépület'], 'Nagy fesztávú fa tetőszerkezetekhez ajánlott.', 4, 300, 1],
    ['Minta Dekor Festő Bt.', 4, 'Szabolcs-Szatmár-Bereg', 4, 7, 2, [], ['Napfény Óvoda'], 'Díszítőfestést is vállal.', 3, 500, 0],
    ['Példa Szigetelő Kft.', 8, 'Pest', 20, 16, 10, [5, 8], ['Folyópart Lakópark', 'Horizont Irodaház'], 'Nagy felületre is van elég embere, de hetekkel előre kell beütemezni.', 4, 110, 1],
    ['Minta Csőszer Bt.', 6, 'Budapest', 6, 3, 2, [2], ['Belvárosi irodafelújítás'], 'Sürgős javításra is hívható.', 4, 20, 2],
    ['Példa Építő Bt.', 7, 'Heves', 9, 11, 3, [8], ['Iskolai tornacsarnok bővítése'], 'Bontást és helyreállítást is vállal.', 3, 360, 0],
    ['Minta Nyílászáró Bt.', 9, 'Tolna', 5, 28, 2, [], ['Malom Loft lakóépület'], 'Fa nyílászárók felújításában is jártas.', 4, 420, 0],
    ['Példa Szárazépítő Kft.', 5, 'Vas', 12, 8, 4, [7, 8], ['Aurora Rendelőintézet', 'Városi uszoda felújítása'], 'Kórházi minőségű álmennyezetekben van referenciája.', 5, 90, 1]
  ];
  var EMAILS = ['burkolo', 'villszer', 'gepesz', 'tetofedo', 'festo', 'gipszkarton', 'szarazepito', 'vizszer', 'komuves', 'homlokzat',
    'ablakbeepito', 'terko', 'badogos', 'foldmunka', 'villamos', 'burkolat', 'klimagepesz', 'acs', 'dekorfesto', 'szigetelo', 'csoszer',
    'epito', 'nyilaszaro', 'szarazepito2'];
  function seed() {
    return SEED.map(function (r, i) {
      var pre = /^Példa/.test(r[0]) ? 'pelda.' : 'minta.';
      return {
        id: 'p' + String(i + 1).padStart(2, '0'), minta: true,
        nev: r[0], szakma: SZAKMAK[r[1]], megye: r[2], letszam: r[3],
        szabadTol: A.addDays(r[4]), szabadFo: r[5],
        jog: r[6].map(function (j) { return JOG[j]; }), munkak: r[7],
        megjegyzes: r[8], ertekeles: r[9], utolso: A.addDays(-r[10]),
        kapcsolat: ROLES[r[11]], telefon: '+36 1 000 ' + String(101 + i).padStart(4, '0'),
        email: pre + EMAILS[i] + '@pelda.hu'
      };
    });
  }
  /* a böngészőben korábban mentett partnerek régi szakma- és igazolásnevei a mai nevekre (egyszeri átírás) */
  var LEGACY = {
    'Gipszkarton': 'Gipszkarton és szárazépítés', 'Szárazépítés': 'Gipszkarton és szárazépítés',
    'Ács és tetőfedés': 'Ácsmunka és tetőfedés', 'Bádogosmunka': 'Bádogozás',
    'Hegesztő minősítés': 'Hegesztői minősítés', 'Hűtő- és klímaszerelő képesítés': 'Hűtő- és klímaszerelői képesítés'
  };
  (function migrate(key) {
    var s = null, hit = false;
    try { s = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) { return; }
    if (!s || typeof s !== 'object') return;
    function fix(p) {
      if (!p || typeof p !== 'object') return;
      if (LEGACY[p.szakma]) { p.szakma = LEGACY[p.szakma]; hit = true; }
      if (Array.isArray(p.jog)) p.jog = p.jog.map(function (j) { if (LEGACY[j]) { hit = true; return LEGACY[j]; } return j; })
        .filter(function (j, i, a) { return a.indexOf(j) === i; });
    }
    Object.keys(s.edited || {}).forEach(function (k) { fix(s.edited[k]); });
    (s.added || []).forEach(fix);
    if (hit) try { localStorage.setItem(key, JSON.stringify(s)); } catch (e) {}
  })('konstruo-alvallalkozok-v1');
  var store = A.store('konstruo-alvallalkozok-v1', seed);

  /* ---- állapot */
  var S = { q: '', szakma: '', megye: '', kap: '', sort: 'nev', mode: 'kartya', preset: false };
  try { S.mode = localStorage.getItem('konstruo-alvallalkozok-nezet') === 'lista' ? 'lista' : 'kartya'; } catch (e) {}
  var $ = function (s) { return document.querySelector(s); };
  var view = $('#view');

  function freeIn(p) { return p.szabadFo > 0 && p.szabadTol ? A.daysFromToday(p.szabadTol) : null; }
  function capText(p) {
    var n = freeIn(p);
    if (n == null) return { cls: 'badge-gray', t: 'Nincs szabad kapacitás' };
    var r = A.relDays(n);
    var t = r.charAt(0).toUpperCase() + r.slice(1) + ' szabad, ' + p.szabadFo + ' fő';
    return { cls: n <= 0 ? 'badge-ok' : n <= 14 ? '' : 'badge-gray', t: t };
  }
  function capBadge(p) { var c = capText(p); return '<span class="badge ' + c.cls + '"><i class="dot"></i>' + esc(c.t) + '</span>'; }
  function megyeText(m) { return m === 'Budapest' ? 'Budapest' : m + ' megye'; }
  function article(s) { return /^[aáeéiíoóöőuúüű]/i.test(s) ? 'Az' : 'A'; }
  function initials(s) {
    return s.replace(/\b(Kft|Bt|Zrt|Nyrt|Kkt|Ev)\.?/g, '').trim().split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase();
  }

  function setTop(title, sub, actions) {
    $('#title').textContent = title;
    $('#subtitle').textContent = sub || '';
    $('#subtitle').hidden = !sub;
    $('#actions').innerHTML = actions || '';
    document.title = title === 'Partnerek' ? APP_TITLE : title + ' · ' + APP_TITLE;
  }
  function counts() {
    var all = store.all();
    var free = all.filter(function (p) { var n = freeIn(p); return n != null && n <= 14; }).length;
    document.querySelector('[data-cnt="all"]').textContent = all.length;
    document.querySelector('[data-cnt="free"]').textContent = free;
  }
  function topBtn(label, icon, attrs, kind) {
    return '<button type="button" class="btn ' + (kind || '') + '" aria-label="' + esc(label) + '" ' + attrs + '>' + ic(icon) + '<span class="lbl">' + esc(label) + '</span></button>';
  }

  /* ---- lista */
  function filtered() {
    var q = A.fold(S.q);
    var list = store.all().filter(function (p) {
      if (S.szakma && p.szakma !== S.szakma) return false;
      if (S.megye && p.megye !== S.megye) return false;
      var n = freeIn(p);
      if (S.kap === 'most' && !(n != null && n <= 0)) return false;
      if (S.kap === '2het' && !(n != null && n <= 14)) return false;
      if (q) {
        var hay = A.fold([p.nev, p.szakma, p.megye, p.kapcsolat, (p.jog || []).join(' '), (p.munkak || []).join(' '), p.megjegyzes].join(' '));
        if (q.split(/\s+/).some(function (w) { return hay.indexOf(w) < 0; })) return false;
      }
      return true;
    });
    var by = {
      nev: function (a, b) { return a.nev.localeCompare(b.nev, 'hu'); },
      ertekeles: function (a, b) { return (b.ertekeles || 0) - (a.ertekeles || 0) || a.nev.localeCompare(b.nev, 'hu'); },
      szabad: function (a, b) {
        var x = freeIn(a), y = freeIn(b);
        return (x == null ? 1e9 : x) - (y == null ? 1e9 : y) || a.nev.localeCompare(b.nev, 'hu');
      },
      utolso: function (a, b) { return (b.utolso || '').localeCompare(a.utolso || ''); }
    }[S.sort];
    return list.sort(by);
  }

  function renderList(kap) {
    var all = store.all();
    if (kap) { S.kap = '2het'; S.sort = 'szabad'; S.preset = true; }
    else if (S.preset) { S.kap = ''; S.sort = 'nev'; S.preset = false; }
    setTop(kap ? 'Szabad kapacitás' : 'Partnerek',
      kap ? 'Partnerek, akiknél 2 héten belül szabad kapacitás nyílik' : 'Alvállalkozók és szakipari partnerek egy helyen',
      topBtn('Exportálás CSV-be', 'download', 'data-act="csv"') + topBtn('Új partner', 'plus', 'data-go="uj"', 'btn-primary'));
    var free = all.filter(function (p) { var n = freeIn(p); return n != null && n <= 14; }).length;
    var rated = all.filter(function (p) { return p.ertekeles; });
    var avg = rated.length ? rated.reduce(function (s, p) { return s + +p.ertekeles; }, 0) / rated.length : 0;
    var szk = {}; all.forEach(function (p) { szk[p.szakma] = 1; });
    var szakmak = SZAKMAK.slice();
    all.forEach(function (p) { if (szakmak.indexOf(p.szakma) < 0) szakmak.push(p.szakma); });
    view.innerHTML =
      (kap ? '' : '<div class="stats">' +
        '<div class="card stat"><span>Partnerek</span><b class="num">' + all.length + '</b></div>' +
        '<div class="card stat"><span>Szabad 2 héten belül</span><b class="num">' + free + '</b></div>' +
        '<div class="card stat"><span>Szakmák</span><b class="num">' + Object.keys(szk).length + '</b></div>' +
        '<div class="card stat"><span>Átlagos saját értékelés</span><b class="num">' + A.fmtNum(Math.round(avg * 10) / 10) + '</b></div></div>') +
      '<form class="filters" role="search" aria-label="Szűrés és keresés" onsubmit="return false">' +
        '<div class="field f-search"><label for="f-q">Keresés</label><div class="search">' + ic('search') +
          '<input id="f-q" class="input" type="search" placeholder="Cégnév, szakma, igazolás, projekt" value="' + esc(S.q) + '" autocomplete="off"></div></div>' +
        '<div class="field"><label for="f-szakma">Szakma</label><select id="f-szakma" class="input">' + A.options(szakmak, S.szakma, 'Minden szakma') + '</select></div>' +
        '<div class="field"><label for="f-megye">Megye</label><select id="f-megye" class="input">' + A.options(A.MEGYEK, S.megye, 'Minden megye') + '</select></div>' +
        '<div class="field"><label for="f-kap">Szabad kapacitás</label><select id="f-kap" class="input">' +
          A.options([['', 'Bármikor'], ['most', 'Most szabad'], ['2het', '2 héten belül szabad']], S.kap) + '</select></div>' +
        '<div class="field"><label for="f-sort">Rendezés</label><select id="f-sort" class="input">' +
          A.options([['nev', 'Név szerint'], ['ertekeles', 'Saját értékelés szerint'], ['szabad', 'Legkorábban szabad'], ['utolso', 'Utolsó közös munka szerint']], S.sort) + '</select></div>' +
      '</form>' +
      '<div class="bar"><p class="count" id="count" aria-live="polite"></p>' +
        '<div class="seg" role="group" aria-label="Megjelenítés">' +
          '<button type="button" data-mode="kartya" aria-pressed="' + (S.mode === 'kartya') + '">' + ic('grid') + 'Kártyák</button>' +
          '<button type="button" data-mode="lista" aria-pressed="' + (S.mode === 'lista') + '">' + ic('rows') + 'Lista</button></div></div>' +
      '<div id="results"></div>';
    var bind = function (id, key) {
      var el = document.getElementById(id);
      el.addEventListener(el.tagName === 'SELECT' ? 'change' : 'input', function () {
        S[key] = el.value;
        if (key === 'kap') {
          S.preset = false;
          // the Szabad kapacitás view means "free within two weeks"; any other choice belongs to Partnerek
          if (kap && el.value !== '2het') return A.go('partnerek');
        }
        renderResults();
      });
    };
    bind('f-q', 'q'); bind('f-szakma', 'szakma'); bind('f-megye', 'megye'); bind('f-kap', 'kap'); bind('f-sort', 'sort');
    renderResults();
  }

  function renderResults() {
    var list = filtered(), box = document.getElementById('results');
    document.getElementById('count').textContent = list.length + ' partner' + (S.q || S.szakma || S.megye || S.kap ? ' felel meg a szűrésnek' : '');
    if (!list.length) {
      box.innerHTML = '<div class="empty"><b>Nincs a szűrésnek megfelelő partner</b>Módosítsa a szűrést, vagy vegyen fel új partnert.</div>';
      return;
    }
    if (S.mode === 'lista') {
      box.innerHTML = '<div class="table-wrap"><table class="t"><caption class="sr-only">Partnerek listája</caption><thead><tr>' +
        '<th scope="col">Cégnév</th><th scope="col">Szakma</th><th scope="col">Megye</th><th scope="col">Létszám</th>' +
        '<th scope="col">Szabad kapacitás</th><th scope="col">Saját értékelés</th><th scope="col">Utolsó közös munka</th></tr></thead><tbody>' +
        list.map(function (p) {
          return '<tr><td><button type="button" class="link" data-open="' + esc(p.id) + '">' + esc(p.nev) + '</button></td>' +
            '<td>' + esc(p.szakma) + '</td><td>' + esc(p.megye) + '</td><td class="num">' + esc(p.letszam ? p.letszam + ' fő' : '') + '</td>' +
            '<td>' + capBadge(p) + '</td><td>' + (p.ertekeles ? A.stars(+p.ertekeles) : '') + '</td>' +
            '<td class="num">' + esc(A.fmtDate(p.utolso)) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      return;
    }
    box.innerHTML = '<div class="grid">' + list.map(function (p) {
      var jog = p.jog || [];
      return '<article class="card item">' +
        '<div class="item-top"><div style="min-width:0"><h2 class="item-title"><button type="button" class="stretch" data-open="' + esc(p.id) + '">' + esc(p.nev) + '</button></h2>' +
          '<p class="item-sub">' + esc(p.szakma) + ' · ' + esc(megyeText(p.megye)) + '</p></div>' + (p.ertekeles ? A.stars(+p.ertekeles) : '') + '</div>' +
        (jog.length ? '<div class="tags">' + jog.slice(0, 2).map(function (j) { return '<span class="tag">' + esc(j) + '</span>'; }).join('') +
          (jog.length > 2 ? '<span class="tag tag-gray">+' + (jog.length - 2) + '</span>' : '') + '</div>' : '') +
        '<div class="mini"><span>Létszám <b>' + esc(p.letszam || '–') + ' fő</b></span>' +
          (p.utolso ? '<span>Utolsó közös munka <b class="num">' + esc(A.fmtDate(p.utolso)) + '</b></span>' : '') + '</div>' +
        '<div class="item-foot">' + capBadge(p) + '<span>' + esc(p.kapcsolat || '') + '</span></div></article>';
    }).join('') + '</div>';
  }

  /* ---- részletlap */
  function renderDetail(id) {
    var p = store.get(id);
    if (!p) return notFound();
    setTop('Partner adatlapja', p.nev, '');
    var n = freeIn(p);
    view.innerHTML =
      '<button type="button" class="btn btn-quiet back" data-go="' + (S.preset ? 'kapacitas' : 'partnerek') + '">' + ic('back') + 'Vissza a listához</button>' +
      '<div class="d-head"><div style="min-width:0"><p class="item-sub">' + esc(p.szakma) + ' · ' + esc(megyeText(p.megye)) + '</p>' +
        '<h2 class="d-title">' + esc(p.nev) + '</h2></div>' +
        '<div class="d-actions">' +
          '<button type="button" class="btn btn-primary" data-act="ajanlat">' + ic('mail') + 'Ajánlatot kérek</button>' +
          '<button type="button" class="btn" data-go="nyilvanos/' + esc(p.id) + '">' + ic('eye') + 'Nyilvános adatlap</button>' +
          '<button type="button" class="btn" data-go="szerkesztes/' + esc(p.id) + '">' + ic('edit') + 'Szerkesztés</button>' +
          '<button type="button" class="btn" data-act="torles">' + ic('trash') + 'Törlés</button></div></div>' +
      '<div class="detail"><div class="col">' +
        '<section class="card card-pad" aria-labelledby="h-ceg"><div class="card-head"><h2 id="h-ceg">Cégadatok</h2></div><dl class="kv">' +
          kv('Szakma', p.szakma) + kv('Megye', megyeText(p.megye)) + kv('Létszám', p.letszam ? p.letszam + ' fő' : '–') +
          kv('Kapcsolattartó', p.kapcsolat || '–') + kv('Telefon', p.telefon || '–') + kv('E-mail', p.email || '–') + '</dl></section>' +
        '<section class="card card-pad" aria-labelledby="h-kap"><div class="card-head"><h2 id="h-kap">Szabad kapacitás</h2>' + capBadge(p) + '</div><dl class="kv">' +
          kv('Mikortól', n == null ? '–' : n <= 0 ? 'Most szabad' : A.fmtDate(p.szabadTol)) + kv('Hány fő', p.szabadFo ? p.szabadFo + ' fő' : '–') + '</dl></section>' +
        '<section class="card card-pad" aria-labelledby="h-jog"><div class="card-head"><h2 id="h-jog">Jogosultságok és igazolások</h2></div>' +
          ((p.jog || []).length ? '<div class="tags">' + p.jog.map(function (j) { return '<span class="tag">' + esc(j) + '</span>'; }).join('') + '</div>' : '<p class="muted">Nincs megjelölt igazolás.</p>') +
          '<p class="hint" style="margin-top:12px">Csak jelölés a saját nyilvántartáshoz. Az igazolások adatait az eszköz nem tárolja.</p></section>' +
        '<section class="card card-pad" aria-labelledby="h-munka"><div class="card-head"><h2 id="h-munka">Korábbi közös munkák</h2></div>' +
          ((p.munkak || []).length ? '<ul class="list-plain">' + p.munkak.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>' : '<p class="muted">Még nincs rögzített közös munka.</p>') + '</section>' +
      '</div><div class="col">' +
        '<section class="card card-pad" aria-labelledby="h-belso"><div class="card-head"><h2 id="h-belso">Belső adatok</h2><span class="private">' + ic('lock') + 'Csak a cégen belül</span></div><dl class="kv">' +
          '<div class="wide"><dt>Saját értékelés</dt><dd>' + (p.ertekeles ? A.stars(+p.ertekeles) + ' <span class="muted">' + p.ertekeles + ' az 5-ből</span>' : '–') + '</dd></div>' +
          '<div class="wide"><dt>Utolsó közös munka</dt><dd class="num">' + esc(p.utolso ? A.fmtDate(p.utolso) : '–') + '</dd></div>' +
          '<div class="wide"><dt>Belső megjegyzés</dt><dd>' + (p.megjegyzes ? '<div class="note-box">' + esc(p.megjegyzes) + '</div>' : '–') + '</dd></div></dl>' +
          '<p class="hint" style="margin-top:14px">A saját értékelés a cég belső jegyzete, nem nyilvános vélemény.</p></section>' +
      '</div></div>';
  }
  function kv(k, v) { return '<div><dt>' + esc(k) + '</dt><dd>' + esc(v) + '</dd></div>'; }

  /* ---- nyilvános adatlap (csak előnézet) */
  function renderPublic(id) {
    var p = store.get(id);
    if (!p) return notFound();
    setTop('Nyilvános adatlap', 'Előnézet, nincs közzétéve', '');
    var n = freeIn(p);
    view.innerHTML =
      '<button type="button" class="btn btn-quiet back" data-go="partner/' + esc(p.id) + '">' + ic('back') + 'Vissza az adatlaphoz</button>' +
      '<div class="preview-note" role="note">' + ic('info') + '<span>Így nézne ki a partner nyilvános adatlapja, ha megosztaná. Semmi nem kerül nyilvánosságra, a saját értékelés és a belső megjegyzés pedig ezen nem látszik.</span></div>' +
      '<article class="card pub" aria-label="Nyilvános adatlap előnézete">' +
        '<div class="pub-hero"><div class="pub-logo" aria-hidden="true">' + esc(initials(p.nev)) + '</div><div><h2>' + esc(p.nev) + '</h2>' +
          '<p class="muted" style="margin-top:4px">' + esc(p.szakma) + ' · ' + esc(megyeText(p.megye)) + '</p></div></div>' +
        '<div class="pub-body"><div>' +
          '<section class="pub-sec"><h3>Bemutatkozás</h3><p>' + esc(article(p.nev) + ' ' + p.nev + (p.letszam ? ' ' + p.letszam + ' fős szakipari csapat.' : ' szakipari vállalkozás.') +
            ' Szakterülete ' + article(p.szakma).toLowerCase() + ' ' + p.szakma.toLowerCase() + ', elsősorban ' + megyeText(p.megye) + ' területén dolgozik.') + '</p></section>' +
          '<section class="pub-sec"><h3>Referenciák</h3>' + ((p.munkak || []).length ? '<ul class="list-plain">' + p.munkak.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>' : '<p class="muted">Nincs megadott referencia.</p>') + '</section>' +
          '<section class="pub-sec"><h3>Igazolások</h3>' + ((p.jog || []).length ? '<div class="tags">' + p.jog.map(function (j) { return '<span class="tag">' + esc(j) + '</span>'; }).join('') + '</div>' : '<p class="muted">Nincs megjelölt igazolás.</p>') + '</section>' +
        '</div><div>' +
          '<section class="pub-sec"><h3>Szabad kapacitás</h3>' + capBadge(p) + (n != null && n > 0 ? '<p class="muted" style="margin-top:8px">' + esc(A.fmtDateTol(p.szabadTol)) + '</p>' : '') + '</section>' +
          '<section class="pub-sec"><h3>Kapcsolat</h3><dl class="kv" style="grid-template-columns:1fr">' + kv('Kapcsolattartó', p.kapcsolat || '–') + kv('Telefon', p.telefon || '–') + kv('E-mail', p.email || '–') + '</dl></section>' +
        '</div></div></article>';
  }

  /* ---- űrlap: új partner, szerkesztés */
  function renderForm(id) {
    var p = id ? store.get(id) : null;
    if (id && !p) return notFound();
    var d = p || { nev: '', szakma: '', megye: '', letszam: '', szabadTol: A.addDays(7), szabadFo: '', jog: [], munkak: [], megjegyzes: '', ertekeles: '', utolso: '', kapcsolat: 'Projektvezető', telefon: '', email: '' };
    setTop(p ? 'Partner szerkesztése' : 'Új partner', p ? p.nev : '', '');
    var szakmak = SZAKMAK.slice(); if (d.szakma && szakmak.indexOf(d.szakma) < 0) szakmak.push(d.szakma);
    var roles = ROLES.slice(); if (d.kapcsolat && roles.indexOf(d.kapcsolat) < 0) roles.push(d.kapcsolat);
    var f = function (name, label, input, cls) { return '<div class="field ' + (cls || '') + '"><label for="i-' + name + '">' + esc(label) + '</label>' + input + '</div>'; };
    var inp = function (name, val, type, extra) { return '<input id="i-' + name + '" name="' + name + '" class="input" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '" ' + (extra || '') + '>'; };
    view.innerHTML =
      '<button type="button" class="btn btn-quiet back" data-go="' + (p ? 'partner/' + esc(p.id) : 'partnerek') + '">' + ic('back') + (p ? 'Vissza az adatlaphoz' : 'Vissza a listához') + '</button>' +
      '<form class="card card-pad" id="pform" novalidate aria-labelledby="title">' +
        '<div class="form">' +
          f('nev', 'Cégnév', inp('nev', d.nev, 'text', 'required autocomplete="organization" placeholder="Például Minta Burkoló Kft."'), 'wide') +
          f('szakma', 'Szakma', '<select id="i-szakma" name="szakma" class="input" required>' + A.options(szakmak, d.szakma, 'Válasszon szakmát') + '</select>') +
          f('megye', 'Megye', '<select id="i-megye" name="megye" class="input" required>' + A.options(A.MEGYEK, d.megye, 'Válasszon megyét') + '</select>') +
          f('letszam', 'Létszám (fő)', inp('letszam', d.letszam, 'number', 'min="1" max="999" inputmode="numeric"')) +
          f('kapcsolat', 'Kapcsolattartó szerepköre', '<select id="i-kapcsolat" name="kapcsolat" class="input">' + A.options(roles, d.kapcsolat) + '</select>') +
          f('telefon', 'Telefon', inp('telefon', d.telefon, 'tel', 'placeholder="+36 1 000 0000" autocomplete="off"')) +
          f('email', 'E-mail', inp('email', d.email, 'email', 'placeholder="ajanlat@pelda.hu" autocomplete="off"')) +
          f('szabadTol', 'Szabad kapacitás ettől a naptól', inp('szabadTol', d.szabadTol, 'date')) +
          f('szabadFo', 'Szabad kapacitás (fő)', inp('szabadFo', d.szabadFo, 'number', 'min="0" max="999" inputmode="numeric"')) +
          '<fieldset class="wide"><legend>Jogosultságok és igazolások</legend><div class="checks">' + JOG.concat((d.jog || []).filter(function (j) { return JOG.indexOf(j) < 0; })).map(function (j, i) {
            return '<label class="check"><input type="checkbox" name="jog" value="' + esc(j) + '"' + ((d.jog || []).indexOf(j) > -1 ? ' checked' : '') + '>' + esc(j) + '</label>';
          }).join('') + '</div><p class="hint" style="margin-top:6px">Csak jelölés, az igazolás adatait nem kell megadni.</p></fieldset>' +
          f('munkak', 'Korábbi közös munkák (soronként egy)', '<textarea id="i-munkak" name="munkak" class="input" rows="3">' + esc((d.munkak || []).join('\n')) + '</textarea>', 'wide') +
          '<fieldset><legend>Saját értékelés</legend><div class="rate">' +
            '<input type="radio" id="r0" name="ertekeles" value=""' + (d.ertekeles ? '' : ' checked') + '><label for="r0" class="none">Nincs</label>' +
            [1, 2, 3, 4, 5].map(function (n) {
            return '<input type="radio" id="r' + n + '" name="ertekeles" value="' + n + '"' + (String(d.ertekeles) === String(n) ? ' checked' : '') + '><label for="r' + n + '" aria-label="' + n + ' az 5-ből">' + n + '</label>';
          }).join('') + '</div><p class="hint" style="margin-top:6px">Belső jegyzet, nem nyilvános vélemény.</p></fieldset>' +
          f('utolso', 'Utolsó közös munka', inp('utolso', d.utolso, 'date')) +
          f('megjegyzes', 'Belső megjegyzés', '<textarea id="i-megjegyzes" name="megjegyzes" class="input" rows="3">' + esc(d.megjegyzes) + '</textarea>', 'wide') +
        '</div>' +
        '<div class="form-actions" style="margin-top:18px"><button type="button" class="btn" data-go="' + (p ? 'partner/' + esc(p.id) : 'partnerek') + '">Mégse</button>' +
          '<button type="submit" class="btn btn-primary">' + ic('check') + (p ? 'Mentés' : 'Partner felvétele') + '</button></div>' +
      '</form>';
    var form = document.getElementById('pform');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = A.formData(form), bad = null;
      ['nev', 'szakma', 'megye', 'email', 'szabadTol'].forEach(function (k) { A.fieldError(form, k, ''); });
      if (!v.nev) { A.fieldError(form, 'nev', 'Adja meg a cég nevét.'); bad = bad || 'nev'; }
      if (!v.szakma) { A.fieldError(form, 'szakma', 'Válasszon szakmát.'); bad = bad || 'szakma'; }
      if (!v.megye) { A.fieldError(form, 'megye', 'Válasszon megyét.'); bad = bad || 'megye'; }
      if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) { A.fieldError(form, 'email', 'Az e-mail-cím formája nem megfelelő.'); bad = bad || 'email'; }
      if (parseInt(v.szabadFo, 10) > 0 && !v.szabadTol) { A.fieldError(form, 'szabadTol', 'Adja meg, melyik naptól szabad a kapacitás.'); bad = bad || 'szabadTol'; }
      if (bad) { form.elements[bad].focus(); return; }
      var obj = Object.assign({}, p || {}, {
        id: p ? p.id : A.uid('u'), nev: v.nev, szakma: v.szakma, megye: v.megye,
        letszam: v.letszam ? Math.max(1, parseInt(v.letszam, 10) || 1) : '', szabadTol: v.szabadTol, szabadFo: v.szabadFo ? Math.max(0, parseInt(v.szabadFo, 10) || 0) : 0,
        jog: v.jog || [], munkak: v.munkak ? v.munkak.split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean) : [],
        megjegyzes: v.megjegyzes, ertekeles: v.ertekeles ? +v.ertekeles : '', utolso: v.utolso,
        kapcsolat: v.kapcsolat, telefon: v.telefon, email: v.email
      });
      store.save(obj);
      counts();
      A.toast(p ? 'A módosítás mentve.' : 'Az új partner bekerült az adatbázisba.');
      A.go('partner/' + obj.id);
    });
  }

  /* ---- adatok és export */
  function renderData() {
    setTop('Adatok és export', 'Exportálás Excelbe, mintaadatok visszaállítása', '');
    var ch = store.changed();
    view.innerHTML =
      '<div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">' +
      '<section class="card card-pad" aria-labelledby="h-exp"><div class="card-head"><h2 id="h-exp">Exportálás Excelbe</h2></div>' +
        '<p class="muted" style="font-size:14px">Az összes partner adata egy CSV-fájlba kerül, amelyet az Excel ékezetekkel együtt helyesen nyit meg.</p>' +
        '<div style="margin-top:16px"><button type="button" class="btn btn-primary" data-act="csv-all">' + ic('download') + 'Exportálás CSV-be</button></div></section>' +
      '<section class="card card-pad" aria-labelledby="h-reset"><div class="card-head"><h2 id="h-reset">Mintaadatok</h2></div>' +
        '<p class="muted" style="font-size:14px">' + (ch ? 'Eddig ' + ch + ' módosítást mentett ebben a böngészőben. A visszaállítás után az eredeti 24 mintapartner látszik.' : 'Most az eredeti 24 mintapartner látszik, módosítás nélkül.') + '</p>' +
        '<div style="margin-top:16px"><button type="button" class="btn btn-danger" data-act="reset">' + ic('reset') + 'Mintaadatok visszaállítása</button></div></section>' +
      '<section class="card card-pad" aria-labelledby="h-hol"><div class="card-head"><h2 id="h-hol">Hol vannak az adatok?</h2></div>' +
        '<p class="muted" style="font-size:14px">Minden adat ebben a böngészőben marad, szerverre nem kerül semmi. A mintacégek kitaláltak, a nevük, a telefonszámuk és az e-mail-címük nem valódi.</p></section>' +
      '</div>';
  }

  function notFound() {
    setTop('Az adatlap nem található', '', '');
    view.innerHTML = '<div class="empty"><b>Ez az adatlap már nincs az adatbázisban</b>Valószínűleg törlődött, vagy közben visszaálltak a mintaadatok.<div style="margin-top:14px"><button type="button" class="btn" data-go="partnerek">Vissza a listához</button></div></div>';
  }

  /* ---- műveletek */
  function exportCsv(list, name) {
    var rows = [['Cégnév', 'Szakma', 'Megye', 'Létszám (fő)', 'Szabad kapacitás ettől', 'Szabad kapacitás (fő)', 'Jogosultságok és igazolások',
      'Korábbi közös munkák', 'Kapcsolattartó', 'Telefon', 'E-mail', 'Saját értékelés (1–5)', 'Utolsó közös munka', 'Belső megjegyzés']];
    list.forEach(function (p) {
      rows.push([p.nev, p.szakma, p.megye, p.letszam, A.fmtDate(p.szabadTol), p.szabadFo, (p.jog || []).join(', '), (p.munkak || []).join(', '),
        p.kapcsolat, p.telefon, p.email, p.ertekeles, A.fmtDate(p.utolso), p.megjegyzes]);
    });
    A.download(name, A.csv(rows), 'text/csv;charset=utf-8');
    A.toast(list.length + ' partner exportálva.');
  }
  function offer(p) {
    var start = A.addDays(Math.max(21, (freeIn(p) || 0)));
    var due = A.addDays(10);
    var n = freeIn(p);
    var cap = n == null ? '' : n <= 0 ? 'Úgy tudjuk, hogy most ' + p.szabadFo + ' fős csapattal tudnának kezdeni, ezért gondoltunk Önökre.' :
      'Úgy tudjuk, hogy ' + A.fmtDateTol(p.szabadTol) + ' ' + p.szabadFo + ' fős csapattal tudnának kezdeni, ezért gondoltunk Önökre.';
    var work = WORK[p.szakma] || (p.szakma.toLowerCase() + ' munkák');
    var body = 'Tisztelt Partnerünk!\n\n' +
      article(PROJECT.name) + ' ' + PROJECT.name + ' projektben (' + PROJECT.place + ') az alábbi munkára kérünk Önöktől ajánlatot.\n\n' +
      p.szakma + '\n' + work.charAt(0).toUpperCase() + work.slice(1) + '.\n\n' +
      'A munkát várhatóan ' + A.fmtDateLong(start) + ' körül kezdenénk. ' + cap + '\n\n' +
      'Kérjük, ajánlatukat ' + A.fmtDateIg(due) + ' küldjék meg tételes bontásban, a vállalási határidővel együtt. A tervdokumentációt és a műszaki leírást kérésre átküldjük.\n\n' +
      'Ha kérdésük van, keressenek bátran.\n\nÜdvözlettel\nProjektvezető\n' + OWN;
    A.draftDialog({
      title: 'Ajánlatkérő levél', to: p.email || 'ajanlat@pelda.hu', subject: 'Ajánlatkérés – ' + p.szakma.toLowerCase() + ' – ' + PROJECT.name,
      body: body, file: 'ajanlatkeres-' + A.slug(p.nev)
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-open],[data-go],[data-act],[data-mode]');
    if (!t || t.closest('aside.side') || t.closest('.dlg-scrim') || t.closest('.k-ui')) return;
    if (t.hasAttribute('data-open')) return A.go('partner/' + t.getAttribute('data-open'));
    if (t.hasAttribute('data-go')) return A.go(t.getAttribute('data-go'));
    if (t.hasAttribute('data-mode')) {
      S.mode = t.getAttribute('data-mode');
      try { localStorage.setItem('konstruo-alvallalkozok-nezet', S.mode); } catch (er) {}
      document.querySelectorAll('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === t)); });
      return renderResults();
    }
    var act = t.getAttribute('data-act'), r = A.route(), p = r.id ? store.get(r.id) : null;
    if (act === 'csv') exportCsv(filtered(), 'alvallalkozok-' + A.today() + '.csv');
    else if (act === 'csv-all') exportCsv(store.all().sort(function (a, b) { return a.nev.localeCompare(b.nev, 'hu'); }), 'alvallalkozok-' + A.today() + '.csv');
    else if (act === 'ajanlat' && p) offer(p);
    else if (act === 'torles' && p) {
      A.confirm({ title: 'Partner törlése', text: 'Biztosan törli ' + article(p.nev).toLowerCase() + ' ' + p.nev + ' adatlapját? Az adatlap ebből a böngészőből véglegesen törlődik.', ok: 'Törlés', danger: true })
        .then(function (ok) { if (!ok) return; store.remove(p.id); counts(); A.toast('Az adatlap törölve.'); A.go('partnerek'); });
    } else if (act === 'reset') {
      A.confirm({ title: 'Mintaadatok visszaállítása', text: 'A saját módosításai törlődnek, és az eredeti 24 mintapartner áll vissza.', ok: 'Visszaállítás', danger: true })
        .then(function (ok) { if (!ok) return; store.reset(); counts(); A.toast('A mintaadatok visszaálltak.'); renderData(); A.focusTitle(); });
    }
  });

  function render(r, user) {
    var nav = r.name || 'partnerek';
    if (nav === 'partner' || nav === 'nyilvanos' || nav === 'szerkesztes') nav = S.preset ? 'kapacitas' : 'partnerek';
    A.setNav(nav);
    if (r.name === 'partner') renderDetail(r.id);
    else if (r.name === 'nyilvanos') renderPublic(r.id);
    else if (r.name === 'uj') renderForm('');
    else if (r.name === 'szerkesztes') renderForm(r.id);
    else if (r.name === 'adatok') renderData();
    else renderList(r.name === 'kapacitas');
    counts();
    if (user) A.focusTitle();
  }
  A.shell(render);
})();
