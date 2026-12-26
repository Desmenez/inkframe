// Browser side of T1-T5. run.py appends this to a disposable copy of index.html.
;(async()=>{
const only=location.hash.slice(1).split(','),tests=[],sent=[],realFetch=window.fetch.bind(window)
window.fetch=(u,o)=>{if(o?.method==='POST')sent.push([u,o.body]);return realFetch(u,o)}
const tell=(path,data)=>realFetch(path,{method:'POST',body:JSON.stringify(data)})
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const until=async(f,ms,step=50)=>{let end=performance.now()+ms;for(;;){let v=await f();if(v)return v;if(performance.now()>end)return false;await sleep(step)}}
class Fail extends Error{}
const check=(ok,info)=>{if(!ok)throw new Fail(info)}
const test=(id,fn)=>tests.push([id,fn])
const last=path=>JSON.parse(sent.findLast(v=>v[0]===path)[1])
const server=async()=>(await realFetch('/canvas')).json()
C.setPointerCapture=()=>{}                       // synthetic pointers cannot be captured

// ---------- synthetic art ----------
function make(over,paint){
 let l=layer('T')
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
  let c=canvas(),x=ctx(c),b=[T,T,0,0];x.translate(-i*T,-j*T);x.fillStyle='black';paint(x)
  let a=x.getImageData(0,0,T,T).data
  for(let k=0;k<T*T;k++)if(a[k*4+3]){let u=k%T,v=k/T|0;b=[Math.min(b[0],u),Math.min(b[1],v),Math.max(b[2],u+1),Math.max(b[3],v+1)]}
  if(b[2])put(l.tiles,[i,j],c,b)}
 return Object.assign(l,over)}
const F=x=>{x.fillRect(300,300,60,700);x.fillRect(300,300,450,60);x.fillRect(300,600,260,60);x.fillRect(700,900,80,80)}
const pose={plain:{x:50,y:400},'rotate 30':{x:500,y:300,r:30},'flip X':{x:1300,y:500,fx:-1},'rotate+flip+scale':{x:1100,y:900,r:-25,fx:-1,s:1.3},'flip Y small':{x:100,y:2200,fy:-1,s:.7}}
const hard={x:1200,y:300,r:-25,s:1.1,fx:-1}
async function reset(l){
 await serial;candidate=null;restoring=false;before=false;paths=[];brushEdit=false;drawing=null;g=null;space=false;select57=false;mode=''
 lockAI(false);$('maskPanel').hidden=true;if(libraryDialog.open)libraryDialog.close()
 rev=(await server())?.revision||0
 d={w:1600,h:3000,slice:1280,layers:[l],versions:[],revision:rev};n=0;undo=[];redo=[];finish();choose('G-Pen')
 await save();check(!dirty,'setup save failed: '+$('status').textContent)}
async function shot(ls){
 let c=canvas(800,1500),a=[ctx(c),800,1500,.5,0,0,ls];await Promise.all(render(...a));render(...a)
 let p=ctx(c).getImageData(0,0,800,1500).data,o={p,m:0,l:1e9,t:1e9,r:0,b:0},sx=0
 for(let i=0;i<p.length/4;i++)if(p[i*4]<128){let x=i%800,y=i/800|0;o.m++;sx+=x;o.l=Math.min(o.l,x);o.t=Math.min(o.t,y);o.r=Math.max(o.r,x+1);o.b=Math.max(o.b,y+1)}
 o.fx=(sx/o.m-o.l)/(o.r-o.l);for(let k of 'ltrb')o[k]*=2;return o}
const differ=(a,b)=>{let c=0;for(let i=0;i<a.p.length;i+=4)if(Math.abs(a.p[i]-b.p[i])>127)c++;return c}
const freeze=l=>JSON.stringify(l,(k,v)=>k==='visible'?undefined:v)
function panel({pack='base',subject='free',dir='auto',kind='full',crop,prompt='test',seed=3230917364,action='',set={}}={}){
 $('pack58').value=pack;$('subject57').value=subject;subject57();preset58()
 $('dir58').value=dir;$('kind').value=kind;if(crop)$('crop57').value=crop;$('promptAI').value=prompt;$('seedAI').value=seed;$('action58').value=action;for(let k in set)$(k).value=set[k];plan57()}
async function run(opts){if(opts)panel(opts);await generateAI();if(!candidate)throw Error('no candidate: '+$('notice').textContent);return candidate}
async function repair(path,w=80){
 $('repairStart').click();paths=[{w,p:path}];$('repairRun').click()
 if(!await until(()=>candidate,8000))throw Error('repair: '+$('notice').textContent);return candidate}
const mask=l=>{let c=canvas();ctx(c).fillRect(300,300,212,100);put(l.mask,'0,0',c,[300,300,512,400]);return l}

// ---------- T1 geometry and layer separation ----------
for(let [name,o] of Object.entries(pose))for(let crop of ['all','smart','manual'])test('T1.1 AI result position: '+name+' / '+crop,async()=>{
 await reset(make(o,F));let a=await shot(d.layers)
 if(crop==='manual')region57={x:250,y:250,r:800,b:1010,id:L().id}
 let c=await run({crop}),k=differ(a,await shot([c]));check(a.m>5000,'test art missing');check(!k,k+' px differ')})
test('T1.2 AI result position with a layer mask',async()=>{
 await reset(mask(make(hard,F)));let a=await shot(d.layers),k=differ(a,await shot([await run({crop:'all'})]));check(!k,k+' px differ')})
for(let copy of [false,true])test('T1.3 Lasso on rotated, flipped, masked layer: '+(copy?'copy':'cut'),async()=>{
 await reset(mask(make(hard,F)));let a=await shot(d.layers);$('copyOnly').checked=copy
 region54([{x:250,y:250},{x:600,y:250},{x:600,y:700},{x:250,y:700}],false);$('copyOnly').checked=false
 check(d.layers.length===2,'no new layer');let k=differ(a,await shot(d.layers));check(!k,k+' px differ')
 let rest=await shot([d.layers[0]]),part=await shot([d.layers[1]])
 check(part.m>2000,'selection empty');check(copy?rest.m===a.m:rest.m<a.m-2000,'source ink '+a.m+' -> '+rest.m)})
test('T1.4 AI repair position on rotated, flipped layer',async()=>{
 await reset(make(hard,F));let a=await shot(d.layers),k=differ(a,await shot([await repair([{x:320,y:500},{x:340,y:620}])]));check(!k,k+' px differ')})
test('T1.5 generate, cancel and accept never change the source layer',async()=>{
 await reset(make(hard,F));let src=L(),was=freeze(src),px=await shot([src])
 await run({crop:'all'});check(d.layers.length===1&&L()===src&&freeze(src)===was,'changed by preview')
 $('cancelAI').click();check(!candidate&&d.layers.length===1&&freeze(L())===was&&L().visible,'changed by cancel')
 await run();$('accept').click();await until(()=>!dirty,4000)
 check(d.layers.length===2&&n===1,'result is not a new layer above');check(freeze(d.layers[0])===was,'changed by accept')
 check(!differ(px,await shot([{...d.layers[0],visible:true}])),'source pixels changed')
 $('undo').click();check(d.layers.length===1&&L().visible&&freeze(L())===was,'undo did not restore the source')})
test('T1.6 AI sees the layer the way the screen shows it: flip X [A2]',async()=>{
 await reset(make(pose['flip X'],F));let a=await shot(d.layers);await run({subject:'human',dir:'left',crop:'all'})
 let im=new Image();im.src=last('/generate').image;await im.decode();let w=im.width,h=im.height,c=canvas(w,h);ctx(c).drawImage(im,0,0)
 let p=ctx(c).getImageData(0,0,w,h).data,m=0,s=0,l=w,r=0;for(let i=0;i<w*h;i++)if(p[i*4]<128){let x=i%w;m++;s+=x;l=Math.min(l,x);r=Math.max(r,x+1)}
 let f=(s/m-l)/(r-l);check(Math.abs(f-a.fx)<.05,'ink balance: screen '+a.fx.toFixed(2)+', sent to AI '+f.toFixed(2)+' (mirrored)')})
// what the AI got, mapped back onto the page: must be the picture on the screen (every pixel, not only the balance of the ink)
const pic=async u=>{let im=new Image();im.src=u;await im.decode();return im}
const asSeen=(im,f)=>{let c=canvas(800,1500),x=ctx(c),W=im.width,H=im.height,s=Math.min(W/(f.r-f.x),H/(f.b-f.y))*.94;x.fillStyle='white';x.fillRect(0,0,800,1500);x.scale(.5,.5);x.beginPath();x.rect(f.x,f.y,f.r-f.x,f.b-f.y);x.clip()
 x.drawImage(im,f.x-(W-(f.r-f.x)*s)/2/s,f.y-(H-(f.b-f.y)*s)/2/s,W/s,H/s);return {p:x.getImageData(0,0,800,1500).data}}
const inkBox=l=>{let b=bounds(l),p=[[b.x,b.y],[b.r,b.y],[b.x,b.b],[b.r,b.b]].map(v=>world(l,...v)),X=p.map(v=>v.x),Y=p.map(v=>v.y),e=1e-6;return {x:Math.floor(Math.min(...X)+e),y:Math.floor(Math.min(...Y)+e),r:Math.ceil(Math.max(...X)-e),b:Math.ceil(Math.max(...Y)-e)}}
const near=(a,b)=>{let c=0;for(let y=2;y<1498;y++)for(let x=2;x<798;x++){let i=(y*800+x)*4,v=a.p[i]>127,hit=false;for(let q=-1;q<2&&!hit;q++)for(let r=-1;r<2;r++)if(b.p[i+(q*800+r)*4]>127===v){hit=true;break}if(!hit)c++}return c} // forgives 1 px (2 px of the page) at an edge
const flips={'flip X':pose['flip X'],'flip Y':{x:300,y:1500,fy:-1},'rotate 30':pose['rotate 30'],'rotate 180':{x:1200,y:1500,r:180},'scale 1.4':{x:20,y:100,s:1.4},'scale .4':{x:200,y:300,s:.4},'rotate+flip+scale':pose['rotate+flip+scale'],'rotate+flip Y+scale':{x:300,y:1700,r:40,fy:-1,s:.8}}
for(let [name,o] of Object.entries(flips))test('T1.7 sent picture and result both match the screen: '+name+' [A2]',async()=>{
 await reset(make(o,F));let src=L(),was=freeze(src),a=await shot(d.layers),c=await run({crop:'all'}),im=await pic(last('/generate').image)
 let k=near(a,asSeen(im,inkBox(src)))+near(asSeen(im,inkBox(src)),a);check(!k,'sent picture: '+k+' px differ from the screen')
 k=differ(a,await shot([c]));check(!k,'result: '+k+' px differ');check([c.x,c.y,c.s,c.r,c.fx,c.fy].join()==='0,0,1,0,1,1','result is not in page coordinates')
 $('accept').click();await until(()=>!dirty,4000);check(freeze(d.layers[0])===was,'source changed');k=differ(a,await shot([d.layers[1]]));check(!k,'accepted: '+k+' px differ')})
test('T1.8 a moved, otherwise untouched layer sends the very same picture as before [A2]',async()=>{
 for(let o of [{},{x:50,y:400},{x:-33.4,y:17.7}]){await reset(make(o,F));let l=L(),b=bounds(l),w=b.r-b.x,h=b.b-b.y,crop=canvas(w,h),a=[ctx(crop),w,h,1,-b.x,-b.y,[{...l,x:0,y:0}],false,true];await Promise.all(render(...a));render(...a)
 let q=w/h,W=Math.round(Math.sqrt(921600*q)/64)*64,H=Math.round(Math.sqrt(921600/q)/64)*64,s=Math.min(W/w,H/h)*.94,c=canvas(W,H),x=ctx(c);x.fillStyle='white';x.fillRect(0,0,W,H);x.drawImage(crop,(W-w*s)/2,(H-h*s)/2,w*s,h*s)
 let r=await run({crop:'all'});check(last('/generate').image===c.toDataURL(),'sent picture changed at '+o.x);check(r.x===l.x&&r.y===l.y,'result moved');$('cancelAI').click()}})
test('T1.9 chosen region on a turned, flipped, scaled layer: only the region changes [A2]',async()=>{
 await reset(mask(make(hard,F)));let src=L(),a=await shot(d.layers);region57={x:480,y:560,r:800,b:1010,id:src.id};let c=await run({crop:'manual'})
 check(c.s===src.s&&c.r===src.r&&c.x===src.x,'the rest of the drawing was redrawn');check(c.tiles['0,1'].id!==src.tiles['0,1'].id&&c.tiles['0,0'].id===src.tiles['0,0'].id,'tiles');let k0=differ(a,await shot([c]));check(!k0,'position: '+k0+' px differ')
 let sent=await pic(last('/generate').image),k=canvas(sent.width,sent.height);ctx(k).drawImage(sent,0,0);let ink=ctx(k).getImageData(0,0,k.width,k.height).data.filter((v,i)=>i%4===0&&v<128).length;check(ink>3000,'nothing sent')
 let part=make(hard,x=>{x.beginPath();x.rect(480,560,320,450);x.clip();F(x)}),seen=asSeen(sent,inkBox({...part,tiles:{'0,0':{box:[480,560,800,1010]}}})),want=await shot([part]),m=near(want,seen)+near(seen,want);check(!m,'sent picture: '+m+' px differ from the screen')
 let p=ctx(images.get(c.tiles['0,1'].id)).getImageData(0,0,T,T).data,q=canvas();ctx(q).drawImage(composite(src,'0,1'),0,0);let o=ctx(q).getImageData(0,0,T,T).data,bad=0
 for(let i=0;i<T*T;i++)if(i%T<480||(i/T|0)<48)for(let v=0;v<4;v++)if(p[i*4+v]!==o[i*4+v])bad++
 check(!bad,bad+' values outside the region changed')})
test('T1.10 cutting the background: a flipped layer is sent as seen, a scaled one keeps its pixels [A2]',async()=>{
 for(let o of [pose['flip X'],{x:20,y:100,s:.5}]){await reset(make(o,x=>{x.fillStyle='white';x.fillRect(300,300,480,700);x.fillStyle='black';F(x)}));let a=await shot(d.layers),b=bounds(L()),c=await run({kind:'cut',crop:'all'}),im=await pic(last('/cut').source),k=canvas(im.width,im.height),x=ctx(k);x.drawImage(im,0,0)
 check(im.width===b.r-b.x,'width '+im.width);if(o.fx){let p=x.getImageData(0,0,k.width,1).data;check(p[0]>200&&p[(k.width-1)*4]<50,'sent mirrored')}
 let q=differ(a,await shot([c]));check(!q,q+' px differ');$('cancelAI').click()}})
test('T1.11 a picture made from a faint sketch has opacity 100%, the sketch stays faint [A4]',async()=>{
 for(let [o,crop] of [[pose.plain,'all'],[pose['rotate+flip+scale'],'all'],[pose['rotate 30'],'manual']]){await reset(make({...o,alpha:20,blend:'multiply'},F));let src=L(),was=freeze(src),full=await shot([{...src,alpha:100}])
  if(crop==='manual')region57={x:250,y:250,r:800,b:1010,id:src.id};let c=await run({crop});check(c.alpha===100,'preview opacity '+c.alpha);check(c.blend===(crop==='manual'?'multiply':'source-over'),'preview blend '+c.blend)
  let k=differ(full,await shot([c]));check(!k,'result: '+k+' px differ from a full black drawing');$('accept').click();await until(()=>!dirty,4000);let saved=await server()
  check(saved.layers[1].alpha===100&&$('alpha').value==='100','accepted opacity '+saved.layers[1].alpha);check(saved.layers[0].alpha===20&&freeze(d.layers[0])===was,'the sketch changed');check(saved.versions[0].alpha===20&&saved.versions[1].alpha===100,'old versions: '+saved.versions.map(v=>v.alpha))
  let a=await openAsset();check(a.alpha===100,'stored picture '+a.alpha);libraryDialog.close()
  $('undo').click();check(d.layers.length===1&&freeze(L())===was,'undo')}})
test('T1.12 repairing and cutting the background keep the opacity of the drawing [A4]',async()=>{
 await reset(make({...pose.plain,alpha:35},F));let c=await repair([{x:320,y:500},{x:340,y:620}]);check(c.alpha===35,'repair '+c.alpha);$('cancelAI').click();$('exitMask').click()
 for(let o of [pose.plain,pose['flip X']]){await reset(make({...o,alpha:35},F));c=await run({kind:'cut',crop:'all'});check(c.alpha===35&&L().alpha===35,'cut '+c.alpha);$('cancelAI').click()}})
// old versions: the mock AI returns the sketch, so an old version and the current picture must cover each other
const old=i=>{if(candidate)$('cancelAI').click();let o=[...$('versions').options].find(o=>+o.value===i);check(o,'version '+i+' is not offered');$('versions').value=i;$('recall').click();check(candidate&&JSON.stringify(candidate.tiles)===JSON.stringify(d.versions[i].tiles),'not the chosen version');return candidate}
const accept=async()=>{$('accept').click();check(await until(()=>!dirty,4000),'not saved');return L()}
const cover=async(a,l,info)=>{let b=await shot([l]),k=near(a,b)+near(b,a);check(a.m>1500&&!k,info+': '+k+' px differ')}
const set=(id,v)=>{$(id).value=v;$(id).onchange({target:$(id)})}
for(let [name,o] of Object.entries(pose))test('T1.13 old version, nothing moved: back at the very same place: '+name+' [H1]',async()=>{
 await reset(make(o,F));let src=structuredClone(L()),a=await shot([src]);await run({crop:'all'});await accept()
 let k=differ(a,await shot([old(0)]));check(!k,'sketch: '+k+' px differ');await accept();k=differ(a,await shot([old(1)]));check(!k,'AI picture: '+k+' px differ')
 await accept();await cover(a,old(0),'sketch again')})
for(let [name,o] of Object.entries(pose))test('T1.14 old version follows a moved layer: '+name+' [H1]',async()=>{
 await reset(make(o,F));let src=structuredClone(L());await run({crop:'all'});await accept();edit(()=>{L().x+=-64;L().y+=130})
 await cover(await shot([{...src,x:src.x-64,y:src.y+130}]),old(0),'sketch');let was=JSON.stringify(d);await accept()
 $('undo').click();check(JSON.stringify(d)===was,'undo');$('redo').click();await save()
 d=await server();n=1;await cover(await shot([{...src,x:src.x-64,y:src.y+130}]),d.layers[2],'after saving and opening');n=2;edit(()=>{L().x+=40;L().y-=22})
 await cover(await shot([{...src,x:src.x-24,y:src.y+108}]),old(1),'AI picture after a second move')})
for(let [name,o] of Object.entries(pose))test('T1.15 old version follows turn, scale and flip, also over two AI pictures: '+name+' [H1]',async()=>{
 await reset(make(o,F));edit(()=>{L().x+=700-pivot(L()).x;L().y+=1400-pivot(L()).y});await run({crop:'all'});await accept();set('angle',40);set('scale',60);$('flipX').click()
 let a=await shot([L()]);await cover(a,old(0),'sketch');$('cancelAI').click();await run({crop:'all'});await accept()
 for(let i of [0,1,2,3])await cover(a,old(i),'version '+i);$('cancelAI').click();$('flipY').click();set('angle',-75);edit(()=>L().y+=300);a=await shot([L()])
 for(let i of [0,1,2,3])await cover(a,old(i),'after more changes, version '+i)})
test('T1.16 old version after a repair, a chosen region and Copy [H1]',async()=>{
 await reset(make(pose['rotate+flip+scale'],F));await run({crop:'all'});await accept();edit(()=>L().y+=90);await repair([{x:700,y:1100},{x:720,y:1160}]);await accept()
 set('angle',20);let a=await shot([L()]);await cover(a,old(0),'after a repair');$('cancelAI').click();let b=inkBox(L()),c=bounds(L());region57={...c,id:L().id};await run({crop:'manual'});await accept();await cover(a,old(0),'after a chosen region');$('cancelAI').click()
 $('copy').click();edit(()=>L().x-=120);await cover(await shot([L()]),old(+$('versions').options[0].value),'copy')})
test('T1.17 work of 0.5.9, without a reference: old version follows the current layer [H1]',async()=>{
 for(let o of Object.values(pose)){await reset(make(o,F));let src=structuredClone(L()),out={...structuredClone(src),id:uid(),family:src.id,name:'T · AI'}
 edit(()=>{archive(src);archive(out);L().visible=false;d.layers.push(out);n=1});await cover(await shot([src]),old(0),'not moved');$('cancelAI').click()
 edit(()=>{L().x+=33;L().y-=70});await cover(await shot([{...src,x:src.x+33,y:src.y-70}]),old(0),'moved');$('cancelAI').click();set('angle',(L().r+90)%360);set('scale',50);await cover(await shot([L()]),old(0),'turned')
 $('cancelAI').click();check(!('home' in L()),'old work was rewritten')}})
test('T1.18 an old version never lands outside the page, a faraway one stays when nothing moved [H1]',async()=>{
 let dot=x=>x.fillRect(20,20,100,100);for(let [dx,dy] of [[-700,0],[0,-900],[-700,-900],[-90,0]]){await reset(make({},dot));let src=structuredClone(L()),out={...make({},x=>x.fillRect(20,20,1200,1200)),family:src.id}
 edit(()=>{archive(src);archive(out);L().visible=false;d.layers.push(out);n=1});edit(()=>{L().x+=dx;L().y+=dy});let was=JSON.stringify(d),c=old(0),s=await shot([c]);check(s.m===2500,'only '+s.m+' of 2500 px are on the page at '+[dx,dy])
 check(/เลื่อนกลับ/.test($('notice').textContent),'not told: '+$('notice').textContent);await accept();$('undo').click();check(JSON.stringify(d)===was,'undo')
 $('redo').click();let a=await shot([L()]);await cover(a,old(0),'same version again')
 $('cancelAI').click()}
 await reset(make({x:-110,y:40},dot));let src=structuredClone(L());await run({crop:'all'});await accept();let c=old(0);check(c.x===-110&&c.y===40,'moved without need to '+[c.x,c.y])})
// a layer enlarged so far that its size on the page is over 40 million px. The page is as large as the layer, "wide" looks at all of it.
const big=x=>{x.fillRect(100,100,300,1100);x.fillRect(100,100,1100,250);x.fillRect(100,600,700,200);x.fillRect(900,900,300,300)} // 1100 x 1100
const huge={'scale 6':{s:6},'rotate+flip X':{s:6,r:30,fx:-1},'flip Y':{s:6.5,fy:-1},'rotate+flip Y, 30 times':{s:30,r:-50,fy:-1}}
async function wide(l){let c=canvas(800,800),a=[ctx(c),800,800,800/d.w,0,0,[l]];await Promise.all(render(...a));render(...a);let p=ctx(c).getImageData(0,0,800,800).data,o={p,m:0};for(let i=0;i<p.length;i+=4)if(p[i]<128)o.m++;return o}
// 160: this far zoomed out, a line between two tiles can be 128, half grey
const alike=(a,b)=>{let c=0;for(let y=2;y<798;y++)for(let x=2;x<798;x++){let i=(y*800+x)*4,v=a.p[i]>160,hit=false;for(let q=-1;q<2&&!hit;q++)for(let r=-1;r<2;r++)if(b.p[i+(q*800+r)*4]>160===v){hit=true;break}if(!hit)c++}return c}
const fits=async(a,l,info)=>{let b=await wide(l),k=alike(a,b)+alike(b,a);check(a.m>50000&&!k,info+': '+k+' px differ')}
const held=l=>{let b=bounds(l);return [b.r-b.x,b.b-b.y]}
async function enlarge(o,paint=big){await reset(make(o,paint));let l=L();d.w=d.h=Math.ceil(1700*l.s);let p=pivot(l);l.x+=d.w/2-p.x;l.y+=d.h/2-p.y;await save();return l}
for(let [name,o] of Object.entries(huge))test('T1.19 a layer enlarged over the limit can be generated, same place and size: '+name+' [G1]',async()=>{
 let src=await enlarge(o),was=freeze(src),a=await wide(src),c=await run({crop:'all'}),[w,h]=held(c);check(w*h<=4e7&&w*h>3.9e7&&Math.max(w,h)<=16384,'stored '+[w,h]);check(c.s>1&&!c.x&&!c.y&&!c.r,'transform '+[c.x,c.y,c.s,c.r])
 await fits(a,c,'result');check(Number.isInteger(c.s*T),'tile edges between page px: '+c.s)
 let ink=canvas(1200,1200),ix=ctx(ink),mid=world(src,250,650),at=Math.round(mid.x/c.s/T)*T*c.s-600,down=Math.round(mid.y/c.s/T)*T*c.s-600;render(ix,1200,1200,1,-at,-down,[c]);let px=ix.getImageData(0,598,1200,4).data,line=ix.getImageData(598,0,4,1200).data
 for(let v of [px,line])for(let i=4;i<v.length;i+=4)if(v[i]>40&&v[i]<215&&Math.min(v[i-4],255)<40&&v[i+4]<40)check(false,'a fine line between two tiles')
 let im=await pic(last('/generate').image),e=canvas(800,800),x=ctx(e),f=inkBox(src),W=im.width,H=im.height,s=Math.min(W/(f.r-f.x),H/(f.b-f.y))*.94;x.fillStyle='white';x.fillRect(0,0,800,800);x.scale(800/d.w,800/d.w);x.drawImage(im,(f.x+f.r-W/s)/2,(f.y+f.b-H/s)/2,W/s,H/s)
 let seen={p:x.getImageData(0,0,800,800).data},k=alike(a,seen)+alike(seen,a);check(!k,'sent picture: '+k+' px differ from the screen')
 await accept();check(freeze(d.layers[0])===was,'source changed');await fits(a,old(0),'old version');$('cancelAI').click()
 set('angle',(L().r+25)%360);$('flipX').click();edit(()=>{L().s*=.7;L().x+=99});let b=await wide(L());await fits(b,old(0),'old version after changes');await accept();await fits(b,old(1),'AI picture again');$('cancelAI').click();check(freeze(d.layers[0])===was,'source changed later')})
test('T1.20 cutting the background and a chosen region on a layer enlarged over the limit [G1]',async()=>{
 let src,a,c,paper=x=>{x.fillStyle='white';x.fillRect(100,100,1100,1100);x.fillStyle='black';big(x)},usual=window.fetch
 // the mock cut paints empty (transparent) corners and edges black, so here the picture comes back as it was sent
 for(let name of ['flip Y','rotate+flip X']){src=await enlarge(huge[name],paper);a=await wide(src);window.fetch=(u,o)=>u==='/cut'?Promise.resolve(new Response(JSON.parse(o.body).source)):usual(u,o)
  try{c=await run({kind:'cut',crop:'all'})}finally{window.fetch=usual}let [w,h]=held(c);check(w*h<=4e7&&c.s>1,'stored '+[w,h]+' scale '+c.s);await fits(a,c,'cut '+name);await accept();await fits(a,old(0),'cut, old version '+name);$('cancelAI').click()}
 for(let o of [huge['scale 6'],huge['rotate+flip X']]){src=await enlarge(o);a=await wide(src);region57={x:50,y:560,r:1250,b:1250,id:src.id};if(!o.r)region57.y=60;let q=docBox(src,region57);check((q.r-q.x)*(q.b-q.y)>4e7,'setup: region is under the limit')
  c=await run({crop:'manual'});check([c.s,c.r,c.x,c.y,c.fx].join()===[src.s,src.r,src.x,src.y,src.fx].join(),'region: the layer moved');await fits(a,c,'region');if(o.r)check(c.tiles['0,0'].id===src.tiles['0,0'].id||c.tiles['1,0'].id===src.tiles['1,0'].id,'the rest was redrawn')
  await accept();await fits(a,old(0),'region, old version');$('cancelAI').click()}})
test('T1.21 up to the limit nothing changes: one stored px is one page px [G1]',async()=>{
 for(let o of [{s:5.7},{s:3.9,r:45,fx:-1}]){let src=await enlarge(o),f=inkBox(src),c=await run({crop:'all'}),b=bounds(c);check(c.s===1&&[b.x,b.y,b.r,b.b].join()===[f.x,f.y,f.r,f.b].join(),'scale '+c.s+' box '+[b.x,b.y,b.r,b.b]+' page '+[f.x,f.y,f.r,f.b]);$('cancelAI').click()}})

// ---------- small bugs before 0.5.10 ----------
// layers are named A, B, C from the bottom; the list shows the top one first
const dropOn=(row,dt)=>{let e=new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt});$('list').children[row].dispatchEvent(e);return e}
test('T1.22 things dropped on the layer list move no layer, dragging a layer still does [D1]',async()=>{
 await reset({...layer('A')});edit(()=>d.layers.push(layer('B'),layer('C')));await save();let was=JSON.stringify(d),steps=undo.length
 let file=new DataTransfer();file.items.add(new File(['x'],'x.png',{type:'image/png'}));let foreign={'a file':file}
 for(let t of ['','hello','1','2']){let dt=new DataTransfer();if(t)dt.setData('text/plain',t);foreign['text "'+t+'"']=dt}
 for(let [name,dt] of Object.entries(foreign))for(let row of [0,1,2]){let e=dropOn(row,dt);check(JSON.stringify(d)===was&&undo.length===steps&&!dirty,name+' on row '+row+': '+d.layers.map(l=>l.name));check(e.defaultPrevented,'the browser would open '+name)}
 let drag=(from,to)=>{let dt=new DataTransfer();$('list').children[from].dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));dropOn(to,dt)}
 drag(1,1);check(undo.length===steps&&!dirty,'dropped on itself: counted as a change')
 drag(2,0);check(d.layers.map(l=>l.name).join('')==='BCA'&&L().name==='A','from bottom to top: '+d.layers.map(l=>l.name));drag(0,1);check(d.layers.map(l=>l.name).join('')==='BAC','one down: '+d.layers.map(l=>l.name))
 $('undo').click();$('undo').click();check(d.layers.map(l=>l.name).join('')==='ABC','undo')})

test('T1.23 a click with Move changes nothing and keeps Redo, a drag is one step [M1]',async()=>{
 await reset(make({x:50,y:400},F));edit(()=>L().name='next');$('undo').click();await save();choose('Move');let was=JSON.stringify(d),v=version,up=q=>{fire('pointerup',q);fire('lostpointercapture',q)}
 for(let still of [false,true]){fire('pointerdown',{x:400,y:400});if(still)fire('pointermove',{x:400,y:400});up({x:400,y:400})
  check(redo.length===1&&!undo.length,'Redo is gone after a click');check(!dirty&&version===v&&JSON.stringify(d)===was,'a click counts as a change');check(!g,'the gesture did not end')}
 $('redo').click();check(L().name==='next','Redo does nothing');$('undo').click();await save()
 let x=L().x,y=L().y;fire('pointerdown',{x:400,y:400});fire('pointermove',{x:430,y:400});fire('pointermove',{x:430,y:460});up({x:430,y:460})
 check(Math.abs(L().x-x-30/z)<1e-6&&Math.abs(L().y-y-60/z)<1e-6,'moved to '+[L().x,L().y]);check(undo.length===1&&!redo.length&&dirty,'a drag must be one step: '+undo.length)
 $('undo').click();check(L().x===x&&L().y===y,'undo');$('redo').click();check(L().y>y,'redo');await save();check((await server()).layers[0].y===L().y,'not saved');choose('G-Pen')})

const offered=()=>[...$('versions').options].map(o=>+o.value),pictures=l=>JSON.stringify(Object.values(l.tiles).map(t=>t.id))
test('T1.24 a copy has a history of its own: old versions stay, new ones do not mix [C1]',async()=>{
 await reset(make({x:50,y:400},F));await run({crop:'all'});await accept();let origin=L().id,a=offered(),was=a.map(i=>pictures(d.versions[i]));check(a.length===2,'setup: '+a.length+' versions')
 let before=JSON.stringify(d);$('copy').click();let copy=L().id,b=offered();check(b.length===2&&!b.some(i=>a.includes(i)),'the copy offers '+b+', the original '+a);check(b.map(i=>pictures(d.versions[i])).join()===was.join(),'other old versions than the original')
 $('undo').click();check(JSON.stringify(d)===before,'undo leaves something behind');$('redo').click();n=d.layers.findIndex(l=>l.id===copy);refresh()
 edit(()=>L().x+=200);await run({crop:'all'});await accept();check(offered().length===4,'the copy has '+offered().length+' versions after another picture')
 n=d.layers.findIndex(l=>l.id===origin);refresh();check(offered().join()===a.join(),'the original now offers '+offered())
 await run({crop:'all'});await accept();check(offered().length===4,'original: '+offered().length)
 await save();d=await server();n=d.layers.findIndex(l=>l.id===copy);refresh();check(offered().length===4,'after opening again: '+offered().length)
 let s=await shot([{...L(),visible:true}]);for(let i of offered().slice(0,2))await cover(s,old(i),'old version '+i+' of the copy');$('cancelAI').click()
 $('copy').click();check(offered().length===4,'copy of a copy: '+offered().length)})
test('T1.25 copies: a layer without old versions, and a project whose copy still shares its history [C1]',async()=>{
 await reset(make({x:50,y:400},F));$('copy').click();check(!offered().length&&$('historyBox').hidden&&!d.versions.length,'versions out of nothing')
 delete d.versions;$('copy').click();check(d.layers.length===3,'project without a version list');await save();check(!dirty,'not saved')
 await reset(make({x:50,y:400},F));await run({crop:'all'});await accept();edit(()=>d.layers.push({...structuredClone(L()),id:uid(),name:'copy by 0.5.9'}));await save();let was=JSON.stringify((await server()).versions)
 await start();check(d.layers.length===3&&JSON.stringify(d.versions)===was,'the old project was rewritten');n=2;refresh();check(offered().length===2,'old copy: '+offered().length);let s=await shot([L()]);await cover(s,old(0),'old copy');$('cancelAI').click()})

// the box of the ink itself, read from the pixels of every tile
const inkOf=l=>{let b=[1e9,1e9,-1e9,-1e9];for(let [k,t] of Object.entries(l.tiles)){let [i,j]=k.split(',').map(Number),c=canvas();ctx(c).drawImage(images.get(t.id),0,0);let a=ctx(c).getImageData(0,0,T,T).data
 for(let q=0;q<T*T;q++)if(a[q*4+3]){let x=i*T+q%T,y=j*T+(q/T|0);b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x+1),Math.max(b[3],y+1)]}}return b.join()}
const boxOf=l=>{let b=bounds(l);return b?[b.x,b.y,b.r,b.b].join():'none'}
test('T1.26 cutting a part out: the box of the layer follows the ink that is left, also with undo and redo [B1]',async()=>{
 await reset(make({x:50,y:400},F));let was=boxOf(L());check(was==='300,300,780,1000','setup '+was);let cut=(x,y,r,b)=>region54([{x,y},{x:r,y},{x:r,y:b},{x,y:b}],false)
 cut(650,860,900,1010);let part=d.layers[1],rest=d.layers[0];check(boxOf(part)==='700,900,780,980','cut out part: '+boxOf(part));check(boxOf(rest)===inkOf(rest)&&boxOf(rest)==='300,300,750,1000','rest: '+boxOf(rest)+', ink '+inkOf(rest))
 let after=JSON.stringify(d);$('undo').click();check(boxOf(L())===was,'undo '+boxOf(L()));$('redo').click();check(JSON.stringify(d)===after,'redo');await save();check(boxOf((await server()).layers[0])==='300,300,750,1000','saved '+boxOf((await server()).layers[0]))
 n=0;cut(200,200,900,1100);check(!Object.keys(d.layers[0].tiles).length&&boxOf(d.layers[0])==='none','all cut out, the box is '+boxOf(d.layers[0]));check($('info').textContent.length>0,'info')
 $('undo').click();n=0;refresh();$('copyOnly').checked=true;try{cut(650,860,900,1010)}finally{$('copyOnly').checked=false};check(boxOf(d.layers[0])==='300,300,750,1000','copy changed the source')
 await reset(make({},x=>{x.lineWidth=10;x.strokeRect(100,100,300,300)}));region54([{x:250,y:250}],true);check(boxOf(L())==='95,95,405,405'&&boxOf(L())===inkOf(L()),'filled '+boxOf(L()))})
test('T1.27 erasing: the box shrinks after the stroke, also with undo and redo; an emptied layer has none [B1]',async()=>{
 await reset(make({},F));let was=boxOf(L()),rub=ps=>{let at=(t,p)=>{let q=world(L(),...p);fire(t,{x:q.x*z+ox,y:q.y*z+oy})};at('pointerdown',ps[0]);for(let p of ps)at('pointermove',p);at('pointerup',ps.at(-1));at('lostpointercapture',ps.at(-1))},wide=$('size').value
 choose('Eraser');let keep=size;size=200;try{
  rub([[700,940],[800,940]]);check(boxOf(L())===inkOf(L())&&boxOf(L())!==was,'box '+boxOf(L())+', ink '+inkOf(L()));let one=boxOf(L());$('undo').click();check(boxOf(L())===was,'undo '+boxOf(L()));$('redo').click();check(boxOf(L())===one,'redo '+boxOf(L()))
  await save();check(boxOf((await server()).layers[0])===one,'saved');
  await reset(make({x:30,y:200},x=>x.fillRect(480,480,60,60)));choose('Eraser');size=150;was=boxOf(L());check(Object.keys(L().tiles).length===4,'setup');rub([[470,510],[550,510]]);check(!Object.keys(L().tiles).length&&boxOf(L())==='none','emptied layer: '+boxOf(L())+', ink '+inkOf(L()));check($('info').textContent.startsWith('ชั้นว่าง'),$('info').textContent)
  $('undo').click();check(boxOf(L())===was,'undo of all: '+boxOf(L()));$('redo').click();await save();check(!dirty,'not saved')}finally{size=keep;choose('G-Pen')}})
test('T1.28 drawing never reads pixels, erasing only once at the end of the stroke [B1]',async()=>{
 await reset(make({},F));let proto=CanvasRenderingContext2D.prototype,real=proto.getImageData,count=0
 try{for(let t of ['G-Pen','Eraser']){choose(t);proto.getImageData=function(...a){if(this.canvas.width===T)count++;return real.apply(this,a)};count=0
  fire('pointerdown',{x:300,y:200});for(let i=0;i<30;i++){fire('pointermove',{x:300+i*6,y:200+i*4});penRender()}check(count===0,t+': '+count+' reads during the stroke')
  let tiles=g.tiles.size;fire('pointerup',{x:480,y:320});fire('lostpointercapture',{x:480,y:320});check(count===(t==='Eraser'?tiles:0),t+': '+count+' reads at the end for '+tiles+' tiles')}}finally{proto.getImageData=real;choose('G-Pen')}})

// repairing: what the AI got is put back onto the page with the help of the mask that was sent; both must match the screen
const strokes=[{x:320,y:480},{x:350,y:620},{x:480,y:630}],turns={'flip X':pose['flip X'],'flip Y':flips['flip Y'],'rotate 30':pose['rotate 30'],'rotate 180':flips['rotate 180'],'rotate+flip+scale':pose['rotate+flip+scale'],'flip Y small':pose['flip Y small'],plain:pose.plain}
const inkBounds=(p,W,H,hit)=>{let b=[1e9,1e9,-1,-1];for(let i=0;i<W*H;i++)if(hit(p[i*4])){let x=i%W,y=i/W|0;b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x+1),Math.max(b[3],y+1)]}return b}
const pixels=im=>{let c=canvas(im.width,im.height),x=ctx(c);x.drawImage(im,0,0);return x.getImageData(0,0,im.width,im.height).data}
const painted=(o,w,extra)=>make({...o},x=>{extra?.(x);traceMask(x,{w,p:strokes},'black')})
for(let [name,o] of Object.entries(turns))test('T1.29 repair: the AI sees the layer and the strokes as on the screen: '+name+' [A5]',async()=>{
 await reset(mask(make({...o,alpha:60},F)));let src=L(),was=freeze(src),full={...src,alpha:100},a=await shot([full]),strokePage=await shot([painted(o,80)]);let c=await repair(strokes),q=last('/detail');check(q.image===q.source,'two different pictures')
 let im=await pic(q.source),m=await pic(q.mask),b=inkBounds(pixels(m),m.width,m.height,v=>v>127),pts=strokes.map(p=>world(src,p.x,p.y)),x0=Math.min(...pts.map(p=>p.x))-40*src.s,y0=Math.min(...pts.map(p=>p.y))-40*src.s
 let put=(im,bg)=>{let k=canvas(800,1500),x=ctx(k);x.fillStyle=bg;x.fillRect(0,0,800,1500);x.scale(.5,.5);x.translate(x0,y0);x.scale(src.s,src.s);x.drawImage(im,-b[0],-b[1]);return {p:x.getImageData(0,0,800,1500).data}}
 let area=[x0-b[0]*src.s,y0-b[1]*src.s,x0+(im.width-b[0])*src.s,y0+(im.height-b[1])*src.s].map(v=>v/2),clip=v=>{let p=v.p.slice(),m=0;for(let y=0;y<1500;y++)for(let x=0;x<800;x++)if(x<area[0]+3||y<area[1]+3||x>area[2]-3||y>area[3]-3)p.fill(255,(y*800+x)*4,(y*800+x)*4+4);else if(p[(y*800+x)*4]<128)m++;return {p,m}}
 let seen=clip(put(im,'white')),want=clip(a),k=near(want,seen)+near(seen,want);check(want.m>2500,'setup: only '+want.m+' px of ink in the picture');check(!k,'sent picture: '+k+' px differ from the screen')
 let s=put(m,'black');for(let i=0;i<s.p.length;i++)if(i%4<3)s.p[i]=255-s.p[i];s=clip(s);want=clip(strokePage);k=near(want,s)+near(s,want);check(!k,'sent strokes: '+k+' px differ from the screen')
 k=near(a,await shot([{...c,alpha:100}]));check(!k,'result: '+k+' px differ');check([c.x,c.y,c.s,c.r,c.fx,c.fy].join()===[src.x,src.y,src.s,src.r,src.fx,src.fy].join(),'the result does not lie like the layer')
 $('accept').click();await until(()=>!dirty,4000);check(freeze(d.layers[0])===was,'the source changed')})
// an AI that fills the whole selection with black
const blackAI=async f=>{let keep=window.fetch;window.fetch=async(u,o)=>{if(u!=='/detail')return keep(u,o);let m=await pic(JSON.parse(o.body).mask),p=pixels(m),c=canvas(m.width,m.height),x=ctx(c),im=x.createImageData(m.width,m.height);for(let i=0;i<p.length;i+=4)im.data[i+3]=p[i];x.putImageData(im,0,0);return new Response(c.toDataURL())};try{return await f()}finally{window.fetch=keep}}
for(let [name,o] of Object.entries(turns))test('T1.30 repair: the result lies on the strokes, nothing else changes: '+name+' [A5]',async()=>{
 let keep=$('keepAlpha').checked;try{for(let only of [false,true]){
  await reset(make(o,F));$('keepAlpha').checked=only;let src=L(),c=await blackAI(()=>repair(strokes)),want=await shot([only?src:painted(o,80,F)]),got=await shot([c]),k=near(want,got)+near(got,want);check(!k,(only?'transparent kept: ':'')+k+' px differ from the strokes on the screen')
  let far=canvas(3*T,3*T),x=ctx(far);traceMask(x,{w:80,p:strokes},'black');let zone=x.getImageData(0,0,3*T,3*T).data,bad=0
  for(let k of new Set([...Object.keys(src.tiles),...Object.keys(c.tiles)])){let [i,j]=k.split(',').map(Number),[a,b]=[src,c].map(l=>l.tiles[k]?pixels(images.get(l.tiles[k].id)):new Uint8ClampedArray(T*T*4))
   for(let q=0;q<T*T;q++)if(!zone[((j*T+(q/T|0))*3*T+i*T+q%T)*4+3])for(let v=0;v<4;v++)if(a[q*4+v]!==b[q*4+v])bad++}
  check(!bad,bad+' values outside the strokes changed');$('cancelAI').click();$('exitMask').click()}}finally{$('keepAlpha').checked=keep}})
test('T1.31 repair: a layer that is only moved or scaled sends the very same pictures as before [A5]',async()=>{
 for(let o of [{},{x:-33.4,y:17.7},{x:20,y:100,s:1.4},{x:50,y:60,r:360}]){await reset(mask(make(o,F)));let l=L();await repair(strokes)
  let u=280-80,v=440-80,w=520+80-u,h=670+80-v,a=canvas(w,h),x=ctx(a),b=canvas(w,h),y=ctx(b);x.fillStyle='white';x.fillRect(0,0,w,h);for(let k of ['0,0','0,1','1,0','1,1']){let [i,j]=k.split(',');if(l.tiles[k])x.drawImage(composite(l,k),i*T-u,j*T-v)}
  y.fillStyle='black';y.fillRect(0,0,w,h);y.translate(-u,-v);traceMask(y,{w:80,p:strokes},'white');let q=last('/detail'),at=JSON.stringify(o)
  check(q.source===a.toDataURL()&&q.image===q.source,'the picture changed at '+at);check(q.mask===b.toDataURL(),'the strokes changed at '+at);$('cancelAI').click();$('exitMask').click()}})

// a grey layer lies below, and the ink is grey: each mode gives another picture there (except Multiply for pure black lines)
const grey=x=>{x.fillStyle='#808080';F(x)},under=()=>Object.assign(make({},x=>{x.fillStyle='#a0a0a0';x.fillRect(0,0,1536,1536)}),{name:'below'})
const onGrey=async l=>{await reset(l);edit(()=>{d.layers.unshift(under());n=1});await save();check(!dirty,'setup save failed');return L()}
const exact=(a,b)=>{let c=0;for(let i=0;i<a.p.length;i++)if(Math.abs(a.p[i]-b.p[i])>2)c++;return c}
for(let blend of ['multiply','screen','overlay'])test('T1.32 a new AI picture is Normal, one of a chosen region has the mode of the sketch: '+blend+' [A6]',async()=>{
 for(let [o,opts] of [[pose.plain,{crop:'all'}],[pose.plain,{kind:'character',crop:'smart'}],[pose['rotate+flip+scale'],{kind:'line',crop:'all'}],[pose['rotate 30'],{crop:'manual'}]]){
  let where=()=>{if(opts.crop==='manual')region57={x:250,y:250,r:800,b:1010,id:L().id}},id=(opts.kind||'full')+' '+opts.crop+': ',mode=opts.crop==='manual'?blend:'source-over',other=mode===blend?'source-over':blend
  await onGrey(make({...o,alpha:20},grey));where();await run(opts);let request=JSON.stringify(last('/generate'))
  let src=await onGrey(make({...o,alpha:20,blend},grey)),was=freeze(src),page=await shot(d.layers);where();let c=await run(opts)
  check(JSON.stringify(last('/generate'))===request,id+'the AI got something else than from a Normal sketch')
  check(c.blend===mode&&c.alpha===100,id+'preview '+c.blend+' '+c.alpha);let want=await shot([d.layers[0],{...c,blend:mode,alpha:100}]),seen=await shot(displayLayers()),k=exact(want,seen)
  check(blend==='multiply'&&opts.kind==='line'||exact(want,await shot([d.layers[0],{...c,blend:other}]))>1000,id+'test art shows no difference between the modes');check(!k,id+'preview: '+k+' values differ from '+mode)
  check(d.layers.length===2&&freeze(L())===was,id+'changed by preview');$('cancelAI').click();check(d.layers.length===2&&freeze(L())===was&&!exact(page,await shot(d.layers)),id+'cancel')
  where();await run();await accept();k=exact(want,await shot(d.layers));check(!k,id+'accepted: '+k+' values differ from '+mode)
  let saved=await server();check(saved.layers[2].blend===mode&&saved.layers[2].alpha===100&&$('blend').value===mode,id+'saved '+saved.layers[2].blend)
  check(saved.layers[1].blend===blend&&freeze(d.layers[1])===was,id+'the sketch changed');check(saved.versions.map(v=>v.blend).join()===blend+','+mode,id+'old versions: '+saved.versions.map(v=>v.blend))
  let a=await openAsset();check(a.blend===mode,id+'stored picture '+a.blend);libraryDialog.close()
  $('undo').click();check(d.layers.length===2&&freeze(L())===was&&L().visible&&!exact(page,await shot(d.layers)),id+'undo');$('redo').click();check(L().blend===mode,id+'redo')}})
test('T1.33 repairing and cutting the background keep the blend mode of the drawing [A6]',async()=>{
 for(let blend of ['multiply','screen','overlay','source-over']){await onGrey(make({...pose.plain,blend},grey));let c=await repair([{x:320,y:500},{x:340,y:620}]);check(c.blend===blend,'repair of '+blend+': '+c.blend);await accept();check(L().blend===blend&&(await server()).layers[2].blend===blend,'accepted repair '+L().blend)
  for(let [o,crop] of [[pose.plain,'all'],[pose['flip X'],'all'],[pose['rotate 30'],'manual']]){await onGrey(make({...o,blend},grey));if(crop==='manual')region57={x:250,y:250,r:800,b:1010,id:L().id};c=await run({kind:'cut',crop});check(c.blend===blend,'cut of '+blend+': '+c.blend);await accept();check(L().blend===blend&&d.layers[1].blend===blend,'accepted cut '+L().blend)}}})
test('T1.34 old versions keep the blend mode they had, also AI pictures of older projects [A6]',async()=>{
 await onGrey(make({...pose.plain,blend:'multiply'},grey));await run({crop:'all'});await accept()
 for(let [i,mode] of [[0,'multiply'],[1,'source-over'],[0,'multiply']]){check(old(i).blend===mode,'version '+i+' came back as '+candidate.blend);await accept();check(L().blend===mode,'accepted as '+L().blend)}
 // 0.5.9 gave the AI picture the mode of the sketch
 let src=await onGrey(make({...pose.plain,blend:'multiply'},grey)),out={...structuredClone(src),id:uid(),family:src.id,name:'T · AI',kind:'full',prompt:'test',seed:1,sourceId:src.id}
 edit(()=>{archive(src);archive(out);L().visible=false;d.layers.push(out);n=2});await save();let doc=await server(),was=JSON.stringify([doc.layers,doc.versions]),page=await shot(d.layers)
 await start();check(JSON.stringify([d.layers,d.versions])===was,'the old project was rewritten');check(!exact(page,await shot(d.layers)),'the old project looks different')
 n=2;refresh();check(old(1).blend==='multiply','old AI picture came back as '+candidate.blend);$('cancelAI').click()
 edit(()=>L().name='touched');await save();check((await server()).layers.map(l=>l.blend).join()==='source-over,multiply,multiply','changed by saving')
 await run({crop:'all'});await accept();check(L().blend==='source-over'&&d.layers[2].blend==='multiply','a new picture from an old one: '+L().blend)})

// a layer action while the pen is still down: the stroke ends on its own layer, then the action is done, and the program goes on
const during={
 'click on another layer':()=>$('list').children[0].click(),'add a layer':()=>$('add').click(),'copy the layer':()=>$('copy').click(),'delete the layer':()=>$('del').click(),'move the layer up':()=>$('up').click(),
 'hide the layer':()=>$('list').children[1].querySelector('button').click(),'lock the layer':()=>$('lock').click(),
 'change the opacity':()=>{$('alpha').value=40;$('alpha').dispatchEvent(new Event('change',{bubbles:true}))},'drop a layer row':()=>{let v=new DataTransfer();v.setData('text/x-inkframe-layer',L().id);$('list').children[0].dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:v}))},
 'a picture that arrives late':()=>insert(layer('late')),'pick another tool':()=>choose55('Move'),'click undo':()=>{$('undo').disabled=false;$('undo').click()}}
const boxOf0=l=>Object.entries(l.tiles).map(([k,t])=>k+':'+t.box).sort().join(' '),choose55=t=>document.querySelector('#rail button[data-tool="'+t+'"]').click()
for(let t of ['Eraser','G-Pen'])test('T1.35 '+t+': a layer action before the pen is lifted neither freezes nor touches another layer [B2]',async()=>{
 let keep=size;try{for(let drawn of [true,false])for(let [name,act] of Object.entries(during)){
  await reset(make({},F));let first=L(),id=first.id;edit(()=>{d.layers.push(Object.assign(layer('empty'),{x:5}));n=0});await save();choose(t);size=200;undo=[];redo=[];refresh()
  let at=(type,q)=>{q=world(first,...q);fire(type,{x:q.x*z+ox,y:q.y*z+oy})},was=boxOf(first),bad=null,note=e=>{bad??=e.message;e.preventDefault()},find=k=>d.layers.find(l=>l.id===k),other=d.layers[1].id
  window.addEventListener('error',note);try{at('pointerdown',[700,940]);for(let x of [720,740,760])at('pointermove',[x,940]);if(drawn)penRender();act();for(let x of [790,820,850])at('pointermove',[x,1100]);at('pointerup',[850,1100]);at('lostpointercapture',[850,1100])}finally{window.removeEventListener('error',note)}
  let at0=name+(drawn?': ':' (before the next frame): ');check(!bad,at0+bad);check(!g,at0+'the stroke never ended')
  for(let l of d.layers)if(t==='Eraser'&&Object.keys(l.tiles).length)check(boxOf(l)===inkOf(l),at0+l.name+' box '+boxOf(l)+', ink '+inkOf(l))
  check(!Object.keys(find(other).tiles).length,at0+'other layer got ink')
  if(name!=='delete the layer'&&name!=='click undo'){check(boxOf(find(id))!==was,at0+'the stroke is lost');if(t==='G-Pen')check(boxOf(find(id)).split(',')[3]<1060,at0+'drawn on after the action: '+boxOf(find(id)))}
  let count={'add a layer':3,'copy the layer':3,'a picture that arrives late':3,'delete the layer':1}[name]||2;check(d.layers.length===count,at0+'the action was not done: '+d.layers.length+' layers')
  if(name==='change the opacity')check(find(id).alpha===40,at0+'opacity '+find(id).alpha)
  await save();check(!dirty,at0+'not saved');check(JSON.stringify((await server()).layers.map(l=>[l.id,boxOf0(l)]))===JSON.stringify(d.layers.map(l=>[l.id,boxOf0(l)])),at0+'saved something else')
  while(undo.length)$('undo').click();check(d.layers.length===2&&boxOf(find(id))===was,at0+'undo of all: '+boxOf(find(id)));let steps=redo.length;check(steps===(['click on another layer','pick another tool','click undo'].includes(name)?1:2),at0+steps+' undo steps')
  $('redo').click();check(boxOf(find(id))!==was&&d.layers.length===2,at0+'redo of the stroke');if(t==='Eraser')check(boxOf(find(id))===inkOf(find(id)),at0+'redo box '+boxOf(find(id))+', ink '+inkOf(find(id)))
  choose('Lasso');check(tool==='Lasso',at0+'the tools are dead')}}finally{size=keep;choose('G-Pen')}})

// a drawing on white paper over a grey layer: only Multiply lets the grey through
const paper=x=>{x.fillStyle='white';x.fillRect(150,150,1200,1200);x.fillStyle='black';F(x)},frame={x:280,y:560,r:600,b:760}
const outside=(l,a,b,tol=2)=>{let c=canvas(800,1500),x=ctx(c);[[frame.x,frame.y],[frame.r,frame.y],[frame.r,frame.b],[frame.x,frame.b]].forEach((v,i)=>{let q=world(l,...v);x[i?'lineTo':'moveTo'](q.x/2,q.y/2)});x.closePath();x.fill();x.lineWidth=6;x.stroke()
 let m=x.getImageData(0,0,800,1500).data,k=0;for(let i=0;i<a.p.length;i+=4)if(!m[i+3]&&[0,1,2].some(v=>Math.abs(a.p[i+v]-b.p[i+v])>tol))k++;return k}

// a faint sketch: the opacity goes into the pixels outside the region, and the AI picture inside is not faint
const fullShot=async ls=>{let c=canvas(1600,3000),a=[ctx(c),1600,3000,1,0,0,ls];await Promise.all(render(...a));render(...a);return ctx(c).getImageData(0,0,1600,3000).data}
// the largest difference on the page, at full size, more than 2 px away from the edge of the region
const farOff=(l,a,b,f=frame)=>{let c=canvas(1600,3000),x=ctx(c);[[f.x,f.y],[f.r,f.y],[f.r,f.b],[f.x,f.b]].forEach((v,i)=>{let q=world(l,...v);x[i?'lineTo':'moveTo'](q.x,q.y)});x.closePath();x.fill();x.lineWidth=4;x.stroke()
 let m=x.getImageData(0,0,1600,3000).data,k=0;for(let i=0;i<a.length;i+=4)if(!m[i+3])for(let v=0;v<3;v++)k=Math.max(k,Math.abs(a[i+v]-b[i+v]));return k}
// up to the very edge of the region: the stored pixels outside are the sketch times its opacity, those inside are fully opaque
const stored=(src,c,fade,f=frame)=>{let out=0,holes=0;for(let k in src.tiles){let [i,j]=k.split(',').map(Number),a=pixels(composite(src,k)),b=pixels(composite(c,k))
 for(let q=0;q<T*T;q++){let u=i*T+q%T,v=j*T+(q/T|0),p=q*4;if(u>=f.x&&u<f.r&&v>=f.y&&v<f.b){if(b[p+3]<255)holes++;continue}
  out=Math.max(out,Math.abs(b[p+3]-a[p+3]*fade));for(let n=0;n<3;n++)out=Math.max(out,Math.abs(b[p+n]*b[p+3]-a[p+n]*a[p+3]*fade)/255)}}return {out,holes}}
const sum=l=>JSON.stringify(Object.keys(l.tiles).sort().map(k=>[k,...[l.tiles[k],l.mask[k]].map(t=>t&&pixels(images.get(t.id)).reduce((a,v)=>(a*31+v)|0,7))]))
const soft=x=>{F(x);x.fillStyle='rgba(200,60,20,.5)';x.fillRect(560,420,150,400);let g=x.createLinearGradient(200,0,1000,0);g.addColorStop(0,'rgba(20,60,200,0)');g.addColorStop(1,'rgba(20,60,200,1)');x.fillStyle=g;x.fillRect(200,1050,800,200)}
const paperSoft=x=>{x.fillStyle='white';x.fillRect(150,150,1200,1200);x.fillStyle='black';soft(x)}
const mask2=l=>{mask(l);let c=canvas(),x=ctx(c);x.fillRect(300,0,60,80);x.globalAlpha=.5;x.fillRect(360,0,152,250);put(l.mask,'0,1',c,[300,0,512,250]);return l}
const poses={...pose,moved:{x:-33,y:317}}
// at full size: a turned layer that was loaded from its file and is drawn smaller gets slightly different edges from one drawing to the next, with or without AI
for(let name of ['plain','flip X','rotate 30','rotate+flip+scale'])for(let masked of [false,true])test('T1.36 a chosen region of a Multiply sketch on white paper: the page outside the region stays the same: '+name+(masked?', mask':'')+' [A6]',async()=>{
 let l=make({...pose[name],blend:'multiply'},paper),src=await onGrey(masked?mask2(l):l);edit(()=>d.layers[0].s=2);let was=freeze(src),page=await fullShot(d.layers),same=async(ls,at)=>{let k=farOff(src,page,await fullShot(ls));check(k<=2,at+': the page changed by '+k)}
 check(outside(src,await shot(d.layers),await shot([d.layers[0],{...src,blend:'source-over'}]))>50000,'test art shows no difference between the modes')
 region57={...frame,id:src.id};let c=await run({crop:'manual'});await same(displayLayers(),'preview');check(c.blend==='multiply'&&c.alpha===100,'preview '+c.blend+' '+c.alpha);await accept();await same(d.layers,'accepted');check(d.layers.length===3&&!d.layers[1].visible,'not placed as a new layer')
 $('undo').click();check(d.layers.length===2&&freeze(L())===was&&!farOff(src,page,await fullShot(d.layers)),'undo');$('redo').click();await same(d.layers,'redo');check(L().blend==='multiply','redo '+L().blend)
 await save();check(!dirty,'not saved');images.clear();await start();check(d.layers.length===3&&d.layers[2].blend==='multiply'&&d.layers[2].alpha===100,'reopened as '+d.layers[2]?.blend)
 await same(d.layers,'reopened');await same([d.layers[0],{...d.layers[1],visible:true}],'sketch reopened')
 check(d.versions.map(v=>v.blend).join()==='multiply,multiply','old versions '+d.versions.map(v=>v.blend))})

for(let name of ['plain','moved','flip X','rotate 30','rotate+flip+scale'])test('T1.37 a chosen region of a faint sketch: the page outside the region stays as faint: '+name+' [A7]',async()=>{
 // 8 bit rounding: 1 of 255, and up to 3 on single px of the seams between tiles of a turned layer
 let limit=poses[name].r?3:1;for(let [art,paint] of [['clear',soft],['paper',paperSoft]])for(let blend of ['source-over','multiply'])for(let masked of [false,true]){
  let l=make({...poses[name],blend,alpha:37},paint),src=await onGrey(masked?mask2(l):l),at=[art,blend,masked?'mask':'no mask'].join(' ')+': ';edit(()=>d.layers[0].s=2);await save()
  let was=freeze(src),ink=sum(src),page=await fullShot(d.layers),same=async(ls,what,want=page)=>{let k=farOff(src,want,await fullShot(ls));check(k<=limit,at+what+': the page changed by '+k)}
  region57={...frame,id:src.id};let c=await run({crop:'manual'});await same(displayLayers(),'preview');check(c.blend===blend&&c.alpha===100,at+'preview '+c.blend+' '+c.alpha)
  let s=stored(src,c,.37);check(s.out<=1.5,at+'stored pixels outside the region are off by '+s.out);check(!s.holes,at+s.holes+' px of the AI picture are not opaque')
  await accept();await same(d.layers,'accepted');check(freeze(d.layers[1])===was&&sum(src)===ink,at+'the sketch changed')
  $('undo').click();check(freeze(L())===was&&!farOff(src,page,await fullShot(d.layers)),at+'undo');$('redo').click();await same(d.layers,'redo')
  await save();check(!dirty,at+'not saved');images.clear();await start();let [below,sketch,result]=d.layers;check(d.layers.length===3&&result.blend===blend&&result.alpha===100&&sketch.alpha===37&&sketch.blend===blend,at+'reopened as '+result?.blend+' '+result?.alpha)
  await same(d.layers,'reopened',await fullShot([below,{...sketch,visible:true}])) // both read from their files
  await same([below,{...sketch,visible:true}],'sketch reopened')
  check(d.versions.map(v=>v.alpha).join()==='37,100'&&JSON.stringify(d.versions[0].tiles)===JSON.stringify(sketch.tiles),at+'old versions '+d.versions.map(v=>v.alpha))
 }})
test('T1.38 a region of a very faint sketch, and of one with opacity 100% [A7]',async()=>{
 for(let alpha of [1,2,5,99,100])for(let blend of ['source-over','multiply'])for(let paint of [soft,paperSoft])for(let f of [frame,{x:512,y:512,r:1024,b:1024}]){
  let at=[alpha,blend,paint===soft?'clear':'paper',f===frame?'':'on tile edges'].join(' ')+': ',src=await onGrey(mask2(make({...poses['rotate 30'],blend,alpha},paint)));edit(()=>d.layers[0].s=2)
  let page=await fullShot(d.layers);region57={...f,id:src.id};let c=await run({crop:'manual'}),k=farOff(src,page,await fullShot(displayLayers()),f),s=stored(src,c,alpha/100,f)
  check(k<=2,at+'the page changed by '+k);check(s.out<=1.5,at+'stored pixels are off by '+s.out);check(!s.holes,at+s.holes+' px of the AI picture are not opaque');check(c.alpha===100,at+'opacity '+c.alpha)
  if(alpha===100)check(['0,0','2,2'].every(k=>JSON.stringify(c.tiles[k])===JSON.stringify(src.tiles[k])),at+'tiles outside the region were made anew');$('cancelAI').click()}})
for(let name of ['plain','rotate 30','rotate+flip+scale'])test('T1.42 a region of a sketch or of an earlier result with opacity 100%: the seams between its tiles stay the same: '+name+' [A7]',async()=>{
 // tiles in the order they were drawn, not from left to right
 let mixed=l=>{let k=Object.keys(l.tiles);l.tiles=Object.fromEntries([...k.filter((v,i)=>i%2),...k.filter((v,i)=>!(i%2))].map(v=>[v,l.tiles[v]]));return l},next={x:640,y:860,r:820,b:1100}
 for(let blend of ['source-over','multiply'])for(let paint of [soft,paperSoft])for(let masked of [false,true]){
  let limit=poses[name].r?3:1,at=[name,blend,paint===soft?'clear':'paper',masked?'mask':'no mask'].join(' ')+': ',l=mixed(make({...poses[name],blend},paint));l=await onGrey(masked?mask2(l):l);edit(()=>d.layers[0].s=2)
  for(let f of [frame,next]){let src=L(),order=Object.keys(src.tiles).join(' '),page=await fullShot([d.layers[0],src]);region57={...f,id:src.id};let c=await run({crop:'manual'}),k=farOff(src,page,await fullShot(displayLayers()),f)
   check(k<=limit,at+(f===next?'second picture: ':'')+'the page changed by '+k);check(Object.keys(c.tiles).join(' ')===order,at+'order of tiles '+Object.keys(c.tiles).join(' ')+', sketch '+order)
   for(let q in src.tiles){let [i,j]=q.split(',').map(Number),apart=(i+1)*T<=f.x||i*T>=f.r||(j+1)*T<=f.y||j*T>=f.b;if(apart)check(c.tiles[q].id===src.tiles[q].id&&c.mask[q]?.id===src.mask[q]?.id,at+'tile '+q+' outside the region was made anew')}
   await accept()}}
 // a region beyond the sketch: the new tiles come after those of the sketch
 let src=await onGrey(mixed(make(poses[name],F))),order=Object.keys(src.tiles);region57={x:560,y:320,r:1100,b:560,id:src.id};let c=await run({crop:'manual'}),now=Object.keys(c.tiles);$('cancelAI').click()
 check(now.length>order.length&&now.slice(0,order.length).join(' ')===order.join(' '),'region beyond the sketch: '+now.join(' ')+', sketch '+order.join(' '))})
test('T1.39 a region of the result does not fade again; cutting, repairing and the other areas are as before, and the AI gets the same picture [A7]',async()=>{
 let region=(f=frame)=>region57={...f,id:L().id},next={x:640,y:860,r:820,b:1100},sentFor={}
 for(let alpha of [100,37])for(let name of ['plain','rotate+flip+scale'])for(let crop of ['manual','all','smart']){
  let src=await onGrey(make({...pose[name],alpha},soft));region();let c=await run({crop}),q=JSON.stringify(last('/generate'));sentFor[name+crop]??=q;check(sentFor[name+crop]===q,name+' '+crop+': the AI got something else from a faint sketch')
  if(crop!=='manual'){check(c.alpha===100&&c.blend==='source-over',crop+' '+c.alpha+c.blend);let want=await shot([{...src,alpha:100}]),k=differ(want,await shot([c]));check(!k,crop+': '+k+' px differ from a full drawing')}$('cancelAI').click()}
 for(let name of ['plain','rotate+flip+scale']){
  await onGrey(mask2(make({...pose[name],alpha:37},soft)));edit(()=>d.layers[0].s=2);region();await run({crop:'manual'});await accept();let first=L(),was=sum(first),page=await fullShot(d.layers)
  region(next);let c=await run({crop:'manual'}),k=farOff(first,page,await fullShot(displayLayers()),next),s=stored(first,c,1,next);check(k<=2&&s.out<=1&&!s.holes,name+': the second picture faded again: '+k+', '+s.out);check(c.tiles['0,0'].id===first.tiles['0,0'].id,'an untouched tile was made anew')
  await accept();check(sum(first)===was,'the first picture changed')
  for(let crop of ['manual','all']){let src=await onGrey(mask2(make({...pose[name],alpha:37},soft))),page=await fullShot(d.layers);region();c=await run({kind:'cut',crop});check(c.alpha===37,'cut '+c.alpha)
   if(crop==='manual'){let k=farOff(src,page,await fullShot(displayLayers())),s=stored(src,c,1);check(k<=2&&s.out<=1,name+' cut: outside the region '+k+', '+s.out);check(c.tiles['0,0'].id===src.tiles['0,0'].id,'cut: an untouched tile was made anew')}$('cancelAI').click()}
  let src=await onGrey(make({...pose[name],alpha:37},soft));c=await repair([{x:320,y:500},{x:340,y:620}]);check(c.alpha===37&&c.tiles['1,1'].id===src.tiles['1,1'].id,'repair '+c.alpha);$('cancelAI').click();$('exitMask').click()}})

// a picture with ink on many tiles that is ready at a bad moment: nothing gets lost
const bigFile=async(w=1300,h=1100)=>{let c=canvas(w,h),x=ctx(c),g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,'rgb(200,30,60)');g.addColorStop(1,'rgb(20,90,220)');x.fillStyle=g;x.fillRect(0,0,w,h);x.fillStyle='black';for(let i=0;i<w;i+=90)x.fillRect(i,(i*7)%h,40,300)
 return new File([await new Promise(r=>c.toBlob(r))],'big.png',{type:'image/png'})}
// adds a file the way the button does, and holds the picture back until go()
async function late(file){
 let proto=HTMLImageElement.prototype,real=proto.decode,free,gate=new Promise(r=>free=r);proto.decode=async function(){if(this.src.startsWith('blob:'))await gate;return real.call(this)}
 let bag=new DataTransfer();bag.items.add(file);$('file').files=bag.files;let done=$('file').onchange({target:{files:bag.files,value:''}});proto.decode=real
 let state={ready:false};done.then(()=>state.ready=true,e=>state.ready=e);return {go:async()=>{free();await sleep(500)},end:async()=>check(await until(()=>state.ready,4000)===true,'the picture never came: '+state.ready)}}
const whole=l=>[l.tiles,l.mask].every(m=>Object.values(m).every(t=>images.has(t.id)))
const wholeAll=at=>{for(let l of d.layers)check(whole(l),at+': '+l.name+' lost its picture')}
const picture=async(l,file)=>{let im=await createImageBitmap(file);check(Object.keys(l.tiles).length===9,'tiles '+Object.keys(l.tiles).length);for(let [k,t] of Object.entries(l.tiles)){let [i,j]=k.split(',').map(Number),c=canvas();ctx(c).drawImage(im,-i*T,-j*T);let a=pixels(c),b=pixels(images.get(t.id)),m=0;for(let q=0;q<a.length;q++)m=Math.max(m,Math.abs(a[q]-b[q]));check(m<=1,'picture tile '+k+' differs by '+m)}}
const reopen=async at=>{let was=JSON.stringify(d.layers.map(boxOf0)),page=await fullShot(d.layers),m=0;await save();check(!dirty,at+': not saved: '+$('status').textContent)
 images.clear();await start();await Promise.all(d.layers.flatMap(l=>[l.tiles,l.mask].flatMap(v=>Object.values(v).map(t=>fetchTile(t.id)))));let now=await fullShot(d.layers);for(let i=0;i<now.length;i++)m=Math.max(m,Math.abs(now[i]-page[i]));check(JSON.stringify(d.layers.map(boxOf0))===was&&m<=1,at+': opened again it differs by '+m)}
for(let t of ['G-Pen','Eraser','Hatching','Line','Frame','Move','Lasso','mask'])test('T1.45 a picture arrives while drawing: '+t+' [I1]',async()=>{
 let file=await bigFile(),drag=async arrive=>{
  await reset(make({},F));edit(()=>{d.layers.push(layer('top'));n=0});await save();undo=[];redo=[];refresh();choose(t==='mask'?'G-Pen':t);if(t==='mask')$('mask').click();let wait=arrive&&await late(file)
  let to=(type,x,y)=>fire(type,{x:x*z+ox,y:y*z+oy});to('pointerdown',250,320);for(let x of [350,450])to('pointermove',x,x+20);if(arrive)await wait.go();for(let x of [600,900])to('pointermove',x,x-60);to('pointerup',900,840);to('lostpointercapture',900,840);if(arrive)await wait.end()}
 let keep=size;size=40;try{
  await drag(false);let layers=d.layers.length,want=d.layers.map(l=>sum(l)+[l.x,l.y]),steps=undo.length;check(steps>0,'the drag did nothing')
  await drag(true);check(d.layers.length===layers+1,'layers '+d.layers.length);let k=n,l=L();check(l.name==='big.png','active: '+l.name);wholeAll('arrived');await picture(l,file)
  check(JSON.stringify(d.layers.filter(v=>v!==l).map(v=>sum(v)+[v.x,v.y]))===JSON.stringify(want),'the drag is not the same as without the picture');check(undo.length===steps+1,undo.length+' undo steps, without the picture '+steps)
  await save();check(!dirty,'not saved: '+$('status').textContent)
  let end=await fullShot(d.layers),same=async at=>{wholeAll(at);let a=await fullShot(d.layers);check(a.every((v,i)=>v===end[i]),at+': the page differs')}
  $('undo').click();check(d.layers.length===layers&&JSON.stringify(d.layers.map(v=>sum(v)+[v.x,v.y]))===JSON.stringify(want),'undo of the picture');while(undo.length)$('undo').click();check(d.layers.length===2,'undo of all');while(redo.length)$('redo').click();await same('redo of all')
  await reopen('opened again');await picture(d.layers[k],file);n=0;choose('G-Pen');let was=sum(L());stroke();check(sum(L())!==was,'cannot draw on');await reopen('drawn on')}finally{size=keep;mode='';choose('G-Pen')}})
test('T1.45 a picture arrives while an AI picture or an old version is looked at [I1]',async()=>{
 let file=await bigFile();for(let kind of ['full','cut','repair','old version']){
  await reset(make({},F));if(kind==='old version'){await run({crop:'all'});await accept()}let src=L(),count=d.layers.length,wait=await late(file)
  let c=kind==='repair'?await repair([{x:320,y:500},{x:340,y:620}]):kind==='old version'?old(0):await run({kind,crop:'all'}),was=sum(c);await wait.go()
  check(whole(c),kind+': the preview lost its picture');check(L()===src,kind+': another layer is active under the preview');await accept();check(d.layers.some(l=>l.id===c.id&&sum(l)===was),kind+': the accepted picture');await wait.end()
  check(d.layers.length===count+2&&L().name==='big.png',kind+': layers '+d.layers.length);wholeAll(kind);await picture(L(),file);await reopen(kind)}})
test('T1.45 a picture arrives while two layers are merged [I1]',async()=>{
 let file=await bigFile();await reset(make({},F));edit(()=>{d.layers.push(make({x:30,y:20},F));n=1});await save();let page=await fullShot(d.layers),wait=await late(file)
 // the last tile of the lower layer has to be loaded first, and that takes a while
 let low=d.layers[0],id=Object.values(low.tiles).at(-1).id,im=images.get(id),proto=HTMLImageElement.prototype,real=proto.decode,free,gate=new Promise(r=>free=r);images.delete(id)
 proto.decode=async function(){if(this.src.includes('/tile/'))await gate;return real.call(this)};pending.set(id,gate.then(()=>{images.set(id,im);pending.delete(id)}))
 try{let done=merge55();await sleep(200);check(document.body.inert,'setup: the merge is over');await wait.go();free();await done}finally{proto.decode=real}
 await wait.end();check(d.layers.length===2&&L().name==='big.png','layers '+d.layers.map(l=>l.name));wholeAll('merged');await picture(L(),file);let k=0,now=await fullShot(d.layers.slice(0,1));for(let i=0;i<now.length;i++)k=Math.max(k,Math.abs(now[i]-page[i]));check(k<=2,'the merged layer differs by '+k);await reopen('merged')})

// ---------- T2 saving ----------
const at=p=>{let r=C.getBoundingClientRect();return {clientX:r.left+p.x,clientY:r.top+p.y}}
const fire=(type,p,o={})=>C.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:7,pointerType:'mouse',button:0,buttons:1,...at(p),...o}))
function stroke(){fire('pointerdown',{x:200,y:300});for(let i=1;i<9;i++)fire('pointermove',{x:200+i*15,y:300+i*8});fire('pointerup',{x:320,y:364});fire('lostpointercapture',{x:320,y:364})}
test('T2.1 a stroke is saved by itself',async()=>{
 await reset(layer('S'));let r=rev;stroke();check(Object.keys(L().tiles).length,'nothing drawn');check(await until(()=>!dirty&&rev>r,2500),'not saved in 2.5 s')
 check(Object.keys((await server()).layers[0].tiles).length,'stroke not on the server')})
test('T2.2 a stroke is saved after panning right away [S2]',async()=>{
 await reset(layer('S'));let r=rev;stroke();space=true;fire('pointerdown',{x:400,y:400});check(g?.pan,'pan did not start')
 for(let i=0;i<10;i++){fire('pointermove',{x:400,y:400-i*5});await sleep(100)}
 fire('pointerup',{x:400,y:350});fire('lostpointercapture',{x:400,y:350});space=false
 check(await until(()=>!dirty&&rev>r,2000),'still unsaved 2 s after the pan ended, status "'+$('status').textContent+'"')})
test('T2.3 saving works after one lost reply [S1]',async()=>{
 await reset(make({},F));await tell('/__fault',{canvas:'after'});edit(()=>L().name='first');await save();await sleep(300)
 edit(()=>L().name='second');await save()
 check(await until(async()=>(await server()).layers[0].name==='second',5000,200),'client revision '+rev+', server '+(await server()).revision+', every later save refused')})
test('T2.4 a failed save is retried without a new edit [S2]',async()=>{
 await reset(make({},F));await tell('/__fault',{canvas:'before'});edit(()=>L().name='retry me');await save()
 check(await until(async()=>(await server()).layers[0].name==='retry me',10000,250),'not retried in 10 s')})
test('T2.5 save and load give identical pixels',async()=>{
 await reset(mask(make(hard,F)));let a=await shot(d.layers);await save();let doc=await server();images.clear()
 let b=await shot(doc.layers),k=0;for(let i=0;i<a.p.length;i++)if(a.p[i]!==b.p[i])k++;check(a.m>5000&&!k,k+' values differ')})
test('T2.9 another tab: this tab is refused and says so',async()=>{
 await reset(make({},F));let other=await server();other.files={};other.layers[0].name='other tab';check((await tell('/canvas',other)).ok,'setup')
 edit(()=>L().name='this tab');await save();check(dirty&&(await server()).layers[0].name==='other tab','other tab overwritten')
 check(/ไม่ได้/.test($('status').textContent),'no warning shown')
 await sleep(4000);check((await server()).layers[0].name==='other tab','other tab overwritten later')})
test('T2.10 lost reply, then a failed save, then recovery [S1]',async()=>{
 await reset(make({},F));await tell('/__fault',{canvas:'after'});edit(()=>L().name='one');await save();await tell('/__fault',{canvas:'before'});edit(()=>L().name='two');await save()
 edit(()=>L().name='three');await save();check(await until(async()=>(await server()).layers[0].name==='three',5000,200),'stays refused')})
test('T2.11 an old request that arrives late cannot overwrite newer work',async()=>{
 await reset(make({},F));edit(()=>L().name='old');await save();let late=sent.findLast(v=>v[0]==='/canvas')[1];edit(()=>L().name='new');await save()
 await realFetch('/canvas',{method:'POST',body:late});check((await server()).layers[0].name==='new','newer work overwritten')
 edit(()=>L().name='newest');await save();check((await server()).layers[0].name==='newest','saving broken afterwards')})
const file=(name,act)=>tell('/__file',{name,do:act}).then(r=>r.json())
test('T2.18 opening from the backup is explained in Thai and work goes on [S3]',async()=>{
 await reset(make({},F));edit(()=>L().name='in backup');await save();edit(()=>L().name='main only');await save();await file('project.inkframe','damage');await start()
 let box=$('recovery'),text=box.textContent;check(box.open&&/ไฟล์สำรอง/.test(text),'no message: '+$('status').textContent);check(L().name==='in backup','opened: '+L().name);check(!('recovered' in d),'marker stays in the project')
 $('recoveryOk').click();check(!box.open,'message cannot be closed');edit(()=>L().name='after');await save();check(!dirty,'cannot save: '+$('status').textContent)
 await start();check(!box.open&&L().name==='after','shown again after a good save')})
test('T2.19 both files damaged: explained in Thai, page stays without a project [S3]',async()=>{
 await reset(make({},F));edit(()=>L().name='x');await save();for(let f of ['project.inkframe','project.bak'])await file(f,'damage')
 let keep=d;d=undefined
 try{await start();check(d===undefined,'an empty project was opened');check($('recovery').open&&/ทั้งคู่/.test($('recovery').textContent)&&/ไม่ได้/.test($('status').textContent),'no message: '+$('status').textContent)
  d=keep;edit(()=>L().name='y');await save();check(dirty&&/อย่าเพิ่งปิด/.test($('status').textContent),'save: '+$('status').textContent)
 }finally{d=keep;$('recovery').close();for(let f of ['project.inkframe','project.bak'])await file(f,'delete');rev=0;await save()}
 check(!dirty,'page cannot save after the files are fixed')})
test('T2.20 a picture file that vanished is sent again by the page that still has it [S3]',async()=>{
 await reset(layer('S'));stroke();await save();let l=(await server()).layers[0],name=Object.values(l.tiles)[0].id+'.png';$('undo').click();await save();await file(name,'delete')
 $('redo').click();await save();check(await until(()=>!dirty,6000),'saving stays blocked: '+$('status').textContent)
 check(await (await realFetch('/tile/'+name.slice(0,64))).ok,'picture not on the server')
 // the same for a picture that was loaded from the server
 await start();$('recovery').open&&$('recovery').close();let id=Object.values(L().tiles)[0].id;await fetchTile(id);edit(()=>L().tiles={});await save();await file(id+'.png','delete');$('undo').click();await save()
 check(await until(()=>!dirty,6000),'saving stays blocked for a loaded picture');for(let t of Object.values((await server()).layers[0].tiles))check((await realFetch('/tile/'+t.id)).ok,'loaded picture not on the server')})
test('T2.25 project locked during a save: the drawing stays and is saved by itself after the release [S3]',async()=>{
 await reset(layer('S'));edit(()=>L().name='S2');await save();await file('project.inkframe','lock')
 try{stroke();await save();let t=$('status').textContent;check(dirty&&/ถูกโปรแกรมอื่นใช้อยู่/.test(t)&&!/เสีย|หน้าต่างอื่น/.test(t),'message: '+t);check(Object.keys(L().tiles).length,'the drawing is gone')
 }finally{await file('project.inkframe','unlock')}
 check(await until(()=>!dirty,9000),'not saved by itself: '+$('status').textContent);let l=(await server()).layers[0]
 check(l.name==='S2'&&Object.keys(l.tiles).length===Object.keys(L().tiles).length,'saved project lacks the drawing')})
test('T2.26 project locked at the start: explained in Thai, opened by itself after the release [S3]',async()=>{
 await reset(layer('S'));edit(()=>L().name='in backup');await save();edit(()=>L().name='newest');await save();await file('project.inkframe','lock');let keep=d;d=undefined
 try{await start();let text=$('recovery').textContent;check(d===undefined,'something was opened');check($('recovery').open&&/ถูกโปรแกรมอื่นใช้อยู่/.test(text)&&!/ไฟล์สำรอง|เสีย/.test(text),'message: '+text)
  $('recoveryOk').click();await sleep(3500);check(!$('recovery').open&&d===undefined,'the message comes back at every attempt')
 }finally{await file('project.inkframe','unlock');if(!await until(()=>d,8000))d=keep}
 check(d!==keep&&L().name==='newest','opened: '+(d!==keep&&L().name));check(!$('recovery').open,'message still open');edit(()=>L().name='after');await save();check(!dirty,'cannot save: '+$('status').textContent)})
test('T2.27 shortcuts do nothing while the warning is open [S3]',async()=>{
 await reset(layer('S'));edit(()=>L().name='changed');await save();let key=o=>document.body.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,...o}))
 alert59('x','y');try{key({key:'e',code:'KeyE'});key({key:'z',code:'KeyZ',ctrlKey:true});check(tool==='G-Pen'&&L().name==='changed',`tool ${tool}, layer ${L().name}`)}finally{$('recovery').close()}
 key({key:'z',code:'KeyZ',ctrlKey:true});check(L().name==='S','setup: undo key does nothing');key({key:'e',code:'KeyE'});check(tool!=='G-Pen','setup: tool key does nothing');choose('G-Pen');await save()})
test('T2.28 a lost picture this page does not hold: no endless attempts, the user is told what to do [S3]',async()=>{
 for(let way of ['undo','delete']){
  await reset(layer('S'));edit(()=>d.layers.push(make({name:'Ghost',visible:false},x=>x.fillRect(100,100,77,way==='undo'?88:99))));await save();await start()
  let l=d.layers.find(v=>v.name==='Ghost'),id=Object.values(l.tiles)[0].id;check(!images.has(id),'setup: picture in memory')
  edit(()=>{d.layers=d.layers.filter(v=>v!==l);n=0});await save();check(!dirty,'setup save failed');await file(id+'.png','delete');$('undo').click();await save()
  let text=$('recovery').textContent,from=sent.length;check(dirty&&$('recovery').open&&/Ghost/.test(text)&&/ย้อน 1 ครั้ง หรือลบเลเยอร์/.test(text)&&/Ghost/.test($('status').textContent),'message: '+text+' / '+$('status').textContent)
  $('recoveryOk').click();await sleep(4500);check(!sent.slice(from).some(v=>v[0]==='/canvas'),'still trying')
  await save();check(!$('recovery').open,'the same warning opens again');stroke();await save();check(dirty&&/ย้อน 2 ครั้ง/.test($('status').textContent),'after a stroke: '+$('status').textContent)
  if(way==='undo'){$('undo').click();$('undo').click()}else{n=d.layers.findIndex(v=>v.name==='Ghost');$('del').click()}
  check(await until(()=>!dirty,4000),way+' does not help: '+$('status').textContent);if(way==='delete')check(Object.keys((await server()).layers[0].tiles).length,'work drawn meanwhile is not saved')}})
// Ghost: a hidden layer from an earlier visit whose picture file is lost after the layer was deleted; ↶ brings it back and the undo list is empty.
async function ghost(ink,more=()=>{}){
 await reset(layer('S'));edit(()=>{let l=make({name:'Ghost',visible:false},x=>x.fillRect(100,100,66,ink));d.layers.push(l);more(l)});await save();await start();undo=[];redo=[]
 let l=d.layers[1],id=Object.values(l.tiles)[0].id;check(!images.has(id),'setup: picture in memory')
 edit(()=>{d.layers.pop();d.versions=[];n=0});await save();check(!dirty,'setup save failed');await file(id+'.png','delete');$('undo').click();await save();check(dirty&&$('recovery').open,'setup: no warning');return id}
test('T2.29 a lost picture: undo is advised only when it helps, deleting the layer does help [S3]',async()=>{
 await ghost(41);let text=$('recovery').textContent,now=()=>$('status').textContent;check(!undo.length&&!/ย้อน/.test(text+now()),'undo advised with an empty list: '+text);check(/ลบเลเยอร์ "Ghost" \(ภาพของเลเยอร์นั้นจะหาย/.test(text),'message: '+text)
 $('recoveryOk').click();stroke();await save();check(!$('undo').disabled&&dirty&&!/ย้อน/.test(now())&&/ลบเลเยอร์ "Ghost"/.test(now()),'undo works but does not help: '+now())
 edit(()=>{d.layers=d.layers.filter(l=>l.name==='Ghost');n=0;L().locked=true});await save();check(dirty&&/เพิ่มเลเยอร์ใหม่ แล้วปลดล็อกและลบเลเยอร์ "Ghost"/.test(now()),'only layer, locked: '+now())
 $('add').click();n=d.layers.findIndex(l=>l.name==='Ghost');$('lock').click();$('del').click();check(await until(()=>!dirty,4000),'the advice does not help: '+now())})
test('T2.30 a lost picture that an old version needs too: no advice that cannot help [S3]',async()=>{
 await ghost(42,l=>archive(l));let text=$('recovery').textContent;check(/แก้ไม่ได้/.test(text)&&/Ghost/.test(text)&&/ประวัติเวอร์ชัน/.test(text)&&!/ลบเลเยอร์ "|กด ↶|บันทึกให้เอง/.test(text+$('status').textContent),'message: '+text)
 $('recoveryOk').click();n=1;$('del').click();await save();check(dirty&&/แก้ไม่ได้/.test($('status').textContent),'setup: deleting helps after all')
 edit(()=>d.versions=[]);await save();check(!dirty,'cannot save afterwards');$('recovery').close()})
test('T2.31 the same picture lost again after a good save: the warning opens again [S3]',async()=>{
 await ghost(43);$('recoveryOk').click();n=1;$('del').click();await save();check(!dirty&&!$('recovery').open,'setup: '+$('status').textContent)
 $('undo').click();await save();check(dirty&&$('recovery').open,'no warning the second time');$('recoveryOk').click();n=1;$('del').click();await save();check(!dirty,'cannot save afterwards')})
test('T2.32 project locked at the start: the message closes by itself after the release [S3]',async()=>{
 await reset(layer('S'));edit(()=>L().name='newest');await save();await file('project.inkframe','lock');let keep=d;d=undefined
 try{await start();check($('recovery').open&&d===undefined,'setup: no message')}finally{await file('project.inkframe','unlock');if(!await until(()=>d,8000))d=keep}
 let open=!await until(()=>!$('recovery').open,1000);$('recovery').close();check(d!==keep,'not opened');check(!open,'message still open over the opened project')})

test('T2.33 a long layer name: the status line stays on one line inside a 1024 px window, all of it can be read [W1]',async()=>{
 let long='W'.repeat(140),body=document.body;await reset(layer('S'));edit(()=>d.layers.push(make({name:long,visible:false},x=>x.fillRect(100,100,66,51))));await save();await start();undo=[];redo=[]
 let id=Object.values(d.layers[1].tiles)[0].id;edit(()=>{d.layers.pop();n=0});await save();await file(id+'.png','delete');$('undo').click();await save();check(dirty&&$('recovery').open,'setup: no warning')
 let box=$('recovery'),text=box.textContent;check(!text.includes(long)&&/WWW…WWW/.test(text),'whole name in the message');check(box.scrollWidth<=box.clientWidth,'the message is wider than its window');alert59('x','W'.repeat(40));check(box.scrollWidth<=box.clientWidth,'a name of 40 letters is wider than the window');$('recoveryOk').click()
 let foot=document.querySelector('body>footer');body.style.width='1024px';body.style.height='640px'
 try{for(let t of [$('status').textContent,'ก'.repeat(400)]){say(t);let f=foot.getBoundingClientRect();check(Math.abs(f.width-1024)<1,'setup: '+f.width);check(foot.scrollWidth<=foot.clientWidth,'too wide by '+(foot.scrollWidth-foot.clientWidth))
  for(let id of ['status','tool6','coords']){let r=$(id).getBoundingClientRect();check(r.width>20&&r.left>=f.left&&r.right<=f.right+.5&&r.height<24,id+' at '+[r.left,r.right,r.height].map(Math.round))}
  check($('status').title===t,'the whole text is nowhere to be read')}}finally{body.style.width=body.style.height=''}
 n=1;$('del').click();await save();check(!dirty,'cannot save afterwards')})
test('T2.34 two layers of the same name: the message says which one to delete [W1]',async()=>{
 await reset(layer('S'));edit(()=>d.layers.push(make({name:'Ghost',visible:false},x=>x.fillRect(100,100,66,52)),make({name:'Ghost'},x=>x.fillRect(100,100,20,20)),layer('top')));await save();await start()
 let id=Object.values(d.layers[1].tiles)[0].id,now=()=>$('status').textContent;undo=[];redo=[];edit(()=>{d.layers.splice(1,1);n=0});await save();await file(id+'.png','delete');$('undo').click();await save()
 let lost=d.layers.filter(l=>Object.values(l.tiles).some(t=>t.id===id));$('recoveryOk').click();check(dirty&&lost.length===1&&d.layers.length===4,'setup: '+now())
 let place=/ลบเลเยอร์ "Ghost" ชั้นที่ (\d+) จากบน \(ภาพของเลเยอร์นั้นจะหาย/.exec(now());check(place,'which one? '+now());let row=$('list').children[place[1]-1];row.click();check(L()===lost[0],'the message points to another layer: '+place[1])
 $('up').click();await save();place=/ชั้นที่ (\d+) จากบน/.exec(now());check(d.layers[d.layers.length-place?.[1]]===lost[0],'after moving it: '+now())
 $('del').click();check(await until(()=>!dirty,4000),'the advice does not help: '+now())})
test('T2.35 undo is advised together with the warning that later work goes back too [W1]',async()=>{
 await reset(layer('S'));edit(()=>d.layers.push(make({name:'Ghost',visible:false},x=>x.fillRect(100,100,66,53))));await save();await start();let id=Object.values(d.layers[1].tiles)[0].id
 edit(()=>{d.layers.pop();n=0});await save();await file(id+'.png','delete');$('undo').click();await save();let all=()=>[$('recovery').textContent,$('status').textContent]
 for(let t of all())check(/ย้อน 1 ครั้ง/.test(t)&&/ย้อนงานที่ทำหลังจากจุดนั้นด้วย/.test(t),'message: '+t);$('recoveryOk').click();n=1;$('del').click();check(await until(()=>!dirty,4000),'cannot save afterwards')
 await ghost(54);for(let t of all())check(!/ย้อน/.test(t),'undo does not help here: '+t);$('recoveryOk').click();n=1;$('del').click();check(await until(()=>!dirty,4000),'cannot save afterwards')})
test('T2.37 read-only project: the reason is told, the drawing stays and is saved by itself after the release [S4]',async()=>{
 await reset(layer('S'));edit(()=>L().name='S2');await save();let box=$('recovery')
 for(let f of ['project.inkframe','project.bak']){await file(f,'readonly')
  try{stroke();await save();let t=$('status').textContent;for(let v of [t,box.textContent])check(v.includes(f)&&/อ่านอย่างเดียว/.test(v)&&/อย่าเพิ่งปิด/.test(v)&&!/ถูกโปรแกรมอื่นใช้อยู่|เสีย/.test(v),'message: '+v);check(dirty&&box.open,'not told')
   check((await (await realFetch('/canvas')).json()).layers[0].name==='S2','cannot be opened');$('recoveryOk').click();await save();check(!box.open,'the same warning opens again')
  }finally{await file(f,'writable')}
  check(await until(()=>!dirty,9000),'not saved by itself: '+$('status').textContent);check(Object.keys((await server()).layers[0].tiles).length,'saved project lacks the drawing')}
 await file('project.inkframe','readonly');try{stroke();await save();check(box.open,'no warning the second time')}finally{await file('project.inkframe','writable')}
 check(await until(()=>!dirty,9000)&&!box.open,'the message stays open after saving');box.close()})

// ---------- T3 AI values ----------
// every value differs from both presets, otherwise a value that is not restored would go unnoticed
const tuned={mix58:.4,ink58:60,cfg58:8,steps58:20,weight58:.5,sk:.3,neg57:'my own negative'}
const recipes={dark:{pack:'dark',subject:'human',dir:'front',kind:'full',prompt:'1boy, katana',seed:111,action:'running',set:tuned},base:{pack:'base',subject:'animal',dir:'left',kind:'line',prompt:'one crow',seed:222,set:tuned},p11:{pack:'base',subject:'human',dir:'right',kind:'full',prompt:'1boy',seed:333,set:{...tuned,power:.6}}}
const scramble=k=>panel(k==='dark'?{pack:'base',subject:'animal',dir:'high',kind:'line',prompt:'zzz',seed:9,action:'zzz'}:{pack:'dark',subject:'human',dir:'back',kind:'character',prompt:'zzz',seed:9,action:'zzz'})
async function openHistory(id){
 openLib(false);await until(()=>!loadingLib,5000);$('scope').value='history';$('scope').onchange();await until(()=>!loadingLib,5000)
 let a=legacy.find(v=>v.id===id);if(!a)throw Error('history record not listed');details(a)}
async function useValues(){$('recipe').click();if(!await until(()=>!loadingLib,5000))throw Error('recipe did not finish')}
async function openAsset(id){openLib(false);await until(()=>!loadingLib,5000);let a=id?records.find(v=>v.id===id):records[0];details(a);return a}
async function same(want){
 await run();let got=last('/generate'),bad=[...new Set([...Object.keys(want),...Object.keys(got)])].filter(k=>JSON.stringify(want[k])!==JSON.stringify(got[k]))
 $('cancelAI').click();check(!bad.length,'changed: '+bad.map(k=>k==='image'?'image':k+' '+JSON.stringify(want[k])?.slice(0,40)+' -> '+JSON.stringify(got[k])?.slice(0,40)).join('; '))}
for(let k of ['dark','base','p11']){
test('T3.1 values from an asset: '+k,async()=>{
 await reset(make({},F));await run(recipes[k]);let want=last('/generate');$('cancelAI').click();scramble(k);await openAsset();await useValues();await same(want)})
test('T3.2 values from AI history: '+k+' [L1]',async()=>{
 await reset(make({},F));let id=(await run(recipes[k])).historyId,want=last('/generate');$('cancelAI').click();scramble(k);await openHistory(id);await useValues();await same(want)})}
test('T3.3 history picture stored as an asset keeps its values [L1]',async()=>{
 await reset(make({},F));let id=(await run(recipes.dark)).historyId,want=last('/generate');$('cancelAI').click();await openHistory(id)
 $('updateAsset').click();await until(()=>!loadingLib,5000);libraryDialog.close();scramble('dark');await openAsset();await useValues();await same(want)})
test('T3.4 values from a repaired picture rebuild the original [L2]',async()=>{
 await reset(make({},F));await run(recipes.dark);let want=last('/generate'),src=L();$('accept').click();await until(()=>!dirty,4000)
 $('editSeed').value=777;await repair([{x:320,y:500},{x:340,y:560}]);$('cancelAI').click();$('exitMask').click();scramble('dark')
 let a=await openAsset();check(a.kind==='repair'||a.instruction,'repair was not stored');await useValues()
 n=d.layers.findIndex(l=>l.id===src.id);L().visible=true;await same(want)})
test('T3.11 a repaired picture keeps generation values and repair values apart [L2]',async()=>{
 await reset(make({},F));await run(recipes.dark);$('accept').click();await until(()=>!dirty,4000);$('editSeed').value=777;$('editNoise').value=.45;$('fixPrompt').value='fix the hand'
 await repair([{x:320,y:500},{x:340,y:560}]);$('accept').click();await until(()=>!dirty,4000);let l=(await server()).layers.at(-1)
 check(l.seed===111&&l.kind==='full'&&l.repairSeed===777&&l.prompt===recipes.dark.prompt,'layer: '+[l.seed,l.kind,l.repairSeed])
 scramble('dark');$('editSeed').value=1;$('editNoise').value=.9;$('fixPrompt').value='x';await openAsset();await useValues()
 let got=['seedAI','kind','promptAI','editSeed','editNoise','fixPrompt'].map(k=>$(k).value).join('|');check(got==='111|full|1boy, katana|777|0.45|fix the hand','panel: '+got)
 await openAsset();$('place').click();await until(()=>!loadingLib,5000);check(L().seed===111&&L().repairSeed===777,'placed: '+[L().seed,L().repairSeed])
 await run();check(candidate.repairSeed===undefined&&candidate.instruction===undefined,'a new picture inherits repair values');$('cancelAI').click();check(!busyAI&&!brushEdit,'cancel goes back to the repair mask')})
test('T3.12 a repaired drawing that was never generated leaves the generation values alone [L2]',async()=>{
 await reset(make({},F));$('fixPrompt').value='fix the hand';$('editSeed').value=777;await repair([{x:320,y:500},{x:340,y:560}]);$('cancelAI').click();check(brushEdit,'cancel must return to the mask');$('exitMask').click()
 panel({prompt:'mine',seed:42});await openAsset();await useValues();check($('promptAI').value==='mine'&&$('seedAI').value==='42'&&$('editSeed').value==='777','panel: '+[$('promptAI').value,$('seedAI').value,$('editSeed').value])})
test('T3.13 repaired pictures stored by 0.5.9: the repair Seed is not taken for the generation Seed [L2]',async()=>{
 await reset(make({},F));let c=await run(recipes.dark);await snapshotAsset({...c,kind:'repair',seed:777,instruction:'fix',denoise:.6});$('cancelAI').click();scramble('dark')
 await openAsset();await useValues();check($('seedAI').value==='9'&&$('editSeed').value==='777'&&$('promptAI').value==='1boy, katana'&&$('pack58').value==='dark','panel: '+[$('seedAI').value,$('editSeed').value])
 check(/Seed/.test($('status').textContent),'the user is not told: '+$('status').textContent)})
test('T3.5 repair does not take its Negative from the open Subject [A3]',async()=>{
 await reset(make({},F));await run(recipes.dark);$('accept').click();await until(()=>!dirty,4000);panel({subject:'animal'})
 await repair([{x:320,y:500},{x:340,y:560}]);let neg=last('/detail').negative;$('cancelAI').click();$('exitMask').click()
 check(!/\b(human|person|people|man|1boy)\b/.test(neg),'repairing a human layer sends: '+neg.match(/human.{0,40}/)?.[0])})
test('T3.14 repair sends the Negative the picture was made with and leaves the panel as it was [A3]',async()=>{
 for(let k of ['dark','base','p11']){await reset(make({},F));await run(recipes[k]);let want=last('/generate').negative;$('accept').click();await until(()=>!dirty,4000);scramble(k);let was=JSON.stringify(getPanel58())
 await repair([{x:320,y:500},{x:340,y:560}]);$('cancelAI').click();$('exitMask').click();check(last('/detail').negative===want,k+': '+last('/detail').negative);check(JSON.stringify(getPanel58())===was,k+': panel changed')}})
test('T3.15 repairing a hand drawing: no words against people from the open Subject, typed words stay [A3]',async()=>{
 await reset(make({},F));panel({subject:'animal'});$('neg57').value+=', my word';await repair([{x:320,y:500},{x:340,y:560}]);let neg=last('/detail').negative;$('cancelAI').click();$('exitMask').click()
 check(!/human|person|1boy/.test(neg)&&/watermark/.test(neg)&&/my word/.test(neg),neg)})
const fix=async()=>{let was=JSON.stringify(getPanel58());await repair([{x:320,y:500},{x:340,y:560}]);$('cancelAI').click();$('exitMask').click();check(JSON.stringify(getPanel58())===was,'panel changed');return last('/detail').negative}
test('T3.17 words typed into the Negative after generating are sent with a repair [N1]',async()=>{
 for(let k of ['dark','base','p11','plain']){await reset(make({},F));await run(recipes[k]||{subject:'human',prompt:'1boy'});let want=last('/generate').negative;$('accept').click();await until(()=>!dirty,4000)
  check(await fix()===want,k+', nothing typed: '+last('/detail').negative)
  $('neg57').value+=', extra fingers, (torn, blurry, ragged edge:1.2)\nEXTRA fingers,, '+want.split(', ')[0].toUpperCase()+', ';check(await fix()===want+', extra fingers, (torn, blurry, ragged edge:1.2)',k+': '+last('/detail').negative)}})
test('T3.18 with another Subject open only the typed words are added, not its own words [N1]',async()=>{
 await reset(make({},F));await run({subject:'human',prompt:'1boy',set:{neg57:'my own negative'}});let want=last('/generate').negative;$('accept').click();await until(()=>!dirty,4000)
 for(let subject of ['animal','object','background','effect','free','human']){panel({subject});let box=$('neg57').value;check(await fix()===want,subject+': '+last('/detail').negative)
  for(let text of [box+', extra fingers','extra fingers, '+box,box.replace(', blurry',', extra fingers, blurry'),box.replace(', portrait',', extra fingers'),box.toUpperCase().replaceAll(', ',' ,')+',extra fingers']){if(!/extra/.test(text))continue;$('neg57').value=text;check(await fix()===want+', extra fingers',subject+' / '+text+' -> '+last('/detail').negative)}}
 panel({subject:'human'});$('neg57').value+=', 1girl';check(await fix()===want+', 1girl','own word, no such automatic word: '+last('/detail').negative)
 panel({subject:'animal'});$('neg57').value+=', 1girl';check(await fix()===want+', 1girl','own word next to the automatic one: '+last('/detail').negative)})
test('T3.6 generating does not need one particular history file [L3]',async()=>{
 await reset(make({},F));panel();await tell('/__preset',{hide:'record'})
 try{await generateAI();check(candidate,'message shown: '+$('notice').textContent)}finally{await tell('/__preset',{hide:''})}})
test('T3.8 values from a V0.5.8 history record [L1]',async()=>{
 for(let k of ['dark','base','p11']){await reset(make({},F));let id=(await run(recipes[k])).historyId,want=last('/generate');delete want.recipe;$('cancelAI').click();await tell('/__old',{id})
 scramble(k);await openHistory(id);await useValues();await run();let got=last('/generate');delete got.recipe;$('cancelAI').click()
 let bad=Object.keys(want).filter(q=>JSON.stringify(want[q])!==JSON.stringify(got[q]));check(!bad.length,k+' changed: '+bad)}})
test('T3.9 P11 still works after its history record is gone [L3]',async()=>{
 await reset(make({},F));panel();await run();$('cancelAI').click();await tell('/__preset',{hide:'record'})
 try{panel({subject:'human'});await generateAI();check(candidate&&last('/generate').style.length>50,'message shown: '+$('notice').textContent)}finally{await tell('/__preset',{hide:''})}})
test('T3.10 no preset anywhere: works without P11, clear message with P11 [L3]',async()=>{
 await reset(make({},F));await tell('/__preset',{hide:'all'})
 try{panel({subject:'human'});await generateAI();check(!candidate&&/P11/.test($('notice').textContent),'with P11: '+$('notice').textContent)
 panel();await generateAI();check(candidate,'without P11: '+$('notice').textContent)}finally{await tell('/__preset',{hide:''})}})
test('T3.7 P11 has an effect when switched on after a Dark Ink B asset [L4]',async()=>{
 await reset(make({},F));await run(recipes.dark);$('cancelAI').click();panel();await openAsset();await useValues()
 $('ref57').click();check($('ref57').checked,'setup');check(plan57().stylePower>0,'reference weight stays 0')})
test('T3.16 weight 0 chosen with P11 on is kept, only an unused weight is replaced [L4]',async()=>{
 await reset(make({},F));await run({subject:'human',set:{power:0}});$('cancelAI').click();scramble('dark');await openAsset();await useValues();check($('ref57').checked&&+$('power').value===0,'chosen 0 became '+$('power').value)
 await run(recipes.dark);let want=last('/generate');$('cancelAI').click();panel();await openAsset();await useValues();check(+$('power').value===.4&&$('pv').textContent==='0.40','weight '+$('power').value+' shown '+$('pv').textContent);await same(want)})

// ---------- T4 thin lines ----------
const swords={'300x8':x=>x.fillRect(560,700,300,8),'450x14':x=>x.fillRect(560,700,450,14),'450x30':x=>x.fillRect(560,700,450,30),'upright 10x260':x=>x.fillRect(420,240,10,260)}
const lost=new Set(['300x8','450x14','upright 10x260'])
for(let [name,blade] of Object.entries(swords))for(let subject of ['animal','object'])test('T4.1 Smart Crop keeps the blade: '+name+' / '+subject+(lost.has(name)?' [A1]':''),async()=>{
 await reset(make({},x=>{x.fillRect(300,500,260,500);blade(x)}));let a=await shot(d.layers);panel({subject});check($('crop57').value==='smart','Smart Crop is no longer the default')
 let b=await shot([await run()]);check(Math.abs(a.r-b.r)<=4&&Math.abs(a.t-b.t)<=4,'right edge '+a.r+' -> '+b.r+', top '+a.t+' -> '+b.t)})
test('T4.2 Smart Crop still drops a stray dot',async()=>{
 await reset(make({},x=>{x.fillRect(300,500,260,500);x.fillRect(1300,300,10,10)}));let a=await shot(d.layers),b=await shot([await run({subject:'animal'})])
 check(a.r>1300&&b.r<600,'right edge '+a.r+' -> '+b.r)})

const body=x=>x.fillRect(300,500,260,500)
for(let [name,extra,keep] of [['blade 40 px away from the hand',x=>x.fillRect(600,700,300,8),true],['long blade far from the body',x=>x.fillRect(700,700,300,8),true],['many small feathers near the body',x=>{for(let i=0;i<6;i++)x.fillRect(585+i*45,600,20,5)},true],['stray scribble 84x21 far away',x=>x.fillRect(1300,560,84,3),false]])
test('T4.3 Smart Crop: '+name+' is '+(keep?'kept [A1]':'dropped'),async()=>{
 await reset(make({},x=>{body(x);extra(x)}));let a=await shot(d.layers),b=await shot([await run({subject:'animal'})])
 check(keep?Math.abs(a.r-b.r)<=4:b.r<600,'right edge '+a.r+' -> '+b.r)})

// ---------- T5 loading errors ----------
test('T5.7 a tile that failed once is loaded again later',async()=>{
 await reset(make({},F));let id=(await server()).layers[0].tiles['0,0'].id,decode=HTMLImageElement.prototype.decode
 images.delete(id);HTMLImageElement.prototype.decode=()=>Promise.reject(new Error('offline'))
 try{await fetchTile(id).catch(()=>{})}finally{HTMLImageElement.prototype.decode=decode}
 let ok=await Promise.race([fetchTile(id).then(()=>true,()=>false),sleep(3000)]);pending.delete(id);check(ok,'the failed request is kept, no new attempt')})
const asked=async id=>(await (await realFetch('/__asked')).json())['/tile/'+id]||0
async function lose(){ // one picture on the screen, its file gone, nothing in memory
 await reset(make({},x=>x.fillRect(300,300,100+lose.n++,150)));fit();let id=(await server()).layers[0].tiles['0,0'].id // new art each time: a browser may reuse a picture it has loaded before
 await file(id+'.png','hide');let before=await asked(id);L().tiles={'0,0':{...L().tiles['0,0'],id}};return [id,before]}
lose.n=0
test('T5.9 a missing file is not requested over and over, and appears by itself when it is back',async()=>{
 let [id,start]=await lose(),shown=()=>images.has(id)
 try{for(let i=0;i<70;i++){schedule();await sleep(50)}
  let n=await asked(id)-start;check(n>=2,'no new attempt in 3.5 s');check(n<=3,n+' requests in 3.5 s');check(!shown(),'setup')
 }finally{await file(id+'.png','restore')}
 check(await until(shown,6000),'still missing 6 s after the file came back');check((await shot(d.layers)).m>500,'picture not drawn')})
test('T5.10 an action by the user tries a missing file at once, one request each',async()=>{
 let [id]=await lose();paint();await until(()=>failed.has(id),2000);let start=await asked(id)
 try{for(let i=0;i<3;i++)check(await fetchTile(id).then(()=>false,()=>true),'missing file reported as loaded');let n=await asked(id)-start;check(n===3,n+' requests for 3 actions')
 }finally{await file(id+'.png','restore')}
 check(await fetchTile(id).then(()=>true,()=>false),'not loaded after the file came back');check(!failed.has(id),'failure still remembered')})

// ---------- run ----------
try{
 if(!await until(()=>d&&ready56,15000))throw Error('page did not start: '+$('status').textContent)
 for(let [id,fn] of tests){if(!only.some(p=>id.startsWith(p)))continue
  let r={id,status:'PASS',info:''},limit
  try{await Promise.race([fn(),new Promise((_,no)=>limit=setTimeout(()=>no(Error('test timed out')),30000))])}
  catch(e){r.status=e instanceof Fail?'FAIL':'ERROR';r.info=String(e instanceof Fail?e.message:e.stack||e).slice(0,500)}
  clearTimeout(limit);await tell('/__result',r)}
}catch(e){await tell('/__result',{id:'T0 page start',status:'ERROR',info:String(e.stack||e)})}
window.onbeforeunload=null
await tell('/__result',{done:true})
})()
