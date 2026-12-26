"""Server side of T2, T3 and T5. Started by run.py inside a disposable copy."""
import contextlib, io, json, re, sys, threading, traceback, urllib.error, urllib.request
from pathlib import Path
sys.dont_write_bytecode = True
here = Path(__file__).resolve().parent
sys.path.insert(0, str(here))
import box as boxes

box, port = Path(sys.argv[1]), int(sys.argv[2])
s = boxes.load(box)
from PIL import Image
results = []


class Fail(Exception): pass
def check(ok, info):
    if not ok: raise Fail(info)


def test(name):
    def run(fn):
        try: info = fn() or ''; status = 'PASS'
        except Fail as e: status, info = 'FAIL', str(e)
        except Exception: status, info = 'ERROR', traceback.format_exc()[-500:]
        results.append(dict(id=name, status=status, info=info))
    return run


class Quiet(s.Handler):
    def log_message(self, *a): pass
srv = s.ThreadingHTTPServer(('127.0.0.1', port), Quiet)
threading.Thread(target=srv.serve_forever, daemon=True).start()


def http(path, data=None):
    q = urllib.request.Request(f'http://127.0.0.1:{port}{path}', json.dumps(data).encode() if data is not None else None,
                               {'Origin': f'http://127.0.0.1:{port}'})
    try:
        with urllib.request.urlopen(q, timeout=20) as r: return r.status, r.read()
    except urllib.error.HTTPError as e: return e.code, e.read()


def doc(name, revision, tiles=None):
    return dict(w=1600, h=3000, slice=1280, revision=revision, files={}, activeLayer='a',
                layers=[dict(name=name, id='a', tiles=tiles or {}, mask={}, x=0, y=0, s=1, r=0, fx=1, fy=1, alpha=100,
                             blend='source-over', visible=True, locked=False, group='')])


def clear():
    for f in s.folder.iterdir(): f.unlink()


@test('T2.6 damaged project opens from .bak [S3]')
def _():
    clear()
    check(http('/canvas', doc('one', 0))[0] == 200 and http('/canvas', doc('two', 1))[0] == 200, 'setup save failed')
    check(s.doc.with_suffix('.bak').exists(), 'no .bak after two saves')
    s.doc.write_bytes(s.doc.read_bytes()[:40])
    code, body = http('/canvas')
    try: name = json.loads(body)['layers'][0]['name']
    except Exception: raise Fail(f'GET /canvas -> {code}, unreadable project, .bak ignored')
    check(name in ('one', 'two'), name)


@test('T2.7 project that points to a missing tile is refused [S3]')
def _():
    clear()
    code, _ = http('/canvas', doc('x', 0, {'0,0': dict(id='a' * 64, box=[0, 0, 9, 9])}))
    check(code != 200, 'saved a project whose tile file does not exist')


@test('T2.8 stale revision is refused and data kept')
def _():
    clear()
    http('/canvas', doc('mine', 0))
    code, _ = http('/canvas', doc('other tab', 0))
    check(code != 200, 'stale save accepted')
    check(json.loads(http('/canvas')[1])['layers'][0]['name'] == 'mine', 'data overwritten')


@test('T5.1 one bad history record does not hide the others')
def _():
    good = {a['id'] for a in s.listing()}
    f = s.history / 'broken.json'
    for label, text in (('incomplete', '{"id":"broken"}'), ('not JSON', '{oops')):
        f.write_text(text)
        try:
            code, body = http('/history')
            check(code == 200, f'{label} record: GET /history -> {code}')
            check(good <= {a['id'] for a in json.loads(body)}, f'{label} record: good records missing')
        finally: f.unlink()


@test('T5.2 missing tile gives an HTTP error, server stays up')
def _():
    check(http('/tile/' + 'b' * 64)[0] >= 400, 'missing tile returned success')
    check(http('/models')[0] == 200, 'server stopped answering')


def payload(**kw):
    return dict(dict(model='animagine.safetensors', lora='LineAniRedmondV2-Lineart-LineAniAF.safetensors', style='',
        pose=0, ref='', weight=0, seed=3230917364, strength=.16, image=boxes.png(s), prompt='LineAniAF, test', negative='color',
        mix=.25, ink=85, cfg=6.5, steps=28, presetName='dark', direction='front', directionPower=1, action='',
        stylePower=0, subject='human'), **kw)


POINTS = [[369, 340], [369, 420], [285, 435], [228, 550], [180, 664], [450, 432], [516, 526], [586, 629], [317, 631], [303, 769],
          [286, 908], [415, 627], [444, 763], [464, 902], [345, 325], [383, 324], [322, 335], [404, 333]]


def pose(points):
    n = len(s.graphs)
    try: s.generate(payload(pose=.8, points=points))
    except (ZeroDivisionError, TypeError, ValueError) as e: raise Fail(f'{type(e).__name__}: {e}')
    g = s.graphs[-1]
    check(len(s.graphs) == n + 1 and g['8']['inputs']['positive'] == ['18', 0], 'pose ControlNet not connected')
    im = Image.open(s.root / 'input' / g['16']['inputs']['image']).convert('RGB')
    check(im.size == (704, 1344) and im.getbbox(), 'pose map empty or wrong size')
    return im


@test('T5.3 pose map: 18 separate joints')
def _():
    im = pose(POINTS)
    for i in (4, 7, 10, 13): check(sum(im.getpixel(tuple(POINTS[i]))) > 200, f'joint {i} not at its coordinate')


@test('T5.4 pose map: joints on the same pixel [P1]')
def _():
    p = [list(v) for v in POINTS]; p[3] = p[2]
    check(sum(pose(p).getpixel(tuple(POINTS[7]))) > 200, 'other joints lost')


@test('T5.5 pose map: hidden joints are null [P1]')
def _():
    p = [list(v) for v in POINTS]
    for i in (0, 14, 15, 16): p[i] = None
    check(sum(pose(p).getpixel(tuple(POINTS[7]))) > 200, 'other joints lost')


@test('T5.6 pose:0 graphs equal V0.5.8')
def _():
    white, mask = boxes.png(s, (640, 640)), Image.new('L', (704, 1344))
    mask.paste(255, (300, 400, 400, 500))
    got = {}
    for name, p in dict(dark=payload(), p11=payload(style=white, stylePower=.4, mix=.55),
                        repair=payload(source=boxes.png(s), mask=s.encode(mask), instruction='fix', denoise=.6, strength=0)).items():
        s.generate(p)
        got[name] = json.loads(re.sub(r'[0-9a-f]{32}\.png', 'FILE.png', json.dumps(s.graphs[-1])))
    f = here / 'golden_graphs.json'
    if '--write-golden' in sys.argv: f.write_text(json.dumps(got, indent=1, sort_keys=True), 'utf8')
    want = json.loads(f.read_text('utf8'))
    for name in got: check(got[name] == want[name], f'graph "{name}" changed')


srv.shutdown()
print(json.dumps(results))
