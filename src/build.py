"""src/index.base.html + ui06 + pose3d (3D figure) -> v058/index.html (same input gives the same bytes).
Edit the files in src, close INKFRAME, then run: python -B src/build.py"""
import hashlib, re
from pathlib import Path
src = Path(__file__).resolve().parent
VERSION = '0.6.0'
page = (src / 'index.base.html').read_bytes().decode('utf8')
read = lambda *names: [(src / f).read_text('utf8') for f in names]
css = read('ui06.css', 'pose3d-panel.css', 'pose3d-app.css', 'pad.css', 'plan.css')
js = read('letters.js', 'panels.js', 'ui06.js', 'story.js', 'rescue.js', 'pose3d.js', 'pose3d-edit.js', 'pose3d-presets.js', 'pose3d-panel.js', 'pose3d-app.js')
plan = read('plan.js', 'words.js')           # panels from the script and their words for the AI: after story.js
pad = read('pad.js', 'pad.css')              # writing the story: in both pages
if 'UI 06' in page: raise SystemExit('index.base.html already contains the UI')
app = js[0] + js[1] + js[2] + js[3] + js[4] + js[-1] + ''.join(plan)          # those that use controls of the page
# every control the layout moves must exist, otherwise stop
ids = set(re.findall(r"\$\('([A-Za-z0-9]+)'\)", app)) | set(re.findall(r"(?:label|retitle|chips)\('([A-Za-z0-9]+)'", app))
missing = [i for i in sorted(ids - set(re.findall(r"id: '([A-Za-z0-9]+)'", app)))
           if not re.search(r"""\bid=(["']?)%s\1[\s>"']|\.id='%s'""" % (i, i), page)]
if missing: raise SystemExit('controls missing: ' + ', '.join(missing))
if any(page.count(t % VERSION) != 1 for t in ('<title>INKFRAME %s ', 'FRAME</em> %s</b>')): raise SystemExit('index.base.html does not show version ' + VERSION)
out = page.rstrip() + ''.join(f'\n<style>\n{c.rstrip()}\n</style>' for c in css) + ''.join(f'\n<script>\n{j.rstrip()}\n</script>' for j in js[:3] + pad[:1] + js[3:] + plan) + '\n'
(src.parent / 'v058' / 'index.html').write_bytes(out.encode('utf8'))
# the first page exports with the drawing code of the canvas, so both give the same pictures
home = (src / 'home.html').read_bytes().decode('utf8')
paint = [re.findall(p, page, re.S | re.M) for p in (r'^function matrix\(l\)[^\r\n]*', r'^function world\(l,x,y\)[^\r\n]*', r'^function composite\(l,k\).*?^return waits\}')]
if any(len(p) != 1 for p in paint) or any(home.count(k) != 1 for k in ('/*RENDER*/', '/*PAD*/', '/*PADCSS*/')): raise SystemExit('home.html: drawing code not found')
home = home.replace('/*PADCSS*/', pad[1].rstrip()).replace('/*PAD*/', pad[0].rstrip())
(src.parent / 'v058' / 'home.html').write_bytes(home.replace('/*RENDER*/', '\n'.join(p[0] for p in paint).replace('\r\n', '\n')).encode('utf8'))
print('built', VERSION, hashlib.sha256(out.encode('utf8')).hexdigest()[:16].upper())
