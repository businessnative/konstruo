#!/usr/bin/env python3
"""Make a company's own copy of the ten Konstruo modules.

Changes, in every module:
  - the product/company name "Konstruo" in visible text (CSS class names and storage keys,
    which are lowercase, are left alone), and in export file names ("Konstruo_..." -> "<name>_...")
  - the e-mail domain of the sample people (konstruo.hu, konstruo.com)
  - the accent colour (#4179D2) in the stylesheets, scripts and logos
  - the logo: generated from the name and colour, or the company's own SVG/PNG file
  - the module bar: every module gets the ten-module bar of the newer modules (the eight older
    builds ship with an eight-module bar), and the tool formerly called "Projektvezető" is shown
    as "Projektpult" (bar, the module's own title, heading and <title>; the role keeps its name)
  - optionally (--demo-links), the module bar of the unpacked web demos points at the given addresses
  - Ártükör: the prerendered page text is aligned with the client data (PRERENDER_FIX, React error #425)

Output: custom/modules/<module>/ — then build with
  KONSTRUO_SRC=custom/modules KONSTRUO_BRAND="<name>" sh tools/build-all.sh

Usage:
  python3 tools/customize.py --name "Kovács Építő" [--color "#E8590C"] [--domain kovacsepito.hu]
                             [--logo path/to/logo.svg|png] [--initial K] [--demo-links demo-links.json]
"""
import argparse
import base64
import colorsys
import html
import json
import os
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
ACCENT = '4179D2'
# a name right after an escaped line break inside a JS string ("...\\nKonstruo Kft.") counts too
WORD = re.compile(r'(?:(?<=\\[nt])|(?<![\w$]))Konstruo(?![\w$])')
# export file names such as "Konstruo_Artukor_<cég>.xlsx"
FILE_WORD = re.compile(r'(?<![\w$])Konstruo_')

# The tool "Projektvezető" is called "Projektpult". Only the tool's name changes: where the word means the
# role or a person (team lists, sample people, "Projektvezető: ..." labels), it stays. Each rule names the
# module it belongs to ('*' = every module) and must match at least once, so a changed source is noticed.
TOOL_NAMES = [
    ('*', "{ s: 'projektvezeto', n: 'Projektvezető',", "{ s: 'projektvezeto', n: 'Projektpult',"),  # module bar
    ('projektvezeto', 'Projektvezető - Konstruo', 'Projektpult - Konstruo'),  # <title> and its copy in the page data
    ('projektvezeto', 'mb-1.5">Projektvezető</h1>', 'mb-1.5">Projektpult</h1>'),  # sign-in heading (prerendered)
    ('projektvezeto', 'mb-1.5",children:"Projektvezető"', 'mb-1.5",children:"Projektpult"'),  # same heading in the app
    ('projektvezeto', 'mt-1.5 pl-0.5",children:"Projektvezet\\u0151"', 'mt-1.5 pl-0.5",children:"Projektpult"'),  # under the logo
    ('fejlesztes', 'name:"Projektvezető",shortName:"Projektvezető (', 'name:"Projektpult",shortName:"Projektpult ('),  # app list
    ('fejlesztes', 'description:"Projektvezető alkalmazás', 'description:"Projektpult alkalmazás'),
    ('fejlesztes', 'megjelenjen a projektvezetőben', 'megjelenjen a Projektpultban'),
]

# Prerendered text that must equal what the app renders on the client (React hydration, error #425).
# Cause: the old name-anonymising pass replaced strings in the raw files. In index.html the text is plain
# UTF-8, so "Duna Tower Irodaház" -> "Horizont Irodaház" and "Budapest, XIII. kerület" -> "Budapest" matched;
# in the minified JS the same strings are written with \xNN escapes ("Irodah\xe1z", "ker\xfclet"), so only
# the shorter "Duna Tower" -> "Horizont Center" matched there. The client therefore renders
# "Horizont Center Irodaház — Budapest, XIII. kerület, Váci út 168." over a prerendered
# "Horizont Irodaház — Budapest, Váci út 168.", and React throws #425 (then #418/#423) on every load.
# The prerendered HTML is aligned to the client data, so what visitors see after loading stays the same.
# Each rule: (module, file name, guard that must be in the module's JS, old, new); old must match once.
PRERENDER_JS_GUARD = 'nev:"Horizont Center Irodah\\xe1z",helyszin:"Budapest, XIII. ker\\xfclet, V\\xe1ci \\xfat 168."'
PRERENDER_FIX = [
    ('artukor', 'index.html',  # header subtitle: active project — location
     'truncate">Horizont Irodaház<!-- --> — <!-- -->Budapest, Váci út 168.</p>',
     'truncate">Horizont Center Irodaház<!-- --> — <!-- -->Budapest, XIII. kerület, Váci út 168.</p>'),
    ('artukor', 'index.html',  # first project card title
     'text-white text-sm">Horizont Irodaház</h3>',
     'text-white text-sm">Horizont Center Irodaház</h3>'),
]


def fix_prerender(out):
    """Apply PRERENDER_FIX; stop if the client data or a prerendered string is not the expected one."""
    for mod in sorted({r[0] for r in PRERENDER_FIX}):
        mdir = os.path.join(out, mod)
        if not os.path.isdir(mdir):
            continue
        js = ''.join(open(os.path.join(dp, fn), encoding='utf-8').read()
                     for dp, _, fns in os.walk(mdir) for fn in fns if fn.endswith('.js'))
        if PRERENDER_JS_GUARD not in js:
            sys.exit(f'Az {mod} modul mintaadata nem a várt alakú, az előre renderelt szöveg igazítása kimarad')
        for where, fn, old, new in PRERENDER_FIX:
            if where != mod:
                continue
            p = os.path.join(mdir, fn)
            s = open(p, encoding='utf-8').read()
            if s.count(old) != 1:
                sys.exit(f'Az előre renderelt szöveg igazításának mintája nem található ({mod}/{fn}): {old}')
            open(p, 'w', encoding='utf-8').write(s.replace(old, new))


def ascii_name(name):
    """A file-name-safe form of the name: no accents, underscores for spaces."""
    import unicodedata
    s = unicodedata.normalize('NFD', name).encode('ascii', 'ignore').decode()
    return re.sub(r'[^A-Za-z0-9]+', '_', s).strip('_') or 'Ceg'


def upgrade_kit(out):
    """The eight older modules carry an eight-module bar; the newer ones list all ten. The kit script is
    the same file in every module (the module is named by the script tag), so the ten-module one is used."""
    kits = [os.path.join(dp, 'konstruo.js') for dp, _, fns in os.walk(out)
            if os.path.basename(dp) == 'k' and 'konstruo.js' in fns]
    ten = next((open(k, encoding='utf-8').read() for k in kits
                if "{ s: 'anyagpiac'" in open(k, encoding='utf-8').read()), None)
    if not ten:
        return 0
    n = 0
    for k in kits:
        if "{ s: 'anyagpiac'" not in open(k, encoding='utf-8').read():
            open(k, 'w', encoding='utf-8').write(ten)
            n += 1
    return n


def demo_links(s, links):
    """Module bar of the unpacked web demos: point every module at its demo address. The artifact build
    still prefers window.KONSTRUO_LINKS (links.json), which pack_artifact.py checks first."""
    old = "  function url(i) {\n    return LOCAL ? 'http://' + location.hostname + ':' + (4911 + i) + '/' : "
    if old not in s:
        sys.exit('A modulsáv címképzője nem a várt alakú (k/konstruo.js)')
    s = s.replace(old, '  var DEMO = ' + json.dumps(links, ensure_ascii=False) + ';\n' + old + 'DEMO[M[i].s] || ', 1)
    # the rest of the expression must bind to the || as a whole
    return re.sub(r"(DEMO\[M\[i\]\.s\] \|\| )(.*?);\n  \}", r"\1(\2);\n  }", s, count=1, flags=re.S)


def js_text(s):
    """Escape for use inside an existing JS string literal ('...', "..." or `...`)."""
    return json.dumps(s, ensure_ascii=False)[1:-1].replace("'", "\\'").replace('`', '\\`').replace('${', '\\${')


def logo_svg(name, color, initial):
    w = max(120, 53 + int(len(name) * 15.5))
    t = html.escape(name)
    i = html.escape(initial)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="41" viewBox="0 0 {w} 41">'
            f'<rect width="41" height="41" rx="9.5" fill="{color}"/>'
            f'<text x="20.5" y="29" text-anchor="middle" font-family="Inter,Helvetica Neue,Arial,sans-serif" '
            f'font-size="24" font-weight="700" fill="#fff">{i}</text>'
            f'<text x="53" y="29.5" font-family="Inter,Helvetica Neue,Arial,sans-serif" font-size="26" '
            f'font-weight="700" fill="#FFFFFF" letter-spacing="-0.6">{t}</text></svg>')


def mark_svg(color, initial):
    i = html.escape(initial)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="{color}"/>'
            f'<text x="32" y="44" text-anchor="middle" font-family="Inter,Helvetica Neue,Arial,sans-serif" '
            f'font-size="36" font-weight="700" fill="#fff">{i}</text></svg>')


BASE_H, BASE_L, BASE_S = colorsys.rgb_to_hls(0x41 / 255, 0x79 / 255, 0xD2 / 255)


def make_recolor(target):
    """Shift the whole blue accent family (8 shades, plus rgba forms) to the target colour,
    keeping each shade's relative lightness and saturation."""
    tr, tg, tb = (int(target[i:i + 2], 16) / 255 for i in (1, 3, 5))
    th, tl, ts = colorsys.rgb_to_hls(tr, tg, tb)

    def shift(r, g, b):
        h, l, sat = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        if not (0.55 <= h <= 0.68 and sat >= 0.3):
            return None
        nl = min(1, max(0, l + (tl - BASE_L)))
        ns = min(1, max(0, sat * (ts / BASE_S if BASE_S else 1)))
        return tuple(round(v * 255) for v in colorsys.hls_to_rgb(th, nl, ns))

    def hex_sub(m):
        h = m.group(1)
        out = shift(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
        if not out:
            return m.group(0)
        t = '%02X%02X%02X' % out
        return '#' + (t.lower() if h.islower() else t)

    def rgb_sub(m):
        out = shift(int(m.group(2)), int(m.group(3)), int(m.group(4)))
        if not out:
            return m.group(0)
        return f'{m.group(1)}({out[0]},{out[1]},{out[2]}{m.group(5)}'

    def rgb_space_sub(m):
        out = shift(int(m.group(2)), int(m.group(3)), int(m.group(4)))
        if not out:
            return m.group(0)
        return f'{m.group(1)}({out[0]} {out[1]} {out[2]}{m.group(5)}'

    def recolor(text):
        text = re.sub(r'#([0-9a-fA-F]{6})\b', hex_sub, text)
        text = re.sub(r'(rgba?)\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(\s*[,)])', rgb_sub, text)
        # Tailwind v3 writes colours space-separated: rgb(37 99 235 / var(--tw-bg-opacity))
        return re.sub(r'(rgba?)\((\d{1,3}) (\d{1,3}) (\d{1,3})(\s*[/)])', rgb_space_sub, text)
    return recolor


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--name', required=True, help='a cég vagy a termék neve, ahogy a felületen megjelenik')
    ap.add_argument('--color', default='#' + ACCENT, help='kiemelőszín, pl. #E8590C')
    ap.add_argument('--domain', help='e-mail domain a mintaszemélyekhez, pl. kovacsepito.hu')
    ap.add_argument('--logo', help='saját logó (SVG vagy PNG); ha nincs, a névből és a színből készül')
    ap.add_argument('--initial', help='a kis jelben álló betű (alapból a név első betűje)')
    ap.add_argument('--demo-links', help='JSON fájl (modul → cím): a webes bemutatók modulsávja ezekre mutasson')
    ap.add_argument('--src', default=os.path.join(ROOT, 'modules'))
    ap.add_argument('--out', default=os.path.join(ROOT, 'custom', 'modules'))
    a = ap.parse_args()

    color = a.color.strip()
    if not re.fullmatch(r'#?[0-9a-fA-F]{6}', color):
        sys.exit('A szín hat jegyű hexa kód legyen, például #E8590C')
    color = '#' + color.lstrip('#').upper()
    initial = (a.initial or a.name.strip()[0]).upper()[:2]

    if os.path.exists(a.out):
        shutil.rmtree(a.out)
    shutil.copytree(a.src, a.out)

    own_logo = None
    if a.logo:
        ext = os.path.splitext(a.logo)[1].lower()
        if ext not in ('.svg', '.png'):
            sys.exit('A logó SVG vagy PNG legyen')
        own_logo = (ext, open(a.logo, 'rb').read())

    links = None
    if a.demo_links:
        links = json.load(open(a.demo_links, encoding='utf-8'))
        if not isinstance(links, dict) or not all(isinstance(v, str) and v.startswith('https://') for v in links.values()):
            sys.exit('A --demo-links fájl modul → https-cím párokat tartalmazzon')
    upgraded = upgrade_kit(a.out)
    fix_prerender(a.out)
    tool_hits = {i: 0 for i in range(len(TOOL_NAMES))}
    name_js, name_html = js_text(a.name), html.escape(a.name)
    file_name = ascii_name(a.name) + '_'
    recolor = make_recolor(color) if color != '#' + ACCENT else (lambda t: t)
    changed = 0
    for dp, _, fns in os.walk(a.out):
        for fn in fns:
            p = os.path.join(dp, fn)
            ext = os.path.splitext(fn)[1].lower()
            if ext not in ('.js', '.html', '.css', '.svg'):
                continue
            s = open(p, encoding='utf-8').read()
            o = s
            if ext in ('.js', '.html'):
                mod = os.path.relpath(p, a.out).split(os.sep)[0]
                for i, (where, old, new) in enumerate(TOOL_NAMES):
                    if where in ('*', mod) and old in s:
                        tool_hits[i] += s.count(old)
                        s = s.replace(old, new)
                s = FILE_WORD.sub(lambda m: file_name, s)
                if links and fn == 'konstruo.js' and os.path.basename(dp) == 'k':
                    s = demo_links(s, links)
            # whole word only: identifiers such as KonstruoDemo must stay intact
            if ext == '.js':
                s = WORD.sub(lambda m: name_js, s)
            elif ext == '.html':
                s = WORD.sub(lambda m: name_html, s)
            if a.domain:
                s = re.sub(r'konstruo\.(?:hu|com)', a.domain, s)
            s = recolor(s)
            if fn == 'konstruo.css':
                s = s.replace('content:"K"', 'content:' + json.dumps(initial))
            if s != o:
                open(p, 'w', encoding='utf-8').write(s)
                changed += 1

    missing = [TOOL_NAMES[i][1] for i, n in tool_hits.items()
               if not n and (TOOL_NAMES[i][0] == '*' or os.path.isdir(os.path.join(a.out, TOOL_NAMES[i][0])))]
    if missing:
        sys.exit('A Projektpult-átnevezés egyik mintája nem található: ' + '; '.join(missing))

    # logos and the small mark used by the module bar
    for dp, _, fns in os.walk(a.out):
        for fn in fns:
            p = os.path.join(dp, fn)
            if fn == 'brand-logo.svg':
                if own_logo and own_logo[0] == '.svg':
                    open(p, 'wb').write(own_logo[1])
                elif own_logo:
                    b64 = base64.b64encode(own_logo[1]).decode()
                    open(p, 'w', encoding='utf-8').write(
                        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="240" height="60" viewBox="0 0 240 60">'
                        f'<image width="240" height="60" preserveAspectRatio="xMinYMid meet" href="data:image/png;base64,{b64}"/></svg>')
                else:
                    open(p, 'w', encoding='utf-8').write(logo_svg(a.name, color, initial))
            elif fn == 'favicon.svg':
                open(p, 'w', encoding='utf-8').write(mark_svg(color, initial))
            elif fn == 'konstruo.js' and os.path.basename(dp) == 'k':
                s = open(p, encoding='utf-8').read()
                # the K letterform in the module-bar mark becomes the company's initial
                s2 = re.sub(r"(var MARK = '<svg viewBox=\"0 0 64 64\" aria-hidden=\"true\"><rect[^>]*/>)' \+\s*'[^']*'",
                            lambda m: m.group(1) + "<text x=\"32\" y=\"44\" text-anchor=\"middle\" font-family=\"Inter,Helvetica Neue,Arial,sans-serif\" font-size=\"36\" font-weight=\"700\" fill=\"#fff\">" + html.escape(initial) + "</text></svg>'",
                            s, count=1)
                if s2 != s:
                    open(p, 'w', encoding='utf-8').write(s2)

    # every changed script must still parse
    if shutil.which('node'):
        import subprocess
        bad = []
        for dp, _, fns in os.walk(a.out):
            for fn in fns:
                if fn.endswith('.js'):
                    r = subprocess.run(['node', '--check', os.path.join(dp, fn)], capture_output=True, text=True)
                    if r.returncode:
                        bad.append(os.path.relpath(os.path.join(dp, fn), a.out))
        if bad:
            sys.exit('Hibás szkript a testreszabás után: ' + ', '.join(bad))
    print(f'Kész: {a.out} ({changed} fájl módosítva, {upgraded} modulsáv tízmodulosra cserélve). '
          f'Név: {a.name}, szín: {color}, jel: {initial}' + (f', bemutató-címek: {len(links)}' if links else ''))
    print(f'Építés: KONSTRUO_SRC=custom/modules KONSTRUO_BRAND="{a.name}" sh tools/build-all.sh')


if __name__ == '__main__':
    main()
