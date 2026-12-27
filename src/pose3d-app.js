/* The 3D figure panel inside INKFRAME. Runs after ui06.js: adds the button, opens the panel and keeps the figures in the document.
   A figure (Scene3D, docs/V06-INTERFACE.md) is stored in d.scenes3d[]; layer.scene3dId names the one a layer uses.
   Rules
   - Every layer and every old version has a figure of its own: whatever copies a layer (copy, lasso, merge, AI result, old version) gets a copy of the figure.
   - The panel has its own undo. Undo and redo of the drawing never take a pose back; they only bring a layer back together with its figure.
   - The figure of a deleted layer leaves the file, but stays here until the page closes, so undo finds it again.
   - The drawing of the layer is shown behind the figure. It is only looked at: nothing about it is saved.
   - A figure that is taken away leaves the file at once. Undo in the panel brings it back; undo of the drawing does not.
   - Data this version cannot read (a newer v, broken, unknown) is never changed and never dropped. */
(() => {
'use strict'
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
const VERSION = 1

/* ---------- the figures of the document ---------- */
let pool = null, foreign = false, had = false       // pool: {raw, id, used, mine} in the order of the file; null until the document is there
const byId = new Map(), links = new Map(), owner = new Map()     // links: layer or old version -> figure id, '' when it was taken away; owner: figure id -> the first that used it
const records = () => [...d.layers.map(l => [l.id, l]), ...(d.versions || []).map(v => ['v' + v.saved + v.id, v])]
const readable = raw => raw.v === VERSION
function take(raw, first) {
  const id = raw && typeof raw === 'object' && typeof raw.id === 'string' && !byId.has(raw.id) ? raw.id : null
  if (!first && !id) return
  const e = {raw, id, used: false, mine: false}
  pool.push(e); if (id) byId.set(id, e)
}
function link(key, e) { links.set(key, e.id); e.used = true; if (!owner.has(e.id)) owner.set(e.id, key) }
function adopt(key, e) {                            // a figure that has an owner is copied: never one figure for two
  if (owner.has(e.id)) { e = {raw: {...structuredClone(e.raw), id: uid()}, used: true, mine: true}; e.id = e.raw.id; pool.push(e); byId.set(e.id, e) }
  link(key, e)
}
function load() {
  pool = []; had = 'scenes3d' in d; foreign = had && !Array.isArray(d.scenes3d)
  if (foreign) return
  for (const raw of d.scenes3d || []) take(raw, true)
  // Two layers with one figure: the second gets a copy, in the file with the next change. A figure this version cannot read stays as it is.
  for (const [key, r] of records()) { const e = byId.get(r.scene3dId); if (e) readable(e.raw) ? adopt(key, e) : link(key, e) }
}
function own() {                                    // before every save: each layer its own figure, and the list in the document up to date
  if (!d) return
  if (!pool) load()
  if (foreign) return
  if (Array.isArray(d.scenes3d)) for (const raw of d.scenes3d) take(raw, false)
  const now = new Set()
  for (const [key, r] of records()) {
    const e = byId.get(links.get(key) ?? r.scene3dId)
    if (!e) { if (links.get(key) === '') delete r.scene3dId; continue }
    if (!links.has(key)) adopt(key, e)
    r.scene3dId = links.get(key); now.add(r.scene3dId)
  }
  const list = pool.filter(e => now.has(e.id) || !e.mine && !(e.id && e.used && readable(e.raw))).map(e => e.raw)
  if (list.length || had) d.scenes3d = list; else delete d.scenes3d
}
const figureOf = l => pool && !foreign ? byId.get(links.get(l.id)) : undefined

// For the AI: a copy of the figure of a layer, or null when there is none this version can use.
globalThis.sceneOf60 = l => { const e = figureOf(l); return e && !broken(e.raw) ? structuredClone(e.raw) : null }

/* ---------- a new figure ---------- */
// Where the picture of the layer is, or else the part of the page on the screen; at most 2:1, inside the page.
function place() {
  const l = L(), b = bounds(l), q = b && docBox(l, b), top = -oy / z, bottom = top + C.height / z
  let [x, y, r, e] = q ? [q.x, q.y, q.r, q.b] : [0, top, d.w, bottom]
  x = Math.max(0, x); y = Math.max(0, y); r = Math.min(d.w, r); e = Math.min(d.h, e)
  if (r - x < 1 || e - y < 1) { x = 0; r = d.w; const mid = Math.max(0, Math.min(d.h, (top + bottom) / 2)); y = e = mid }
  let w = Math.max(r - x, 256), h = Math.max(e - y, 256)
  h = Math.max(w / 2, Math.min(w * 2, h)); w = Math.max(w, h / 2)
  w = Math.min(d.w, Math.round(w)); h = Math.min(d.h, Math.round(h))
  const fit = (lo, hi, size, all) => Math.round(Math.max(0, Math.min(all - size, (lo + hi - size) / 2)))
  return {x: fit(x, r, w, d.w), y: fit(y, e, h, d.h), w, h}
}
function broken(raw) {
  if (!readable(raw)) return typeof raw.v === 'number' && raw.v > VERSION
    ? 'หุ่นนี้สร้างด้วย INKFRAME รุ่นใหม่กว่า รุ่นนี้จึงแก้ไม่ได้ ข้อมูลหุ่นยังอยู่ครบ และจะถูกบันทึกไว้เหมือนเดิม เปิดด้วยรุ่นใหม่เพื่อแก้ท่า'
    : 'อ่านข้อมูลหุ่นนี้ไม่ได้ จึงแก้ไม่ได้ ข้อมูลเดิมยังเก็บไว้ ไม่ได้ลบ'
  try { const b = Pose3D.docBounds(raw); if ([b.x, b.y, b.r, b.b].every(Number.isFinite) && b.r > b.x && b.b > b.y) return '' } catch {}
  return 'ข้อมูลหุ่นนี้เสีย จึงแก้ไม่ได้ ข้อมูลเดิมยังเก็บไว้ ไม่ได้ลบ'
}

/* ---------- the drawing behind the figure ---------- */
// Made once when the panel opens, and again when pictures of the layer arrive. The layer as it lies on the page, even when hidden or faint.
const frameKey = R => [R.x, R.y, R.w, R.h].join()
let framed = ''
function sketch(view, R, wait = 2000) {
  if (panel !== view || view.scene && frameKey(view.scene.stage.rect) !== frameKey(R)) return
  const l = target, b = bounds(l), q = b && docBox(l, b)
  if (!q) return view.backdrop(null, null, 'เลเยอร์นี้ยังไม่มีภาพร่าง')
  if (q.r <= R.x || q.b <= R.y || q.x >= R.x + R.w || q.y >= R.y + R.h) return view.backdrop(null, null, 'ภาพร่างของเลเยอร์อยู่นอกกรอบของหุ่น')
  const s = Math.min(2, 2048 / Math.max(R.w, R.h)), c = canvas(Math.max(1, Math.round(R.w * s)), Math.max(1, Math.round(R.h * s)))
  const waits = render(ctx(c), c.width, c.height, s, -R.x * s, -R.y * s, [{...l, visible: true, alpha: 100, blend: 'source-over'}], false, true)
  view.backdrop(c, {x: R.x, y: R.y, w: c.width / s, h: c.height / s}, !waits.length ? '' : wait > 2000 ? 'โหลดภาพร่างได้ไม่ครบ กำลังลองใหม่' : 'กำลังโหลดภาพร่าง…')
  if (waits.length) Promise.allSettled(waits).then(r => { const bad = r.some(v => v.status === 'rejected'); setTimeout(sketch, bad ? wait : 0, view, R, bad ? Math.min(60000, wait * 2) : wait) })
}

/* ---------- the panel ---------- */
const button = el('button', {id: 'figure3d', textContent: 'หุ่น 3D', title: 'จัดท่าหุ่น 3D ของเลเยอร์ที่เลือก', onclick: () => host ? close() : open()})
button.setAttribute('aria-pressed', 'false')
$('guides').after(button)
const header = document.querySelector('body>header'), main = C.parentNode
let host = null, panel = null, target = null, fresh = null, gone = null, waiting = false, rest = null, before = null, undoB, redoB, removeB, fitB     // gone: the figure taken away while the panel is open
button.addEventListener('pointerdown', () => { if (!host) before = document.activeElement })

function shut(on) {                                 // only the panel, the save button and the panel button work while it is open
  document.body.classList.toggle('figure6', on)
  left.inert = main.inert = on; right.inert = on
  for (const e of header.children) if (e !== button && e !== $('save')) e.inert = on
  button.classList.toggle('on', on); button.setAttribute('aria-pressed', on)
}
function open() {
  if (!d || host) return
  if (busyAI || candidate || brushEdit) return say('ทำงาน AI ให้เสร็จหรือยกเลิกก่อน แล้วค่อยเปิดหุ่น 3D')
  if (g || gesture55 || exporting) return
  if (L().locked) return say('เลเยอร์นี้ล็อกอยู่ ปลดล็อกก่อน แล้วค่อยเปิดหุ่น 3D')
  if (!pool) load()
  target = L(); waiting = false
  const saved = figureOf(target), room = el('div', {id: 'figureRoom6'})
  const why = foreign ? 'ไฟล์งานนี้เก็บข้อมูลหุ่นในแบบที่รุ่นนี้ไม่รู้จัก จึงแก้ไม่ได้ ข้อมูลเดิมยังเก็บไว้ ไม่ได้ลบ' : saved ? broken(saved.raw) : ''
  undoB = el('button', {id: 'figureUndo6', textContent: '↶ ย้อนท่า', title: 'Ctrl+Z', disabled: true, onclick() { panel.undo(); panel.focus() }})
  redoB = el('button', {id: 'figureRedo6', textContent: '↷ ทำซ้ำท่า', title: 'Ctrl+Shift+Z', disabled: true, onclick() { panel.redo(); panel.focus() }})
  removeB = el('button', {id: 'figureRemove6', textContent: 'เอาหุ่นออก', title: 'เอาหุ่นออกจากเลเยอร์นี้ ภาพวาดไม่เปลี่ยน กดย้อนท่าเพื่อเอากลับได้ก่อนปิดแผง', disabled: true, onclick() { panel.remove(); panel.focus() }})
  fitB = el('button', {id: 'figureFit6', textContent: 'จัดกรอบให้ตรงร่าง', title: 'ย้ายกรอบของหุ่นไปตรงภาพร่างของเลเยอร์ ท่าและกล้องไม่เปลี่ยน กดย้อนท่าได้', onclick() { panel.place(place()); panel.focus() }})
  const shutB = el('button', {id: 'figureClose6', textContent: 'ปิดแผง (Esc)', onclick: close})
  host = el('section', {id: 'figurePanel6'}, el('div', {id: 'figureBar6'}, el('b', {textContent: 'หุ่น 3D'}), el('span', {textContent: 'เลเยอร์ ' + target.name}), fitB, removeB, undoB, redoB, shutB), room)
  host.setAttribute('role', 'dialog'); host.setAttribute('aria-label', 'หุ่น 3D')
  $('quick55').hidden = true
  document.body.append(host); shut(true)
  if (why) return refuse(room, why)
  fresh = saved ? null : {...Pose3DPresets.make('stand', place()), id: uid()}
  try { panel = Pose3DPanel.mount(room, {scene: saved ? saved.raw : fresh, onChange: changed, onSame: unchanged}) }
  catch (e) { console.error(e); return refuse(room, 'เปิดหุ่นนี้ไม่ได้ ข้อมูลเดิมยังเก็บไว้ ไม่ได้ลบ') }
  removeB.disabled = !saved
  framed = frameKey(panel.scene.stage.rect); sketch(panel, panel.scene.stage.rect)
  panel.focus()
}
function refuse(room, text) { panel = null; undoB.hidden = redoB.hidden = removeB.hidden = fitB.hidden = true; room.replaceChildren(el('p', {id: 'figureWhy6', textContent: text})); room.firstChild.setAttribute('role', 'alert'); $('figureClose6').focus() }
function changed(scene, final) {
  if (final) store(scene)
  else {
    if (!waiting || !dirty || version !== rest.version) rest = {dirty, text: $('status').textContent}        // other work can come in, or be saved, in the middle of a drag
    waiting = dirty = true; rest.version = ++version; say('ยังไม่บันทึก • กำลังจัดท่า')                        // a save that is under way does not have this pose
  }
  if (scene && panel && frameKey(scene.stage.rect) !== framed) { framed = frameKey(scene.stage.rect); sketch(panel, scene.stage.rect) }
  buttons(scene)
}
function buttons(scene) { if (panel) { undoB.disabled = !panel.canUndo && !waiting; redoB.disabled = !panel.canRedo; removeB.disabled = !scene; fitB.disabled = !panel.scene } }
function unchanged(scene) {                         // dragged away and back: as if nothing was touched
  if (waiting) {
    const e = figureOf(target)
    if (rest.dirty || dirty && version !== rest.version || e && JSON.stringify({...e.raw, ...scene, id: e.id}) !== JSON.stringify(e.raw)) e ? store(scene) : (waiting = false, finish())    // an earlier change still has to be saved, other work that came in during it too, or the middle of this drag was
    else { waiting = false; if (dirty) { dirty = false; say(rest.text) } }
  }
  buttons(figureOf(target))
}
function store(scene) {
  const now = figureOf(target), e = now || gone
  if (!scene) {
    if (now) { gone = now; links.set(target.id, '') } else if (!waiting) return
    waiting = false
    return finish()                                 // own() takes it out of the layer and the file
  }
  const raw = {...e?.raw, ...scene, id: e ? e.id : fresh.id}
  if (now && !waiting && JSON.stringify(raw) === JSON.stringify(e.raw)) return
  waiting = false
  if (e) { e.raw = raw; links.set(target.id, e.id) }
  else { const e = {raw, id: raw.id, used: true, mine: true}; pool.push(e); byId.set(e.id, e); link(target.id, e) }
  finish()                                          // no mark(): a pose is not a step of the drawing's undo
}
function flush() { if (panel && waiting) panel.report() }       // the wheel reports its last step only after a moment
function close() {
  if (!host) return
  flush()
  panel?.destroy(); host.remove(); host = panel = target = fresh = gone = null
  shut(false); pose60()
  const back = before; before = null
  if (back && back !== document.body && back.isConnected) back.focus()
  else if (back) document.activeElement?.blur()
  else button.focus()                               // opened with the keyboard
}
window.addEventListener('keydown', e => {
  if (!host || document.querySelector('dialog[open]')) return
  const ctrl = (e.ctrlKey || e.metaKey) && !e.altKey, k = e.code
  if (ctrl && k === 'KeyS') return flush()          // INKFRAME saves
  if (k === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); return close() }
  if (e.target.closest?.('.p3d')) return            // the panel has its own rules
  e.stopImmediatePropagation()
  if (ctrl && (k === 'KeyZ' || k === 'KeyY')) { e.preventDefault(); if (panel) k === 'KeyY' || e.shiftKey ? panel.redo() : panel.undo() }
  else if (ctrl && ['KeyJ', 'KeyG', 'KeyE', 'KeyT', 'KeyN'].includes(k)) e.preventDefault()
}, true)

/* ---------- into the program ---------- */
const finish0 = finish, refresh0 = refresh
finish = () => { own(); finish0() }
refresh = () => {
  if (d && !pool) load()
  refresh0()
  const rows = $('list').children
  d.layers.forEach((l, j) => { if (figureOf(l)) rows[rows.length - 1 - j].append(el('i', {className: 'tag6', textContent: 'หุ่น', title: 'เลเยอร์นี้มีหุ่น 3D'})) })
}
if (d) refresh()
})()
