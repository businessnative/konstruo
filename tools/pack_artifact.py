#!/usr/bin/env python3
"""Pack one built Konstruo module (static Next.js export + kit layer) into a single
self-contained HTML file that runs as a claude.ai Artifact.

Why this works: the Artifact frame allows inline scripts/styles and data: URIs, but no
same-origin script files. Turbopack registers a chunk under the path it reads from
`document.currentScript`; if that value is a string it is used as-is. So every chunk is
inlined with its own path as a string literal, all chunks are registered before the
runtime boots, and the loader never needs to fetch a file.

A module without a `_next/` folder is a plain static app (index.html + local CSS/JS/fonts, e.g.
Alvállalkozók, Anyagpiac): its local stylesheets and scripts are inlined in document order, fonts and
images become data: URIs, and the same links/shim block is added before the first script.

Usage: python3 tools/pack_artifact.py <module_dir> <out.html> [--title "..."]
"""
import base64
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
# kit-layer adjustments for the artifact frame (applied before assets are inlined)
KIT_PATCH = {
    'demo': [
        ("'/k/audio/minta-' + m[1] + '.m4a'", "window.__KAUDIO_URL(m[1])"),
        ("realFetch('/k/audio/minta-1.m4a').then(function (r) { return r.blob(); })", "Promise.resolve(window.__KAUDIO_BLOB('1'))"),
    ],
    'konstruo': [
        ("function url(i) {\n    return LOCAL", "function url(i) {\n    var L = window.KONSTRUO_LINKS || {};\n    if (L[M[i].s]) return L[M[i].s];\n    return LOCAL"),
        # the artifact frame may not replace claude.ai itself: the project page opens in a new tab
        ("href: CASE, target: '_top',", "href: CASE, target: '_blank', rel: 'noopener',"),
        ("'\" target=\"_top\">A projekt leírása", "'\" target=\"_blank\" rel=\"noopener\">A projekt leírása"),
    ],
}
# only for a module that embeds sample recordings: they are packed as MP3 (see data_uri), so the
# sample file name and type follow. Older sessions saved with a .m4a name still find their recording.
KIT_PATCH_AUDIO = [
    ("out.audioFileName = 'heti_kooperacio_minta_' + n + '.m4a';", "out.audioFileName = 'heti_kooperacio_minta_' + n + '.mp3';"),
    ("new Blob(['konstruo-minta-' + n], { type: 'audio/mp4' })", "new Blob(['konstruo-minta-' + n], { type: 'audio/mpeg' })"),
    ("/minta_(\\d)\\.m4a$/", "/minta_(\\d)\\.(?:m4a|mp3)$/"),
    ("'heti_kooperacio_minta_1.m4a', { type: 'audio/mp4' }", "'heti_kooperacio_minta_1.mp3', { type: 'audio/mpeg' }"),
]
CUR = '"object"==typeof document?document.currentScript:void 0'
MIME = {'.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml',
        '.png': 'image/png', '.ico': 'image/x-icon', '.m4a': 'audio/mp4',
        '.mp3': 'audio/mpeg', '.jpg': 'image/jpeg', '.webp': 'image/webp'}


# claude.ai public sharing reviews every embedded file and accepts only these types
# (fonts and SVG pass as well); anything else makes the artifact private-only
SHAREABLE = {'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
             'video/mp4', 'video/webm', 'audio/mpeg', 'audio/wav', 'font/woff2', 'font/woff'}


def ffmpeg_bin():
    found = shutil.which('ffmpeg')
    if found:
        return found
    cache = os.path.expanduser('~/Library/Caches/ffmpeg-static-nodejs')
    for dp, _, fns in os.walk(cache):
        if 'ffmpeg' in fns:
            return os.path.join(dp, 'ffmpeg')
    sys.exit('ffmpeg not found: needed to convert the .m4a sample recordings to MP3')


def mp3_bytes(path):
    """AAC (.m4a) is not shareable: re-encode as MP3 (speech, mono, 48 kbit/s), bit-exact so a
    rebuild gives the same bytes. The module folder keeps its .m4a files."""
    with tempfile.TemporaryDirectory() as tmp:
        out = os.path.join(tmp, 'a.mp3')
        subprocess.run([ffmpeg_bin(), '-v', 'error', '-nostdin', '-i', path, '-vn', '-map_metadata', '-1',
                        '-ac', '1', '-ar', '22050', '-c:a', 'libmp3lame', '-b:a', '48k',
                        '-fflags', '+bitexact', '-flags:a', '+bitexact', '-id3v2_version', '0', out], check=True)
        with open(out, 'rb') as f:
            return f.read()


def data_uri(path):
    ext = os.path.splitext(path)[1].lower()
    if ext == '.m4a':
        raw, mime = mp3_bytes(path), 'audio/mpeg'
    else:
        mime = MIME.get(ext) or mimetypes.guess_type(path)[0] or 'application/octet-stream'
        with open(path, 'rb') as f:
            raw = f.read()
    uri = f'data:{mime};base64,{base64.b64encode(raw).decode()}'
    # keep the file name visible as a fragment: the kit stylesheet targets img[src*="brand-logo"]
    if mime.startswith('image/'):
        uri += '#' + os.path.splitext(os.path.basename(path))[0]
    return uri


def check_shareable(text, out):
    bad = sorted(set(re.findall(r'data:([\w.+-]+/[\w.+-]+);base64,', text)) - SHAREABLE)
    if bad:
        sys.exit(f'{out}: embedded file type not accepted for public sharing on claude.ai: {", ".join(bad)}')


def esc_script(js):
    # an inline <script> ends at the first "</script"; keep the source byte-identical otherwise
    return re.sub(r'</(script)', r'<\\/\1', js, flags=re.I)


SLUGS8 = ('jegyzokonyv', 'szabvanytar', 'szabvany-utkozes', 'artukor', 'fejlesztes', 'csapat', 'projektvezeto', 'mernok')


def load_links(root):
    """Module-bar targets: links.json (published artifacts) or, with KONSTRUO_LINKS_FILE=relative,
    the sibling files. The relative list follows the module list in the module's own kit script,
    so the eight Next modules keep exactly their eight entries and the newer ones get all ten."""
    links_path = os.environ.get('KONSTRUO_LINKS_FILE') or os.path.join(HERE, '..', 'links.json')
    if links_path == 'relative':
        # a folder of plain files: the module bar points at the sibling files
        slugs = SLUGS8
        kit_js = os.path.join(root, 'k', 'konstruo.js')
        if os.path.exists(kit_js):
            found = re.findall(r"\{ s: '([a-z-]+)', n: '", open(kit_js, encoding='utf-8').read())
            if found:
                slugs = tuple(found)
        return {s: s + '.html' for s in slugs}
    return json.load(open(links_path, encoding='utf-8')) if os.path.exists(links_path) else {}


def shim_block(root, links):
    """Links between the published modules + embedded sample recordings, then the shim."""
    audio_dir = os.path.join(root, 'k', 'audio')
    audio = {}
    if os.path.isdir(audio_dir):
        for fn in sorted(os.listdir(audio_dir)):
            mm = re.match(r'minta-(\d+)\.m4a$', fn)
            if mm:
                audio[mm.group(1)] = data_uri(os.path.join(audio_dir, fn))
    cfg = f'window.KONSTRUO_LINKS={json.dumps(links)};window.__KONSTRUO_AUDIO={json.dumps(audio)};'
    return ['<script>' + cfg.replace('<', '\\u003c') + '</script>',
            '<script>' + esc_script(open(os.path.join(HERE, 'artifact-shim.js'), encoding='utf-8').read()) + '</script>']


def pack_static(root, out, title_arg):
    """A plain static module: index.html with relative <link rel="stylesheet"> and <script src> files."""
    html = open(os.path.join(root, 'index.html'), encoding='utf-8').read()
    inlined = set()

    def local(ref, base):
        if re.match(r'^(?:[a-z][a-z0-9+.-]*:|//)', ref, re.I):
            sys.exit(f'external reference not allowed in an artifact: {ref}')
        path = os.path.normpath(os.path.join(base, ref.split('?')[0].split('#')[0].lstrip('/')))
        if not os.path.isfile(path):
            sys.exit(f'missing file: {path}')
        return path

    def css_inline(path):
        css = open(path, encoding='utf-8').read()
        base = os.path.dirname(path)

        def url(m):
            u = m.group(1).strip('\'"')
            if u.startswith('data:'):
                return m.group(0)
            inlined.add(u)
            return f'url({data_uri(local(u, base))})'
        return re.sub(r'url\(([^)]+)\)', url, css)

    html = re.sub(r'<link rel="stylesheet" href="([^"]+)"[^>]*>',
                  lambda m: '<style>' + css_inline(local(m.group(1), root)) + '</style>', html)
    html = re.sub(r'<link rel="(?:icon|preload|manifest)"[^>]*>', '', html)

    def script(m):
        attrs, src = m.group(1) + m.group(3), m.group(2)
        path = local(src, root)
        js = open(path, encoding='utf-8').read()
        name = os.path.splitext(os.path.basename(path))[0]
        if os.path.basename(os.path.dirname(path)) == 'k' and name in KIT_PATCH:
            for old, new in KIT_PATCH[name]:
                if old not in js:
                    print(f'  ! kit/{name}.js: pattern not found: {old[:60]}')
                js = js.replace(old, new)
            if name == 'demo' and os.path.isdir(os.path.join(root, 'k', 'audio')):
                for old, new in KIT_PATCH_AUDIO:
                    if old not in js:
                        print(f'  ! kit/demo.js: pattern not found: {old[:60]}')
                    js = js.replace(old, new)
        # an inline script runs where it stands: defer/async have no meaning there
        attrs = re.sub(r'\s(?:defer|async)(?:="[^"]*")?', '', attrs)
        return f'<script{attrs}>{esc_script(js)}</script>'
    html = re.sub(r'<script([^>]*?)\ssrc="([^"]+)"([^>]*)></script>', script, html)

    def img(m):
        u = m.group(2)
        if u.startswith('data:'):
            return m.group(0)
        inlined.add(u)
        return m.group(1) + data_uri(local(u, root)) + m.group(3)
    html = re.sub(r'(<img\b[^>]*?\ssrc=")([^"]+)(")', img, html)

    if title_arg:
        html = re.sub(r'<title>.*?</title>', f'<title>{title_arg}</title>', html, count=1, flags=re.S)
    if not re.search(r'<meta charset=', html, re.I):
        html = html.replace('<head>', '<head>\n<meta charset="utf-8">', 1)
    # the shim must run before the module's own scripts: it wraps URL.createObjectURL and <a>.click
    block = '\n'.join(shim_block(root, load_links(root)))
    i = html.find('<script')
    html = html[:i] + block + '\n' + html[i:] if i > -1 else html.replace('</head>', block + '\n</head>', 1)
    # nothing in the markup may still point at a file next to index.html
    markup = re.sub(r'<script\b[^>]*>.*?</script>|<style>.*?</style>', '', html, flags=re.S)
    left = re.findall(r'\s(?:src|href)="((?!data:|#|blob:|https?:)[^"]+)"', markup)
    if left:
        sys.exit(f'local reference left in the HTML: {left[:3]}')
    check_shareable(html, out)

    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        f.write(html)
    print(f'{out}: {os.path.getsize(out)/1e6:.2f} MB, static module, {len(inlined)} assets inlined')


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    root, out = sys.argv[1], sys.argv[2]
    if not os.path.isdir(os.path.join(root, '_next')):
        return pack_static(root, out, sys.argv[sys.argv.index('--title') + 1] if '--title' in sys.argv else None)
    html = open(os.path.join(root, 'index.html'), encoding='utf-8').read()

    # ---- static assets referenced by absolute path -> data: URIs
    assets = {}
    for dp, _, fns in os.walk(root):
        for fn in fns:
            full = os.path.join(dp, fn)
            rel = '/' + os.path.relpath(full, root).replace(os.sep, '/')
            if rel.startswith('/_next/static/chunks/') or rel in ('/index.html', '/vercel.json'):
                continue
            if os.path.splitext(fn)[1].lower() in ('.js', '.css'):
                continue
            assets[rel] = full
    uri_cache = {}

    def asset_uri(rel):
        if rel not in uri_cache:
            uri_cache[rel] = data_uri(assets[rel])
        return uri_cache[rel]

    # longest first so /k/audio/minta-1.m4a wins over shorter prefixes
    asset_re = re.compile('(' + '|'.join(re.escape(a) for a in sorted(assets, key=len, reverse=True)) + r')(\?[^"\'\s)]*)?') if assets else None

    def inline_assets(text):
        if not asset_re:
            return text
        return asset_re.sub(lambda m: asset_uri(m.group(1)), text)

    # ---- CSS: Next stylesheet(s) + kit, with font urls inlined
    css_parts = []
    for href in re.findall(r'<link rel="stylesheet" href="([^"?]+)[^"]*"[^>]*/>', html):
        if href.startswith('/k/'):
            continue  # kit stylesheet is appended separately
        path = os.path.join(root, href.lstrip('/'))
        css = open(path, encoding='utf-8').read()
        base = os.path.dirname(path)

        def font(m):
            u = m.group(1).strip('\'"')
            if u.startswith('data:'):
                return m.group(0)
            u = u.split('?')[0].split('#')[0]
            src = os.path.join(root, u.lstrip('/')) if u.startswith('/') else os.path.join(base, u)
            return f'url({data_uri(os.path.normpath(src))})'
        css = re.sub(r'url\(([^)]+)\)', font, css)
        css_parts.append(inline_assets(css))

    # ---- JS chunks: every .js under _next/static, runtime last, polyfill (noModule) skipped.
    # Two bundlers occur: Turbopack (Next 16) and webpack (older Next, 3 modules).
    static_dir = os.path.join(root, '_next/static')
    chunk_dir = os.path.join(static_dir, 'chunks')
    nomodule = set(re.findall(r'<script src="/_next/static/([^"?]+)[^"]*" noModule', html))
    files = sorted(os.path.relpath(os.path.join(dp, f), static_dir).replace(os.sep, '/')
                   for dp, _, fns in os.walk(static_dir) for f in fns if f.endswith('.js'))
    turbo = any(os.path.basename(f).startswith('turbopack-') for f in files)
    runtime, chunks = None, []
    for rel in files:
        if rel in nomodule:
            continue
        fn = os.path.basename(rel)
        js = open(os.path.join(static_dir, rel), encoding='utf-8').read()
        if turbo:
            if CUR not in js[:200]:
                print(f'  ! {rel}: unexpected chunk header, skipped')
                continue
            js = js.replace(CUR, f'"static/{rel}"', 1)
        # Next's getAssetPrefix() derives the prefix from document.currentScript.src, which an
        # inline script does not have. The prefix is empty for these builds.
        js, n = re.subn(r'\{let (\w)=document\.currentScript;if\(!\(\1 instanceof HTMLScriptElement\)\).{0,700}?return \w\.slice\(0,\w\)\}',
                        '{return""}', js, count=1, flags=re.S)
        if n:
            print(f'  getAssetPrefix patched in {rel}')
        js = inline_assets(js)
        if fn.startswith('turbopack-') or (not turbo and fn.startswith('webpack-')):
            runtime = js
        else:
            chunks.append(js)
    if runtime is None:
        sys.exit('bundler runtime chunk not found')

    # ---- kit scripts (demo.js must patch fetch before the app runs; konstruo.js after)
    kit = {}
    for m in re.finditer(r'<script defer src="/k/([a-z]+)\.js[^"]*"([^>]*)></script>', html):
        kit[m.group(1)] = (open(os.path.join(root, 'k', m.group(1) + '.js'), encoding='utf-8').read(), m.group(2))
    audio_rules = KIT_PATCH_AUDIO if os.path.isdir(os.path.join(root, 'k', 'audio')) else []
    for name, rules in KIT_PATCH.items():
        if name == 'demo':
            rules = rules + audio_rules
        if name in kit:
            js, extra = kit[name]
            for old, new in rules:
                if old not in js:
                    print(f'  ! kit/{name}.js: pattern not found: {old[:60]}')
                js = js.replace(old, new)
            kit[name] = (js, extra)

    # ---- strip external references from the HTML
    html = re.sub(r'<link rel="(?:preload|stylesheet|icon)"[^>]*/>', '', html)
    html = re.sub(r'<script[^>]*\bsrc="[^"]*"[^>]*></script>', '', html)
    html = inline_assets(html)

    m_html = re.search(r'<html([^>]*)>', html)
    m_body = re.search(r'<body([^>]*)>', html)
    head = html[html.index('<head>') + 6: html.index('</head>')]
    body = html[m_body.end(): html.rindex('</body>')]
    title = re.search(r'<title>(.*?)</title>', head)
    title = title.group(1) if title else 'Konstruo'
    if '--title' in sys.argv:
        title = sys.argv[sys.argv.index('--title') + 1]
    head = re.sub(r'<title>.*?</title>', '', head)
    head = re.sub(r'<meta (?:charSet|name="viewport")[^>]*/>', '', head)

    def attrs(s):
        return dict(re.findall(r'([a-zA-Z-]+)="([^"]*)"', s or ''))

    root_attrs, body_attrs = attrs(m_html.group(1)), attrs(m_body.group(1))
    boot = ('(function(){var d=document.documentElement,b=document.body;'
            + ''.join(f'd.setAttribute({k!r},{v!r});' for k, v in root_attrs.items())
            + ''.join(f'b&&b.setAttribute({k!r},{v!r});' for k, v in body_attrs.items())
            + '})();')

    parts = [
        '<meta charset="utf-8">',  # ignored inside the artifact frame, needed when opened as a plain file
        f'<title>{title}</title>',
        '<style>:root{padding:0!important}body{font:inherit;margin:0}</style>',
        '<style>' + '\n'.join(css_parts) + '</style>',
    ]
    if 'konstruo' in kit or os.path.exists(os.path.join(root, 'k/konstruo.css')):
        parts.append('<style>' + inline_assets(open(os.path.join(root, 'k/konstruo.css'), encoding='utf-8').read()) + '</style>')
    parts.append(head)
    parts.append(f'<script>{boot}</script>')
    parts.append(body)
    # links between the published modules + embedded sample recordings, then the shim
    parts.extend(shim_block(root, load_links(root)))
    if 'demo' in kit:
        parts.append(f'<script{kit["demo"][1]}>{esc_script(inline_assets(kit["demo"][0]))}</script>')
    for js in chunks:
        parts.append(f'<script>{esc_script(js)}</script>')
    # chunk keys must carry the same ?dpl= suffix the flight data uses; css chunks are inlined
    # above, so register them as already loaded
    dpl = re.search(r'\?dpl=([A-Za-z0-9_]+)', open(os.path.join(root, 'index.html'), encoding='utf-8').read())
    css_reg = ''.join(f'T.push(["static/chunks/{c}"]);' for c in sorted(os.listdir(chunk_dir)) if c.endswith('.css')) if turbo else ''
    parts.append('<script>' + (f'self.TURBOPACK_CHUNK_SUFFIX="?dpl={dpl.group(1)}";' if (dpl and turbo) else '')
                 + f'var T=(globalThis.TURBOPACK||(globalThis.TURBOPACK=[]));{css_reg}</script>')
    parts.append(f'<script>{esc_script(runtime)}</script>')
    for name, (js, extra) in kit.items():
        if name != 'demo':
            parts.append(f'<script{extra}>{esc_script(inline_assets(js))}</script>')

    text = '\n'.join(parts)
    check_shareable(text, out)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        f.write(text)
    print(f'{out}: {os.path.getsize(out)/1e6:.2f} MB, {len(chunks)+1} chunks, {len(uri_cache)} assets inlined')


if __name__ == '__main__':
    main()
