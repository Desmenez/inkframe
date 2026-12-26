"""Isolated Dev + Workspace pair with a mock ComfyUI. The source folder is only ever read."""
import hashlib, importlib, io, json, shutil, subprocess, sys, types
from pathlib import Path

DATA_DIRS = {'project', 'history058', 'input', 'output', 'temp', 'user', 'library', '__pycache__', '.git', 'tests', 'docs'}
SKIP_ROOT = {'.log', '.png', '.exe', '.pyc'}
PRESET = '8e1625774d9448b780da011d4cad6a1c'


def fingerprint(folder):
    return {str(p.relative_to(folder)): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in Path(folder).rglob('*') if p.is_file() and not {'.git', '__pycache__'} & set(p.relative_to(folder).parts)}


def make(source, box, port):
    """Copy code only into box/Dev, build the page there, and add an empty box/Workspace. Returns box/Dev."""
    source, box = Path(source).resolve(), Path(box).resolve() / 'Dev'
    assert source not in [box, *box.parents] and box not in source.parents, 'box must be outside the source'
    box.mkdir(parents=True)                       # fails if it exists: nothing is ever overwritten
    for p in source.rglob('*'):
        rel = p.relative_to(source)
        if not p.is_file() or DATA_DIRS & set(rel.parts): continue
        if len(rel.parts) == 1 and (p.suffix in SKIP_ROOT or p.name.startswith('episode')): continue
        (box / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(p, box / rel)
    subprocess.run([sys.executable, '-B', str(box / 'src' / 'build.py')], check=True, capture_output=True)   # always test src
    code = (box / 'ink058.py').read_text('utf-8-sig')
    assert '18784' in code and '18214' in code, 'ports moved: update box.py before testing'
    # port 1 = a real ComfyUI can never be reached, even if the mock is bypassed
    (box / 'ink058.py').write_text(code.replace('18784', str(port)).replace('18214', '1'), 'utf8')
    for d in ('history058', 'input', 'output', 'temp', 'user', 'library', 'v058/project'): (box.parent / 'Workspace' / d).mkdir(parents=True)
    return box


def load(box):
    """Import the copied server and replace only the ComfyUI API, models and background removal."""
    sys.path.insert(0, str(box))
    s = importlib.import_module('ink058')
    work = Path(box).parent / 'Workspace'         # never the real Workspace
    assert s.root == work and all(p.is_relative_to(work) for p in (s.doc, s.library, s.history, s.project))
    from PIL import Image, ImageOps
    s.graphs = []

    def api(path, data=None):
        if path == 'prompt':
            s.graphs.append(json.loads(json.dumps(data['prompt'])))
            return {'prompt_id': str(len(s.graphs))}
        if path.startswith('history/'):
            key = path.split('/')[1]
            sketch = Image.open(s.root / 'input' / s.graphs[int(key) - 1]['4']['inputs']['image']).convert('L')
            ImageOps.invert(sketch).save(s.root / 'output' / (key + '.png'))   # echo the sketch back
            return {key: {'outputs': {'10': {'images': [{'filename': key + '.png'}]}}}}
        return {'devices': [{'name': 'MOCK'}]}

    def cut(data):
        im = s.readpic(data['source']).convert('RGBA')
        im.putalpha(ImageOps.invert(im.convert('L')))
        return s.encode(im).encode()

    s.api, s.cut = api, cut
    s.models = lambda folder: ['mock.safetensors', 'animagine.safetensors', 'mock-lora.safetensors',
                               'LineAniRedmondV2-Lineart-LineAniAF.safetensors']
    s.time = types.SimpleNamespace(sleep=lambda t: None)
    white = s.encode(Image.new('L', (64, 64), 255))
    s.record(dict(model='mock.safetensors', lora='mock-lora.safetensors', mix=.55, steps=28, cfg=5.5, ink=0, seed=1,
                  strength=.3, prompt='SYNTHETIC', negative='', stylePower=.4, style=white, image=white), white, key=PRESET)
    return s


def png(s, size=(704, 1344), box=(200, 300, 500, 900)):
    from PIL import Image, ImageDraw
    im = Image.new('L', size, 255)
    ImageDraw.Draw(im).rectangle(box, fill=0)
    return s.encode(im)
