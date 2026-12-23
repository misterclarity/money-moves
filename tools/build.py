#!/usr/bin/env python3
"""Build Money Moves from src/.

    python3 tools/build.py [output folder]

index.html                 the website / installable app: sound effects embedded, music loaded from audio/
money-moves-offline.html   the same game as one self-contained file, music included
sw.js                      service worker; its version changes whenever a file it stores changes
manifest.webmanifest       name, icons and screenshots of the installed app
Only the Python standard library is needed.
"""
import base64, hashlib, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'src'), (sys.argv[1] if len(sys.argv) > 1 else ROOT)
GAME = ('content.js', 'core.js', 'de.js', 'device.js', 'game1.js', 'world.js', 'game2.js', 'net.js', 'game3.js')
STYLES = ('base.css', 'layout.css')

rd = lambda *p: open(os.path.join(*p), encoding='utf-8').read()
def wr(name, text):
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f: f.write(text)
def clips(folder):
    return {f[:-4]: base64.b64encode(open(os.path.join(folder, f), 'rb').read()).decode()
            for f in sorted(os.listdir(folder)) if f.endswith('.mp3')}

page, scene = rd(SRC, 'page.html'), rd(SRC, 'scene.html')
aframe = rd(SRC, 'vendor', 'aframe-v1.8.0.min.js')
qr = rd(SRC, 'vendor', 'qrcode.min.js') + '\n' + rd(SRC, 'vendor', 'jsqr.min.js')
css = '\n'.join(rd(SRC, f) for f in STYLES)
game = '\n'.join(rd(SRC, f) for f in GAME)
sfx, music = clips(os.path.join(SRC, 'sfx')), clips(os.path.join(ROOT, 'audio'))

def assemble(audio_js, head):
    s = page
    for lib in (aframe, qr, audio_js, game):
        assert '</script' not in lib.lower(), 'closing script tag inside inlined JS'
    s = s.replace('<!--__PWA_HEAD__-->', head, 1)
    s = s.replace('/*__AFRAME__*/', aframe, 1).replace('/*__QRLIBS__*/', qr, 1)
    s = s.replace('/*__CSS__*/', css, 1).replace('/*__SCENE__*/', scene, 1)
    return s.replace('/*__AUDIO__*/', audio_js, 1).replace('/*__GAME__*/', game, 1)   # game last: its text may contain markers

compact = lambda o: json.dumps(o, separators=(',', ':'))
fav = 'data:image/png;base64,' + base64.b64encode(open(os.path.join(ROOT, 'icons', 'favicon-64.png'), 'rb').read()).decode()
offline = assemble('window.MM_AUDIO = ' + compact(dict(sorted({**sfx, **music}.items()))) + ';', f'<link rel="icon" href="{fav}">')
wr('money-moves-offline.html', offline)

site = {'pwa': True, 'audioFiles': {c: f'audio/{c}.mp3' for c in music}}
head = '\n'.join([
    '<link rel="manifest" href="manifest.webmanifest">',
    '<link rel="icon" type="image/png" href="icons/favicon-64.png">',
    '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
    '<meta name="apple-mobile-web-app-title" content="Money Moves">',
])
index = assemble('window.MM_BUILD = ' + json.dumps(site) + ';\nwindow.MM_AUDIO = ' + compact(sfx) + ';', head)
wr('index.html', index)

icon = lambda name, size, purpose: {'src': f'icons/{name}.png', 'sizes': f'{size}x{size}', 'type': 'image/png', 'purpose': purpose}
def shot(name, form, label):
    """an entry for the install dialog, with the size read from the picture itself"""
    b = open(os.path.join(ROOT, 'icons', name + '.jpg'), 'rb').read(); i = 2
    while not (b[i] == 0xFF and 0xC0 <= b[i + 1] <= 0xC2): i += 2 + int.from_bytes(b[i + 2:i + 4], 'big')
    h, w = int.from_bytes(b[i + 5:i + 7], 'big'), int.from_bytes(b[i + 7:i + 9], 'big')
    return {'src': f'icons/{name}.jpg', 'sizes': f'{w}x{h}', 'type': 'image/jpeg', 'form_factor': form, 'label': label}
shots = [shot(*a) for a in (('shot-phone', 'narrow', 'Playing on a phone'), ('shot-wide', 'wide', 'Playing on a computer')) if os.path.exists(os.path.join(ROOT, 'icons', a[0] + '.jpg'))]
manifest = {
    'name': 'Money Moves', 'short_name': 'Money Moves', 'id': './',
    'description': 'A 3D board game that teaches teens budgeting, saving, investing and avoiding debt.',
    'start_url': './', 'scope': './', 'display': 'standalone', 'orientation': 'any', 'background_color': '#0d1626', 'theme_color': '#0d1626',
    'categories': ['education', 'games', 'finance'],
    'icons': [icon('icon-192', 192, 'any'), icon('icon-512', 512, 'any'), icon('icon-maskable-512', 512, 'maskable')],
    **({'screenshots': shots} if shots else {}),
}
manifest = json.dumps(manifest, indent=2, ensure_ascii=False)
wr('manifest.webmanifest', manifest)

core = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon-64.png']
sw = rd(SRC, 'sw.js')
h = hashlib.sha256()
for part in (index, manifest, sw): h.update(part.encode())
for folder in ('icons', 'audio'):
    for f in sorted(os.listdir(os.path.join(ROOT, folder))): h.update(open(os.path.join(ROOT, folder, f), 'rb').read())
version = h.hexdigest()[:10]
wr('sw.js', sw.replace('__VERSION__', version).replace('__CORE__', json.dumps(core)))

for name, text in (('index.html', index), ('money-moves-offline.html', offline)):
    left = [m for m in ('__AFRAME__', '__AUDIO__', '__QRLIBS__', '__CSS__', '__GAME__', '__SCENE__', '__PWA_HEAD__') if m in text]
    assert not left, f'{name}: {left} not filled in'
    print(f'{name:26} {len(text.encode())/1e6:.2f} MB')
print('service worker version    ', version)
