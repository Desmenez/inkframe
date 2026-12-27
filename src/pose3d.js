// INKFRAME V0.6: 3D stick figure, camera and katana. Calculation only: no DOM, no library, inputs are never changed.
// Spec: docs/V06-INTERFACE.md sections 2-6. A classic script, so it works in INKFRAME's single page and from file://.
globalThis.Pose3D=(()=>{
'use strict'
// ---------- vectors and quaternions [x,y,z,w] ----------
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const len=a=>Math.hypot(a[0],a[1],a[2]),unit=(a,other=[0,0,1])=>{let k=len(a);return k>1e-9?mul(a,1/k):other}
const RAD=Math.PI/180,ID=[0,0,0,1]
const qunit=q=>{let k=q?Math.hypot(...q):0;return k>1e-9?q.map(v=>v/k):ID}   // a missing bone is not rotated
const qmul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]]
const qinv=q=>[-q[0],-q[1],-q[2],q[3]]
const qrot=(q,v)=>{let u=[q[0],q[1],q[2]],t=mul(cross(u,v),2);return add(add(v,mul(t,q[3])),cross(u,t))}
const qaxis=(axis,deg)=>{let s=Math.sin(deg*RAD/2);return [...mul(unit(axis),s),Math.cos(deg*RAD/2)]}
const side=u=>unit(cross(u,Math.abs(u[0])<.9?[1,0,0]:[0,1,0]))                 // any direction at a right angle to u
const qfromTo=(a,b)=>{a=unit(a);b=unit(b);let c=dot(a,b);return c<-.999999?[...side(a),0]:qunit([...cross(a,b),1+c])}
// degrees: x = forward/back, z = sideways, y = twist around the bone itself (applied first)
const fromEuler=(x,y=0,z=0)=>qmul(qmul(qaxis([1,0,0],x),qaxis([0,0,1],z)),qaxis([0,1,0],y))
function toEuler(q){q=qunit(q);let X=qrot(q,[1,0,0]),Y=qrot(q,[0,1,0]),Z=qrot(q,[0,0,1]),s=Math.max(-1,Math.min(1,-Y[0]))
 return (Math.abs(s)>.99999?[Math.atan2(-Z[1],Z[2]),0,Math.asin(s)]:[Math.atan2(Y[2],Y[1]),Math.atan2(Z[0],X[0]),Math.asin(s)]).map(v=>v/RAD)}

// ---------- figure ----------
// Standing straight, arms hanging, facing +Z, so the character's right side is -X. Lengths are parts of the height.
const BODY={ // bone: [parent bone, start joint, end joint, rest vector]
 spine:[null,'pelvis','chest',[0,.12,0]],chest:['spine','chest','neck',[0,.17,0]],head:['chest','neck','head',[0,.18,0]]}
const FIXED={},FACE={nose:[0,.095,.06]} // joints without a bone of their own: [bone, joint it starts from, vector]
for(let [S,k] of [['R',-1],['L',1]]){
 FIXED['shoulder'+S]=['chest','neck',[k*.11,0,0]];FIXED['hip'+S]=[null,'pelvis',[k*.055,0,0]]
 BODY['upperArm'+S]=['chest','shoulder'+S,'elbow'+S,[0,-.17,0]];BODY['forearm'+S]=['upperArm'+S,'elbow'+S,'wrist'+S,[0,-.15,0]]
 BODY['hand'+S]=['forearm'+S,'wrist'+S,'hand'+S,[0,-.045,0]]                   // joint "hand" = centre of the palm
 BODY['thigh'+S]=[null,'hip'+S,'knee'+S,[0,-.245,0]];BODY['shin'+S]=['thigh'+S,'knee'+S,'ankle'+S,[0,-.24,0]]
 BODY['foot'+S]=['shin'+S,'ankle'+S,'toe'+S,[0,-.03,.11]]
 FACE['eye'+S]=[k*.02,.115,.05];FACE['ear'+S]=[k*.045,.105,0]}
const AXIS=[0,0,1] // katana in the hand: from the pommel to the tip

// Forward kinematics, without the reach of the second hand. rots = world rotation of each bone.
function pose(scene){let {height:H,root,bones={}}=scene.figure,joints={pelvis:[...root.pos]},rots={},top=qunit(root.rot)
 const turn=b=>b?rots[b]:top,place=(b,from,v)=>add(joints[from],qrot(turn(b),mul(v,H)))
 for(let S of 'RL')joints['hip'+S]=place(...FIXED['hip'+S])
 for(let [b,[parent,from,to,v]] of Object.entries(BODY)){rots[b]=qunit(qmul(turn(parent),qunit(bones[b])));joints[to]=place(b,from,v)
  if(b==='chest')for(let S of 'RL')joints['shoulder'+S]=place(...FIXED['shoulder'+S])}
 for(let k in FACE)joints[k]=place('head','neck',FACE[k])
 return {joints,rots,root:top}}

// Two bones a and b from s to t; the elbow bends towards pole. Out of reach: straight (or folded), never stretched.
function reach(s,t,a,b,pole){let v=sub(t,s),d=len(v),u=unit(v,[0,-1,0])
 if(d>=a+b)return {elbow:add(s,mul(u,a)),end:add(s,mul(u,a+b)),ok:d-a-b<1e-6}
 if(d<=Math.abs(a-b)){let k=a>=b?a:-a;return {elbow:add(s,mul(u,k)),end:add(s,mul(u,Math.abs(a-b))),ok:Math.abs(a-b)-d<1e-6}}
 let x=(a*a-b*b+d*d)/(2*d),h=Math.sqrt(Math.max(0,a*a-x*x)),w=sub(pole,mul(u,dot(pole,u)))
 return {elbow:add(add(s,mul(u,x)),mul(unit(w,side(u)),h)),end:t,ok:true}}

function solve(scene){let {joints:j,rots}=pose(scene),w=scene.weapon,H=scene.figure.height,weapon=null,reachable=true
 if(w){let P=w.primary,Q=w.secondary,dir=qrot(qmul(rots['hand'+P.hand],qunit(w.rot)),AXIS),pommel=sub(j['hand'+P.hand],mul(dir,P.at)),on=at=>add(pommel,mul(dir,at))
  weapon={pommel,guard:on(w.gripLength),tip:on(w.length)}                      // length = the whole sword, handle included
  if(Q&&Q.hand!==P.hand){let S=Q.hand,a=.17*H,f=.15*H,b=f+.045*H,s=j['shoulder'+S],r=reach(s,on(Q.at),a,b,sub(j['elbow'+S],s))
   j['elbow'+S]=r.elbow;j['wrist'+S]=add(r.elbow,mul(sub(r.end,r.elbow),f/b));j['hand'+S]=r.end;reachable=r.ok}} // straight wrist
 return {joints:j,weapon,reachable}}

// ---------- camera ----------
function view(c){let f=unit(sub(c.target,c.pos),[0,0,-1]),r=cross(f,[0,1,0])
 r=len(r)>1e-6?unit(r):[1,0,0]                                                 // straight up or down: keep +X on the right
 let u=cross(r,f),a=(c.roll||0)*RAD,k=Math.cos(a),s=Math.sin(a)                // roll: right-handed around the camera's own +Z
 return {pos:c.pos,forward:f,right:add(mul(r,k),mul(u,s)),up:sub(mul(u,k),mul(r,s)),near:Math.max(c.near||0,1e-6),f:1/Math.tan(c.fovY*RAD/2)}}
function projectWith(v,R,p){let q=sub(p,v.pos),depth=dot(q,v.forward);if(depth<v.near)return null
 let xn=v.f*dot(q,v.right)/(depth*R.w/R.h),yn=v.f*dot(q,v.up)/depth
 return {x:R.x+(xn+1)/2*R.w,y:R.y+(1-yn)/2*R.h,depth}}
const project=(scene,p)=>projectWith(view(scene.camera),scene.stage.rect,p)
// The part of a line in front of the camera, projected: [a,b] or null.
function projectLine(scene,a,b){let v=view(scene.camera),near=v.near*(1+1e-9),da=dot(sub(a,v.pos),v.forward),db=dot(sub(b,v.pos),v.forward)
 if(da<near&&db<near)return null
 let cut=()=>add(a,mul(sub(b,a),(near-da)/(db-da)));if(da<near)a=cut();else if(db<near)b=cut()
 let R=scene.stage.rect,l=[projectWith(v,R,a),projectWith(v,R,b)];return l[0]&&l[1]?l:null}
// The line of sight through a point of the page.
function ray(scene,p){let v=view(scene.camera),{x,y,w,h}=scene.stage.rect,xn=(p.x-x)/w*2-1,yn=1-(p.y-y)/h*2
 return {pos:[...v.pos],dir:unit(add(v.forward,add(mul(v.right,xn*w/h/v.f),mul(v.up,yn/v.f)))),forward:v.forward,right:v.right,up:v.up}}

// ---------- AiFrame ----------
function makeFrame(rect){let r={x:Math.floor(rect.x),y:Math.floor(rect.y),r:Math.ceil(rect.r),b:Math.ceil(rect.b)},w=r.r-r.x,h=r.b-r.y
 if(!(w>0&&h>0))throw Error('empty rect')
 let ratio=Math.max(.5,Math.min(2,w/h)),W=Math.round(Math.sqrt(921600*ratio)/64)*64,H=Math.round(Math.sqrt(921600/ratio)/64)*64,s=Math.min(W/w,H/h)*.94
 return {rect:r,W,H,s,dx:(W-w*s)/2,dy:(H-h*s)/2}}
const docToInput=(f,p)=>({x:f.dx+(p.x-f.rect.x)*f.s,y:f.dy+(p.y-f.rect.y)*f.s})
const inputToDoc=(f,p)=>({x:f.rect.x+(p.x-f.dx)/f.s,y:f.rect.y+(p.y-f.dy)/f.s})

// ---------- what the AI gets ----------
const COCO=['nose','neck','shoulderR','elbowR','wristR','shoulderL','elbowL','wristL','hipR','kneeR','ankleR','hipL','kneeL','ankleL','eyeR','eyeL','earR','earL']
// Where a part of the face points, and how far it may turn away (cosine) before it counts as hidden.
const LOOK={nose:[[0,0,1],-.15],eyeR:[[-.5,0,.866],0],eyeL:[[.5,0,.866],0],earR:[[-1,0,0],-.35],earL:[[1,0,0],-.35]}
function toOpenPose(scene,frame){let {joints}=solve(scene),head=pose(scene).rots.head,v=view(scene.camera)
 return COCO.map(k=>{let p=joints[k],look=LOOK[k]
  if(look&&dot(qrot(head,look[0]),unit(sub(v.pos,p)))<look[1])return null
  let q=projectWith(v,scene.stage.rect,p);if(!q)return null
  let i=docToInput(frame,q);return [i.x,i.y]})}
function weaponLines(scene,frame){let {weapon:w}=solve(scene);if(!w)return []
 let px=view(scene.camera).f*scene.stage.rect.h/2*frame.s                      // px of the Input for 1 m at a distance of 1 m
 return [[w.pommel,w.guard,.035],[w.guard,w.tip,.03]].flatMap(([a,b,thick])=>{let l=projectLine(scene,a,b);if(!l)return []
  let [p,q]=l.map(v=>docToInput(frame,v));return [{a:[p.x,p.y],b:[q.x,q.y],width:Math.max(2,thick*px*2/(l[0].depth+l[1].depth))}]})}
// The part of a line of the page (points a and b) inside the rect R: [a,b] or null.
function inside(R,a,b){let from=0,to=1,dx=b.x-a.x,dy=b.y-a.y
 for(let [d,room] of [[-dx,a.x-R.x],[dx,R.x+R.w-a.x],[-dy,a.y-R.y],[dy,R.y+R.h-a.y]]){
  if(d===0){if(room<0)return null}else if(d<0)from=Math.max(from,room/d);else to=Math.min(to,room/d)}
 return from>to?null:[from,to].map(k=>({x:a.x+dx*k,y:a.y+dy*k}))}
const LINES=[...Object.values(BODY).map(v=>[v[1],v[2]]),['neck','nose']]        // every line of the figure: [joint, joint]
for(let S of 'RL')LINES.push(['neck','shoulder'+S],['pelvis','hip'+S],['nose','eye'+S],['eye'+S,'ear'+S])
// Page area of what stage.rect shows of the figure and the sword, with a margin, never outside stage.rect. The caller adds the sketch.
// Lines are cut at the edge: an arm can cross the picture while both of its ends are outside. Nothing in the picture: all of stage.rect.
// Never smaller than a quarter of each side of stage.rect: when only the tip of the sword shows, the AI still gets something to work with.
function docBounds(scene){let R=scene.stage.rect,{joints:j,weapon:w}=solve(scene)
 let pts=[...LINES.map(([a,b])=>[j[a],j[b]]),...(w?[[w.pommel,w.tip]]:[])].flatMap(([a,b])=>{let l=projectLine(scene,a,b);return l&&inside(R,...l)||[]})
 if(!pts.length)return {x:R.x,y:R.y,r:R.x+R.w,b:R.y+R.h}
 let xs=pts.map(p=>p.x),ys=pts.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys),r=Math.max(...xs),b=Math.max(...ys),m=16+.06*Math.max(r-x,b-y)
 let side=(lo,hi,from,size)=>{lo=Math.max(from,lo-m);hi=Math.min(from+size,hi+m);let min=size/4                 // grows around its middle, then slides back inside
  if(hi-lo<min){lo=Math.max(from,Math.min(from+size-min,(lo+hi-min)/2));hi=lo+min}
  return [Math.max(from,Math.floor(lo)),Math.min(from+size,Math.ceil(hi))]}
 let [left,right]=side(x,r,R.x,R.w),[top,bottom]=side(y,b,R.y,R.h);return {x:left,y:top,r:right,b:bottom}}

return {makeFrame,docToInput,inputToDoc,solve,project,toOpenPose,weaponLines,docBounds,
 pose,reach,view,ray,projectLine,BODY,COCO,math:{add,sub,mul,dot,cross,len,unit,qunit,qmul,qinv,qrot,qaxis,qfromTo,fromEuler,toEuler}}
})()
