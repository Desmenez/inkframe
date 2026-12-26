"""INKFRAME regression T1-T5. See README.md.
python run.py [--source FOLDER] [--only T2] [--strict] [--write-baseline] [--write-golden]"""
import argparse, json, msvcrt, os, shutil, socket, stat, subprocess, sys, tempfile, threading, time
from pathlib import Path
sys.dont_write_bytecode = True
import box as boxes

here = Path(__file__).resolve().parent
EDGE = [Path(os.environ.get(v, 'C:/')) / tail for v in ('ProgramFiles(x86)', 'ProgramFiles', 'LOCALAPPDATA')
        for tail in ('Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe')]


def free_port():
    with socket.socket() as k:
        k.bind(('127.0.0.1', 0))
        return k.getsockname()[1]


def serve(folder, port, results, done):
    s = boxes.load(folder)
    page = folder / 'v058' / 'index.html'
    page.write_text(page.read_text('utf8') + '\n<script>' + (here / 'browser_tests.js').read_text('utf8') + '</script>', 'utf8')
    fault, asked, held = {'canvas': None}, {}, {}

    class Lost:                                    # the reply never reaches the browser
        def write(self, b): return len(b)
        def flush(self): pass
        def close(self): pass
        closed = False

    class Handler(s.Handler):
        def log_message(self, *a): pass
        def reply(self, data=b'ok'):
            self.send_response(200); self.end_headers(); self.wfile.write(data)
        def drop(self):
            self.close_connection = True
            try: self.connection.shutdown(socket.SHUT_RDWR)
            except OSError: pass
        def do_GET(self):
            asked[self.path] = asked.get(self.path, 0) + 1
            return self.reply(json.dumps(asked).encode()) if self.path == '/__asked' else self.handle_route()
        def do_POST(self):
            size = int(self.headers['Content-Length'])
            if self.path == '/__result':
                r = json.loads(self.rfile.read(size))
                if r.get('done'): done.set()
                else: results.append(r)
                return self.reply()
            if self.path == '/__fault':
                fault.update(json.loads(self.rfile.read(size)))
                return self.reply()
            if self.path == '/__preset':
                # hide: 'record' = the history file only, 'all' = also the program's own copy, '' = put everything back
                hide, off = json.loads(self.rfile.read(size))['hide'], s.root / 'temp'
                files = [s.history / (boxes.PRESET + '.json')] + ([s.root / 'library' / 'p-manga.json'] if hide != 'record' else [])
                for f in files:
                    a, b = (f, off / f.name) if hide else (off / f.name, f)
                    if a.exists(): a.replace(b)
                return self.reply()
            if self.path == '/__file':             # one file of the disposable project: hide, restore, damage, delete, lock, unlock, readonly or writable
                q = json.loads(self.rfile.read(size))
                f = s.folder / q['name']
                if q['do'] == 'hide': f.replace(s.root / 'temp' / f.name)
                elif q['do'] == 'restore': (s.root / 'temp' / f.name).replace(f)
                elif q['do'] == 'damage': f.write_bytes(f.read_bytes()[:40])
                elif q['do'] == 'delete': f.unlink(missing_ok=True)
                elif q['do'] in ('readonly', 'writable'): f.chmod(stat.S_IREAD if q['do'] == 'readonly' else stat.S_IWRITE)
                elif q['do'] == 'lock':            # the content is locked, as by a backup program: opening works, reading does not
                    held[f] = open(f, 'r+b'); msvcrt.locking(held[f].fileno(), msvcrt.LK_NBLCK, f.stat().st_size)
                elif q['do'] == 'unlock' and f in held: held.pop(f).close()
                return self.reply(json.dumps(f.exists()).encode())
            if self.path == '/__old':              # turn a new history record into the V0.5.8 format
                f = s.history / (json.loads(self.rfile.read(size))['id'] + '.json')
                old = json.loads(f.read_text('utf8')); old.pop('recipe', None); f.write_text(json.dumps(old), 'utf8')
                return self.reply()
            mode = fault['canvas'] if self.path == '/canvas' else None
            if mode:
                fault['canvas'] = None
                if mode == 'before': self.rfile.read(size); return self.drop()
                real, self.wfile = self.wfile, Lost()
                try: self.handle_route()          # commit for real, then lose the answer
                finally: self.wfile = real
                return self.drop()
            return self.handle_route()

    srv = s.ThreadingHTTPServer(('127.0.0.1', port), Handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def browser(folder, port, tmp, only, limit=240):
    exe = next((p for p in EDGE if p.exists()), None)
    if not exe: raise SystemExit('Edge/Chrome not found')
    results, done = [], threading.Event()
    srv = serve(folder, port, results, done)
    proc = subprocess.Popen([str(exe), '--headless=new', '--user-data-dir=' + str(tmp / 'edge'), '--no-first-run',
        '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking',
        '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--window-size=1500,1000',
        f'http://127.0.0.1:{port}/#{only}'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    finished = done.wait(limit)
    subprocess.run(['taskkill', '/T', '/F', '/PID', str(proc.pid)], capture_output=True)   # only the browser started here
    srv.shutdown(); srv.server_close()
    if not finished: results.append(dict(id='T0 browser finished', status='ERROR', info=f'no finish signal in {limit}s'))
    return results


def shard():
    """Child process: one disposable copy, one browser, a comma list of test prefixes."""
    source, tmp, only = sys.argv[2:5]
    port = free_port()
    print(json.dumps(browser(boxes.make(source, Path(tmp) / 'web', port), port, Path(tmp), only)))


def parallel(source, tmp, golden, wanted):
    """T2 waits on real timers, so it gets its own process next to the rest and the server tests."""
    port = free_port()
    side = boxes.make(source, tmp / 'server', port)
    jobs = {'server': ['server_tests.py', side, port] + (['--write-golden'] if golden else [])}
    for only in ([wanted] if wanted else ('T2', 'T1,T3,T4,T5')):
        (tmp / only[:2]).mkdir()
        jobs['browser ' + only] = ['run.py', '--shard', source, tmp / only[:2], only]
    procs = {}
    for name, args in jobs.items():
        out, err = open(tmp / (name[-2:] + '.out'), 'w+', encoding='utf8'), open(tmp / (name[-2:] + '.err'), 'w+', encoding='utf8')
        procs[name] = subprocess.Popen([sys.executable, '-B', str(here / args[0]), *map(str, args[1:])], stdout=out, stderr=err,
                                       env=dict(os.environ, PYTHONIOENCODING='utf8')), out, err
    results = []
    for name, (p, out, err) in procs.items():
        p.wait()
        for f in (out, err): f.seek(0)
        text, errors = out.read(), err.read()
        for f in (out, err): f.close()
        try: results += json.loads(text.splitlines()[-1])
        except Exception: results.append(dict(id=f'T0 {name} ran', status='ERROR', info=(errors or text)[-600:]))
    return results


def main():
    sys.stdout.reconfigure(encoding='utf8')
    a = argparse.ArgumentParser()
    a.add_argument('--source', default=str(here.parent))
    a.add_argument('--only', default='')
    for flag in ('strict', 'write-baseline', 'write-golden'): a.add_argument('--' + flag, action='store_true')
    a = a.parse_args()
    source = Path(a.source).resolve()
    before = boxes.fingerprint(source)
    tmp = Path(tempfile.mkdtemp(prefix='inkbox-'))
    try:
        built_page = (boxes.make(source, tmp / 'build', 1) / 'v058' / 'index.html').read_bytes()
        results = parallel(source, tmp, a.write_golden, a.only)
    finally:
        for _ in range(20):
            shutil.rmtree(tmp, ignore_errors=True)
            if not tmp.exists(): break
            time.sleep(.25)
    if a.only: results = [r for r in results if r['id'].startswith((a.only, 'T0'))]
    same = boxes.fingerprint(source) == before
    results.append(dict(id='T0 source folder unchanged', status='PASS' if same else 'FAIL',
                        info='' if same else 'source changed during the run (is INKFRAME open?)'))
    page = source / 'v058' / 'index.html'
    built = page.exists() and page.read_bytes() == built_page
    results.append(dict(id='T0 v058/index.html is built from src', status='PASS' if built else 'FAIL',
                        info='' if built else 'INKFRAME would open an old page: run src/build.py'))
    results.sort(key=lambda r: r['id'])
    base_file = here / 'baseline.json'
    base = json.loads(base_file.read_text('utf8')) if base_file.exists() else {}
    bad = fixed = known = 0
    for r in results:
        old = base.get(r['id'])
        if r['status'] == 'PASS': tag = 'FIXED' if old == 'FAIL' else 'PASS'; fixed += tag == 'FIXED'
        elif r['status'] == 'FAIL' and old == 'FAIL': tag = 'KNOWN'; known += 1
        else: tag = r['status']; bad += 1
        print(f"{tag:6} {r['id']}" + (f"\n         {r['info']}" if r.get('info') else ''))
    missing = [] if a.only else sorted(set(base) - {r['id'] for r in results})
    for m in missing: print('MISSING', m)
    print(f"\n{len(results)} tests | pass {sum(r['status'] == 'PASS' for r in results)} | known {known} | fixed {fixed} | NEW PROBLEMS {bad + len(missing)}")
    if a.write_baseline:
        if a.only or any(r['status'] == 'ERROR' for r in results): raise SystemExit('baseline not written')
        base_file.write_text(json.dumps({r['id']: r['status'] for r in results}, indent=1, ensure_ascii=False), 'utf8')
        print('baseline written'); return 0
    return 1 if bad or missing or (a.strict and known) else 0


if __name__ == '__main__': sys.exit(shard() if sys.argv[1:2] == ['--shard'] else main())
