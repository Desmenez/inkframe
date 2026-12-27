// Starting poses for the 3D figure. Hands are placed by target and turned into bone rotations, so the result is a plain Scene3D.
globalThis.Pose3DPresets=(()=>{
'use strict'
const P=Pose3D,{aim}=Pose3DEdit,{sub,qmul,qinv,qfromTo,fromEuler}=P.math,H=1.7,GRIP=.27,LENGTH=1
const base=()=>({v:1,id:'preset',name:'',stage:{rect:{x:0,y:0,w:800,h:1000}},camera:{pos:[0,1.1,4.6],target:[0,.9,0],roll:0,fovY:35,near:.05},
 figure:{height:H,root:{pos:[0,.53*H,0],rot:[0,0,0,1]},bones:{}},weapon:null})
const bend=(s,o)=>{for(let k in o)s.figure.bones[k]=fromEuler(...o[k])}
// Put the palm on a world point with a straight wrist; the elbow bends towards pole.
function hand(s,S,target,pole){let j=P.pose(s).joints,r=P.reach(j['shoulder'+S],target,.17*H,.195*H,pole)
 aim(s,'upperArm'+S,sub(r.elbow,j['shoulder'+S]));aim(s,'forearm'+S,sub(r.end,r.elbow));s.figure.bones['hand'+S]=[0,0,0,1]}
function sword(s,primary,secondary,dir){let q=P.pose(s).rots['hand'+primary.hand]
 s.weapon={kind:'katana',length:LENGTH,gripLength:GRIP,primary,secondary,rot:qmul(qinv(q),qfromTo([0,0,1],dir))}}
function stand(s){let j=P.pose(s).joints,low=Math.min(j.ankleR[1]-.045*H,j.ankleL[1]-.045*H,j.toeR[1]-.015*H,j.toeL[1]-.015*H);s.figure.root.pos[1]-=low}
const both=[{hand:'R',at:.21},{hand:'L',at:.05}]
const look=(s,angle,height,distance,target,fovY=35)=>{let a=angle*Math.PI/180;Object.assign(s.camera,{target,fovY,pos:[target[0]+Math.sin(a)*distance,height,target[2]+Math.cos(a)*distance]})}

const list=[
['stand','ยืนถือดาบ',s=>{
 bend(s,{spine:[3],chest:[3],thighR:[-20,0,-3],shinR:[16],footR:[4],thighL:[16,0,6],shinL:[12],footL:[-28]});stand(s)
 hand(s,'R',[-.02,1,.42],[-.6,-1,-.2]);aim(s,'upperArmL',[.4,-.9,.1]);sword(s,...both,[.02,.5,.87]);look(s,-38,1.25,4.6,[0,.9,.25])}],
['slash','ฟันลง',s=>{
 bend(s,{spine:[14],chest:[12],head:[-18],thighR:[-62,0,-4],shinR:[58],footR:[4],thighL:[34,0,6],shinL:[14],footL:[-48]});stand(s)
 hand(s,'R',[-.02,.86,.72],[-.6,-1,0]);aim(s,'upperArmL',[.4,-.9,.2]);sword(s,...both,[.03,-.42,.9]);look(s,-62,1.15,5,[0,.75,.45])}],
['thrust','แขนพุ่งเข้ากล้อง',s=>{
 bend(s,{spine:[8,-8],chest:[8,-10],head:[-10,14],thighR:[-34,0,-6],shinR:[34],thighL:[22,0,10],shinL:[14],footL:[-36]});stand(s)
 hand(s,'R',[-.2,1.3,1.2],[-.7,-1,0]);hand(s,'L',[.42,.86,.02],[.8,-.2,-1]);sword(s,{hand:'L',at:.21},null,[.42,-.35,-.8]);look(s,14,1.6,2.5,[0,.95,.15],55)}],
['back','หันหลัง',s=>{
 s.figure.root.rot=fromEuler(0,180)
 bend(s,{chest:[0,6],head:[0,-10],thighR:[-4,0,-6],shinR:[5],thighL:[4,0,6],shinL:[3],footL:[-7]});stand(s)
 hand(s,'R',[.42,.84,-.05],[1,-.4,.6]);hand(s,'L',[-.36,.84,0],[-1,-.3,.6]);sword(s,{hand:'R',at:.21},null,[.42,-.62,-.55]);look(s,0,1.2,4.6,[0,.9,0])}]]
function make(id,rect){let item=list.find(v=>v[0]===id),s=base();s.name=item[1];item[2](s);if(rect)s.stage.rect={...rect};return s}
return {names:list.map(([id,name])=>({id,name})),make,base}
})()
