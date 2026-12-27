/* INKFRAME letters: words and speech balloons that can be changed later.
   A layer with "text" keeps the words and their look; "text.box" is the balloon around them (the drawn line, its kind, its tail).
   The tiles of the layer are a picture made from that, with 0,0 of the layer in the middle. Everything else in INKFRAME only sees the picture. */
const text0={content:'',font:'Leelawadee UI',size:32,weight:400,italic:false,under:false,strike:false,align:'center',vertical:false,leading:100,track:0,wide:100,tall:100,slant:0,
 color:'#000000',fill:'solid',color2:'#ffffff',tone:6,edge:0,edgeColor:'#ffffff',edge2:0,edge2Color:'#000000',glow:0,glowColor:'#ffffff',
 shade:0,shadeAngle:45,shadeBlur:0,shadeColor:'#000000',shadeAlpha:100,warp:'',bend:30,wrap:true,fit:'shrink',pad:14,dx:0,dy:0,box:null}
const box0={kind:'round',pts:[],tail:null,tailKind:'point',tailWide:24,bend:15,smooth:70,count:30,depth:50,line:4,style:'solid',vary:0,lineColor:'#000000',fill:'#ffffff',alpha:100,corner:14,seed:1}
const kinds61={round:{name:'วงรี',set:{smooth:70}},free:{name:'ตามที่วาด',set:{smooth:15}},cloud:{name:'เมฆ',set:{smooth:60,count:30,depth:50}},soft:{name:'โค้งนุ่ม',set:{smooth:60,count:10,depth:50}},
 spike:{name:'หยัก ตะโกน',set:{smooth:70,count:30,depth:50}},wave:{name:'สั่น',set:{smooth:60,count:60,depth:40}},rect:{name:'สี่เหลี่ยม',set:{corner:0}},pill:{name:'เหลี่ยมมน',set:{corner:24}},
 flash:{name:'เส้นระเบิด',set:{smooth:70,count:50,depth:40}},glow:{name:'ฟุ้งขาว',set:{smooth:60,depth:40}}}
const TAU=Math.PI*2
const memo61=(key,v)=>{if(v===undefined){try{return JSON.parse(localStorage.getItem(key))||null}catch{return null}}localStorage.setItem(key,JSON.stringify(v))}
function fullText(t){let hex=c=>({black:'#000000',white:'#ffffff'})[c]||c,out={...text0,...t}
 if(t.bold!==undefined&&t.weight===undefined)out.weight=t.bold?700:400     // words made with the first version
 delete out.bold;out.color=hex(out.color);if(t.edge&&!t.edgeColor)out.edgeColor=out.color==='#ffffff'?'#000000':'#ffffff'
 out.box=t.box?{...box0,...structuredClone(t.box)}:null;if(t.at)out.at=[...t.at];if(t.more)out.more=t.more.map(fullText);if(t.spans?.length)out.spans=t.spans.map(v=>({...v}));else delete out.spans;return out}
const tenth=v=>Math.round(v*10)/10
function scaleText(t,k){if(k===1)return t
 for(let v of ['size','edge','edge2','glow','shade','shadeBlur','dx','dy','tone'])t[v]=tenth(t[v]*k)
 let b=t.box;if(b){b.pts=b.pts.map(p=>p.map(v=>tenth(v*k)));if(b.tail)b.tail=b.tail.map(v=>tenth(v*k));b.line=tenth(b.line*k)}
 if(t.at)t.at=t.at.map(v=>tenth(v*k));t.more?.forEach(v=>scaleText(v,k));return t}

/* ---------- the drawn line made clean ---------- */
const dice=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
function evenly(pts,count){                     // the same number of steps around a closed line
 let at=[0],N=pts.length;for(let i=0;i<N;i++){let a=pts[i],b=pts[(i+1)%N];at.push(at[i]+Math.hypot(b[0]-a[0],b[1]-a[1]))}
 let out=[],j=0;for(let k=0;k<count;k++){let s=at[N]*k/count;while(j<N-1&&at[j+1]<s)j++
  let a=pts[j],b=pts[(j+1)%N],f=(s-at[j])/(at[j+1]-at[j]||1);out.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f])}
 return out}
function area61(pts){let a=0,x=0,y=0;pts.forEach((p,i)=>{let q=pts[(i+1)%pts.length],c=p[0]*q[1]-q[0]*p[1];a+=c;x+=(p[0]+q[0])*c;y+=(p[1]+q[1])*c});return {a:a/2,x:x/(3*a||1),y:y/(3*a||1)}}
function reach(pts){let x=Infinity,y=x,r=-x,b=-x;for(let p of pts){x=Math.min(x,p[0]);y=Math.min(y,p[1]);r=Math.max(r,p[0]);b=Math.max(b,p[1])}return {x,y,r,b,w:r-x,h:b-y,size:Math.sqrt((r-x)*(b-y))}}
const turned=pts=>area61(pts).a<0?pts.slice().reverse():pts
function wavesOf(pts,k){let re=0,im=0,N=pts.length;pts.forEach(([x,y],j)=>{let a=-TAU*k*j/N,c=Math.cos(a),s=Math.sin(a);re+=x*c-y*s;im+=x*s+y*c});return [re/N,im/N]}
function rounder(pts,smooth,count){              // keeps the big shape of the hand and drops the shaking: 100 = a perfect oval
 let P=evenly(pts,240),c=.1+6*(smooth/100)**2,terms=[]
 for(let k=-16;k<=16;k++){let w=Math.abs(k)<2?1:Math.exp(-c*(Math.abs(k)-1)**1.2);if(w>.002){let [re,im]=wavesOf(P,k);terms.push([k,re*w,im*w])}}
 return Array.from({length:count},(_,j)=>{let x=0,y=0;for(let [k,re,im] of terms){let a=TAU*k*j/count,c=Math.cos(a),s=Math.sin(a);x+=re*c-im*s;y+=re*s+im*c}return [x,y]})}
function findTail(P){                            // a long way around with a narrow neck is a tail
 let N=P.length,gap=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]),at=i=>P[(i%N+N)%N],step=P.reduce((s,p,i)=>s+gap(p,at(i+1)),0)/N,whole=area61(P).a,necks=[]
 for(let i=0;i<N;i++){let best=null;for(let h=4;h<=N*.2;h++){let neck=gap(at(i-h),at(i+h)),way=2*h*step,score=way-2*neck;if(neck<way*.52&&neck<.5*Math.sqrt(whole)&&(!best||score>best.score))best={i,h,score}}
  if(best)necks.push(best)}
 necks.sort((a,b)=>b.score-a.score);let v=necks[0];if(!v||v.score<Math.sqrt(whole)*.06)return null
 let apart=w=>{let k=Math.abs(w.i-v.i);return Math.min(k,N-k)>v.h+w.h}
 if(necks.some(w=>w.score>v.score*.5&&apart(w)))return null                // many points: a zigzag drawn by hand
 let rest=Array.from({length:N-2*v.h+1},(_,k)=>at(v.i+v.h+k)),left=area61(rest).a;if(left>=whole||left<whole*.7)return null
 let a=at(v.i-v.h),b=at(v.i+v.h),mid=[(a[0]+b[0])/2,(a[1]+b[1])/2],tip=mid;for(let k=-v.h;k<=v.h;k++)if(gap(at(v.i+k),mid)>gap(tip,mid))tip=at(v.i+k)
 return {tip,rest}}

/* ---------- balloon ---------- */
const edge61={rect:1,pill:1}
function baseLine(b){
 let R=reach(b.pts),count=Math.round(Math.max(400,Math.min(2000,(R.w+R.h))))
 if(!edge61[b.kind])return evenly(rounder(turned(b.pts),b.smooth,count),count)
 let c=Math.min(R.w,R.h)*Math.min(50,b.corner)/100,out=[]
 if(!c)out=[[R.x,R.y],[R.r,R.y],[R.r,R.b],[R.x,R.b]]
 else for(let [x,y,a] of [[R.r-c,R.y+c,-1],[R.r-c,R.b-c,0],[R.x+c,R.b-c,1],[R.x+c,R.y+c,2]])for(let i=0;i<=16;i++){let v=(a+i/16)*Math.PI/2;out.push([x+c*Math.cos(v),y+c*Math.sin(v)])}
 return out.flatMap((p,i)=>{let q=out[(i+1)%out.length],m=Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])/6)||1;return Array.from({length:m},(_,k)=>[p[0]+(q[0]-p[0])*k/m,p[1]+(q[1]-p[1])*k/m])})}
function normals(P){return P.map((p,i)=>{let a=P[(i+P.length-1)%P.length],b=P[(i+1)%P.length],x=b[1]-a[1],y=a[0]-b[0],l=Math.hypot(x,y)||1;return [x/l,y/l]})}
function outline61(b){
 let P=baseLine(b);if(!['cloud','soft','spike','wave'].includes(b.kind))return P
 let N=P.length,V=normals(P),size=reach(P).size,total=0;P.forEach((p,i)=>{let q=P[(i+1)%N];total+=Math.hypot(q[0]-p[0],q[1]-p[1])})
 let rnd=dice(b.seed),n=Math.round(4+b.count*.36),chord=total/n,d=b.depth/100,jit={cloud:.7,soft:.5,spike:.6,wave:0}[b.kind]
 let high={cloud:chord*.7*d,soft:chord*.34*d,spike:size*.42*d,wave:chord*.4*d}[b.kind],parts=Array.from({length:n},()=>1+(rnd()-.5)*jit),sum=parts.reduce((a,v)=>a+v),tips=parts.map(()=>.65+rnd()*.7),out=[],s=0
 let at=(f,v)=>{let j=((f%1)+1)%1*N,i=Math.floor(j)%N,k=(i+1)%N;j-=Math.floor(j);let o=(v-.5)*high;return [P[i][0]+(P[k][0]-P[i][0])*j+V[i][0]*o,P[i][1]+(P[k][1]-P[i][1])*j+V[i][1]*o]}
 parts.forEach((p,i)=>{let len=p/sum,m=Math.max(12,Math.min(60,Math.ceil(chord/3)))
  for(let j=0;j<m;j++){let q=j/m,u=q,v
   if(b.kind==='cloud'){u=(1-Math.cos(Math.PI*q))/2;v=Math.sin(Math.PI*q)}
   else if(b.kind==='soft')v=4*u*(1-u)
   else if(b.kind==='wave')v=.5+.5*Math.sin(TAU*u)
   else v=(u<.5?tips[i]:tips[(i+1)%n])*Math.abs(2*u-1)**1.7
   out.push(at(s+u*len,v))}
  s+=len})
 return out}
function edgeTo(out,x,y){let best=-2,r=0,l=Math.hypot(x,y)||1;for(let p of out){let h=Math.hypot(...p)||1,c=(p[0]*x+p[1]*y)/h/l;if(c>best){best=c;r=h}}return r}
function tails(b,out){
 if(!b.tail||b.tailKind==='none')return []
 let [tx,ty]=b.tail,far=Math.hypot(tx,ty),root=edgeTo(out,tx,ty);if(far<=root+2)return []
 let dx=tx/far,dy=ty/far,size=reach(out).size,at=(a,s)=>[dx*a-dy*s,dy*a+dx*s]
 if(b.tailKind==='dots')return [[.2,.085],[.55,.055],[.9,.032]].map(([f,r])=>{let c=at(root+(far-root)*f,0);r*=size*b.tailWide/24;return Array.from({length:40},(_,i)=>[c[0]+r*1.15*Math.cos(i*TAU/40),c[1]+r*Math.sin(i*TAU/40)])})
 let half=size*b.tailWide/200,start=Math.max(0,root-half*(edge61[b.kind]?1.7:.9)-size*.04),mid=(root+far)/2,side=(far-root)*b.bend/100,pts=[]
 let bow=(a,c,e)=>{for(let i=0;i<=24;i++){let t=i/24,u=1-t;pts.push([u*u*a[0]+2*u*t*c[0]+t*t*e[0],u*u*a[1]+2*u*t*c[1]+t*t*e[1]])}}
 bow(at(start,half),at(mid,half*.35+side),b.tail);bow(b.tail,at(mid,-half*.35+side),at(start,-half))
 return [turned(pts)]}
const blur61=b=>reach(b.pts).size*(.015+b.depth/100*.1)
function boxRoom(b,out,tail){let R=reach([...out,...tail.flat()]),m=b.kind==='glow'?blur61(b)*3:b.kind==='flash'?R.size*(.12+b.depth/100*.6)+b.line:b.line*(b.style==='double'?4:b.kind==='spike'||b.kind==='rect'?6:1.6)+2;return {x:R.x-m,y:R.y-m,r:R.r+m,b:R.b+m}}
function drawBoxes(x,list){                      // on an empty canvas: all lines first, then the inside of every part is cut out and filled, so joined balloons and tails are one shape
 let trace=(p,part)=>{part.forEach((q,i)=>i?p.lineTo(...q):p.moveTo(...q));p.closePath()},clear=f=>{x.globalCompositeOperation='destination-out';f();x.globalCompositeOperation='source-over'}
 for(let v of list){v.whole=new Path2D();for(let part of [v.out,...v.tail])trace(v.whole,part)}
 let fill=(b,path)=>{if(b.alpha){x.globalAlpha=b.alpha/100;x.fillStyle=b.fill;x.fill(path);x.globalAlpha=1}},hard=list.filter(v=>v.b.kind!=='glow')
 for(let {b,whole} of list)if(b.kind==='glow'){x.save();x.filter='blur('+blur61(b)+'px)';fill(b,whole);fill(b,whole);x.restore()}
 for(let {b,out,tail,whole} of hard){let w=b.line,ink=(width,color)=>{x.strokeStyle=color;x.lineWidth=width*2;x.stroke(whole)}
  if(b.kind==='flash'||b.style==='none'||!w)continue
  x.save();x.lineJoin=b.kind==='spike'||b.kind==='rect'?'miter':'round';x.miterLimit=6
  if(b.style==='dash')x.setLineDash([w*3.5,w*2.5])
  if(b.style==='double'){ink(w*3.4,b.lineColor);clear(()=>ink(w*2.3,'#000'));if(b.alpha){x.globalAlpha=b.alpha/100;ink(w*2.3,b.fill);x.globalAlpha=1}}
  if(b.vary&&b.style==='solid'&&!edge61[b.kind]){x.lineCap='round';x.strokeStyle=b.lineColor
   let line=(pts,f)=>pts.forEach((p,i)=>{let q=pts[(i+1)%pts.length];x.lineWidth=2*w*f(i/pts.length);x.beginPath();x.moveTo(...p);x.lineTo(...q);x.stroke()})
   line(out,f=>Math.max(.15,1+b.vary/100*(.75*Math.sin(TAU*f+b.seed)+.25*Math.sin(TAU*3*f))));for(let part of tail)line(part,()=>1)}
  else ink(w,b.lineColor)
  x.restore()}
 clear(()=>{x.fillStyle='#000';for(let v of hard)x.fill(v.whole)})
 let same=new Map();for(let {b,whole} of hard){let k=b.fill+b.alpha;if(!same.has(k))same.set(k,{b,path:new Path2D()});same.get(k).path.addPath(whole)}
 for(let v of same.values())fill(v.b,v.path)
 for(let {b,out} of hard)if(b.kind==='flash'){let V=normals(out),rnd=dice(b.seed),n=Math.round(50+b.count*3),size=reach(out).size;x.save()
  for(let o of hard)if(o.out!==out)for(let part of [o.out,...o.tail]){let hole=new Path2D();hole.rect(-1e5,-1e5,2e5,2e5);trace(hole,part);x.clip(hole,'evenodd')}   // no needles inside the balloons it is joined to
  x.fillStyle=b.lineColor;x.beginPath()
  for(let i=0;i<n;i++){let j=Math.floor((i+rnd()*.9)/n*out.length)%out.length,[px,py]=out[j],[nx,ny]=V[j],a=-size*.05*rnd(),e=size*(.08+.55*b.depth/100)*(.35+.65*rnd()),h=Math.max(.5,(b.line||1)*(.2+.4*rnd())),c=a+(e-a)*.35
   x.moveTo(px+nx*a,py+ny*a);x.lineTo(px+nx*c-ny*h,py+ny*c+nx*h);x.lineTo(px+nx*e,py+ny*e);x.lineTo(px+nx*c+ny*h,py+ny*c-nx*h);x.closePath()}
  x.fill();x.restore()}}
const drawBox=(x,b,out,tail)=>drawBoxes(x,[{b,out,tail}])

/* ---------- joined balloons: text.more holds the others, each with its own words; "at" is the place of its middle in the layer ---------- */
const partsOf=t=>[t,...(t.more||[])],atOf=t=>t.at||[0,0],shift=(pts,[x,y])=>pts.map(p=>[p[0]+x,p[1]+y])
const test61=ctx(canvas(1,1)),inside=(P,Q)=>{let path=new Path2D();Q.forEach((q,i)=>i?path.lineTo(...q):path.moveTo(...q));let k=Math.ceil(P.length/500);return P.filter((p,i)=>i%k===0&&test61.isPointInPath(path,...p))}
const within=(P,Q)=>inside(P,Q).length/Math.ceil(P.length/Math.ceil(P.length/500))
const meets=(P,Q,much=0)=>within(P,Q)>much||within(Q,P)>much
function nearest(P,Q){let best={gap:Infinity},a=Math.ceil(P.length/160),b=Math.ceil(Q.length/160);for(let i=0;i<P.length;i+=a)for(let j=0;j<Q.length;j+=b){let gap=Math.hypot(P[i][0]-Q[j][0],P[i][1]-Q[j][1]);if(gap<best.gap)best={gap,p:P[i],q:Q[j]}}return best}
function bridge(P,Q){                            // balloons that do not touch, or hardly, get a neck between them
 let {gap,p,q}=nearest(P,Q),size=Math.min(reach(P).size,reach(Q).size),h=size*.1,deep=size*.14,u=[(q[0]-p[0])/(gap||1),(q[1]-p[1])/(gap||1)],both=[...inside(P,Q),...inside(Q,P)]
 if(both.length||gap<1){let a=area61(P),b=area61(Q),l=Math.hypot(b.x-a.x,b.y-a.y)||1;if(both.length)p=[0,1].map(i=>both.reduce((v,q)=>v+q[i],0)/both.length);u=[(b.x-a.x)/l,(b.y-a.y)/l];gap=0}
 let at=(a,s)=>[p[0]+u[0]*a-u[1]*s,p[1]+u[1]*a+u[0]*s],pts=[]
 for(let side of [1,-1])for(let i=0;i<=20;i++){let f=side>0?i/20:1-i/20;pts.push(at(-deep+(gap+2*deep)*f,side*h*(.55+1.1*(2*f-1)**2)))}
 return turned(pts)}
function shapes61(parts){let done=[]
 for(let t of parts){let b=t.box?.pts.length?t.box:null;if(!b){done.push(null);continue}
  let raw=outline61(b),out=shift(raw,atOf(t)),tail=tails(b,raw).map(v=>shift(v,atOf(t))),others=done.filter(v=>v&&v.b.kind!=='glow'&&v.b.kind!=='flash')
  if(others.length&&b.kind!=='glow'&&b.kind!=='flash'&&!others.some(v=>meets(out,v.out,b.kind==='spike'||v.b.kind==='spike'?0:.07)))tail.push(bridge(others.reduce((a,v)=>nearest(v.out,out).gap<nearest(a.out,out).gap?v:a).out,out))
  done.push({b,out,tail})}
 return done}

/* ---------- words ---------- */
const cutter=new Intl.Segmenter('th',{granularity:'word'}),letters61=new Intl.Segmenter('th',{granularity:'grapheme'})
const fontOf=(t,size)=>(t.italic?'italic ':'')+t.weight+' '+size+'px "'+t.font.replace(/["\\]/g,'')+'","Leelawadee UI",Tahoma,sans-serif'
function pieces(s){let out=[],open=''          // words that may go to the next line; marks stay with their word
 for(let {segment:v} of cutter.segment(s)){if(/^[(\[“‘"'「『]+$/.test(v)&&!/\S$/.test(out.at(-1)||'')){open+=v;continue}
  if(out.length&&!open&&/^[\sๆฯ!?.,…:;)\]”’"'」』~\-–—]+$/.test(v))out[out.length-1]+=v;else{out.push(open+v);open=''}}
 if(open)out.push(open);return out.length?out:['']}
/* Some words of a text can look different: text.spans = [{a,b,...}], places in "content" (b is not in it), in order, never over each other,
   with only what is different: font, weight, italic, under, strike, color, and scale (% of the size of the text, so fitting in a balloon still works).
   A text without spans goes the old way everywhere below. */
const spanKeys=['font','weight','italic','under','strike','color'],lookAt=(t,v)=>v?{...t,...v}:t,scaleAt=v=>(v?.scale||100)/100
function runsOf(t,s,from){let out=[],i=from,end=from+s.length
 for(let v of t.spans){if(v.b<=i||v.a>=end)continue;if(v.a>i)out.push([s.slice(i-from,v.a-from),null]);let a=Math.max(i,v.a),b=Math.min(v.b,end);out.push([s.slice(a-from,b-from),v]);i=b}
 if(i<end||!out.length)out.push([s.slice(i-from),null]);return out}
function snap61(s,a,b){let A=a,B=b;for(let v of letters61.segment(s)){let e=v.index+v.segment.length;if(v.index<=a&&a<e)A=v.index;if(v.index<b&&b<=e)B=e}return [A,B]}
function setSpans(t,list){let out=[],n=t.content.length,last=0
 for(let {a,b,...v} of list){if(a>=n)continue;[a,b]=snap61(t.content,a,Math.min(b,n));a=Math.max(a,last);if(a>=b||!Object.keys(v).length)continue;last=b;let p=out.at(-1);if(p&&p.b===a&&JSON.stringify({...p,a:0,b:0})===JSON.stringify({a:0,b:0,...v}))p.b=b;else out.push({a,b,...v})}
 if(out.length)t.spans=out;else delete t.spans}
function paintSpan(t,a,b,change){                // change(look) gives the new look of what is there between a and b
 let old=t.spans||[],cuts=[...new Set([a,b,...old.flatMap(v=>[v.a,v.b])])].sort((x,y)=>x-y),out=[]
 for(let i=0;i<cuts.length-1;i++){let [x,y]=[cuts[i],cuts[i+1]],{a:_,b:__,...v}=old.find(v=>v.a<=x&&v.b>=y)||{};if(x>=a&&y<=b)v=change(v)
  let look={};for(let k of ['scale',...spanKeys])if(v[k]!==undefined&&v[k]!==(k==='scale'?100:t[k]))look[k]=v[k];out.push({a:x,b:y,...look})}
 setSpans(t,out)}
function retype(t,now,caret){                    // the words were changed by hand: the looks stay on their words
 let was=t.content,tail=now.slice(caret),same=was.endsWith(tail)?tail.length:0;t.content=now;if(!t.spans)return
 if(!same&&tail)while(same<Math.min(was.length,now.length)&&was.at(-1-same)===now.at(-1-same))same++
 let pre=0,most=Math.min(was.length,now.length)-same;while(pre<most&&was[pre]===now[pre])pre++
 let end=was.length-same,add=now.length-same-pre,by=now.length-was.length,typed=now.slice(pre,pre+add),glue=pre===end&&/^\S/.test(typed)&&/\S/.test(now[pre-1]||'')
 setSpans(t,t.spans.map(v=>({...v,a:v.a<pre||v.a===pre&&end>pre?v.a:v.a>=end?v.a+by:pre+add,b:v.b<pre?v.b:v.b===pre?pre+(glue?add:0):v.b>=end?v.b+by:pre})))}
function layout61(t){
 let m=ctx(canvas(1,1));m.font=fontOf(t,100);m.letterSpacing=t.track/10+'px'
 let f=m.measureText('ก'),up=f.fontBoundingBoxAscent/100,nat=up+f.fontBoundingBoxDescent/100,step=nat*t.leading/100,sx=t.wide/100,sy=t.tall/100,cache=new Map(),wide=s=>{s=s.trimEnd();if(!cache.has(s))cache.set(s,m.measureText(s).width/100);return cache.get(s)}
 let paras=t.content.split('\n'),b=t.box,size=t.size
 if(t.vertical){if(t.spans)return upright61(t,m,paras,nat,up)
  let rows=paras.map(s=>[...letters61.segment(s)].map(v=>v.segment)),cell=nat*.9*(1+t.track/1000),col=1.25*t.leading/100,W=rows.length*col,H=Math.max(...rows.map(r=>r.length))*cell
  if(b&&t.fit!=='free'){let R=reach(b.pts),q=(edge61[b.kind]?.94:.72)*(1-t.pad/100),best=Math.min(R.w*q/(W*sx||1),R.h*q/(H*sy||1));size=t.fit==='full'?best:Math.min(size,best)}
  size=Math.max(3,size);return {rows,size,cell:cell*size,col:col*size,up:up*size,W:W*size,H:H*size}}
 let place=0,starts=paras.map(s=>{let a=place;place+=s.length+1;return a}),known=new Map()
 let rich=(s,from)=>{s=s.trimEnd();let key=from+':'+s.length;if(known.has(key))return known.get(key)   // one line with more than one look, for size 1
  let w=0,top=0,low=0,runs=runsOf(t,s,from).map(([s,v])=>{let look=lookAt(t,v),k=scaleAt(v);m.font=fontOf(look,100);let f=m.measureText('ก'),r={s,look,own:v?.color,k,x:w,w:m.measureText(s).width/100*k};w+=r.w;top=Math.max(top,f.fontBoundingBoxAscent/100*k);low=Math.max(low,f.fontBoundingBoxDescent/100*k);return r})
  let line={runs,w,up:top,nat:top+low,step:(top+low)*t.leading/100};known.set(key,line);return line}
 let far=(s,from)=>t.spans?rich(s,from).w:wide(s)
 let lines=paras,froms=starts
 if(b){let R=reach(b.pts),q=(1-t.pad/100)*(b.kind==='spike'?.88:1),hw=R.w/2*q,hh=R.h/2*q,flat=edge61[b.kind],parts=paras.map((s,i)=>{let at=starts[i];return (t.wrap?pieces(s):[s]).map(s=>{let v={s,at};at+=s.length;return v})})
  let pour=size=>{let last=null
   for(let rows=paras.length;rows<=80;rows++){
    let high=rows*step*size*sy;if(high>hh*2*(flat?1:.98)&&last)break
    let tall=null,out,from,ok
    for(let turn=0;turn<5;turn++){               // lines with larger words are higher: pour again until the heights are right
     let limit=i=>{if(flat)return hw*2;let y=tall?Math.max(Math.abs(tall.at[Math.min(i,rows)]-tall.all/2),Math.abs(tall.at[Math.min(i+1,rows)]-tall.all/2))*size*sy*.86:Math.max(Math.abs(i-rows/2),Math.abs(i+1-rows/2))*step*size*sy*.86;return y<hh?2*hw*Math.sqrt(1-(y/hh)**2):0}
     let fits=(s,at,i)=>far(s,at)*size*sx<=limit(i);out=[];from=[];ok=(tall?tall.all*size*sy:high)<=hh*2
     for(let list of parts){let line='',at=list[0].at,done=()=>{if(!fits(line,at,out.length))ok=false;out.push(line);from.push(at)}
      for(let p of list){if(!line){line=p.s;at=p.at}else if(fits(line+p.s,at,out.length))line+=p.s;else{done();line=p.s.trimStart();at=p.at+p.s.length-line.length}}
      done()}
     if(out.length>rows)ok=false
     if(!t.spans||out.length>rows)break
     let had=tall?tall.each:Array(rows).fill(step),each=had.map((v,i)=>i<out.length?Math.max(v,rich(out[i],from[i]).step):v);if(each.every((v,i)=>v<=had[i]+1e-9))break
     let at=[0];for(let v of each)at.push(at.at(-1)+v);tall={each,at,all:at.at(-1)};if(turn===4)ok=false}
    if(ok)return {out,from,ok};if(!last||out.length<=rows&&!last.near)last={out,from,ok,near:out.length<=rows}}
   return last}
  let got=pour(size)
  if(t.fit==='full'||t.fit==='shrink'&&!got.ok){let low=3,top=t.fit==='full'?hh*2:size;for(let i=0;i<12;i++){let mid=(low+top)/2;if(pour(mid).ok)low=mid;else top=mid}size=low;got=pour(size)}
  lines=got.out;froms=got.from}
 if(t.spans){let rows=lines.map((s,i)=>rich(s,froms[i])),y=0,tops=rows.map(r=>{let v=y;y+=r.step;return v*size});return {rich:rows,tops,size,big:size*Math.max(1,...t.spans.map(scaleAt)),W:Math.max(...rows.map(r=>r.w))*size,H:y*size}}
 lines=lines.map(s=>s.trimEnd());let widths=lines.map(s=>wide(s)*size)
 return {lines,widths,size,step:step*size,nat:nat*size,up:up*size,W:Math.max(...widths),H:lines.length*step*size}}
function upright61(t,m,paras,nat,up){            // from top to bottom, with more than one look
 let from=0,b=t.box,size=t.size,gap=.9*(1+t.track/1000),rows=paras.map(s=>{let y=0,k=0,row=[...letters61.segment(s)].map(c=>{let i=from+c.index,v=t.spans.find(v=>v.a<=i&&i<v.b),look=lookAt(t,v),q=scaleAt(v),n=nat,u=up;if(v){m.font=fontOf(look,100);let f=m.measureText('ก');u=f.fontBoundingBoxAscent/100;n=u+f.fontBoundingBoxDescent/100}
   let r={s:c.segment,look,own:v?.color,k:q,y,up:u*q};y+=n*gap*q;k=Math.max(k,q);return r});from+=s.length+1;return {row,high:y,col:1.25*t.leading/100*(k||1)}}),W=rows.reduce((s,r)=>s+r.col,0),H=Math.max(...rows.map(r=>r.high))
 if(b&&t.fit!=='free'){let R=reach(b.pts),q=(edge61[b.kind]?.94:.72)*(1-t.pad/100),best=Math.min(R.w*q/(W*t.wide/100||1),R.h*q/(H*t.tall/100||1));size=t.fit==='full'?best:Math.min(size,best)}
 size=Math.max(3,size);return {upright:rows,size,big:size*Math.max(1,...t.spans.map(scaleAt)),W:W*size,H:H*size}}
function mixed(x,t,a,kind,own){                  // glyphs() for a text with spans; own: words with their own color get it now
 let S=a.size,base=x.fillStyle,use=r=>{x.font=fontOf(r.look,S*r.k);x.letterSpacing=(a.upright?0:t.track/1000*S*r.k)+'px';x.fillStyle=own&&r.own||base}
 if(a.upright){x.textAlign='center';let right=a.W/2;for(let {row,high,col} of a.upright){let cx=right-col*S/2,y=t.align==='left'?-a.H/2:t.align==='right'?a.H/2-high*S:-high*S/2;right-=col*S;for(let r of row){use(r);x[kind+'Text'](r.s,cx,y+r.y*S+r.up*S*.95)}}}
 else{x.textAlign='left';a.rich.forEach((line,i)=>{let y=-a.H/2+a.tops[i]+((line.step-line.nat)/2+line.up)*S,w=line.w*S,left=t.align==='left'?-a.W/2:t.align==='right'?a.W/2-w:-w/2
  for(let r of line.runs){use(r);let u=left+r.x*S,v=r.w*S,h=S*r.k;x[kind+'Text'](r.s,u,y);if(v){if(r.look.under)x[kind+'Rect'](u,y+h*.13,v,h*.06);if(r.look.strike)x[kind+'Rect'](u,y-h*.3,v,h*.06)}}})}
 x.fillStyle=base}
function glyphs(x,t,a,kind,own){
 if(t.spans)return mixed(x,t,a,kind,own)
 if(a.rows){x.textAlign='center';a.rows.forEach((row,i)=>{let cx=a.W/2-(i+.5)*a.col,high=row.length*a.cell,y=t.align==='left'?-a.H/2:t.align==='right'?a.H/2-high:-high/2;row.forEach((c,j)=>x[kind+'Text'](c,cx,y+j*a.cell+a.up*.95))});return}
 x.textAlign=t.align;let at=t.align==='left'?-a.W/2:t.align==='right'?a.W/2:0
 a.lines.forEach((s,i)=>{let y=-a.H/2+i*a.step+(a.step-a.nat)/2+a.up,w=a.widths[i],left=t.align==='left'?at:t.align==='right'?at-w:-w/2
  x[kind+'Text'](s,at,y);if(w){if(t.under)x[kind+'Rect'](left,y+a.size*.13,w,a.size*.06);if(t.strike)x[kind+'Rect'](left,y-a.size*.3,w,a.size*.06)}})}
const tooBig=(w,h)=>Math.max(w,h)>14000||w*h>36e6
function bent(c,kind,v){                         // the picture of the words, one thin column after the other
 let w=c.width,h=c.height,arc=kind==='arc'?v*2.6:0,R=arc?w/arc:0,W=Math.ceil(w+h*(arc?2:.2)),H=Math.ceil(kind==='arc'?h*2+Math.abs(R*(1-Math.cos(arc/2)))*2:kind==='rise'?h+w*.6*Math.abs(v):h*(kind==='wave'?1+Math.abs(v):2.3))
 if(tooBig(W,H))return null
 let out=canvas(W,H),x=ctx(out)
 for(let i=0;i<w;i++){let f=i/w-.5,X=i-w/2,Y=0,turn=0,s=1
  if(arc){let a=f*arc;X=R*Math.sin(a);Y=R*(1-Math.cos(a))-R*(1-Math.cos(arc/2))/2;turn=a}
  if(kind==='wave')Y=Math.sin(f*TAU)*h*.45*v
  if(kind==='rise')Y=-f*w*.6*v
  if(kind==='bulge')s=Math.max(.15,1+v*(1.2*Math.cos(Math.PI*f)-.2))
  if(kind==='grow')s=Math.max(.15,1+f*2*v)
  x.setTransform(1,0,0,1,W/2+X,H/2+Y);if(turn)x.rotate(turn);x.drawImage(c,i,0,1,h,0,-h*s/2,1.7,h*s)}
 return out}
function wordPic(t){                             // {c: canvas, q: its pixels for one pixel of the page}, middle = middle of the words
 let a=layout61(t),out=t.edge+t.edge2,reach=t.shade+t.shadeBlur*2,sx=t.wide/100,sy=t.tall/100,lean=Math.tan(-t.slant*Math.PI/180)
 let room=(a.big||a.size)*.45,w=a.W*sx+Math.abs(lean)*a.H*sy+(out+t.glow*2.5+reach+room)*2+4,h=a.H*sy+(out+t.glow*2.5+reach+room)*2+4,q=t.warp&&t.bend&&w*h<4e6?2:1
 w=Math.ceil(w*q);h=Math.ceil(h*q);if(tooBig(w,h))return null
 let body=canvas(w,h),x=ctx(body);x.setTransform(q,0,0,q,w/2,h/2);x.transform(1,0,lean,1,0,0);x.scale(sx,sy);x.font=fontOf(t,a.size);x.letterSpacing=t.track/1000*a.size+'px';x.lineJoin='round'
 if(t.edge2){x.strokeStyle=x.fillStyle=t.edge2Color;x.lineWidth=out*2;glyphs(x,t,a,'stroke')}
 if(t.edge){x.strokeStyle=t.edgeColor;x.lineWidth=t.edge*2;glyphs(x,t,a,'stroke')}
 if(t.fill==='none'){x.globalCompositeOperation='destination-out';glyphs(x,t,a,'fill');x.globalCompositeOperation='source-over'}
 else{x.fillStyle=t.color
  if(t.fill==='grad'){let r=x.createLinearGradient(0,-a.H/2,0,a.H/2);r.addColorStop(.1,t.color);r.addColorStop(.9,t.color2);x.fillStyle=r}
  if(t.fill==='tone'){x.fillStyle=t.color2;glyphs(x,t,a,'fill');let s=Math.max(2,t.tone),n=Math.max(4,Math.round(s*2)),c=canvas(n,n),y=ctx(c);y.fillStyle=t.color;y.beginPath();for(let [u,v] of [[0,0],[n,0],[0,n],[n,n],[n/2,n/2]]){y.moveTo(u,v);y.arc(u,v,n*.24,0,7)}y.fill()
   let r=x.createPattern(c,'repeat');r.setTransform(new DOMMatrix().scale(s/n));x.fillStyle=r}
  glyphs(x,t,a,'fill',true)}
 if(t.warp&&t.bend){body=bent(body,t.warp,t.bend/100);if(!body)return null}
 if(!t.glow&&!t.shade&&!t.shadeBlur)return {c:body,q,size:a.size}
 let all=canvas(body.width,body.height),y=ctx(all)
 if(t.glow){y.shadowColor=t.glowColor;y.shadowBlur=t.glow*q*2;for(let i=0;i<4;i++)y.drawImage(body,0,0)}
 if(t.shade||t.shadeBlur){let v=t.shadeAngle*Math.PI/180;y.shadowColor=t.shadeColor+Math.round(t.shadeAlpha*2.55).toString(16).padStart(2,'0');y.shadowBlur=t.shadeBlur*q*2;y.shadowOffsetX=Math.cos(v)*t.shade*q;y.shadowOffsetY=Math.sin(v)*t.shade*q;y.drawImage(body,0,0)}
 y.shadowColor='transparent'
 if(t.fill==='none'){y.save();y.globalCompositeOperation='destination-out';y.restore()}
 y.drawImage(body,0,0);return {c:all,q,size:a.size}}
// The whole picture: {c, x, y} with x,y the place of its corner in the layer, size: that of the letters of "who". null: too large. 0: nothing to show.
function textPic(t,who=t){
 let parts=partsOf(t),boxes=shapes61(parts),R={x:Infinity,y:Infinity,r:-Infinity,b:-Infinity},draw=[],size=0,grow=v=>{R={x:Math.min(R.x,v.x),y:Math.min(R.y,v.y),r:Math.max(R.r,v.r),b:Math.max(R.b,v.b)}}
 for(let p of parts){let words=p.content.trim()?wordPic(p):0;if(words===null)return null;if(!words)continue
  let w=words.c.width/words.q,h=words.c.height/words.q,x=atOf(p)[0]+p.dx-w/2,y=atOf(p)[1]+p.dy-h/2;draw.push([words,x,y,w,h]);grow({x,y,r:x+w,b:y+h});if(p===who)size=words.size}
 boxes=boxes.filter(Boolean);for(let v of boxes)grow(boxRoom(v.b,v.out,v.tail));if(!draw.length&&!boxes.length)return 0
 let x=Math.floor(R.x),y=Math.floor(R.y),w=Math.ceil(R.r)-x,h=Math.ceil(R.b)-y;if(tooBig(w,h))return null
 let c=canvas(w,h),k=ctx(c);k.translate(-x,-y);k.imageSmoothingQuality='high';if(boxes.length)drawBoxes(k,boxes)
 for(let [v,...at] of draw){if(v.q===1)k.drawImage(v.c,Math.round(at[0]),Math.round(at[1]));else k.drawImage(v.c,...at)}
 return {c,x,y,size}}
function textTiles(l,{c,x:u,y:v}){l.tiles={}
 for(let i=Math.floor(u/T);i*T<u+c.width;i++)for(let j=Math.floor(v/T);j*T<v+c.height;j++){let k=i+','+j,tile=canvas();ctx(tile).drawImage(c,u-i*T,v-j*T);put(l.tiles,k,tile);trim(l,k)}}
// Words without a balloon: the point that stays in place when they change is the middle, or the edge they are lined up on.
function textPin(l,align){let b=bounds(l);return b?world(l,align==='left'?b.x:align==='right'?b.r:b.cx,b.cy):{x:l.x,y:l.y}}
function textUnder(p){for(let i=d.layers.length-1;i>=0;i--){let l=d.layers[i],b=l.text&&l.visible&&bounds(l);if(!b)continue
 let q=local(l,p),m=6/z/l.s;if(l.text.box?partAt(l,p,m)>=0:q.x>=b.x-m&&q.x<=b.r+m&&q.y>=b.y-m&&q.y<=b.b+m)return l}}
function partAt(l,p,m=0){let q=local(l,p),parts=partsOf(l.text),best=-1,near=Infinity
 parts.forEach((t,i)=>{if(!t.box)return;let R=reach(t.box.pts),[x,y]=atOf(t),u=q.x-x,v=q.y-y,far=Math.hypot(u-(R.x+R.r)/2,v-(R.y+R.b)/2)/(R.size||1);if(u>=R.x-m&&u<=R.r+m&&v>=R.y-m&&v<=R.b+m&&far<near){near=far;best=i}})
 return best}
const title61=t=>(t.box?'กล่อง: ':'ข้อความ: ')+(partsOf(t).map(v=>v.content.trim()).join(' ').trim().replace(/\s+/g,' ').slice(0,24)||kinds61[t.box?.kind]?.name||'')

/* ---------- controls, made from a list ---------- */
const make61=(tag,set={},...kids)=>{let e=Object.assign(document.createElement(tag),set);e.append(...kids);return e}
const none61=t=>t.edge||t.edge2
const letterKnobs=[
 {k:'size',name:'ขนาด',min:6,max:400,top:1000},{k:'weight',name:'น้ำหนัก',pick:{300:'บาง',400:'ปกติ',600:'กึ่งหนา',700:'หนา',900:'หนาสุด'},num:true},
 {row:[{k:'italic',flag:'เอียง'},{k:'under',flag:'ขีดเส้นใต้'},{k:'strike',flag:'ขีดฆ่า'},{k:'vertical',flag:'แนวตั้ง'}]},
 {k:'align',name:'จัดบรรทัด',pick:{left:'ซ้าย',center:'กลาง',right:'ขวา'}},
 {k:'leading',name:'ระยะบรรทัด %',min:50,max:250},{k:'track',name:'ระยะตัวอักษร',min:-100,max:500,step:5},{k:'wide',name:'ยืดกว้าง %',min:30,max:250},{k:'tall',name:'ยืดสูง %',min:30,max:250},{k:'slant',name:'เฉียง °',min:-45,max:45},
 {k:'dx',name:'เลื่อนซ้ายขวา',min:-300,max:300,top:4000,show:t=>t.box},{k:'dy',name:'เลื่อนบนล่าง',min:-300,max:300,top:4000,show:t=>t.box}]
const effectKnobs=[
 {k:'fill',name:'พื้นตัวอักษร',pick:{solid:'สีเดียว',grad:'ไล่สี',tone:'สกรีนโทน',none:'กลวง'}},{k:'color',name:'สี',color:true,show:t=>t.fill!=='none'},{k:'color2',name:'สีที่สอง',color:true,show:t=>['grad','tone'].includes(t.fill)},{k:'tone',name:'ขนาดจุดโทน',min:2,max:40,show:t=>t.fill==='tone'},
 {k:'edge',name:'ขอบใน',min:0,max:60,top:200},{k:'edgeColor',name:'สีขอบใน',color:true,show:t=>t.edge},{k:'edge2',name:'ขอบนอก',min:0,max:60,top:200},{k:'edge2Color',name:'สีขอบนอก',color:true,show:t=>t.edge2},
 {k:'glow',name:'เรืองรอบตัว',min:0,max:60,top:200},{k:'glowColor',name:'สีเรือง',color:true,show:t=>t.glow},
 {k:'shade',name:'เงา ระยะ',min:0,max:80,top:300},{k:'shadeBlur',name:'เงา ความฟุ้ง',min:0,max:50,top:200},{k:'shadeAngle',name:'เงา ทิศ °',min:0,max:360,show:t=>t.shade},{k:'shadeColor',name:'สีเงา',color:true,show:t=>t.shade||t.shadeBlur},{k:'shadeAlpha',name:'เงา ความทึบ %',min:0,max:100,show:t=>t.shade||t.shadeBlur},
 {k:'warp',name:'บิดรูปทรง',pick:{'':'ไม่บิด',arc:'โค้ง',wave:'คลื่น',rise:'ไต่ขึ้น',bulge:'ป่อง',grow:'เล็กไปใหญ่'}},{k:'bend',name:'บิดแค่ไหน',min:-100,max:100,show:t=>t.warp}]
const lumpy=b=>['cloud','soft','spike','wave','flash'].includes(b.kind)
const lookKnobs=[
 {k:'line',name:'หนาเส้น',min:0,max:30,top:100,step:.5,show:b=>b.kind!=='glow'},{k:'style',name:'แบบเส้น',pick:{solid:'ทึบ',dash:'ประ กระซิบ',double:'สองชั้น',none:'ไม่มีเส้น'},show:b=>!['glow','flash'].includes(b.kind)},
 {k:'smooth',name:'เกลาเส้น',min:0,max:100,show:b=>!edge61[b.kind]},{k:'count',name:'จำนวนหยัก',min:0,max:100,show:lumpy},{k:'depth',name:'ลึก / ฟุ้ง',min:0,max:100,show:b=>lumpy(b)||b.kind==='glow'},{k:'corner',name:'มุมมน',min:0,max:50,show:b=>edge61[b.kind]},
 {k:'vary',name:'เส้นหนาบาง',min:0,max:100,show:b=>b.style==='solid'&&!edge61[b.kind]&&!['glow','flash'].includes(b.kind)},
 {k:'fill',name:'สีพื้นกล่อง',color:true},{k:'lineColor',name:'สีเส้น',color:true,show:b=>b.kind!=='glow'},{k:'alpha',name:'พื้นทึบ %',min:0,max:100}]
const boxKnobs=[...lookKnobs,{k:'tailKind',name:'หาง',pick:{point:'แหลม',dots:'ฟองความคิด',none:'ไม่มี'}},{k:'tailWide',name:'หาง กว้าง',min:4,max:70,show:b=>b.tail&&b.tailKind!=='none'},{k:'bend',name:'หาง โค้ง',min:-80,max:80,show:b=>b.tail&&b.tailKind==='point'}]
const placeKnobs=[{k:'fit',name:'ขนาดในกล่อง',pick:{shrink:'ย่อเมื่อล้น',full:'เต็มกล่อง',free:'ตามที่ตั้ง'}},{k:'pad',name:'เว้นขอบ %',min:0,max:60},{row:[{k:'wrap',flag:'ตัดบรรทัดให้พอดีกล่อง'}]}]
function knobs(host,list,get,changed){
 let syncs=[],flag=o=>{let b=make61('button',{type:'button',textContent:o.flag,onclick(){get()[o.k]=!get()[o.k];sync();changed(o.k)}});syncs.push(v=>{b.hidden=!!v.only&&!v.only.includes(o.k);b.classList.toggle('on',!!v[o.k]);b.setAttribute('aria-pressed',!!v[o.k])});return b}
 for(let o of list){let line=make61('div',{className:'knob61'}),put=v=>{get()[o.k]=v;sync();changed(o.k)}
  if(o.row)line.append(...o.row.map(flag)),line.classList.add('flags61')
  else{line.append(make61('span',{textContent:o.name}))
   if(o.pick){let s=make61('select',{ariaLabel:o.name,onchange(){put(o.num?+s.value:s.value)}},...Object.entries(o.pick).map(([v,name])=>new Option(name,v)));line.append(s);syncs.push(v=>s.value=v[o.k])}
   else if(o.color){let c=make61('input',{type:'color',ariaLabel:o.name,oninput(){put(c.value)}}),quick=(name,v)=>make61('button',{type:'button',textContent:name,onclick(){put(v)}});line.append(quick('ดำ','#000000'),quick('ขาว','#ffffff'),quick('เทา','#8c8c8c'),c);syncs.push(v=>c.value=v[o.k])}
   else{let r=make61('input',{type:'range',min:o.min,max:o.max,step:o.step||1,ariaLabel:o.name,oninput(){put(+r.value)}}),i=make61('input',{type:'number',min:o.min<0?-(o.top||-o.min):o.min,max:o.top||o.max,step:'any',ariaLabel:o.name,onchange(){put(Math.max(+i.min,Math.min(+i.max,+i.value||0)))}});line.append(r,i);syncs.push(v=>{r.value=v[o.k];i.value=v[o.k]})}}
  if(o.show||!o.row)syncs.push(v=>line.hidden=!!v.only&&!v.only.includes(o.k)||!!o.show&&!o.show(v))
  host.append(line)}
 function sync(){let v=get();if(v)syncs.forEach(f=>f(v))}
 return sync}
const oval=(w,h)=>Array.from({length:96},(_,i)=>[w/2*Math.cos(i*TAU/96),h/2*Math.sin(i*TAU/96)])
function kindGrid(host,get,changed){let all={};for(let [kind,o] of Object.entries(kinds61)){
  let c=canvas(60,40),x=ctx(c),b={...box0,...o.set,kind,pts:kind==='free'?oval(40,24).map(([u,v],i)=>[u+3*Math.sin(i/9),v+2*Math.cos(i/6)]):oval(...(kind==='flash'?[32,18]:kind==='glow'?[36,20]:[42,25])),line:1.3,count:Math.min(o.set.count??30,30),depth:kind==='flash'?25:50},out=outline61(b);x.translate(30,20);drawBox(x,b,out,[])
  let e=all[kind]=make61('button',{type:'button',title:o.name,onclick(){Object.assign(get(),{kind,...o.set});sync();changed('kind')}},c,make61('span',{textContent:o.name}));host.append(e)}
 function sync(){let v=get();if(v)for(let [k,e] of Object.entries(all)){e.classList.toggle('on',v.kind===k);e.setAttribute('aria-pressed',v.kind===k)}}
 return sync}

/* ---------- fonts of this computer ---------- */
let fonts61=null,fontWait=null
const usual=['Leelawadee UI','Tahoma','Cordia New','Angsana New','Segoe UI','Comic Sans MS','Impact'].map((name,i)=>({name,thai:i<4}))
function loadFonts(){return fontWait??=(async()=>{
 try{let r=await fetch('/fonts');if(!r.ok)throw 0;let v=await r.json();if(!Array.isArray(v)||!v.length)throw 0;fonts61=v;$('fontNote').textContent=''}
 catch{try{let v=await queryLocalFonts();if(!v.length)throw 0;fonts61=[...new Set(v.map(f=>f.family))].map(name=>({name,thai:null}));$('fontNote').textContent=''}
  catch{fonts61=usual;fontWait=null;$('fontNote').textContent='ยังดึงฟอนต์ทั้งเครื่องไม่ได้ ปิด INKFRAME แล้วเปิดใหม่หนึ่งครั้ง'}}
 fonts61.sort((a,b)=>!!b.thai-!!a.thai||a.name.localeCompare(b.name));fontRows()})()}
function fontRows(){if(!fonts61)return;let find=$('fontFind').value.trim().toLowerCase(),only=$('fontThai').checked,now=viewT()?.font,rows=fonts61.filter(f=>(!only||f.thai!==false)&&f.name.toLowerCase().includes(find))
 $('fontList').replaceChildren(...rows.map(f=>{let s=make61('span',{textContent:f.thai===false?'Abc 123':'กขค สวัสดี'});s.style.fontFamily='"'+f.name.replace(/["\\]/g,'')+'","Leelawadee UI"'
  let b=make61('button',{type:'button',className:f.name===now?'on':'',value:f.name,onclick(){viewT().font=f.name;fontMark();textShow()}},make61('small',{textContent:f.name}),s);return b}))
 if(!rows.length)$('fontList').append('ไม่พบฟอนต์ชื่อนี้')
 $('fontList').querySelector('.on')?.scrollIntoView({block:'nearest'})}
function fontMark(){let now=viewT().font;$('fontNow').textContent=now;for(let e of $('fontList').children)e.classList?.toggle('on',e.value===now)}
$('fontFind').oninput=fontRows;$('fontThai').onchange=fontRows

/* ---------- ready-made looks ---------- */
const plain61=Object.fromEntries(['weight','italic','under','strike','leading','track','wide','tall','slant','color','fill','color2','tone','edge','edgeColor','edge2','edge2Color','glow','glowColor','shade','shadeAngle','shadeBlur','shadeColor','shadeAlpha','warp','bend'].map(k=>[k,text0[k]]))
const looks61={'คำพูด':()=>({}),'คิดในใจ':()=>({italic:true}),'ตะโกน':()=>({weight:900,tall:112}),'ดำขอบขาว':s=>({weight:700,edge:s*.12}),'ขาวขอบดำ':s=>({weight:700,color:'#ffffff',edge:s*.1,edgeColor:'#000000'}),'เรืองขาว':s=>({weight:600,glow:s*.3}),
 'เงาแข็ง':s=>({weight:900,color:'#ffffff',edge:s*.06,edgeColor:'#000000',shade:s*.12}),'SFX โทน':s=>({weight:900,fill:'tone',tone:Math.max(3,s*.09),edge:s*.05,edgeColor:'#000000',edge2:s*.08,edge2Color:'#ffffff',slant:10}),
 'SFX โค้ง':s=>({weight:900,edge:s*.09,edge2:s*.05,edge2Color:'#000000',warp:'arc',bend:35}),'SFX พุ่ง':s=>({weight:900,slant:14,warp:'grow',bend:45,edge:s*.1}),'กลวง':s=>({weight:900,fill:'none',edge:s*.05,edgeColor:'#000000'})}
function lookRow(){let mine=memo61('looks60')||[],use=v=>{let t=textNow.t;Object.assign(t,plain61,t.box&&lum(t.box.fill)<.4&&t.box.alpha>50&&!v.color?{color:'#ffffff'}:{},v);for(let k of ['edge','edge2','glow','shade','tone'])t[k]=tenth(t[k]);knobSync();fontRows();textShow()}
 $('textLooks').replaceChildren(...Object.entries(looks61).map(([name,f])=>make61('button',{type:'button',textContent:name,onclick(){use(f(textNow.t.size))}})),
  ...mine.map((v,i)=>make61('span',{className:'mine61'},make61('button',{type:'button',textContent:v.name,onclick(){use(v.look)}}),make61('button',{type:'button',textContent:'×',title:'ลบแบบ '+v.name,onclick(){if(confirm('ลบแบบ "'+v.name+'" ใช่ไหม')){mine.splice(i,1);memo61('looks60',mine);lookRow()}}}))),
  make61('button',{type:'button',textContent:'＋ เก็บแบบนี้',onclick(){let name=prompt('ชื่อแบบตัวอักษร')?.trim().slice(0,30);if(!name)return;let t=textNow.t,look={font:t.font,size:t.size};for(let k in plain61)look[k]=t[k];mine.push({name,look});memo61('looks60',mine);lookRow()}}))}
const lum=c=>(parseInt(c.slice(1,3),16)*.3+parseInt(c.slice(3,5),16)*.59+parseInt(c.slice(5,7),16)*.11)/255

/* ---------- sound words ---------- */
// what happens: Thai | Japanese | English. Each group has its own look, for letters of size s.
const sounds63=[
 ['แรงและระเบิด',s=>({weight:900,slant:10,warp:'bulge',bend:45,edge:s*.09,edge2:s*.05,edge2Color:'#000000'}),{'ระเบิด':'ตูม!|ドカン|BOOM','ระเบิดใหญ่':'บึ้ม!!|ドゴォン|KABOOM','ชนแรง':'โครม!|ガシャン|CRASH','ต่อย':'ผัวะ!|バキッ|POW','ทุบหนัก':'ปึ้ก!|ドスッ|THUD','ตบ':'เพียะ!|パシッ|SLAP','ถล่ม':'ครืนนน|ゴゴゴ|RUMBLE','ฟ้าผ่า':'เปรี้ยง!|ピシャッ|CRACK','ปืน':'ปัง!|バン|BANG','แตกกระจาย':'เพล้ง!|パリン|SMASH'}],
 ['พุ่งและเร็ว',s=>({weight:900,slant:18,warp:'grow',bend:50,edge:s*.09}),{'พุ่งผ่าน':'ฟิ้ววว|ヒュン|WHOOSH','ฟัน':'ฉัวะ!|ザシュ|SLASH','ชักดาบ':'ชิ้ง!|シャキン|SHING','วิ่ง':'ตึกๆๆ|ダダダ|DASH','กระโดด':'ฮึบ!|バッ|LEAP','ลมแรง':'วู่วว|ビュウウ|WHOOO','รถเบรก':'เอี๊ยด!|キキーッ|SCREECH','ยิงพลัง':'วาบ!|カッ|FLASH','หมุน':'ควับ|クルッ|SPIN'}],
 ['ของและประตู',s=>({weight:700,edge:s*.1}),{'เคาะประตู':'ก๊อกๆ|コンコン|KNOCK','เปิดประตู':'แอ๊ดดด|ギィィ|CREAK','ปิดประตู':'ปัง|バタン|SLAM','กดปุ่ม':'แกร๊ก|カチッ|CLICK','โทรศัพท์':'กริ๊งงง|プルルル|RING','แจ้งเตือน':'ติ๊ง|ピロン|DING','นาฬิกา':'ติ๊กต่อก|チクタク|TICK','เครื่องยนต์':'บรื้นนน|ブロロロ|VROOM','ของตก':'ตุ้บ|ドサッ|THUMP','เหล็กกระทบ':'เคร้ง!|ガキン|CLANG'}],
 ['คนและร่างกาย',s=>({weight:700,edge:s*.1,slant:-6}),{'หัวใจเต้น':'ตึกตัก|ドキドキ|BA-DUMP','เดิน':'ตึก ตึก|コツコツ|STEP','เดินเบา':'ย่อง ย่อง|ソロソロ|TIPTOE','หอบ':'แฮ่ก แฮ่ก|ハァハァ|HUFF','หัวเราะ':'ฮ่าๆๆ|ハハハ|HA HA','กลืนน้ำลาย':'เอื๊อก|ゴクリ|GULP','ท้องร้อง':'โครก|グゥ|GROWL','กิน':'ง่ำๆ|モグモグ|MUNCH','หลับ':'ครอก ฟี้|グーグー|ZZZ','สั่นกลัว':'สั่นๆๆ|ガタガタ|SHIVER','ร้องไห้':'ฮือๆ|シクシク|SOB','ปรบมือ':'แปะๆๆ|パチパチ|CLAP'}],
 ['อารมณ์และบรรยากาศ',s=>({weight:600,glow:s*.25,warp:'wave',bend:22}),{'กดดัน':'ครึ่ก ครึ่ก|ゴゴゴゴ|MENACE','เงียบ':'...เงียบ...|シーン|SILENCE','ตกใจ':'เฮือก!|ビクッ|GASP','จ้อง':'จ้องงง|ジーッ|STARE','ประกาย':'วิ้งงง|キラキラ|SPARKLE','นึกออก':'ปิ๊ง!|ピコーン|PING','โกรธ':'กรอด...|イライラ|GRRR','เขิน':'ฉ่า|カァァ|BLUSH','ช็อก':'ผงะ!|ガーン|SHOCK'}],
 ['ธรรมชาติและสัตว์',s=>({weight:600,edge:s*.09,slant:6}),{'ฝน':'ซ่าาา|ザァァ|SHAAA','น้ำหยด':'ติ๋ง|ポタッ|DRIP','ตกน้ำ':'ตูม!|ザブン|SPLASH','ใบไม้':'ซู่ ซู่|サワサワ|RUSTLE','ไฟไหม้':'พรึ่บ!|ボッ|FWOOSH','ไฟฟ้า':'เปรี๊ยะ|バチバチ|ZAP','หมา':'โฮ่ง!|ワン|WOOF','แมว':'เมี๊ยว|ニャー|MEOW','นกบิน':'พึ่บพั่บ|バサバサ|FLAP','จิ้งหรีด':'หริ่งๆ|リンリン|CHIRP'}]]
const tongues63=['ไทย','ญี่ปุ่น','อังกฤษ']
let tongue63=Math.max(0,Math.min(2,+memo61('tongue63')||0))
$('soundDress').checked=memo61('dress63')!==false;$('soundDress').onchange=()=>memo61('dress63',$('soundDress').checked)
$('soundTongue').append(...tongues63.map((name,i)=>make61('button',{type:'button',textContent:name,onclick(){tongue63=i;memo61('tongue63',i);soundRows()}})))
function useSound(word,look){let v=textNow,t=v.t;t.content=word;delete t.spans
 if(look){if(!t.box&&!v.id&&!v.sound)t.size=Math.max(t.size,Math.round(d.w*.1))          // a sound is bigger than speech
  let own=typeof look==='function'?look(t.size):look;Object.assign(t,plain61,t.box||color!=='white'?{}:{color:'#ffffff'},own);for(let k of ['edge','edge2','glow','shade','tone'])t[k]=tenth(t[k])
  if(typeof look==='function'&&t.edge)t.edgeColor=lum(t.color)>.5?'#000000':'#ffffff'}
 v.sound=true;$('textWords').value=word;v.pick=null;v.told=false;knobSync();fontRows();fontMark();textShow()}
function soundRows(){let find=$('soundFind').value.trim().toLowerCase(),mine=memo61('sounds63')||[],dressed=f=>$('soundDress').checked?f:null
 ;[...$('soundTongue').children].forEach((b,i)=>{b.classList.toggle('on',i===tongue63);b.setAttribute('aria-pressed',i===tongue63)})
 let own=mine.map((v,i)=>[v,i]).filter(([v])=>v.word.toLowerCase().includes(find)),rows=[make61('b',{textContent:'ของฉัน'}),make61('div',{},...own.map(([v,i])=>make61('span',{className:'mine61'},make61('button',{type:'button',textContent:v.word,onclick(){useSound(v.word,dressed(v.look))}}),
  make61('button',{type:'button',textContent:'×',title:'ลบคำ '+v.word,onclick(){if(confirm('ลบคำ "'+v.word+'" ใช่ไหม')){mine.splice(i,1);memo61('sounds63',mine);soundRows()}}}))),
  make61('button',{type:'button',textContent:'＋ เก็บคำนี้',title:'เก็บคำที่พิมพ์อยู่พร้อมแบบตัวอักษร',onclick(){let t=textNow.t,word=t.content.trim().slice(0,40);if(!word)return $('textWords').focus();let look={font:t.font,size:t.size};for(let k in plain61)look[k]=t[k];mine=mine.filter(v=>v.word!==word);mine.push({word,look});memo61('sounds63',mine);soundRows()}}))]
 for(let [name,look,words] of sounds63){let hit=Object.entries(words).filter(([what,all])=>!find||(name+what+all).toLowerCase().includes(find));if(!hit.length)continue
  rows.push(make61('b',{textContent:name}),make61('div',{},...hit.map(([what,all])=>make61('button',{type:'button',title:what+' • '+all.split('|').join('  '),onclick(){useSound(all.split('|')[tongue63],dressed(look))}},make61('span',{textContent:all.split('|')[tongue63]}),make61('small',{textContent:what})))))}
 $('soundList').replaceChildren(...rows)}
$('soundFind').oninput=soundRows

/* ---------- the window ---------- */
let textAt=null,textNow=null,showing=0
const nowT=()=>textNow?.t,nowB=()=>textNow?.t.box
// While some words are selected the font, letter and effect panes show and change only those words.
function viewT(){let v=textNow,t=v?.t,p=v?.pick;if(!p)return t
 let now=t.spans?.find(s=>s.a<=p.a&&p.a<s.b),put=(k,v)=>paintSpan(t,p.a,p.b,look=>({...look,[k]:v}))
 return new Proxy(t,{get:(_,k)=>k==='only'?['size',...spanKeys]:k==='size'?tenth(t.size*scaleAt(now)):spanKeys.includes(k)&&now?.[k]!==undefined?now[k]:t[k],set:(_,k,v)=>{if(k==='size')put('scale',Math.max(10,Math.min(1000,tenth(v/t.size*100))));else if(spanKeys.includes(k))put(k,v);return true}})}
function pickWords(){                            // the words selected in the box where they are typed; all of them is the same as none
 let v=textNow;if(!v)return;let e=$('textWords'),s=v.t.content,a=e.selectionStart,b=e.selectionEnd
 while(a<b&&/\s/.test(s[a]))a++;while(b>a&&/\s/.test(s[b-1]))b--;if(a<b)[a,b]=snap61(s,a,b)
 let p=a<b&&s.slice(a,b)!==s.trim()?{a,b}:null;if(JSON.stringify(p)===JSON.stringify(v.pick||null)&&v.told)return
 v.pick=p;v.told=true;wordBar();knobSync();fontMark()}
function wordBar(){let {t,pick:p}=textNow,s=p&&t.content.slice(p.a,p.b).replace(/\s+/g,' ');$('wordBar').classList.toggle('picked',!!p);$('textLooks').hidden=!!p
 $('wordTell').textContent=p?'กำลังแต่งเฉพาะ “'+(s.length>22?s.slice(0,21)+'…':s)+'”':'ลากคลุมบางคำด้านบนเพื่อแต่งเฉพาะคำนั้น';$('wordAll').hidden=!p
 $('wordClear').hidden=!t.spans?.some(v=>!p||v.a<p.b&&v.b>p.a);$('wordClear').textContent=p?'ล้างคำนี้':'ล้างที่แต่งเฉพาะคำ'}
document.addEventListener('selectionchange',()=>{if(document.activeElement===$('textWords'))pickWords()})
on('wordAll',()=>{let e=$('textWords');e.setSelectionRange(e.selectionEnd,e.selectionEnd);pickWords()})
on('wordClear',()=>{let {t,pick:p}=textNow;if(p)paintSpan(t,p.a,p.b,()=>({}));else delete t.spans;knobSync();fontMark();textShow()})
const syncs61=[knobs($('letterPane'),letterKnobs,viewT,()=>textShow()),knobs($('effectPane'),effectKnobs,viewT,()=>textShow()),kindGrid($('kindPane'),nowB,()=>{knobSync();textShow()}),knobs($('placePane'),placeKnobs,nowT,()=>textShow()),knobs($('boxPane'),boxKnobs,nowB,k=>{
 let b=nowB();if(k==='tailKind'&&b.tailKind!=='none'&&!b.tail){let R=reach(b.pts);b.tail=[tenth(-R.w*.22),tenth(R.b+R.h*.32)];knobSync()}
 if(k==='tailKind'&&b.tailKind==='none')b.tail=null;textShow()})]
const knobSync=()=>syncs61.forEach(f=>f())
function tab61(name){for(let b of $('textTabs').children){let on=b.dataset.pane===name;b.classList.toggle('on',on);b.setAttribute('aria-selected',on);$(b.dataset.pane).hidden=!on}if(name==='soundPane')soundRows();if(name==='fontPane')$('fontList').querySelector('.on')?.scrollIntoView({block:'nearest'})}
for(let b of $('textTabs').children)b.onclick=()=>tab61(b.dataset.pane)
function pickPart(i){let v=textNow;v.t=partsOf(v.all)[i];$('textWords').value=v.t.content;$('fontNow').textContent=v.t.font;v.pick=null;v.told=false
 let parts=partsOf(v.all);$('textParts').hidden=parts.length<2;$('textParts').replaceChildren(...parts.map((_,j)=>make61('button',{type:'button',textContent:'กล่อง '+(j+1),className:j===i?'on':'',onclick(){pickPart(j);$('textWords').focus()}})))
 knobSync();lookRow();fontRows();textShow()}
function openText(l,p,part){
 if(busyAI||g||exporting||document.querySelector('dialog[open]'))return
 if(l?.locked)return say('ข้อความนี้ล็อกอยู่ ปลดล็อกก่อน')
 let k=1,t
 // A layer that was made bigger or smaller gets letters of that size, so they are sharp again. Not with a mask: it belongs to the old size.
 if(l){if(!Object.keys(l.mask).length)k=l.s;t=scaleText(fullText(l.text),k)}
 else t=fullText({size:Math.max(12,Math.round(d.w*.035)),...memo61('text61'),color:color==='white'?'#ffffff':'#000000',content:''})
 let i=l?part??(p?Math.max(0,partAt(l,p)):0):0;textNow={id:l?.id,p,k,all:t,t:partsOf(t)[i],was:JSON.stringify(t)}
 $('textTitle').textContent=!l?'ข้อความใหม่':t.box?'กล่องคำพูด':'แก้ข้อความ'
 $('fontFind').value=''
 let tab=$('textTabs').querySelector('[data-pane=balloonPane]');tab.hidden=!t.box;tab61(t.box&&!textNow.t.content?'balloonPane':'fontPane')
 $('textDialog').showModal();pickPart(i);loadFonts();$('textWords').focus();if(l)$('textWords').select()}
function textShow(){if(!showing)showing=requestAnimationFrame(()=>{showing=0;if(!$('textDialog').open)return
 wordBar();let t=textNow.t,v=$('textView'),x=ctx(v),c=textPic(textNow.all,t);x.clearRect(0,0,v.width,v.height);$('textOk').disabled=!c
 $('textNote').textContent=c===null?'ใหญ่เกินไป ลดขนาดก่อน':c&&t.box&&t.fit==='shrink'&&c.size&&c.size<t.size-.5?'ย่อตัวอักษรเหลือ '+Math.round(c.size)+' ให้พอดีกล่อง':''
 if(c){let s=Math.min(1,v.width/c.c.width,v.height/c.c.height);x.imageSmoothingQuality='high';x.drawImage(c.c,(v.width-c.c.width*s)/2,(v.height-c.c.height*s)/2,c.c.width*s,c.c.height*s)}})}
$('textWords').oninput=()=>{retype(textNow.t,$('textWords').value,$('textWords').selectionEnd);textNow.told=false;pickWords();textShow()}
$('textDialog').onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();e.stopPropagation();$('textOk').click()}}
on('textCancel',()=>$('textDialog').close())
on('textOk',()=>{let {id,p,k,all:t,t:now,was}=textNow;for(let v of partsOf(t)){v.content=v.content.replace(/\s+$/,'');if(v.spans)setSpans(v,v.spans)}let c=textPic(t);if(!c)return
 let l=id&&d.layers.find(v=>v.id===id);$('textDialog').close()
 let {content,box,dx,dy,color:_,at,more,spans,...style}=now;if(!textNow.sound)memo61(box?'textBox61':'text61',style);if(box)keepLook(box)
 if(id&&!l)return say('ไม่พบข้อความนี้แล้ว')
 if(l){n=d.layers.indexOf(l);mode='';if(k===1&&JSON.stringify(t)===was)return refresh()
  edit(()=>{let a=textPin(l,t.align);if(l.name===title61(fullText(l.text)))l.name=title61(t);l.text=t;if(k!==1)l.s=1;textTiles(l,c);if(!box){let b=textPin(l,t.align);l.x+=a.x-b.x;l.y+=a.y-b.y}});return}
 l=layer(title61(t));l.text=t;l.x=p.x;l.y=p.y;textTiles(l,c);let b=textPin(l,t.align);l.x+=p.x-b.x;l.y+=p.y-b.y
 insert(l);choose('Move')})
on('textEdit',()=>{if(L().text)openText(L())})
on('textFlat',()=>{if(L().locked)return say('ข้อความนี้ล็อกอยู่ ปลดล็อกก่อน');edit(()=>{delete L().text})})
C.onclick=()=>{let p=textAt;textAt=null;if(p&&['Text','Bubble'].includes(tool)){let l=textUnder(p);if(tool==='Text'||l)openText(l,p);else say('กดค้างแล้ววาดรูปกล่อง')}}
C.ondblclick=e=>{if(tool!=='Move'||!d||busyAI||space)return;let p=point(e),l=textUnder(p);if(l)openText(l,p)}

/* ---------- balloon tool: draw it by hand ---------- */
let look61={...box0,...memo61('box61')};if(!kinds61[look61.kind])look61.kind='round'
const askWords=make61('input',{type:'checkbox',checked:memo61('ask61')!==false,onchange(){memo61('ask61',askWords.checked)}})
const joinWith=make61('input',{type:'checkbox',checked:memo61('join61')!==false,onchange(){memo61('join61',joinWith.checked)}})
const panel61=make61('div',{id:'bubbleOpts',hidden:true}),grid61=make61('div',{className:'kinds61'});panel61.append(grid61)
const keepLook=b=>{let {pts,tail,tailKind,seed,...v}=b||look61;Object.assign(look61,v);memo61('box61',v);lookSync()}
const lookSyncs=[kindGrid(grid61,()=>look61,()=>keepLook())],lookSync=()=>lookSyncs.forEach(f=>f())
panel61.append(make61('label',{className:'ask61'},askWords,' พิมพ์ข้อความทันทีหลังวาด'),make61('label',{className:'ask61'},joinWith,' วาดทับกล่องเดิมแล้วเชื่อมกัน'));lookSyncs.push(knobs(panel61,lookKnobs,()=>look61,()=>memo61('box61',(({pts,tail,tailKind,seed,...v})=>v)(look61))));lookSync()
$('brushBar').after(panel61)
{let sync=sync55;sync55=function(){sync();panel61.hidden=tool!=='Bubble'};let show=paint;paint=function(){show();boxOver()}}
const tailAt=(l,t)=>shift([t.box.tail||[0,reach(t.box.pts).b+22/z/l.s]],atOf(t))[0]
const boxLayer=()=>{let l=d&&L();return tool==='Bubble'&&!busyAI&&l?.text?.box&&l.visible&&!l.locked?l:null}
function startBox(e,p){
 let l=boxLayer(),near=q=>Math.hypot(q.x-p.x,q.y-p.y)*z<14,parts=l?partsOf(l.text):[];g={id:e.pointerId,x:e.offsetX,y:e.offsetY,box:[p]}
 let i=parts.findIndex(t=>near(world(l,...tailAt(l,t))));if(i>=0)Object.assign(g,{tail:l,part:i})
 else if(parts.length>1&&(i=parts.findIndex(t=>near(world(l,...atOf(t)))))>=0)Object.assign(g,{hold:l,part:i,line:shift(outline61(parts[i].box),atOf(parts[i])).map(q=>world(l,...q))})
 C.setPointerCapture(e.pointerId)}
function moveBox(e){let list=e.getCoalescedEvents?.();for(let v of list?.length?list:[e])g.box.push(point(v));schedule()}
function boxOver(){
 let l=boxLayer();if(!l&&!g?.box)return
 X.save();X.setTransform(z,0,0,z,ox,oy);X.lineJoin=X.lineCap='round';X.strokeStyle='#00a7a4'
 if(g?.box&&!g.tail&&!g.hold){X.lineWidth=2.5/z;X.beginPath();for(let p of g.box)X.lineTo(p.x,p.y);X.stroke();X.lineWidth=1/z;X.setLineDash([5/z,4/z]);X.beginPath();X.moveTo(g.box.at(-1).x,g.box.at(-1).y);X.lineTo(g.box[0].x,g.box[0].y);X.stroke()}
 else if(g?.hold){let a=g.box[0],b=g.box.at(-1);X.lineWidth=2.5/z;X.beginPath();for(let q of g.line)X.lineTo(q.x+b.x-a.x,q.y+b.y-a.y);X.closePath();X.stroke()}
 else if(l)partsOf(l.text).forEach((t,i,all)=>{let mine=g?.tail&&g.part===i,h=mine?g.box.at(-1):world(l,...tailAt(l,t)),c=world(l,...atOf(t));X.lineWidth=1.5/z;X.setLineDash([5/z,4/z]);if(mine||t.box.tail){X.beginPath();X.moveTo(c.x,c.y);X.lineTo(h.x,h.y);X.stroke()}
  X.setLineDash([]);X.fillStyle='#ffffff';X.lineWidth=2/z;X.beginPath();X.arc(h.x,h.y,7/z,0,7);X.fill();X.stroke();if(!t.box.tail){X.beginPath();X.moveTo(h.x-3/z,h.y);X.lineTo(h.x+3/z,h.y);X.moveTo(h.x,h.y-3/z);X.lineTo(h.x,h.y+3/z);X.stroke()}
  if(all.length>1){X.fillStyle='#00a7a4';X.fillRect(c.x-6/z,c.y-6/z,12/z,12/z);X.strokeStyle='#ffffff';X.strokeRect(c.x-6/z,c.y-6/z,12/z,12/z);X.strokeStyle='#00a7a4'}})
 X.restore()}
function endBox(e){
 g.box.push(point(e));let v=g,pts=v.box.map(p=>[p.x,p.y]),R=reach(pts);g=null;schedule()
 if(Math.max(R.w,R.h)*z<6){if(!v.tail)textAt=v.box[0];return}
 if(v.hold){let l=v.hold;if(!d.layers.includes(l))return
  let a=local(l,v.box[0]),b=local(l,v.box.at(-1)),t=fullText(l.text),part=partsOf(t)[v.part],at=atOf(part);part.at=[tenth(at[0]+b.x-a.x),tenth(at[1]+b.y-a.y)]
  let c=textPic(t);if(!c)return say('กล่องห่างกันเกินไป');edit(()=>{l.text=t;textTiles(l,c)});return}
 if(v.tail){let l=v.tail;if(!d.layers.includes(l))return
  let q=local(l,v.box.at(-1)),t=fullText(l.text),part=partsOf(t)[v.part],b=part.box;q.x-=atOf(part)[0];q.y-=atOf(part)[1];b.tail=Math.hypot(q.x,q.y)>edgeTo(outline61(b),q.x,q.y)+4?[tenth(q.x),tenth(q.y)]:null;if(b.tail&&b.tailKind==='none')b.tailKind='point'
  let c=textPic(t);if(!c)return say('หางยาวเกินไป');edit(()=>{l.text=t;textTiles(l,c)});return}
 let kind=look61.kind,flat=edge61[kind],tip=null
 if(Math.min(R.w,R.h)<12)return say('วาดกล่องให้ใหญ่กว่านี้')
 let P=turned(evenly(pts,240))
 if(area61(P).a<.12*R.w*R.h)P=oval(R.w,R.h).map(([x,y])=>[x+R.x+R.w/2,y+R.y+R.h/2])       // a plain drag from corner to corner
 else{let found=findTail(P);if(found){tip=found.tip;P=evenly(found.rest,240)}}
 if(flat){let r=reach(P);P=[[r.x,r.y],[r.r,r.y],[r.r,r.b],[r.x,r.b]]}
 let c=area61(P),b={...look61,pts:(flat?P:evenly(P,96)).map(p=>[tenth(p[0]-c.x),tenth(p[1]-c.y)]),tail:tip&&[tenth(tip[0]-c.x),tenth(tip[1]-c.y)],tailKind:'point',seed:1+Math.floor(Math.random()*1e6)}
 let t=fullText({size:Math.max(12,Math.round(d.w*.035)),...memo61('textBox61'),color:lum(b.fill)<.4&&b.alpha>50?'#ffffff':'#000000',content:'',box:b}),pic=textPic(t);if(!pic)return say('กล่องใหญ่เกินไป')
 let l=layer(title61(t));l.text=t;l.x=c.x;l.y=c.y
 let mine=joinWith.checked&&outlines(l)[0],m=mine&&d.layers.slice().reverse().find(v=>canJoin(v)&&outlines(v).some(o=>{let a=within(mine,o),b=within(o,mine);return a<1&&b<1&&(a||b||nearest(mine,o).gap<look61.line*3)}))
 if(m&&joinTo(m,l)){if(askWords.checked)openText(m,null,m.text.more.length);return}
 textTiles(l,pic);insert(l)
 if(askWords.checked)openText(l)}

/* ---------- join and split ---------- */
const canJoin=l=>l.text?.box&&l.visible&&!l.locked&&!Object.keys(l.mask).length
const outlines=l=>partsOf(l.text).filter(t=>t.box).map(t=>shift(outline61(fullText(t).box),atOf(t)).map(p=>{let q=world(l,...p);return [q.x,q.y]}))
function joinTo(l,m){                            // the balloons of m go into l and keep their place on the page
 let t=fullText(l.text),to=p=>{let w=world(m,...p),q=local(l,w);return [q.x,q.y]}
 let come=partsOf(fullText(m.text)).map(v=>{let at=atOf(v),mid=to(at),go=p=>{let q=to([at[0]+p[0],at[1]+p[1]]);return [tenth(q[0]-mid[0]),tenth(q[1]-mid[1])]},pts=v.box.pts.map(go),tail=v.box.tail&&go(v.box.tail)
  delete v.more;delete v.at;scaleText(v,m.s/l.s);v.box.pts=pts;v.box.tail=tail;v.at=mid.map(tenth);return v})
 t.more=[...(t.more||[]),...come];let c=textPic(t);if(!c){say('กล่องรวมใหญ่เกินไป');return false}
 edit(()=>{let i=d.layers.indexOf(m);if(i>=0)d.layers.splice(i,1);n=d.layers.indexOf(l);mode='';l.name=title61(t);l.text=t;textTiles(l,c)});return true}
on('textJoin',()=>{let l=L();if(!l.text?.box)return;if(!canJoin(l))return say('กล่องนี้ล็อก ซ่อน หรือมี Mask อยู่ จึงเชื่อมไม่ได้')
 let mine=outlines(l),best=null,near=Infinity;for(let m of d.layers)if(m!==l&&canJoin(m))for(let o of outlines(m))for(let p of mine){let gap=meets(o,p)?0:nearest(o,p).gap;if(gap<near){near=gap;best=m}}
 if(!best)return say('ไม่มีกล่องอื่นให้เชื่อม วาดอีกกล่องก่อน')
 if(joinTo(l,best))say('เชื่อมกล่องแล้ว')})
on('textSplit',()=>{let l=L();if(!l.text?.more?.length)return;if(!canJoin(l))return say('กล่องนี้ล็อก ซ่อน หรือมี Mask อยู่ จึงแยกไม่ได้')
 let made=partsOf(fullText(l.text)).map(v=>{let [x,y]=atOf(v),w=world(l,x,y);delete v.more;delete v.at;let {tiles,mask,id,...rest}=l,m={...layer(title61(v)),...rest,name:title61(v),text:v,x:w.x,y:w.y};return [m,textPic(v)]})
 if(made.some(v=>!v[1]))return say('แยกกล่องไม่ได้')
 edit(()=>{n=d.layers.indexOf(l);mode='';for(let [m,c] of made)textTiles(m,c);d.layers.splice(n,1,...made.map(v=>v[0]))})})
{let show=refresh;refresh=function(){show();let t=d&&L()?.text;$('textJoin').hidden=!t?.box;$('textSplit').hidden=!t?.more?.length}}
