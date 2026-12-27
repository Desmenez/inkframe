/* Words for the drawing AI, for a panel that came from the script (plan.js). "✦ วาดด้วย AI" of such a panel (ai62 in panels.js) calls bind64:
   the prompt box gets English words made from what the panel shows (l.panels.notes), and the reference of the character in it is suggested.
   The words are kept by what the panel shows, in the browser (localStorage 'inkframe-words'), with the owner's own changes to them. They are not in the
   project: undo must not lose them, and they can be made again. One text job at a time; it always stops when the drawing AI starts. */
let now64=null,queue64=[],job64=null,error64=''   // now64 = the panel that the prompt box belongs to; old = the text that was in the box before
const read64=key=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}}
function put64(key,v){let all=read64('inkframe-words');delete all[key];if(v)all[key]=v;let keys=Object.keys(all);for(let k of keys.slice(0,Math.max(0,keys.length-600)))delete all[k]
 try{localStorage.setItem('inkframe-words',JSON.stringify(all))}catch(e){console.error(e)}}
const words64=key=>read64('inkframe-words')[key]
const item64=(note,before='')=>({key:note.picture.trim()+'\n'+(note.who||[]).join(','),picture:note.picture,who:note.who||[],before})
const fold64=s=>loose63(s).s
const on64=()=>{let v=now64&&d&&L().inside;return !!v&&v.set===now64.set&&v.id===now64.id}

/* ---------- ask the AI ---------- */
function want64(items,first){                     // panels that already have words are left alone
 items=items.filter(v=>v.picture.trim()&&!words64(v.key)&&job64?.item.key!==v.key);let keys=new Set(items.map(v=>v.key));queue64=queue64.filter(v=>!keys.has(v.key))
 first?queue64.unshift(...items):queue64.push(...items);error64='';run64()}
function wantAll64(sets){
 let list=[],last=[];for(let l of sets)for(let c of cells62(l.panels)){let note=l.panels.notes?.[c.id];if(!note?.picture?.trim())continue;list.push(item64(note,last.slice(-2).join(' / ')));last.push(note.picture)}
 want64(list);return queue64.length+(job64?1:0)}
async function run64(){
 if(job64||job63||busyAI)return show64()
 while(queue64.length&&!job63&&!busyAI){
  let item=queue64.shift(),job=job64={item,start:Date.now(),stop:false},timer=setInterval(show64,1000),over;job.done=new Promise(ok=>over=ok);show64()
  let cast=book62()?.cast||[],who=item.who.map(name=>({name,text:cast.find(c=>fold64(c.name)===fold64(name))?.text||''}))
  try{let got=await (await post('/plan',{action:'words',picture:item.picture,who,before:item.before,last:!queue64.length})).json()
   if(!words64(item.key))put64(item.key,got)}      // the owner may have written own words meanwhile
  catch(e){if(!job.stop){console.error(e);if(e.reason!=='answer')queue64=[];error64=stoppedAI(e)||{...why63,answer:'AI เขียนคำบรรยายไม่สำเร็จ','ai failed':'AI เขียนคำบรรยายไม่สำเร็จ หน่วยความจำอาจไม่พอ',action:why63['Not Found']}[e.reason]||'AI เขียนคำบรรยายไม่สำเร็จ'}}
  clearInterval(timer);job64=null;over()
  if(on64()&&now64.key===item.key&&!$('promptAI').value)fill64()}
 show64()}
function halt64(){queue64=[];let job=job64;if(job&&!job.stop){job.stop=true;post('/plan',{action:'stop'}).catch(e=>console.error(e))}show64();return job?.done}
{const lock=lockAI;lockAI=active=>{lock(active);if(active)halt64();else run64()}}   // drawing goes first
window.addEventListener('pagehide',()=>{if(job64)navigator.sendBeacon('/plan',JSON.stringify({action:'stop'}))})

/* ---------- the prompt box of a panel ---------- */
const box64=padTag('div',{id:'words64',hidden:true}),busy64=padTag('div',{className:'planBusy'});busy64.style.display='none'
$('promptAI').after(box64)
function fill64(){let v=words64(now64.key);$('promptAI').value=v?.words||''
 if(v&&$('subject57').value!==v.subject&&!$('part57').value){$('subject57').value=v.subject;$('subject57').onchange()}
 plan57()}
function bind64(set,id){
 let note=set.panels.notes?.[id],p=$('promptAI'),old=now64?now64.old:p.value
 if(!note?.picture?.trim()){if(now64){now64=null;p.value=old;plan57()}return show64()}
 let before=Object.entries(set.panels.notes).filter(([k])=>+k<id).slice(-2).map(([,v])=>v.picture).join(' / ')
 now64={...item64(note,before),set:set.panels.key,id,old};fill64();if(!p.value)want64([now64],true);show64()}
$('promptAI').addEventListener('input',()=>{       // own words stay with the panel
 if(!now64)return
 if(!on64())now64=null;else{let words=$('promptAI').value;put64(now64.key,words.trim()?{subject:$('subject57').value,words,mine:true}:null)}
 show64()})
$('gen').addEventListener('click',e=>{if(!waits64()||$('promptAI').value.trim())return
 e.stopImmediatePropagation();showAI('AI กำลังเขียนคำบรรยายของช่องนี้ • รอสักครู่ พิมพ์เอง หรือกด "ไม่รอ" แล้วค่อยเจน')},true)
const waits64=()=>on64()&&(job64?.item.key===now64.key&&!job64.stop||queue64.some(v=>v.key===now64.key))

/* ---------- which drawing is this character? ---------- */
const links64=()=>'inkframe-cast:'+(now62()?.story||EP)   // name -> layer that the owner chose for it before
function find64(name){
 let q=fold64(name);if(!q)return
 let own=d.layers.filter(l=>!l.text&&!l.panels&&l!==L()&&Object.keys(l.tiles).length).reverse(),all=[...own,...sharedChars().filter(v=>!d.layers.some(l=>l.id===v.id))],id=read64(links64())[q]
 let same=l=>{let whole=fold64(l.name);return whole===q||l.name.split(/[^\p{L}\p{M}\p{N}]+/u).some(v=>v.toLowerCase()===q)||q.length>3&&whole.includes(q)}
 return all.find(l=>l.id===id)||all.find(l=>l.id===d.charRef&&same(l))||all.find(same)}
$('char60').addEventListener('change',()=>{let id=$('char60').value;if(id&&on64()&&now64.who.length===1){let all=read64(links64());all[fold64(now64.who[0])]=id;try{localStorage.setItem(links64(),JSON.stringify(all))}catch(e){console.error(e)}}show64()})
function use64(id){char60();$('char60').value=id;$('char60').onchange();show64()}
function cast64(){                                // the lines about the character reference
 let who=now64.who,found=who.map(name=>({name,l:find64(name)})).filter(v=>v.l),used=charLayer(),right=used&&found.some(v=>v.l.id===used.id),out=[]
 for(let {name,l} of found)if(l.id!==d.charRef)out.push(padTag('button',{type:'button',className:'use64',textContent:'ใช้ "'+l.name+'" เป็นตัวละครอ้างอิงของ '+name,onclick:()=>use64(l.id)}))
 if(used&&!right)out.unshift(padTag('p',{className:'planWarn'},'⚠ '+(who.length?'ช่องนี้มี '+who.join(', ')+' แต่':'ช่องนี้ไม่มีตัวละคร แต่')+'ยังใช้ "'+used.name+'" เป็นตัวละครอ้างอิงอยู่ ',btn63('ไม่ใช้',()=>use64(''))))
 else if(who.length&&!found.length)out.push(padTag('p',{textContent:'ตัวละครในช่อง: '+who.join(', ')+' • '+(who.length>1?'เลือกได้ทีละตัวที่ "ตัวละครอ้างอิง" ด้านล่าง':'เลือกที่ "ตัวละครอ้างอิง" ด้านล่าง ครั้งหน้าจะเสนอให้เอง')}))
 return out}
function show64(){
 let time=job64?Math.round((Date.now()-job64.start)/1000):0,left=queue64.length+(job64?1:0)
 busy64.style.display=job64?'':'none';if(job64)busy64.replaceChildren(padTag('span',{textContent:job64.stop?'กำลังหยุด…':'AI กำลังเขียนคำบรรยายไว้ให้ปุ่ม "วาดด้วย AI" เหลือ '+left+' ช่อง'}),btn63('หยุด',halt64,{disabled:job64.stop}))
 box64.hidden=!on64();if(box64.hidden)return
 let p=$('promptAI'),v=words64(now64.key),row=padTag('div',{className:'planMore'}),state=''
 if(waits64()){state=job63?'รอ AI อ่านบทให้เสร็จก่อน':job64?.item.key===now64.key?'AI กำลังเขียนคำบรรยายอังกฤษ… '+time+' วินาที':'รอ AI เขียนคำบรรยายของช่องอื่นอยู่';row.append(btn63('ไม่รอ',halt64))}
 else{if(error64&&!v)state='⚠ '+error64;else if(v&&!v.mine)state='AI เขียนให้แล้ว แก้ได้'
  row.append(btn63(v?'ให้ AI เขียนใหม่':'ให้ AI เขียนให้',()=>{if(p.value.trim())now64.old=p.value;put64(now64.key,null);p.value='';plan57();want64([now64],true);show64()}))}
 if(now64.old.trim()&&now64.old!==p.value)row.append(btn63('ใช้ข้อความเดิม',()=>{p.value=now64.old;p.dispatchEvent(new Event('input',{bubbles:true}))},{title:now64.old}))
 // buttons are replaced only when something else changed, so that a click is never lost to the clock
 let kids=[padTag('p',{textContent:'ในช่องนี้: '+now64.picture}),padTag('p',{className:state[0]==='⚠'?'planWarn':'',textContent:state}),row,...cast64()],key=kids.map((e,i)=>i===1?'':e.outerHTML).join()+d.charRef+now64.key+waits64()
 if(key!==box64.key){box64.key=key;box64.replaceChildren(...kids)}else box64.children[1].textContent=state}
{const old=refresh;refresh=function(){old.apply(this,arguments);if(now64)show64()}}
