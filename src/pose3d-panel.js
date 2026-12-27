// The 3D figure panel. Pose3DPanel.mount(host,{scene,onChange,onSame}) -> {scene,set,remove,report,backdrop,undo,redo,canUndo,canRedo,focus,destroy}. It stores nothing on disk.
// Keys: while the focus is in the panel, Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z) undo and redo the pose, and no key but Ctrl+S reaches the program around it.
// Nothing is bound outside the panel. set(scene) starts a new undo history; focus() moves the keyboard into the panel, for the moment it opens.
// backdrop(image,rect,note): a picture to pose the figure over, in page units; it is only looked at. Without an image the note says why.
// remove() takes the figure away: scene is null until undo, redo or a starting pose brings one back.
// place(rect) moves the picture frame on the page; the pose and the camera stay. One step of undo.
// onChange(scene,final): final is false while dragging, true once the change is finished, also after undo and redo.
// onSame(scene): a drag, the wheel or a slider ended where it began: nothing changed after all. report() tells now what the pose is, also during a drag.
globalThis.Pose3DPanel=(()=>{
'use strict'
const P=Pose3D,E=Pose3DEdit,M=P.math
const NAMES={root:'ทั้งตัว',spine:'เอว',chest:'อก',head:'หัว',upperArmR:'ต้นแขนขวา',forearmR:'ปลายแขนขวา',handR:'มือขวา',upperArmL:'ต้นแขนซ้าย',forearmL:'ปลายแขนซ้าย',handL:'มือซ้าย',thighR:'ต้นขาขวา',shinR:'หน้าแข้งขวา',footR:'เท้าขวา',thighL:'ต้นขาซ้าย',shinL:'หน้าแข้งซ้าย',footL:'เท้าซ้าย',sword:'ดาบ'}
const PLAIN={rect:{x:0,y:0},s:1,dx:0,dy:0} // a frame that leaves page points as they are
const VIEW={sketch:true,fade:75} // how the backdrop is shown; kept until the page closes, never in the scene
const boneOf=h=>h==='pelvis'?'root':h==='tip'?'sword':/^hand/.test(h)?h:E.BONE[h]
const HTML=`<div class="p3d-view"><canvas aria-label="หุ่น 3D"></canvas><div class="p3d-warn" role="status" hidden></div><div class="p3d-gone" role="status" hidden>เอาหุ่นออกแล้ว กด “ย้อนท่า” เพื่อเอากลับ หรือเลือกท่าตั้งต้นเพื่อเริ่มใหม่</div><div class="p3d-hint">ลากจุดกลม = ขยับหุ่น · ลากที่ว่าง = หมุนกล้อง · ล้อเมาส์ = ซูม · คลิกขวาลาก = เลื่อนกล้อง</div></div>
<div class="p3d-side">
<section><h3>ท่าตั้งต้น</h3><div class="p3d-row" data-k="presets"></div></section>
<section><h3>หมุนข้อ</h3><select data-k="bone" aria-label="ส่วนที่จะหมุน"></select>
<label>ก้ม / เงย<input type="range" min="-180" max="180" data-axis="0"><output></output></label>
<label>เอียงข้าง<input type="range" min="-90" max="90" data-axis="2"><output></output></label>
<label>บิด<input type="range" min="-180" max="180" data-axis="1"><output></output></label><p class="p3d-why" role="status" hidden></p></section>
<section><h3>ดาบ</h3><label class="check"><input type="checkbox" data-k="sword">ถือดาบ</label><label class="check"><input type="checkbox" data-k="two">จับสองมือ</label>
<label>ความยาวดาบ<input type="range" min="50" max="160" data-k="length"><output></output></label></section>
<section><h3>กล้อง</h3><div class="p3d-row"><button data-cam="0">ด้านหน้า</button><button data-cam="180">ด้านหลัง</button><button data-cam="-90">ข้างขวา</button><button data-cam="90">ข้างซ้าย</button></div>
<label>มุมเลนส์<input type="range" min="15" max="90" data-k="fov"><output></output></label><label>เอียงกล้อง<input type="range" min="-45" max="45" data-k="roll"><output></output></label></section>
<section><h3>การแสดงผล</h3><label class="check"><input type="checkbox" data-k="sketch">แสดงภาพร่างของเลเยอร์หลังหุ่น</label>
<label>ความเข้มร่าง<input type="range" min="10" max="100" data-k="fade"><output></output></label><p class="p3d-note" role="status" hidden></p><label class="check"><input type="checkbox" data-k="mirror">กลับด้านภาพเพื่อเช็กท่า (ท่าไม่เปลี่ยน)</label><label class="check"><input type="checkbox" data-k="frame">แสดงกรอบที่จะส่งให้ AI</label></section>
<div class="p3d-key"><span><i style="background:var(--right)"></i>ขวาของตัวละคร</span><span><i style="background:var(--left)"></i>ซ้ายของตัวละคร</span></div></div>`
// The same pose and camera, but for the rounding of a calculation there and back.
const near=(a,b)=>a===b||typeof a==='number'&&typeof b==='number'&&Math.abs(a-b)<1e-6||!!a&&!!b&&typeof a==='object'&&typeof b==='object'&&Object.keys({...a,...b}).every(k=>near(a[k],b[k]))
function tidy(scene){let n=E.copy(scene),f=n.figure,q=v=>M.qunit(v||[0,0,0,1]);f.root.rot=q(f.root.rot);for(let k in NAMES)if(k!=='root')f.bones[k]=q(f.bones[k]);if(n.weapon)n.weapon.rot=q(n.weapon.rot);return n}
const same=(a,b)=>a===b||!!a&&!!b&&near(tidy(a),tidy(b))
function mount(host,{scene,onChange=()=>{},onSame=()=>{}}){
 let s=E.copy(scene),selected='upperArmR',hover=null,held=null,euler=null,lastWeapon=s.weapon,dead=false,queued=0,wheelDone=0,now=s,past=[],future=[],under=null,paper=null,gone=false // gone: no figure; s stays as the last one, for the place on the page
 let root=document.createElement('div');root.className='p3d';root.tabIndex=-1;root.innerHTML=HTML;host.append(root)
 let $=k=>root.querySelector(`[data-k=${k}]`),canvas=root.querySelector('canvas'),g=canvas.getContext('2d'),warn=root.querySelector('.p3d-warn'),why=root.querySelector('.p3d-why'),axes=[...root.querySelectorAll('[data-axis]')]
 let style=getComputedStyle(root),color=k=>style.getPropertyValue('--'+k).trim(),mirror=()=>$('mirror').checked
 for(let {id,name} of Pose3DPresets.names){let b=document.createElement('button');b.textContent=name;b.dataset.preset=id;b.onclick=()=>{let n=Pose3DPresets.make(id,s.stage.rect);n.id=s.id;change(n,true)};$('presets').append(b)}
 let needs=[...root.querySelectorAll('[data-k=bone],[data-k=sword],[data-cam]')].map(e=>e.closest('section'))
 for(let k in NAMES)$('bone').add(new Option(NAMES[k],k))

 // ---------- drawing ----------
 // The backdrop at the size it has on the screen, made once; a frame only copies it. Multiply: white stays paper, so the figure is always the lightest.
 function sheet(f,dpr){if(!under||!VIEW.sketch)return null
  let R=s.stage.rect,w=Math.max(1,Math.round(R.w*f.k*dpr)),h=Math.max(1,Math.round(R.h*f.k*dpr)),key=[w,h,R.x,R.y,R.w,R.h,VIEW.fade].join()
  if(paper&&paper.key===key&&paper.under===under)return paper.c
  let c=paper?paper.c:document.createElement('canvas'),x=c.getContext('2d'),q=under.rect;c.width=w;c.height=h;x.fillStyle=color('paper');x.fillRect(0,0,w,h)
  x.setTransform(w/R.w,0,0,h/R.h,-R.x*w/R.w,-R.y*h/R.h);x.imageSmoothingQuality='high';x.globalAlpha=VIEW.fade/100;x.globalCompositeOperation='multiply';x.drawImage(under.image,q.x,q.y,q.w,q.h)
  paper={c,key,under};return c}
 function fit(){let w=canvas.clientWidth,h=canvas.clientHeight,R=s.stage.rect,k=Math.max(.01,Math.min((w-32)/R.w,(h-64)/R.h));return {k,x:(w-R.w*k)/2-R.x*k,y:(h-24-R.h*k)/2-R.y*k,w,h}}
 let toDoc=e=>{let b=canvas.getBoundingClientRect(),f=fit(),x=e.clientX-b.left,y=e.clientY-b.top;if(mirror())x=f.w-x;return {x:(x-f.x)/f.k,y:(y-f.y)/f.k}}
 function handles(){let r=P.solve(s),all=E.HANDLES.map(h=>[h,r.joints[h]]);if(r.weapon)all.push(['tip',r.weapon.tip])
  return all.map(([h,w])=>({h,w,p:P.project(s,w)})).filter(v=>v.p)}
 function pick(e){let p=toDoc(e),k=fit().k,best=null,far=(e.pointerType==='touch'?24:14)/k
  for(let v of handles()){let d=Math.hypot(v.p.x-p.x,v.p.y-p.y);if(d<far){far=d;best=v}}return best}
 function edge(f,R){g.strokeStyle='#5b5f69';g.lineWidth=1/f.k;g.strokeRect(R.x,R.y,R.w,R.h)}
 function draw(){queued=0;if(dead)return
  let f=fit(),dpr=devicePixelRatio||1,R=s.stage.rect,W=Math.round(f.w*dpr),H=Math.round(f.h*dpr);if(!f.w||!f.h)return
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,f.w,f.h);if(mirror())g.transform(-1,0,0,1,f.w,0);g.transform(f.k,0,0,f.k,f.x,f.y);g.lineCap='round'
  let back=sheet(f,dpr);if(back)g.drawImage(back,R.x,R.y,R.w,R.h);else{g.fillStyle='#212327';g.fillRect(R.x,R.y,R.w,R.h)}g.save();g.beginPath();g.rect(R.x,R.y,R.w,R.h);g.clip()
  g.strokeStyle=back?color('grid'):'#383b42';g.lineWidth=1/f.k;g.beginPath()
  for(let i=-6;i<=6;i++)for(let [a,b] of [[[i/2,0,-3],[i/2,0,3]],[[-3,0,i/2],[3,0,i/2]]]){let l=P.projectLine(s,a,b);if(l){g.moveTo(l[0].x,l[0].y);g.lineTo(l[1].x,l[1].y)}}
  if(!gone)g.stroke();g.restore();if(gone)return edge(f,R)
  let r=P.solve(s),j=r.joints,H0=s.figure.height,px=P.view(s.camera).f*R.h/2,items=[]
  let line=(a,b,thick,c)=>{let l=P.projectLine(s,a,b);if(!l)return;let z=(l[0].depth+l[1].depth)/2
   items.push([z,()=>{let [a,b]=l,at=Math.atan2(b.y-a.y,b.x-a.x) // each end has its own width, so what is near the camera looks big
    for(let [col,extra] of [['#1b1c1f',2/f.k],[c,0]]){let [p,q]=l.map(v=>Math.min(R.h,Math.max(1.5/f.k,thick*px/v.depth/2))+extra)
     g.fillStyle=col;g.beginPath();g.arc(a.x,a.y,p,at+Math.PI/2,at-Math.PI/2);g.arc(b.x,b.y,q,at-Math.PI/2,at+Math.PI/2);g.fill()}}])}
  let body=color('body');line(j.pelvis,j.chest,.05,body);line(j.chest,j.neck,.05,body)
  for(let [S,c] of [['R',color('right')],['L',color('left')]])for(let [a,b,t] of [['neck','shoulder',.035],['shoulder','elbow',.045],['elbow','wrist',.04],['wrist','hand',.075],['pelvis','hip',.04],['hip','knee',.055],['knee','ankle',.05],['ankle','toe',.04]])line(j[a+S]||j[a],j[b+S],t,c)
  let mid=M.add(j.neck,M.mul(M.sub(j.head,j.neck),.6)),hc=P.project(s,mid)
  line(j.neck,mid,.04,body)
  if(hc)items.push([hc.depth-.05,()=>{let face=P.toOpenPose(s,PLAIN),dot=(i,c,k)=>{if(!face[i])return;g.fillStyle=c;g.beginPath();g.arc(...face[i],k*px/hc.depth,0,7);g.fill()}
   g.beginPath();g.arc(hc.x,hc.y,.066*H0*px/hc.depth,0,7);g.fillStyle='#3a3d45';g.fill();g.strokeStyle=body;g.lineWidth=2/f.k;g.stroke()
   dot(0,body,.013);dot(14,color('right'),.012);dot(15,color('left'),.012);dot(16,color('right'),.018);dot(17,color('left'),.018)}])
  if(r.weapon){line(r.weapon.pommel,r.weapon.guard,.032,'#b58a4a');line(r.weapon.guard,r.weapon.tip,.022,color('sword'))}
  items.sort((a,b)=>b[0]-a[0]).forEach(v=>v[1]())
  for(let v of handles()){let on=held&&held.h===v.h||!held&&hover===v.h,sel=boneOf(v.h)===selected
   g.beginPath();g.arc(v.p.x,v.p.y,(on?8:5)/f.k,0,7);g.fillStyle=on||sel?'#fff':'#1b1c1f';g.fill();g.strokeStyle='#fff';g.lineWidth=1.5/f.k;g.stroke()}
  if($('frame').checked){let b=P.makeFrame(P.docBounds(s)),a=P.inputToDoc(b,{x:0,y:0}),c=P.inputToDoc(b,{x:b.W,y:b.H});g.setLineDash([6/f.k,5/f.k]);g.strokeStyle='#ff9db2';g.lineWidth=1.5/f.k;g.strokeRect(a.x,a.y,c.x-a.x,c.y-a.y);g.setLineDash([])}
  edge(f,R)
  warn.hidden=r.reachable;if(!r.reachable)warn.textContent=`มือ${s.weapon.secondary.hand==='R'?'ขวา':'ซ้าย'}เอื้อมไม่ถึงด้ามดาบ ลองขยับมือที่ถือดาบเข้าหาตัว หรือปิด “จับสองมือ”`}
 let later=()=>{if(!queued)queued=requestAnimationFrame(draw)}

 // ---------- controls ----------
 let rotOf=()=>selected==='root'?s.figure.root.rot:selected==='sword'?s.weapon?s.weapon.rot:null:s.figure.bones[selected]||[0,0,0,1]
 function put(el,v,text){el.value=el.was=v;el.nextElementSibling.textContent=text}
 function sync(){if(gone&&needs.some(e=>e.contains(document.activeElement)))root.focus({preventScroll:true});for(let e of needs)e.inert=gone;root.querySelector('.p3d-gone').hidden=!gone;$('frame').disabled=gone;canvas.classList.toggle('gone',gone)
  if(gone){warn.hidden=true;hover=null;return}
  let q=rotOf();if(!euler&&q)euler=M.toEuler(q);$('bone').value=selected
  let S=selected.slice(-1),follows=/^(upperArm|forearm|hand)[RL]$/.test(selected)&&E.holds(s,S),all=follows&&!selected.startsWith('upperArm')
  let on=document.activeElement // the second arm follows the sword: only the direction of its elbow is free
  why.hidden=!follows;why.textContent=follows?`มือ${S==='R'?'ขวา':'ซ้าย'}จับดาบอยู่ ${all?'ส่วนนี้จึงขยับตามดาบ':'แถบบิดจึงไม่มีผล'} ถ้าจะหมุนเอง ให้ปิด “จับสองมือ” ก่อน`:''
  for(let a of axes){a.disabled=!q||all||follows&&a.dataset.axis==='1';let v=q?Math.round(euler[a.dataset.axis]):0;put(a,v,v+'°')}
  let w=s.weapon;$('sword').checked=!!w;$('two').checked=!!(w&&w.secondary);$('two').disabled=$('length').disabled=!w;if(w)put($('length'),Math.round(w.length*100),Math.round(w.length*100)+' ซม.')
  put($('fov'),s.camera.fovY,Math.round(s.camera.fovY)+'°');put($('roll'),s.camera.roll,Math.round(s.camera.roll)+'°')
  if(on&&on.disabled&&root.contains(on))root.focus({preventScroll:true})} // keep the keyboard in the panel
 function change(next,final,keepEuler){gone=!next;if(next)s=next;if(s.weapon)lastWeapon=s.weapon;if(!keepEuler)euler=null;if(final)commit();sync();later();onChange(gone?null:E.copy(s),final)}
 function commit(){clearTimeout(wheelDone);let at=gone?null:s;if(JSON.stringify(at)===JSON.stringify(now))return;past.push(now);if(past.length>200)past.shift();now=at;future=[]}
 // A drag, the wheel or a slider is over. Back where it began: exactly the pose of before, no step.
 function end(keepEuler){clearTimeout(wheelDone);if(gone)return;if(!same(s,now))return change(s,true,keepEuler);s=now;if(!keepEuler)euler=null;sync();later();onSame(E.copy(s))}
 function report(){if(gone||!same(s,now))onChange(gone?null:E.copy(s),true);else end()}
 function step(from,to){if(held)return;if(s!==now)end();if(!from.length)return;to.push(now);now=from.pop();change(now,true)}
 function remove(){if(held||gone)return;if(s!==now)end();change(null,true)}
 function place(rect){if(held||gone)return;if(s!==now)end();let n=E.copy(s);n.stage.rect={...n.stage.rect,...rect};change(n,true)}
 let undo=()=>step(past,future),redo=()=>step(future,past)
 root.addEventListener('keydown',e=>{let ctrl=(e.ctrlKey||e.metaKey)&&!e.altKey,k=e.code
  if(ctrl&&k==='KeyS')return                                                    // saving stays with the program
  e.stopPropagation()                                                           // keyup goes on, so a key held since before is let go there too
  if(ctrl&&(k==='KeyZ'||k==='KeyY')){e.preventDefault();k==='KeyY'||e.shiftKey?redo():undo()}
  else if(ctrl&&['KeyJ','KeyG','KeyE','KeyT','KeyN'].includes(k))e.preventDefault()}) // the browser has its own use for these
 let slider=(el,fn)=>{let from=null // the browser sends no change event for a slider that is let go where it was taken
  el.oninput=()=>{let v=+el.value;if(!from){if(s!==now)end();from={v:Math.round(el.was),s,euler:euler&&[...euler]}}
   if(v===from.v){s=from.s;euler=from.euler;from=null;return end(true)}change(fn(E.copy(s),v),false,true)}
  el.onchange=()=>{if(from){from=null;end(true)}}}
 axes.forEach(a=>slider(a,(n,v)=>{euler[a.dataset.axis]=v;let q=M.fromEuler(...euler);if(selected==='root')n.figure.root.rot=q;else if(selected==='sword')n.weapon.rot=q;else n.figure.bones[selected]=q;return n}))
 slider($('fov'),(n,v)=>(n.camera.fovY=v,n));slider($('roll'),(n,v)=>(n.camera.roll=v,n));slider($('length'),(n,v)=>(n.weapon.length=v/100,n))
 $('bone').onchange=()=>{selected=$('bone').value;euler=null;sync();later()}
 $('sword').onchange=()=>{let n=E.release(s);n.weapon=$('sword').checked?E.copy(lastWeapon||Pose3DPresets.make('stand').weapon):null;change(n,true)}
 $('two').onchange=()=>{let n=E.release(s),w=n.weapon;w.secondary=$('two').checked?{hand:w.primary.hand==='R'?'L':'R',at:.05}:null;change(n,true)}
 $('mirror').onchange=$('frame').onchange=later
 let note=root.querySelector('.p3d-note')
 function shown(text=''){$('sketch').disabled=!under;$('sketch').checked=!!under&&VIEW.sketch;$('fade').disabled=!under||!VIEW.sketch;put($('fade'),VIEW.fade,VIEW.fade+'%');note.hidden=!text;note.textContent=text}
 $('sketch').onchange=()=>{VIEW.sketch=$('sketch').checked;shown();later()}
 $('fade').oninput=()=>{VIEW.fade=+$('fade').value;shown();later()}
 root.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>{let c=s.camera,v=M.sub(c.pos,c.target),face=M.qrot(M.qunit(s.figure.root.rot),[0,0,1]),D=180/Math.PI
  change(E.orbit(s,Math.atan2(face[0],face[2])*D+ +b.dataset.cam-Math.atan2(v[0],v[2])*D,0),true)})

 // ---------- pointer ----------
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{if(gone||held||e.button===1)return;if(s!==now)end();canvas.setPointerCapture(e.pointerId);let v=e.button===0&&!e.shiftKey?pick(e):null,p=toDoc(e)
  held={id:e.pointerId,start:s,p,x:e.clientX,y:e.clientY,moved:false,mode:v?'joint':e.button===2||e.shiftKey?'pan':'orbit',...(v?{h:v.h,w:v.w,off:{x:v.p.x-p.x,y:v.p.y-p.y}}:{})}
  if(v){selected=boneOf(v.h);euler=null;sync()}canvas.classList.add('drag');later()}
 canvas.onpointermove=e=>{if(gone)return;if(!held){let v=pick(e),h=v?v.h:null;if(h!==hover){hover=h;canvas.classList.toggle('on',!!h);later()}return}
  if(e.pointerId!==held.id)return;let dx=e.clientX-held.x,dy=e.clientY-held.y;if(!held.moved&&Math.hypot(dx,dy)<3)return;held.moved=true;let p=toDoc(e)
  if(held.mode==='joint'){if(/^hand/.test(held.h)&&E.holds(s,held.h.slice(-1)))return
   change(E.drag(held.start,held.h,E.onPlane(held.start,{x:p.x+held.off.x,y:p.y+held.off.y},held.w)),false)}
  else if(held.mode==='pan')change(E.pan(held.start,held.p,p),false)
  else change(E.orbit(held.start,(mirror()?dx:-dx)*.4,dy*.3),false)}
 canvas.onpointerup=canvas.onpointercancel=e=>{if(!held||e.pointerId!==held.id)return;let {moved}=held;held=null;canvas.classList.remove('drag');if(moved)end();later()}
 canvas.addEventListener('wheel',e=>{e.preventDefault();if(held||gone)return;change(E.zoom(s,Math.exp(Math.max(-200,Math.min(200,e.deltaY))*.001)),false);clearTimeout(wheelDone);wheelDone=setTimeout(()=>{if(!dead)end()},250)},{passive:false})
 let seen=new ResizeObserver(later);seen.observe(canvas);sync();shown();later()
 return {get scene(){return gone?null:E.copy(s)},set(n){clearTimeout(wheelDone);gone=false;s=now=E.copy(n);past=[];future=[];if(s.weapon)lastWeapon=s.weapon;held=null;euler=null;sync();later()},remove,place,report,backdrop(image,rect,note){under=image?{image,rect}:null;shown(note);later()},undo,redo,get canUndo(){return past.length>0},get canRedo(){return future.length>0},focus(){root.focus({preventScroll:true})},destroy(){dead=true;clearTimeout(wheelDone);seen.disconnect();root.remove()}}
}
return {mount}
})()