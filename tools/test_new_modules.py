#!/usr/bin/env python3
"""Böngészős teszt a két önálló modulhoz (Alvállalkozók, Anyagpiac).

Fej nélküli Playwright, Chromium és WebKit. Minden futás a forrást (modules/<m>/index.html) és a csomagolt
artifactot (artifact/<m>.html) is helyi fájlként nyitja meg.

  1. Megjelenés: 1440 és 390 px, konzolhiba és oldalhiba 0, vízszintes túlcsordulás nincs, külső kérés nincs.
  2. Funkciók: szűrés, keresés, új elem, szerkesztés, törlés (appon belüli megerősítéssel), újratöltés után
     megmarad, mintaadat-visszaállítás, CSV- és levélexport (letöltés + tartalom + ékezetek), Anyagpiacon
     „elkelt” jelölés. Böngésző-alert, -confirm, -prompt nem jelenhet meg. A letöltés a claude.ai keretben
     (szimulált window.claude) az artifact-shimen át a downloads képességre megy.
  3. Szövegszabályok a felületen: nincs kettőspont, nincs „AI”, nincs a tiltott összetett szó.
  2b. Anyagpiac bővítés (a–j): telephelyek, készlet és foglalás (lejárat a böngésző órájának léptetésével), árlépcső,
     csomagár, megegyezés, kategóriánkénti tulajdonságok (űrlap, részlet, szűrő), ügyletek és bizonylat (.txt, nyomtatás),
     megbízható partnerek, szállítási díj (megye és távolságsáv), CSV-import és -export, áttekintés (a tárolt adatból
     visszaszámolva), kínálatlap (.txt, .html, nyomtatás); régi (v1) és sérült tárolt adat.
  2c. Anyagpiac fényképek: a 30 mintahirdetés képe (ap-img.js, webp data URI, legfeljebb 60 KB) a kártyán, a saját
     hirdetéseken és nagyobban a részletlapon; nem törött, van alt szöveg, külső kérés nincs; csak az azonosító és a
     kategória együttes egyezésére jár kép, máskor a kategória ikonja marad.
  4. Próba-átnevezés: customize.py --name "Mintacég" után a „Konstruo” név sehol nem marad (cím, kis jel,
     modulsáv, levél, saját hirdetés, artifact).

Futtatás (a repó gyökeréből), előbb az artifactok, utána a teszt:
  python3 tools/customize.py --name "Mintacég" --domain pelda.hu --initial M --demo-links demo-links.json
  KONSTRUO_SRC=custom/modules KONSTRUO_BRAND="Mintacég" sh tools/build-all.sh
  python3 -I tools/test_new_modules.py
A teszt env nélkül a ténylegesen megépített artifactból olvassa ki a márkát (az artifact/alvallalkozok.html
<title>-je „<márka> Alvállalkozók”). Ha ez nem Konstruo, és a custom/modules ugyanezzel a márkával készült, a forrás
a custom/modules, egyébként a modules. A KONSTRUO_SRC és a KONSTRUO_BRAND felülírja ezt (például a sima
modules-buildhez: sh tools/build-all.sh, utána KONSTRUO_SRC=modules KONSTRUO_BRAND=Konstruo).
  python3 -I tools/test_new_modules.py --shots <mappa>   # + képek mindkét modulról és egy régi modulról
  python3 -I tools/test_new_modules.py --shots-ap2 <mappa>   # + az Anyagpiac bővítésének minden nézete (anyagpiac2-*.jpg)
Kilépési kód 0, ha minden ellenőrzés átment.
"""
import base64
import json
import math
import os
import re
import shutil
import sys
from datetime import datetime, timedelta
from urllib.parse import quote

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def title_brand(path, suffix='Alvállalkozók'):
    """The brand in a built page's <title> ("<brand> Alvállalkozók"), or None."""
    try:
        with open(path, encoding='utf-8') as fh:
            m = re.search(r'<title>([^<]*)</title>', fh.read(400000))
    except OSError:
        return None
    t = m.group(1).strip() if m else ''
    return t[:-len(suffix)].strip() or None if t.endswith(suffix) else None


# the company name the sample letters carry, and the source the artifacts were built from: by default both
# follow the artifact that is actually built (env variables override)
BRAND = os.environ.get('KONSTRUO_BRAND') or title_brand(os.path.join(ROOT, 'artifact', 'alvallalkozok.html')) or 'Konstruo'
_SRC = os.environ.get('KONSTRUO_SRC') or (
    'custom/modules' if BRAND != 'Konstruo' and title_brand(os.path.join(ROOT, 'custom', 'modules', 'alvallalkozok', 'index.html')) == BRAND
    else 'modules')
SRC = os.path.join(ROOT, _SRC)
MODS = ['alvallalkozok', 'anyagpiac']
MODS_TITLE = {'alvallalkozok': 'Alvállalkozók', 'anyagpiac': 'Anyagpiac'}
FORBIDDEN = re.compile(r'k[ée]zi[ -]?munk', re.I)
RESULTS = []


def url_of(path):
    return 'file://' + quote(path)


def targets(mod):
    return [('forrás', os.path.join(SRC, mod, 'index.html')),
            ('artifact', os.path.join(ROOT, 'artifact', mod + '.html'))]


def check(name, ok, detail=''):
    RESULTS.append((bool(ok), name, detail))
    print(('  ok    ' if ok else '  HIBA  ') + name + (f'  ({detail})' if detail and not ok else ''))
    return ok


class Page:
    """Egy friss böngészőkörnyezet: tiszta localStorage, figyelt konzol, kérések és dialógusok."""

    def __init__(self, browser, url, width, height=900, init=None):
        self.ctx = browser.new_context(viewport={'width': width, 'height': height}, accept_downloads=True)
        if init:
            self.ctx.add_init_script(init)
        self.p = self.ctx.new_page()
        self.errors, self.external, self.dialogs = [], [], []
        self.p.on('console', lambda m: self.errors.append(m.text) if m.type == 'error' else None)
        self.p.on('pageerror', lambda e: self.errors.append('pageerror ' + str(e)))
        self.p.on('request', lambda r: self.external.append(r.url) if not re.match(r'^(file|data|blob|about):', r.url) else None)

        def on_dialog(d):
            self.dialogs.append(d.type)
            d.dismiss()
        self.p.on('dialog', on_dialog)
        self.url = url
        self.p.goto(url)
        self.p.wait_for_selector('.k-rail', timeout=8000)

    def close(self):
        self.ctx.close()

    def go(self, h):
        self.p.evaluate(f"location.hash = '{h}'")
        self.p.wait_for_timeout(150)

    def count(self, sel='#results article'):
        return self.p.locator(sel).count()

    def text(self):
        return self.p.evaluate("""() => [document.querySelector('.app').innerText,
            ...[...document.querySelectorAll('.dlg, .k-pop, .toast')].map(e => e.innerText)].join('\\n')""")

    def download(self, click):
        with self.p.expect_download(timeout=8000) as dl:
            click()
        d = dl.value
        path = d.path()
        return d.suggested_filename, open(path, 'rb').read()

    def reload(self):
        self.p.reload()
        self.p.wait_for_selector('.k-rail', timeout=8000)


def text_rules(pg, where):
    t = pg.text()
    colon = [ln.strip() for ln in t.split('\n') if ':' in ln]
    check(f'{where}: nincs kettőspont a felületi szövegben', not colon, '; '.join(colon[:3]))
    check(f'{where}: nincs tiltott szó', not FORBIDDEN.search(t))
    check(f'{where}: nincs „AI” a felületen', not re.search(r'\bAI\b', t))


AP2_VIEWS = ['#/hirdetes/h01', '#/szerkesztes/h01', '#/erdeklodesek', '#/ugylet/d02', '#/ugylet/d07', '#/foglalas/h01', '#/eladas/h27',
             '#/bizonylat/d10', '#/telephelyek', '#/telephely/tp-budaors', '#/partnerek', '#/partner/pa1', '#/attekintes', '#/beallitasok',
             '#/import', '#/kinalat']


def layout(browser, bname):
    print(f'\n[{bname}] megjelenés')
    for mod in MODS:
        for kind, path in targets(mod):
            for w, h in ((1440, 900), (390, 844)):
                pg = Page(browser, url_of(path), w, h)
                views = ['', '#/uj'] + (['#/partner/p01', '#/nyilvanos/p01', '#/adatok'] if mod == 'alvallalkozok' else ['#/hirdetes/h08', '#/sajat', '#/ingyen'] + AP2_VIEWS)
                over = []
                for v in views:
                    if v:
                        pg.go(v)
                    o = pg.p.evaluate("""() => { const m = document.querySelector('main.main'), w = document.querySelector('.sheet-wrap');
                        return [document.documentElement.scrollWidth - innerWidth, m.scrollWidth - m.clientWidth, w ? w.scrollWidth - w.clientWidth : 0]; }""")
                    if o[0] > 0 or o[1] > 0 or o[2] > 0:
                        over.append(f'{v or "#/"} {o}')
                if mod == 'alvallalkozok':
                    pg.go('#/partnerek')
                    pg.p.click('[data-mode="lista"]')
                    o = pg.p.evaluate('document.documentElement.scrollWidth - innerWidth')
                    if o > 0:
                        over.append(f'lista nézet {o}')
                if w == 390:
                    pg.p.click('.menu-btn')
                    pg.p.wait_for_timeout(300)
                    vis = pg.p.evaluate("getComputedStyle(document.querySelector('aside.side')).visibility")
                    check(f'{mod} {kind} 390: a menügomb kinyitja az oldalsávot', vis == 'visible')
                    pg.p.keyboard.press('Escape')
                tag = f'{mod} {kind} {w}px'
                check(f'{tag}: konzolhiba 0', not pg.errors, '; '.join(pg.errors[:2]))
                check(f'{tag}: vízszintes túlcsordulás nincs', not over, '; '.join(over))
                check(f'{tag}: külső kérés nincs', not pg.external, '; '.join(pg.external[:2]))
                pg.close()


def func_alv(browser, bname, kind, path):
    print(f'\n[{bname}] Alvállalkozók, {kind}: funkciók')
    pg = Page(browser, url_of(path), 1440)
    p = pg.p
    check('24 mintapartner látszik', pg.count() == 24, pg.count())
    text_rules(pg, 'lista')

    p.select_option('#f-szakma', 'Burkolás')
    check('szűrés szakmára (Burkolás → 2)', pg.count() == 2, pg.count())
    p.select_option('#f-szakma', '')
    p.select_option('#f-megye', 'Budapest')
    names = p.locator('#results .stretch').all_inner_texts()
    check('szűrés megyére (Budapest → 4)', len(names) == 4, names)
    p.select_option('#f-megye', '')
    p.select_option('#f-kap', '2het')
    n2 = pg.count()
    check('szűrés szabad kapacitásra (2 héten belül → 15)', n2 == 15, n2)
    p.select_option('#f-kap', '')
    p.fill('#f-q', 'villszer')
    check('keresés (villszer → Példa Villszer Bt.)', p.locator('#results .stretch').all_inner_texts() == ['Példa Villszer Bt.'])
    p.fill('#f-q', 'vizszer')
    check('keresés ékezet nélkül (vizszer → Példa Vízszer Kft.)', p.locator('#results .stretch').all_inner_texts() == ['Példa Vízszer Kft.'])
    p.fill('#f-q', '')
    p.select_option('#f-sort', 'ertekeles')
    first = p.locator('#results .stretch').first.inner_text()
    check('rendezés saját értékelés szerint (első 5 csillagos)', first in ('Minta Bádogos Bt.', 'Minta Burkoló Kft.', 'Minta Festő Kft.', 'Minta Villamos Kft.', 'Példa Homlokzat Kft.', 'Példa Szárazépítő Kft.'), first)
    p.select_option('#f-sort', 'nev')

    # lista nézet
    p.click('[data-mode="lista"]')
    check('lista (táblázat) nézet 24 sorral', p.locator('table.t tbody tr').count() == 24)
    p.click('[data-mode="kartya"]')

    # billentyűzet: Enter a kártya gombján megnyitja a részletlapot
    p.locator('#results .stretch').first.focus()
    p.keyboard.press('Enter')
    p.wait_for_timeout(200)
    check('billentyűzettel megnyílik a részletlap', p.evaluate('location.hash').startswith('#/partner/'))

    # CSV export
    pg.go('#/partnerek')
    name, data = pg.download(lambda: p.click('[data-act="csv"]'))
    txt = data.decode('utf-8-sig')
    lines = [ln for ln in txt.split('\r\n') if ln]
    check('CSV letöltés megtörténik (.csv)', name.endswith('.csv'), name)
    check('CSV: UTF-8 BOM és pontosvessző', data[:3] == b'\xef\xbb\xbf' and lines[0].startswith('Cégnév;Szakma;Megye'), lines[0][:40])
    check('CSV: 24 partner + fejléc', len(lines) == 25, len(lines))
    check('CSV: ékezetek rendben', 'Győr-Moson-Sopron' in txt and 'Hűtő- és klímaszerelői képesítés' in txt and 'Példa Villszer Bt.' in txt)

    # részletlap + ajánlatkérés
    pg.go('#/partner/p01')
    text_rules(pg, 'részletlap')
    p.click('[data-act="ajanlat"]')
    p.wait_for_selector('.dlg #dl-body')
    text_rules(pg, 'ajánlatkérő ablak')
    body = p.input_value('#dl-body')
    check('ajánlatkérő levél kitöltve', 'Tisztelt Partnerünk!' in body and 'Burkolás' in body and BRAND + ' Kft.' in body and 'Horizont Irodaház' in body)
    name, data = pg.download(lambda: p.click('.dlg-acts .btn:has-text(".eml")'))
    eml = data.decode('utf-8')
    subj = re.search(r'Subject: =\?UTF-8\?B\?([^?]+)\?=', eml)
    subj = base64.b64decode(subj.group(1)).decode('utf-8') if subj else ''
    check('.eml letöltés, címzett és tárgy', name.endswith('.eml') and 'To: minta.burkolo@pelda.hu' in eml and subj.startswith('Ajánlatkérés – burkolás'), f'{name} {subj}')
    check('.eml: ékezetes szöveg UTF-8-ban', 'Üdvözlettel' in eml and 'ajánlatukat' in eml)
    name, data = pg.download(lambda: p.click('.dlg-acts .btn:has-text(".txt")'))
    t2 = data.decode('utf-8-sig')
    check('.txt letöltés, ékezetek rendben', name.endswith('.txt') and t2.startswith('Címzett') and 'Ajánlatkérés – burkolás' in t2 and 'Üdvözlettel' in t2)
    p.keyboard.press('Escape')
    check('Esc bezárja az ablakot', p.locator('.dlg').count() == 0)

    # nyilvános adatlap: belső adat nélkül
    pg.go('#/nyilvanos/p01')
    pub = p.locator('.pub').inner_text()
    check('nyilvános adatlap: nincs benne belső megjegyzés és saját értékelés', 'Fugázás' not in pub and 'Saját értékelés' not in pub and 'Minta Burkoló Kft.' in pub)

    # új partner
    pg.go('#/uj')
    p.click('#pform button[type=submit]')
    check('űrlap: kötelező mező hibaüzenete', p.locator('#err-nev').count() == 1 and p.evaluate("document.activeElement.id") == 'i-nev')
    p.fill('#i-nev', 'Teszt Árvíztűrő Kft.')
    p.select_option('#i-szakma', 'Festés')
    p.select_option('#i-megye', 'Tolna')
    p.fill('#i-letszam', '7')
    p.fill('#i-szabadFo', '3')
    p.fill('#i-email', 'teszt@pelda.hu')
    p.check('input[name=jog][value="Munkavédelmi oktatás"]')
    p.fill('#i-munkak', 'Első közös munka\nMásodik közös munka')
    p.click('label[for=r5]')
    p.click('#pform button[type=submit]')
    p.wait_for_timeout(200)
    check('új partner felvéve, részletlap nyílik', p.locator('.d-title').inner_text() == 'Teszt Árvíztűrő Kft.')
    pg.go('#/partnerek')
    check('a listában 25 partner', pg.count() == 25, pg.count())

    # szerkesztés
    p.fill('#f-q', 'Árvíztűrő')
    p.locator('#results .stretch').first.click()
    p.click('[data-go^="szerkesztes/"]')
    p.fill('#i-nev', 'Teszt Tükörfúrógép Kft.')
    p.fill('#i-letszam', '9')
    p.click('#pform button[type=submit]')
    p.wait_for_timeout(200)
    check('szerkesztés mentve', p.locator('.d-title').inner_text() == 'Teszt Tükörfúrógép Kft.' and '9 fő' in p.locator('.detail').inner_text())
    new_hash = p.evaluate('location.hash')

    # törlés egy mintapartnerre, megerősítéssel
    pg.go('#/partner/p02')
    p.click('[data-act="torles"]')
    check('törlés előtt appon belüli megerősítés', p.locator('[role=alertdialog]').count() == 1)
    p.click('.dlg-acts .btn:has-text("Mégse")')
    check('Mégse után a partner megmarad', p.locator('.d-title').inner_text() == 'Példa Villszer Bt.')
    p.click('[data-act="torles"]')
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    p.fill('#f-q', '')  # a keresőmező az előző lépésből kitöltve maradt
    check('mintapartner törölve (24 maradt)', pg.count() == 24, pg.count())

    # újratöltés után megmarad
    pg.reload()
    pg.go('#/partnerek')
    names = p.locator('#results .stretch').all_inner_texts()
    check('újratöltés után megmarad (szerkesztett új partner, törölt mintapartner)', 'Teszt Tükörfúrógép Kft.' in names and 'Példa Villszer Bt.' not in names and len(names) == 24)
    pg.go(new_hash)
    check('újratöltés után a szerkesztett adat is megmaradt', '9 fő' in p.locator('.detail').inner_text())

    # saját partner törlése
    p.click('[data-act="torles"]')
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    p.fill('#f-q', '')
    check('saját partner törölve (23 maradt)', pg.count() == 23, pg.count())

    # mintaadatok visszaállítása
    pg.go('#/adatok')
    p.click('[data-act="reset"]')
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    pg.go('#/partnerek')
    names = p.locator('#results .stretch').all_inner_texts()
    check('mintaadatok visszaállítva (24, Példa Villszer Bt. újra ott)', len(names) == 24 and 'Példa Villszer Bt.' in names)
    pg.reload()
    check('visszaállítás után újratöltve is 24', pg.count() == 24)

    # András R3 (2026-12-10): „-tól/-től” dátumrag, összevont szakma, régi mentett nevek átírása
    tol = p.evaluate("Array.from({length: 31}, (_, i) => KApp.dayTol(i + 1)).join(' ')")
    want = ('1-jétől 2-ától 3-ától 4-étől 5-étől 6-ától 7-étől 8-ától 9-étől 10-étől 11-étől 12-étől 13-ától 14-étől 15-étől '
            '16-ától 17-étől 18-ától 19-étől 20-ától 21-étől 22-étől 23-ától 24-étől 25-étől 26-ától 27-étől 28-ától 29-étől 30-ától 31-étől')
    check('dátumrag a nap sorszámnevéhez igazodik (1-jétől, 2-ától, 4-étől, 21-étől, 30-ától)', tol == want, tol)
    check('fmtDateTol: „2026. december 28-ától”', p.evaluate("KApp.fmtDateTol('2026-12-28')") == '2026. december 28-ától')
    opts = p.locator('#f-szakma option').all_inner_texts()
    check('egy szakma „Gipszkarton és szárazépítés”, külön Gipszkarton és Szárazépítés nincs',
          'Gipszkarton és szárazépítés' in opts and 'Gipszkarton' not in opts and 'Szárazépítés' not in opts and len(opts) == 14, opts)
    p.evaluate("""localStorage.setItem('konstruo-alvallalkozok-v1', JSON.stringify({deleted: [], edited: {p06: Object.assign({}, store_p06())},
        added: [{id: 'u-regi', nev: 'Teszt Régi Szakma Kft.', szakma: 'Szárazépítés', megye: 'Pest', letszam: 3, szabadTol: '', szabadFo: 0,
                 jog: ['Hegesztő minősítés', 'Hegesztői minősítés'], munkak: [], megjegyzes: '', ertekeles: '', utolso: '', kapcsolat: 'Ügyvezető', telefon: '', email: ''}]}))"""
               .replace('store_p06()', "{id: 'p06', nev: 'Példa Gipszkarton Kft.', szakma: 'Gipszkarton', megye: 'Pest', jog: ['Hűtő- és klímaszerelő képesítés']}"))
    pg.reload()
    pg.go('#/partnerek')
    saved = json.loads(p.evaluate("localStorage.getItem('konstruo-alvallalkozok-v1')"))
    reg = saved['added'][0]
    check('régi mentett szakmanevek átírva (Gipszkarton, Szárazépítés → Gipszkarton és szárazépítés)',
          saved['edited']['p06']['szakma'] == 'Gipszkarton és szárazépítés' and reg['szakma'] == 'Gipszkarton és szárazépítés', saved)
    check('régi igazolásnevek átírva, ismétlés nélkül', reg['jog'] == ['Hegesztői minősítés'] and saved['edited']['p06']['jog'] == ['Hűtő- és klímaszerelői képesítés'], saved)
    opts = p.locator('#f-szakma option').all_inner_texts()
    check('átírás után sincs külön Gipszkarton vagy Szárazépítés a szűrőben', 'Gipszkarton' not in opts and 'Szárazépítés' not in opts, opts)
    p.evaluate("localStorage.removeItem('konstruo-alvallalkozok-v1')")
    pg.reload()

    # bemutató (közös réteg) és a modulsáv
    p.click('.k-guide')
    check('a Bemutató ablak megnyílik', p.locator('.k-pop').count() == 1)
    text_rules(pg, 'bemutató ablak')
    p.keyboard.press('Escape')
    check('a modulsávban az Alvállalkozók az aktuális', p.locator('.k-mod[aria-current]').inner_text() == 'Alvállalkozók')

    check('böngésző-alert, -confirm, -prompt nem jelent meg', not pg.dialogs, pg.dialogs)
    check('konzolhiba 0 a funkcióteszt alatt', not pg.errors, '; '.join(pg.errors[:2]))
    pg.close()


def func_ap(browser, bname, kind, path):
    print(f'\n[{bname}] Anyagpiac, {kind}: funkciók')
    pg = Page(browser, url_of(path), 1440)
    p = pg.p
    check('28 aktív hirdetés (2 elkelt rejtve)', pg.count() == 28, pg.count())
    text_rules(pg, 'lista')
    check('a felelősségi sor látszik', 'az átadó és az átvevő felel' in p.locator('.legal').inner_text())
    p.check('#f-elkelt')
    check('elkeltek mutatása (30)', pg.count() == 30, pg.count())
    p.uncheck('#f-elkelt')
    p.select_option('#f-kat', 'kotoanyag')
    check('szűrés kategóriára (zsákos anyag → 3)', pg.count() == 3, pg.count())
    p.select_option('#f-kat', '')
    p.select_option('#f-ar', 'ingyen')
    check('csak ingyenes (6)', pg.count() == 6, pg.count())
    p.select_option('#f-ar', '10000')
    check('ár legfeljebb 10 000 Ft (ingyenesek + 1 tétel → 6)', pg.count() == 6, pg.count())
    p.select_option('#f-ar', '50000')
    check('ár legfeljebb 50 000 Ft (13)', pg.count() == 13, pg.count())
    p.select_option('#f-ar', '')
    p.select_option('#f-megye', 'Győr-Moson-Sopron')
    check('szűrés megyére (Győr-Moson-Sopron → 2)', pg.count() == 2, pg.count())
    p.select_option('#f-megye', '')
    p.fill('#f-q', 'osb')
    check('keresés (osb → 2)', pg.count() == 2, pg.count())
    p.fill('#f-q', 'kozetgyapot')
    check('keresés ékezet nélkül (kozetgyapot → 1)', pg.count() == 1, pg.count())
    p.fill('#f-q', '')
    p.select_option('#f-sort', 'olcso')
    first = p.locator('#results .price, #results .free').first.inner_text()
    check('rendezés: legolcsóbb elöl (ingyenes az első)', first == 'Ingyen elvihető', first)
    p.select_option('#f-sort', 'uj')

    # ingyen nézet a menüből
    p.click('aside .nav-btn[data-go="ingyen"]')
    p.wait_for_timeout(150)
    check('Ingyen elvihető nézet (6)', pg.count() == 6, pg.count())
    p.click('aside .nav-btn[data-go="hirdetesek"]')
    p.wait_for_timeout(150)
    check('vissza a hirdetésekhez (28)', pg.count() == 28, pg.count())

    # érdeklődés
    pg.go('#/hirdetes/h08')
    text_rules(pg, 'hirdetésrészlet')
    p.click('[data-act="erdeklodes"]')
    p.wait_for_selector('.dlg #dl-body')
    text_rules(pg, 'érdeklődő ablak')
    name, data = pg.download(lambda: p.click('.dlg-acts .btn:has-text(".txt")'))
    t = data.decode('utf-8-sig')
    check('érdeklődő üzenet letöltve (.txt), tartalom és ékezetek', name.endswith('.txt') and 'Portlandcement, zsákos' in t and 'pelda.magasepito@pelda.hu' in t and 'Érdeklődnénk' in t and 'Üdvözlettel' in t, name)
    name, data = pg.download(lambda: p.click('.dlg-acts .btn:has-text(".eml")'))
    check('érdeklődő üzenet .eml', name.endswith('.eml') and b'To: pelda.magasepito@pelda.hu' in data and b'X-Unsent: 1' in data)
    p.keyboard.press('Escape')

    # új hirdetés
    pg.go('#/uj')
    p.click('#hform button[type=submit]')
    check('űrlap: kötelező mezők hibaüzenete', p.locator('#err-cim').count() == 1)
    p.fill('#i-cim', 'Teszt hőszigetelő lap ű ő')
    p.select_option('#i-kat', 'szigeteles')
    p.fill('#i-menny', '12')
    p.select_option('#i-egyseg', 'm²')
    p.fill('#i-ar', '2500')
    p.select_option('#i-telephely', 'tp-budaors')
    p.check('input[name=atvetel][value=szallitas]')
    p.click('#hform button[type=submit]')
    p.wait_for_timeout(200)
    check('új hirdetés feladva, részlet nyílik', p.locator('.d-title').inner_text() == 'Teszt hőszigetelő lap ű ő')
    check('összesen ár helyes (12 × 2 500 = 30 000 Ft)', '30 000 Ft' in p.locator('.detail').inner_text())
    pg.go('#/sajat')
    check('Saját hirdetéseim: 8', pg.count('.view article') == 8, pg.count('.view article'))
    pg.go('#/hirdetesek')
    check('a hirdetések között 29', pg.count() == 29, pg.count())

    # szerkesztés
    pg.go('#/sajat')
    p.locator('.view article:has-text("Teszt hőszigetelő") [data-go^="szerkesztes/"]').click()
    p.fill('#i-cim', 'Teszt kőzetgyapot lap')
    p.check('input[name=armod][value=ingyen]')
    p.click('#hform button[type=submit]')
    p.wait_for_timeout(200)
    check('szerkesztés mentve (új cím, ingyen)', p.locator('.d-title').inner_text() == 'Teszt kőzetgyapot lap' and 'Ingyen elvihető' in p.locator('.detail').inner_text())
    edited = p.evaluate('location.hash')

    # elkelt jelölés
    p.click('[data-act="elkelt"]')
    p.wait_for_timeout(150)
    check('elkeltnek jelölve (Elkelt címke, Újra elérhető gomb)', 'Elkelt' in p.locator('.d-head .tags').text_content() and 'Újra elérhető' in p.locator('[data-act="elkelt"]').inner_text())
    pg.go('#/hirdetesek')
    check('az elkelt hirdetés kikerül a listából (28)', pg.count() == 28, pg.count())

    # újratöltés után megmarad
    pg.reload()
    pg.go(edited)
    check('újratöltés után megmaradt a szerkesztés és az elkelt állapot', p.locator('.d-title').inner_text() == 'Teszt kőzetgyapot lap' and 'Elkelt' in p.locator('.d-head .tags').text_content())
    p.click('[data-act="elkelt"]')
    p.wait_for_timeout(150)
    check('újra elérhetővé tehető', 'Elkeltnek jelölöm' in p.locator('[data-act="elkelt"]').inner_text())

    # törlés megerősítéssel
    p.click('[data-act="torles"]')
    check('törlés előtt appon belüli megerősítés', p.locator('[role=alertdialog]').count() == 1)
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    check('hirdetés törölve, Saját hirdetéseim: 7', p.evaluate('location.hash') == '#/sajat' and pg.count('.view article') == 7)

    # mintahirdetés elkeltnek jelölése a saját listában, majd visszaállítás
    p.locator('.view article:has-text("Gipszkarton sarokvédő") [data-act="elkelt"]').click()
    p.wait_for_timeout(150)
    pg.go('#/hirdetesek')
    check('saját mintahirdetés elkelt → 27 aktív', pg.count() == 27, pg.count())
    pg.go('#/sajat')
    p.click('[data-act="reset"]')
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    pg.reload()
    pg.go('#/hirdetesek')
    check('mintaadatok visszaállítva (28 aktív, 7 saját)', pg.count() == 28 and p.locator('[data-cnt="own"]').inner_text() == '7')
    # András R3 (2026-12-10): nettó árak „+ áfa” jelöléssel, a régi CSV-fejléc továbbra is beolvasható
    cols = p.evaluate('APM.CSV_COLS')
    check('CSV-fejléc: az árak „(Ft + áfa)” jelöléssel, „bruttó” nincs', all(c in cols for c in ('Ár (Ft + áfa)', 'Kedvezményes ár (Ft + áfa)', 'Partnerár (Ft + áfa)'))
          and not any('brutt' in c.lower() for c in cols), cols)
    old = p.evaluate("""APM.importCSV('Megnevezés;Kategória;Mennyiség;Egység;Ár módja;Ár (Ft);Partnerár (Ft);Telephely;Lejárati idő\\n'
        + 'Teszt régi fejléc;Kötőanyag;4;zsák;egységár;2000;1800;Teszt telep;2027-03-01', [{id: 'tp-teszt', nev: 'Teszt telep'}])""")
    it = (old.get('items') or [{}])[0]
    check('régi CSV-fejléc (Ár (Ft), Partnerár (Ft), Lejárati idő) is beolvasható', not old['warnings'] and it.get('ar') == 2000 and it.get('partnerAr') == 1800
          and (it.get('attr') or {}).get('lejarat') == '2027-03-01', old)
    pg.go('#/hirdetes/h01')
    d = re.sub(r'Ft\s+/', 'Ft/', re.sub(r'\s+', ' ', norm(p.locator('.detail').inner_text())))
    check('részletlap: ár, összeg, lépcső és partnerár mellett „+ áfa”', '3 900 Ft/m² + áfa' in d and 'Összesen 70 200 Ft + áfa' in d
          and '30 m²-től 3 500 Ft/m² + áfa' in d and 'Megbízható partnereknek 3 300 Ft/m² + áfa' in d, d[:300])

    p.click('.k-guide')
    text_rules(pg, 'bemutató ablak')
    p.keyboard.press('Escape')
    check('a modulsávban az Anyagpiac az aktuális', p.locator('.k-mod[aria-current]').inner_text() == 'Anyagpiac')
    check('böngésző-alert, -confirm, -prompt nem jelent meg', not pg.dialogs, pg.dialogs)
    check('konzolhiba 0 a funkcióteszt alatt', not pg.errors, '; '.join(pg.errors[:2]))
    pg.close()


PRINT_STUB = "window.__printed = 0; window.print = function () { window.__printed++; };"


def norm(t):
    return re.sub(r'[  ]', ' ', t or '')


def fmt_ft(n):
    return f'{n:,}'.replace(',', ' ') + ' Ft'


def ap_state(p):
    return p.evaluate('KAnyagpiac.state()')


def ap_l(p, hid):
    return [h for h in ap_state(p)['listings'] if h['id'] == hid][0]


def ap_deal(p, did):
    return [x for x in ap_state(p)['deals'] if x['id'] == did][0]


def ap_next_receipt(p):
    """A következő bizonylatszám a tárolt adatból (évenként induló sorszám, érvénytelenített számot sem ad ki újra)."""
    year = p.evaluate('KApp.today()')[:4]
    nums = [int(n.split('-')[2]) for x in ap_state(p)['deals'] for n in (x.get('szam'), x.get('szamErvenytelen')) if n and n.startswith(f'ÁB-{year}-')]
    return f'ÁB-{year}-{max(nums + [0]) + 1:03d}'


def ap_live(h, today):
    return not h.get('elkelt') and not h['stock']['soldOut'] and not (h.get('eddig') and h['eddig'] < today)


def ap_value(h):
    """A szabad készlet értéke a teszt saját számításával (egységár lépcsővel, egyben, csomag, ingyen)."""
    q = h['stock']['avail']
    if h['armod'] in ('ingyen', 'megegyezes'):
        return 0
    if h['armod'] == 'egyben':
        return h['ar']
    if h['armod'] == 'csomag':
        return math.ceil(q / h['csomag'] - 1e-9) * h['ar']
    unit = h['ar']
    for t in h.get('lepcso') or []:
        if q >= t[0] and t[1] < unit:
            unit = t[1]
    return round(unit * q)


def func_ap2(browser, bname, kind, path):
    """Az Anyagpiac bővítése (a–j): telephelyek, készlet és foglalás, árlépcső, kategóriánkénti tulajdonságok,
    ügyletek és bizonylat, megbízható partnerek, szállítási díj, CSV-import és -export, áttekintés, kínálatlap.
    Plusz: v1-ről átvett adat, sérült tárolt adat, nyomtatási nézet (window.print csonkolva)."""
    print(f'\n[{bname}] Anyagpiac bővítés, {kind}: funkciók')
    url = url_of(path)
    pg = Page(browser, url, 1440, init=PRINT_STUB)
    p = pg.p
    today = p.evaluate('KApp.today()')
    nf = p.evaluate('APM.nextFriday()')
    own0 = [h for h in ap_state(p)['listings'] if h['sajat']]
    check('7 saját mintahirdetés, mind telephelyhez kötve', len(own0) == 7 and all(h.get('telephely') for h in own0), len(own0))
    summ = lambda: norm(p.locator('#sum').inner_text())

    # ---- a) telephelyek
    pg.go('#/telephelyek')
    check('a) Telephelyek: 4 minta-telephely', pg.count('.view article') == 4, pg.count('.view article'))
    text_rules(pg, 'Telephelyek')
    pg.go('#/telephely/uj')
    p.click('#sform button[type=submit]')
    check('a) új telephely: kötelező mezők hibaüzenete', p.locator('#err-nev').count() == 1 and p.locator('#err-megye').count() == 1 and p.locator('#err-telepules').count() == 1)
    p.fill('#i-nev', 'Teszt raktár Őrbottyán')
    p.select_option('#i-megye', 'Pest')
    p.fill('#i-telepules', 'Őrbottyán')
    p.fill('#i-ido', 'hétköznap 7 és 15 óra között')
    p.click('#sform button[type=submit]')
    p.wait_for_timeout(200)
    check('a) új telephely felvéve (5)', p.evaluate('location.hash') == '#/telephelyek' and pg.count('.view article') == 5)
    new_site = [x for x in ap_state(p)['sites'] if x['nev'] == 'Teszt raktár Őrbottyán'][0]['id']
    pg.go('#/uj')
    check('a) a hirdetési űrlapon az új telephely is választható', p.locator(f'#i-telephely option[value="{new_site}"]').count() == 1)
    p.fill('#i-cim', 'Teszt lépcsős OSB')
    p.select_option('#i-kat', 'lap')
    p.fill('#i-menny', '40')
    p.fill('#i-ar', '1000')
    p.click('#hform button[type=submit]')
    check('a) telephely nélkül nem adható fel hirdetés', p.locator('#err-telephely').count() == 1)
    p.select_option('#i-telephely', new_site)
    p.fill('#i-lepcsoMin', '10')
    p.fill('#i-lepcsoAr', '1200')
    p.click('#hform button[type=submit]')
    check('c) a kedvezményes ár nem lehet nagyobb az egységárnál', p.locator('#err-lepcsoAr').count() == 1)
    p.fill('#i-lepcsoAr', '800')
    p.click('#hform button[type=submit]')
    p.wait_for_timeout(200)
    d = norm(p.locator('.detail').inner_text())
    check('c) árlépcső a részletlapon (10 db-től 800 Ft/db + áfa), a telephely az új raktár', '10 db-től 800 Ft/db + áfa' in d and 'Teszt raktár Őrbottyán' in d, d[:200])
    lid = p.evaluate('location.hash').split('/')[-1]
    pg.go('#/telephelyek')
    p.click(f'[data-act="site-del"][data-id="{new_site}"]')
    p.wait_for_selector('.dlg')
    check('a) hirdetéssel bíró telephely nem törölhető, appon belüli üzenet', 'nem törölhető' in p.locator('.dlg').inner_text())
    p.click('.dlg-acts .btn')
    p.wait_for_timeout(150)
    pg.go(f'#/hirdetes/{lid}')
    p.click('[data-act="torles"]')
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    pg.go('#/telephelyek')
    p.click(f'[data-act="site-del"][data-id="{new_site}"]')
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    check('a) üres telephely megerősítés után törölve (4)', pg.count('.view article') == 4)
    p.click('[data-act="site-ads"][data-id="tp-budaors"]')
    p.wait_for_timeout(200)
    check('a) a telephely hirdetései: Saját hirdetéseim szűrve (Budaörs → 2)', p.evaluate('location.hash') == '#/sajat' and p.input_value('#o-site') == 'tp-budaors' and pg.count('.view article') == 2, pg.count('.view article'))
    p.select_option('#o-site', '')
    p.select_option('#o-state', 'elkelt')
    check('saját hirdetések szűrése állapotra (Elkelt → 1)', pg.count('.view article') == 1, pg.count('.view article'))
    p.select_option('#o-state', '')
    text_rules(pg, 'Saját hirdetéseim')
    pg.go('#/hirdetes/h01')
    d = norm(p.locator('.detail').inner_text())
    check('a) részletlap: telephely, település és átvételi idő', 'Budaörsi telephely' in d and 'Budaörs' in d and 'Átvételi idő' in d)
    text_rules(pg, 'saját hirdetés részlete')

    # ---- b) készlet és foglalás
    st = ap_l(p, 'h01')['stock']
    check('b) h01 készlete a mintából (60 teljes, 12 eladva, 30 foglalva, 18 szabad)', st == {'total': 60, 'sold': 12, 'reserved': 30, 'avail': 18, 'soldOut': False}, st)
    check('b) a részletlapon a szabad mennyiség 18 m²', re.search(r'Szabad\s+18 m²', norm(p.locator('.stock-nums').inner_text())))
    pg.go('#/eladas/h01')
    text_rules(pg, 'eladás űrlap')
    p.fill('#i-vevonev', 'Teszt Vevő Kft.')
    p.fill('#i-menny', '19')
    p.click('#uform button[type=submit]')
    check('b) a szabadnál többet nem lehet eladni', p.locator('#err-menny').count() == 1)
    p.fill('#i-menny', '5')
    p.check('input[name=atv][value=szemelyes]')
    nxt = ap_next_receipt(p)
    p.click('#uform button[type=submit]')
    p.wait_for_timeout(200)
    st = ap_l(p, 'h01')['stock']
    check('b) részleges eladás után a maradék 13 m², eladva 17', st['avail'] == 13 and st['sold'] == 17, st)
    head = p.locator('.d-head').text_content()
    check('b) az eladás átadott ügyletként, bizonylatszámmal', p.evaluate('location.hash').startswith('#/ugylet/') and 'Átadva' in head and nxt in head, head[:120])
    pg.go('#/foglalas/h01')
    check('b) foglalás alapból a következő péntekig', p.input_value('#i-fogl') == nf, p.input_value('#i-fogl') + ' ' + nf)
    p.fill('#i-vevonev', 'Teszt Foglaló Kft.')
    p.fill('#i-menny', '13')
    p.click('#uform button[type=submit]')
    p.wait_for_timeout(200)
    st = ap_l(p, 'h01')['stock']
    check('b) foglalás után szabad 0, foglalva 43, nem elkelt', st['avail'] == 0 and st['reserved'] == 43 and not st['soldOut'], st)
    pg.go('#/hirdetes/h01')
    tags = p.locator('.d-head .tags').text_content()
    check('b) teljesen lefoglalt tétel: Foglalva címke, Elkelt nincs', 'Foglalva' in tags and 'Elkelt' not in tags, tags)
    pg.go('#/hirdetesek')
    check('b) a teljesen lefoglalt tétel a foglalás alatt nincs a piacon (27)', pg.count() == 27 and p.locator('[data-cnt="all"]').inner_text() == '27', pg.count())
    later = datetime.strptime(nf, '%Y-%m-%d') + timedelta(days=2, hours=12)
    p.clock.install(time=later)
    pg.reload()
    # the seed reservation (d02) is relative to "today", so it moves along with the clock; only the test's own 13 m² expires
    st = ap_l(p, 'h01')['stock']
    mine = [x for x in ap_state(p)['deals'] if x['vevo'] == 'Teszt Foglaló Kft.'][0]
    check('b) a foglalás lejárta után a 13 m² magától visszaszabadul (szabad 13, foglalva csak a minta 30)', st['reserved'] == 30 and st['avail'] == 13 and mine['allapot'] == 'foglalva', st)
    pg.go('#/ugylet/' + mine['id'])
    check('b) a lejárt foglalás ügyletén „Lejárt foglalás” és figyelmeztetés', 'Lejárt foglalás' in p.locator('.d-head').text_content() and 'visszakerült a szabad készletbe' in p.locator('.view').inner_text())
    check('konzolhiba 0 (telephely, készlet, foglalás)', not pg.errors, '; '.join(pg.errors[:2]))
    pg.close()

    pg = Page(browser, url, 1440, init=PRINT_STUB)
    p = pg.p
    # ---- d) tulajdonság-szűrő a piacon
    st0 = ap_state(p)
    p.select_option('#f-kat', 'burkolat')
    exp = [h for h in st0['listings'] if h['kat'] == 'burkolat' and ap_live(h, today) and h['attr'].get('szin') == 'szürke']
    p.select_option('#fa-szin', 'szürke')
    check(f'd) szűrés tulajdonságra (burkolólap, szürke → {len(exp)})', exp and pg.count() == len(exp), pg.count())
    check('d) a kategória szűrői közt a felület is ott van', p.locator('#fa-felulet').count() == 1)
    p.select_option('#f-kat', 'kotoanyag')
    check('d) kategóriaváltáskor a tulajdonság-szűrő kiürül', p.locator('#fa-szin').count() == 0 and p.locator('#fa-lejarat').count() == 1)
    lim = (datetime.strptime(today, '%Y-%m-%d') + timedelta(days=60)).strftime('%Y-%m-%d')
    exp = [h for h in st0['listings'] if h['kat'] == 'kotoanyag' and ap_live(h, today) and (h['attr'].get('lejarat') or '') >= lim]
    p.select_option('#fa-lejarat', '60')
    check(f'd) szavatosság szerinti szűrés (legalább 60 napig jó → {len(exp)})', pg.count() == len(exp), pg.count())
    p.select_option('#f-kat', '')
    text_rules(pg, 'szűrt lista')

    # ---- b) automatikus elkelt, lemondás
    pg.go('#/hirdetes/h30')
    check('b) teljesen eladott tétel magától elkelt (h30), a gomb „Elfogyott”', 'Elkelt' in p.locator('.d-head .tags').text_content() and p.locator('[data-act="elkelt"]').is_disabled())
    pg.go('#/eladas/h23')
    p.fill('#i-vevonev', 'Teszt Raklapos Kft.')
    p.fill('#i-menny', '40')
    p.click('#uform button[type=submit]')
    p.wait_for_timeout(200)
    check('b) az utolsó 40 db eladása után a tétel magától elkelt', ap_l(p, 'h23')['stock']['soldOut'] and 'elkeltként' in pg.text())
    pg.go('#/hirdetesek')
    check('b) a magától elkelt tétel kikerül a piacról (27)', pg.count() == 27, pg.count())
    pg.go('#/ugylet/d02')
    p.click('[data-deal="lemond"]')
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    st = ap_l(p, 'h01')['stock']
    check('e) lemondás után a foglalt 30 m² visszakerül (szabad 48)', ap_deal(p, 'd02')['allapot'] == 'lemondva' and st['reserved'] == 0 and st['avail'] == 48, st)
    p.click('[data-deal="ujranyit"]')
    p.wait_for_timeout(150)
    check('e) a lemondott ügylet újranyitható érdeklődésként', ap_deal(p, 'd02')['allapot'] == 'erdeklodes')

    # ---- c) árlépcső, partnerár az ügylet űrlapon
    pg.go('#/eladas/h01')
    p.fill('#i-menny', '10')
    t = summ()
    check('c) egységár 10 m²-re (3 900 Ft, összesen 39 000 Ft)', '3 900 Ft' in t and '39 000 Ft' in t, t)
    p.fill('#i-menny', '30')
    t = summ()
    check('c) mennyiségi kedvezmény 30 m²-től (3 500 Ft, 105 000 Ft)', '3 500 Ft' in t and '105 000 Ft' in t and 'Mennyiségi kedvezmény' in t, t)
    p.select_option('#i-vevo', 'pa1')
    p.fill('#i-menny', '10')
    t = summ()
    check('f) megbízható partner ára (3 300 Ft, 33 000 Ft)', '3 300 Ft' in t and '33 000 Ft + áfa' in t and 'Partnerár' in t, t)
    check('f) partner választásakor az elérhetőségei kitöltődnek', p.input_value('#i-email').endswith('@pelda.hu') and not p.locator('#i-vevonev').is_visible())
    p.select_option('#i-vevo', 'pa4')
    check('f) partnerár nélküli (csak elsőbbséges) partner a normál árat kapja', '39 000 Ft' in summ(), summ())
    # ---- g) szállítási díj
    p.select_option('#i-vevo', '')
    p.check('input[name=atv][value=szallitas]')
    p.select_option('#i-celmegye', 'Budapest')
    t = summ()
    check('g) szállítási díj megyénként (Budapest 12 000 Ft, összesen 51 000 Ft)', '12 000 Ft' in t and '51 000 Ft' in t, t)
    p.select_option('#i-celmegye', 'Zala')
    check('g) távoli megye díja (Zala 40 000 Ft)', '40 000 Ft' in summ(), summ())
    pg.go('#/beallitasok')
    text_rules(pg, 'Beállítások')
    p.fill('[data-megye="Budapest"]', '14000')
    p.fill('[data-megye="Zala"]', '')
    p.fill('#i-ingyenes', '50000')
    p.click('#shipform button[type=submit]')
    p.wait_for_timeout(150)
    pg.reload()
    pg.go('#/beallitasok')
    check('g) a díjak mentve, újratöltés után is megvannak', p.input_value('[data-megye="Budapest"]') == '14000' and p.input_value('[data-megye="Zala"]') == '' and p.input_value('#i-ingyenes') == '50000')
    pg.go('#/eladas/h01')
    p.fill('#i-vevonev', 'Teszt Szállítás Kft.')
    p.fill('#i-menny', '10')
    p.check('input[name=atv][value=szallitas]')
    p.select_option('#i-celmegye', 'Budapest')
    check('g) a beállított díj kerül az összegbe (14 000 Ft)', '14 000 Ft' in summ() and '53 000 Ft' in summ(), summ())
    p.select_option('#i-celmegye', 'Zala')
    check('g) ahová nincs díj, ott „nincs beállítva”', 'nincs beállítva' in summ(), summ())
    p.click('#uform button[type=submit]')
    check('g) díj nélküli megyébe nem rögzíthető szállítás', p.locator('#err-celmegye').count() == 1)
    p.select_option('#i-celmegye', 'Budapest')
    p.fill('#i-menny', '15')
    t = summ()
    check('g) ingyenes szállítás a beállított érték felett (58 500 Ft ≥ 50 000 Ft)', 'Ingyenes szállítás' in t and '58 500 Ft' in t and re.search(r'Szállítási díj\s+0 Ft', t), t)
    pg.go('#/beallitasok')
    p.check('input[name=mod][value=sav]')
    p.fill('#i-ingyenes', '')
    p.click('[data-act="band-add"]')
    km = p.locator('#bands .band').last
    km.locator('[data-km]').fill('200')
    km.locator('[data-fee]').fill('45000')
    p.click('#shipform button[type=submit]')
    p.wait_for_timeout(150)
    check('g) távolságsávok mentve (4 sáv)', ap_state(p)['settings']['szallitas']['savok'] == [[20, 9000], [50, 16000], [100, 28000], [200, 45000]], ap_state(p)['settings']['szallitas'])
    pg.go('#/beallitasok')
    p.check('input[name=mod][value=megye]')
    p.check('input[name=mod][value=sav]')
    p.click('[data-act="band-add"]')
    p.locator('#bands .band').last.locator('[data-km]').fill('300')
    p.check('input[name=mod][value=megye]')
    p.fill('[data-megye="Zala"]', '41000')
    p.click('#shipform button[type=submit]')
    p.wait_for_timeout(150)
    sz = ap_state(p)['settings']['szallitas']
    check('g) megyei módban a rejtett, félig kitöltött sáv nem akasztja meg a mentést', sz['mod'] == 'megye' and sz['megye']['Zala'] == 41000 and len(sz['savok']) == 4, sz['mod'])
    p.check('input[name=mod][value=sav]')
    p.click('#shipform button[type=submit]')
    p.wait_for_timeout(150)
    check('g) sávos módban a félig kitöltött sáv hibaüzenetet ad', p.locator('#bands .err').count() == 1 and ap_state(p)['settings']['szallitas']['mod'] == 'megye')
    p.locator('#bands .band').last.locator('[data-act="band-del"]').click()
    p.click('#shipform button[type=submit]')
    p.wait_for_timeout(150)
    pg.go('#/eladas/h01')
    check('g) sávos módban távolság mező van, megye nincs', p.locator('#i-km').count() == 1 and p.locator('#i-celmegye').count() == 0)
    p.fill('#i-vevonev', 'Teszt Sávos Kft.')
    p.fill('#i-menny', '10')
    p.check('input[name=atv][value=szallitas]')
    p.fill('#i-km', '35')
    t = summ()
    check('g) 35 km a 20–50 km-es sávba esik (16 000 Ft, összesen 55 000 Ft)', '16 000 Ft' in t and '55 000 Ft' in t, t)
    p.fill('#i-km', '150')
    check('g) 150 km az új sávba esik (45 000 Ft)', '45 000 Ft' in summ(), summ())
    p.fill('#i-km', '300')
    p.click('#uform button[type=submit]')
    check('g) a legutolsó sávnál messzebbre nincs díj, hibaüzenet', 'nincs beállítva' in summ() and p.locator('#err-km').count() == 1)
    p.fill('#i-km', '35')
    p.click('#uform button[type=submit]')
    p.wait_for_timeout(200)
    did = p.evaluate('location.hash').split('/')[-1]
    x = ap_deal(p, did)
    check('g) a szállítási díj az ügyletbe kerül (16 000 Ft, összesen 55 000 Ft)', x['szallDij'] == 16000 and x['vegosszeg'] == 55000 and x['osszeg'] == 39000, x)

    # ---- d) c) kategóriánkénti tulajdonságok, csomagár, megegyezés
    pg.go('#/uj')
    p.select_option('#i-kat', 'burkolat')
    check('d) a burkolólap tulajdonságai az űrlapon (méret, szín, gyártási tétel, felület)', all(p.locator(f'#i-a-{k}').count() == 1 for k in ('meret', 'szin', 'tetel', 'felulet')))
    p.select_option('#i-kat', 'gepeszet')
    check('d) kategóriaváltáskor a mezők cserélődnek (átmérő, anyag)', p.locator('#i-a-atmero').count() == 1 and p.locator('#i-a-szin').count() == 0)
    p.select_option('#i-kat', 'terko')
    p.fill('#i-cim', 'Teszt térkő csomagban')
    p.fill('#i-a-meret', '20×20 cm')
    p.fill('#i-a-vastagsag', '8')
    p.fill('#i-a-szin', 'antracit')
    p.fill('#i-menny', '35')
    p.select_option('#i-egyseg', 'm²')
    p.select_option('#i-telephely', 'tp-godollo')
    p.check('input[name=armod][value=csomag]')
    check('c) csomagárnál a csomagméret mező látszik, a lépcső nem', p.locator('#i-csomag').is_visible() and not p.locator('#i-lepcsoMin').is_visible())
    p.fill('#i-ar', '32000')
    p.click('#hform button[type=submit]')
    check('c) csomagár csomagméret nélkül nem menthető', p.locator('#err-csomag').count() == 1)
    p.fill('#i-csomag', '10')
    p.click('#hform button[type=submit]')
    p.wait_for_timeout(200)
    d = norm(p.locator('.detail').inner_text())
    check('d) a részletlapon a kategória tulajdonságai (szín, vastagság)', 'antracit' in d and '8 cm' in d and '20×20 cm' in d, d[:300])
    check('c) csomagár a részletlapon (32 000 Ft/csomag + áfa, 3 csomag és 5 m² arányosan 112 000 Ft + áfa)', '32 000 Ft' in d and '/csomag + áfa' in d and '112 000 Ft + áfa' in d, d[:300])
    tid = p.evaluate('location.hash').split('/')[-1]
    pg.go(f'#/eladas/{tid}')
    p.fill('#i-vevonev', 'Teszt Csomagos Kft.')
    p.fill('#i-menny', '25')
    p.click('#uform button[type=submit]')
    check('c) csomagáras tételből csak egész csomag adható (25 m² hibás)', p.locator('#err-menny').count() == 1 and 'többszörösét' in p.locator('#err-menny').inner_text())
    p.fill('#i-menny', '20')
    t = summ()
    check('c) 20 m² csomagárral 2 csomag, 64 000 Ft, egységár 3 200 Ft', '2 csomag' in t and '64 000 Ft' in t and '3 200 Ft' in t, t)
    p.fill('#i-menny', '35')
    t = summ()
    check('c) a teljes 35 m²: 3 csomag és a maradék 5 m² arányosan (112 000 Ft)', '3 csomag és 5 m² maradék' in t and '112 000 Ft' in t, t)
    pg.go(f'#/szerkesztes/{tid}')
    check('d) szerkesztéskor a tulajdonságok visszatöltődnek', p.input_value('#i-a-szin') == 'antracit' and p.input_value('#i-a-vastagsag') == '8')
    p.check('input[name=armod][value=megegyezes]')
    check('c) megegyezés szerinti árnál az ár mező tiltott', p.locator('#i-ar').is_disabled())
    p.click('#hform button[type=submit]')
    p.wait_for_timeout(200)
    check('c) „Ár megegyezés szerint” a részletlapon', 'Ár megegyezés szerint' in p.locator('.detail').inner_text())
    pg.go(f'#/eladas/{tid}')
    p.fill('#i-vevonev', 'Teszt Alku Kft.')
    p.fill('#i-menny', '10')
    p.click('#uform button[type=submit]')
    check('c) megegyezéses tételnél a megállapodott ár kötelező', p.locator('#err-alkuar').count() == 1)
    p.fill('#i-alkuar', '30000')
    p.click('#uform button[type=submit]')
    p.wait_for_timeout(200)
    x = ap_deal(p, p.evaluate('location.hash').split('/')[-1])
    check('c) a megállapodott ár az ügyletbe kerül (30 000 Ft)', x['osszeg'] == 30000 and x['vegosszeg'] == 30000, x)
    pg.go('#/hirdetes/h21')
    check('c) megegyezés szerinti mintahirdetés a piacon', 'Ár megegyezés szerint' in p.locator('.detail').inner_text())
    pg.go('#/hirdetes/h27')
    check('c) csomagáras mintahirdetés (32 000 Ft/csomag + áfa)', '/csomag + áfa' in p.locator('.detail').inner_text())
    check('konzolhiba 0 (ár, szállítás, tulajdonságok)', not pg.errors, '; '.join(pg.errors[:2]))
    pg.close()

    pg = Page(browser, url, 1440, init=PRINT_STUB)
    p = pg.p
    # ---- e) érdeklődés → foglalva → átadva, bizonylat
    pg.go('#/erdeklodesek')
    check('e) Érdeklődések: 10 mintaügylet', p.locator('#deal-list .deal-row').count() == 10, p.locator('#deal-list .deal-row').count())
    check('e) a fejléc külön mutatja az élő és a lejárt foglalást', p.locator('#subtitle').inner_text() == '2 új érdeklődés, 1 érvényes foglalás, 1 lejárt foglalás', p.locator('#subtitle').inner_text())
    seq = sorted((x['atadva'], x['szam']) for x in ap_state(p)['deals'] if x['allapot'] == 'atadva')
    check('e) a mintabizonylatok száma időrendben nő', [n for _, n in seq] == sorted(n for _, n in seq), seq)
    text_rules(pg, 'Érdeklődések')
    p.click('[data-deal-filter="erdeklodes"]')
    check('e) szűrés állapotra (Érdeklődés → 2)', p.locator('#deal-list .deal-row').count() == 2)
    p.click('[data-deal-filter="atadva"]')
    check('e) szűrés állapotra (Átadva → 5)', p.locator('#deal-list .deal-row').count() == 5)
    p.click('[data-deal-filter=""]')
    pg.go('#/ugylet/d03')
    text_rules(pg, 'ügylet')
    check('e) az ügylet lépései, a jelenlegi az Érdeklődés', p.locator('.steps [aria-current="step"]').inner_text() == 'Érdeklődés')
    p.click('[data-deal="valasz"]')
    p.wait_for_selector('.dlg #dl-body')
    check('e) válaszlevél-tervezet (nem küld semmit)', 'Köszönjük az érdeklődésüket' in p.input_value('#dl-body'))
    text_rules(pg, 'válaszlevél')
    p.keyboard.press('Escape')
    p.wait_for_timeout(150)
    p.click('.d-actions [data-go="ugyletfoglal/d03"]')
    p.wait_for_timeout(150)
    p.click('#uform button[type=submit]')
    p.wait_for_timeout(200)
    x = ap_deal(p, 'd03')
    check('e) érdeklődésből foglalás, a következő péntekig', x['allapot'] == 'foglalva' and x['foglalvaEddig'] == nf and p.locator('.steps [aria-current="step"]').inner_text() == 'Foglalva', x['allapot'])
    p.click('.d-actions [data-go="ugyletatad/d03"]')
    p.wait_for_timeout(150)
    nxt = ap_next_receipt(p)
    p.click('#uform button[type=submit]')
    p.wait_for_timeout(200)
    x = ap_deal(p, 'd03')
    check('e) foglalásból átadás, a következő bizonylatszámmal', x['allapot'] == 'atadva' and x['szam'] == nxt and x['atadva'] == today, (x.get('szam'), nxt))
    check('b) az átadás csökkenti a készletet (h01 szabad 10, eladva 20)', ap_l(p, 'h01')['stock']['avail'] == 10 and ap_l(p, 'h01')['stock']['sold'] == 20, ap_l(p, 'h01')['stock'])
    p.click('.d-actions [data-go="bizonylat/d03"]')
    p.wait_for_timeout(150)
    sheet = norm(p.locator('.sheet').inner_text())
    owner = ap_l(p, 'h01')['hirdeto']
    check('e) nyomtatható bizonylat: szám, átadó, átvevő, tétel, összeg, aláírás', all(s in sheet for s in (x['szam'], owner, 'Példa Lakberendező Kft.', 'Mázas gres padlólap', '8 m²', '31 200 Ft', 'Átvevő aláírása')), sheet[:200])
    text_rules(pg, 'bizonylat')
    p.click('[data-act="print"]')
    check('e) a Nyomtatás gomb a böngésző nyomtatását hívja', p.evaluate('window.__printed') == 1)
    p.emulate_media(media='print')
    vis = p.evaluate("""() => ({ side: getComputedStyle(document.querySelector('aside.side')).display,
        tools: getComputedStyle(document.querySelector('.sheet-tools')).display,
        rail: getComputedStyle(document.querySelector('.k-rail')).display,
        sheet: getComputedStyle(document.querySelector('.sheet')).display })""")
    check('e) nyomtatási nézetben csak a bizonylat látszik', vis['side'] == 'none' and vis['tools'] == 'none' and vis['rail'] == 'none' and vis['sheet'] != 'none', vis)
    p.emulate_media(media='screen')
    name, data = pg.download(lambda: p.click('.sheet-tools [data-deal="bizonylat-txt"]'))
    t = data.decode('utf-8')
    lines = [ln for ln in t.splitlines() if ':' in ln]
    check('e) bizonylat .txt: fájlnév, BOM, tartalom, ékezetek, kettőspont nincs', name == 'bizonylat-' + x['szam'].lower().replace('á', 'a') + '.txt' and t.startswith('﻿') and 'ÁTADÁS-ÁTVÉTELI BIZONYLAT' in t and x['szam'] in t and 'Példa Lakberendező Kft.' in t and '31 200 Ft' in norm(t) and 'nem számla' in t and not lines, name + ' ' + '; '.join(lines[:2]))
    pg.go('#/ugylet/d03')
    p.click('[data-deal="visszavon"]')
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    y = ap_deal(p, 'd03')
    check('e) átadás visszavonható, a bizonylat érvénytelen, a készlet visszaáll', y['allapot'] == 'lemondva' and y['szamErvenytelen'] == x['szam'] and not y['szam'] and ap_l(p, 'h01')['stock']['sold'] == 12 and 'érvénytelen' in p.locator('.view').inner_text(), y)
    nxt = ap_next_receipt(p)
    pg.go('#/eladas/h14')
    check('e) egyben hirdetett tételnél a teljes mennyiség kötött', p.locator('#i-menny').get_attribute('readonly') is not None and p.input_value('#i-menny') == '1')
    p.fill('#i-vevonev', 'Teszt Egyben Kft.')
    p.click('#uform button[type=submit]')
    p.wait_for_timeout(200)
    z = ap_deal(p, p.evaluate('location.hash').split('/')[-1])
    check('e) az érvénytelenített szám nem kerül újra kiosztásra', z['szam'] == nxt and nxt != x['szam'], (z['szam'], nxt, x['szam']))
    check('e) egyben eladásnál az egységár helyén „egyben, a teljes tétel ára”', 'egyben, a teljes tétel ára' in p.locator('.detail').inner_text())
    p.click('.d-actions [data-go^="bizonylat/"]')
    p.wait_for_timeout(150)
    check('e) a bizonylaton is „egyben, a teljes tétel ára” (nem „megegyezés szerint”)', 'egyben, a teljes tétel ára' in p.locator('.sheet').inner_text() and 'megegyezés' not in p.locator('.sheet').inner_text())
    pg.go('#/hirdetes/h29')
    p.click('.d-actions [data-act="elkelt"]')
    p.wait_for_timeout(150)
    pg.go('#/eladas/h29')
    p.fill('#i-vevonev', 'Teszt Elkelt Kft.')
    p.fill('#i-menny', '5')
    p.click('#uform button[type=submit]')
    check('b) elkeltnek jelölt tételre nem rögzíthető újabb átadás', p.locator('#err-menny').count() == 1 and 'elkeltként' in p.locator('#err-menny').inner_text())
    pg.go('#/hirdetes/h29')
    p.click('.d-actions [data-act="elkelt"]')
    p.wait_for_timeout(150)
    pg.go('#/ugylet/d06')
    p.click('[data-deal="lemond"]')
    check('e) lemondás előtt appon belüli megerősítés', p.locator('[role=alertdialog]').count() == 1)
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    check('e) az ügylet lemondva', ap_deal(p, 'd06')['allapot'] == 'lemondva' and 'Lemondva' in p.locator('.d-head').text_content())

    # ---- f) megbízható partnerek
    pg.go('#/partnerek')
    check('f) Partnerek: 5 minta-partner', pg.count('.view article') == 5)
    text_rules(pg, 'Partnerek')
    pg.go('#/partner/uj')
    p.fill('#i-nev', 'Teszt Partner Kft.')
    p.fill('#i-email', 'rossz-cim')
    p.click('#pform button[type=submit]')
    check('f) hibás e-mail címmel nem menthető', p.locator('#err-email').count() == 1)
    p.fill('#i-email', 'teszt.partner@pelda.hu')
    p.click('#pform button[type=submit]')
    p.wait_for_timeout(200)
    check('f) új partner felvéve (6)', p.evaluate('location.hash') == '#/partnerek' and pg.count('.view article') == 6)
    pid = [q for q in ap_state(p)['partners'] if q['nev'] == 'Teszt Partner Kft.'][0]['id']
    pg.go('#/eladas/h20')
    p.select_option('#i-vevo', pid)
    p.fill('#i-menny', '10')
    check('f) az új partner partnerárat kap (h20, 10 × 7 000 Ft = 70 000 Ft)', '70 000 Ft' in summ(), summ())
    pg.go('#/foglalas/h20')
    p.fill('#i-menny', '5')
    p.wait_for_timeout(50)
    check('f) elsőbbség alatt más cég foglalásánál figyelmeztetés', 'fenntartva' in p.locator('#prio').inner_text())
    p.select_option('#i-vevo', 'pa2')
    check('f) elsőbbséges partnernél nincs figyelmeztetés', p.locator('#prio').inner_text().strip() == '')
    pg.go('#/hirdetes/h06')
    check('f) vevőként a piacon a nekünk szóló partnerár látszik (8 200 Ft)', 'Partnerár Önnek 8 200 Ft' in norm(p.locator('.detail').inner_text()))
    pg.go('#/partnerek')
    p.click(f'[data-act="partner-del"][data-id="{pid}"]')
    p.click('.dlg-acts .btn-danger')
    p.wait_for_timeout(200)
    check('f) partner törölve (5)', pg.count('.view article') == 5)

    # ---- h) CSV import és export
    pg.go('#/beallitasok')
    name, data = pg.download(lambda: p.click('[data-act="csv-minta"]'))
    t = data.decode('utf-8')
    rows = [ln for ln in t.splitlines() if ln.strip()]
    check('h) minta CSV: BOM, pontosvessző, fejléc és 3 példasor', name == 'anyagpiac-minta.csv' and t.startswith('﻿') and rows[0].lstrip('﻿').startswith('Megnevezés;Kategória;') and len(rows) == 4, rows[:1])
    n_own = len([h for h in ap_state(p)['listings'] if h['sajat']])
    pg.go('#/import')
    text_rules(pg, 'Tömeges feltöltés')
    p.set_input_files('#imp-file', files=[{'name': 'minta.csv', 'mimeType': 'text/csv', 'buffer': data}])
    p.wait_for_selector('#imp-sum')
    check('h) a mintafájl visszatöltve, 3 sor rendben, 0 hibás', p.locator('#imp-sum').inner_text() == '3 sor rendben, 0 hibás', p.locator('#imp-sum').inner_text())
    text_rules(pg, 'import eredménye')
    p.click('[data-act="imp-save"]')
    p.wait_for_timeout(250)
    own = [h for h in ap_state(p)['listings'] if h['sajat']]
    imp = [h for h in own if h['cim'] == 'Flexibilis csemperagasztó']
    check('h) a 3 sor felkerült a saját hirdetések közé', p.evaluate('location.hash') == '#/sajat' and len(own) == n_own + 3)
    check('h) az importált tétel ára, csomagja, tulajdonságai épek', imp and imp[0]['armod'] == 'csomag' and imp[0]['csomag'] == 5 and imp[0]['attr'].get('tomeg') == 25 and imp[0]['telephely'] == 'tp-kozpont', imp[:1])
    head = rows[0].lstrip('﻿')
    bad = '\n'.join([head,
                     'Teszt jó sor;OSB és lapanyag;;10;db;bontatlan;egységár;1500;;;;;Központi raktár;;személyesen',
                     'Teszt rossz kategória;Tégla;;10;db;;egységár;1500;;;;;Központi raktár;;',
                     'Teszt negatív;OSB és lapanyag;;-5;db;;egységár;1500;;;;;Központi raktár;;',
                     '',
                     'Teszt telephely;OSB és lapanyag;;5;db;;egységár;1500;;;;;Nincs ilyen raktár;;',
                     'Teszt partnerár;OSB és lapanyag;;5;db;;egységár;1500;;;;2000;Központi raktár;;'])
    pg.go('#/import')
    p.fill('#imp-text', bad)
    p.click('[data-act="imp-check"]')
    p.wait_for_selector('#imp-sum')
    errs = p.locator('.err-list').inner_text()
    check('h) hibás sorok: 1 rendben, 4 hibás', p.locator('#imp-sum').inner_text() == '1 sor rendben, 4 hibás', p.locator('#imp-sum').inner_text())
    check('h) olvasható hibaüzenetek a fájl valódi sorszámával (üres sor után is)', all(s in errs for s in ('3. sor', 'Ismeretlen kategória (Tégla)', '4. sor', 'A mennyiség nem pozitív szám (-5)', '6. sor', 'Ismeretlen telephely (Nincs ilyen raktár)', '7. sor', 'A partnerár ne legyen magasabb a normál árnál')), errs[:400])
    text_rules(pg, 'import hibalista')
    p.fill('#imp-text', 'Név;Darab\nValami;3')
    p.click('[data-act="imp-check"]')
    p.wait_for_timeout(150)
    check('h) hiányzó oszlopoknál a fejléc hibája', 'Fejléc' in p.locator('.err-list').inner_text() and 'hiányzik' in p.locator('.err-list').inner_text())
    # 2026-12-10 review: az „1.200” nem olvasható csendben 1200-nak (tonnánál 1,2 is lehet). Szabály: a tizedesjel
    # a vessző, az ezres tagolás szóköz, vagy pont, ha egyértelmű (1.200.000, 1.200,5); az egyetlen pont + három
    # számjegy kétféleképpen érthető, a sor hibát kap, soronként egy érthető üzenettel.
    nums = '\n'.join([head,
                      'Teszt szóközös ezres;OSB és lapanyag;;1 200;db;;egységár;1500;;;;;Központi raktár;;',
                      'Teszt egyértelmű pontos ár;OSB és lapanyag;;10;db;;egyben;1.200.000;;;;;Központi raktár;;',
                      'Teszt pont és vessző;OSB és lapanyag;;1.200,5;db;;egységár;1500;;;;;Központi raktár;;',
                      'Teszt tizedespont;OSB és lapanyag;;1.5;db;;egységár;1500;;;;;Központi raktár;;',
                      'Teszt kétértelmű mennyiség;OSB és lapanyag;;1.200;db;;egységár;1500;;;;;Központi raktár;;',
                      'Teszt kétértelmű ár;OSB és lapanyag;;10;db;;egységár;2.500;;;;;Központi raktár;;',
                      'Teszt kétértelmű partnerár;OSB és lapanyag;;10;db;;egységár;3000;;;;1.500;Központi raktár;;'])
    p.fill('#imp-text', nums)
    p.click('[data-act="imp-check"]')
    p.wait_for_selector('#imp-sum')
    errs = norm(p.locator('.err-list').inner_text())
    imp_ok = p.evaluate("[...document.querySelectorAll('.mini-t tbody tr')].map(r => r.cells[0].innerText + '|' + r.cells[2].innerText)")
    check('h) számok: 4 egyértelmű sor rendben, 3 kétértelmű hibás', p.locator('#imp-sum').inner_text() == '4 sor rendben, 3 hibás', p.locator('#imp-sum').inner_text())
    check('h) számok: 1 200 → 1200, 1.200,5 → 1200,5, 1.5 → 1,5', any(r.startswith('Teszt szóközös ezres|1 200') for r in [norm(x) for x in imp_ok]) and
          any(r.startswith('Teszt pont és vessző|1 200,5') for r in [norm(x) for x in imp_ok]) and any(r.startswith('Teszt tizedespont|1,5') for r in [norm(x) for x in imp_ok]), imp_ok)
    check('h) számok: kétértelmű mennyiség soronként érthető üzenettel (6. sor)',
          '6. sor, Teszt kétértelmű mennyiség' in errs and 'Kétféleképpen érthető szám a Mennyiség oszlopban (1.200), ez lehet 1200 vagy 1,2' in errs and
          'Írja ezres tagolás nélkül vagy szóközzel (1200), a tizedesjegyeket pedig vesszővel válassza el (1,2)' in errs, errs[:500])
    check('h) számok: kétértelmű ár és partnerár (7. és 8. sor), mellékhiba nélkül',
          '7. sor' in errs and 'az Ár (Ft + áfa) oszlopban (2.500), ez lehet 2500 vagy 2,5' in errs and '8. sor' in errs and 'a Partnerár (Ft + áfa) oszlopban (1.500)' in errs and
          'nem pozitív szám' not in errs and 'hiányzik' not in errs and 'ne legyen magasabb' not in errs, errs[:600])
    cols = head.split(';')
    vrow = dict(zip(['Megnevezés', 'Kategória', 'Mennyiség', 'Egység', 'Ár módja', 'Ár (Ft)', 'Telephely', 'Vastagság'],
                    ['Teszt kétértelmű vastagság', 'OSB és lapanyag', '10', 'db', 'egységár', '1500', 'Központi raktár', '1.200']))
    p.fill('#imp-text', '\n'.join([head, ';'.join(vrow.get(c, '') for c in cols)]))
    p.click('[data-act="imp-check"]')
    p.wait_for_selector('#imp-sum')
    errs = norm(p.locator('.err-list').inner_text())
    check('h) számok: a kategória számos tulajdonsága is (Vastagság 1.200)', p.locator('#imp-sum').inner_text() == '0 sor rendben, 1 hibás' and 'a Vastagság oszlopban (1.200)' in errs, errs[:300])
    text_rules(pg, 'import számhibák')
    pg.go('#/sajat')
    name, data = pg.download(lambda: p.click('[data-act="csv-hirdetes"]'))
    t = data.decode('utf-8')
    rows = [ln for ln in t.splitlines() if ln.strip()]
    check('h) hirdetés-export: BOM, pontosvessző, ékezetek, minden saját hirdetés', name.startswith('anyagpiac-hirdetesek-') and t.startswith('﻿') and 'Eladva;Foglalva;Elérhető' in rows[0] and 'Mázas gres padlólap' in t and len(rows) - 1 == len(own), f'{name} {len(rows)}')
    pg.go('#/import')
    p.fill('#imp-text', t)
    p.click('[data-act="imp-check"]')
    p.wait_for_selector('#imp-sum')
    check('h) az export visszatölthető (minden sor rendben)', p.locator('#imp-sum').inner_text() == f'{len(own)} sor rendben, 0 hibás', p.locator('#imp-sum').inner_text())
    pg.go('#/erdeklodesek')
    name, data = pg.download(lambda: p.click('[data-act="csv-ugylet"]'))
    t = data.decode('utf-8')
    rows = [ln for ln in t.splitlines() if ln.strip()]
    deals = ap_state(p)['deals']
    check('h) ügylet-export: BOM, pontosvessző, bizonylatszám, minden ügylet', name.startswith('anyagpiac-ugyletek-') and t.startswith('﻿') and rows[0].lstrip('﻿').startswith('Bizonylatszám;Állapot;') and ap_deal(p, 'd01')['szam'] in t and 'Példa Felújító Bt.' in t and len(rows) - 1 == len(deals), f'{name} {len(rows)}')
    check('h) az exportban a számok sima számok (Excelben számként jönnek be)', ';12;m²;3900;46800;0;46800;' in t and '\u00a0' not in t and '\u202f' not in t)
    check('konzolhiba 0 (ügyletek, partnerek, CSV)', not pg.errors, '; '.join(pg.errors[:2]))
    check('böngésző-alert, -confirm, -prompt nem jelent meg', not pg.dialogs, pg.dialogs)
    check('külső kérés nincs (semmi nem megy el)', not pg.external, pg.external[:2])
    pg.close()

    pg = Page(browser, url, 1440, init=PRINT_STUB)
    p = pg.p
    # ---- i) áttekintés: a mintaadatból kézzel számolt és a tárolt adatból visszaszámolt értékek
    def overview_ok(label, fixed=None, texts=()):
        st = ap_state(p)
        done = [x for x in st['deals'] if x['allapot'] == 'atadva']
        money = sum(x['osszeg'] or 0 for x in done)
        ship = sum(x['szallDij'] or 0 for x in done)
        own_live = [h for h in st['listings'] if h['sajat'] and ap_live(h, today)]
        val = sum(ap_value(h) for h in own_live)
        res = [x for x in st['deals'] if x['allapot'] == 'foglalva' and (x.get('foglalvaEddig') or '') >= today]
        opn = [x for x in st['deals'] if x['allapot'] == 'erdeklodes']
        tiles = {k: norm(p.locator(f'[data-stat="{k}"]').inner_text()) for k in ('atadas', 'penz', 'ujra', 'keszlet')}
        ok = f'{len(done)} átadás' in tiles['atadas'] and fmt_ft(money) in tiles['penz'] and fmt_ft(money + ship) in tiles['penz'] and \
            fmt_ft(val) in tiles['keszlet'] and f'{len(own_live)} aktív tétel, {len(res)} érvényes foglalás, {len(opn)} új érdeklődés' in tiles['keszlet']
        check(f'i) áttekintés {label}: a csempék a tárolt adatból visszaszámolhatók', ok, tiles)
        if fixed:
            check(f'i) áttekintés {label}: a kézzel számolt értékek', (len(done), money, ship, val, len(own_live), len(res), len(opn)) == fixed and
                  all(s in tiles[k] for k, s in texts), ((len(done), money, ship, val, len(own_live), len(res), len(opn)), tiles))
    pg.go('#/attekintes')
    text_rules(pg, 'Áttekintés')
    overview_ok('a mintaadattal', (5, 111600, 12000, 340200, 6, 1, 2), (('atadas', '36 m², 60 db'), ('ujra', '5 tétel'), ('ujra', '2 ingyen')))
    st0 = ap_state(p)
    by_id = {h['id']: h for h in st0['listings']}
    paid_kats = {by_id[x['hirdetes']]['kat'] for x in st0['deals'] if x['allapot'] == 'atadva' and (x['osszeg'] or 0) > 0 and x['hirdetes'] in by_id}
    # egy sáv minden olyan kategóriának, ahonnan pénz jött vissza (az ingyenes átadás nem ad sávot)
    check('i) kategóriánkénti és telephelyenkénti bontás', len(paid_kats) >= 2 and p.locator('.bars li').count() == len(paid_kats) and p.locator('.mini-t tbody tr').count() == 4,
          (p.locator('.bars li').count(), len(paid_kats)))
    # 2026-12-10 review: ingyen elvitt tétel „Ingyen”, nem „0 Ft”; az áttekintés sávjai között nincs 0 Ft-os
    st = ap_state(p)
    free_done = [x for x in st['deals'] if x['allapot'] == 'atadva' and x['vegosszeg'] == 0]
    bars = [norm(t) for t in p.locator('.bars li .bv').all_inner_texts()]
    check('i) a kategóriasávok között nincs 0 Ft-os', bars and all(b != '0 Ft' for b in bars), bars)
    recent = [norm(t) for t in p.locator('section[aria-labelledby="o-last"] .amt').all_inner_texts()]
    check('i) a legutóbbi átadások között az ingyenes „Ingyen”, nem „0 Ft”', free_done and any(t.startswith('Ingyen') for t in recent) and not any(t.startswith('0 Ft') for t in recent), recent)
    pg.go('#/erdeklodesek')
    amts = [norm(t) for t in p.locator('#deal-list .amt').all_inner_texts()]
    n_zero = len([x for x in st['deals'] if x['vegosszeg'] == 0])
    check('i) ügyletlista: ingyenes ügylet „Ingyen”, sehol „0 Ft”', n_zero and len([t for t in amts if t.startswith('Ingyen')]) == n_zero and not any(t.startswith('0 Ft') for t in amts), amts)
    pg.go('#/ugylet/' + free_done[0]['id'])
    dt = norm(p.locator('.detail').inner_text())
    check('i) ingyenes ügylet részlete: anyag ára és összesen „Ingyen”', re.search(r'Anyag ára\s+Ingyen', dt) and re.search(r'Összesen\s+Ingyen', dt), dt[:200])
    text_rules(pg, 'ingyenes ügylet')
    pg.go('#/attekintes')
    pg.go('#/eladas/h20')
    p.fill('#i-vevonev', 'Teszt Áttekintés Kft.')
    p.fill('#i-menny', '10')
    p.click('#uform button[type=submit]')
    p.wait_for_timeout(200)
    pg.go('#/attekintes')
    overview_ok('egy új eladás után', (6, 189600, 12000, 262200, 6, 1, 2), (('atadas', '36 m², 60 db, 10 tábla'), ('ujra', '6 tétel')))

    # ---- j) kínálatlap
    pg.go('#/kinalat')
    text_rules(pg, 'Kínálatlap')
    st = ap_state(p)
    names = [h['cim'] for h in st['listings'] if h['sajat'] and ap_live(h, today) and h['stock']['avail'] > 0]
    sheet = norm(p.locator('#kin-sheet').inner_text())
    check(f'j) kínálatlap: mind a {len(names)} szabad saját tétel rajta, az elkelt nem', all(n in sheet for n in names) and 'Fagyálló terrakotta padlólap' not in sheet, names)
    check('j) normál árak partnerár nélkül (3 900 Ft, nincs 3 300 Ft)', '3 900 Ft' in sheet and '3 300 Ft' not in sheet)
    p.check('#k-pa')
    sheet = norm(p.locator('#kin-sheet').inner_text())
    check('j) partnerárakkal (3 300 Ft)', '3 300 Ft' in sheet)
    p.select_option('#k-site', 'tp-budaors')
    sheet = norm(p.locator('#kin-sheet').inner_text())
    check('j) telephelyre szűrve (Budaörs, 2 tétel)', 'Mázas gres padlólap' in sheet and 'EUR-raklap' in sheet and 'Hegesztett betonacélháló' not in sheet)
    name, data = pg.download(lambda: p.click('[data-act="kin-txt"]'))
    t = data.decode('utf-8')
    lines = [ln for ln in t.splitlines() if ':' in ln]
    check('j) kínálatlap .txt: fájlnév, BOM, tételek, ékezetek, kettőspont nincs', re.match(r'^kinalat-[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.txt$', name) and t.startswith('﻿') and 'Mázas gres padlólap' in t and 'EUR-raklap' in t and '3 300 Ft' in norm(t) and not lines, name + ' ' + '; '.join(lines[:2]))
    name, data = pg.download(lambda: p.click('[data-act="kin-html"]'))
    t = data.decode('utf-8')
    check('j) kínálatlap .html: önálló lap, szkript nélkül', name.endswith('.html') and t.lower().startswith('<!doctype html') and 'Mázas gres padlólap' in t and '<script' not in t.lower() and 'http' not in t, name)
    p.click('[data-act="print"]')
    check('j) a kínálatlap nyomtatható', p.evaluate('window.__printed') == 1)
    check('konzolhiba 0 (áttekintés, kínálatlap)', not pg.errors, '; '.join(pg.errors[:2]))
    pg.close()

    # ---- régi adat: v1-ről átvétel, sérült tárolt adat
    v1 = ("if (!localStorage.getItem('konstruo-anyagpiac-v2')) localStorage.setItem('konstruo-anyagpiac-v1', JSON.stringify({"
          "edited: {h05: {cim: 'Régi változatban szerkesztett cím'}}, deleted: ['h08'], added: [{id: 's-regi', cim: 'Régi saját hirdetés', kat: 'lap',"
          "leiras: '12 mm', menny: 4, egyseg: 'db', allapot: 'bontatlan', armod: 'egyseg', ar: 1000, megye: 'Zala', telepules: 'Keszthely',"
          "atvetel: ['szemelyes'], eddig: '2099-01-01', sajat: true, feladva: '2026-01-01', hirdeto: 'Régi Kft.', szerep: 'Projektvezető', telefon: '', email: ''}]}));")
    pg = Page(browser, url, 1440, init=v1)
    p = pg.p
    st = ap_state(p)
    ids = {h['id']: h for h in st['listings']}
    check('v1 adat átvéve: szerkesztés, törlés és saját hirdetés megmaradt', ids.get('h05', {}).get('cim') == 'Régi változatban szerkesztett cím' and 'h08' not in ids and 's-regi' in ids and len(st['deals']) == 10)
    pg.go('#/sajat')
    check('v1 saját hirdetés telephely nélkül is megjelenik', 'Telephely nélkül' in p.locator('.view').inner_text())
    pg.go('#/szerkesztes/s-regi')
    p.click('#hform button[type=submit]')
    check('v1 hirdetés szerkesztésekor telephelyet kér', p.locator('#err-telephely').count() == 1)
    pg.reload()
    check('újratöltés után sem ismétlődik az átvétel', len([h for h in ap_state(p)['listings'] if h['id'] == 's-regi']) == 1)
    check('konzolhiba 0 (v1 adattal)', not pg.errors, '; '.join(pg.errors[:2]))
    pg.close()
    bad = ("localStorage.setItem('konstruo-anyagpiac-v2', '{sérült'); localStorage.setItem('konstruo-anyagpiac-v2-ugylet', 'null');"
           "localStorage.setItem('konstruo-anyagpiac-v2-telephely', JSON.stringify({edited: [], deleted: {}, added: 'x'}));"
           "localStorage.setItem('konstruo-anyagpiac-v2-partner', JSON.stringify({edited: {pa1: 'x', pa2: {nev: 'Javított Partner Kft.'}}, deleted: [3], added: [null, {id: 'pa9', nev: 'Pótolt Partner Kft.'}]}));"
           "localStorage.setItem('konstruo-anyagpiac-v2-beallitas', JSON.stringify({szallitas: {mod: 'x', savok: 'x', megye: [1], ingyenesFelett: -5}}));")
    pg = Page(browser, url, 1440, init=bad)
    p = pg.p
    check('sérült tárolt adattal is elindul (28 aktív hirdetés)', pg.count() == 28, pg.count())
    pg.go('#/attekintes')
    check('sérült beállítással az alap szállítási díjak élnek', ap_state(p)['settings']['szallitas']['megye']['Budapest'] == 12000)
    st = ap_state(p)
    check('rossz szerkezetű tárolt adat: a használható rész megmarad, a többi helyén minta', len(st['sites']) == 4 and
          [q['nev'] for q in st['partners'] if q['id'] == 'pa2'] == ['Javított Partner Kft.'] and any(q['id'] == 'pa9' for q in st['partners']))
    pg.go('#/beallitasok')
    check('rossz szerkezetű beállítással is megnyílik a Beállítások (alap sávokkal)', p.locator('#shipform').count() == 1 and p.locator('#bands .band').count() == 3)
    pg.go('#/telephelyek')
    check('rossz szerkezetű telephely-adattal a 4 minta-telephely látszik', pg.count('.view article') == 4)
    check('konzolhiba 0 (sérült tárolt adattal)', not pg.errors, '; '.join(pg.errors[:2]))
    pg.close()


CLAUDE_STUB = """window.__saved = [];
window.claude = { use: function (name) {
  if (name !== 'downloads') return Promise.reject(new Error('nincs'));
  return Promise.resolve({ save: function (o) { return o.data.text().then(function (t) { window.__saved.push({ name: o.filename, text: t }); }); } });
} };"""


def claude_frame(browser, bname):
    """A claude.ai keretet utánozza: ott a letöltést az artifact-shim a downloads képességre irányítja."""
    print(f'\n[{bname}] letöltés claude.ai keretben (szimulált window.claude)')
    for mod, h, sel in (('alvallalkozok', '#/partnerek', '[data-act="csv"]'), ('anyagpiac', '#/hirdetes/h08', '[data-act="erdeklodes"]')):
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900})
        ctx.add_init_script(CLAUDE_STUB)
        p = ctx.new_page()
        errs = []
        p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto(url_of(os.path.join(ROOT, 'artifact', mod + '.html')))
        p.wait_for_selector('.k-rail')
        p.evaluate(f"location.hash = '{h}'")
        p.wait_for_timeout(150)
        p.click(sel)
        if mod == 'anyagpiac':
            p.click('.dlg-acts .btn:has-text(".eml")')
        p.wait_for_timeout(500)
        saved = p.evaluate('window.__saved')
        ok = len(saved) == 1 and (saved[0]['name'].endswith('.csv') if mod == 'alvallalkozok' else saved[0]['name'].endswith('.eml'))
        ok = ok and ('Példa Villszer Bt.' in saved[0]['text'] if mod == 'alvallalkozok' else 'Érdeklődnénk' in saved[0]['text'])
        check(f'{mod}: a letöltés a downloads képességen megy, a tartalom ép', ok and not errs, str(saved)[:120] + ' ' + '; '.join(errs))
        ctx.close()


def source_rules():
    print('\nforrásfájlok')
    for mod in MODS:
        for dp, _, fns in os.walk(os.path.join(SRC, mod)):
            for fn in fns:
                if fn.endswith(('.js', '.html', '.css')):
                    s = open(os.path.join(dp, fn), encoding='utf-8').read()
                    check(f'{mod}/{os.path.relpath(os.path.join(dp, fn), os.path.join(SRC, mod))}: nincs tiltott szó', not FORBIDDEN.search(s))
                    check(f'{mod}/{fn}: nincs külső URL betöltés', not re.search(r'(?:src|href)=["\']https?://|@import|url\(["\']?https?://', s))


def shots(browser, out):
    os.makedirs(out, exist_ok=True)
    plan = [('alvallalkozok', 'alvallalkozok', '', 'fo'), ('alvallalkozok', 'alvallalkozok', '#/partner/p01', 'reszlet'),
            ('alvallalkozok', 'alvallalkozok', '#/nyilvanos/p03', 'nyilvanos'),
            ('anyagpiac', 'anyagpiac', '', 'fo'), ('anyagpiac', 'anyagpiac', '#/hirdetes/h08', 'reszlet'),
            ('anyagpiac', 'anyagpiac', '#/sajat', 'sajat')]
    for mod, short, h, name in plan:
        for w, hh in ((1440, 900), (390, 844)):
            pg = Page(browser, url_of(os.path.join(ROOT, 'artifact', mod + '.html')), w, hh)
            if h:
                pg.go(h)
            pg.p.wait_for_timeout(1900)  # a modulsáv belépő mozgása lefut
            pg.p.screenshot(path=os.path.join(out, f'uj-modul-{short}-{name}-{w}.jpg'), type='jpeg', quality=82)
            pg.close()
    pg = Page(browser, url_of(os.path.join(ROOT, 'artifact', 'alvallalkozok.html')), 1440, 900)
    pg.go('#/partner/p01')
    pg.p.click('[data-act="ajanlat"]')
    pg.p.wait_for_timeout(400)
    pg.p.screenshot(path=os.path.join(out, 'uj-modul-alvallalkozok-ajanlatkeres-1440.jpg'), type='jpeg', quality=82)
    pg.close()
    for w, hh in ((1440, 900), (390, 844)):
        ctx = browser.new_context(viewport={'width': w, 'height': hh})
        p = ctx.new_page()
        p.goto(url_of(os.path.join(ROOT, 'artifact', 'artukor.html')))
        p.wait_for_timeout(2200)
        p.screenshot(path=os.path.join(out, f'uj-modul-osszehasonlitas-artukor-{w}.jpg'), type='jpeg', quality=82)
        ctx.close()
    print(f'\nképek: {out}')


def shots_ap2(browser, out):
    """Az Anyagpiac bővítésének minden új nézete a csomagolt artifactból, 1440 és 390 px: anyagpiac2-<nézet>-<szélesség>.jpg"""
    os.makedirs(out, exist_ok=True)
    plan = [('piac', ''), ('reszlet', '#/hirdetes/h01'), ('sajat', '#/sajat'), ('uj', '#/uj'), ('erdeklodesek', '#/erdeklodesek'),
            ('ugylet', '#/ugylet/d02'), ('foglalas', '#/foglalas/h01'), ('bizonylat', '#/bizonylat/d10'), ('telephelyek', '#/telephelyek'),
            ('partnerek', '#/partnerek'), ('attekintes', '#/attekintes'), ('beallitasok', '#/beallitasok'), ('import', '#/import'),
            ('kinalat', '#/kinalat')]
    sample_bad = 'Megnevezés;Kategória;Mennyiség;Egység;Ár módja;Ár (Ft);Telephely\nTeszt jó sor;OSB és lapanyag;10;db;egységár;1500;Központi raktár\nTeszt rossz sor;Tégla;-5;db;egységár;1500;Nincs ilyen raktár'
    for name, h in plan:
        for w, hh in ((1440, 900), (390, 844)):
            pg = Page(browser, url_of(os.path.join(ROOT, 'artifact', 'anyagpiac.html')), w, hh)
            if h:
                pg.go(h)
            if name == 'import':
                pg.p.fill('#imp-text', sample_bad)
                pg.p.click('[data-act="imp-check"]')
                pg.p.evaluate('window.scrollTo(0, 0)')
            pg.p.wait_for_timeout(1900)  # a modulsáv belépő mozgása lefut
            pg.p.screenshot(path=os.path.join(out, f'anyagpiac2-{name}-{w}.jpg'), type='jpeg', quality=82)
            pg.close()
    print(f'\nképek: {out}')


AP_IMG_JS = """() => [...document.querySelectorAll('#view img')].map(i => {
    const c = i.closest('article, figure');  // layout size (offset*): the hover zoom must not count
    return { id: c && c.querySelector('[data-open]') ? c.querySelector('[data-open]').getAttribute('data-open') : '',
      src: i.getAttribute('src') || '', alt: i.getAttribute('alt') || '', ok: i.complete && i.naturalWidth > 0, nw: i.naturalWidth,
      w: i.offsetWidth, h: i.offsetHeight, cw: c ? c.offsetWidth : i.offsetWidth, fig: i.closest('figure') ? 1 : 0 };
})"""


def ap_img_source():
    """ap-img.js: 30 kép, mind webp, 800 px széles, legfeljebb 60 KB, kategóriája egyezik a mintahirdetésével."""
    print('\nAnyagpiac fényképek: ap-img.js')
    js = open(os.path.join(SRC, 'anyagpiac', 'ap-img.js'), encoding='utf-8').read()
    rows = re.findall(r"(h\d\d): \['([a-z]+)', '([^']*)', 'data:image/webp;base64,([A-Za-z0-9+/=]+)'\]", js)
    check('ap-img.js: 30 kép (h01–h30)', [r[0] for r in rows] == ['h%02d' % i for i in range(1, 31)], [r[0] for r in rows])
    seed = open(os.path.join(SRC, 'anyagpiac', 'ap-model.js'), encoding='utf-8').read()
    seed = seed[seed.index('var SEED = ['):seed.index('M.seedListings')]
    kats = re.findall(r"^    \['[^']+', '([a-z]+)',", seed, re.M)
    check('ap-img.js: minden kép kategóriája egyezik a mintahirdetésével', len(kats) == 30 and [r[1] for r in rows] == kats)
    bad, sizes = [], []
    for hid, _, alt, b64 in rows:
        b = base64.b64decode(b64)
        w = (int.from_bytes(b[24:27], 'little') + 1 if b[12:16] == b'VP8X' else
             int.from_bytes(b[26:28], 'little') & 0x3fff if b[12:16] == b'VP8 ' else 0)
        sizes.append(len(b))
        if not (b[:4] == b'RIFF' and b[8:12] == b'WEBP' and w == 800 and len(b) <= 60 * 1024):
            bad.append(f'{hid} {len(b)} B, {w} px')
        if len(alt) < 25 or ':' in alt or FORBIDDEN.search(alt) or re.search(r'\bAI\b', alt):
            bad.append(f'{hid} alt')
    check('ap-img.js: webp, 800 px széles, legfeljebb 60 KB, magyar alt szöveg (nincs kettőspont)', not bad and sizes, '; '.join(bad[:4]))
    check('ap-img.js: mind a 30 kép különböző', len({r[3] for r in rows}) == 30)


def func_ap_img(browser, bname, kind, path):
    print(f'\n[{bname}] Anyagpiac, {kind}: fényképek')
    for w, hgt in ((1440, 900), (390, 844)):
        tag = f'fényképek {kind} {w}px'
        pg = Page(browser, url_of(path), w, hgt)
        p = pg.p
        p.check('#f-elkelt')
        p.wait_for_timeout(150)
        for i in range(p.locator('#results img').count()):
            p.locator('#results img').nth(i).scroll_into_view_if_needed()
        p.wait_for_timeout(200)
        imgs = p.evaluate(AP_IMG_JS)
        cards = p.evaluate("""() => [...document.querySelectorAll('#results article')].map(a => ({
            id: a.querySelector('[data-open]').getAttribute('data-open'), img: a.querySelectorAll('img').length, ico: a.querySelectorAll('.ad-ico').length }))""")
        check(f'{tag}: a lista mind a 30 mintahirdetésén fénykép van, ikon nélkül',
              len(cards) == 30 and all(c['img'] == 1 and c['ico'] == 0 for c in cards if re.fullmatch(r'h\d\d', c['id'])) and len(imgs) == 30, f'{len(imgs)} kép')
        check(f'{tag}: egyik kép sem törött', imgs and all(i['ok'] and i['nw'] == 800 for i in imgs), [i['id'] for i in imgs if not i['ok']][:5])
        check(f'{tag}: minden kép data URI (webp), alt szöveggel', all(i['src'].startswith('data:image/webp;base64,') and len(i['alt']) >= 25 for i in imgs))
        bad = [(i['id'], i['w'], i['cw'], i['h']) for i in imgs if not (abs(i['w'] - (i['cw'] - 2)) <= 2 and i['h'] and abs(i['w'] / i['h'] - 1.6) < 0.03)]
        check(f'{tag}: a kártyaképek kitöltik a kártya szélességét, 16:10', imgs and not bad, bad[:3])
        # részletlap: nagyobb kép, felirattal
        pg.go('#/hirdetes/h05')
        p.wait_for_timeout(150)
        d = p.evaluate(AP_IMG_JS)
        card_w = imgs[0]['w'] if imgs else 0
        check(f'{tag}: a részletlapon egy nagy fénykép, ikon nélkül', len(d) == 1 and d[0]['fig'] == 1 and d[0]['ok'] and d[0]['w'] >= min(card_w, 340) and
              p.locator('.d-hero .ad-ico').count() == 0, d)
        if w == 1440:
            check(f'{tag}: a részletlap képe nagyobb, mint a kártyáé', d and d[0]['w'] > card_w * 1.3, (d[0]['w'] if d else 0, card_w))
        alt = p.get_attribute('.d-photo img', 'alt') or ''
        check(f'{tag}: a részletlap alt szövege leírja az anyagot', 'profil' in alt, alt)
        check(f'{tag}: a képfelirat látszik, kettőspont nélkül', p.locator('.d-photo figcaption').inner_text() == 'Szemléltető fotó a mintahirdetéshez')
        # saját hirdetéseim: a hét saját mintahirdetésen is fénykép
        pg.go('#/sajat')
        p.wait_for_timeout(150)
        own = p.evaluate("""() => [...document.querySelectorAll('#view article')].map(a => a.querySelectorAll('.ad-photo img').length)""")
        check(f'{tag}: a saját hirdetéseken is fénykép (7)', len(own) == 7 and all(n == 1 for n in own), own)
        pg.go('#/hirdetesek')
        p.wait_for_timeout(100)
        check(f'{tag}: konzolhiba 0', not pg.errors, '; '.join(pg.errors[:2]))
        check(f'{tag}: külső kérés nincs', not pg.external, '; '.join(pg.external[:2]))
        check(f'{tag}: vízszintes túlcsordulás nincs', p.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0)
        pg.close()
    # csak az azonosító és a kategória együttes egyezésére jár kép
    pg = Page(browser, url_of(path), 1440)
    p = pg.p
    r = p.evaluate("""() => [!!APM.photo({id: 'h01', kat: 'burkolat'}), !!APM.photo({id: 'h01', kat: 'lap'}), !!APM.photo({id: 's1x', kat: 'burkolat'}),
        !!APM.photo({id: 'toString', kat: 'burkolat'}), !!APM.photo(null)]""")
    check('fénykép csak egyező azonosító és kategória esetén', r == [True, False, False, False, False], r)
    pg.go('#/szerkesztes/h01')
    p.select_option('#i-kat', 'lap')
    p.click('#hform button[type=submit]')
    p.wait_for_timeout(250)
    check('átkategorizált mintahirdetés: kép helyett a kategória ikonja', p.locator('.d-photo').count() == 0 and p.locator('.d-hero .ad-ico').count() == 1)
    pg.go('#/uj')
    p.fill('#i-cim', 'Teszt burkolólap fénykép nélkül')
    p.select_option('#i-kat', 'burkolat')
    p.fill('#i-menny', '5')
    p.select_option('#i-egyseg', 'm²')
    p.fill('#i-ar', '1000')
    p.select_option('#i-telephely', 'tp-budaors')
    p.click('#hform button[type=submit]')
    p.wait_for_timeout(250)
    check('új saját hirdetés: a kategória ikonja, fénykép nincs', p.locator('.d-photo').count() == 0 and p.locator('.d-hero .ad-ico').count() == 1)
    pg.go('#/sajat')
    p.wait_for_timeout(150)
    n = p.evaluate("""() => [...document.querySelectorAll('#view article')].filter(a => /Teszt burkolólap|^Mázas gres/.test(a.querySelector('.item-title').innerText))
        .map(a => [a.querySelectorAll('img').length, a.querySelectorAll('.ad-ico').length])""")
    check('saját lista: az új és az átkategorizált hirdetés ikont kap', sorted(n) == [[0, 1], [0, 1]], n)
    check('fényképek: konzolhiba 0 (szerkesztés után)', not pg.errors, '; '.join(pg.errors[:2]))
    pg.close()


def review_fixes(browser, bname, mod, kind, path):
    """A független ellenőrzés találatai: lejárt hirdetés, fókusz a műveletek után, mobil oldalsáv, CSV-képlet,
    gyorsváltó magázása, saját értékelés törölhető, kapacitás-validáció, címsorrend."""
    print(f'\n[{bname}] {mod}, {kind}: javított pontok')
    pg = Page(browser, url_of(path), 1440)
    p = pg.p
    focus = "(() => { const a = document.activeElement; return a ? (a.id || a.getAttribute('data-act') || a.tagName) : '' })()"
    # címsorrend: a h1 után h2 jön (kártyacímek)
    pg.go('#/partnerek' if mod == 'alvallalkozok' else '#/hirdetesek')
    lv = p.evaluate("[...document.querySelectorAll('main h1, main h2, main h3')].slice(0, 3).map(e => e.tagName)")
    check('címsorrend: h1 után h2', lv[:2] == ['H1', 'H2'], lv)
    # gyorsváltó: magázó felirat, aria-modal, fókusz visszatér
    p.click('#f-q')
    p.keyboard.press('Control+k')
    p.wait_for_selector('.k-pal')
    pal = p.locator('.k-pal').inner_text()
    check('gyorsváltó: „ez a modul”, nincs tegezés', 'ez a modul' in pal and 'itt vagy' not in pal)
    check('gyorsváltó: aria-modal', p.get_attribute('.k-pal', 'aria-modal') == 'true')
    p.keyboard.press('Escape')
    check('gyorsváltó bezárása után a fókusz visszatér', p.evaluate(focus) == 'f-q', p.evaluate(focus))
    if mod == 'alvallalkozok':
        # CSV: a + kezdetű telefonszám nem lehet képlet
        name, data = pg.download(lambda: p.click('[data-act="csv"]'))
        txt = data.decode('utf-8-sig')
        check("CSV: a telefonszám elé ' kerül (nem képlet)", ";'+36 1 000 01" in txt and ';+36' not in txt)
        # Szabad kapacitás nézet: a szűrő átállítása a Partnerekre visz
        pg.go('#/kapacitas')
        p.select_option('#f-kap', '')
        p.wait_for_timeout(200)
        check('kapacitás nézetben „Mindegy” → Partnerek nézet, 24 partner', p.evaluate('location.hash') == '#/partnerek' and p.locator('#title').inner_text() == 'Partnerek' and pg.count() == 24)
        # új partner: alapból nincs értékelés, kapacitáshoz dátum kell
        pg.go('#/uj')
        check('új partner: a saját értékelés alapból „Nincs”', p.is_checked('#r0'))
        p.fill('#i-nev', 'Teszt Kapacitás Kft.')
        p.select_option('#i-szakma', index=1)
        p.select_option('#i-megye', 'Zala')
        p.fill('#i-szabadTol', '')
        p.fill('#i-szabadFo', '3')
        p.click('#pform button[type=submit]')
        p.wait_for_timeout(150)
        check('szabad létszám dátum nélkül: hibaüzenet és fókusz a dátumon', p.locator('#err-szabadTol').count() == 1 and p.evaluate(focus) == 'i-szabadTol')
        # visszaállítás után a fókusz a címen
        pg.go('#/adatok')
        p.click('[data-act="reset"]')
        p.click('.dlg .btn-danger')
        p.wait_for_timeout(200)
        check('visszaállítás után a fókusz a címen', p.evaluate(focus) == 'title', p.evaluate(focus))
    else:
        # múltbeli „elérhető eddig” nem menthető
        pg.go('#/szerkesztes/h14')
        p.fill('#i-eddig', '2020-01-01')
        p.click('#hform button[type=submit]')
        p.wait_for_timeout(150)
        check('múltbeli elérhetőség: hibaüzenet', p.locator('#err-eddig').count() == 1 and p.evaluate(focus) == 'i-eddig')
        # magától lejárt saját hirdetés: kikerül a piacról, a sajátok között Lejárt
        p.evaluate("localStorage.setItem('konstruo-anyagpiac-v1', JSON.stringify({edited: {h14: {eddig: '2020-01-01'}}, deleted: [], added: []}))")
        pg.reload()
        pg.go('#/hirdetesek')
        check('lejárt hirdetés nem látszik a piacon (27 aktív)', pg.count() == 27 and p.locator('[data-cnt="all"]').inner_text() == '27', pg.count())
        pg.go('#/sajat')
        own = p.locator('.item').filter(has=p.locator('[data-open="h14"]'))
        check('Saját hirdetéseimben „Lejárt” címke', 'Lejárt' in own.text_content())
        pg.go('#/hirdetes/h14')
        d = p.locator('.detail').inner_text()
        check('részletlap: nincs negatív napszám, „Lejárt” szerepel', 'Lejárt' in d and 'nap múlva' not in d and '-ig' not in d.split('Elérhető')[1][:40])
        # fókusz az elkelt gomb után (részlet és saját lista), törlés után
        p.click('.d-actions [data-act="elkelt"]')
        p.wait_for_timeout(150)
        check('elkelt jelölés után a fókusz a gombon marad (részlet)', p.evaluate(focus) == 'elkelt', p.evaluate(focus))
        pg.go('#/sajat')
        p.click('[data-act="elkelt"][data-id="h29"]')
        p.wait_for_timeout(150)
        check('elkelt jelölés után a fókusz a gombon marad (saját lista)', p.evaluate("document.activeElement.getAttribute('data-id')") == 'h29')
        p.click('[data-act="torles"][data-id="h29"]')
        p.click('.dlg .btn-danger')
        p.wait_for_timeout(200)
        check('törlés után a fókusz a címen', p.evaluate(focus) == 'title', p.evaluate(focus))
        # tizedes mennyiség: egész forint
        pg.go('#/uj')
        p.fill('#i-cim', 'Teszt kerekítés')
        p.select_option('#i-kat', index=1)
        p.fill('#i-menny', '2.5')
        p.fill('#i-ar', '1001')
        p.select_option('#i-telephely', 'tp-budaors')
        p.check('input[name=atvetel][value=szallitas]')
        p.click('#hform button[type=submit]')
        p.wait_for_timeout(200)
        t = p.locator('.ad-price').first.inner_text()
        check('tizedes mennyiségnél egész forint az összeg', '2' in t and ',5 Ft' not in t and '2503' in t.replace(' ', '').replace(' ', ''), t)
    # mobil oldalsáv: nyitva a tartalom inert
    p.set_viewport_size({'width': 390, 'height': 844})
    p.wait_for_timeout(100)
    p.click('.menu-btn')
    p.wait_for_timeout(150)
    check('mobil oldalsáv nyitva: a tartalom és a modulsáv inert', p.evaluate("document.querySelector('main.main').inert && document.querySelector('.k-rail').inert"))
    p.keyboard.press('Escape')
    p.wait_for_timeout(150)
    check('oldalsáv bezárva: a tartalom újra elérhető, fókusz a menügombon', p.evaluate("!document.querySelector('main.main').inert") and p.evaluate("document.activeElement.classList.contains('menu-btn')"))
    check('konzolhiba 0', not pg.errors, '; '.join(pg.errors[:2]))
    check('böngésző-alert, -confirm, -prompt nem jelent meg', not pg.dialogs, pg.dialogs)
    pg.close()


def rebrand(browser, bname):
    """Próba-átnevezés: customize.py --name "Mintacég" egy ideiglenes mappába, csomagolás, majd a forrás és az
    artifact is betöltve. A „Konstruo” név sehol nem maradhat a felületen, a címben, a kis jelben és a modulsávban."""
    print(f'\n== {bname}: próba-átnevezés (customize.py --name "Mintacég") ==')
    import subprocess
    import tempfile
    tmp = tempfile.mkdtemp(prefix='konstruo-rebrand-')
    src = os.path.join(tmp, 'modules')
    r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'customize.py'), '--name', 'Mintacég',
                        '--domain', 'mintaceg.hu', '--out', src], capture_output=True, text=True)
    if not check('customize.py lefut', r.returncode == 0, r.stderr[-300:]):
        return
    word = re.compile(r'(?<![\w$])Konstruo(?![\w$])')
    for mod, home, label in (('alvallalkozok', '#/partner/p01', 'Alvállalkozók'), ('anyagpiac', '#/hirdetes/h14', 'Anyagpiac')):
        out = os.path.join(tmp, mod + '.html')
        r = subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'pack_artifact.py'), os.path.join(src, mod), out,
                            '--title', 'Mintacég ' + label], capture_output=True, text=True)
        if not check(f'{mod}: átnevezett artifact elkészül', r.returncode == 0, r.stderr[-300:]):
            continue
        left = [p for p in ('index.html', 'app.js', 'k/konstruo.js', 'k/base.js') if word.search(open(os.path.join(src, mod, p), encoding='utf-8').read())]
        check(f'{mod}: a forrásban nem maradt „Konstruo”', not left, left)
        # CSS and shim comments keep the name (as in the eight old artifacts); everything else must be renamed
        packed = re.sub(r'/\*[\s\S]*?\*/', '', open(out, encoding='utf-8').read())
        check(f'{mod}: az artifactban megjegyzésen kívül nem maradt „Konstruo”', not word.search(packed))
        for kind, path in (('forrás', os.path.join(src, mod, 'index.html')), ('artifact', out)):
            tag = f'{mod} {kind} átnevezve'
            pg = Page(browser, url_of(path), 1440)
            p = pg.p
            info = p.evaluate("""() => ({
                title: document.title,
                mark: getComputedStyle(document.querySelector('.side-head .w-9.h-9.font-bold'), '::before').content,
                brand: document.querySelector('.k-brand').getAttribute('aria-label'),
                rail: document.querySelector('.k-rail').getAttribute('aria-label'),
                markText: (document.querySelector('.k-brand text') || {}).textContent || ''
            })""")
            check(f'{tag}: oldalcím', info['title'] == 'Mintacég ' + label, info['title'])
            check(f'{tag}: a kis jel betűje M', info['mark'] == '"M"', info['mark'])
            check(f'{tag}: modulsáv jele és felirata', info['brand'] == 'Mintacég' and info['rail'] == 'Mintacég modulok' and info['markText'] == 'M', info)
            pg.go(home)
            check(f'{tag}: részletlap címe', p.evaluate('document.title').endswith(' · Mintacég ' + label), p.evaluate('document.title'))
            if mod == 'alvallalkozok':
                p.click('[data-act="ajanlat"]')
                p.wait_for_selector('.dlg #dl-body')
                body = p.input_value('#dl-body')
                check(f'{tag}: az ajánlatkérő levél a Mintacég Kft. nevében', 'Mintacég Kft.' in body and 'Konstruo' not in body)
            else:
                t = p.locator('.detail').inner_text()
                check(f'{tag}: saját hirdetés hirdetője Mintacég Kft., e-mail a saját domainen', 'Mintacég Kft.' in t and 'projektvezeto@mintaceg.hu' in t, t[:200])
            p.keyboard.press('Escape')
            p.click('.k-guide')
            p.wait_for_selector('.k-pop')
            check(f'{tag}: a felületen nincs „Konstruo”', 'Konstruo' not in p.evaluate('document.body.innerText'))
            check(f'{tag}: konzolhiba 0', not pg.errors, '; '.join(pg.errors[:2]))
            pg.close()
    shutil.rmtree(tmp, ignore_errors=True)


def main():
    for mod in MODS:
        if not os.path.exists(os.path.join(ROOT, 'artifact', mod + '.html')):
            sys.exit(f'Hiányzik az artifact/{mod}.html. Előbb: sh tools/build-all.sh')
    print(f'Márka: {BRAND}, forrás: {os.path.relpath(SRC, ROOT)}')
    for mod in MODS:
        got = title_brand(os.path.join(SRC, mod, 'index.html'), MODS_TITLE[mod])
        check(f'{mod}: a forrás és az artifact ugyanarra a márkára készült ({BRAND})', got == BRAND == title_brand(os.path.join(ROOT, 'artifact', mod + '.html'), MODS_TITLE[mod]), got)
    source_rules()
    ap_img_source()
    with sync_playwright() as pw:
        for bname in ('chromium', 'webkit'):
            browser = getattr(pw, bname).launch()
            layout(browser, bname)
            for kind, path in targets('alvallalkozok'):
                func_alv(browser, bname, kind, path)
            for kind, path in targets('anyagpiac'):
                func_ap(browser, bname, kind, path)
                func_ap2(browser, bname, kind, path)
                func_ap_img(browser, bname, kind, path)
            for mod in MODS:
                for kind, path in targets(mod):
                    review_fixes(browser, bname, mod, kind, path)
            claude_frame(browser, bname)
            rebrand(browser, bname)
            if bname == 'chromium' and '--shots' in sys.argv:
                shots(browser, sys.argv[sys.argv.index('--shots') + 1])
            if bname == 'chromium' and '--shots-ap2' in sys.argv:
                shots_ap2(browser, sys.argv[sys.argv.index('--shots-ap2') + 1])
            browser.close()
    bad = [r for r in RESULTS if not r[0]]
    print(f'\nÖsszesen {len(RESULTS)} ellenőrzés, {len(RESULTS) - len(bad)} rendben, {len(bad)} hiba.')
    for _, n, d in bad:
        print('  HIBA', n, d)
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
