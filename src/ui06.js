/* INKFRAME UI 06. Runs after the original script: moves the existing controls (same ids, same handlers)
   into a new layout and wraps a few functions. Drawing, saving and generation logic are not changed. */
(() => {
'use strict'
const known = new Map([...document.querySelectorAll('[id]')].map(e => [e.id, e]))   // still found while detached
const $ = id => known.get(id) || document.getElementById(id)
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
const head = t => el('div', {className: 'h6', textContent: t})
const sep = () => el('div', {className: 'sep6'})
const label = (id, text, title) => { $(id).textContent = text; if (title) $(id).title = title; return $(id) }
const main = C.parentNode, header = document.querySelector('body>header'), panel = $('panelAI'), config = $('configAI')
const attic = el('div', {id: 'attic6', hidden: true})      // replaced controls stay reachable by id
document.body.append(attic)
document.body.classList.add('u6')
left.classList.add('left6'); right.classList.add('right6')

/* ---------- top bar: file | history | view | library ---------- */
const zoomText = el('span', {id: 'zoom6'})
const flip = el('button', {textContent: 'กลับด้าน', title: 'กลับมุมมองซ้ายขวา ไม่กระทบภาพจริง (F)', onclick() { mirror *= -1; view55() }})
const bar = [header.querySelector('b'), label('save', 'บันทึก', 'Ctrl+S'), sep(),
  label('undo', '↶ ย้อน', 'Ctrl+Z'), label('redo', '↷ ทำซ้ำ', 'Ctrl+Shift+Z'), sep(),
  label('minus', '−', 'ซูมออก'), zoomText, label('plus', '＋', 'ซูมเข้า'), label('fit', 'พอดีจอ', '0'), flip, $('guides'),
  el('div', {className: 'grow'}), label('lib', 'คลังภาพ', 'Asset Library'), $('keysBtn'), label('export', 'ส่งออก ZIP')]
attic.append(...header.children)
header.append(...bar)
$('lib').classList.remove('on')

/* ---------- left panel, tab 1: drawing ---------- */
const TOOLBOX = {
  'วาดและถม': ['G-Pen', 'Mapping Pen', 'Brush Pen', 'Pencil', 'Solid Black', 'Fill', 'Ink Splash', 'Eraser'],
  'โทนและเส้นเอฟเฟกต์': ['Screentone', 'Hatching', 'Speed Lines', 'Burst'],
  'รูปทรง': ['Line', 'Ellipse', 'Frame', 'Bubble'],
  'เลือก ย้าย ข้อความ': ['Move', 'Lasso', 'Text', 'Hand']}
const NAMES = {'G-Pen': 'G-Pen', 'Mapping Pen': 'เส้นบาง', 'Brush Pen': 'พู่กัน', Pencil: 'ดินสอ', 'Solid Black': 'ถมดำ', Fill: 'เทสี', 'Ink Splash': 'หมึกกระเซ็น', Eraser: 'ยางลบ',
  Screentone: 'สกรีนโทน', Hatching: 'แรเงาเส้น', 'Speed Lines': 'เส้นความเร็ว', Burst: 'เส้นระเบิด', Line: 'เส้นตรง', Ellipse: 'วงรี', Frame: 'กรอบช่อง', Bubble: 'กล่องคำพูด',
  Move: 'ย้าย', Lasso: 'บ่วงเลือก', Text: 'ข้อความ', Hand: 'เลื่อนจอ'}
const dots = 'M6 6v.01M12 6v.01M18 6v.01M6 12v.01M12 12v.01M18 12v.01M6 18v.01M12 18v.01M18 18v.01'
const ICON = {'G-Pen': icons[0], 'Mapping Pen': 'M4 20l1-4 3 3zM6 18L20 4', 'Brush Pen': 'M20 3l-9 10M11 13c-3-1-5 1-5 4 0 2-1 3-3 4 5 1 10 0 10-4 0-2-1-3-2-4z',
  Pencil: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4', 'Solid Black': 'M12 5a7 7 0 1 0 0 14 7 7 0 1 0 0-14', Fill: icons[4], 'Ink Splash': 'M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6M5 5v.01M18 5v.01M20 15v.01M5 17v.01M13 20v.01',
  Eraser: icons[1], Screentone: dots, Hatching: 'M4 12l8-8M4 20L20 4M12 20l8-8', 'Speed Lines': 'M3 6h18M9 10h12M3 14h13M10 18h11', Burst: icons[6], Line: 'M4 20L20 4',
  Ellipse: 'M12 5c5 0 9 3 9 7s-4 7-9 7-9-3-9-7 4-7 9-7z', Frame: 'M4 4h16v16H4z', Bubble: 'M12 4c5 0 9 3 9 6.500S17 17 12 17l-5 4 .5-4.800C4.800 15 3 13 3 10.500 3 7 7 4 12 4z',
  Move: icons[3], Lasso: icons[2], Text: icons[7], Hand: icons[8]}
const toolButtons = {}, draw = el('section', {id: 'draw6'})
for (const [title, list] of Object.entries(TOOLBOX)) {
  const box = el('div', {className: 'box6'})
  for (const t of list) {
    const b = toolButtons[t] = el('button', {onclick: () => choose(t)})
    b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[t]}"/></svg><span></span><kbd></kbd>`
    b.querySelector('span').textContent = NAMES[t]
    if (t === 'Solid Black') b.firstChild.classList.add('solid')
    if (['Screentone', 'Ink Splash'].includes(t)) b.firstChild.classList.add('dots')
    box.append(b)
  }
  draw.append(head(title), box)
}
const inkRow = el('div', {id: 'ink6'}, label('black', '● ดำ'), label('white', '○ ขาว'), label('swatch', '⇄', 'สลับดำ/ขาว (X)'))
props.firstElementChild.className = 'h6'
props.firstElementChild.textContent = 'ตั้งค่าเครื่องมือ'
props.insertBefore($('tip54'), $('brushBar'))
props.insertBefore(inkRow, $('brushBar'))
const presets = el('div', {id: 'preset6'}, $('brushBar'), $('brushActions'), $('presetCaption'), $('sample'))
$('basics').after(presets)
label('bookOpen', 'คลังบรัช'); label('save56', 'บันทึกเป็นพรีเซ็ต')
$('dynamics').querySelector('summary').textContent = 'น้ำหนักเส้นและแรงกด'
const ruler = $('ruler54').closest('details')
ruler.open = false; ruler.querySelector('summary').textContent = 'ไม้บรรทัด Perspective'
draw.append(props)

/* ---------- left panel, tab 2: AI ---------- */
const field = (title, ...kids) => [head(title), ...kids]
const slider = (id, valueId, text) => el('label', {}, text, $(valueId), $(id))
const retitle = (id, text) => { const l = $(id).closest('label'); l.firstChild.textContent = text; return l }
const chipSync = []
function chips(id, n, names, special) {
  const s = $(id), box = el('div', {className: 'chips6'})
  box.style.setProperty('--n', n)
  for (const v of Object.keys(names)) {
    const b = el('button', {textContent: names[v], onclick() {
      if (special?.[v]) return special[v]()
      s.value = v
      for (const type of ['change', 'input']) s.dispatchEvent(new Event(type, {bubbles: true}))
      sync()
    }})
    chipSync.push(() => { const on = s.value === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on) })
    box.append(b)
  }
  s.hidden = true
  return el('div', {}, box, s)
}
panel.removeAttribute('style')
const aiTools = el('div', {id: 'aiTools6'})
let aiTool = 'gen'
const genTab = el('button', {textContent: 'เจนจากร่าง', onclick: () => pickAI('gen')})
const cutTab = el('button', {textContent: 'ตัดพื้นหลัง', onclick: () => pickAI('cut')})
const fixTab = label('repairStart', 'ซ่อมเฉพาะจุด')
fixTab.removeAttribute('style')
const fixStart = fixTab.onclick
fixTab.onclick = () => { if (brushEdit) return; fixStart(); if (!brushEdit) showAI($('status').textContent) }
aiTools.append(genTab, fixTab, cutTab)
function pickAI(t) { if (brushEdit) $('exitMask').click(); aiTool = t; $('notice').textContent = ''; sync() }

const from = el('div', {id: 'from6'}, el('span', {textContent: 'ใช้เลเยอร์'}), el('b'))
const seedRow = $('seedAI').parentNode
seedRow.id = 'seed6'; seedRow.className = ''
const advanced = el('details', {}, el('summary', {textContent: 'ตั้งค่าละเอียด'}),
  retitle('mix58', 'น้ำหนัก Lineart LoRA'), retitle('ink58', 'ความเข้มหมึก'), retitle('cfg58', 'CFG'), retitle('steps58', 'Steps'),
  retitle('weight58', 'น้ำหนักทิศทาง'))
const refLabel = $('ref57').closest('label')
refLabel.className = 'check6'
advanced.append(refLabel, slider('power', 'pv', 'น้ำหนักภาพอ้างอิง'))
const words = $('neg57').closest('details')
words.querySelector('summary').textContent = 'คำที่ไม่ต้องการ / ตรวจคำสั่งจริง'
$('partBox').prepend(...field('วาดส่วนไหน', chips('part57', 3, {'': 'ทั้งภาพ', hand: 'มือ', arm: 'แขน', head: 'หัว', leg: 'ขา เท้า', other: 'ส่วนอื่น'})))
const parts = [
  ...field('ภาพนี้คืออะไร', chips('subject57', 3, {human: 'คน', animal: 'สัตว์', object: 'สิ่งของ', background: 'ฉาก', effect: 'เอฟเฟกต์', free: 'ทั่วไป'})),
  $('partBox'),
  ...field('บรรยายภาพ', $('promptAI')),
  ...field('ตัวละครอ้างอิง', $('charBox'), el('p', {className: 'hint6', textContent: 'เลือกเลเยอร์ที่มีตัวละครเดิม แล้วเจนจากร่างมุมใหม่ ไม่ใช้กับซ่อมเฉพาะจุดและตัดพื้นหลัง'})),
  ...field('ท่าจากหุ่น 3D', $('poseBox')),
  ...field('ทิศทางและท่าทาง', $('dir58'), $('action58')),
  ...field('สไตล์หมึก', chips('pack58', 2, {dark: 'Dark Ink B', base: 'P Manga'}), slider('sk', 'sv', 'ยึดตามเส้นร่าง')),
  ...field('ผลลัพธ์', chips('kind', 2, {character: 'ตัวละคร โปร่งใส', line: 'ลายเส้น โปร่งใส', full: 'ภาพเต็มฉาก', bg: 'ฉากหลัง'})),
  ...field('พื้นที่ที่ส่งให้ AI', chips('crop57', 2, {all: 'ทั้งเลเยอร์', smart: 'ตัดขอบว่าง', manual: 'ลากกรอบ', panel: 'พอดีช่อง'},
    {panel() { if (!panelOf(L())) return showAI('เลเยอร์นี้ไม่ได้อยู่ในช่อง • กด "ใส่ในช่อง" ที่แถบเลเยอร์ก่อน'); $('crop57').value = 'panel'; if ($('kind').value === 'character' && !$('part57').value) $('kind').value = 'full'; plan57() },
    manual() { $('region57').click(); showAI('ลากกรอบบนผ้าใบเพื่อเลือกพื้นที่ • Esc ยกเลิก') }})),
  advanced, words]
$('action58').style.marginTop = '5px'
const go = el('div', {id: 'go6'}, seedRow, label('gen', 'เจนภาพ', 'Ctrl+Enter'))
$('gen').removeAttribute('style')
attic.append(...config.childNodes)
advanced.append($('legacy'))
config.append(...parts, go)
for (const o of [...$('kind').options]) if (o.value === 'cut') o.hidden = true   // now its own tool

const cutPane = el('div', {id: 'cut6'}, el('p', {className: 'hint6', textContent: 'แยกตัวละครหรือวัตถุออกจากพื้นหลังของเลเยอร์นี้ โดยไม่เจนภาพใหม่ ต้นฉบับยังอยู่ครบ'}),
  el('button', {className: 'big6', textContent: 'ตัดพื้นหลัง', onclick() {
    const kind = $('kind').value, crop = $('crop57').value
    $('kind').value = 'cut'
    if (crop === 'manual' || crop === 'panel') $('crop57').value = 'all'
    const run = generateAI()          // reads "kind" synchronously
    $('kind').value = kind
    run.finally(() => { $('crop57').value = crop; sync() })
  }}))
const mask = $('maskPanel')
mask.querySelector('small').remove()
const brushLabel = el('label', {}, 'ขนาดแปรง Mask', el('output', {id: 'brushV6'}), $('brushW'))
const fixPrompt = $('fixPrompt'), noise = retitle('editNoise', 'แก้มากแค่ไหน'), fixSeed = retitle('editSeed', 'Seed'), keep = $('keepAlpha').closest('label')
noise.insertBefore(el('output', {id: 'noiseV6'}), $('editNoise'))
keep.className = 'check6'
for (const e of [fixPrompt, fixSeed.querySelector('input'), keep]) e.removeAttribute('style')
mask.replaceChildren(el('p', {className: 'hint6', textContent: 'ระบายสีชมพูทับจุดที่ต้องการแก้ แล้วบอกว่าอยากให้เป็นแบบไหน'}),
  brushLabel, el('div', {className: 'pair6'}, label('removeStroke', 'ย้อนเส้น'), label('resetMask', 'ล้างทั้งหมด')),
  ...field('อยากให้แก้เป็นแบบไหน', fixPrompt), noise, fixSeed, keep,
  el('div', {style: 'display:grid;gap:6px;margin-top:14px'}, label('repairRun', 'ซ่อมส่วนที่ระบาย'), label('exitMask', 'ออกโดยไม่ซ่อม')))
for (const [id, out] of [['brushW', 'brushV6'], ['editNoise', 'noiseV6']]) $(id).addEventListener('input', () => $(out).value = $(id).value)

const bar6 = el('div', {id: 'aiBar6'}, el('span', {id: 'spin6'}), $('notice'), $('review'))
$('notice').setAttribute('role', 'status')
label('accept', 'เก็บเป็นเลเยอร์ใหม่'); label('cancelAI', 'ยกเลิก')
main.append(bar6)
attic.append(...panel.childNodes)
label('legacy', 'เปิด AI Studio เดิม')
panel.append(aiTools, from, config, cutPane, mask)

/* ---------- tabs ---------- */
const tabDraw = el('button', {textContent: 'วาด', onclick() { if (!busyAI) { panel.hidden = true; sync() } }})
const tabAI = el('button', {textContent: 'AI', onclick() { if (!busyAI && !candidate) { panel.hidden = false; sync() } }})
tabDraw.dataset.tab = 'draw'; tabAI.dataset.tab = 'ai'
const tabs = el('div', {id: 'tabs6', role: 'tablist'}, tabDraw, tabAI)
for (const b of [tabDraw, tabAI]) b.setAttribute('role', 'tab')
attic.append(...left.childNodes)
left.append(tabs, draw, panel)

/* ---------- right panel: layers ---------- */
const act = (...ids) => el('div', {className: 'acts6'}, ...ids.map(i => typeof i === 'string' ? $(i) : i))
const row = (...kids) => el('div', {className: 'row6'}, ...kids)
const mergeBtn = el('button', {textContent: 'รวมลง', title: 'รวมกับชั้นล่าง (Ctrl+E)', onclick: () => merge55()})
label('add', '＋ ใหม่', 'เพิ่มเลเยอร์ (Ctrl+Shift+N)'); label('import', 'รูปภาพ', 'นำเข้ารูปเป็นเลเยอร์'); label('copy', 'สำเนา', 'Ctrl+J'); label('del', 'ลบ')
label('up', '↑', 'เลื่อนขึ้น'); label('down', '↓', 'เลื่อนลง'); label('group', 'กลุ่ม', 'Ctrl+G')
label('mask', 'ซ่อนด้วย Mask', 'ระบายเพื่อซ่อน ไม่ลบภาพจริง'); label('restore', 'คืนส่วนที่ซ่อน')
label('stash', 'เก็บเข้าคลังภาพ').removeAttribute('style'); label('png', 'บันทึก PNG')
label('flipX', 'กลับซ้ายขวา'); label('flipY', 'กลับบนล่าง'); label('center', 'กลางจอ')
$('historyBox').querySelector('small').replaceWith(head('เวอร์ชันก่อนหน้าของเลเยอร์นี้'))
label('recall', 'ดูตัวอย่าง / คืนเวอร์ชัน')
const layerParts = [head('เลเยอร์'), el('div', {className: 'mix6'}, $('blend'), el('div', {}, $('opacity'), $('alpha'))), $('list'), $('textBox'),
  act('add', 'import', 'copy', mergeBtn, 'del'), act('up', 'down', 'rename', 'group', 'lock'), $('file'),
  row($('mask'), $('restore')), $('panelRow'), $('historyBox'),
  head('ขนาดและตำแหน่งเลเยอร์'), row(el('label', {}, 'ขนาด %', $('scale')), el('label', {}, 'มุม °', $('angle'))),
  row($('flipX'), $('flipY'), $('center')), $('info'), row($('stash'), $('png')), docOpts]
attic.append(...right.childNodes)
right.append(...layerParts)
docOpts.querySelector(':scope>summary').textContent = 'ผ้าใบ ขนาดและการแบ่งภาพ'

/* ---------- footer ---------- */
const toolText = el('span', {id: 'tool6'})
document.querySelector('body>footer').insertBefore(toolText, $('coords'))

/* ---------- state ---------- */
function sync() {
  const ai = !panel.hidden, state = brushEdit ? 'mask' : candidate ? 'review' : busyAI ? 'busy' : 'idle', now = brushEdit ? 'fix' : aiTool
  draw.hidden = ai
  tabDraw.setAttribute('aria-selected', !ai); tabAI.setAttribute('aria-selected', ai)
  genTab.classList.toggle('on', now === 'gen'); fixTab.classList.toggle('on', now === 'fix'); cutTab.classList.toggle('on', now === 'cut')
  config.hidden = now !== 'gen'; cutPane.hidden = now !== 'cut'
  const locked = state === 'busy' || state === 'review'
  for (const e of [header, tabs, draw, right]) e.inert = busyAI
  if (document.body.classList.contains('figure6')) right.inert = true      // the 3D figure panel covers it
  for (const e of [aiTools, config, cutPane]) e.inert = locked
  panel.style.opacity = locked ? .45 : 1
  header.style.opacity = right.style.opacity = busyAI ? .55 : 1
  $('spin6').hidden = state !== 'busy'
  bar6.hidden = !$('notice').textContent || state === 'idle' && !ai
  if (d) from.lastChild.textContent = L().name
  $('brushV6').value = $('brushW').value; $('noiseV6').value = $('editNoise').value
  chipSync.forEach(f => f())
  const part = $('part57').value
  $('partBox').hidden = !partOK()
  $('partHint').textContent = !part ? '' : (part === 'other' ? 'พิมพ์ชื่อส่วนนั้นในช่องบรรยายภาพ ' : '') + 'ร่างเฉพาะส่วนนี้ในเลเยอร์แยก' +
    (d?.charRef && !d.charBox ? ' และกด "เลือกเฉพาะส่วน" ที่ตัวละครอ้างอิงด้านล่าง ไม่อย่างนั้น AI จะยังดูทั้งตัว' : '')
}
lockAI = active => {
  busyAI = active
  $('review').hidden = !candidate
  $('compare').textContent = 'ดูต้นฉบับ'; before = false
  sync()
}
// "วาดด้วย AI" of a panel (panels.js): the AI pane for the current layer, set to fill its panel
globalThis.panelAI = () => {
  pickAI('gen')
  $('crop57').value = 'panel'
  if ($('kind').value === 'character' && !$('part57').value) $('kind').value = 'full'
  panel.hidden = false; plan57()
  $('promptAI').focus({preventScroll: true})
}
function wrap(fn, after) { return function (...a) { const out = fn.apply(this, a); after(...a); return out } }
toggleAI = wrap(toggleAI, sync)
setBrush = wrap(setBrush, sync)
showAI = wrap(showAI, sync)
plan57 = wrap(plan57, sync)
refresh = wrap(refresh, () => { if ($('crop57').value === 'panel' && !busyAI && !panelOf(L())) { $('crop57').value = 'all'; plan57() } $('opacity').textContent = '\u0E04\u0E27\u0E32\u0E21\u0E17\u0E36\u0E1A ' + L().alpha + '%'; sync() })
paint = wrap(paint, () => zoomText.textContent = Math.round(z * 100) + '%')
sync55 = wrap(sync55, () => {
  for (const [t, b] of Object.entries(toolButtons)) { b.classList.toggle('on', t === tool); b.setAttribute('aria-pressed', t === tool) }
  $('black').classList.toggle('on', color === 'black'); $('white').classList.toggle('on', color === 'white')
  inkRow.hidden = ['Move', 'Hand', 'Lasso', 'Eraser', 'Solid Black', 'Bubble'].includes(tool)
  presets.hidden = !Object.hasOwn(bases, tool)
  toolText.replaceChildren('เครื่องมือ ', el('b', {textContent: NAMES[tool]}))
})
options55 = wrap(options55, hints)
function hints() { for (const [t, b] of Object.entries(toolButtons)) { b.querySelector('kbd').textContent = tools[t]; b.title = t + ' (' + tools[t] + ')' } }
choose = wrap(choose, t => { if (!panel.hidden && !busyAI && !candidate && !['Move', 'Hand', 'Lasso'].includes(t)) { panel.hidden = true; sync() } })
const seen = new MutationObserver(sync)     // the original code opens panes by changing "hidden"
for (const e of [panel, mask, $('review')]) seen.observe(e, {attributes: true, attributeFilter: ['hidden']})
seen.observe($('notice'), {childList: true})
window.addEventListener('pointerup', () => setTimeout(sync, 0), true)
C.addEventListener('pointerdown', () => { if (!busyAI && !candidate && $('notice').textContent) $('notice').textContent = '' })
$('recipe').addEventListener('click', () => { aiTool = 'gen' })

hints(); sync55(); sync()
if (d) { refresh(); view55() }
})()
