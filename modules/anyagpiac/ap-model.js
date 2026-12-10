/* Anyagpiac adatmodell: kategóriák és kategóriánkénti tulajdonságok, mintaadatok (hirdetések, telephelyek,
   megbízható partnerek, ügyletek), árlépcső, készlet és foglalás, szállítási díj, CSV-import és -export.
   Szerver nélkül, a felülettől függetlenül (window.APM); a felület az app.js-ben van. */
(function () {
  'use strict';
  var A = window.KApp;
  var M = window.APM = {};

  /* ---- kategóriák: kulcs, név, SVG-ikon, tulajdonságok (kulcs, beállítások: o választék, u mértékegység, f szűrhető, ph minta) */
  M.KAT = [
    ['burkolat', 'Burkolólap', '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5"/><path d="M12 3.5v17M3.5 12h17"/>',
      [['meret', { ph: '60×60 cm', f: 1 }], ['szin', { f: 1 }], ['tetel', {}], ['felulet', { o: ['matt', 'fényes', 'szatén', 'csúszásgátló'], f: 1 }]]],
    ['szarazepites', 'Gipszkarton és szárazépítés', '<path d="m3 8 9-4 9 4-9 4Z"/><path d="m3 12 9 4 9-4"/><path d="m3 16 9 4 9-4"/>',
      [['tipus', { o: ['normál', 'impregnált', 'tűzgátló', 'profil', 'tartozék'], f: 1 }], ['vastagsag', { u: 'mm', f: 1 }], ['meret', { ph: '120×200 cm' }]]],
    ['lap', 'OSB és lapanyag', '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M6 9h5M13 9h5M6 12.5h3M11 12.5h7M6 16h8"/>',
      [['vastagsag', { u: 'mm', f: 1 }], ['meret', { ph: '125×250 cm' }]]],
    ['kotoanyag', 'Cement, ragasztó, habarcs', '<path d="M7 4h10l1.5 3v12a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V7Z"/><path d="M5.5 7h13M9 12h6M9 15.5h6"/>',
      [['tomeg', { u: 'kg' }], ['lejarat', { f: 1 }]]],
    ['szigeteles', 'Szigetelőanyag', '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9.5c3 0 3-2 6-2s3 2 6 2 3-2 6-2M3 15c3 0 3-2 6-2s3 2 6 2 3-2 6-2"/>',
      [['anyag', { o: ['EPS', 'XPS', 'kőzetgyapot', 'üveggyapot', 'PIR'], f: 1 }], ['vastagsag', { u: 'cm', f: 1 }]]],
    ['gepeszet', 'Csövek és idomok', '<path d="M3 6h8a7 7 0 0 1 7 7v8"/><path d="M3 11h8a2 2 0 0 1 2 2v8"/><path d="M3 4v9M11.5 21h9"/>',
      [['atmero', { u: 'mm', f: 1 }], ['anyag', { o: ['PP', 'PVC', 'KPE', 'ötrétegű', 'réz', 'acél'], f: 1 }]]],
    ['villamos', 'Kábel és villamos anyag', '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0Z"/><path d="M12 17v4"/>',
      [['tipus', { o: ['kábel', 'kábelcsatorna', 'védőcső', 'szerelvény'], f: 1 }], ['keresztmetszet', { ph: '3×2,5 mm²' }]]],
    ['betonacel', 'Betonacél', '<path d="M4 20 20 4M4 14 14 4M10 20 20 10"/><path d="m6.5 16.5 1.5 1.5M10.5 12.5l1.5 1.5M14.5 8.5 16 10"/>',
      [['atmero', { u: 'mm', f: 1 }], ['hossz', { u: 'm' }], ['meret', { ph: '2,15×5 m' }]]],
    ['zsaluzat', 'Zsaluzat', '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 8h16M4 16h16"/><circle cx="8" cy="12" r="1"/><circle cx="16" cy="12" r="1"/>',
      [['tipus', { o: ['keretes', 'háromrétegű tábla', 'támasz', 'tartozék'], f: 1 }], ['meret', { ph: '240×90 cm' }]]],
    ['raklap', 'Raklap', '<path d="M2.5 8h19M2.5 11h19M2.5 15h19M2.5 18h19"/><path d="M4.5 11v4M12 11v4M19.5 11v4"/>',
      [['tipus', { o: ['EUR', 'egyutas', 'ipari'], f: 1 }], ['meret', { ph: '120×80 cm' }]]],
    ['nyilaszaro', 'Nyílászáró', '<rect x="5" y="3" width="14" height="18" rx="1"/><path d="M12 3v18M5 12h14"/>',
      [['meret', { ph: '120×150 cm', f: 1 }], ['nyitas', { o: ['balos', 'jobbos', 'bukó-nyíló', 'kétszárnyú', 'fix'], f: 1 }], ['anyag', { o: ['műanyag', 'fa', 'fa-alumínium', 'alumínium', 'acél'], f: 1 }], ['szin', {}]]],
    ['terko', 'Térkő és szegély', '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 9.5h18M3 14.5h18M9 4v5.5M15 9.5v5M9 14.5V20"/>',
      [['meret', { ph: '20×10 cm' }], ['vastagsag', { u: 'cm', f: 1 }], ['szin', { f: 1 }]]]
  ];
  M.KATN = {}; M.KAT.forEach(function (k) { M.KATN[k[0]] = k; });
  M.katName = function (k) { return (M.KATN[k] || [])[1] || ''; };
  M.katIcon = function (k) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ((M.KATN[k] || M.KAT[0])[2]) + '</svg>';
  };
  /* fénykép a harminc mintahirdetéshez (ap-img.js): csak ha az azonosító és a kategória is egyezik,
     így a saját és az átkategorizált hirdetés a kategória ikonját kapja */
  M.photo = function (h) {
    var p = h && window.APIMG && Object.prototype.hasOwnProperty.call(window.APIMG, h.id) ? window.APIMG[h.id] : null;
    return p && p[0] === h.kat ? { id: h.id, alt: p[1], src: p[2] } : null;
  };
  /* a tulajdonság neve mindenhol ugyanaz (űrlap, részletlap, szűrő, CSV-oszlop) */
  M.ATTR = { meret: 'Méret', szin: 'Szín', tetel: 'Gyártási tétel', felulet: 'Felület', tipus: 'Típus', vastagsag: 'Vastagság',
    tomeg: 'Zsák tömege', lejarat: 'Felhasználható', anyag: 'Anyag', atmero: 'Átmérő', keresztmetszet: 'Keresztmetszet', hossz: 'Szálhossz', nyitas: 'Nyitásirány' };
  M.attrsOf = function (kat) {
    return ((M.KATN[kat] || [])[3] || []).map(function (a) {
      var o = a[1];
      return { key: a[0], label: M.ATTR[a[0]], opts: o.o || null, unit: o.u || '', filter: !!o.f, ph: o.ph || '',
        type: a[0] === 'lejarat' ? 'date' : o.u ? 'num' : o.o ? 'select' : 'text' };
    });
  };
  M.attrText = function (def, v) {
    if (v == null || v === '') return '';
    if (def.type === 'num') return A.fmtNum(v) + ' ' + def.unit;
    if (def.type === 'date') return A.fmtDateIg(v);
    return String(v);
  };

  M.EGYSEG = ['m²', 'db', 'tábla', 'zsák', 'm', 'tekercs', 't', 'raklap', 'tétel'];
  M.ALLAPOT = [['bontatlan', 'Bontatlan'], ['bontott', 'Bontott csomag'], ['maradek', 'Maradék'], ['hasznalt', 'Használt']];
  M.ALLN = {}; M.ALLAPOT.forEach(function (a) { M.ALLN[a[0]] = a[1]; });
  M.ARMOD = [['egyseg', 'Egységár'], ['egyben', 'Egyben, a teljes tétel'], ['csomag', 'Csomagár'], ['ingyen', 'Ingyen elvihető'], ['megegyezes', 'Ár megegyezés szerint']];
  M.ARMODN = {}; M.ARMOD.forEach(function (a) { M.ARMODN[a[0]] = a[1]; });
  M.ROLES = ['Projektvezető', 'Beszerző', 'Művezető', 'Ügyvezető', 'Építésvezető', 'Raktárvezető'];
  M.TIPUS = [['raktar', 'Raktár'], ['telephely', 'Telephely'], ['epitkezes', 'Építkezés']];
  M.TIPUSN = {}; M.TIPUS.forEach(function (a) { M.TIPUSN[a[0]] = a[1]; });
  M.ALLAPOT_UGYLET = [['erdeklodes', 'Érdeklődés'], ['foglalva', 'Foglalva'], ['atadva', 'Átadva'], ['lemondva', 'Lemondva']];
  M.UGYN = {}; M.ALLAPOT_UGYLET.forEach(function (a) { M.UGYN[a[0]] = a[1]; });

  var SELLERS = [
    ['Minta Generál Kft.', 'Projektvezető', 'minta.general'],
    ['Példa Építő Zrt.', 'Beszerző', 'pelda.epito'],
    ['Minta Lakásépítő Kft.', 'Művezető', 'minta.lakasepito'],
    ['Példa Felújító Bt.', 'Ügyvezető', 'pelda.felujito'],
    ['Minta Szerkezetépítő Kft.', 'Építésvezető', 'minta.szerkezetepito'],
    ['Példa Magasépítő Kft.', 'Raktárvezető', 'pelda.magasepito'],
    ['Minta Burkoló Kft.', 'Művezető', 'minta.burkolo'],
    ['Példa Gépész Bt.', 'Ügyvezető', 'pelda.gepesz']
  ];

  /* ---- telephelyek (a saját cégé) */
  var SITES = [
    ['tp-kozpont', 'Központi raktár', 'raktar', 'Budapest', 'XIII. kerület', 'Hétköznap 7 és 15 óra között', 'Raktárvezető', '+36 1 000 0210', 'Targonca van, a rakodás a hátsó kapunál történik.'],
    ['tp-budaors', 'Budaörsi telephely', 'telephely', 'Pest', 'Budaörs', 'Hétfőtől szombatig 6 és 14 óra között', 'Művezető', '+36 1 000 0211', 'Kamionnal is megközelíthető, a burkolólapok fedett helyen állnak.'],
    ['tp-horizont', 'Horizont Irodaház, építkezés', 'epitkezes', 'Budapest', 'III. kerület', 'Előzetes egyeztetéssel, hétköznap 8 és 16 óra között', 'Építésvezető', '+36 1 000 0212', 'Az átvételhez védősisak és láthatósági mellény kell.'],
    ['tp-godollo', 'Gödöllői lakópark, építkezés', 'epitkezes', 'Pest', 'Gödöllő', 'Hétköznap 7 és 17 óra között', 'Építésvezető', '+36 1 000 0213', 'A depó a felvonulási terület végén van.']
  ];
  M.seedSites = function () {
    return SITES.map(function (s) {
      return { id: s[0], minta: true, nev: s[1], tipus: s[2], megye: s[3], telepules: s[4], ido: s[5], szerep: s[6], telefon: s[7], megj: s[8] };
    });
  };

  /* ---- megbízható partnerek: mit kapnak (ar: partnerár, elso: elsőbbség) */
  var PARTNERS = [
    ['pa1', 'Minta Lakásépítő Kft.', 'Művezető', 'Pest', 'minta.lakasepito', 410, 'ar elso', 'Rendszeresen átveszik a maradék burkolólapot, mindig pontosan fizetnek.'],
    ['pa2', 'Minta Szerkezetépítő Kft.', 'Építésvezető', 'Győr-Moson-Sopron', 'minta.szerkezetepito', 260, 'ar elso', 'Betonacélt és zsaluzatot visznek, saját szállítással.'],
    ['pa3', 'Példa Gépész Bt.', 'Ügyvezető', 'Borsod-Abaúj-Zemplén', 'pelda.gepesz', 120, 'ar', 'Gépészeti maradékokra érdemes először nekik szólni.'],
    ['pa4', 'Minta Asztalos Bt.', 'Ügyvezető', 'Pest', 'minta.asztalos', 540, 'elso', 'A lapanyagból maradt darabokat zsalunak és sablonnak használják.'],
    ['pa5', 'Példa Térburkoló Kft.', 'Projektvezető', 'Budapest', 'pelda.terburkolo', 75, 'ar', 'Raklapot és szegélykövet visznek, hétvégén is átveszik.']
  ];
  M.seedPartners = function () {
    return PARTNERS.map(function (p, i) {
      return { id: p[0], minta: true, nev: p[1], szerep: p[2], megye: p[3], email: p[4] + '@pelda.hu', telefon: '+36 1 000 ' + String(301 + i).padStart(4, '0'),
        ota: A.addDays(-p[5]), ar: p[6].indexOf('ar') > -1, elso: p[6].indexOf('elso') > -1, megj: p[7] };
    });
  };

  /* ---- hirdetések. megnevezés, kategória, méret/típus, mennyiség (teljes készlet), egység, állapot, ár módja, ár,
     megye, település, átvétel (s személyes, sz szállítás), elérhető még ennyi napig, ennyi napja adták fel, hirdető (-1 saját cég),
     egyéb: tulajdonságok, telephely, mennyiségi kedvezmény, csomagméret, partnerár, elsőbbség, „partnerár Önnek”, elkelt */
  var SEED = [
    ['Mázas gres padlólap', 'burkolat', '60×60 cm, szürke, matt, R10 csúszásgátló', 60, 'm²', 'bontatlan', 'egyseg', 3900, 'Pest', 'Budaörs', 'ssz', 30, 24, -1,
      { site: 'tp-budaors', lepcso: [[30, 3500]], partnerAr: 3300, attr: { meret: '60×60 cm', szin: 'szürke', tetel: 'B-2214', felulet: 'csúszásgátló' } }],
    ['Fehér falicsempe', 'burkolat', '30×60 cm, fényes, rektifikált', 18, 'm²', 'bontott', 'egyben', 25000, 'Budapest', 'XI. kerület', 's', 21, 5, 6,
      { attr: { meret: '30×60 cm', szin: 'fehér', tetel: 'W-0931', felulet: 'fényes' } }],
    ['Gipszkartonlap, normál', 'szarazepites', '12,5 mm, 120×200 cm', 35, 'tábla', 'bontatlan', 'egyseg', 2400, 'Pest', 'Érd', 'ssz', 25, 1, 1,
      { attr: { tipus: 'normál', vastagsag: 12.5, meret: '120×200 cm' } }],
    ['Impregnált gipszkartonlap', 'szarazepites', '12,5 mm, vegyes hosszúságú darabok', 12, 'tábla', 'maradek', 'ingyen', 0, 'Budapest', 'IV. kerület', 's', 10, 3, 2,
      { attr: { tipus: 'impregnált', vastagsag: 12.5 } }],
    ['CW- és UW-profil', 'szarazepites', '50 mm, 3 m-es szálak', 60, 'db', 'bontott', 'egyseg', 650, 'Fejér', 'Székesfehérvár', 's', 40, 8, 3,
      { attr: { tipus: 'profil', meret: '50 mm, 3 m' } }],
    ['OSB-lap', 'lap', '18 mm, 125×250 cm, nútféderes', 22, 'tábla', 'bontatlan', 'egyseg', 8900, 'Győr-Moson-Sopron', 'Győr', 'ssz', 35, 4, 4,
      { partnerNekem: 8200, attr: { vastagsag: 18, meret: '125×250 cm' } }],
    ['OSB-lap, vágott darabok', 'lap', '12 mm, 40 és 120 cm közötti darabok', 30, 'db', 'maradek', 'ingyen', 0, 'Pest', 'Gödöllő', 's', 7, 14, -1,
      { site: 'tp-godollo', attr: { vastagsag: 12 } }],
    ['Portlandcement, zsákos', 'kotoanyag', '25 kg-os zsák, raklapon', 40, 'zsák', 'bontatlan', 'egyseg', 2300, 'Bács-Kiskun', 'Kecskemét', 'ssz', 30, 2, 5,
      { attr: { tomeg: 25, lejarat: 75 } }],
    ['Flexibilis csemperagasztó', 'kotoanyag', '25 kg-os zsák, C2TE osztály', 16, 'zsák', 'bontatlan', 'egyseg', 4200, 'Budapest', 'XIII. kerület', 's', 20, 9, 6,
      { attr: { tomeg: 25, lejarat: 40 } }],
    ['Gépi vakolóhabarcs', 'kotoanyag', '30 kg-os zsák, a raklap megbontva', 9, 'zsák', 'bontott', 'egyben', 12000, 'Hajdú-Bihar', 'Debrecen', 's', 14, 11, 3,
      { attr: { tomeg: 30, lejarat: 20 } }],
    ['Homlokzati EPS hőszigetelő lap', 'szigeteles', '15 cm vastag, grafitos', 48, 'm²', 'bontatlan', 'egyseg', 3100, 'Pest', 'Dunakeszi', 'ssz', 45, 1, 1,
      { attr: { anyag: 'EPS', vastagsag: 15 } }],
    ['Kőzetgyapot tekercs', 'szigeteles', '10 cm vastag, padlásfödémre', 6, 'tekercs', 'bontott', 'egyben', 18000, 'Veszprém', 'Veszprém', 's', 30, 13, 4,
      { attr: { anyag: 'kőzetgyapot', vastagsag: 10 } }],
    ['XPS lábazati hőszigetelő lap', 'szigeteles', '8 cm vastag, maradék lapok', 20, 'm²', 'maradek', 'ingyen', 0, 'Csongrád-Csanád', 'Szeged', 's', 12, 4, 2,
      { attr: { anyag: 'XPS', vastagsag: 8 } }],
    ['PP-lefolyócső és idomok', 'gepeszet', '110 és 50 mm, vegyesen', 1, 'tétel', 'maradek', 'egyben', 15000, 'Budapest', 'III. kerület', 's', 21, 20, -1,
      { site: 'tp-horizont', attr: { atmero: 110, anyag: 'PP' } }],
    ['Ötrétegű csővezeték', 'gepeszet', '16 mm, 200 m-es tekercs', 200, 'm', 'bontatlan', 'egyseg', 390, 'Borsod-Abaúj-Zemplén', 'Miskolc', 'ssz', 50, 7, 7,
      { partnerNekem: 350, attr: { atmero: 16, anyag: 'ötrétegű' } }],
    ['Préselhető idomok', 'gepeszet', '16 és 20 mm, könyök, T-idom, karmantyú vegyesen', 85, 'db', 'bontott', 'egyben', 22000, 'Pest', 'Vác', 's', 28, 10, 7,
      { attr: { atmero: 20, anyag: 'ötrétegű' } }],
    ['Rézvezetékes kábel', 'villamos', '3×2,5 mm², a dob megbontva', 300, 'm', 'bontott', 'egyseg', 420, 'Budapest', 'X. kerület', 's', 30, 2, 1,
      { attr: { tipus: 'kábel', keresztmetszet: '3×2,5 mm²' } }],
    ['Kábelcsatorna', 'villamos', '40×60 mm, fehér, 2 m-es szálak', 46, 'm', 'maradek', 'ingyen', 0, 'Komárom-Esztergom', 'Tatabánya', 's', 9, 5, 3,
      { attr: { tipus: 'kábelcsatorna' } }],
    ['Betonacél, 12 mm', 'betonacel', '6 m-es szálak, kötegelve', 1.2, 't', 'bontatlan', 'egyben', 310000, 'Fejér', 'Dunaújváros', 'sz', 20, 6, 4,
      { attr: { atmero: 12, hossz: 6 } }],
    ['Hegesztett betonacélháló', 'betonacel', '150×150×6 mm, 2,15×5 m-es táblák', 25, 'tábla', 'bontatlan', 'egyseg', 7800, 'Pest', 'Gödöllő', 'ssz', 40, 15, -1,
      { site: 'tp-godollo', partnerAr: 7000, elsobbseg: 3, attr: { atmero: 6, meret: '2,15×5 m' } }],
    ['Keretes zsaluzóelem', 'zsaluzat', '240×90 cm, tisztítva', 30, 'db', 'hasznalt', 'megegyezes', 0, 'Győr-Moson-Sopron', 'Győr', 'ssz', 60, 15, 4,
      { attr: { tipus: 'keretes', meret: '240×90 cm' } }],
    ['Háromrétegű zsaluzótábla', 'zsaluzat', '50×200 cm, 27 mm', 40, 'db', 'hasznalt', 'egyben', 60000, 'Zala', 'Zalaegerszeg', 's', 25, 18, 5,
      { sold: true, attr: { tipus: 'háromrétegű tábla', meret: '50×200 cm' } }],
    ['EUR-raklap', 'raklap', '120×80 cm, jó állapotú', 50, 'db', 'hasznalt', 'egyseg', 1500, 'Pest', 'Budaörs', 's', 30, 30, -1,
      { site: 'tp-budaors', partnerAr: 1200, attr: { tipus: 'EUR', meret: '120×80 cm' } }],
    ['Egyutas raklap, vegyes méret', 'raklap', 'Burkolólap és szigetelés szállításából maradt', 25, 'db', 'hasznalt', 'ingyen', 0, 'Budapest', 'XXI. kerület', 's', 14, 1, 2,
      { attr: { tipus: 'egyutas' } }],
    ['Műanyag bukó-nyíló ablak', 'nyilaszaro', '120×150 cm, háromrétegű üvegezés, fehér, méreteltérés miatt maradt', 2, 'db', 'bontatlan', 'egyseg', 95000, 'Somogy', 'Kaposvár', 'ssz', 60, 9, 3,
      { attr: { meret: '120×150 cm', nyitas: 'bukó-nyíló', anyag: 'műanyag', szin: 'fehér' } }],
    ['Acél bejárati ajtó', 'nyilaszaro', '90×210 cm, jobbos, antracit', 1, 'db', 'bontatlan', 'egyben', 120000, 'Baranya', 'Pécs', 's', 45, 20, 5,
      { attr: { meret: '90×210 cm', nyitas: 'jobbos', anyag: 'acél', szin: 'antracit' } }],
    ['Beton térkő', 'terko', '20×10×6 cm, szürke, raklapon', 35, 'm²', 'bontatlan', 'csomag', 32000, 'Pest', 'Pomáz', 'ssz', 40, 4, 6,
      { csomag: 10, attr: { meret: '20×10 cm', vastagsag: 6, szin: 'szürke' } }],
    ['Kerti szegélykő', 'terko', '100×20×5 cm, szürke', 60, 'db', 'maradek', 'egyseg', 450, 'Heves', 'Eger', 's', 30, 8, 7,
      { attr: { meret: '100×20 cm', vastagsag: 5, szin: 'szürke' } }],
    ['Gipszkarton sarokvédő profil', 'szarazepites', '3 m-es szálak, horganyzott', 80, 'db', 'bontatlan', 'ingyen', 0, 'Budapest', 'XIII. kerület', 's', 18, 18, -1,
      { site: 'tp-kozpont', attr: { tipus: 'tartozék' } }],
    ['Fagyálló terrakotta padlólap', 'burkolat', '30×30 cm, matt', 24, 'm²', 'bontatlan', 'egyseg', 2200, 'Budapest', 'XIII. kerület', 's', 20, 14, -1,
      { site: 'tp-kozpont', sold: true, attr: { meret: '30×30 cm', szin: 'terrakotta', tetel: 'T-1187', felulet: 'matt' } }]
  ];
  M.seedListings = function (own) {
    return SEED.map(function (r, i) {
      var x = r[14] || {}, mine = r[13] < 0, s = mine ? null : SELLERS[r[13]], attr = {};
      Object.keys(x.attr || {}).forEach(function (k) { attr[k] = k === 'lejarat' ? A.addDays(x.attr[k]) : x.attr[k]; });
      return {
        id: 'h' + String(i + 1).padStart(2, '0'), minta: true,
        cim: r[0], kat: r[1], leiras: r[2], menny: r[3], egyseg: r[4], allapot: r[5], armod: r[6], ar: r[7],
        megye: r[8], telepules: r[9], atvetel: r[10] === 'ssz' ? ['szemelyes', 'szallitas'] : r[10] === 'sz' ? ['szallitas'] : ['szemelyes'],
        eddig: A.addDays(r[11]), feladva: A.addDays(-r[12]), attr: attr,
        telephely: x.site || '', lepcso: x.lepcso || [], csomag: x.csomag || 0, partnerAr: x.partnerAr || 0,
        elsobbseg: x.elsobbseg ? A.addDays(x.elsobbseg) : '', partnerNekem: x.partnerNekem || 0,
        elkelt: !!x.sold, sajat: mine,
        hirdeto: mine ? own.nev : s[0], szerep: mine ? own.szerep : s[1],
        telefon: mine ? own.telefon : '+36 1 000 ' + String(201 + i).padStart(4, '0'),
        email: mine ? own.email : s[2] + '@pelda.hu'
      };
    });
  };
  /* a régi (v1) és a CSV-ből jött hirdetés is a mai szerkezetre kerül */
  M.normalize = function (h) {
    var o = Object.assign({ attr: {}, lepcso: [], csomag: 0, partnerAr: 0, elsobbseg: '', partnerNekem: 0, telephely: '', atvetel: ['szemelyes'] }, h);
    o.attr = Object.assign({}, o.attr || {});
    if (o.tetel && !o.attr.tetel) o.attr.tetel = o.tetel;
    if (o.lejarat && !o.attr.lejarat) o.attr.lejarat = o.lejarat;
    delete o.tetel; delete o.lejarat;
    if (!M.ARMODN[o.armod]) o.armod = 'egyseg';
    if (!Array.isArray(o.lepcso)) o.lepcso = [];
    return o;
  };

  /* ---- dátum: a következő péntek (péntektől vasárnapig a jövő heti) */
  M.nextFriday = function (from) {
    var d = new Date((from || A.today()) + 'T12:00:00'), wd = d.getDay();
    var add = (5 - wd + 7) % 7 || 7;
    return A.addDays(add, from || A.today());
  };
  M.weekday = function (s) { return ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'][new Date(s + 'T12:00:00').getDay()]; };

  /* ---- ár: egységár (mennyiségi kedvezménnyel), egyben, csomagár, ingyen, megegyezés szerint; partnerár */
  M.priceFor = function (h, q, partner) {
    var ar = +h.ar || 0, pa = partner && +h.partnerAr > 0 && +h.partnerAr < ar ? +h.partnerAr : 0;
    q = +q || 0;
    if (h.armod === 'ingyen') return { unit: 0, sub: 0, note: '' };
    if (h.armod === 'megegyezes') return { unit: null, sub: null, note: 'Ár megegyezés szerint' };
    if (h.armod === 'egyben') return { unit: null, sub: pa || ar, note: pa ? 'Partnerár a teljes tételre' : 'A teljes tétel ára', partner: !!pa };
    if (h.armod === 'csomag') {
      var db = +h.csomag || 1, pk = pa || ar, full = Math.floor(q / db + 1e-9), rest = Math.round((q - full * db) * 1000) / 1000;
      var sub = full * pk + Math.round(rest / db * pk);
      var note = (full ? full + ' csomag' : '') + (full && rest ? ' és ' : '') + (rest ? A.fmtNum(rest) + ' ' + h.egyseg + ' maradék arányos áron' : '') +
        ', csomagonként ' + A.fmtNum(db) + ' ' + h.egyseg + (pa ? ', partnerár' : '');
      return { unit: q > 0 ? sub / q : pk / db, sub: sub, packages: full + (rest ? 1 : 0), full: full, rest: rest, note: note, partner: !!pa };
    }
    var unit = ar, note = '', tier = null;
    (h.lepcso || []).forEach(function (t) { if (+t[0] > 0 && +t[1] > 0 && q >= +t[0] && +t[1] < unit) { unit = +t[1]; tier = t; } });
    if (tier) note = 'Mennyiségi kedvezmény, ' + A.fmtNum(tier[0]) + ' ' + h.egyseg + '-től';
    var isP = false;
    if (pa && pa < unit) { unit = pa; note = 'Partnerár'; isP = true; }
    return { unit: unit, sub: Math.round(unit * q), note: note, tier: !!tier && !isP, partner: isP };
  };

  /* ---- szállítási díj: megyénként vagy távolságsávonként, a cég saját beállítása szerint */
  M.DEFAULT_SETTINGS = function () {
    var megye = {};
    A.MEGYEK.forEach(function (m) {
      megye[m] = m === 'Budapest' ? 12000 : m === 'Pest' ? 15000 :
        ['Fejér', 'Komárom-Esztergom', 'Nógrád', 'Bács-Kiskun', 'Heves', 'Jász-Nagykun-Szolnok'].indexOf(m) > -1 ? 25000 : 40000;
    });
    return { szallitas: { mod: 'megye', megye: megye, savok: [[20, 9000], [50, 16000], [100, 28000]], ingyenesFelett: 300000 } };
  };
  M.shipFee = function (set, megye, km, sub) {
    var s = (set && set.szallitas) || M.DEFAULT_SETTINGS().szallitas;
    var fee;
    if (s.mod === 'sav') {
      km = parseFloat(km);
      if (!(km >= 0)) return { ok: false, fee: null, note: 'Adja meg a távolságot kilométerben.' };
      var band = (s.savok || []).filter(function (b) { return +b[0] > 0; }).sort(function (a, b) { return a[0] - b[0]; })
        .filter(function (b) { return km <= +b[0]; })[0];
      if (!band) return { ok: false, fee: null, note: 'Erre a távolságra nincs beállított szállítási díj.' };
      fee = +band[1];
    } else {
      if (!megye) return { ok: false, fee: null, note: 'Válassza ki, melyik megyébe menjen a szállítás.' };
      var v = s.megye ? s.megye[megye] : null;
      if (v == null || v === '' || isNaN(+v)) return { ok: false, fee: null, note: 'Ebbe a megyébe nincs beállított szállítási díj.' };
      fee = +v;
    }
    if (sub != null && +s.ingyenesFelett > 0 && sub >= +s.ingyenesFelett) return { ok: true, fee: 0, note: 'Ingyenes szállítás, mert az ügylet értéke legalább ' + A.fmtFt(s.ingyenesFelett) };
    return { ok: true, fee: fee, note: s.mod === 'sav' ? 'Távolságsáv szerint' : megye + ' megyei díj' };
  };
  /* teljes ajánlat egy ügylethez: ár + szállítás */
  M.quote = function (h, q, o, set) {
    o = o || {};
    var p = M.priceFor(h, q, o.partner), ship = { ok: true, fee: 0, note: '' };
    if (o.atvetel === 'szallitas') ship = M.shipFee(set, o.megye, o.km, p.sub);
    return { unit: p.unit, sub: p.sub, note: p.note, partner: !!p.partner, packages: p.packages, fee: ship.fee, feeOk: ship.ok, feeNote: ship.note,
      total: p.sub == null ? null : p.sub + (ship.fee || 0) };
  };

  /* ---- készlet: teljes mennyiség, eladva (átadott ügyletek), foglalva (élő foglalás), elérhető */
  M.reservationLive = function (d, today) { return d.allapot === 'foglalva' && !!d.foglalvaEddig && d.foglalvaEddig >= (today || A.today()); };
  M.stock = function (h, deals, exceptId) {
    var total = +h.menny || 0;
    if (!h.sajat) return { total: total, sold: 0, reserved: 0, avail: total, soldOut: false };
    var today = A.today(), sold = 0, res = 0;
    (deals || []).forEach(function (d) {
      if (d.hirdetes !== h.id || d.id === exceptId) return;
      if (d.allapot === 'atadva') sold += +d.menny || 0;
      else if (M.reservationLive(d, today)) res += +d.menny || 0;
    });
    sold = Math.round(sold * 1000) / 1000; res = Math.round(res * 1000) / 1000;
    return { total: total, sold: sold, reserved: res, avail: Math.max(0, Math.round((total - sold - res) * 1000) / 1000), soldOut: total > 0 && sold >= total - 1e-9 };
  };

  /* ---- ügyletek mintaadata: a saját hirdetésekre beérkezett érdeklődések, foglalások és átadások */
  var DEALS = [
    /* id, hirdetés, vevő (partner id vagy [név, szerep, e-mail-előtag]), mennyiség, állapot, napja, átvétel (s / sz megye), foglalva eddig (p = péntek, szám = nap), üzenet */
    ['d01', 'h01', ['Példa Felújító Bt.', 'Ügyvezető', 'pelda.felujito'], 12, 'atadva', 10, 's', null, 'Egy fürdőszoba-felújításhoz kellett, aznap el is vitték.'],
    ['d02', 'h01', 'pa1', 30, 'foglalva', 2, 'Pest', 'p', 'A Pest megyei építkezésükre kérik, szállítással.'],
    ['d03', 'h01', ['Példa Lakberendező Kft.', 'Projektvezető', 'pelda.lakberendezo'], 8, 'erdeklodes', 1, 's', null, 'Ugyanabból a gyártási tételből kellene, egy előtér burkolásához.'],
    ['d04', 'h07', 'pa4', 10, 'atadva', 3, 's', null, 'Sablonnak és zsalunak viszik el.'],
    ['d05', 'h14', ['Minta Fűtésszerelő Bt.', 'Ügyvezető', 'minta.futesszerelo'], 1, 'lemondva', 6, 's', null, 'Közben máshonnan szerezték be.'],
    ['d06', 'h14', 'pa3', 1, 'erdeklodes', 0, 's', null, 'Kérdezik, hogy a 110-es idomokból hány darab van.'],
    ['d07', 'h20', 'pa2', 10, 'foglalva', 9, 's', -2, 'Saját teherautóval jönnének érte, a pontos napot még nem jelezték.'],
    ['d08', 'h23', 'pa5', 10, 'atadva', 12, 's', null, 'Szombaton vitték el.'],
    ['d09', 'h29', ['Példa Szárazépítő Kft.', 'Művezető', 'pelda.szarazepito'], 40, 'atadva', 8, 's', null, 'Egy irodai válaszfalhoz használják fel.'],
    ['d10', 'h30', 'pa1', 24, 'atadva', 6, 'Budapest', null, 'A teljes mennyiséget egyben, szállítással kapták meg.']
  ];
  M.seedDeals = function (own) {
    var ls = {}; M.seedListings(own).forEach(function (h) { ls[h.id] = h; });
    var ps = {}; M.seedPartners().forEach(function (p) { ps[p.id] = p; });
    var set = M.DEFAULT_SETTINGS();
    var out = DEALS.map(function (r) {
      var h = ls[r[1]], p = typeof r[2] === 'string' ? ps[r[2]] : null, b = p ? null : r[2];
      var atv = r[6] === 's' ? 'szemelyes' : 'szallitas', date = A.addDays(-r[5]);
      var q = M.quote(h, r[3], { partner: !!(p && p.ar), atvetel: atv, megye: atv === 'szallitas' ? r[6] : '' }, set);
      var d = {
        id: r[0], minta: true, hirdetes: r[1], partner: p ? p.id : '', vevo: p ? p.nev : b[0], szerep: p ? p.szerep : b[1],
        email: p ? p.email : b[2] + '@pelda.hu', telefon: p ? p.telefon : '+36 1 000 ' + String(400 + (+r[0].slice(1))).padStart(4, '0'),
        menny: r[3], allapot: r[4], letrehozva: date, atvetel: atv, celMegye: atv === 'szallitas' ? r[6] : '', km: '',
        foglalvaEddig: r[7] === 'p' ? M.nextFriday() : r[7] != null ? A.addDays(r[7]) : '',
        egysegar: q.unit, osszeg: q.sub, szallDij: atv === 'szallitas' ? q.fee : 0, vegosszeg: q.total, arMegj: q.note, uzenet: r[8],
        atadva: r[4] === 'atadva' ? date : '', szam: ''
      };
      return d;
    });
    var years = {};
    out.filter(function (d) { return d.allapot === 'atadva'; }).sort(function (a, b) { return a.atadva.localeCompare(b.atadva) || a.id.localeCompare(b.id); })
      .forEach(function (d) { var y = d.atadva.slice(0, 4); years[y] = (years[y] || 0) + 1; d.szam = M.receiptNo(d.atadva, years[y]); });
    return out;
  };
  M.receiptNo = function (date, n) { return 'ÁB-' + String(date).slice(0, 4) + '-' + String(n).padStart(3, '0'); };

  /* ---- CSV: oszlopok, minta, beolvasás és hibák */
  var ATTR_KEYS = Object.keys(M.ATTR);
  M.CSV_COLS = ['Megnevezés', 'Kategória', 'Méret, típus', 'Mennyiség', 'Egység', 'Állapot', 'Ár módja', 'Ár (Ft + áfa)', 'Kedvezmény ettől', 'Kedvezményes ár (Ft + áfa)',
    'Csomagméret', 'Partnerár (Ft + áfa)', 'Telephely', 'Elérhető eddig', 'Átvétel'].concat(ATTR_KEYS.map(function (k) { return M.ATTR[k]; }));
  M.EXPORT_EXTRA = ['Eladva', 'Foglalva', 'Elérhető', 'Hirdetés állapota', 'Feladva'];
  function atvText(a) { a = a || []; return a.length === 2 ? 'személyesen vagy szállítással' : a[0] === 'szallitas' ? 'szállítással' : 'személyesen'; }
  function num(v) { return v == null || v === '' ? '' : String(v).replace('.', ','); }
  M.listingRow = function (h, siteName) {
    var t = (h.lepcso || [])[0] || ['', ''];
    return [h.cim, M.katName(h.kat), h.leiras || '', num(h.menny), h.egyseg, M.ALLN[h.allapot] || '', (M.ARMODN[h.armod] || '').split(',')[0],
      h.armod === 'ingyen' || h.armod === 'megegyezes' ? '' : h.ar, t[0] || '', t[1] || '', h.armod === 'csomag' ? num(h.csomag) : '', h.partnerAr || '',
      siteName || '', h.eddig || '', atvText(h.atvetel)].concat(ATTR_KEYS.map(function (k) {
      var v = (h.attr || {})[k]; return v == null ? '' : typeof v === 'number' ? num(v) : v;
    }));
  };
  M.templateRows = function (siteName) {
    var a = { cim: 'Mázas gres padlólap', kat: 'burkolat', leiras: '60×60 cm, szürke', menny: 42, egyseg: 'm²', allapot: 'bontatlan', armod: 'egyseg', ar: 3900,
      lepcso: [[30, 3500]], partnerAr: 3300, eddig: A.addDays(30), atvetel: ['szemelyes', 'szallitas'], attr: { meret: '60×60 cm', szin: 'szürke', tetel: 'B-2214', felulet: 'matt' } };
    var b = { cim: 'Flexibilis csemperagasztó', kat: 'kotoanyag', leiras: '25 kg-os zsák', menny: 12, egyseg: 'zsák', allapot: 'bontatlan', armod: 'csomag', ar: 20000, csomag: 5,
      eddig: A.addDays(21), atvetel: ['szemelyes'], attr: { tomeg: 25, lejarat: A.addDays(60) } };
    var c = { cim: 'OSB-lap, vágott darabok', kat: 'lap', leiras: '12 mm, vegyes darabok', menny: 15, egyseg: 'db', allapot: 'maradek', armod: 'ingyen', ar: 0,
      eddig: A.addDays(10), atvetel: ['szemelyes'], attr: { vastagsag: 12 } };
    return [M.CSV_COLS].concat([a, b, c].map(function (h) { return M.listingRow(h, siteName); }));
  };

  M.parseCSV = function (text) {
    text = String(text || '').replace(/^﻿/, '');
    var first = text.split(/\r?\n/)[0] || '';
    var cnt = function (c) { return first.split(c).length - 1; };
    var del = cnt('\t') > cnt(';') && cnt('\t') >= cnt(',') ? '\t' : cnt(';') >= cnt(',') ? ';' : ',';
    var rows = [], row = [], cell = '', q = false, line = 1, start = 1;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else { if (ch === '\n') line++; cell += ch; }
      } else if (ch === '"' && cell === '') q = true;
      else if (ch === del) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); row.line = start; rows.push(row); row = []; cell = ''; line++; start = line;
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); row.line = start; rows.push(row); }
    return rows;
  };
  function key(s) { return A.fold(s).replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  /* Számok a CSV-ben. A tizedesjel a vessző (1,5), az ezres tagolás szóköz (1 200), vagy pont, ha egyértelmű
     (1.200.000, 1.200,5). Egyetlen pont és utána pontosan három számjegy (1.200) kétféleképpen érthető, ezerkétszáz
     vagy egy egész két tized, ezért ezt nem találgatjuk, a sor hibaüzenetet kap. Pont más számú tizedesjeggyel (1.5)
     tizedespont. */
  var AMBIG = /^-?\d{1,3}\.\d{3}$/;
  function cleanNum(v) { return String(v == null ? '' : v).trim().replace(/^'/, '').replace(/\s| /g, '').replace(/ft$/i, ''); }
  M.ambiguousNum = function (v) { return AMBIG.test(cleanNum(v)); };
  function ambMsg(col, raw) {
    var v = cleanNum(raw), whole = v.replace('.', ''), dec = String(parseFloat(v)).replace('.', ',');
    return 'kétféleképpen érthető szám ' + (/^[aáeéiíoóöőuúüű]/i.test(col) ? 'az ' : 'a ') + col + ' oszlopban (' + v + '), ez lehet ' + whole + ' vagy ' + dec +
      '. Írja ezres tagolás nélkül vagy szóközzel (' + whole + '), a tizedesjegyeket pedig vesszővel válassza el (' + dec + ')';
  }
  function parseNum(v) {
    v = cleanNum(v);
    if (!v) return null;
    if (AMBIG.test(v)) return NaN;
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(v)) v = v.replace(/\./g, '');
    v = v.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(v) ? parseFloat(v) : NaN;
  }
  function parseDate(v) {
    v = String(v || '').trim();
    if (!v) return '';
    var m = v.match(/^(\d{4})[-.\/]\s*(\d{1,2})[-.\/]\s*(\d{1,2})\.?$/);
    if (!m) return null;
    var d = m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    var t = new Date(d + 'T12:00:00');
    return isNaN(t) || t.getDate() !== +m[3] ? null : d;
  }
  function pick(list, v) {
    var f = key(v);
    for (var i = 0; i < list.length; i++) {
      var o = typeof list[i] === 'string' ? [list[i], list[i]] : list[i];
      if (key(o[0]) === f || key(o[1]) === f) return o[0];
    }
    return null;
  }
  /* sites: [{id, nev}] ; visszaad: { items: [hirdetés], errors: [{line, msgs}], warnings: [szöveg], rows: adatsorok száma } */
  M.importCSV = function (text, sites) {
    var rows = M.parseCSV(text).filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
    var out = { items: [], errors: [], warnings: [], rows: 0 };
    if (!rows.length) { out.errors.push({ line: 0, msgs: ['A fájl üres.'] }); return out; }
    var head = rows[0].map(key), idx = {}, known = {};
    M.CSV_COLS.forEach(function (c) { known[key(c)] = c; });
    M.EXPORT_EXTRA.forEach(function (c) { known[key(c)] = '_'; });
    known['leiras'] = 'Méret, típus';
    known[key('Lejárati idő')] = M.ATTR.lejarat; /* a 2026-12 előtti fájlok oszlopneve */
    head.forEach(function (h, i) {
      if (!h) return;
      if (known[h]) { if (known[h] !== '_' && idx[known[h]] == null) idx[known[h]] = i; }
      else out.warnings.push('Ismeretlen oszlop, kihagyva (' + rows[0][i].trim() + ')');
    });
    var miss = ['Megnevezés', 'Kategória', 'Mennyiség', 'Egység'].filter(function (c) { return idx[c] == null; });
    if (miss.length) { out.errors.push({ line: 1, msgs: ['A fejlécből hiányzik ' + (miss.length > 1 ? 'ez a ' + miss.length + ' oszlop (' : 'ez az oszlop (') + miss.join(', ') + '). Töltse le a mintafájlt, és annak a fejlécét használja.'] }); return out; }
    rows.slice(1).forEach(function (r) {
      out.rows++;
      var line = r.line, msgs = [];
      var g = function (c) { return idx[c] == null ? '' : String(r[idx[c]] == null ? '' : r[idx[c]]).trim(); };
      /* számoszlop: a kétféleképpen érthető alakot egyszer jelezzük, a további ellenőrzés erre az oszlopra kimarad */
      var bad = {};
      var nv = function (c) { var raw = g(c); if (M.ambiguousNum(raw)) { bad[c] = 1; msgs.push(ambMsg(c, raw)); } return parseNum(raw); };
      var h = { attr: {}, lepcso: [], atvetel: ['szemelyes'] };
      h.cim = g('Megnevezés');
      if (!h.cim) msgs.push('hiányzik a megnevezés');
      var kv = g('Kategória');
      h.kat = pick(M.KAT.map(function (k) { return [k[0], k[1]]; }), kv);
      if (!kv) msgs.push('hiányzik a kategória');
      else if (!h.kat) msgs.push('ismeretlen kategória (' + kv + ')');
      h.leiras = g('Méret, típus');
      var mq = nv('Mennyiség');
      if (bad['Mennyiség']) mq = null;
      else if (mq == null) msgs.push('hiányzik a mennyiség');
      else if (isNaN(mq) || mq <= 0) msgs.push('a mennyiség nem pozitív szám (' + g('Mennyiség') + ')');
      h.menny = mq;
      var eg = g('Egység').replace(/^m2$/i, 'm²');
      h.egyseg = pick(M.EGYSEG, eg);
      if (!eg) msgs.push('hiányzik az egység');
      else if (!h.egyseg) msgs.push('ismeretlen egység (' + eg + '), ezek közül válasszon ' + M.EGYSEG.join(', '));
      var al = g('Állapot');
      h.allapot = al ? pick(M.ALLAPOT, al) : 'bontatlan';
      if (!h.allapot) msgs.push('ismeretlen állapot (' + al + ')');
      var am = key(g('Ár módja')), arv = nv('Ár (Ft + áfa)');
      h.armod = !am ? (arv ? 'egyseg' : '') : /^egysegar|^egyseg/.test(am) ? 'egyseg' : /^egyben/.test(am) ? 'egyben' : /^csomag/.test(am) ? 'csomag' :
        /^ingyen/.test(am) ? 'ingyen' : /megegyezes|^alku/.test(am) ? 'megegyezes' : null;
      if (h.armod === '') { if (!bad['Ár (Ft + áfa)']) msgs.push('hiányzik az ár módja és az ár'); }
      else if (!h.armod) msgs.push('ismeretlen ármegadási mód (' + g('Ár módja') + ')');
      if (h.armod && h.armod !== 'ingyen' && h.armod !== 'megegyezes') {
        if (bad['Ár (Ft + áfa)']) arv = null;
        else if (arv == null) msgs.push('hiányzik az ár');
        else if (isNaN(arv) || arv <= 0) msgs.push('az ár nem pozitív szám (' + g('Ár (Ft + áfa)') + ')');
      }
      h.ar = h.armod === 'ingyen' || h.armod === 'megegyezes' ? 0 : Math.round(arv || 0);
      var tq = nv('Kedvezmény ettől'), tp = nv('Kedvezményes ár (Ft + áfa)');
      if (bad['Kedvezmény ettől'] || bad['Kedvezményes ár (Ft + áfa)']) tq = tp = null;
      else if (tq != null || tp != null) {
        if (h.armod !== 'egyseg') msgs.push('mennyiségi kedvezmény csak egységárnál adható');
        else if (!(tq > 0) || !(tp > 0)) msgs.push('a mennyiségi kedvezményhez meg kell adni a kedvezmény alsó határát és a kedvezményes árat');
        else if (tp >= h.ar) msgs.push('a kedvezményes ár legyen alacsonyabb az egységárnál');
        else h.lepcso = [[tq, Math.round(tp)]];
      }
      var cs = nv('Csomagméret');
      if (h.armod === 'csomag' && !bad['Csomagméret']) { if (!(cs > 0)) msgs.push('csomagárnál adja meg a csomagméretet'); else h.csomag = cs; }
      var pa = nv('Partnerár (Ft + áfa)');
      if (pa != null && !bad['Partnerár (Ft + áfa)']) {
        if (isNaN(pa) || pa <= 0) msgs.push('a partnerár nem pozitív szám');
        else if (h.armod === 'ingyen' || h.armod === 'megegyezes') msgs.push('ingyenes vagy megegyezéses tételnél nem adható partnerár');
        else if (h.ar > 0 && pa > h.ar) msgs.push('a partnerár ne legyen magasabb a normál árnál');
        else h.partnerAr = Math.round(pa);
      }
      var sv = g('Telephely');
      if (sv) {
        var s = (sites || []).filter(function (x) { return key(x.nev) === key(sv); })[0];
        if (s) h.telephely = s.id; else msgs.push('ismeretlen telephely (' + sv + ')');
      } else if ((sites || []).length === 1) h.telephely = sites[0].id;
      else msgs.push('hiányzik a telephely');
      var ev = g('Elérhető eddig'), ed = parseDate(ev);
      if (ed === null) msgs.push('az elérhetőség dátuma nem értelmezhető (' + ev + '), például ' + A.addDays(30));
      else if (ed && ed < A.today()) msgs.push('az elérhetőség vége múltbeli dátum');
      h.eddig = ed || A.addDays(30);
      var at = key(g('Átvétel'));
      h.atvetel = !at || at === 'szemelyesen' || at === 'szemelyes' ? ['szemelyes'] : /vagy|mindketto|\bes\b/.test(at) ? ['szemelyes', 'szallitas'] : /^szallit/.test(at) ? ['szallitas'] : null;
      if (!h.atvetel) { msgs.push('ismeretlen átvételi mód (' + g('Átvétel') + ')'); h.atvetel = ['szemelyes']; }
      if (h.kat) M.attrsOf(h.kat).forEach(function (d) {
        var v = g(d.label);
        if (!v) return;
        if (d.type === 'num') { var x = parseNum(v); if (M.ambiguousNum(v)) msgs.push(ambMsg(d.label, v)); else if (isNaN(x) || x == null) msgs.push(d.label.toLowerCase() + ' nem szám (' + v + ')'); else h.attr[d.key] = x; }
        else if (d.type === 'date') { var dd = parseDate(v); if (!dd) msgs.push(d.label.toLowerCase() + ' nem dátum (' + v + ')'); else h.attr[d.key] = dd; }
        else if (d.type === 'select') { var o = pick(d.opts, v); if (!o) msgs.push(d.label.toLowerCase() + ' ismeretlen (' + v + '), ezek közül válasszon ' + d.opts.join(', ')); else h.attr[d.key] = o; }
        else h.attr[d.key] = v;
      });
      if (msgs.length) out.errors.push({ line: line, title: h.cim, msgs: msgs });
      else out.items.push(h);
    });
    if (!out.rows) out.errors.push({ line: 0, msgs: ['A fejlécen kívül nincs adatsor a fájlban.'] });
    return out;
  };
})();
