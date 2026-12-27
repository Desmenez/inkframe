"""src/index.base.html + ui06.css + ui06.js -> v058/index.html (same input gives the same bytes).
Edit the files in src, close INKFRAME, then run: python -B src/build.py"""
import hashlib, re
from pathlib import Path
src = Path(__file__).resolve().parent
VERSION = '0.5.10'
page = (src / 'index.base.html').read_bytes().decode('utf8')
css, js = ((src / f).read_text('utf8') for f in ('ui06.css', 'ui06.js'))
if 'UI 06' in page: raise SystemExit('index.base.html already contains the UI')
# every control the layout moves must exist, otherwise stop
ids = set(re.findall(r"\$\('([A-Za-z0-9]+)'\)", js)) | set(re.findall(r"(?:label|retitle|chips)\('([A-Za-z0-9]+)'", js))
missing = [i for i in sorted(ids - set(re.findall(r"id: '([A-Za-z0-9]+)'", js)))
           if not re.search(r"""\bid=(["']?)%s\1[\s>"']|\.id='%s'""" % (i, i), page)]
if missing: raise SystemExit('controls missing: ' + ', '.join(missing))
if any(page.count(t % VERSION) != 1 for t in ('<title>INKFRAME %s ', 'FRAME</em> %s</b>')): raise SystemExit('index.base.html does not show version ' + VERSION)
out = page.rstrip() + '\n<style>\n' + css + '</style>\n<script>\n' + js + '</script>\n'
(src.parent / 'v058' / 'index.html').write_bytes(out.encode('utf8'))
print('built', VERSION, hashlib.sha256(out.encode('utf8')).hexdigest()[:16].upper())
