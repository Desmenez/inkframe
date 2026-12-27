/* Writing the story: synopsis ('plot') and characters ('cast') of a story, script ('script') of an episode, all kept in story.json.
   Used by the first page and by the canvas (build.py puts this file in both). A page sets padHost = {db(), send(data), fresh()}.
   Text is saved a moment after typing. Until the server has it, a draft stays in the browser and is sent when a page opens again.
   'was' is the text this page started from: the server refuses ('changed') when another window saved something else meanwhile. */
const padKey='inkframe-pad:',padFields=new Map()
let padHost=null
const padSame=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const padTag=(tag,props={},...kids)=>{let e=Object.assign(document.createElement(tag),props);e.append(...kids);return e}
function padValue(id,part){let s=padHost.db(),v=(part==='script'?s?.items:s?.stories)?.find(v=>v.id===id)?.[part];return structuredClone(v??(part==='cast'?[]:''))}
const padWhy={action:'ปิด INKFRAME แล้วเปิดใหม่ก่อน จึงบันทึกเนื้อเรื่องได้',story:'ไม่พบเรื่องนี้แล้ว',episode:'ไม่พบตอนนี้แล้ว',long:'ข้อความยาวเกินไป ตัดให้สั้นลงก่อน',locked:'ไฟล์ถูกโปรแกรมอื่นใช้อยู่ กำลังลองใหม่เอง'}

function padArea(max,label,hint,typed){let a=padTag('textarea',{maxLength:max,placeholder:hint,spellcheck:false});a.setAttribute('aria-label',label)
 a.oninput=()=>typed(a.value.length>=max?'ยาวเต็มที่แล้ว ('+max.toLocaleString()+' ตัวอักษร)':'');return a}
function padText(label,hint){return typed=>{let a=padArea(200000,label,hint,typed);return {el:a,get:()=>a.value,set(v){a.value=v}}}}
function padCast(typed){                          // one card for each character
 let list=padTag('div',{className:'padCast'}),rows=[]
 const add=v=>{let name=padTag('input',{maxLength:120,value:v.name,placeholder:'ชื่อตัวละคร',oninput:()=>typed()}),text=padArea(20000,'ข้อมูลตัวละคร','อายุ นิสัย รูปร่าง เสื้อผ้า จุดเด่น',typed),row={gone:false,get:()=>({id:v.id,name:name.value,text:text.value})}
  name.setAttribute('aria-label','ชื่อตัวละคร');text.value=v.text
  let card=padTag('div',{className:'padCard'}),drop=padTag('button',{type:'button',textContent:'ลบ',onclick(){row.gone=true
   card.replaceChildren(padTag('span',{textContent:'ลบ "'+(name.value||'ไม่มีชื่อ')+'" แล้ว'}),padTag('button',{type:'button',textContent:'เอากลับมา',onclick(){row.gone=false;fill();typed()}}));typed()}})
  const fill=()=>card.replaceChildren(padTag('div',{className:'padRow'},name,drop),text)
  fill();rows.push(row);list.append(card);return name}
 let more=padTag('button',{type:'button',textContent:'＋ เพิ่มตัวละคร',onclick(){add({id:crypto.randomUUID().replaceAll('-','').slice(0,12),name:'',text:''}).focus()}})
 return {el:padTag('div',{},list,more),get:()=>rows.filter(r=>!r.gone).map(r=>r.get()).filter(v=>v.name.trim()||v.text.trim()),set(v){rows=[];list.replaceChildren();v.forEach(add)}}}

const padViews={plot:padText('เรื่องย่อ','เรื่องนี้เกี่ยวกับอะไร เริ่มยังไง จบยังไง'),cast:padCast,script:padText('บทของตอน','เกิดอะไรขึ้นในตอนนี้ ใครพูดอะไร\n\nเช่น\nฉากห้องเรียน ตอนเย็น\nเอ: ยังไม่กลับอีกเหรอ\nบี: รอฝนหยุดก่อน')}
function padField(id,part){                       // the same field every time, so typed text and its state stay
 let key=padKey+part+':'+id,f=padFields.get(key);if(f){f.refresh();return f.el}
 let was=padValue(id,part),timer=0,running=null,wait=2000,clash=false
 let tell=padTag('p',{className:'padTell'});tell.setAttribute('role','status')
 const say=(text,...kids)=>{tell.className='padTell'+(kids.length||text&&!/^(กำลังบันทึก|บันทึกแล้ว)/.test(text)?' bad':'');tell.replaceChildren(text,...kids)}
 let mine=null                                   // the draft this page wrote; one of another window is not ours to remove
 const keep=()=>{mine=JSON.stringify({value:view.get(),was});try{localStorage.setItem(key,mine)}catch(e){console.error(e)}}
 const drop=()=>{if(mine!==null&&localStorage.getItem(key)===mine)localStorage.removeItem(key);mine=null}
 const dirty=()=>!padSame(view.get(),was)
 const later=ms=>{clearTimeout(timer);timer=setTimeout(()=>f.save(),ms)}
 let view=padViews[part](full=>{keep();if(clash)return;say(full||'กำลังบันทึก…');later(700)})
 async function choose(){                         // another window saved other text: the user picks, nothing is thrown away before
  clash=true;await padHost.fresh().catch(()=>{});let other=padValue(id,part)
  if(padSame(other,view.get())){clash=false;was=other;drop();return say('บันทึกแล้ว')}
  say('อีกหน้าต่างแก้ข้อความนี้ไปแล้ว ใช้ของไหน',
   padTag('button',{type:'button',textContent:'ใช้ของหน้านี้',onclick(){clash=false;was=other;keep();f.save()}}),
   padTag('button',{type:'button',textContent:'ใช้ของอีกหน้าต่าง',onclick(){clash=false;was=other;view.set(other);drop();say('')}}))}
 f={el:padTag('div',{className:'padField'},view.el,tell),
  refresh(){if(running||clash||dirty())return;let v=padValue(id,part);if(!padSame(v,was)){was=v;view.set(v)}},
  save(){clearTimeout(timer);return running||=(async()=>{try{
    let sent=false
    while(!clash&&dirty()){let value=view.get();await padHost.send({action:'write',part,id,value,was});was=value;sent=true}
    if(clash)return
    drop();wait=2000;if(sent||tell.textContent)say('บันทึกแล้ว')
   }catch(e){console.error(e);let why=e.reason
    if(why==='changed')return choose()
    say((padWhy[why]||(why===undefined?'ติดต่อโปรแกรมไม่ได้ กำลังลองใหม่เอง':'บันทึกไม่ได้ กำลังลองใหม่เอง'))+' • ข้อความเก็บไว้ในเบราว์เซอร์แล้ว')
    if(!['action','story','episode','long'].includes(why)){later(wait);wait=Math.min(30000,wait*2)}
   }finally{running=null}})()}}
 padFields.set(key,f);view.set(was)
 let draft=null;try{draft=JSON.parse(mine=localStorage.getItem(key))}catch{}
 if(draft&&!padSame(draft.value,was)){view.set(draft.value);was=draft.was;later(0)}else drop()
 return f.el}

const padFlush=()=>Promise.all([...padFields.values()].map(f=>f.save()))
async function padSync(){await padHost.fresh();for(let f of padFields.values())f.refresh()}
async function padResend(){                        // drafts of a page that was closed before the server had them
 for(let key of Object.keys(localStorage).filter(k=>k.startsWith(padKey)&&!padFields.has(k))){try{
  let raw=localStorage.getItem(key),[part,id]=key.slice(padKey.length).split(':'),{value,was}=JSON.parse(raw)
  await padHost.send({action:'write',part,id,value,was});if(localStorage.getItem(key)===raw)localStorage.removeItem(key)
 }catch(e){console.error(e)}}}                     // still kept: the field shows it when it is opened
function padKeys(e){                              // typing must not reach the shortcuts of the canvas; Ctrl+S saves both
 if((e.ctrlKey||e.metaKey)&&e.code==='KeyS'){e.preventDefault();padFlush()}else e.stopPropagation()}
document.addEventListener('visibilitychange',()=>{if(!padHost)return;if(document.hidden)padFlush();else if(padFields.size)padSync().catch(()=>{})})
window.addEventListener('focus',()=>{if(padHost&&padFields.size)padSync().catch(()=>{})})
window.addEventListener('pagehide',()=>{if(padHost)padFlush()})
