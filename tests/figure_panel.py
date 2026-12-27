"""The 3D figure panel inside INKFRAME, with real mouse and keyboard input, saved and opened again through the real server.
Run:  E:\\INKFRAME-Studio\\Engine\\.venv\\Scripts\\python.exe -B tests\\figure_panel.py [--source FOLDER] [--shots FOLDER] [--breaks]
Everything runs in a disposable copy with an empty Workspace, a mock ComfyUI and its own browser. --breaks damages the page on purpose and must be noticed."""
import asyncio, base64, json, shutil, socket, subprocess, sys, tempfile, threading, time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import aiohttp

sys.dont_write_bytecode = True
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, str(Path(__file__).resolve().parent))
import box as boxes
arg = lambda name: Path(sys.argv[sys.argv.index(name) + 1]).resolve() if name in sys.argv else None
DEV, SHOTS = arg('--source') or Path(__file__).resolve().parent.parent, arg('--shots')
EDGE = next(p for p in (Path(r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'), Path(r'C:\Program Files\Microsoft\Edge\Application\msedge.exe')) if p.exists())
CTRL, SHIFT = 2, 8
# everything of INKFRAME that a shortcut can change
STATE = '''JSON.stringify([tool,mirror,space,turn,n,undo.length,redo.length,d.layers.length,d.layers.map(l=>[l.name,l.visible,Object.keys(l.tiles).length]),z,ox,oy,penSet(),color,$('panelAI').hidden,document.body.className])'''
VK = {'Space': 32, 'Digit0': 48, 'BracketLeft': 219, 'BracketRight': 221, 'Tab': 9, 'Escape': 27, 'Enter': 13}


class Page:
    def __init__(self, ws): self.ws, self.n, self.wait, self.errors = ws, 0, {}, []
    async def listen(self):
        async for m in self.ws:
            m = json.loads(m.data)
            if m.get('id') in self.wait: self.wait.pop(m['id']).set_result(m)
            elif m.get('method') == 'Runtime.exceptionThrown': self.errors.append(m['params']['exceptionDetails'].get('exception', {}).get('description', '?')[:300])
            elif m.get('method') == 'Page.javascriptDialogOpening': asyncio.ensure_future(self('Page.handleJavaScriptDialog', accept=True))
    async def __call__(self, method, **p):
        self.n += 1; f = self.wait[self.n] = asyncio.get_running_loop().create_future(); await self.ws.send_str(json.dumps(dict(id=self.n, method=method, params=p)))
        r = await asyncio.wait_for(f, 20); assert 'error' not in r, (method, r); return r['result']
    async def js(self, code):
        r = await self('Runtime.evaluate', expression=code, awaitPromise=True, returnByValue=True); assert 'exceptionDetails' not in r, (code[:90], r['exceptionDetails'].get('exception', {}).get('description')); return r['result'].get('value')
    async def until(self, code, what, seconds=8):
        for _ in range(int(seconds / .05)):
            if await self.js(code): return
            await asyncio.sleep(.05)
        raise AssertionError(f'{what} | {await self.js("$(`status`).textContent")}')
    async def key(self, code, mod=0, down=True, up=True):
        key = code[3:].lower() if code.startswith('Key') else {'Space': ' ', 'Digit0': '0', 'BracketLeft': '[', 'BracketRight': ']'}.get(code, code)
        vk = ord(code[3]) if code.startswith('Key') else VK[code]
        if mod & SHIFT and len(key) == 1: key = key.upper()
        text = {'text': '\r' if code == 'Enter' else key} if (len(key) == 1 or code == 'Enter') and not mod & CTRL else {}
        if down: await self('Input.dispatchKeyEvent', type='keyDown' if text else 'rawKeyDown', key=key, code=code, modifiers=mod, windowsVirtualKeyCode=vk, **text)
        if up: await self('Input.dispatchKeyEvent', type='keyUp', key=key, code=code, modifiers=mod, windowsVirtualKeyCode=vk)
    async def press(self, x, y): await self('Input.dispatchMouseEvent', type='mousePressed', x=x, y=y, button='left', clickCount=1, buttons=1)
    async def go(self, x, y): await self('Input.dispatchMouseEvent', type='mouseMoved', x=x, y=y, button='left', buttons=1)
    async def release(self, x, y): await self('Input.dispatchMouseEvent', type='mouseReleased', x=x, y=y, button='left', clickCount=1)
    async def mouse(self, *points):
        await self.press(*points[0])
        for q in points[1:]: await self.go(*q)
        await self.release(*points[-1])
    async def at(self, css, fx=.5, fy=.5):
        return await self.js(f"(()=>{{let e=document.querySelector({json.dumps(css)});e.scrollIntoView({{block:'nearest'}});let b=e.getBoundingClientRect(),x=b.left+b.width*{fx},y=b.top+b.height*{fy},h=document.elementFromPoint(x,y);if(!h||!(e===h||e.contains(h)))throw Error('covered: '+{json.dumps(css)}+' by '+(h&&(h.id||h.className||h.tagName)));return [x,y]}})()")
    async def click(self, css, fx=.5, fy=.5): await self.mouse(await self.at(css, fx, fy))
    async def size(self, w, h): await self('Emulation.setDeviceMetricsOverride', width=w, height=h, deviceScaleFactor=1, mobile=False); await asyncio.sleep(.15)
    async def shot(self, name):
        if SHOTS: SHOTS.mkdir(parents=True, exist_ok=True); await asyncio.sleep(.2); (SHOTS / name).write_bytes(base64.b64decode((await self('Page.captureScreenshot', format='png'))['data']))


class Ink:
    """The program under test: one browser page and the project file on the disk."""
    def __init__(self, p, s, url): self.p, self.s, self.url = p, s, url
    async def open(self, doc=None, keep=False):
        p = self.p
        if await p.js("typeof d!=='undefined'&&!!d"): await p.js("(async()=>{if(!%s){dirty=false}clearTimeout(timer);await serial})()" % str(keep).lower())
        await p('Page.navigate', url='about:blank'); await asyncio.sleep(.1)
        if not keep:
            for f in (self.s.doc, self.s.doc.with_suffix('.bak')): f.unlink(missing_ok=True)
            self.s.doc.write_text(json.dumps(doc or project(), ensure_ascii=False), 'utf8')
        await self.start()
    async def start(self):
        p = self.p; await p('Page.navigate', url=self.url)
        for _ in range(160):
            try:
                if await p.js("typeof d!=='undefined'&&!!d&&!!document.getElementById('figure3d')&&document.readyState==='complete'"): break
            except AssertionError: pass
            await asyncio.sleep(.05)
        else: raise AssertionError(f'INKFRAME did not start {p.errors}')
        await p.js("window.p06=null;(m=>{Pose3DPanel.mount=(...a)=>p06=m(...a)})(Pose3DPanel.mount)")       # only to read the pose on the screen
    def disk(self): return json.loads(self.s.doc.read_text('utf8'))
    async def saved(self): await self.p.until("!dirty&&$('status').textContent.startsWith('บันทึกแล้ว')", 'ไม่บันทึก'); return self.disk()
    async def panel(self):
        await self.p.click('#figure3d'); assert await self.p.js("!!document.querySelector('#figurePanel6 .p3d')"), await self.p.js("$('status').textContent")
    async def scene(self): return json.loads(await self.p.js('JSON.stringify(p06.scene)'))
    async def where(self, joint='handR'):
        return await self.p.js(f"(()=>{{let s=p06.scene,r=Pose3D.solve(s),q=Pose3D.project(s,r.joints.{joint}),c=document.querySelector('.p3d canvas').getBoundingClientRect(),R=s.stage.rect,k=Math.min((c.width-32)/R.w,(c.height-64)/R.h);return [c.left+(c.width-R.w*k)/2+(q.x-R.x)*k,c.top+(c.height-24-R.h*k)/2+(q.y-R.y)*k]}})()")
    async def pose(self, dx=-40, dy=-50, joint='handR'):
        """Drag a joint with the mouse; the pose after it."""
        a = await self.scene(); x, y = await self.where(joint); await self.p.mouse((x, y), (x + dx / 2, y + dy / 2), (x + dx, y + dy)); b = await self.scene(); assert a != b, 'the drag did nothing'; return b
    async def wheel(self, delta=240):
        x, y = await self.p.at('.p3d canvas', .1, .5); await self.p('Input.dispatchMouseEvent', type='mouseWheel', x=x, y=y, deltaX=0, deltaY=delta)
        await self.p.until('dirty', 'the wheel did nothing', 1)
    async def stroke(self, dx=120, tool='KeyB'):
        x, y = await self.p.at('#view', .5, .4); u = await self.p.js('undo.length'); await self.p.mouse((x - 60, y), (x, y + 40), (x + dx, y + 60)); assert await self.p.js('undo.length') == u + 1, 'the stroke did nothing'
    async def row(self, name):
        i = await self.p.js(f"d.layers.length-1-d.layers.findIndex(l=>l.name==={json.dumps(name)})"); await self.p.click(f'#list>div:nth-child({i + 1})>span'); assert await self.p.js('L().name') == name


def make_layer(name, **k): return dict(dict(name=name, id='id-' + name, tiles={}, mask={}, x=0, y=0, s=1, r=0, fx=1, fy=1, alpha=100, blend='source-over', visible=True, locked=False, group=''), **k)
def project(**k): return dict(dict(w=1600, h=6000, slice=1280, layers=[make_layer('A'), make_layer('B')], revision=0, activeLayer='id-B'), **k)
def by_name(doc, name): return next(l for l in doc['layers'] if l['name'] == name)
def scene_of(doc, name):
    l = doc if isinstance(name, dict) else by_name(doc, name); l = name if isinstance(name, dict) else l
    return next((s for s in doc.get('scenes3d', []) if s and s.get('id') == l.get('scene3dId')), None)
def bare(s): assert s, 'ไม่มีหุ่นในไฟล์'; return {k: v for k, v in s.items() if k != 'id'}
checks = []
def check(name): return lambda f: checks.append((name, f))


# ---------- 1. the button and the panel ----------
@check('1 ขนาดจอและการวาง')
async def _(k):
    p = k.p; notes = []
    for w, h in ((1500, 1000), (1280, 720)):
        await p.size(w, h); await k.open(); await k.stroke(); await k.panel(); await k.pose()
        r = json.loads(await p.js("""JSON.stringify((()=>{let q=e=>{let b=(typeof e==='string'?document.querySelector(e):e).getBoundingClientRect();return [b.left,b.top,b.right,b.bottom]}
          let out=[];for(let e of document.querySelectorAll('#figureBar6 button,.p3d-view,.p3d-side,body>header>button')){let b=q(e);if(b[0]<0||b[1]<0||b[2]>innerWidth+.5||b[3]>innerHeight+.5)out.push(e.id||e.className||e.textContent)}
          let hit=[];for(let id of ['aside.left6','aside.right6'])for(let [fx,fy] of [[.02,.02],[.5,.5],[.98,.98]]){let b=q(id);let e=document.elementFromPoint(b[0]+(b[2]-b[0])*fx,b[1]+(b[3]-b[1])*fy);if(!e||!e.closest('#figurePanel6'))hit.push(id)}
          let c=q('.p3d canvas'),hb=[...document.querySelectorAll('body>header>*')].filter(e=>e.offsetWidth).map(q),over=hb.slice(1).some((b,i)=>b[0]<hb[i][2]-.5)
          return {out,hit,canvas:[c[2]-c[0],c[3]-c[1]],over,scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],status:q('#status'),panel:q('#figurePanel6')}})())"""))
        assert not r['out'], f'{w}x{h}: หลุดจอ {r["out"]}'; assert not r['hit'], f'{w}x{h}: แผงซ้าย/ขวาโผล่ {r["hit"]}'; assert not r['over'], f'{w}x{h}: ปุ่มบนแถบหัวซ้อนกัน'; assert r['scroll'] == [w, h], r
        assert r['status'][1] >= r['panel'][3] - .5, 'the status line is covered'; assert min(r['canvas']) > 500, r['canvas']; await p.shot(f'panel-{w}x{h}.png'); notes.append(f'{w}x{h} พื้นที่จัดท่า {r["canvas"][0]:.0f}x{r["canvas"][1]:.0f}')
        await p.key('Escape'); await p.shot(f'closed-{w}x{h}.png')
        await k.row('A'); await p.click('#undo'); await p.click('#draw6 .box6 button:nth-child(2)')                # the tools below are free again
    await p.size(1500, 1000); return ', '.join(notes) + ' แผงคลุมเครื่องมือซ้ายและเลเยอร์ขวาเต็ม ไม่มีส่วนโผล่ ปุ่มทุกปุ่มอยู่ในจอ'

@check('1 เปิดแล้วโฟกัสทันที ปิดได้ 4 ทาง ปุ่มลัดกลับมา')
async def _(k):
    p = k.p; keys = [('Key' + c, 0) for c in 'BEGVLMHXFR'] + [('Digit0', 0), ('BracketLeft', 0), ('BracketRight', 0), ('Space', 0), ('Tab', 0), ('Tab', 0), ('KeyZ', CTRL), ('KeyY', CTRL), ('KeyJ', CTRL), ('KeyN', CTRL | SHIFT), ('KeyZ', CTRL | SHIFT)]; runs = []
    async def by_esc(): await p.key('Escape')
    async def by_button(): await p.click('#figureClose6')
    async def by_toggle(): await p.click('#figure3d')
    async def by_enter(): await p.js("$('figureClose6').focus()"); await p.key('Enter')
    for close in (None, by_esc, by_button, by_toggle, by_enter):
        await k.open(); await k.stroke()
        if close:
            state, act = await p.js(STATE), await p.js("document.activeElement.tagName"); await p.click('#figure3d')
            assert await p.js("!!document.activeElement.closest('.p3d')"), 'เปิดแล้วโฟกัสไม่อยู่ในแผง'; await p.key('KeyZ', CTRL); assert await p.js('undo.length') == 1, 'Ctrl+Z แรกไปย้อนงานวาด'
            await close(); assert not await p.js("!!document.querySelector('#figurePanel6')"), f'{close.__name__}: ไม่ปิด'
            assert await p.js(STATE) == state, f'{close.__name__}: INKFRAME เปลี่ยน'; assert await p.js("document.activeElement.tagName") == act, f'{close.__name__}: โฟกัสไม่กลับ'
            assert not await p.js("[...document.querySelectorAll('[inert]')].length"), 'ยังมีส่วนที่กดไม่ได้'
        row = []
        for c, mod in keys: await p.key(c, mod, up=False); await p.js('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))'); row.append(await p.js(STATE)); await p.key(c, mod, down=False)
        runs.append(row)
    for name, run in zip(('Esc', 'ปุ่มปิด', 'ปุ่มหุ่น 3D', 'Enter'), runs[1:]): assert run == runs[0], f'หลังปิดด้วย {name} ปุ่มลัดต่างจากเดิม: {[keys[i][0] for i in range(len(keys)) if run[i] != runs[0][i]]}'
    changed = sum(a != b for a, b in zip(runs[0], runs[0][1:])); assert changed > 12, changed
    # a control that had the focus gets it back; opened from the keyboard, the button has it
    await k.open(); await p.js("$('alpha').focus()"); await p.click('#figure3d'); await p.key('Escape'); assert await p.js("document.activeElement.id") == 'alpha', 'โฟกัสไม่กลับไปที่แถบเดิม'
    await p.js("$('figure3d').focus()"); await p.key('Enter'); assert await p.js("!!document.activeElement.closest('.p3d')"); await p.key('Escape'); assert await p.js("document.activeElement.id") == 'figure3d'
    return f'{len(keys)} ปุ่ม x 4 วิธีปิด ได้ผลเหมือนไม่เคยเปิดแผง ({changed} ปุ่มเปลี่ยนสถานะจริง)'

@check('1 ปุ่มในแผงไม่ไปสั่งงานวาด')
async def _(k):
    p = k.p; bad = []; keys = [('Key' + c, 0) for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'] + [('Digit0', 0), ('BracketLeft', 0), ('BracketRight', 0), ('Tab', 0)] + [('Key' + c, CTRL) for c in 'ZYJGET'] + [('KeyN', CTRL | SHIFT), ('KeyZ', CTRL | SHIFT), ('Enter', CTRL)]
    spots = dict(แคนวาส="document.querySelector('.p3d').focus()", ปุ่มปิด="$('figureClose6').focus()", ไม่มีโฟกัส="document.activeElement.blur()", บันทึก="$('save').focus()")
    await k.open(); await k.stroke(); await k.panel(); before = await p.js(STATE)
    for name, focus in spots.items():
        for c, mod in keys:
            await p.js(focus); await p.key(c, mod); now = await p.js(STATE)
            if now != before: bad.append(f'{name}:{c}'); before = now
            assert await p.js("!!document.querySelector('#figurePanel6')"), f'{name}:{c} ปิดแผง'
    assert not bad, f'หลุดไปสั่ง INKFRAME: {bad}'
    # the pose is undone from everywhere in the panel
    a = await k.scene(); await k.pose(); b = await k.scene()
    for focus in spots.values(): await p.js(focus); await p.key('KeyZ', CTRL); assert await k.scene() == a, 'Ctrl+Z'; await p.js(focus); await p.key('KeyY', CTRL); assert await k.scene() == b, 'Ctrl+Y'
    await p.click('#figureUndo6'); assert await k.scene() == a; await p.click('#figureRedo6'); assert await k.scene() == b
    # Tab walks through the panel only (and the two free buttons of the bar), never into the covered tools
    await p.js("document.querySelector('.p3d').focus()"); seen = set()
    for _ in range(45): await p.key('Tab'); seen.add(await p.js("(e=>e.closest('#figurePanel6')?'panel':e.id||e.tagName)(document.activeElement)"))
    assert seen <= {'panel', 'save', 'figure3d', 'BODY'} and 'panel' in seen, seen; return f'{len(keys)} ปุ่ม x {len(spots)} จุดโฟกัส, ปุ่มย้อนท่า/ทำซ้ำท่า, Tab ไม่หลุดไปเครื่องมือที่ถูกบัง'

@check('1 ไม่เปิดเมื่อไม่ควรเปิด')
async def _(k):
    p = k.p; await k.open(project(layers=[make_layer('A'), make_layer('B', locked=True)])); await p.click('#figure3d'); assert not await p.js("!!document.querySelector('#figurePanel6')") and 'ล็อก' in await p.js("$('status').textContent")
    await k.open(); disk = k.s.doc.read_bytes(); await k.panel(); await asyncio.sleep(.1); await p.key('Escape'); await asyncio.sleep(.9)
    assert not await p.js('dirty') and k.s.doc.read_bytes() == disk and not await p.js("'scenes3d' in d||d.layers.some(l=>'scene3dId' in l)"), 'เปิดดูเฉย ๆ แล้วไฟล์เปลี่ยน'; return 'เลเยอร์ล็อก: บอกเหตุผล, เปิดแล้วปิดเฉย ๆ: ไฟล์งานเหมือนเดิมทุกไบต์'


# ---------- 2. saving, undo, copies ----------
@check('2 บันทึกแล้วเปิดใหม่ได้หุ่นเดิม')
async def _(k):
    p = k.p; await k.open(); await k.stroke(); await k.panel(); a = await k.pose(); doc = await k.saved(); assert bare(scene_of(doc, 'B')) == bare(a), 'ไฟล์ไม่ตรงกับท่าบนจอ'; assert 'scene3dId' not in by_name(doc, 'A')
    await p.key('Escape'); await k.row('A'); await k.panel(); one = await k.pose(30, -70); assert one['id'] != a['id']; await p.key('Escape'); await k.saved()
    await k.open(keep=True); assert await p.js('L().name') == 'A'; assert await p.js("[...document.querySelectorAll('#list .tag6')].length") == 2
    await k.panel(); assert await k.scene() == one, 'เลเยอร์ A ได้หุ่นอื่น'; await p.key('Escape'); await k.row('B'); await k.panel(); assert await k.scene() == a, 'เลเยอร์ B ได้หุ่นอื่น'
    await p.click('.p3d [data-preset=slash]'); c = await k.scene(); assert c['id'] == a['id'] and c != a; doc = await k.saved(); assert scene_of(doc, 'B') == c and scene_of(doc, 'A') == one and len(doc['scenes3d']) == 2
    await k.open(project()); await k.panel(); await p.click('.p3d [data-preset=stand]'); doc = await k.saved(); assert scene_of(doc, 'B'), 'กดท่าตั้งต้นแล้วไม่ได้หุ่น'
    r = scene_of(doc, 'B')['stage']['rect']; assert 0 <= r['x'] and 0 <= r['y'] and r['x'] + r['w'] <= 1600 and r['y'] + r['h'] <= 6000 and .5 <= r['w'] / r['h'] <= 2, r
    return '2 เลเยอร์ คนละหุ่น ตรงกันทุกค่าหลังปิดหน้าและเปิดใหม่'

@check('2 สถานะบันทึก อัตโนมัติ Ctrl+S')
async def _(k):
    p = k.p; await k.open(); await k.panel(); x, y = await k.where(); await p.press(x, y); await p.go(x - 20, y - 20); await p.go(x - 50, y - 60)
    assert await p.js('dirty') and 'ยังไม่บันทึก' in await p.js("$('status').textContent"), 'ระหว่างลากไม่บอกว่ายังไม่บันทึก'; await p.release(x - 50, y - 60); assert 'กำลังบันทึก' in await p.js("$('status').textContent")
    doc = await k.saved(); s = await k.scene(); assert scene_of(doc, 'B') == {**s, 'id': by_name(doc, 'B')['scene3dId']}, 'บันทึกอัตโนมัติไม่ได้ท่าล่าสุด'
    # Ctrl+S straight after the wheel, before the panel reports the step
    await k.wheel(); await p.key('KeyS', CTRL); s = await k.scene(); await p.js('serial'); assert bare(scene_of(k.disk(), 'B')) == bare(s), 'Ctrl+S ทันทีหลังหมุนล้อ: ไฟล์ได้มุมกล้องเก่า'; await k.saved()
    # Ctrl+S while dragging
    x, y = await k.where(); await p.press(x, y); await p.go(x + 15, y + 15); await p.go(x + 40, y + 30); s = await k.scene(); await p.key('KeyS', CTRL); await p.js('serial'); assert bare(scene_of(k.disk(), 'B')) == bare(s), 'Ctrl+S ระหว่างลาก'
    await p.go(x + 60, y + 30); await p.release(x + 60, y + 30); await k.saved(); assert bare(scene_of(k.disk(), 'B')) == bare(await k.scene())
    # Esc straight after the wheel
    await k.wheel(-300); s = await k.scene(); await p.key('Escape'); doc = await k.saved(); assert bare(scene_of(doc, 'B')) == bare(s), 'ปิดทันทีหลังหมุนล้อ: มุมกล้องหาย'
    # the save button, and a drag that ends where it began
    await k.panel(); await k.pose(20, 20); await p.click('#save'); await p.js('serial'); assert bare(scene_of(k.disk(), 'B')) == bare(await k.scene())
    x, y = await k.where(); await p.mouse((x, y), (x + 30, y + 30), (x, y)); await k.saved(); return 'ระหว่างลาก "ยังไม่บันทึก", ปล่อยแล้วบันทึกเอง, Ctrl+S หลังหมุนล้อ/ระหว่างลาก, ปิดทันที, ปุ่มบันทึก'

@check('2 ย้อนท่ากับย้อนงานวาดไม่ปนกัน')
async def _(k):
    p = k.p; await k.open(); await k.stroke(); await k.stroke(60); await p.key('KeyZ', CTRL); assert await p.js('undo.length+","+redo.length') == '1,1'
    await k.panel(); a = await k.pose(); b = await k.pose(30, 30); assert await p.js('undo.length+","+redo.length') == '1,1', 'แก้ท่าแล้วประวัติงานวาดเปลี่ยน'
    await p.key('KeyZ', CTRL); assert await k.scene() == a; doc = await k.saved(); assert bare(scene_of(doc, 'B')) == bare(a), 'ย้อนท่าแล้วไฟล์ไม่ตาม'; await p.key('KeyZ', CTRL | SHIFT); assert await k.scene() == b; await p.key('Escape')
    await p.key('KeyZ', CTRL); assert await p.js('Object.keys(L().tiles).length') == 0, 'ย้อนเส้นไม่ได้'; doc = await k.saved(); assert bare(scene_of(doc, 'B')) == bare(b), 'ย้อนงานวาดแล้วท่าหายหรือย้อนตาม'
    await p.key('KeyY', CTRL); await p.key('KeyY', CTRL); assert await p.js('redo.length') == 0; doc = await k.saved(); assert bare(scene_of(doc, 'B')) == bare(b)
    await k.panel(); assert bare(await k.scene()) == bare(b); await p.key('KeyZ', CTRL); assert bare(await k.scene()) == bare(b) and await p.js('undo.length') == 2, 'ย้อนเกินในแผงไปโดนงานวาด'; return 'ย้อน/ทำซ้ำสองชุดแยกกัน และไฟล์ตรงกับจอทุกขั้น'

@check('2 สำเนา ลบ และย้อนการลบ')
async def _(k):
    p = k.p; await k.open(); await k.stroke(); await k.panel(); a = await k.pose(); await p.key('Escape'); await p.key('KeyJ', CTRL); assert await p.js('L().name') == 'B copy'; doc = await k.saved()
    assert bare(scene_of(doc, 'B copy')) == bare(a) and by_name(doc, 'B copy')['scene3dId'] != by_name(doc, 'B')['scene3dId'], 'สำเนาใช้หุ่นตัวเดียวกับต้นฉบับ'
    await k.panel(); b = await k.pose(50, -20); await p.key('Escape'); doc = await k.saved(); assert scene_of(doc, 'B') == a, 'แก้ท่าสำเนาแล้วต้นฉบับเปลี่ยน'; assert scene_of(doc, 'B copy') == b
    await k.row('B'); await k.panel(); a2 = await k.pose(-30, 40); await p.key('Escape'); doc = await k.saved(); assert scene_of(doc, 'B copy') == b, 'แก้ต้นฉบับแล้วสำเนาเปลี่ยน'
    await k.row('B copy'); await p.click('#del'); doc = await k.saved(); assert [l['name'] for l in doc['layers']] == ['A', 'B'] and doc['scenes3d'] == [a2], 'ลบเลเยอร์แล้วหุ่นค้างในไฟล์'
    await p.key('KeyZ', CTRL); doc = await k.saved(); assert scene_of(doc, 'B copy') == b, 'ย้อนการลบแล้วหุ่นไม่คืน'; await p.key('KeyY', CTRL); doc = await k.saved(); assert len(doc['scenes3d']) == 1; await p.key('KeyZ', CTRL); await k.saved()
    await k.open(keep=True); await k.row('B copy'); await k.panel(); assert await k.scene() == b; await p.key('Escape'); await k.row('B'); await k.panel(); assert await k.scene() == a2; await p.key('Escape')
    # undo past the copy, then again: the copy keeps the pose it was given later
    await k.open(); await k.stroke(); await k.panel(); a = await k.pose(); await p.key('Escape'); await p.key('KeyJ', CTRL); await k.panel(); b = await k.pose(40, 0); await p.key('Escape'); await p.key('KeyZ', CTRL); await k.saved(); await p.key('KeyY', CTRL); doc = await k.saved()
    assert scene_of(doc, 'B copy') == b and bare(scene_of(doc, 'B')) == bare(a), 'ย้อนและทำซ้ำการสำเนาแล้วท่าเปลี่ยน'; return 'แก้สำเนา/ต้นฉบับไม่กระทบกันทั้งสองทาง, ลบแล้วออกจากไฟล์, ย้อนการลบได้ท่าล่าสุดคืน แม้เปิดใหม่'

@check('2 รวมชั้น บ่วงตัด ผล AI และเวอร์ชันเก่า')
async def _(k):
    p = k.p; await k.open(); await k.stroke(); await k.panel(); a = await k.pose(); await p.key('Escape'); await k.row('A'); await k.stroke(40); await k.row('B'); await p.key('KeyE', CTRL); await p.until('d.layers.length===1', 'ไม่รวม'); doc = await k.saved()
    assert bare(scene_of(doc, 'A + B')) == bare(a), 'รวมชั้นแล้วหุ่นหาย'; await k.panel(); m = await k.pose(30, 30); await p.key('Escape'); await p.key('KeyZ', CTRL); doc = await k.saved(); assert scene_of(doc, 'B') == a, 'แก้ท่าหลังรวมชั้น แล้วย้อน ท่าเดิมเปลี่ยน'
    # AI result (mock ComfyUI): the drawing, the result and the two old versions each have a figure of their own
    await k.row('B'); await p.js("$('promptAI').value='test'"); await p.key('Enter', CTRL); await p.until("!!candidate", 'mock AI', 15); await p.click('#figure3d') if not await p.js("document.querySelector('header').inert") else None
    assert not await p.js("!!document.querySelector('#figurePanel6')"), 'เปิดแผงระหว่างรอยืนยันผล AI'; await p.click('#accept'); await p.until('!candidate&&!busyAI', 'accept'); doc = await k.saved(); out = await p.js('L().name')
    refs = [l.get('scene3dId') for l in doc['layers']] + [v.get('scene3dId') for v in doc['versions']]; refs = [r for r in refs if r]; assert len(refs) == len(set(refs)) == 2 + len(doc['versions']) and len(doc['scenes3d']) == len(refs), refs
    await k.panel(); b = await k.pose(-20, 60); await p.key('Escape'); doc = await k.saved(); assert scene_of(doc, 'B') == a and scene_of(doc, out) == b and all(bare(scene_of(doc, v)) == bare(a) for v in doc['versions']), 'แก้ท่าของผล AI แล้วต้นฉบับหรือเวอร์ชันเก่าเปลี่ยน'
    # an old version brings back its own pose, also after opening the project again
    await k.open(keep=True); await k.row(out); await p.js("$('versions').selectedIndex=0"); await p.click('#recall'); await p.until('!!candidate', 'recall'); await p.click('#accept'); await p.until('!candidate', 'accept'); doc = await k.saved(); back = await p.js('L().name')
    assert back != out and bare(scene_of(doc, back)) == bare(a), 'คืนเวอร์ชันเก่าแล้วไม่ได้ท่าของเวอร์ชันนั้น'; refs = [r for r in [l.get('scene3dId') for l in doc['layers']] + [v.get('scene3dId') for v in doc['versions']] if r]; assert len(refs) == len(set(refs)), 'ใช้หุ่นร่วมกัน'
    await k.panel(); await k.pose(); await p.key('Escape'); doc2 = await k.saved(); assert scene_of(doc2, out) == b and all(scene_of(doc2, v) == scene_of(doc, v) for v in doc['versions'])
    # lasso: the part that is cut out gets a copy of the figure
    await k.open(); await k.stroke(); await k.panel(); a = await k.pose(); await p.key('Escape'); await p.click('#draw6 .box6 button[title^=Lasso]'); x, y = await p.at('#view', .5, .4); await p.mouse((x - 20, y - 60), (x + 150, y - 60), (x + 150, y + 120), (x - 20, y + 120), (x - 20, y - 60)); await p.until('d.layers.length===3', 'บ่วงไม่ตัด'); doc = await k.saved()
    s = [scene_of(doc, l) for l in doc['layers'] if l.get('scene3dId')]; assert len(s) == 2 and s[0]['id'] != s[1]['id'] and bare(s[0]) == bare(s[1]) == bare(a); return 'ทุกเลเยอร์และทุกเวอร์ชันมีหุ่นของตัวเอง แก้ตัวหนึ่งไม่กระทบตัวอื่น'


# ---------- 3. old and newer projects ----------
NEW = [None, 'text', {'v': 3, 'id': 'nobody', 'a': [1, {'z': 0.1, 'b': None}]}, {'zeta': 1, 'v': 2, 'id': 'new-1', 'figures': [{'height': 1.7, 'fingers': [0.25, 1e-7]}], 'ชื่อ': 'ทดสอบ', 'stage': None}, {'v': 2, 'id': 'new-1', 'twin': True}, {'v': '1', 'id': 'odd'}]
text = lambda v: json.dumps(v, ensure_ascii=False)

@check('3 โปรเจกต์เก่าเปิดและบันทึกเหมือนเดิม')
async def _(k):
    p = k.p; old = project(note={'kept': [1, 2]}); await k.open(old); await p.click('#lock'); doc = await k.saved(); want = json.loads(text(old)); want['layers'][1]['locked'] = True
    for v in (doc, want): [v.pop(q, None) for q in ('revision', 'writer', 'seq', 'versions', 'saves')]
    extra = {q for q in doc if q not in want}; assert 'scenes3d' not in text(doc) and 'scene3dId' not in text(doc); assert {q: doc[q] for q in want} == want, (doc, want); return f'ไม่มีช่องหุ่นเพิ่มในไฟล์ ข้อมูลอื่นเท่าเดิม (ช่องที่เซิร์ฟเวอร์เพิ่มเองอยู่แล้ว: {", ".join(sorted(extra)) or "-"})'

@check('3 หุ่นจากรุ่นใหม่กว่า เก็บครบแต่แก้ไม่ได้')
async def _(k):
    p = k.p; await k.open(project(layers=[make_layer('A', scene3dId='new-1'), make_layer('B', scene3dId='new-1'), make_layer('C', scene3dId='odd')], scenes3d=NEW)); await p.click('#figure3d')
    why = await p.js("$('figureWhy6')?.textContent||''"); assert 'รุ่นใหม่กว่า' in why and not await p.js("!!document.querySelector('.p3d')"), why; await p.shot('newer-figure.png'); before = await p.js(STATE); await p.key('KeyZ', CTRL); await p.key('KeyB'); assert await p.js(STATE) == before; await p.key('Escape'); assert not await p.js("!!document.querySelector('#figurePanel6')")
    await k.stroke(); doc = await k.saved(); assert text(doc['scenes3d']) == text(NEW), 'ข้อมูลหุ่นรุ่นใหม่เปลี่ยนเมื่อบันทึก'; assert [l['scene3dId'] for l in doc['layers']] == ['new-1', 'new-1', 'odd']
    await p.key('KeyJ', CTRL); doc = await k.saved(); assert text(doc['scenes3d'][:len(NEW)]) == text(NEW) and bare(doc['scenes3d'][-1]) == bare(NEW[3]) and by_name(doc, 'B copy')['scene3dId'] == doc['scenes3d'][-1]['id'] != 'new-1'
    await p.click('#del'); doc = await k.saved(); assert text(doc['scenes3d']) == text(NEW); await k.row('B'); await p.click('#del'); await k.row('A'); await p.click('#del'); doc = await k.saved(); assert text(doc['scenes3d']) == text(NEW), 'ลบเลเยอร์แล้วหุ่นรุ่นใหม่หาย'
    await k.open(keep=True); await k.stroke(); doc = await k.saved(); assert text(doc['scenes3d']) == text(NEW), 'หายเมื่อบันทึกซ้ำหลังเปิดใหม่'
    await p.click('#figure3d'); odd = await p.js("$('figureWhy6')?.textContent||''"); assert 'อ่านข้อมูลหุ่นนี้ไม่ได้' in odd, odd; await p.key('Escape'); await p.key('KeyN', CTRL | SHIFT); await k.panel(); s = await k.pose(); doc = await k.saved(); assert text(doc['scenes3d']) == text(NEW + [s]), 'สร้างหุ่นใหม่ข้างหุ่นรุ่นใหม่แล้วข้อมูลเปลี่ยน'
    # the whole list in an unknown form, and a broken figure of this version
    odd = {'format': 9, 'items': [1]}; await k.open(project(scenes3d=odd)); await p.click('#figure3d'); assert 'ไม่รู้จัก' in await p.js("$('figureWhy6')?.textContent||''"); await p.key('Escape'); await k.stroke(); doc = await k.saved(); assert text(doc['scenes3d']) == text(odd)
    bad = [{'v': 1, 'id': 'x', 'stage': {}, 'more': 1}]; await k.open(project(layers=[make_layer('A'), make_layer('B', scene3dId='x')], scenes3d=bad)); await p.click('#figure3d'); assert 'เสีย' in await p.js("$('figureWhy6')?.textContent||''"); await p.key('Escape'); await k.stroke(); doc = await k.saved(); assert text(doc['scenes3d']) == text(bad)
    assert not p.errors, p.errors; return f'ข้อความ: "{why}"'

@check('3 กู้จากไฟล์สำรองแล้วหุ่นยังอยู่')
async def _(k):
    p = k.p; await k.open(project(scenes3d=NEW[:1] + NEW[2:4])); await k.panel(); a = await k.pose(); await k.saved(); await p.key('Escape'); await k.stroke(); await k.saved(); await k.stroke(50); await k.saved(); bak = k.s.doc.with_suffix('.bak'); assert bak.exists()
    await p('Page.navigate', url='about:blank'); await asyncio.sleep(.2); k.s.doc.write_bytes(k.s.doc.read_bytes()[:200]); await k.start(); await p.until("$('recovery').open", 'ไม่แจ้งว่าเปิดจากไฟล์สำรอง'); await p.key('Escape'); await p.until("!$('recovery').open", 'dialog')
    await k.row('B'); await k.panel(); assert await k.scene() == a, 'หุ่นหายหลังกู้'; b = await k.pose(20, 20); await p.key('Escape'); doc = await k.saved(); assert text(doc['scenes3d']) == text(NEW[:1] + NEW[2:4] + [b]); await k.open(keep=True); await k.panel(); assert await k.scene() == b; return 'ตัดไฟล์หลักให้เสีย เปิดจาก .bak ได้หุ่นเดิมทุกค่า แก้และบันทึกต่อได้'

@check('3 สองเลเยอร์ใช้หุ่นตัวเดียวกันในไฟล์')
async def _(k):
    await k.open()                                          # the page has to be there, also when this check runs first
    p = k.p; one = json.loads(await p.js("JSON.stringify({...Pose3DPresets.make('slash',{x:100,y:200,w:900,h:1200}),id:'one'})")); await k.open(project(layers=[make_layer('A', scene3dId='one'), make_layer('B', scene3dId='one')], scenes3d=[one])); was = k.s.doc.read_bytes()
    assert await p.js("[...document.querySelectorAll('#list .tag6')].length") == 2, 'เลเยอร์ที่สองไม่มีป้ายหุ่น'; await k.panel(); s = await k.scene(); assert bare(s) == bare(one) and s['id'] != 'one', 'เลเยอร์ที่สองไม่ได้ท่าในไฟล์'
    await p.key('Escape'); await asyncio.sleep(.9); assert not await p.js('dirty') and k.s.doc.read_bytes() == was, 'เปิดดูแล้วไฟล์เปลี่ยน'; await k.panel(); b = await k.pose(); doc = await k.saved(); assert scene_of(doc, 'A') == one and scene_of(doc, 'B') == b and len(doc['scenes3d']) == 2; return 'เลเยอร์ที่สองได้สำเนาท่าเดียวกันทันที ไฟล์ไม่เปลี่ยนจนกว่าจะแก้ แก้แล้วอีกเลเยอร์ไม่กระทบ'

@check('3 ลากมือที่จับดาบมือที่สอง')
async def _(k):
    p = k.p; await k.open(); await k.panel(); await p.click('.p3d [data-k=two]') if not await p.js("p06.scene.weapon.secondary") else None; doc = await k.saved() if await p.js('dirty') else None
    if doc: await p.key('Escape'); two = scene_of(doc, 'B'); await k.open(project(layers=[make_layer('A', scene3dId='t'), make_layer('B')], scenes3d=[{**two, 'id': 't'}])); await k.row('A'); await k.panel()
    was, s, v = k.s.doc.read_bytes(), await k.scene(), await p.js('version'); hand = s['weapon']['secondary']['hand']; x, y = await k.where('hand' + hand); await p.mouse((x, y), (x + 30, y + 20), (x + 60, y + 40)); await asyncio.sleep(.9)
    assert await k.scene() == s and await p.js('version') == v and not await p.js('dirty') and k.s.doc.read_bytes() == was, 'ท่าไม่เปลี่ยนแต่งานถูกนับว่าเปลี่ยน'; assert await p.js("$('figureUndo6').disabled"); return 'ท่าไม่ขยับ ไม่บันทึก ไม่มีขั้นย้อนท่าเพิ่ม'

# ---------- 4. the drawing behind the figure ----------
SPOTS = [[150, 160], [620, 200], [180, 840], [700, 780]]      # black squares of 40 px in the layer, their centres
async def draw_spots(k, layer, erase=None):
    await k.p.js("""(()=>{let l=d.layers.find(v=>v.name==='B');for(let i=0;i<2;i++)for(let j=0;j<2;j++){let c=canvas(),x=ctx(c);x.translate(-i*T,-j*T);for(let [a,b] of %s)x.fillRect(a-20,b-20,40,40);put(l.tiles,i+','+j,c,[0,0,T,T])}
      let e=%s;if(e){let c=canvas();ctx(c).fillRect(e[0]-30,e[1]-30,60,60);put(l.mask,'0,0',c,[0,0,T,T])}Object.assign(l,%s);finish()})()""" % (SPOTS, json.dumps(erase), json.dumps(layer))); return await k.saved()
# The dark pixels round the place on the screen where each square must be: [distance of their centre in px, share of the area]. The camera looks away, so the figure is not in the picture.
SEEN = """(async()=>{let was=p06.scene,s=p06.scene;s.camera.pos=[0,80,3];s.camera.target=[0,80,9];p06.set(s);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 let c=document.querySelector('.p3d canvas'),x=c.getContext('2d'),R=s.stage.rect,k=Math.min((c.width-32)/R.w,(c.height-64)/R.h),flip=document.querySelector('[data-k=mirror]').checked,l=d.layers.find(v=>v.name==='B'),out=[]
 for(let [a,b] of SPOTS){let q=matrix(l).transformPoint({x:a,y:b}),u=(c.width-R.w*k)/2+(q.x-R.x)*k,v=(c.height-24-R.h*k)/2+(q.y-R.y)*k,n=Math.ceil(40*l.s*k);if(flip)u=c.width-u
  let X=Math.round(u)-n,Y=Math.round(v)-n,D=x.getImageData(X,Y,2*n,2*n),sx=0,sy=0,sum=0;for(let i=0;i<D.width*D.height;i++)if(D.data[i*4]<85){sx+=i%D.width+.5;sy+=Math.floor(i/D.width)+.5;sum++}
  out.push(sum?[Math.hypot(X+sx/sum-u,Y+sy/sum-v),sum/(40*l.s*k)**2]:null)}p06.set(was);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return out})()""".replace('SPOTS', str(SPOTS))
PIXEL = "(()=>{let c=document.querySelector('.p3d canvas'),R=p06.scene.stage.rect,k=Math.min((c.width-32)/R.w,(c.height-64)/R.h);return [...c.getContext('2d').getImageData((c.width-R.w*k)/2+6,(c.height-24-R.h*k)/2+6,1,1).data].slice(0,3)})()"
FRAME = 'new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))'
async def slide(p, k, v): await p.js(f"(()=>{{let e=document.querySelector('.p3d [data-k={k}]');e.value={v};e.oninput();e.onchange?.()}})()"); await p.js(FRAME)

@check('4 ร่างหลังหุ่นตรงตำแหน่ง')
async def _(k):
    p = k.p; worst = 0; kinds = {'ปกติ': {}, 'ย้าย': dict(x=310, y=905), 'หมุน 30': dict(x=600, y=300, r=30), 'ย่อ+กลับด้าน': dict(x=1100, y=200, s=.55, fx=-1), 'หมุน+กลับด้าน+ขยาย': dict(x=100, y=1900, s=1.1, r=200, fx=-1), 'ซ่อนและจาง': dict(x=20, y=30, visible=False, alpha=20, blend='multiply')}
    for name, layer in kinds.items():
        await k.open(); await draw_spots(k, layer); await k.panel()
        for mirror in (False, True):
            if mirror: await p.click('.p3d [data-k=mirror]')
            for v in await p.js(SEEN): assert v and v[0] < 1 and .85 < v[1] < 1.15, f'{name} กลับด้าน={mirror}: {v}'; worst = max(worst, v[0])
        await p.key('Escape')
    await k.open(keep=True); await k.panel(); await p.until(f"({SEEN}).then(a=>a.every(v=>v&&v[0]<1))", 'เปิดโปรเจกต์ใหม่แล้วร่างไม่ขึ้น'); await p.key('Escape')
    await k.open(); await draw_spots(k, dict(x=50), SPOTS[0]); await k.panel(); s = await p.js(SEEN); assert s[0] is None and all(s[1:]), f'ส่วนที่ลบด้วย Mask ยังเห็น {s}'; return f'{len(kinds)} แบบ x ปกติ/กลับด้านภาพ x 4 จุด คลาดมากสุด {worst:.2f} px บนจอ, หลังเปิดโปรเจกต์ใหม่, ส่วนที่ลบด้วย Mask ไม่โผล่'

@check('4 ร่างเป็นการดูอย่างเดียว')
async def _(k):
    p = k.p; await k.open(); await draw_spots(k, dict(x=1200, y=300, r=15, s=.8, fx=-1)); await p.js('collect()'); was = k.s.doc.read_bytes(); state = "JSON.stringify([d,n,undo,redo,version,dirty,[...images.keys()],[...files.keys()]])"; before = await p.js(state); await k.panel()
    on = await p.js(PIXEL); await slide(p, 'fade', 10); faint = await p.js(SEEN); await slide(p, 'fade', 100); assert all(await p.js(SEEN)) and not any(faint), 'แถบความเข้มไม่มีผล'; await p.click('.p3d [data-k=mirror]'); await p.click('.p3d [data-k=sketch]'); await p.js(FRAME); off = await p.js(PIXEL)
    assert min(on) > 100 and max(off) < 60, (on, off); assert await p.js("document.querySelector('.p3d [data-k=fade]').disabled"); assert await p.js("$('figureUndo6').disabled"), 'การแสดงผลเข้าไปอยู่ในย้อนท่า'; await p.key('Escape'); await asyncio.sleep(.8)
    assert await p.js(state) == before and k.s.doc.read_bytes() == was, 'ดูร่างแล้วงานเปลี่ยน'; await k.panel(); assert not await p.js("document.querySelector('.p3d [data-k=sketch]').checked"), 'ไม่จำการปิดร่าง'; await k.pose(); doc = await k.saved(); assert set(scene_of(doc, 'B')) == {'v', 'id', 'name', 'figure', 'weapon', 'camera', 'stage'}, set(scene_of(doc, 'B')); await p.click('.p3d [data-k=sketch]'); await slide(p, 'fade', 75); await p.key('Escape')
    await k.row('A'); await k.panel(); note = "document.querySelector('.p3d-note').textContent"; assert 'ยังไม่มีภาพร่าง' in await p.js(note) and await p.js("document.querySelector('.p3d [data-k=sketch]').disabled") and max(await p.js(PIXEL)) < 60; await p.key('Escape')
    await k.row('B'); await p.js('edit(()=>{L().y=4000})'); await k.saved(); await k.panel(); assert 'นอกกรอบ' in await p.js(note), await p.js(note); assert await p.js("document.querySelector('.p3d [data-k=sketch]').disabled"); return 'เปิด/ปิด, ความเข้ม, กลับด้าน แล้วไฟล์ ข้อมูลในหน่วยความจำ และประวัติงานวาดเท่าเดิมทุกไบต์, เลเยอร์ว่างและร่างนอกกรอบบอกเหตุผล'

@check('4 ภาพร่างโหลดไม่ได้แล้วลองใหม่')
async def _(k):
    p = k.p; await k.open(); await draw_spots(k, dict(x=50)); await p('Network.enable'); await p('Network.setBlockedURLs', urls=['*/tile/*'])
    try: await k.open(keep=True); await k.panel(); await p.until("document.querySelector('.p3d-note').textContent.includes('ไม่ครบ')", 'ไม่บอกว่าโหลดร่างไม่ได้'); await k.pose()
    finally: await p('Network.setBlockedURLs', urls=[])
    await p.until(f"({SEEN}).then(a=>a.every(v=>v&&v[0]<1))", 'เครือข่ายกลับมาแล้วร่างไม่ขึ้น', 12); await p.js(FRAME); assert not await p.js("document.querySelector('.p3d-note').textContent"); return 'บอกว่าโหลดไม่ครบ จัดท่าต่อได้ และร่างขึ้นเองเมื่อโหลดได้'

@check('4 ลากโดยไม่วาดร่างใหม่')
async def _(k):
    p = k.p; await k.open(); await draw_spots(k, dict(x=100, s=1.6, r=20)); await k.panel(); await k.pose(5, 5); await p.js(FRAME)
    await p.js("window.seen6={made:0,scaled:0,copied:0,frames:0};(()=>{let P=CanvasRenderingContext2D.prototype,f=P.drawImage,c=document.createElement,q=P.clearRect,r=render,v=document.querySelector('.p3d canvas');P.drawImage=function(...a){seen6[this.canvas===v?'copied':'scaled']++;return f.apply(this,a)};P.clearRect=function(...a){if(this.canvas===v)seen6.frames++;return q.apply(this,a)};document.createElement=function(t,...a){if(t==='canvas')seen6.made++;return c.call(this,t,...a)}})()")
    x, y = await k.where(); await p.press(x, y)
    for i in range(1, 25): await p.go(x - 3 * i, y - 2 * i); await p.js('new Promise(requestAnimationFrame)')
    r = await p.js('seen6'); await p.release(x - 72, y - 48); assert r['frames'] >= 20 and r['made'] == r['scaled'] == 0 and r['copied'] == r['frames'], r; return f'{r["frames"]} เฟรม แต่ละเฟรมวางภาพที่เตรียมไว้ 1 ครั้ง ไม่วาด tile ใหม่'


# ---------- 5. taking the figure away ----------
OUT = '#figureRemove6'
@check('5 เอาหุ่นออก ย้อนท่า ทำซ้ำท่า')
async def _(k):
    p = k.p; await k.open(); await draw_spots(k, dict(x=200, y=100)); await k.row('A'); await k.stroke(); await k.row('B'); await k.panel(); assert await p.js(f"document.querySelector('{OUT}').disabled"), 'ยังไม่มีหุ่นแต่กดเอาออกได้'; await p.key('Escape'); u = await p.js('undo.length'); await k.panel()
    a = await k.pose(); b = await k.pose(30, 20); await p.click(OUT); assert await p.js('p06.scene') is None and await p.js(f"document.querySelector('{OUT}').disabled"); assert await p.js("!!document.activeElement.closest('.p3d')"), 'โฟกัสหลุดจากแผง'; assert not await p.js("document.querySelector('.p3d-gone').hidden"); await p.shot('removed.png')
    doc = await k.saved(); assert 'scene3dId' not in text(doc) and 'scenes3d' not in doc, 'หุ่นยังอยู่ในไฟล์'; assert not await p.js("document.querySelectorAll('#list .tag6').length"); s = await p.js("(async()=>{let s=structuredClone(p06.scene);return s})()"); assert s is None
    v = await p.js('version'); x, y = await p.at('.p3d canvas'); await p.mouse((x, y), (x + 50, y + 40), (x + 90, y + 10)); await p('Input.dispatchMouseEvent', type='mouseWheel', x=x, y=y, deltaX=0, deltaY=200); await asyncio.sleep(.4); assert await p.js('version') == v and await p.js('p06.scene') is None, 'ลากที่ว่างแล้วงานเปลี่ยน'
    await p.key('KeyZ', CTRL); assert await k.scene() == b; doc = await k.saved(); assert scene_of(doc, 'B') == b, 'ย้อนท่าแล้วหุ่นไม่กลับเข้าไฟล์'; await p.key('KeyZ', CTRL); assert await k.scene() == a; await p.key('KeyZ', CTRL | SHIFT); await p.key('KeyZ', CTRL | SHIFT); assert await p.js('p06.scene') is None; doc = await k.saved(); assert 'scenes3d' not in doc
    await p.click('#figureUndo6'); assert await k.scene() == b; c = await k.pose(-30, 10); doc = await k.saved(); assert scene_of(doc, 'B') == c and c['id'] == b['id']; await p.click(OUT); await p.click('.p3d [data-preset=slash]'); n = await k.scene(); doc = await k.saved(); assert scene_of(doc, 'B') == n and n['stage'] == b['stage'], 'เริ่มใหม่จากท่าตั้งต้นไม่ได้'
    # straight after the wheel, before the panel reports the step
    await k.wheel(); await p.click(OUT); await asyncio.sleep(.5); doc = await k.saved(); assert 'scenes3d' not in doc, 'หมุนล้อแล้วเอาออก หุ่นกลับมาเอง'; await k.p.key('KeyZ', CTRL); assert (await k.scene())['camera'] != n['camera'], 'ย้อนแล้วไม่ได้มุมกล้องล่าสุด'; assert await p.js('undo.length') == u; return 'ปุ่มและ Ctrl+Z เอากลับได้ท่าเดิมทุกค่า, ทำซ้ำเอาออกอีกได้, เริ่มใหม่จากท่าตั้งต้นได้, ประวัติงานวาดไม่เปลี่ยน'

@check('5 เอาหุ่นออกแล้วบันทึก เปิดใหม่ และย้อนงานวาด')
async def _(k):
    p = k.p; await k.open(); await k.stroke(); await k.panel(); a = await k.pose(); await p.key('Escape'); await k.row('A'); await k.stroke(50); await k.panel(); other = await k.pose(20, 30); await p.key('Escape'); await k.row('B')
    await p.js("$('promptAI').value='test'"); await p.key('Enter', CTRL); await p.until('!!candidate', 'mock AI', 15); await p.click('#accept'); await p.until('!candidate&&!busyAI', 'accept'); await k.row('B'); await k.stroke(70) if await p.js('L().visible') else await p.js('edit(()=>{L().visible=true})'); before = await k.saved(); await k.panel(); await p.click(OUT); await p.key('KeyS', CTRL); await p.js('serial'); assert 'scene3dId' not in by_name(k.disk(), 'B'), 'Ctrl+S ทันทีหลังเอาออก'; await p.key('Escape'); doc = await k.saved()
    same = lambda q: [q['versions'], [scene_of(q, v) for v in q['versions']], [(l, scene_of(q, l)) for l in q['layers'] if l['name'] != 'B']]; assert before['versions'] and same(doc) == same(before), 'เลเยอร์หรือเวอร์ชันอื่นเปลี่ยน'; l, m = by_name(before, 'B'), by_name(doc, 'B'); assert {q: v for q, v in l.items() if q != 'scene3dId'} == m, 'ส่วนอื่นของเลเยอร์เปลี่ยน'; assert len(doc['scenes3d']) == len(before['scenes3d']) - 1
    # undo and redo of the drawing do not bring it back
    await p.key('KeyZ', CTRL); doc = await k.saved(); assert 'scene3dId' not in by_name(doc, 'B') and scene_of(doc, 'A') == other, 'ย้อนงานวาดแล้วหุ่นที่เอาออกกลับมา'; await p.key('KeyY', CTRL); doc = await k.saved(); assert 'scene3dId' not in by_name(doc, 'B') and len(doc['scenes3d']) == len(before['scenes3d']) - 1
    await p.key('KeyJ', CTRL); doc = await k.saved(); assert 'scene3dId' not in by_name(doc, 'B copy'); await p.key('KeyZ', CTRL); await k.saved(); await k.open(keep=True); await k.row('B'); assert not await p.js("!!document.querySelector('#list .active .tag6')"); u = k.s.doc.read_bytes(); await k.panel(); s = await k.scene(); assert bare(s) != bare(a) and s['id'] != a['id'], 'เปิดใหม่แล้วหุ่นเดิมกลับมา'; assert await p.js(f"document.querySelector('{OUT}').disabled"); await p.key('Escape'); await asyncio.sleep(.8); assert k.s.doc.read_bytes() == u
    await k.panel(); n = await k.pose(); doc = await k.saved(); assert scene_of(doc, 'B') == n and scene_of(doc, 'A') == other; await p.key('Escape')
    # an old version of the layer still has its figure
    await k.panel(); await p.click(OUT); await p.key('Escape'); await k.saved(); await p.js("$('versions').selectedIndex=0"); await p.click('#recall'); await p.until('!!candidate', 'recall'); await p.click('#accept'); await p.until('!candidate', 'accept'); doc = await k.saved(); assert bare(scene_of(doc, await p.js('L().name'))) == bare(a), 'เวอร์ชันเก่าไม่คืนท่า'; return 'ไฟล์ไม่มีหุ่นของเลเยอร์นั้น เลเยอร์อื่นและเวอร์ชันเก่าเท่าเดิมทุกค่า, ย้อน/ทำซ้ำงานวาดไม่พาหุ่นกลับ, สร้างใหม่ได้'

@check('5 หุ่นที่อ่านไม่ได้เอาออกไม่ได้')
async def _(k):
    p = k.p; bad = {'v': 1, 'id': 'x', 'stage': {}, 'more': 1}; figures = NEW + [bad]
    for ref in ('new-1', 'odd', 'x'):
        await k.open(project(layers=[make_layer('A'), make_layer('B', scene3dId=ref)], scenes3d=figures)); await p.click('#figure3d'); assert await p.js("$('figureWhy6').offsetHeight") and not await p.js(f"document.querySelector('{OUT}').offsetWidth"), f'{ref}: มีปุ่มเอาออก'
        await p.js(f"document.querySelector('{OUT}').click()") if await p.js(f"!document.querySelector('{OUT}').disabled") else None; await p.key('Escape'); await k.stroke(); doc = await k.saved(); assert text(doc['scenes3d']) == text(figures) and by_name(doc, 'B')['scene3dId'] == ref, f'{ref}: ข้อมูลเปลี่ยน'
    # next to them, a figure of this version can go; the unreadable ones stay
    await k.open(project(scenes3d=NEW)); await k.panel(); await k.pose(); await k.saved(); await p.click(OUT); doc = await k.saved(); assert text(doc['scenes3d']) == text(NEW) and 'scene3dId' not in by_name(doc, 'B'); return 'รุ่นใหม่กว่า, รุ่นไม่รู้จัก, ข้อมูลเสีย: ไม่มีปุ่ม และไฟล์เก็บข้อมูลเดิมครบ'

@check('3 ลากออกแล้วกลับท่าเดิม')
async def _(k):
    p = k.p; bad = []; empty = "[...document.querySelectorAll('#figureUndo6,#figureRedo6')].map(b=>b.disabled).join()"
    async def way(a, *more): await p.press(*a); [await p.go(a[0] + x, a[1] + y) for x, y in ((30, 20), (60, -35), *more, (0, 0))]; await p.release(*a)
    async def joint(h): await way(await k.where(h) if h != 'tip' else await p.js("(()=>{let s=p06.scene,q=Pose3D.project(s,Pose3D.solve(s).weapon.tip),c=document.querySelector('.p3d canvas').getBoundingClientRect(),R=s.stage.rect,k=Math.min((c.width-32)/R.w,(c.height-64)/R.h);return [c.left+(c.width-R.w*k)/2+(q.x-R.x)*k,c.top+(c.height-24-R.h*k)/2+(q.y-R.y)*k]})()"))
    async def orbit(): await way(await p.at('.p3d canvas', .1, .5))
    async def pan():
        a = await p.at('.p3d canvas', .1, .5); ev = lambda t, x, y: p('Input.dispatchMouseEvent', type=t, x=x, y=y, button='right', buttons=2, clickCount=1); await ev('mousePressed', *a)
        for x, y in ((40, 30), (0, 0)): await ev('mouseMoved', a[0] + x, a[1] + y)
        await ev('mouseReleased', *a)
    async def wheel():
        x, y = await p.at('.p3d canvas', .1, .5)
        for v in (120, -120): await p('Input.dispatchMouseEvent', type='mouseWheel', x=x, y=y, deltaX=0, deltaY=v); await asyncio.sleep(.05)
        await asyncio.sleep(.35)
    async def slider(css):
        await p.at(css); a = await p.js(f"(()=>{{let e=document.querySelector('{css}'),b=e.getBoundingClientRect(),q=(e.value-e.min)/(e.max-e.min);return [b.left+8+q*(b.width-16),b.top+b.height/2]}})()"); v = await p.js(f"document.querySelector('{css}').value"); await p.press(*a); assert await p.js(f"document.querySelector('{css}').value") == v
        await p.go(a[0] + 25, a[1]); assert await p.js(f"document.querySelector('{css}').value") != v, 'แถบไม่ขยับ'; await p.go(*a); await p.release(*a)
    async def cancelled():                                  # the system takes the pointer away after it came back
        a = await k.where('handR'); await p.press(*a); await p.go(a[0] + 40, a[1]); await p.go(*a); await p.js("document.querySelector('.p3d canvas').dispatchEvent(new PointerEvent('pointercancel',{pointerId:1}))"); await p.release(*a)
    async def closed(): x, y = await p.at('.p3d canvas', .1, .5); [await p('Input.dispatchMouseEvent', type='mouseWheel', x=x, y=y, deltaX=0, deltaY=v) for v in (120, -120)]; await p.key('Escape'); await k.panel()
    ways = [(h, lambda h=h: joint(h)) for h in ('handR', 'elbowR', 'kneeL', 'ankleR', 'pelvis', 'head', 'tip')] + [('หมุนกล้อง', orbit), ('เลื่อนกล้อง', pan), ('ล้อ', wheel), ('แถบหมุนข้อ', lambda: slider('[data-axis="0"]')), ('แถบเลนส์', lambda: slider('[data-k=fov]')), ('แถบดาบ', lambda: slider('[data-k=length]')), ('ระบบยกเลิก', cancelled), ('ล้อแล้วปิด', closed)]
    await k.open(); await k.panel(); await k.pose(); await p.key('Escape'); doc = await k.saved()
    for start in ('ยังไม่มีหุ่น', 'มีหุ่น'):
        await k.open(project() if start == 'ยังไม่มีหุ่น' else {**doc, 'revision': 0}); await k.panel(); was, s, status = k.s.doc.read_bytes(), await k.scene(), await p.js("$('status').textContent")
        for name, f in ways:
            await f(); now = await k.scene()
            if bare(now) != bare(s) or await p.js('dirty') or await p.js(empty) != 'true,true' or await p.js("$('status').textContent") != status: bad.append(f'{start}/{name}'); await k.open(project() if start == 'ยังไม่มีหุ่น' else {**doc, 'revision': 0}); await k.panel(); was = k.s.doc.read_bytes()
        await asyncio.sleep(.9); assert k.s.doc.read_bytes() == was, 'ไฟล์เปลี่ยน'
    assert not bad, f'นับว่าแก้ {len(bad)} แบบ: ' + ', '.join(bad)
    b = await k.pose(); await k.saved(); await p.key('KeyZ', CTRL); await k.saved(); await joint('handR'); assert not await p.js("$('figureRedo6').disabled"), 'ลากกลับที่เดิมล้างทำซ้ำท่า'; await p.key('KeyY', CTRL); assert await k.scene() == b and scene_of(await k.saved(), 'B') == b
    a = await k.where('handR'); await p.press(*a); await p.go(a[0] + 40, a[1]); await p.key('KeyS', CTRL); await k.saved(); assert scene_of(k.disk(), 'B') != b; await p.go(*a); await p.release(*a); await p.until('!dirty', 'ไม่บันทึก'); await asyncio.sleep(.9); assert scene_of(await k.saved(), 'B') == b, 'บันทึกระหว่างลากแล้วลากกลับ ไฟล์ไม่ตรงกับจอ'
    return f'{len(ways)} แบบ x ยังไม่มีหุ่น/มีหุ่น: ไม่บันทึก ไม่เพิ่มขั้น ไม่ล้างทำซ้ำท่า, บันทึกกลางการลากแล้วลากกลับ ไฟล์ตรงกับจอ'


@check('3 มีงานอื่นแทรกกลางการลาก')
async def _(k):
    p = k.p; await k.open(); await k.panel(); await k.pose(); await p.key('Escape'); doc = await k.saved(); bad = []; quiet = "[...document.querySelectorAll('#figureUndo6')].map(b=>b.disabled).join()"
    for start in ('ยังไม่มีหุ่น', 'มีหุ่น'):
        for when in ('ก่อนลากต่อ', 'หลังลากครั้งสุดท้าย', 'บันทึกลงไฟล์แล้วจึงลากต่อ', 'บันทึกลงไฟล์แล้วจึงปล่อย', 'งานเก่ายังไม่บันทึก'):
            await k.open(project() if start == 'ยังไม่มีหุ่น' else {**doc, 'revision': 0}); await k.panel(); s = await k.scene(); count = len(k.disk()['layers']) + 1
            work = lambda: p.js("void insert(layer('มาช้า'))")         # a picture that was still loading when the panel was opened
            if when == 'งานเก่ายังไม่บันทึก': await work()
            a = await k.where('handR'); await p.press(*a); await p.go(a[0] + 40, a[1])
            if when == 'ก่อนลากต่อ': await work(); await p.go(a[0] + 20, a[1]); await p.go(*a)
            elif when == 'หลังลากครั้งสุดท้าย': await p.go(*a); await work()
            elif when.startswith('บันทึก'):
                if when.endswith('ปล่อย'): await p.go(*a)
                await work(); await p.until('!dirty', 'งานที่แทรกไม่บันทึกระหว่างลาก')
                if when.endswith('ลากต่อ'): await p.go(a[0] + 20, a[1]); await p.go(*a)
            else: await p.go(*a)
            await p.release(*a); told = await p.js("dirty||!$('status').textContent.startsWith('บันทึกแล้ว')||serial.then(()=>fetch('/canvas')).then(r=>r.json()).then(v=>v.layers.length)")
            if told is not True and told != count: bad.append(f'{start}/{when}: ขึ้นว่าบันทึกแล้ว ไฟล์มี {told} จาก {count} เลเยอร์'); continue
            await p.until('!dirty', 'ไม่บันทึก'); await p.js('serial.then(()=>0)'); disk = k.disk()
            if len(disk['layers']) != count or bare(await k.scene()) != bare(s) or await p.js(quiet) != 'true': bad.append(f'{start}/{when}: ไฟล์มี {len(disk["layers"])} จาก {count} เลเยอร์')
            if ('scenes3d' in disk) != (start == 'มีหุ่น'): bad.append(f'{start}/{when}: หุ่นในไฟล์')
    assert not bad, '; '.join(bad)
    return '5 จังหวะ x ยังไม่มีหุ่น/มีหุ่น: ขึ้นว่าบันทึกแล้วเมื่องานที่แทรกอยู่ในไฟล์เท่านั้น ท่าไม่เปลี่ยน ไม่เพิ่มขั้น'


# Damage in the built page: every one must be noticed by a check.
BREAKS = [
    ('ไม่โฟกัสแผงตอนเปิด', '  panel.focus()\n}', '}'),
    ('Esc ไม่ปิด', "if (k === 'Escape')", "if (k === 'F9')"),
    ('ไม่คืนโฟกัส', 'if (back && back !== document.body && back.isConnected) back.focus()', 'if (0) 0'),
    ('ปุ่มนอกตัวแผงหลุดไปงานวาด', '  e.stopImmediatePropagation()\n  if (ctrl', '  if (ctrl'),
    ('เครื่องมือยังกดไม่ได้หลังปิด', '  shut(false)\n', ''),
    ('แผงขวากด Tab เข้าได้', "if (document.body.classList.contains('figure6')) right.inert = true", ''),
    ('แผงทับเครื่องมือครึ่งเดียว', '#figurePanel6{position:fixed;left:0', '#figurePanel6{position:fixed;left:140px'),
    ('สำเนาใช้หุ่นร่วมกัน', 'if (owner.has(e.id)) {', 'if (0) {', '2 สำเนา'),
    ('ไม่จำหุ่นเมื่อย้อนงานวาด', 'byId.get(links.get(key) ?? r.scene3dId)', 'byId.get(r.scene3dId)', '2 '),
    ('ไม่ใส่รายการหุ่นในไฟล์', 'd.scenes3d = list; else', 'd.scenes3d = d.scenes3d || []; else', '2 บันทึก'),
    ('หุ่นของเลเยอร์ที่ลบค้างในไฟล์', 'pool.filter(e => now.has(e.id) || !e.mine && !(e.id && e.used && readable(e.raw)))', 'pool', '2 สำเนา'),
    ('ทิ้งหุ่นรุ่นใหม่ที่ไม่มีเลเยอร์', '|| !e.mine && !(e.id && e.used && readable(e.raw))', '', '3 หุ่น'),
    ('แก้หุ่นรุ่นใหม่ได้', 'saved ? broken(saved.raw)', 'saved ? ""', '3 หุ่น'),
    ('ล้อก่อน Ctrl+S ไม่ถูกเก็บ', "if (ctrl && k === 'KeyS') return flush()", "if (ctrl && k === 'KeyS') return", '2 สถานะ'),
    ('ล้อก่อนปิดไม่ถูกเก็บ', '  flush()\n  panel?.destroy()', '  panel?.destroy()', '2 สถานะ'),
    ('แก้ท่านับเป็นย้อนงานวาด', '  finish()                    ', '  mark(); finish()            ', '2 ย้อน'),
    ('ไม่บอกว่ายังไม่บันทึก', 'waiting = dirty = true; rest.version', 'waiting = true; rest.version', '2 สถานะ'),
    ('เปิดเฉย ๆ ก็สร้างหุ่น', '  panel.focus()\n}', '  panel.focus(); if (!saved) store(fresh)\n}', '1 ไม่เปิด'),
    ('รวมชั้นแล้วหุ่นหาย', 'if(figure)out.scene3dId=figure', '', '2 รวม'),
    ('เวอร์ชันเก่าไม่คืนท่า', 'scene3dId:v.scene3dId||L().scene3dId', 'scene3dId:undefined', '2 รวม'),
    ('เปิดบนเลเยอร์ล็อก', 'if (L().locked) return', 'if (0) return', '1 ไม่เปิด'),
    ('สองเลเยอร์หุ่นเดียว: ตัวที่สองไม่ได้ท่า', 'if (e) readable(e.raw) ? adopt(key, e) : link(key, e)', 'if (e && !(readable(e.raw) && owner.has(e.id))) link(key, e)', '3 สอง'),
    ('ลากแล้วท่าไม่เปลี่ยนก็บันทึก', 'if(moved)end();', 'if(moved)change(s,true);', '3 ลาก'),
    ('กลับท่าเดิมต้องตรงทุกหลัก', 'Math.abs(a-b)<1e-6', 'false', '3 ลากออก'),
    ('แถบกลับที่เดิมยังนับว่าแก้', 'if(v===from.v)', 'if(0)', '3 ลากออก'),
    ('ท่าเดิมแต่ยังขึ้นว่าไม่บันทึก', 'if (dirty) { dirty = false; say(rest.text) }', '', '3 ลากออก'),
    ('บันทึกกลางการลากแล้วลากกลับ ไฟล์ค้างท่ากลาง', 'e && JSON.stringify({...e.raw, ...scene, id: e.id}) !== JSON.stringify(e.raw))', '0)', '3 ลากออก'),
    ('งานที่แทรกก่อนลากต่อไม่ลงไฟล์', 'if (!waiting || !dirty || version !== rest.version) rest', 'if (!waiting) rest', '3 มีงานอื่น'),
    ('งานที่แทรกหลังลากครั้งสุดท้ายไม่ลงไฟล์', 'dirty && version !== rest.version || ', '', '3 มีงานอื่น'),
    ('ร่างไม่ตามการย้าย/หมุน', 'render(ctx(c), c.width, c.height, s, -R.x * s, -R.y * s, [{...l, ', 'render(ctx(c), c.width, c.height, s, -R.x * s, -R.y * s, [{...l, x: 0, y: 0, r: 0, ', '4'),
    ('ร่างเลื่อน 3 หน่วย', '-R.x * s, -R.y * s, [{', '(3 - R.x) * s, -R.y * s, [{', '4'),
    ('ร่างไม่กลับด้านตามหุ่น', 'if(back)g.drawImage(back,R.x,R.y,R.w,R.h)', 'if(back){g.save();if(mirror()){g.translate(2*R.x+R.w,0);g.scale(-1,1)}g.drawImage(back,R.x,R.y,R.w,R.h);g.restore()}', '4'),
    ('ร่างใช้ความจางของเลเยอร์', "visible: true, alpha: 100, blend: 'source-over'}], false, true)", 'visible: true}], false, true)', '4'),
    ('วาดร่างใหม่ทุกเฟรม', 'if(paper&&paper.key===key&&paper.under===under)return paper.c', '', '4'),
    ('ไม่ลองโหลดร่างใหม่', 'setTimeout(sketch, bad ? wait : 0,', 'if (!bad) setTimeout(sketch, 0,', '4'),
    ('ปุ่มแสดงร่างทำให้งานเปลี่ยน', "VIEW.sketch=$('sketch').checked;shown();", "VIEW.sketch=$('sketch').checked;shown();onChange(E.copy(s),true);", '4'),
    ('ปิดร่างแล้วยังเห็น', 'if(!under||!VIEW.sketch)return null', 'if(!under)return null', '4'),
    ('เอาออกแล้วไฟล์ยังมีหุ่น', "if (now) { gone = now; links.set(target.id, '') }", 'if (now) { gone = now }', '5'),
    ('ย้อนงานวาดแล้วหุ่นที่เอาออกกลับมา', "links.set(target.id, '') }", 'links.delete(target.id); delete target.scene3dId }', '5 เอาหุ่นออกแล้ว'),
    ('เอาออกแล้วยังเหลือชื่อหุ่นในเลเยอร์', "if (links.get(key) === '') delete r.scene3dId; continue", 'continue', '5'),
    ('ย้อนท่าไม่เอาหุ่นกลับ', 'e.raw = raw; links.set(target.id, e.id)', 'e.raw = raw', '5'),
    ('เอาหุ่นออกนับเป็นย้อนงานวาด', '    return finish()  ', '    mark(); return finish()  ', '5'),
    ('ไม่มีหุ่นแต่ล้อยังแก้กล้อง', 'e.preventDefault();if(held||gone)return;', 'e.preventDefault();if(held)return;', '5'),
    ('มีปุ่มเอาออกกับหุ่นรุ่นใหม่', 'redoB.hidden = removeB.hidden = true', 'redoB.hidden = true', '5'),
    ('เพิ่มช่องหุ่นในงานเก่า', 'if (list.length || had)', 'if (1)', '3 โปร'),
]


async def go(tmp, damage, only):
    with socket.socket() as q: q.bind(('127.0.0.1', 0)); port = q.getsockname()[1]          # the server answers only to its own address
    folder = boxes.make(DEV, tmp / 'web', port); s = boxes.load(folder); s.Handler.log_message = lambda *a: None
    if damage: page = folder / 'v058' / 'index.html'; t = page.read_bytes().decode('utf8'); assert t.count(damage[0]) == 1, (damage[0], t.count(damage[0])); page.write_bytes(t.replace(*damage).encode('utf8'))
    srv = s.ThreadingHTTPServer(('127.0.0.1', port), s.Handler); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
    proc = subprocess.Popen([str(EDGE), '--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
                             '--remote-debugging-port=0', f'--user-data-dir={tmp}\\edge', '--window-size=1500,1000', 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); rows = []
    try:
        port_file = tmp / 'edge' / 'DevToolsActivePort'
        for _ in range(150):
            if port_file.exists() and port_file.read_text().count('\n'): break
            await asyncio.sleep(.1)
        async with aiohttp.ClientSession() as web:
            async with web.get(f'http://127.0.0.1:{port_file.read_text().split()[0]}/json') as r: url = next(t['webSocketDebuggerUrl'] for t in await r.json() if t['type'] == 'page')
            async with web.ws_connect(url, max_msg_size=0) as ws:
                p = Page(ws); reader = asyncio.ensure_future(p.listen()); await p('Runtime.enable'); await p('Page.enable'); await p.size(1500, 1000); k = Ink(p, s, f'http://127.0.0.1:{port}/ep/1')
                for name, f in checks:
                    if only and not any(o in name for o in only): continue
                    p.errors.clear()
                    try: text = await f(k); assert not p.errors, p.errors[:3]; rows.append((name, True, text))
                    except (AssertionError, asyncio.TimeoutError, KeyError, StopIteration, TypeError, AttributeError, json.JSONDecodeError) as e: rows.append((name, False, f'{type(e).__name__} {str(e)[:900]}'))
                    if damage and not rows[-1][1]: break
                reader.cancel()
    finally: subprocess.run(['taskkill', '/T', '/F', '/PID', str(proc.pid)], capture_output=True); proc.wait(10); srv.shutdown(); srv.server_close()
    return rows

def run(damage=None, only=None):
    d = Path(tempfile.mkdtemp(prefix='inkfigure-'))
    try: return asyncio.run(go(d, damage, only))
    finally:
        for _ in range(25):                                                      # the browser lets go of its files a moment after it ends
            shutil.rmtree(d, ignore_errors=True)
            if not d.exists(): break
            time.sleep(.2)
def part(names): return run(only=names)
def broken(b):                                                                   # b[3]: the group of checks to try first; the others follow only when it notices nothing
    first = [n for n, _ in checks if n.startswith(b[3])] if len(b) > 3 else []
    for names in (first, [n for n, _ in checks if n not in first]):
        hit = [n for n, ok, _ in run(b[1:3], names) if not ok] if names else []
        if hit: break
    return b[0], hit

if __name__ == '__main__':
    bad = 0
    if '--breaks' in sys.argv:
        with ProcessPoolExecutor(10, max_tasks_per_child=1) as pool:
            for name, hit in pool.map(broken, BREAKS): print(f'{"จับได้ " if hit else "หลุด!!"} {name}: {", ".join(hit) or "-"}', flush=True); bad += not hit
        print(f'ทำพังโดยตั้งใจ {len(BREAKS)} แบบ | จับได้ {len(BREAKS) - bad}')
    else:
        only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else ''; names = [n for n, _ in checks if only in n]; N = 4      # four browsers at a time, each with a server of its own
        with ProcessPoolExecutor(N) as pool: rows = sorted((r for rs in pool.map(part, [names[i::N] for i in range(N) if names[i::N]]) for r in rs), key=lambda r: names.index(r[0]))
        for n, ok, t in rows: print(f'{"ผ่าน " if ok else "ไม่ผ่าน"} {n}: {t}'); bad += not ok
        print(f'รวม {len(rows)} ข้อ | ผ่าน {len(rows) - bad} | ไม่ผ่าน {bad}')
    sys.exit(bool(bad))
