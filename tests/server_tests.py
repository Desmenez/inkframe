"""Server side of T2, T3 and T5. Started by run.py inside a disposable copy."""
import contextlib, io, json, msvcrt, re, sys, threading, traceback, urllib.error, urllib.request, stat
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


def files(pattern='project.*'):
    return {f.name: f.read_bytes() for f in s.folder.glob(pattern) if f.is_file()}


def saved(*names):
    """A fresh project saved once per name: the last is the main file, the one before it is the .bak."""
    clear()
    for i, name in enumerate(names): check(http('/canvas', doc(name, i))[0] == 200, 'setup save failed')


def opened():
    code, body = http('/canvas')
    check(code == 200, f'GET /canvas -> {code}')
    return json.loads(body)


WRONG = {'cut short': lambda b: b[:40], 'empty': lambda b: b'', 'zero bytes': lambda b: bytes(len(b)), 'not a project': lambda b: b'{"revision": 9}',
         'layer without tiles': lambda b: b.replace(b'"tiles"', b'"tilez"'), 'JSON null': lambda b: b'null'}


@test('T2.12 after a recovery saving works, damaged file and good .bak are kept [S3]')
def _():
    for label, harm in WRONG.items():
        saved('one', 'two')
        bak, bad = files()['project.bak'], harm(s.doc.read_bytes())
        s.doc.write_bytes(bad)
        page = opened()
        check(page['layers'][0]['name'] == 'one' and page.get('recovered') is True, f'{label}: page not told about the backup')
        check(files() == {'project.inkframe': bad, 'project.bak': bak}, f'{label}: opening changed a file')
        for i in (1, 2):
            code, rev = http('/canvas', dict(page, files={}, layers=doc(f'new {i}', 0)['layers']))
            check(code == 200, f'{label}: save {i} after recovery -> {code}')
            page['revision'] = int(rev)
            check(bad in files('project.damaged-*').values(), f'{label}: damaged file not kept')
            if i == 1: check(files()['project.bak'] == bak, f'{label}: good .bak overwritten')
        check(len(files('project.damaged-*')) == 1, f'{label}: more than one kept file')
        page = opened()
        check(page['layers'][0]['name'] == 'new 2' and 'recovered' not in page, f'{label}: new work not opened normally')
        check(json.loads(files()['project.bak'])['layers'][0]['name'] == 'new 1', f'{label}: .bak not renewed')


@test('T2.13 main file missing: the .bak is opened, not an empty project [S3]')
def _():
    saved('one', 'two')
    s.doc.unlink()
    page = opened()
    check(page and page['layers'][0]['name'] == 'one' and page.get('recovered'), 'opened as empty')
    check(http('/canvas', doc('blank', 0))[0] != 200, 'an empty new project replaced it')
    check(http('/canvas', dict(page, files={}))[0] == 200 and opened()['layers'][0]['name'] == 'one', 'cannot save after recovery')


@test('T2.14 both files damaged: error, nothing opened or overwritten [S3]')
def _():
    def refused(label):
        was = files()
        code, _ = http('/canvas')
        check(code == 500, f'{label}: GET /canvas -> {code}')
        for rev in (0, 1, 2): check(http('/canvas', doc('blank', rev))[0] != 200, f'{label}: save with revision {rev} accepted')
        check(files() == was, f'{label}: files changed')
    saved('one', 'two'); s.doc.write_bytes(b'{oops'); s.doc.with_suffix('.bak').write_bytes(b''); refused('both damaged')
    saved('one'); s.doc.write_bytes(b'{oops'); refused('damaged, no .bak')
    saved('one', 'two'); s.doc.unlink(); s.doc.with_suffix('.bak').write_bytes(b'{oops'); refused('missing, .bak damaged')


@contextlib.contextmanager
def locked(path, how='content'):
    """content = byte-range lock: opening works, reading fails. open = only held open: reading works, replacing fails."""
    f = open(path, 'r+b')
    try:
        if how == 'content': msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, max(1, path.stat().st_size))
        yield f
    finally: f.close()


def says(reason, answer, label):
    check(answer[0] == 500 and reason.encode() in answer[1], f'{label}: {answer[0]} without "{reason}"')


@test('T2.15 main file opened by another program without sharing: told as locked, nothing changed [S3]')
def _():
    import ctypes
    saved('one', 'two')
    was, k = files('*'), ctypes.WinDLL('kernel32', use_last_error=True)
    k.CreateFileW.restype, k.CreateFileW.argtypes = ctypes.c_void_p, [ctypes.c_wchar_p, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_void_p, ctypes.c_uint32, ctypes.c_uint32, ctypes.c_void_p]
    k.CloseHandle.argtypes = [ctypes.c_void_p]
    handle = k.CreateFileW(str(s.doc), 0x80000000, 0, None, 3, 0, None)      # no sharing
    check(handle not in (None, ctypes.c_void_p(-1).value), 'could not lock the file')
    try:
        says('locked', http('/canvas'), 'open')
        for rev in (1, 2): says('locked', http('/canvas', doc('page', rev)), f'save with revision {rev}')
    finally: k.CloseHandle(handle)
    check(files('*') == was, 'a file changed')
    check(opened()['layers'][0]['name'] == 'two', 'main file not used after it was released')


@test('T2.21 content of the project locked (byte range): no backup, no rename, the page saves after the release [S3]')
def _():
    saved('one', 'two', 'three')
    was = files('*')
    with locked(s.doc):
        try: s.doc.read_bytes(); raise Fail('setup: the lock does not stop reading')
        except PermissionError: pass
        says('locked', http('/canvas'), 'open')
        for rev in (2, 3): says('locked', http('/canvas', dict(doc('page', rev), writer='A', seq=rev)), f'save with revision {rev}')
    check(files('*') == was, 'a file changed')
    page = opened()
    check(page['layers'][0]['name'] == 'three' and 'recovered' not in page, 'main file not used after the release')
    check(http('/canvas', dict(doc('page', 3), writer='A', seq=4))[0] == 200 and opened()['layers'][0]['name'] == 'page', 'the page cannot save after the release')
    check(not files('project.damaged-*'), 'a good file was renamed as damaged')
    s.doc.write_bytes(b'{oops')
    was = files('*')
    with locked(s.doc.with_suffix('.bak')): says('locked', http('/canvas'), 'main damaged, .bak locked')
    check(files('*') == was and opened().get('recovered'), 'backup not used after the release')


@test('T2.22 a lock that ends within a moment is not noticed: reading is tried again [S3]')
def _():
    sleep = s.time.sleep                           # the test box replaces it: waiting is where the lock ends
    try:
        for tries in (1, 2):
            saved('one', 'two')
            for label, ask in (('open', lambda: http('/canvas')), ('save', lambda: http('/canvas', doc('page', 2)))):
                with locked(s.doc) as f:
                    waits = []
                    def wait(t):
                        waits.append(t)
                        if len(waits) == tries: f.close()
                    s.time.sleep = wait
                    code, _ = ask()
                    s.time.sleep = sleep
                check(code == 200, f'{label}: {code} although the lock ended at wait {tries}')
                check(len(waits) == tries and .05 <= sum(waits) <= 2, f'{label}: waits {waits}')
    finally: s.time.sleep = sleep


@test('T2.36 read-only main file or .bak: told as such, nothing written, saved after the release [S4]')
def _():
    bak = s.doc.with_suffix('.bak')
    for label, fixed in (('main', [s.doc]), ('.bak', [bak]), ('both', [s.doc, bak])):
        saved('one', 'two')
        was, png = files('*'), s.encode(s.Image.new('L', (8, 8), 7))
        new = dict(doc('page', 2, {'0,0': dict(id=s.hashlib.sha256(s.base64.b64decode(png.split(',')[1])).hexdigest(), box=[0, 0, 8, 8])}), writer='A', seq=1)
        new['files'] = {new['layers'][0]['tiles']['0,0']['id']: png}
        for f in fixed: f.chmod(stat.S_IREAD)
        try:
            check(opened()['layers'][0]['name'] == 'two', f'{label}: cannot be opened')
            for _ in range(3): says(' '.join(['readonly', *(f.name for f in fixed)]), http('/canvas', new), label)
            check(files('*') == was, f'{label}: a file changed')
            says('revision', http('/canvas', doc('other tab', 1)), f'{label}: old tab')
        finally:
            for f in fixed: f.chmod(stat.S_IWRITE)
        check(http('/canvas', new)[0] == 200 and opened()['layers'][0]['name'] == 'page', f'{label}: cannot save after the release')
        check(json.loads(bak.read_bytes())['layers'][0]['name'] == 'two', f'{label}: .bak is not the state before')
    saved('one', 'two')                            # a read-only file that saving does not touch must not stop it
    s.doc.write_bytes(b'{oops')
    bak.chmod(stat.S_IREAD)
    try: check(http('/canvas', doc('page', 1))[0] == 200, 'work after a recovery refused')
    finally: bak.chmod(stat.S_IWRITE)
    check(opened()['layers'][0]['name'] == 'page', 'not saved')


@test('T2.23 a lock that starts during a save leaves a good main file and a good .bak [S3]')
def _():
    good = lambda name: json.loads(files()[name])['layers'][0]['name']
    real = s.tile_ids
    for how in ('content', 'open'):
        saved('one', 'two')
        with contextlib.ExitStack() as stack:
            def late(data):                        # called for the new project after the old one was read
                if data['layers'][0]['name'] == 'page' and not held: held.append(stack.enter_context(locked(s.doc, how)))
                return real(data)
            held = []
            s.tile_ids = late
            try: says('locked', http('/canvas', doc('page', 2)), how)
            finally: s.tile_ids = real
            check(held, 'setup: never locked')
        check(good('project.inkframe') == 'two', f'{how}: main file changed')
        check(good('project.bak') in ('one', 'two'), f'{how}: .bak damaged')
        check(http('/canvas', doc('page', 2))[0] == 200 and opened()['layers'][0]['name'] == 'page', f'{how}: cannot save after the release')


@test('T2.24 damaged picture files: replaced when sent, refused when new, no obstacle in saved work [S3]')
def _():
    import base64, hashlib
    url = boxes.png(s, (12, 12), (1, 1, 5, 5))
    raw = base64.b64decode(url.split(',')[1])
    k = hashlib.sha256(raw).hexdigest()
    f = s.folder / (k + '.png')
    tiles, up = {'0,0': dict(id=k, box=[0, 0, 9, 9])}, {k: url}
    put = lambda rev, t, sent={}: http('/canvas', dict(doc('p', rev, t), files=sent))
    for label, bad in (('empty', b''), ('half', raw[:len(raw) // 2]), ('zeros', bytes(len(raw)))):
        clear(); f.write_bytes(bad)
        says('tile ' + k, put(0, tiles), f'{label}: new reference')
        check(files('*') == {f.name: bad}, f'{label}: a refused save changed a file')
        check(put(0, tiles, up)[0] == 200 and f.read_bytes() == raw, f'{label}: sent picture does not replace the file')
        f.write_bytes(bad)                         # now it is damaged in saved work
        for rev, t, step in ((1, tiles, 'same project'), (2, {}, 'removed'), (3, {}, 'saved without it'), (4, tiles, 'undo of the removal')):
            check(put(rev, t)[0] == 200, f'{label}: saving is blocked: {step}')
        check(put(5, tiles, up)[0] == 200 and f.read_bytes() == raw, f'{label}: not repaired in saved work')
    read, seen = s.read_doc, []
    s.read_doc = lambda p: (seen.append(p.name), read(p))[1]
    try: check(put(6, tiles)[0] == 200, 'autosave failed')
    finally: s.read_doc = read
    check(not [n for n in seen if n.endswith('.png')], f'an autosave without changed pictures reads {seen}')
    check(put(7, {})[0] == 200, 'setup save failed')
    with locked(f): says('locked', put(8, tiles), 'new reference to a locked picture')
    check(put(8, tiles)[0] == 200, 'good picture refused after the release')


@test('T2.16 pictures already lost from saved work do not block saving, new ones do [S3]')
def _():
    import base64, hashlib
    clear()
    raw = {}
    for name, size in dict(old=(8, 8), mask=(9, 9), new=(10, 10)).items():
        url = boxes.png(s, size, (1, 1, 4, 4))
        raw[name] = hashlib.sha256(base64.b64decode(url.split(',')[1])).hexdigest(), url
    tile = lambda name: dict(id=raw[name][0], box=[0, 0, 9, 9])
    put = lambda rev, names, up=(), mask={}: http('/canvas', dict(doc('p', rev, {f'{i},0': tile(n) for i, n in enumerate(names)}),
        files={raw[n][0]: raw[n][1] for n in up}, layers=[dict(doc('p', rev, {f'{i},0': tile(n) for i, n in enumerate(names)})['layers'][0], mask=mask)]))
    check(put(0, ['old'], ['old', 'mask'], {'0,0': tile('mask')})[0] == 200, 'setup save failed')
    for n in ('old', 'mask'): (s.folder / (raw[n][0] + '.png')).unlink()
    check(put(1, ['old'], mask={'0,0': tile('mask')})[0] == 200, 'saving the same project is blocked')
    check(put(2, ['old', 'new'], ['new'], {'0,0': tile('mask')})[0] == 200, 'saving new work is blocked')
    check(put(3, ['new'])[0] == 200, 'removing the lost picture is blocked')
    check(put(4, ['new'])[0] == 200, 'setup save failed')
    check(put(5, ['old', 'new'], mask={'0,0': tile('mask')})[0] == 200, 'undo of the removal is blocked')
    was = files()
    for label, names, extra in (('tile', ['old', 'new', 'x'], {}), ('mask', ['new'], {'0,0': dict(id='c' * 64, box=[0, 0, 9, 9])})):
        raw['x'] = 'd' * 64, ''
        check(put(6, names, mask=extra)[0] != 200, f'new missing {label} accepted')
    check(files() == was, 'a refused save changed a file')
    versions = dict(doc('p', 6), versions=[doc('v', 0, {'0,0': dict(id='e' * 64, box=[0, 0, 9, 9])})['layers'][0]])
    check(http('/canvas', versions)[0] != 200, 'missing picture in an older version accepted')
    check('lost' not in opened(), 'server bookkeeping sent to the page')


@test('T2.17 a page that was open when the main file got damaged can save, a stale tab cannot [S3]')
def _():
    saved('one', 'two', 'three')                   # main 3, .bak 2
    s.doc.write_bytes(b'{oops')
    code, rev = http('/canvas', dict(doc('still open', 3), writer='A', seq=1))
    check(code == 200 and opened()['layers'][0]['name'] == 'still open', 'the open page is refused')
    for old in (2, 3): check(http('/canvas', dict(doc('stale tab', old), writer='B', seq=1))[0] != 200, f'stale tab with revision {old} accepted')
    saved('one', 'two', 'three')
    s.doc.write_bytes(b'{oops')
    code, rev = http('/canvas', dict(doc('reopened', 2), writer='A', seq=1))
    check(code == 200 and int(rev) > 3, f'revision {rev.decode()} may match a tab that is still open')
    check(http('/canvas', dict(doc('stale tab', 3), writer='B', seq=1))[0] != 200, 'stale tab accepted after recovery')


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


@test('T5.8 every kind of bad history record is skipped and its file is kept')
def _():
    full = json.loads(next(iter(s.history.glob('*.json'))).read_bytes())
    good = [a['id'] for a in s.listing()]
    bad = {'empty': b'', 'zeros': bytes(50), 'cut': json.dumps(full).encode()[:200], 'list': b'[]', 'null': b'null', 'number': b'7', 'latin': b'{"id":"\xff"}',
           'badid': json.dumps(dict(full, id=None)).encode()}
    bad.update({'no' + k: json.dumps({a: b for a, b in full.items() if a != k}).encode() for k in ('id', 'date', 'seed', 'strength', 'model', 'thumb', 'ink')})
    paths = {s.history / f'bad_{k}.json': v for k, v in bad.items()}
    odd = s.history / 'odd.json'                    # complete, but the date has another type: still listed
    try:
        for f, raw in paths.items(): f.write_bytes(raw)
        odd.write_text(json.dumps(dict(full, id='odd', date=20260101)))
        code, body = http('/history')
        check(code == 200, f'GET /history -> {code}')
        got = sorted(a['id'] for a in json.loads(body))
        check(got == sorted(good + ['odd']), f'listed {got}')
        check(all(f.read_bytes() == raw for f, raw in paths.items()), 'a bad file was changed')
    finally:
        for f in [*paths, odd]: f.unlink(missing_ok=True)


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


@test('T5.11 pose map: every joint hidden, one joint left, all joints on one pixel, 0.5 px apart [P1]')
def _():
    n = len(s.graphs)
    s.generate(payload(pose=.8, points=[None] * 18))
    check(len(s.graphs) == n + 1, 'no graph without joints')
    one = pose([None] * 4 + [[200, 300]] + [None] * 13)
    check(one.getbbox() == (195, 295, 206, 306), f'one joint drawn at {one.getbbox()}')
    check(pose([[200, 300]] * 18).getbbox() == (195, 295, 206, 306), 'joints on one pixel')
    p = [list(v) for v in POINTS]; p[3] = [p[2][0] + .5, p[2][1]]
    check(sum(pose(p).getpixel(tuple(POINTS[7]))) > 200, 'other joints lost')


@test('T5.12 pose map: hiding a joint removes only that joint and its bones [P1]')
def _():
    from PIL import ImageChops
    whole = pose(POINTS)
    for i, ends in {4: (3, 4), 7: (6, 7)}.items():
        p = [list(v) for v in POINTS]; p[i] = None
        x0, y0, x1, y1 = ImageChops.difference(whole, pose(p)).getbbox()
        a, b = (POINTS[k] for k in ends)
        check(x0 >= min(a[0], b[0]) - 7 and y0 >= min(a[1], b[1]) - 7 and x1 <= max(a[0], b[0]) + 8 and y1 <= max(a[1], b[1]) + 8, f'joint {i}: other bones changed')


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
