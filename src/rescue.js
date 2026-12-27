/* Work that could not be saved: a bar that stays until it is saved, a copy in the browser, and a look now and then whether the server still answers.
save() in index.base.html calls saveFailed and saveDone; init() calls offerRescue. */
(() => {
const KEEP = 'inkframe-rescue', ALIVE = 10000, DOWN = 2000
let down = false, misses = 0, fails = 0, kept = false, taken = '', offered = false, timer = 0, hide = 0, line = Promise.resolve()

// ---- the copy in the browser: one for each open page, so two windows of one episode do not overwrite each other
const base = () => new Promise((ok, no) => { let r = indexedDB.open(KEEP, 1)
  r.onupgradeneeded = () => r.result.createObjectStore('work', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const ask = (mode, f) => base().then(db => new Promise((ok, no) => { let t = db.transaction('work', mode), r = f(t.objectStore('work'))
  t.oncomplete = () => { db.close(); ok(r.result) }; t.onerror = t.onabort = () => { db.close(); no(t.error) } }))
const queue = f => line = line.then(f).catch(e => { console.error(e); return null })

// ---- the bar
const WHY = {
  revision: 'มีหน้าต่างอื่นบันทึกตอนนี้ไปแล้ว งานในหน้านี้จึงบันทึกทับไม่ได้',
  locked: 'ไฟล์งานถูกโปรแกรมอื่นใช้อยู่ กำลังลองบันทึกใหม่เอง',
  readonly: 'ไฟล์งานถูกตั้งเป็น "อ่านอย่างเดียว" เอาออกแล้วโปรแกรมจะบันทึกให้เอง',
  tile: 'ไฟล์ภาพบางส่วนหาย ทำตามข้อความที่แถบล่างสุดของหน้า', damaged: 'ไฟล์งานและไฟล์สำรองเสีย ให้ผู้ดูแลตรวจไฟล์ก่อน' }
let why = ''
function show() { clearTimeout(hide); let bar = $('saveBar')
  bar.className = ''
  $('saveTell').textContent = down && !dirty ? 'ระบบเบื้องหลังของ INKFRAME หยุดทำงาน' : 'งานล่าสุดยังไม่ได้บันทึก • อย่าเพิ่งปิดหรือโหลดหน้านี้ใหม่'
  $('saveMore').textContent = (down ? (dirty ? 'ระบบเบื้องหลังของ INKFRAME หยุดทำงาน ' : 'งานบันทึกครบแล้ว ') + 'ถ้าไม่กลับมาเองในครึ่งนาที ให้คลิกขวาไอคอน INKFRAME ข้างนาฬิกา เลือก "ปิด INKFRAME และ AI" แล้วเปิด INKFRAME ใหม่'
    + (dirty ? ' หน้านี้จะบันทึกให้เอง' : '') : WHY[why] || 'กำลังลองบันทึกใหม่เอง')
    + (dirty && kept ? (why === 'revision' && !down ? ' • เก็บสำเนางานหน้านี้ไว้ในเบราว์เซอร์แล้ว ถ้าต้องการใช้งานของหน้านี้แทน ให้โหลดหน้าใหม่แล้วเลือก "เอากลับมา"' : ' • มีสำเนาเก็บไว้ในเบราว์เซอร์นี้แล้ว') : '')
  $('saveTry').hidden = !dirty || why === 'revision' && !down; bar.hidden = false }
function good(text) { let bar = $('saveBar'); if (bar.hidden) return
  bar.className = 'good'; $('saveTell').textContent = text; $('saveMore').textContent = ''; $('saveTry').hidden = true
  clearTimeout(hide); hide = setTimeout(() => bar.hidden = true, 4000) }

// body: the work as it was sent, with the pictures the server does not have yet
globalThis.saveFailed = (reason, body) => { why = reason; fails++
  if (!reason && !down) { down = true; look(DOWN) }
  if (body) queue(async () => { await ask('readwrite', s => s.put({ id: saveWriter, ep: EP, time: Date.now(), body })); kept = true; if (dirty && !$('saveBar').hidden) show() })
  if (reason !== 'locked' || fails > 1) show() }
globalThis.saveDone = () => { let had = kept || fails; why = ''; fails = misses = 0; down = kept = false
  if (had || taken) { let ids = [saveWriter, taken]; taken = ''; queue(() => ask('readwrite', s => { for (let id of ids) if (id) s.delete(id); return {} })) }
  if (!dirty) good('บันทึกได้แล้ว') }
on('saveTry', () => save())

// ---- does the server answer? Any answer counts, an older server says 404.
const look = ms => { clearTimeout(timer); timer = setTimeout(beat, ms) }
async function beat() {
  if (document.hidden && !down) return look(ALIVE)
  let up = await fetch('/alive', { cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(() => true, () => false)
  if (up) { misses = 0
    if (down) { down = false; if (dirty) { show(); save() } else good('ระบบเบื้องหลังกลับมาแล้ว') } }
  else if (++misses > 1) { down = true; show() }
  look(misses ? DOWN : ALIVE) }
document.addEventListener('visibilitychange', () => { if (!document.hidden) look(0) })
look(ALIVE)

// ---- the next time the page opens
const same = b => JSON.stringify([b.w, b.h, b.layers]) === JSON.stringify([d.w, d.h, d.layers])
async function bring(r) {
  let pictures = await Promise.all(Object.entries(r.body.files || {}).map(async ([hash, url]) => { let im = new Image(); im.src = url; await im.decode(); return [hash, im, url] }))
  endInk(); mark()
  for (let [hash, im, url] of pictures) { images.set(hash, im); files.set(hash, { url, hash }) }
  let { files: _, ...doc } = structuredClone(r.body); d = doc; n = Math.max(0, d.layers.findIndex(l => l.id === d.activeLayer)); mode = ''
  taken = r.id; finish(); say('เอางานที่ยังไม่ได้บันทึกกลับมาแล้ว • กด ↶ เพื่อกลับไปงานเดิม') }
globalThis.offerRescue = async () => { if (offered) return; offered = true
  let all = ((await queue(() => ask('readonly', s => s.getAll()))) || []).filter(r => r.ep === EP && r.id !== saveWriter).sort((a, b) => b.time - a.time)
  let drop = id => queue(() => ask('readwrite', s => s.delete(id)))
  for (let r of all) { if (same(r.body)) { drop(r.id); continue }
    $('rescueText').textContent = 'งานของตอนนี้ที่ทำไว้เมื่อ ' + new Date(r.time).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) + ' ยังไม่ได้ลงไฟล์ แต่มีสำเนาเก็บไว้ในเบราว์เซอร์นี้ ถ้าเอากลับมา งานที่เปิดอยู่ตอนนี้ยังกด ↶ กลับไปได้'
    let box = $('rescue'), pick = await new Promise(ok => { on('rescueTake', () => ok('take')); on('rescueLater', () => ok('later')); on('rescueDrop', () => ok('drop')); box.oncancel = () => ok('later'); box.showModal() })
    if (box.open) box.close()
    if (pick === 'later') return
    if (pick === 'drop') { drop(r.id); continue }
    try { await bring(r) } catch (e) { console.error(e); alert59('เอางานกลับมาไม่ได้', 'สำเนาในเบราว์เซอร์เปิดไม่ได้ครบ งานที่เปิดอยู่ไม่ได้ถูกแก้ และสำเนายังเก็บไว้เหมือนเดิม') }
    return } }
if (d) offerRescue()
})()
