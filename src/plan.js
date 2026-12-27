/* Panels from the script. The server (/plan in ink058.py) asks the AI for a list of panels; the owner changes the list here, then it is placed on the page.
   The AI only says what is in each panel and how big it is (big, wide, small). This file decides the places, so frames and balloons always fit.
   The list stays in the browser for each episode (localStorage 'inkframe-plan:<episode>'). Uses letters.js, panels.js, pad.js and story.js. */
const planKey='inkframe-plan:'+EP,sizes63={big:'ใหญ่ เต็มแถว',wide:'กว้าง เต็มแถว',small:'เล็ก ครึ่งแถว'},says63={speech:'พูด',thought:'คิด',shout:'ตะโกน',narration:'บรรยาย'}
let plan63=null,view63='script',job63=null,gone63=null,tell63='',keep63=0
try{plan63=JSON.parse(localStorage.getItem(planKey));if(!Array.isArray(plan63?.panels))plan63=null}catch{}
const keepNow63=()=>{clearTimeout(keep63);keep63=0;try{if(plan63)localStorage.setItem(planKey,JSON.stringify(plan63))}catch(e){console.error(e)}}
const keepPlan=()=>{clearTimeout(keep63);keep63=setTimeout(keepNow63,400)}
window.addEventListener('pagehide',()=>{if(keep63)keepNow63()})
const script63=()=>padFields.has(padKey+'script:'+EP)?padField(EP,'script').querySelector('textarea').value:padValue(EP,'script')

/* ---------- are the words in the script? ---------- */
// Letters and numbers only, with the place of each one in the text; notes in brackets do not count.
function loose63(text){let clean=text.replace(/\([^)\n]*\)|\[[^\]\n]*\]/g,v=>' '.repeat(v.length)),s='',at=[];for(let i=0;i<clean.length;i++)if(/[\p{L}\p{M}\p{N}]/u.test(clean[i])){s+=clean[i].toLowerCase();at.push(i)}return {s,at,clean}}
function exact63(say,L){                          // the same words as they are written in the script, or null
 let q=loose63(say).s;if(!q)return L.clean.includes(say.trim())?say.trim():null
 let i=L.s.indexOf(q);if(i<0)return null
 let a=L.at[i],b=L.at[i+q.length-1]+1;while(/[.!?…~ฯ]/.test(L.clean[b]||''))b++
 return L.clean.slice(a,b).replace(/\s+/g,v=>v.includes('\n')?' ':v[0]).trim()}
const quote63=/["“]([^"“”]{2,})["”]/g
function talkIn63(line){                         // what one line lets somebody say: "name: words", or words in quotation marks
 let m=/^\s*([^:："“”]{0,40}[^:："“”\d\s])\s*[:：]\s*(.+)$/.exec(line),name=m?m[1].replace(/\(.*?\)/g,'').trim():''
 if(m&&/^(ฉาก|ภาพ|ช่อง|ตอน|หน้า|สถานที่|เวลา|หมายเหตุ|เสียงประกอบ|เสียง$|scene|panel|page|sfx|int\b|ext\b)/i.test(name))return []
 let one=(who,say,how)=>{let kind=/^(บรรยาย|คำบรรยาย|ผู้บรรยาย|narrat|caption)/i.test(who)?'narration':/คิด|ในใจ|think|thought/i.test(how)?'thought':/ตะโกน|ตวาด|กรีดร้อง|shout|yell|scream/i.test(how)||/!["”]?\s*$/.test(say)?'shout':'speech'
  return {who:kind==='narration'?'':who,kind,say:say.replace(/\([^)]*\)/g,' ').replace(/^[\s"“”]+|[\s"“”]+$/g,'').replace(/\s+/g,' ')}}
 let out=m?[one(name,m[2],(m[1]+m[2]).match(/\([^)]*\)/g)?.join()||'')]:[...line.matchAll(quote63)].map(v=>one('',v[1],''))
 out=out.filter(v=>loose63(v.say).s);out.named=!!m;return out}
const spoken63=text=>text.split('\n').flatMap(line=>[...talkIn63(line)])
function number63(text,list){                     // the script for the AI, each spoken line with its number in "list"
 return text.split('\n').map(line=>{let got=talkIn63(line);if(!got.length)return line
  if(got.named){list.push(got[0]);return '#'+list.length+' '+line.trim()}
  let k=0;return line.replace(quote63,v=>got[k]&&loose63(v).s===loose63(got[k].say).s?(list.push(got[k++]),'#'+list.length+' '+v):v)}).join('\n')}
function missing63(){                             // lines of the script that are in no balloon
 let left=plan63.panels.flatMap(p=>p.talk.map(t=>loose63(t.say).s)).filter(Boolean),out=[]
 for(let v of spoken63(script63())){let q=loose63(v.say).s,rest=q
  let whole=left.findIndex(s=>s.includes(q));if(whole>=0){left[whole]=left[whole].replace(q,'|');continue}
  for(let i=0;i<left.length;i++)if(left[i].length>1&&rest.includes(left[i])){rest=rest.replace(left[i],'|');left[i]=''}
  if(rest.replaceAll('|','').length>q.length*.1)out.push(v)}
 return out}

/* ---------- ask the AI ---------- */
function pieces63(text){                          // a long script goes in parts, cut at an empty line when there is one near
 let out=[],max=1800;text=text.trim();while(text.length>max*1.3){let a=text.lastIndexOf('\n\n',max);if(a<max*.4)a=text.lastIndexOf('\n',max);if(a<max*.4)a=text.lastIndexOf(' ',max);if(a<max*.4)a=max;out.push(text.slice(0,a));text=text.slice(a).trim()}
 out.push(text);return out}
const why63={'nomodel':'ยังไม่มีไฟล์ AI สำหรับอ่านบทในโฟลเดอร์ Engine','Not Found':'ต้องเปิดโปรแกรมใหม่ก่อน กดบันทึก ปิด INKFRAME แล้วเปิดใหม่ งานเดิมอยู่ครบ','ai wait':'AI ยังไม่พร้อม รอสักครู่แล้วลองใหม่','answer':'AI ตอบมาไม่เป็นรายการช่อง กดลองใหม่อีกครั้ง','ai failed':'AI อ่านบทไม่สำเร็จ หน่วยความจำอาจไม่พอ ปิดโปรแกรมหนักอื่นแล้วลองใหม่','stopped':'ยกเลิกแล้ว'}
async function ask63(){
 if(job63)return
 if(busyAI)return say('รอให้ AI วาดเสร็จก่อน')
 let text=script63();if(!text.trim()){tell63='เขียนบทก่อน แล้วค่อยให้ AI จัดช่อง';return draw63()}
 if(plan63?.panels.length&&plan63.changed&&!confirm('ให้ AI คิดใหม่ทั้งหมดไหม รายการที่แก้ไว้จะถูกแทนที่เมื่อ AI คิดเสร็จ'))return
 let parts=pieces63(text),job=job63={part:0,parts:parts.length,start:Date.now()},made=[],list=[],error=''
 tell63='';job.timer=setInterval(clock63,1000);draw63()
 try{
  await padFlush();await halt64()                   // words.js uses the same AI
  for(let part of parts){if(job.stop)throw Object.assign(Error(),{reason:'stopped'})
   job.part++;clock63();let from=list.length,script=number63(part,list),last=made.slice(-2).map(p=>p.picture).join(' / ')
   let got=await (await post('/plan',{action:'ask',plot:book62()?.plot||'',cast:(book62()?.cast||[]).map(c=>({name:c.name,text:c.text})),script,before:last,last:job.part===parts.length})).json()
   // every spoken line is in one panel: a line that the AI forgot goes with the line before it
   let left=new Set(list.slice(from).map((v,i)=>from+i+1));for(let p of got.panels)p.lines=p.lines.filter(n=>left.delete(n))
   for(let n of left){let to=got.panels[0],best=0;for(let p of got.panels)for(let k of p.lines)if(k<n&&k>best){best=k;to=p}to.lines.push(n)}
   for(let {lines,...p} of got.panels)made.push({...p,talk:lines.sort((a,b)=>a-b).map(n=>({...list[n-1]}))})}
 }catch(e){console.error(e);error=stoppedAI(e)||why63[e.reason]||'AI จัดช่องไม่สำเร็จ ลองใหม่อีกครั้ง'}
 clearInterval(job.timer);job63=null
 if(made.length&&(!error||!plan63?.panels.length)){plan63={panels:made};gone63=null;view63='plan';keepNow63();if(error)error+=' • ได้มาบางส่วน'}
 tell63=error;draw63();run64();say(error||'AI จัดให้ '+made.length+' ช่อง ตรวจและแก้ก่อนวางลงหน้าได้')}
function stop63(){if(!job63)return;job63.stop=true;clock63();post('/plan',{action:'stop'}).catch(e=>console.error(e))}
const clockBox63=padTag('span')
function clock63(){let j=job63;if(!j)return;let s=Math.round((Date.now()-j.start)/1000);clockBox63.textContent=j.stop?'กำลังยกเลิก…':'AI กำลังอ่านบท'+(j.parts>1?' ส่วนที่ '+Math.max(1,j.part)+'/'+j.parts:'')+' • '+(s<60?s+' วินาที':Math.floor(s/60)+':'+String(s%60).padStart(2,'0')+' นาที')}

/* ---------- the list ---------- */
const btn63=(textContent,onclick,props={})=>padTag('button',{type:'button',textContent,onclick,...props})
const box63=padTag('div',{className:'planBox'})
function planTop(field){field63=field;draw63();return [box63]}
let field63=null
const changed63=()=>{plan63.changed=true;keepPlan()}
function pick63(list,value,label,onchange){let s=padTag('select',{title:label},...Object.entries(list).map(([k,v])=>new Option(v,k)));s.value=value;s.setAttribute('aria-label',label);s.onchange=()=>onchange(s.value);return s}
function area63(value,label,hint,typed){let a=padTag('textarea',{value,placeholder:hint,spellcheck:false,rows:1,maxLength:2000});a.setAttribute('aria-label',label);a.oninput=()=>{typed(a.value);changed63()};return a}
function line63(value,label,hint,typed){let a=padTag('input',{value,placeholder:hint,maxLength:200});a.setAttribute('aria-label',label);a.oninput=()=>{typed(a.value);changed63()};return a}
function talk63(p,t,L){
 let warn=padTag('p',{className:'planWarn',textContent:'⚠ คำพูดนี้ไม่ตรงกับบท'}),check=()=>warn.hidden=!t.say.trim()||!!exact63(t.say,L);check()
 return padTag('div',{className:'planTalk'},padTag('div',{className:'padRow'},pick63(says63,t.kind,'แบบคำพูด',v=>{t.kind=v;changed63()}),line63(t.who,'ใครพูด','ใครพูด',v=>t.who=v),
  btn63('×',()=>{p.talk.splice(p.talk.indexOf(t),1);changed63();draw63()},{title:'ลบคำพูดนี้'})),area63(t.say,'คำพูด','คำพูด',v=>{t.say=v;check();tally63()}),warn)}
function card63(p,i,L){
 let all=plan63.panels,go=by=>{all.splice(i,1);all.splice(i+by,0,p);changed63();draw63()}
 return padTag('div',{className:'planCard'},padTag('div',{className:'padRow'},padTag('b',{textContent:'ช่อง '+(i+1)}),pick63(sizes63,p.size,'ขนาดช่อง',v=>{p.size=v;changed63()}),
   btn63('↑',()=>go(-1),{title:'เลื่อนขึ้น',disabled:!i}),btn63('↓',()=>go(1),{title:'เลื่อนลง',disabled:i===all.length-1}),btn63('×',()=>{gone63={p,i};all.splice(i,1);changed63();draw63()},{title:'ลบช่องนี้'})),
  area63(p.picture,'ภาพในช่อง','ภาพในช่องนี้มีอะไร',v=>{p.picture=v}),line63(p.who.join(', '),'ตัวละครในช่อง','ตัวละครในช่อง คั่นด้วย ,',v=>p.who=v.split(',').map(s=>s.trim()).filter(Boolean)),
  ...p.talk.map(t=>talk63(p,t,L)),
  padTag('div',{className:'planMore'},btn63('＋ คำพูด',()=>{p.talk.push({who:'',kind:'speech',say:''});changed63();draw63()}),btn63('＋ ช่องถัดไป',()=>{all.splice(i+1,0,{size:'wide',picture:'',who:[],talk:[]});changed63();draw63()})))}
const tallyBox63=padTag('div')
function tally63(){                               // what the script says and no balloon has yet
 let list=plan63?missing63():[];tallyBox63.replaceChildren(...(list.length?[padTag('div',{className:'planMiss'},padTag('b',{textContent:'⚠ บทพูดที่ยังไม่อยู่ในช่องไหน '+list.length+' ประโยค'}),...list.slice(0,30).map(v=>padTag('p',{},(v.who?v.who+': ':'')+v.say+' ',btn63('ใส่ในช่อง',()=>{
   let n=+prompt('ใส่ในช่องที่เท่าไร (1-'+plan63.panels.length+')',near63(v)+1);if(!plan63.panels[n-1])return
   plan63.panels[n-1].talk.push({...v});changed63();draw63()}))))]:[]))}
function near63(v){                               // the panel that has the line before this one
 let L=loose63(script63()),at=L.s.indexOf(loose63(v.say).s),best=0,far=-1;plan63.panels.forEach((p,i)=>{for(let t of p.talk){let q=loose63(t.say).s,k=q?L.s.lastIndexOf(q,at):-1;if(k>far){far=k;best=i}}});return best}
function draw63(){
 if(!field63)return
 let has=plan63?.panels.length,tab=(name,v)=>btn63(name,()=>{view63=v;draw63()},{className:view63===v?'on':'',disabled:v==='plan'&&!plan63}),top=padRoom.scrollTop
 let kids=[padTag('div',{className:'planBar'},tab('บท','script'),tab('ช่อง'+(has?' ('+has+')':''),'plan'),btn63(plan63?'ให้ AI คิดใหม่':'✦ จัดช่องจากบท',ask63,{className:'planGo',disabled:!!job63,title:'ให้ AI ในเครื่องอ่านบทแล้วเสนอว่าแต่ละช่องมีอะไร'}))]
 if(job63){clock63();kids.push(padTag('div',{className:'planBusy'},clockBox63,btn63('ยกเลิก',stop63,{disabled:!!job63.stop}),padTag('small',{textContent:'วาดต่อได้ แต่ถ้าสั่ง AI วาดภาพตอนนี้จะต้องรอคิว'})))}
 if(tell63)kids.push(padTag('p',{className:'planWarn',textContent:tell63}))
 if(view63==='plan'&&plan63){let L=loose63(script63())
  tally63();kids.push(btn63('วางลงหน้า',lay63,{className:'planPlace',disabled:!has,title:'สร้างกรอบช่องและกล่องคำพูดต่อจากงานเดิม'}),tallyBox63)
  if(gone63)kids.push(padTag('p',{className:'planBack'},'ลบช่องแล้ว ',btn63('เอากลับมา',()=>{plan63.panels.splice(gone63.i,0,gone63.p);gone63=null;changed63();draw63()})))
  kids.push(...plan63.panels.map((p,i)=>card63(p,i,L)))
  if(!has)kids.push(btn63('＋ เพิ่มช่อง',()=>{plan63.panels.push({size:'wide',picture:'',who:[],talk:[]});changed63();draw63()}))}
 else kids.push(field63)
 kids.splice(1,0,busy64);box63.replaceChildren(...kids);padRoom.scrollTop=top}

/* ---------- onto the page ---------- */
function balloon63(t,wide){                       // an ordinary balloon, as large as its words need, not wider than "wide"
 let kind={thought:'cloud',shout:'spike',narration:'rect'}[t.kind]||'round',look=(({pts,tail,tailKind,seed,...v})=>v)(look61)
 let b={...look,...(kind===look.kind?{}:kinds61[kind].set),kind,pts:[],tail:null,tailKind:t.kind==='thought'?'dots':'point',seed:1+Math.floor(Math.random()*1e6)}
 let words=fullText({size:Math.max(12,Math.round(d.w*.035)),...memo61('textBox61'),color:lum(b.fill)<.4&&b.alpha>50?'#ffffff':'#000000',content:t.say.trim(),box:b}),s=words.size,H=s*2.4,W=Math.min(wide,H*1.5)
 for(let i=0;i<60;i++){words.box.pts=(kind==='rect'?[[-W/2,-H/2],[W/2,-H/2],[W/2,H/2],[-W/2,H/2]]:oval(W,H)).map(p=>p.map(tenth));if(layout61({...words,fit:'shrink'}).size>=s*.98)break
  if(W<wide&&W<H*1.9)W=Math.min(wide,W*1.08);else H*=1.08}
 return {words,W,H,tail:t.kind!=='narration'}}
function lay63(){
 if(!d||g||busyAI||candidate||brushEdit||exporting)return say('ทำงานที่ค้างบนหน้าให้เสร็จก่อน แล้วค่อยวางช่อง')
 let {line,gap,left,right}={...plain62,...memo61('panel62')},w=d.w-left-right,edge=Math.min(left,right,40);if(w<80)return say('ขอบซ้ายขวาของช่องกว้างเกินไป ลดลงที่เครื่องมือกรอบช่องก่อน')
 if(plan63.placed&&!confirm('รายการนี้วางลงหน้าไปแล้ว วางอีกชุดต่อด้านล่างไหม'))return
 // rows: two small panels next to each other share one
 let rows=[],list=plan63.panels;for(let i=0;i<list.length;i++){let a=list[i],b=list[i+1];if(a.size==='small'&&b?.size==='small'){rows.push({cells:[a,b]});i++}else rows.push({cells:[a],high:a.size==='big'?w*1.15:w*.62})}
 for(let r of rows){let cw=(w-gap*(r.cells.length-1))/r.cells.length,need=0
  r.cells=r.cells.map(p=>{let talk=p.talk.filter(t=>t.say.trim()).map(t=>balloon63(t,cw*(r.cells.length>1?.88:.62))),y=0;for(let v of talk){y+=v.words.size*.8;v.y=y+v.H/2;y+=v.H+(v.tail?v.words.size*.9:0)}
   need=Math.max(need,talk.length?y+cw*.45:0);return {p,talk}})
  r.cw=cw;r.high=Math.round(Math.max(r.high||w*.62,need))}
 // below everything that is on the page, hidden layers too
 let low=0;for(let l of d.layers){let b=bounds(l);if(b)low=Math.max(low,docBox(l,b).b)}
 let y=Math.ceil(low?low+Math.max(gap,edge):edge),first=y,groups=[];for(let i=0;i<rows.length;i+=6)groups.push(rows.slice(i,i+6))
 let used=new Set(d.layers.map(l=>l.group)),round=1;while([...used].some(v=>v?.startsWith('บท '+round+'.')))round++
 let turn=0,made=[],sets=d.layers.filter(l=>l.panels).length
 groups.forEach((list,gi)=>{
  let group='บท '+round+'.'+(gi+1),l=layer('ช่อง '+(sets+gi+1)+' • จากบท'),notes={},id=0,at=y,high=list.reduce((s,r)=>s+r.high+gap,-gap)
  let tree=(i,all)=>{let r=list[i],own=r.cells.length>1?cut62('v',.5,.5,leaf62(),leaf62()):leaf62();if(i===list.length-1)return own;let f=(r.high+gap)/all;return cut62('h',f,f,own,tree(i+1,all-r.high-gap))}
  l.group=group;l.panels={x:left,y,w,h:high,line,gap,off:[],tree:number62(tree(0,high+gap)),notes};made.push(l)
  for(let r of list){r.cells.forEach(({p,talk},k)=>{notes[++id]={picture:p.picture,who:p.who};let x=left+k*(r.cw+gap),flip=r.cells.length>1?k:turn++
    talk.forEach((v,j)=>{let room=Math.max(0,r.cw/2-v.W/2-line*2-r.cw*.03),side=(j+flip)%2?1:-1,t=v.words;if(v.tail)t.box.tail=[tenth(-side*Math.min(v.W*.25,room||v.W*.1)),tenth(v.H/2+t.size*1.1)]
     let m=layer(title61(t));m.group=group;m.text=t;m.x=Math.round(x+r.cw/2+side*room);m.y=Math.round(at+v.y);made.push(m)})})
   at+=r.high+gap}
  y+=high+gap})
 let end=Math.ceil(y-gap+edge);if(end>200000)return say('หน้านี้ยาวเต็มที่แล้ว วางช่องทั้งหมดไม่พอ แบ่งไปตอนใหม่ก่อน')
 let pics=made.map(m=>m.text?textPic(m.text):1);if(pics.some(v=>!v))return say('มีคำพูดที่ยาวเกินไป แบ่งเป็นหลายกล่องก่อน')
 edit(()=>{mode='';made.forEach((m,i)=>m.text?textTiles(m,pics[i]):panelTiles(m));n=d.layers.length;d.layers.push(...made);d.h=Math.max(d.h,end)})
 plan63.placed=true;keepNow63();choose('Frame');pick62=1;joining62=false;oy=40-first*z;refresh()
 let words=wantAll64(made.filter(m=>m.panels))
 say('วาง '+list.length+' ช่องแล้ว • '+(words?'AI กำลังเตรียมคำบรรยายให้ปุ่ม "วาดด้วย AI" • ':'')+'ย้อนครั้งเดียวเอาออกทั้งชุด • คลิกช่องเพื่อดูว่าในช่องต้องวาดอะไร')}
