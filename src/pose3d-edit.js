// Editing by dragging: calculation only, returns a new Scene3D, the input is never changed.
globalThis.Pose3DEdit=(()=>{
'use strict'
const P=Pose3D,{add,sub,mul,dot,cross,len,unit,qmul,qinv,qrot,qfromTo,qunit,qaxis}=P.math
const copy=s=>JSON.parse(JSON.stringify(s))
// Changes s: turn one bone so that it (or the world direction from, fixed to it) points along dir, with the least twist.
function aim(s,bone,dir,from){let {rots}=P.pose(s),[parent,,,rest]=P.BODY[bone],up=parent?rots[parent]:qunit(s.figure.root.rot),now=rots[bone]
 s.figure.bones[bone]=qunit(qmul(qinv(up),qmul(qfromTo(from||qrot(now,rest),dir),now)))}
// Changes s: put the end of an arm or a leg on a point. The wrist keeps its bend.
function limb(s,[start,mid,end],[a,b],to){let {joints:j}=P.pose(s)
 let r=P.reach(j[start],to,len(sub(j[mid],j[start])),len(sub(j[end],j[mid])),sub(j[mid],j[start]))
 aim(s,a,sub(r.elbow,j[start]));j=P.pose(s).joints;aim(s,b,sub(r.end,r.elbow),sub(j[end],j[mid]))}
// Changes s: give a bone the world rotation q.
const face=(s,bone,q)=>{s.figure.bones[bone]=qunit(qmul(qinv(P.pose(s).rots[P.BODY[bone][0]]),q))}
const BONE={chest:'spine',neck:'chest',head:'head'}
for(let S of 'RL')Object.assign(BONE,{['elbow'+S]:'upperArm'+S,['hand'+S]:'forearm'+S,['knee'+S]:'thigh'+S,['ankle'+S]:'shin'+S,['toe'+S]:'foot'+S})
const HANDLES=['pelvis',...Object.keys(BONE)]
const holds=(s,S)=>!!s.weapon&&!!s.weapon.secondary&&s.weapon.secondary.hand===S&&s.weapon.primary.hand!==S
// Let go of the sword with the second hand; the arm stays where it is seen.
function release(scene){let s=copy(scene),w=s.weapon;if(!w||!w.secondary)return s
 let S=w.secondary.hand,{joints:j}=P.solve(s);if(holds(s,S)){aim(s,'upperArm'+S,sub(j['elbow'+S],j['shoulder'+S]));aim(s,'forearm'+S,sub(j['hand'+S],j['elbow'+S]));s.figure.bones['hand'+S]=[0,0,0,1]}
 w.secondary=null;return s}
// handle: a joint name or 'tip' (end of the sword). to: the wanted place in the world.
function drag(scene,handle,to){let s=copy(scene),S=handle.slice(-1),j=P.pose(s).joints
 if(handle==='pelvis')s.figure.root.pos=[...to]
 else if(handle==='tip'){if(!s.weapon)return s
  let q=P.pose(s).rots['hand'+s.weapon.primary.hand],now=qmul(q,qunit(s.weapon.rot)),dir=sub(to,j['hand'+s.weapon.primary.hand])
  s.weapon.rot=qunit(qmul(qinv(q),qmul(qfromTo(qrot(now,[0,0,1]),dir),now)))}
 else if(/^hand/.test(handle)){if(holds(s,S))return s                          // this hand follows the sword
  let w=s.weapon&&s.weapon.primary.hand===S?s.weapon:null,q=w&&qmul(P.pose(s).rots['hand'+S],qunit(w.rot))
  limb(s,['shoulder'+S,'elbow'+S,'hand'+S],['upperArm'+S,'forearm'+S],to)
  if(w)w.rot=qunit(qmul(qinv(P.pose(s).rots['hand'+S]),q))}                    // the sword keeps its direction in the world
 else if(/^ankle/.test(handle)){let q=P.pose(s).rots['foot'+S];limb(s,['hip'+S,'knee'+S,'ankle'+S],['thigh'+S,'shin'+S],to);face(s,'foot'+S,q)} // so does the foot
 else aim(s,BONE[handle],sub(to,j[P.BODY[BONE[handle]][1]]))
 return s}
// ---------- camera ----------
function orbit(scene,yaw,pitch){let s=copy(scene),c=s.camera,v=sub(c.pos,c.target),d=len(v),a=Math.atan2(v[0],v[2])+yaw*Math.PI/180
 let e=Math.max(-85,Math.min(85,Math.asin(v[1]/d)*180/Math.PI+pitch))*Math.PI/180
 c.pos=add(c.target,[Math.sin(a)*Math.cos(e)*d,Math.sin(e)*d,Math.cos(a)*Math.cos(e)*d]);return s}
function zoom(scene,k){let s=copy(scene),c=s.camera,v=sub(c.pos,c.target),d=len(v);c.pos=add(c.target,mul(v,Math.max(.6,Math.min(20,d*k))/d));return s}
// Move the camera sideways: what was under the pointer at from is under it at to (page points, at the distance of the target).
function pan(scene,from,to){let s=copy(scene),c=s.camera,m=sub(onPlane(s,from,c.target),onPlane(s,to,c.target));c.pos=add(c.pos,m);c.target=add(c.target,m);return s}
// The point on the line of sight through p that is as deep as world point at.
function onPlane(scene,p,at){let r=P.ray(scene,p);return add(r.pos,mul(r.dir,dot(sub(at,r.pos),r.forward)/dot(r.dir,r.forward)))}
return {aim,limb,drag,orbit,zoom,pan,onPlane,holds,release,copy,HANDLES,BONE}
})()