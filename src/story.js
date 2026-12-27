/* INKFRAME episodes. The first page (home.html) shows stories and their episodes; this is the part inside the canvas.
   Every episode is its own project file; pictures and library are shared, character references are shared in a story.
   Opening an episode loads the page again (/ep/<id>), so nothing of one episode (undo, late saves) can reach another. */
let story62=null,sent62='',wait62=Promise.resolve()
function sharedChars(){let home=now62()?.story;return (story62?.chars||[]).filter(c=>story62.items.find(v=>v.id===c.ep)?.story===home||c.also?.includes(home))}
const now62=()=>story62?.items.find(v=>v.id===EP)
const book62=()=>story62?.stories?.find(v=>v.id===now62()?.story)
function episodeName(){let v=now62(),b=book62();return v&&b?' - '+(b.name+' - '+v.name).replace(/[\\/:*?"<>|]/g,'_'):''}
const storyBtn=Object.assign(document.createElement('button'),{id: 'storyBtn',textContent:'‹ หน้าแรก',title:'บันทึกแล้วกลับไปหน้ารวมของเรื่อง'})
$('save').before(storyBtn)
function name62(){let v=now62(),b=book62();if(v&&b){storyBtn.textContent='‹ '+b.name+' / '+v.name;document.title=v.name+' • '+b.name+' • INKFRAME'}}
function send62(data,quiet){return wait62=wait62.catch(()=>{}).then(async()=>{let s=await (await post('/story',data)).json();story62=s;name62();if(d&&!quiet)char60();return s})}
const ready62=fetch('/story').then(async r=>{if(!r.ok)throw Object.assign(Error('/story'),{status:r.status});story62=await r.json();name62();if(d)char60();if(now62())localStorage.setItem('episode62',EP);return true}).catch(e=>{console.error(e);return false})

window.addEventListener('pageshow',e=>{if(e.persisted&&!dirty)location.reload()})   // the Back button must not show an old state

/* ---------- the character reference goes with the story ---------- */
function char62(){                               // the reference layer with the names of its saved pictures
 let l=d?.charRef&&d.layers.find(v=>v.id===d.charRef);if(!l||!Object.keys(l.tiles).length)return null
 let lost=false,copy=map=>Object.fromEntries(Object.entries(map).map(([k,t])=>{let id=t.id.includes('-')?files.get(t.id)?.hash:t.id;if(!id)lost=true;return [k,{...t,id}]}))
 let out={id:l.id,name:l.name,tiles:copy(l.tiles),mask:copy(l.mask),ep:EP,box:d.charBox||null,power:charPower60()};return lost?null:out}
let shot62=0
async function shareChar(){                      // after every save
 if(story62?.stories&&Date.now()-shot62>60000&&!g){shot62=Date.now();thumb62()}
 let c=story62&&char62();if(!c)return
 let key=JSON.stringify(c);if(key===sent62)return
 let old=sharedChars().find(v=>v.id===c.id);if(old&&Object.keys(c).every(k=>JSON.stringify(c[k])===JSON.stringify(old[k]))){sent62=key;return}
 sent62=key;try{await send62({action:'char',char:c})}catch(e){sent62='';console.error(e)}}

/* ---------- small picture of the episode ---------- */
async function thumb62(){
 try{let w=180,h=240,s=w/d.w,tops=d.layers.filter(l=>l.visible&&l.alpha).map(l=>{let b=bounds(l);return b?docBox(l,b).y:Infinity}),y=Math.max(0,Math.min(Math.min(...tops)-40/s*.2,d.h-h/s));if(!Number.isFinite(y))y=0
  let c=canvas(w,h),args=[ctx(c),w,h,s,0,-y*s,d.layers];await Promise.all(render(...args));render(...args)
  let x=ctx(c);x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='destination-over';x.fillStyle='#fff';x.fillRect(0,0,w,h)
  let thumb=c.toDataURL('image/jpeg',.75);let v=now62();if(v&&(v.thumb!==thumb||v.w!==d.w||v.h!==d.h))await send62({action:'thumb',id:EP,thumb,w:d.w,h:d.h})}
 catch(e){console.error(e)}}                     // only a preview: never stops the work

/* ---------- the story next to the canvas (pad.js) ---------- */
padHost={db:()=>story62,send:data=>send62(data,true),fresh:()=>wait62=wait62.catch(()=>{}).then(async()=>{let r=await fetch('/story');if(!r.ok)throw Error('/story');story62=await r.json();name62()})}
const padSide=padTag('aside',{id: 'padSide',hidden:true,onkeydown:padKeys}),padRoom=padTag('div',{id: 'padRoom'})
const padBtn=padTag('button',{id: 'padBtn',textContent:'เนื้อเรื่อง',title:'บท เรื่องย่อ และตัวละคร ข้างหน้าวาด',onclick:()=>showPad(padSide.hidden)})
const padTabs=Object.entries({script:'บทตอนนี้',plot:'เรื่องย่อ',cast:'ตัวละคร'}).map(([part,textContent])=>padTag('button',{textContent,value:part,onclick:()=>showPad(true,part)}))
padSide.append(padTag('div',{className:'padHead'},...padTabs,padTag('button',{textContent:'×',title:'ปิด',onclick:()=>showPad(false)})),padRoom)
right.before(padSide);$('lib').before(padBtn)
let padPart='script'
async function showPad(open,part=padPart){
 padPart=part;padSide.hidden=!open;padBtn.className=open?'on':'';document.body.classList.toggle('pad62',open);localStorage.setItem('pad62',open?part:'')
 for(let b of padTabs)b.className=b.value===part?'on':''
 if(!open)return padFlush()
 if(!now62())await padHost.fresh().catch(()=>{})
 let v=now62();if(padSide.hidden||padPart!==part)return
 if(v&&part==='script')return padRoom.replaceChildren(...planTop(padField(EP,part)))   // plan.js: the script and its panels
 padRoom.replaceChildren(v?padField(v.story,part):padTag('p',{className:'padTell bad',textContent:'เปิดเนื้อเรื่องไม่ได้ ปิดแล้วเปิด INKFRAME ใหม่'}))}
ready62.then(ok=>{if(ok)padResend();let part=localStorage.getItem('pad62');if(part)showPad(true,part)})

/* ---------- back to the first page ---------- */
let leaving62=false
storyBtn.onclick=async()=>{
 if(busyAI||exporting)return say('รอให้ AI หรือการส่งออกเสร็จก่อน จึงกลับหน้าแรกได้')
 if(g||brushEdit||leaving62)return
 leaving62=true
 try{
  await padFlush()                                 // text that cannot be saved stays in the browser as a draft
  if(!await ready62)await fetch('/story').then(async r=>{if(r.ok)story62=await r.json()}).catch(()=>{})
  if(!story62?.stories)return alert59('ต้องเปิดโปรแกรมใหม่ก่อน','หน้าแรกต้องใช้ส่วนใหม่ของโปรแกรม กดบันทึก ปิด INKFRAME แล้วเปิดใหม่ งานเดิมอยู่ครบ')
  if(d){await save();if(dirty)return                  // the status line says why it could not be saved
   shot62=Date.now();await shareChar();await thumb62();if(dirty)await save();if(dirty||g)return}
  location.href='/#'+(now62()?.story||'')}
 finally{leaving62=false}}
