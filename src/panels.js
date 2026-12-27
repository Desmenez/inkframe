/* Comic panels: ready-made sets that stay adjustable. Loaded after letters.js and uses its helpers.
 One layer holds one set: l.panels={x,y,w,h,line,gap,tree,off} in the layer's own coordinates; the lines are ordinary tiles made from it,
 so the canvas, the exports and older pages show them without knowing about panels.
 tree: a leaf {id}, or {cut:'h'|'v',a,b,kids:[first,second]} where a line crosses the four-sided area at the fractions a and b of its sides.
 Leaves with the same id are one joined panel; ids in off are empty places.
 A layer inside a panel has l.inside={set:key,id,free}; panels.cells keeps the shape of each panel, {id:[up to the middle of the line, up to its inner edge]},
 so render() can hide the rest without this file (the start page has no panels.js). */
const cut62=(cut,a,b,...kids)=>({cut,a,b,kids}),leaf62=()=>({id:0})
const sets62=[
 ['เต็มช่อง',.75,()=>leaf62()],
 ['บนล่าง',1.3,()=>cut62('h',.5,.5,leaf62(),leaf62())],
 ['3 ชั้น',1.5,()=>cut62('h',1/3,1/3,leaf62(),cut62('h',.5,.5,leaf62(),leaf62()))],
 ['ใหญ่ 1 เล็ก 2',1.35,()=>cut62('h',.6,.6,leaf62(),cut62('v',.5,.5,leaf62(),leaf62()))],
 ['4 ช่อง',1.35,()=>cut62('h',.5,.5,cut62('v',.5,.5,leaf62(),leaf62()),cut62('v',.5,.5,leaf62(),leaf62()))],
 ['เฉียง',1.35,()=>cut62('h',.57,.43,leaf62(),cut62('v',.6,.42,leaf62(),leaf62()))],
 ['สลับซ้ายขวา',1.7,()=>cut62('h',1/3,1/3,cut62('v',.63,.63,leaf62(),leaf62()),cut62('h',.5,.5,cut62('v',.37,.37,leaf62(),leaf62()),cut62('v',.63,.63,leaf62(),leaf62())))],
 ['ช่องสูงข้าง',1.3,()=>cut62('v',.42,.42,leaf62(),cut62('h',.5,.5,leaf62(),leaf62()))]]

/* ---------- shape ---------- */
const mix62=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]
const outer62=P=>{let e=P.gap/2,l=P.x-e,t=P.y-e,r=P.x+P.w+e,b=P.y+P.h+e;return [[l,t],[r,t],[r,b],[l,b]]}
function parts62(node,[A,B,D,E]){                 // A B D E: top left, top right, bottom right, bottom left
 if(node.cut==='h'){let p=mix62(A,E,node.a),q=mix62(B,D,node.b);return {p,q,sides:[[A,E],[B,D]],quads:[[A,B,q,p],[p,q,D,E]]}}
 let p=mix62(A,B,node.a),q=mix62(E,D,node.b);return {p,q,sides:[[A,B],[E,D]],quads:[[A,p,q,E],[p,B,D,q]]}}
function walk62(P){                                // every leaf and every cut with its place
 let leaves=[],cuts=[],go=(node,quad)=>{if(!node.cut)return leaves.push({node,quad});let v=parts62(node,quad);cuts.push({node,quad,...v});node.kids.forEach((k,i)=>go(k,v.quads[i]))}
 go(P.tree,outer62(P));return {leaves,cuts}}
const inside62=(quad,x,y)=>{let yes=false;for(let i=0,j=quad.length-1;i<quad.length;j=i++){let [a,b]=quad[i],[c,e]=quad[j];if((b>y)!==(e>y)&&x<(c-a)*(y-b)/(e-b)+a)yes=!yes}return yes}
const idAt62=(leaves,x,y)=>leaves.find(v=>inside62(v.quad,x,y))?.node.id
const newId62=P=>1+Math.max(0,...walk62(P).leaves.map(v=>v.node.id))
function join62(quads){                            // the outlines around areas that touch; a line shared by two of them goes away
 let pts=[],at=p=>{let i=pts.findIndex(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<.05);return i<0?pts.push(p)-1:i},shapes=quads.map(q=>q.map(at)),edges=new Map(),shared=false
 for(let s of shapes)s.forEach((a,i)=>{let b=s[(i+1)%s.length];if(a===b)return
  let A=pts[a],B=pts[b],dx=B[0]-A[0],dy=B[1]-A[1],n2=dx*dx+dy*dy,on=pts.map((p,k)=>({k,t:((p[0]-A[0])*dx+(p[1]-A[1])*dy)/n2,off:Math.abs((p[0]-A[0])*dy-(p[1]-A[1])*dx)/Math.sqrt(n2)})).filter(v=>v.k!==a&&v.k!==b&&v.off<.05&&v.t>0&&v.t<1).sort((u,v)=>u.t-v.t).map(v=>v.k)
  let line=[a,...on,b];for(let j=1;j<line.length;j++){let u=line[j-1],v=line[j];if(edges.has(v+'>'+u)){edges.delete(v+'>'+u);shared=true}else edges.set(u+'>'+v,[u,v])}})
 let next=new Map();for(let [u,v] of edges.values())next.has(u)?next.get(u).push(v):next.set(u,[v])
 let loops=[];for(let [start,list] of next)while(list.length){let loop=[start],v=list.pop();while(v!==start&&next.get(v)?.length){loop.push(v);v=next.get(v).pop()}
  let L=loop.map(i=>pts[i]);L=L.filter((p,i)=>{let a=L.at(i-1),b=L[(i+1)%L.length];return Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))>.05*Math.hypot(b[0]-a[0],b[1]-a[1])});if(L.length>2)loops.push(L)}
 return {loops,shared}}
function inset62(poly,by){                         // every side moves inwards by the same distance
 let sides=poly.map((p,i)=>{let q=poly[(i+1)%poly.length],x=q[0]-p[0],y=q[1]-p[1],n=Math.hypot(x,y)||1;return {x:p[0]-y/n*by,y:p[1]+x/n*by,u:x/n,v:y/n}})
 return poly.map((p,i)=>{let a=sides.at(i-1),b=sides[i],det=a.u*b.v-a.v*b.u;if(Math.abs(det)<1e-3)return [b.x,b.y];let t=((b.x-a.x)*b.v-(b.y-a.y)*b.u)/det;return [a.x+a.u*t,a.y+a.v*t]})}
function cells62(P,by=P.gap/2+P.line/2){           // one entry for each panel: its lines, already moved in by the gap
 let all=new Map();for(let {node,quad} of walk62(P).leaves)all.has(node.id)?all.get(node.id).push(quad):all.set(node.id,[quad])
 return [...all].map(([id,quads])=>({id,quads,off:P.off.includes(id),loops:join62(quads).loops.map(v=>inset62(v,by))}))}
function trace62(x,loops){x.beginPath();for(let v of loops){v.forEach((p,i)=>i?x.lineTo(...p):x.moveTo(...p));x.closePath()}}
function shape62(P){                               // pictures below the lines reach the middle of the line, pictures above stop at its inner edge
 P.key??=uid();P.cells={};let fine=c=>c.loops.map(v=>v.map(p=>p.map(q=>+q.toFixed(2)))),inner=cells62(P,P.gap/2+Math.max(P.line/2,P.line-.5))
 cells62(P).forEach((c,i)=>{if(!c.off)P.cells[c.id]=[fine(c),fine(inner[i])]})}
function stroke62(x,P){x.strokeStyle='#000000';x.lineJoin='miter';x.miterLimit=6;x.lineWidth=P.line;for(let c of cells62(P))if(!c.off)for(let v of c.loops){trace62(x,[v]);x.stroke()}}
function panelTiles(l){                            // only the tiles that a line passes get a picture
 let P=l.panels,pad=P.line*1.5+2,need=new Map();shape62(P)
 for(let c of cells62(P))if(!c.off)for(let v of c.loops)v.forEach((p,i)=>{let q=v[(i+1)%v.length],count=Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/64)||1
  for(let s=0;s<count;s++){let a=mix62(p,q,s/count),b=mix62(p,q,(s+1)/count),x0=Math.min(a[0],b[0])-pad,x1=Math.max(a[0],b[0])+pad,y0=Math.min(a[1],b[1])-pad,y1=Math.max(a[1],b[1])+pad
   for(let i=Math.floor(x0/T);i<=Math.floor(x1/T);i++)for(let j=Math.floor(y0/T);j<=Math.floor(y1/T);j++){let k=i+','+j,m=need.get(k)||[T,T,0,0];need.set(k,[Math.max(0,Math.min(m[0],Math.floor(x0-i*T))),Math.max(0,Math.min(m[1],Math.floor(y0-j*T))),Math.min(T,Math.max(m[2],Math.ceil(x1-i*T))),Math.min(T,Math.max(m[3],Math.ceil(y1-j*T)))])}}})
 l.tiles={};for(let [k,box] of need){let [i,j]=k.split(',').map(Number),c=canvas(),x=ctx(c);x.translate(-i*T,-j*T);stroke62(x,P);put(l.tiles,k,c,box)}}

/* ---------- change ---------- */
const room62=P=>P.gap+P.line*2+14
function share62(v,side,to,P){                     // where on its side (0 to 1) a cut ends when it goes to this height (h) or place (v)
 let k=v.node.cut==='h'?1:0,[A,B]=v.sides[side],len=B[k]-A[k],m=Math.min(.49,room62(P)/Math.max(1,Math.abs(len)));return Math.max(m,Math.min(1-m,(to-A[k])/(len||1)))}
function settle62(P,node,quad,was){                // after a line moved, the lines inside its two areas stay where they were
 if(!node.cut)return;let old=was.get(node),v={node,...parts62(node,quad)},k=node.cut==='h'?1:0
 if(old){node.a=share62(v,0,old[0][k],P);node.b=share62(v,1,old[1][k],P)}
 parts62(node,quad).quads.forEach((q,i)=>settle62(P,node.kids[i],q,was))}
const places62=P=>new Map(walk62(P).cuts.map(c=>[c.node,[c.p,c.q]]))
function moveCut62(P,i,end,dx,dy,near){            // end: 0 or 1 turns the line, anything else moves all of it
 let {cuts}=walk62(P),c=cuts[i],k=c.node.cut==='h'?1:0,by=k?dy:dx,was=places62(P),ends=[c.p[k],c.q[k]]
 let magnets=cuts.filter(v=>v!==c&&v.node.cut===c.node.cut).flatMap(v=>[v.p[k],v.q[k]]),pull=(v,more=[])=>[...magnets,...more].reduce((best,m)=>Math.abs(m-v)<Math.abs(best-v)&&Math.abs(m-v)<near?m:best,v+near)
 let snap=(v,more)=>{let m=pull(v,more);return m===v+near?v:m}
 if(end===0||end===1)ends[end]=snap(ends[end]+by,[ends[1-end]])
 else{let d=snap(ends[0]+by)-ends[0];ends=ends.map(v=>v+d)}
 c.node.a=share62(c,0,ends[0],P);c.node.b=share62(c,1,ends[1],P)
 parts62(c.node,c.quad).quads.forEach((q,j)=>settle62(P,c.node.kids[j],q,was))}
function moveEdge62(P,side,by){                    // t b l r: the outer border; lines inside keep their place
 let was=places62(P),least=room62(P)*2
 if(side==='b')P.h=Math.max(least,P.h+by);if(side==='r')P.w=Math.max(least,P.w+by)
 if(side==='t'){by=Math.min(by,P.h-least);P.y+=by;P.h-=by}if(side==='l'){by=Math.min(by,P.w-least);P.x+=by;P.w-=by}
 settle62(P,P.tree,outer62(P),was)}
function tidy62(node){                             // both halves are the same panel: the line between them is not needed any more
 if(!node.cut)return node;node.kids=node.kids.map(tidy62);let [a,b]=node.kids;return !a.cut&&!b.cut&&a.id===b.id?a:node}

/* ---------- options of the tool ---------- */
const plain62={line:6,gap:24,left:40,right:40},look62={...plain62,...memo61('panel62')}
let pick62=null,joining62=false,into62=null,over62=null
const panelLayer=()=>{let l=d&&L();return tool==='Frame'&&!busyAI&&l?.panels&&l.visible&&!l.locked?l:null}
const cell62=l=>l&&pick62!=null?cells62(l.panels).find(c=>c.id===pick62):null
const box62=make61('div',{id:'panelOpts',hidden:true}),grid62=make61('div',{className:'kinds61'}),tools62=make61('div',{className:'acts62'}),note62=make61('p',{className:'note62'})
const mine62=()=>(memo61('panelSets62')||[]).map(v=>({...v,own:true}))
function draw62(){                                 // the ready-made sets, then the owner's
 grid62.replaceChildren(...[...sets62.map(([name,ratio,tree])=>({name,ratio,tree:number62(tree()),off:[]})),...mine62()].map((v,i)=>{
  let c=canvas(60,40),x=ctx(c),P={x:14,y:3,w:32,h:34,line:1.4,gap:2.5,off:v.off,tree:v.tree};x.fillStyle='#ffffff';x.fillRect(11,0,38,40);stroke62(x,P)
  let b=make61('button',{type:'button',title:'วาง '+v.name,onclick(){place62(v)}},c,make61('span',{textContent:v.name}));if(!v.own)return b
  return make61('div',{className:'own62'},b,make61('button',{type:'button',textContent:'×',title:'ลบแม่แบบ '+v.name,onclick(){if(!confirm('ลบแม่แบบ "'+v.name+'" ไหม ช่องที่วางไปแล้วไม่หาย'))return
   let list=memo61('panelSets62')||[];list.splice(i-sets62.length,1);memo61('panelSets62',list);draw62()}}))}))}
function number62(tree){let i=0,go=v=>v.cut?v.kids.forEach(go):v.id=++i;go(tree);return tree}
const act62=(name,title,onclick)=>{let b=make61('button',{type:'button',textContent:name,title,onclick});tools62.append(b);return b}
const splitH=act62('ผ่าบน-ล่าง','แบ่งช่องที่เลือกเป็นช่องบนกับช่องล่าง',()=>split62('h')),splitV=act62('ผ่าซ้าย-ขวา','แบ่งช่องที่เลือกเป็นช่องซ้ายกับช่องขวา',()=>split62('v'))
const joinB=act62('รวมช่อง','รวมช่องที่เลือกกับช่องข้างกัน (หรือ Shift + คลิกช่องข้างกัน)',()=>{joining62=!joining62;sync62();paint()}),dropB=act62('ลบช่อง','ลบเฉพาะกรอบของช่องที่เลือก ภาพวาดไม่ถูกลบ',()=>drop62())
const aiB=act62('✦ วาดด้วย AI','ให้ AI วาดภาพพอดีช่องที่เลือก จากร่างในช่องหรือจากคำบรรยาย',()=>ai62())
const freeB=act62('ลากกรอบเอง','เลิกปรับชุดนี้ แล้วลากกรอบอิสระลงเลเยอร์ภาพ',()=>{let j=picture62();if(j<0)return say('เพิ่มเลเยอร์ใหม่ก่อน แล้วค่อยลากกรอบ');n=j;mode='';refresh();say('ลากกรอบลงเลเยอร์ '+L().name)})
const keepB=act62('บันทึกเป็นแม่แบบ','เก็บการจัดช่องชุดนี้ไว้ใช้ซ้ำ ไม่รวมภาพวาด',()=>{
 let P=panelLayer()?.panels;if(!P)return
 let list=memo61('panelSets62')||[],name=prompt('ชื่อแม่แบบ','แบบของฉัน '+(list.length+1))?.trim().slice(0,24);if(!name)return
 list.push({name,ratio:+(P.h/P.w).toFixed(4),tree:structuredClone(P.tree),off:[...P.off],line:P.line,gap:P.gap})
 try{memo61('panelSets62',list)}catch{return say('บันทึกแม่แบบไม่ได้ พื้นที่เก็บเต็ม')}
 draw62();say('บันทึกแม่แบบ '+name+' แล้ว • อยู่ท้ายรายการแม่แบบ')})
draw62();box62.append(grid62,tools62,note62)
const knobs62=knobs(box62,[{k:'line',name:'หนาเส้น',min:1,max:30,top:80},{k:'gap',name:'ระยะห่างช่อง',min:0,max:120,top:400},{k:'left',name:'ขอบซ้าย',min:0,max:200,top:2000},{k:'right',name:'ขอบขวา',min:0,max:200,top:2000}],()=>look62,setting62)
$('brushBar').after(box62)
function picture62(){let j=n;while(j>=0&&(d.layers[j].text||d.layers[j].panels))j--;return j<0?d.layers.findIndex(v=>!v.text&&!v.panels):j}
function sync62(){
 let l=panelLayer(),c=cell62(l);if(!c){pick62=null;joining62=false}if(c?.off)joining62=false
 if(l){let P=l.panels,a=world(l,P.x,P.y),b=world(l,P.x+P.w,P.y);Object.assign(look62,{line:P.line,gap:P.gap,left:tenth(a.x),right:tenth(d.w-b.x)})}else Object.assign(look62,plain62,memo61('panel62'))
 knobs62();tools62.hidden=!l;splitH.disabled=splitV.disabled=joinB.disabled=!c||c.off;dropB.disabled=!c;aiB.disabled=!c||!!c.off;dropB.textContent=c?.off?'คืนช่อง':'ลบช่อง';joinB.classList.toggle('on',joining62)
 let many=c&&c.quads.length>1;splitH.textContent=many?'แยกช่องที่รวม':'ผ่าบน-ล่าง';splitV.hidden=!!many
 note62.textContent=!l?'กดแม่แบบเพื่อวางช่องตรงที่กำลังดูอยู่ หรือลากกรอบเองบนหน้า คลิกช่องที่วางไว้แล้วเพื่อปรับต่อ':joining62?'คลิกช่องข้างกันที่จะรวม':c?(l.panels.notes?.[c.id]?.picture?'ในช่องนี้: '+l.panels.notes[c.id].picture+' • ':'')+'ลากเส้นแบ่งเพื่อปรับขนาด ลากจุดปลายเส้นเพื่อทำเฉียง':'คลิกช่องเพื่อเลือก • ลากเส้นแบ่งเพื่อปรับขนาด • ลากจุดปลายเส้นเพื่อทำเฉียง'}
let still62=0
function setting62(k){
 let l=panelLayer();if(!l){memo61('panel62',{...look62});return}
 if(g)return
 let P=l.panels;if(['left','right'].includes(k)&&(l.r||l.fx<0||l.fy<0)){sync62();return say('ชุดนี้ถูกหมุนหรือกลับด้านอยู่ ลากขอบบนภาพแทน')}
 if(!still62)mark()                                // one step of undo for one pull of a slider
 if(k==='line'||k==='gap')P[k]=look62[k];else{let a=(look62.left-l.x)/l.s,b=(d.w-look62.right-l.x)/l.s;k==='left'?moveEdge62(P,'l',a-P.x):moveEdge62(P,'r',b-P.x-P.w)}
 panelTiles(l);paint();clearTimeout(still62);still62=setTimeout(()=>{still62=0;finish()},450)}
function place62(set){
 if(g||busyAI||!d)return
 let {line,gap,left,right}={...plain62,...memo61('panel62'),...(set.own?{line:set.line,gap:set.gap}:{})},{name,ratio}=set,w=d.w-left-right;if(w<80)return say('ขอบซ้ายขวากว้างเกินไป ลดลงก่อน')
 let edge=Math.min(left,right,40),used=d.layers.filter(l=>l.panels&&l.visible).map(l=>{let P=l.panels,ys=[[P.x,P.y],[P.x+P.w,P.y],[P.x+P.w,P.y+P.h],[P.x,P.y+P.h]].map(p=>world(l,...p).y);return [Math.min(...ys),Math.max(...ys)]}).sort((a,b)=>a[0]-b[0])
 let page=d.h/d.w<2.2&&!used.length,h=page?d.h-edge*2:Math.min(w*ratio,d.h-edge*2),top=-oy/z,seen=C.height/z,y=h>seen?top+edge:top+(seen-h)/2;if(page)y=edge;y=Math.max(edge,Math.min(d.h-edge-h,y))
 let was=y;for(let [a,b] of used)if(y<b+gap&&y+h>a-gap)y=b+Math.max(gap,1)
 if(y+h>d.h-edge){let left=d.h-edge-y;if(left<h*.4)return say(was===y?'หน้านี้เตี้ยเกินไป':'ไม่มีที่ว่างต่อด้านล่าง เพิ่มความสูงของหน้าก่อน');h=left}
 let count=d.layers.filter(l=>l.panels).length+1,l=layer('ช่อง '+count+' • '+name);l.panels={x:left,y:Math.round(y),w,h:Math.round(h),line,gap,off:[...set.off],tree:structuredClone(set.tree)};panelTiles(l)
 pick62=l.panels.tree.cut?null:1;joining62=false;insert(l)
 if(y*z+oy>C.height*.75||(y+h)*z+oy<C.height*.25)oy=40-y*z
 paint();say('วาง '+name+' แล้ว • ภาพวาดเดิมอยู่ในเลเยอร์ของมัน')}
const held62=(P,id)=>d.layers.filter(l=>l.inside&&l.inside.set===P.key&&l.inside.id===id)
function change62(f){let l=panelLayer();if(!l||g)return;let P=structuredClone(l.panels),more=f(P);if(more===false)return;edit(()=>{l.panels=P;panelTiles(l);more?.()})}
function split62(cut){change62(P=>{
 let mine=walk62(P).leaves.filter(v=>v.node.id===pick62);if(!mine.length)return false
 if(mine.length>1){let id=newId62(P);mine.slice(1).forEach(v=>v.node.id=id++);say('แยกกลับเป็นช่องเดิมแล้ว');return}
 let {node,quad:[A,B,D,E]}=mine[0],len=cut==='h'?Math.min(E[1]-A[1],D[1]-B[1]):Math.min(B[0]-A[0],D[0]-E[0]);if(len<room62(P)*2.2){say('ช่องนี้เล็กเกินไปที่จะผ่า');return false}
 if(held62(P,pick62).length)say('ผ่าแล้ว • ภาพที่อยู่ในช่องเดิมอยู่ใน'+(cut==='h'?'ช่องบน':'ช่องซ้าย'))
 let id=node.id;Object.assign(node,{cut,a:.5,b:.5,kids:[{id},{id:newId62(P)}]});delete node.id})}
function merge62(other){change62(P=>{
 let all=walk62(P).leaves,quads=all.filter(v=>v.node.id===pick62||v.node.id===other).map(v=>v.quad),v=join62(quads);if(v.loops.length!==1){say('รวมได้เฉพาะช่องที่ติดกัน');return false}
 all.forEach(v=>{if(v.node.id===other)v.node.id=pick62});P.off=P.off.filter(v=>v!==other&&v!==pick62);P.tree=tidy62(P.tree);joining62=false;return ()=>held62(P,other).forEach(v=>v.inside.id=pick62)})}
function ai62(){                                    // the sketch in the panel, or a new empty layer there, goes to the AI
 let set=panelLayer();if(!set||pick62==null||g||candidate||brushEdit)return
 if(!set.panels.cells)shape62(set.panels)
 let key=set.panels.key,id=pick62,mine=v=>v.inside&&v.inside.set===key&&v.inside.id===id&&!v.text
 let j=d.layers.findLastIndex(v=>mine(v)&&!v.inside.free&&v.visible&&v.alpha&&!v.locked&&!v.sourceId)
 if(j<0){let top=d.layers.findLastIndex(mine),l=layer('ภาพในช่อง '+id);l.inside={set:key,id};j=top<0?d.layers.indexOf(set):top+1;edit(()=>{d.layers.splice(j,0,l);n=j})}
 n=j;mode='';let empty=!bounds(L());choose(lastPen);panelAI();bind64(set,id)   // words.js
 showAI(empty?waits64()?'AI กำลังเขียนคำบรรยายจากบท • ระหว่างนี้ร่างลงในช่องได้':$('promptAI').value.trim()?'มีคำบรรยายแล้ว ตรวจแล้วกดเจนได้เลย หรือร่างลงในช่องก่อน':'พิมพ์บรรยายภาพแล้วกดเจนได้เลย หรือร่างลงในช่องก่อน':'ใช้ร่าง '+L().name+' • ภาพจะพอดีช่อง')}
function drop62(){change62(P=>{
 if(P.off.includes(pick62)){P.off=P.off.filter(v=>v!==pick62);return}
 if(cells62(P).filter(c=>!c.off).length<2){say('เหลือช่องเดียวแล้ว ถ้าไม่ใช้ชุดนี้ให้ลบเลเยอร์');return false}
 P.off.push(pick62)})}

/* ---------- on the canvas ---------- */
const shown62=(c,leaves)=>{let len=Math.hypot(c.q[0]-c.p[0],c.q[1]-c.p[1])||1,u=(c.q[1]-c.p[1])/len*2,v=(c.p[0]-c.q[0])/len*2
 for(let t of [.5,.4,.6,.3,.7,.2,.8,.1,.9]){let m=mix62(c.p,c.q,t);if(idAt62(leaves,m[0]+u,m[1]+v)!==idAt62(leaves,m[0]-u,m[1]-v))return m}return null}
function handles62(l){                             // what can be pulled, in the layer's coordinates; the end points sit a little inside their line
 let P=l.panels,r=1/(z*l.s),{leaves,cuts}=walk62(P),list=[];cuts.forEach((c,i)=>{let mid=shown62(c,leaves);if(!mid)return;let len=Math.hypot(c.q[0]-c.p[0],c.q[1]-c.p[1]),t=Math.min(.25,(P.gap/2+20*r)/(len||1));list.push({cut:i,p:c.p,q:c.q,mid,ends:[mix62(c.p,c.q,t),mix62(c.p,c.q,1-t)]})})
 let {x,y,w,h}=P;return {list,edges:{t:[[x,y],[x+w,y]],b:[[x,y+h],[x+w,y+h]],l:[[x,y],[x,y+h]],r:[[x+w,y],[x+w,y+h]]},leaves,r}}
function hit62(l,x,y){
 let {list,edges,r,leaves}=handles62(l),to=p=>Math.hypot(p[0]-x,p[1]-y)/r,line=(p,q)=>{let dx=q[0]-p[0],dy=q[1]-p[1],t=Math.max(0,Math.min(1,((x-p[0])*dx+(y-p[1])*dy)/(dx*dx+dy*dy||1)));return to(mix62(p,q,t))},best=null,near=11
 for(let v of list)v.ends.forEach((p,end)=>{if(to(p)<near){near=to(p);best={cut:v.cut,end}}});if(best)return best
 near=Math.max(8,Math.min(24,l.panels.gap/2/r));for(let v of list){let far=line(v.p,v.q);if(far<near){near=far;best={cut:v.cut}}}if(best)return best
 near=9;for(let [edge,v] of Object.entries(edges)){let far=line(...v);if(far<near){near=far;best={edge}}}if(best)return best
 let id=idAt62(leaves,x,y);return id==null?null:{id}}
function startPanel(e,p){
 let l=panelLayer();if(!l)return say('เลือกชั้นที่แสดงอยู่และปลดล็อกก่อน')
 let q=local(l,p),hit=hit62(l,q.x,q.y);if(still62){clearTimeout(still62);still62=0;finish()}
 g={id:e.pointerId,x:e.offsetX,y:e.offsetY,panel:l,hit,from:q,work:l.panels,moved:false,shift:e.shiftKey};C.setPointerCapture(e.pointerId)}
function movePanel(e){
 if(!g.moved&&Math.hypot(e.offsetX-g.x,e.offsetY-g.y)<4||!g.hit||g.hit.id!=null)return
 g.moved=true;let l=g.panel,q=local(l,point(e)),dx=q.x-g.from.x,dy=q.y-g.from.y,P=g.work=structuredClone(l.panels)
 if(g.hit.edge)moveEdge62(P,g.hit.edge,'tb'.includes(g.hit.edge)?dy:dx);else moveCut62(P,g.hit.cut,g.hit.end,dx,dy,6/(z*l.s))
 shape62(P)
 schedule()}
function endPanel(e){
 movePanel(e);let v=g,l=v.panel;g=null
 if(v.moved){if(d.layers.includes(l))edit(()=>{l.panels=v.work;panelTiles(l)});return}
 let q=local(l,point(e)),id=idAt62(walk62(l.panels).leaves,q.x,q.y)
 if(id!=null&&pick62!=null&&id!==pick62&&(joining62||v.shift))return merge62(id)
 if(id==null){let j=findSet62(point(e));if(j>=0){n=j;pick62=null;refresh();return}}
 pick62=id??null;joining62=false;sync62();paint()}
function findSet62(p){return d.layers.findLastIndex(l=>{if(!l.panels||!l.visible||l.locked)return false;let q=local(l,p),{x,y,w,h}=l.panels;return q.x>=x&&q.y>=y&&q.x<=x+w&&q.y<=y+h})}
function tapFrame(e){                              // a click with the free frame draws nothing: it picks the set of panels under it
 if(tool!=='Frame'||!g||g.pan||Math.hypot(e.offsetX-g.sx,e.offsetY-g.sy)>=4)return false
 let v=g,p=point(e);g=null;undo.pop();redo=v.redo||[];let j=findSet62(p)
 if(j>=0){n=j;mode='';let l=L(),q=local(l,p);pick62=idAt62(walk62(l.panels).leaves,q.x,q.y)??null}
 refresh();return true}
function panelOver(){
 let l=g?.panel||panelLayer();if(!l)return
 let P=g?.panel?g.work:l.panels,r=1/(z*l.s),{list,edges}=handles62({...l,panels:P}),m=matrix(l),teal='#00a7a4',q=!g&&hover54&&local(l,hover54),hot=g?.panel?g.hit:q&&hit62(l,q.x,q.y)
 X.save();X.setTransform(z,0,0,z,ox,oy);X.transform(m.a,m.b,m.c,m.d,m.e,m.f)
 if(g?.moved){X.globalAlpha=l.alpha/100;stroke62(X,P);X.globalAlpha=1}
 for(let c of cells62(P,P.gap/2+P.line)){if(c.id===pick62){trace62(X,c.loops);X.globalAlpha=.16;X.fillStyle=teal;X.fill();X.globalAlpha=1}
  if(c.off||c.id===pick62){X.strokeStyle=teal;X.lineWidth=(c.off?1.5:2.5)*r;X.setLineDash(c.off?[6*r,5*r]:[]);for(let v of c.loops){trace62(X,[v]);X.stroke()}X.setLineDash([])}}
 let bar=(p,q,on)=>{X.strokeStyle=teal;X.lineWidth=(on?4:1.5)*r;X.beginPath();X.moveTo(...p);X.lineTo(...q);X.stroke()},dot=(p,big)=>{X.fillStyle='#ffffff';X.strokeStyle=teal;X.lineWidth=2*r;X.beginPath();X.arc(...p,big*r,0,7);X.fill();X.stroke()}
 for(let v of list){bar(v.p,v.q,hot?.cut===v.cut&&hot.end==null);v.ends.forEach((p,i)=>dot(p,hot?.cut===v.cut&&hot.end===i?8:5.5))}
 for(let [k,v] of Object.entries(edges)){if(hot?.edge===k)bar(...v,true);let c=mix62(...v,.5),s=5*r;X.fillStyle=teal;X.fillRect(c[0]-s,c[1]-s,s*2,s*2)}
 X.restore()}

/* ---------- a layer inside a panel ---------- */
function under62(p){                               // the panel at a point of the page, topmost set first
 for(let l of d.layers.toReversed())if(l.panels&&l.visible){let q=local(l,p),id=idAt62(walk62(l.panels).leaves,q.x,q.y);if(id!=null&&!l.panels.off.includes(id))return {l,id}}
 return null}
function stop62(){if(!into62)return;into62=over62=null;C.style.cursor=tool==='Move'?'move':'crosshair';row62();schedule()}
function row62(){
 let l=L(),at=l.inside,real=at&&d.layers.some(v=>v.panels?.key===at.set&&v.panels.cells?.[at.id]);$('panelRow').hidden=!!l.panels
 let a=$('intoPanel'),b=$('passPanel');a.textContent=into62?'ยกเลิก':real&&!at.free?'ย้ายไปช่องอื่น':'ใส่ในช่อง';a.classList.toggle('on',!!into62);a.disabled=l.locked
 a.title='กดแล้วคลิกช่องบนหน้า ส่วนที่ล้นช่องจะถูกซ่อน ไม่ถูกลบ';b.hidden=!real;b.disabled=l.locked;b.classList.toggle('on',!!at?.free);b.title=at?.free?'กดเพื่อให้อยู่ในช่องเหมือนเดิม':'ให้ภาพเลเยอร์นี้ล้นออกนอกช่องได้'}
on('intoPanel',()=>{if(into62)return stop62();if(busyAI||g||!d||L().locked)return
 if(!d.layers.some(l=>l.panels&&l.visible))return say('ยังไม่มีช่องบนหน้า วางแม่แบบจากเครื่องมือกรอบช่องก่อน')
 into62=L().id;C.style.cursor='pointer';row62();paint();say('คลิกช่องที่จะใส่ '+L().name+' • Esc เพื่อยกเลิก')})
on('passPanel',()=>{if(busyAI||g||!L().inside)return;let free=!L().inside.free;edit(()=>{L().inside.free=free});say(free?'เลเยอร์นี้ทะลุช่องได้แล้ว':'เลเยอร์นี้กลับมาอยู่ในช่องแล้ว')})
C.addEventListener('pointerdown',e=>{
 if(!into62||e.button||space)return;e.stopImmediatePropagation();e.preventDefault();if(busyAI||g)return
 let at=under62(point(e)),l=L();if(!at)return say('ตรงนี้ไม่มีช่อง คลิกในช่อง หรือกด Esc เพื่อยกเลิก')
 stop62();edit(()=>{if(!at.l.panels.cells)shape62(at.l.panels);l.inside={set:at.l.panels.key,id:at.id}});say('ใส่ในช่องแล้ว • ส่วนที่ล้นถูกซ่อน ไม่ถูกลบ')},true)
C.addEventListener('pointermove',e=>{if(into62&&!g){over62=point(e);schedule()}},true)
window.addEventListener('keydown',e=>{if(into62&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop62();say('ยกเลิกแล้ว')}},true)
function intoOver(){                               // while a panel is being chosen: all of them outlined, the one under the pointer filled
 let hot=over62&&under62(over62);X.save()
 for(let l of d.layers)if(l.panels&&l.visible){let m=matrix(l);X.setTransform(z,0,0,z,ox,oy);X.transform(m.a,m.b,m.c,m.d,m.e,m.f);X.strokeStyle=X.fillStyle='#00a7a4';X.lineWidth=2.5/(z*l.s)
  for(let c of cells62(l.panels))if(!c.off){trace62(X,c.loops);X.stroke();if(hot?.l===l&&hot.id===c.id){X.globalAlpha=.22;X.fill();X.globalAlpha=1}}}
 X.restore()}

{let show=paint;paint=function(){let l=g?.moved&&g.panel;if(l){let P=l.panels;l.visible=false;l.panels=g.work;try{show()}finally{l.visible=true;l.panels=P}}else show();if(d){panelOver();if(into62)intoOver()}}
 let sync=sync55;sync55=function(){stop62();sync();box62.hidden=tool!=='Frame';if(d)sync62()}
 let list=refresh;refresh=function(){if(into62&&into62!==L().id)stop62();list();sync62();row62()}}
