import base64,io,json,os,random,subprocess,sys,time,urllib.request,webbrowser,uuid,shutil
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from PIL import Image,ImageOps
code=Path(__file__).resolve().parent
os.chdir(code)
root=code.parent/'Workspace'
if not (root/'library').is_dir():raise RuntimeError('Missing Workspace')
old=code.parent/'Engine'
comfy=old/'ComfyUI'
project=root/'episode058.json'
def api(path,data=None):
    with urllib.request.urlopen('http://127.0.0.1:18214/api/'+path,json.dumps(data).encode() if data else None,timeout=15) as f:return json.load(f)
import threading,re,datetime
from PIL import ImageFilter,ImageEnhance
history=root/'history058'
lock=threading.Lock()
def encode(im):
    b=io.BytesIO()
    im.save(b,'PNG')
    return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
def readpic(s):
    return Image.open(io.BytesIO(base64.b64decode(s.split(',')[1])))
def ink(src,level):
    im=readpic(src).convert('L')
    if level:
        sharp=im.filter(ImageFilter.UnsharpMask(1.4,160,2))
        im=Image.blend(im,sharp.point(lambda x:0 if x<78 else 255 if x>180 else int((x-78)*2.5)),level/100)
    return encode(im)
def record(p,src,stamp=None,key=None):
    k=key or uuid.uuid4().hex
    thumb=readpic(src)
    thumb.thumbnail((230,300))
    obj=dict(p,id=k,date=stamp or datetime.datetime.now().isoformat(timespec='seconds'),raw=src,art=ink(src,p['ink']),thumb=encode(thumb))
    tmp=history/(k+'.tmp')
    tmp.write_text(json.dumps(obj),encoding='utf8')
    tmp.replace(history/(k+'.json'))
    return obj
def listing():
    arr=[]
    for f in history.glob('*.json'):
        # One damaged or incomplete record must not hide the others. The file is left as it is.
        try:
            a=json.loads(f.read_bytes())
            if not isinstance(a['id'],str):raise ValueError('id')
            arr.append({k:a[k] for k in ('id','date','seed','strength','model','thumb','ink')})
        except (OSError,ValueError,KeyError,TypeError,RecursionError) as e:print('skipped history',f.name,repr(e)[:200],file=sys.stderr)
    return sorted(arr,key=lambda a:str(a['date']),reverse=True)
def models(folder):
    return [p.name for p in (comfy/'models'/folder).glob('*.safetensors')]
def prepare(g,p):
    if p['model'] not in models('checkpoints'):raise ValueError('Missing checkpoint')
    if p.get('lora'):
        if p['lora'] not in models('loras'):raise ValueError('Missing LoRA')
        g['11']=dict(class_type='LoraLoader',inputs=dict(model=['1',0],clip=['1',1],lora_name=p['lora'],strength_model=p['mix'],strength_clip=p['mix']))
        for n in ['2','3']:g[n]['inputs']['clip']=['11',1]
        g['8']['inputs']['model']=['11',0]
    if p.get('ref') and p['weight']>0:
        fn=uuid.uuid4().hex+'.png'
        ImageOps.pad(readpic(p['ref']).convert('RGB'),(640,640),color='white').save(root/'input'/fn)
        g['12']=dict(class_type='LoadImage',inputs=dict(image=fn))
        g['13']=dict(class_type='CLIPVisionLoader',inputs=dict(clip_name='ViT-H.safetensors'))
        g['14']=dict(class_type='IPAdapterModelLoader',inputs=dict(ipadapter_file='ip-adapter-plus_sdxl_vit-h.safetensors'))
        g['15']=dict(class_type='IPAdapterAdvanced',inputs=dict(model=g['8']['inputs']['model'],image=['12',0],clip_vision=['13',0],ipadapter=['14',0],weight=p['weight'],weight_type='linear',combine_embeds='concat',start_at=0,end_at=.85,embeds_scaling='V only'))
        g['8']['inputs']['model']=['15',0]
def run(p):
    with lock:
        return json.dumps(record(p,generate(p))).encode()


import math
from PIL import ImageDraw
def extend(g,p,im):
    def n(t,**kw):return dict(class_type=t,inputs=kw)
    def save(pic):
        fn=uuid.uuid4().hex+'.png'
        pic.save(root/'input'/fn)
        return fn
    if p.get('style') and p.get('stylePower',0)>0:
        fn=save(ImageOps.pad(readpic(p['style']).convert('RGB'),(640,640),color='white'))
        g['20']=n('LoadImage',image=fn)
        g['21']=n('CLIPVisionLoader',clip_name='ViT-H.safetensors')
        g['22']=n('IPAdapterModelLoader',ipadapter_file='ip-adapter-plus_sdxl_vit-h.safetensors')
        g['23']=n('IPAdapterAdvanced',model=g['8']['inputs']['model'],image=['20',0],clip_vision=['21',0],ipadapter=['22',0],weight=p['stylePower'],weight_type='linear',combine_embeds='concat',start_at=0,end_at=.85,embeds_scaling='V only')
        g['8']['inputs']['model']=['23',0]
    if p.get('pose',0)>0 and not p.get('mask'):
        pose=Image.new('RGB',im.size)
        draw=ImageDraw.Draw(pose)
        pts=p['points']
        if len(pts)!=18:raise ValueError('18 joints required')
        edges=[(1,2),(1,5),(2,3),(3,4),(5,6),(6,7),(1,8),(8,9),(9,10),(1,11),(11,12),(12,13),(1,0),(0,14),(14,16),(0,15),(15,17)]
        colors=[(255,0,0),(255,85,0),(255,170,0),(255,255,0),(170,255,0),(85,255,0),(0,255,0),(0,255,85),(0,255,170),(0,255,255),(0,170,255),(0,85,255),(0,0,255),(85,0,255),(170,0,255),(255,0,255),(255,0,170),(255,0,85)]
        for (i,j),c in zip(edges,colors):
         # A hidden joint is null. Two joints on (almost) the same pixel have no bone between them.
         if pts[i] is None or pts[j] is None:continue
         x,y=pts[i];u,v=pts[j];length=math.hypot(x-u,y-v)
         if length<1:continue
         draw.polygon([((x+u)/2+(x-u)/2*math.cos(t*.1)+6*math.sin(t*.1)*(v-y)/length,(y+v)/2+(y-v)/2*math.cos(t*.1)+6*math.sin(t*.1)*(x-u)/length) for t in range(63)],fill=tuple(int(n*.6) for n in c))
        for pt,c in zip(pts,colors):
         if pt is None:continue
         x,y=pt
         draw.ellipse((x-5,y-5,x+5,y+5),fill=c)
        g['16']=n('LoadImage',image=save(pose))
        g['17']=n('ControlNetLoader',control_net_name='control-lora-openposeXL2-rank256.safetensors')
        g['18']=n('ControlNetApplyAdvanced',positive=['6',0],negative=['6',1],control_net=['17',0],image=['16',0],strength=p['pose'],start_percent=0,end_percent=.84)
        g['8']['inputs'].update(positive=['18',0],negative=['18',1])
    if p.get('mask'):
        base=readpic(p['source']).convert('RGB')
        mask=readpic(p['mask']).convert('L')
        if base.size!=im.size or mask.size!=im.size or not mask.getbbox():raise ValueError('invalid mask')
        g['24']=n('LoadImage',image=save(base))
        g['25']=n('LoadImageMask',image=save(mask.convert('RGB')),channel='red')
        g['26']=n('VAEEncode',pixels=['24',0],vae=['1',2])
        g['27']=n('SetLatentNoiseMask',samples=['26',0],mask=['25',0])
        g['8']['inputs'].update(positive=['6' if p.get('guide') else '2',0],negative=(['6',1] if p.get('guide') else ['3',0]),latent_image=['27',0],denoise=p['denoise'])
        g['2']['inputs']['text']='monochrome, manga, black ink, '+p['instruction']+', '+p['prompt']
def repair(p):
    with lock:
        generated=readpic(ink(generate(p),p['ink']))
        mask=readpic(p['mask']).convert('L')
        src=readpic(p['source']).convert('L')
        merged=encode(Image.composite(generated,src,mask))
        meta={k:v for k,v in p.items() if k not in ('source','mask')}
        meta.update(ink=0,repair=True)
        return json.dumps(record(meta,merged)).encode()


def generate(p):
    fn=uuid.uuid4().hex+'.png'
    im=Image.open(io.BytesIO(base64.b64decode(p['image'].split(',')[1]))).convert('L')
    ImageOps.invert(im).convert('RGB').save(root/'input'/fn)
    def n(t,**kw):return dict(class_type=t,inputs=kw)
    g={
    '1':n('CheckpointLoaderSimple',ckpt_name=p['model']),
    '2':n('CLIPTextEncode',clip=['1',1],text='monochrome, manga, greyscale, black ink, high contrast, '+p['prompt']+', masterpiece, best quality, very aesthetic'),
    '3':n('CLIPTextEncode',clip=['1',1],text=p['negative']),
    '4':n('LoadImage',image=fn),
    '5':n('ControlNetLoader',control_net_name='scribble.safetensors'),
    '6':n('ControlNetApplyAdvanced',positive=['2',0],negative=['3',0],control_net=['5',0],image=['4',0],strength=float(p['strength']),start_percent=0,end_percent=.78),
    '7':n('EmptyLatentImage',width=im.width,height=im.height,batch_size=1),
    '8':n('KSampler',model=['1',0],positive=['6',0],negative=['6',1],latent_image=['7',0],seed=int(p['seed']),steps=int(p['steps']),cfg=float(p['cfg']),sampler_name='euler_ancestral',scheduler='normal',denoise=1),
    '9':n('VAEDecode',samples=['8',0],vae=['1',2]),
    '10':n('SaveImage',images=['9',0],filename_prefix='INK')}
    prepare(g,p)
    extend(g,p,im)
    key=api('prompt',{'prompt':g})['prompt_id']
    for _ in range(900):
        time.sleep(1)
        h=api('history/'+key).get(key)
        if h:
            if '10' not in h['outputs']:raise RuntimeError('See v058-ai.log')
            file=h['outputs']['10']['images'][0]['filename']
            buf=io.BytesIO()
            Image.open(root/'output'/file).convert('L').save(buf,'PNG')
            return 'data:image/png;base64,'+base64.b64encode(buf.getvalue()).decode()
    raise TimeoutError()
def export(data):
    import zipfile
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w') as z:
        k=0
        for a in data['panels']:
            src=a['art'] if a['show'] else a['sketch']
            h=a['h']
            if h not in (448,768,1152):raise ValueError()
            im=Image.new('L',(768,h+min(3000,max(0,int(a['gap'])))),255)
            if src:im.paste(Image.open(io.BytesIO(base64.b64decode(src.split(',')[1]))).convert('L'),(0,0))
            for y in range(0,im.height,1280):
                k+=1
                buf=io.BytesIO()
                im.crop((0,y,768,min(im.height,y+1280))).save(buf,'PNG')
                z.writestr(f'{k:04}.png',buf.getvalue())
    return out.getvalue()
sys.path.insert(0,str(old/'v045/runtime'))
def cut(data):
    import onnxruntime as ort,numpy as np
    from scipy import ndimage
    src=readpic(data['source']).convert('RGBA')
    im=Image.new('RGB',src.size,'white')
    im.paste(src,mask=src.getchannel('A'))
    with lock:
        if not hasattr(cut,'net'):cut.net=ort.InferenceSession(str(old/'v045/anime.onnx'),providers=['CPUExecutionProvider'])
        x=np.asarray(im.resize((1024,1024)),dtype=np.float32).transpose(2,0,1)[None]/255
        m=cut.net.run(None,{cut.net.get_inputs()[0].name:x})[0].squeeze()
    m=(m-m.min())/max(float(np.ptp(m)),1e-6)
    m=np.array(Image.fromarray(m).resize(src.size))
    if data.get('point'):
        x,y=map(int,data['point'])
        labels,_=ndimage.label(m>.35)
        pick=labels[y,x]
        if not pick:raise ValueError('click inside subject')
        m*=ndimage.binary_dilation(labels==pick,iterations=2)
    alpha=np.minimum(np.asarray(src.getchannel('A')),np.clip((m-.06)*290,0,255).astype('uint8'))
    if not alpha.any():raise ValueError('empty selection')
    src.putalpha(Image.fromarray(alpha))
    return encode(src).encode()

def detail(p):
    src=readpic(p['source']).convert('RGB')
    mask=readpic(p['mask']).convert('L')
    bounds=mask.getbbox()
    if not bounds or mask.size!=src.size:raise ValueError('empty mask')
    x,y,r,b=bounds
    side=max(192,r-x,b-y)
    margin=max(48,side//3)
    box=(max(0,x-margin),max(0,y-margin),min(src.width,r+margin),min(src.height,b+margin))
    patch=src.crop(box)
    scale=896/max(patch.size)
    size=tuple(max(256,64*round(t*scale/64)) for t in patch.size)
    def zoom(im):return encode(im.crop(box).resize(size,Image.Resampling.LANCZOS))
    opts=dict(p,image=zoom(readpic(p['image'])),source=zoom(src),mask=zoom(mask),pose=0)
    with lock:
        result=readpic(ink(generate(opts),p['ink'])).convert('RGBA').resize(patch.size,Image.Resampling.LANCZOS)
    out=Image.new('RGBA',src.size)
    out.paste(result,box[:2])
    out.putalpha(mask)
    return encode(out).encode()


import hashlib,zipfile
def fonts():
    """Every font family of this computer: [{name, thai}]. Only names, asked from Windows; nothing is read from the font files."""
    import ctypes
    from ctypes import wintypes as w
    class LogFont(ctypes.Structure):
        _fields_=[(k,w.LONG) for k in ('height','width','escapement','orientation','weight')]+[(k,w.BYTE) for k in ('italic','underline','strikeout','charset','out','clip','quality','pitch')]+[('face',w.WCHAR*32)]
    found={}
    kind=ctypes.WINFUNCTYPE(ctypes.c_int,ctypes.POINTER(LogFont),ctypes.c_void_p,w.DWORD,w.LPARAM)
    def one(font,metric,type_,data):
        name=font.contents.face
        if name and name[0]!='@' and not type_&1 and name not in ('Modern','Roman','Script'):
            found[name]=found.get(name,False) or font.contents.charset&255==222
        return 1
    user,gdi=ctypes.WinDLL('user32'),ctypes.WinDLL('gdi32')
    user.GetDC.argtypes=[w.HWND];user.GetDC.restype=w.HDC
    user.ReleaseDC.argtypes=[w.HWND,w.HDC]
    gdi.EnumFontFamiliesExW.argtypes=[w.HDC,ctypes.POINTER(LogFont),kind,w.LPARAM,w.DWORD]
    dc=user.GetDC(None)
    try:gdi.EnumFontFamiliesExW(dc,ctypes.byref(LogFont(charset=1)),kind(one),0,0)
    finally:user.ReleaseDC(None,dc)
    return [dict(name=k,thai=v) for k,v in sorted(found.items())]
folder=root/'v058'/'project'
folder.mkdir(exist_ok=True)
doc=folder/'project.inkframe'
storyfile=folder/'story.json'
def episode(ep):
    # One story has many episodes. Episode '1' is the project file of all work before episodes. Pictures are shared in this folder.
    if ep=='1':return doc
    if not re.fullmatch('[a-f0-9]{12}',ep):raise ValueError('episode')
    return folder/f'ep-{ep}.inkframe'
gate=threading.Lock()
def read_doc(path):
    # Another program (antivirus, backup) can hold the file for a moment: that is not a damaged file.
    for wait in (.1,.4):
        try:return path.read_bytes()
        except FileNotFoundError:raise
        except OSError:time.sleep(wait)
    return path.read_bytes()
def tile_ids(data):
    # Every picture a project uses. Raises when the page could not open the project.
    if not isinstance(data['revision'],int) or not data['layers']:raise ValueError('project')
    return {t['id'] for l in [*data['layers'],*(data.get('versions') or [])] for part in ('tiles','mask') for t in l[part].values()}
def sound(k):
    # A picture file is complete when its content matches its name. Raises OSError when it cannot be read right now.
    try:return hashlib.sha256(read_doc(folder/(k+'.png'))).hexdigest()==k
    except FileNotFoundError:return False
def broken(k):
    try:return not sound(k)
    except OSError:return True
def open_doc(ep='1'):
    # (project, from_backup). The backup is used when the main file is missing or damaged; no file is changed here.
    # A file that cannot be read now (locked by another program) is not damaged: 'locked' tells the page to try again.
    found=False
    doc=episode(ep)
    for path in (doc,doc.with_suffix('.bak')):
        try:
            data=json.loads(read_doc(path))
            tile_ids(data)
            return data,path!=doc
        except FileNotFoundError:pass
        except OSError as e:raise ValueError('locked') from e
        except (ValueError,KeyError,TypeError,AttributeError,RecursionError) as e:
            found=True
            print('cannot open',path.name,repr(e)[:200],file=sys.stderr)
    if found:raise ValueError('damaged')
    return None,False
def store_canvas(data,ep='1'):
    # Another program can also lock a file between reading and writing: the page keeps its work and tries again.
    try:return write_canvas(data,ep)
    except PermissionError as e:raise ValueError('locked') from e
def write_canvas(data,ep='1'):
    doc=episode(ep)
    with gate:
        now,backup=open_doc(ep)
        # A page that is newer than the backup had the project open before the main file was damaged: it may continue.
        if now and now['revision']!=data['revision'] and not (backup and data['revision']>now['revision']):
            # The same page wrote the current revision but never got the reply: it may continue.
            # Any other page, and a late older request from this page, is still refused.
            if not data.get('writer') or now.get('writer')!=data['writer'] or data['seq']<now['seq']:raise ValueError('revision')
            if data['seq']==now['seq']:return str(now['revision']).encode()
            data['revision']=now['revision']
        # Told apart from a lock, and before anything is written: waiting does not help, and each try would renew the .bak.
        if now and not backup:
            fixed=[p.name for p in (doc,doc.with_suffix('.bak')) if p.exists() and not os.access(p,os.W_OK)]
            if fixed:raise ValueError(' '.join(['readonly',*fixed]))
        files=data.pop('files')
        for k in ('lost','recovered'):data.pop(k,None)
        # Refuse new references to pictures whose file is missing or damaged. Pictures that were already lost from saved
        # work stay allowed (also after undo, so they are remembered in 'lost'), otherwise the user could never save again.
        # Only pictures that enter or leave the project are read, so an autosave stays fast.
        used=tile_ids(data)
        known=tile_ids(now)|set(now.get('lost',[])) if now else set()
        bad=[k for k in sorted(used-known-set(files)) if not sound(k)]
        if bad:raise ValueError(' '.join(['tile',*bad[:20]]))
        there={p.name for p in os.scandir(folder)}|{k+'.png' for k in files}
        lost=sorted(k for k in known if k+'.png' not in there or k not in used and k not in files and broken(k))
        if lost:data['lost']=lost
        for k,url in files.items():
            raw=base64.b64decode(url.split(',')[1])
            if hashlib.sha256(raw).hexdigest()!=k:raise ValueError('hash')
            path=folder/(k+'.png')
            if broken(k):
                tmp=path.with_suffix('.tmp')
                tmp.write_bytes(raw)
                tmp.replace(path)
        data['revision']+=1
        # After a recovery, skip the numbers the damaged files may have used: a tab still showing one must not match.
        if backup:data['revision']+=1+len(list(folder.glob(doc.stem+'.damaged-*')))
        tmp=doc.with_suffix('.tmp')
        tmp.write_text(json.dumps(data,ensure_ascii=False),encoding='utf8')
        if not doc.exists():pass
        elif backup:doc.rename(folder/f'{doc.stem}.damaged-{datetime.datetime.now():%Y%m%d-%H%M%S-%f}.inkframe')
        else:
            # Not copied straight over the .bak: a lock in the middle would leave it empty.
            spare=doc.with_suffix('.bak.tmp')
            spare.write_bytes(read_doc(doc))
            spare.replace(doc.with_suffix('.bak'))
        tmp.replace(doc)
        return str(data['revision']).encode()
def load_canvas(ep='1'):
    # writer/seq/lost stay on the server: a page that sends the project back must not inherit them.
    with gate:data,backup=open_doc(ep)
    if not data and ep!='1':raise ValueError('missing')
    if not data:return b'null'
    out={k:v for k,v in data.items() if k not in ('writer','seq','lost')}
    if backup:out['recovered']=True
    return json.dumps(out,ensure_ascii=False).encode()
STORY_NAME='\u0e40\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e17\u0e35\u0e48 '
EPISODE_NAME='\u0e15\u0e2d\u0e19\u0e17\u0e35\u0e48 '
def read_story():
    # stories: id, name. items (episodes): id, name, story, thumb. chars: the shared characters. The drawings are never
    # in here: when this file is lost, every episode that has a file comes back in its story, only the names are new.
    out=None
    for path in (storyfile,storyfile.with_suffix('.bak')):
        try:
            data=json.loads(read_doc(path))
            for i in data['items']:episode(i['id']),i['name'].strip()
            for c in data['chars']:c['id'],c['ep']
            if 'stories' not in data:data['stories']=[dict(id='1',name=data.pop('name') or STORY_NAME+'1')] # the first form had one story
            for v in data['stories']:v['id'],v['name'].strip()
            out=data
            break
        except FileNotFoundError:pass
        except OSError as e:raise ValueError('locked') from e
        except (ValueError,KeyError,TypeError,AttributeError):print('cannot open',path.name,file=sys.stderr)
    out=out or dict(stories=[],items=[],chars=[])
    stories,items=out['stories'],out['items']
    have={i['id'] for i in items}
    files={p.stem[3:]:p.stat().st_ctime for p in folder.glob('ep-*') if re.fullmatch('ep-[a-f0-9]{12}\\.(inkframe|bak)',p.name)}
    for ep in ['1',*sorted(files,key=files.get)]:
        if ep in have:continue
        try:home=str((open_doc(ep)[0] or {}).get('story') or '1')
        except ValueError:home='1'
        count=sum(i.get('story','1')==home for i in items)
        items.append(dict(id=ep,story=home,name=EPISODE_NAME+str(count+1)))
    for i in items:
        i.setdefault('story','1')
        if not any(v['id']==i['story'] for v in stories):stories.append(dict(id=i['story'],name=STORY_NAME+str(len(stories)+1)))
    return out
def show_story(s,**more):
    items=[]
    for i in s['items']:
        try:saved=episode(i['id']).stat().st_mtime
        except OSError:saved=0
        items.append(dict(i,saved=saved))
    return json.dumps(dict(s,items=items,**more),ensure_ascii=False).encode()
def story(p=None):
    try:return change_story(p)
    except PermissionError as e:raise ValueError('locked') from e
def new_episode(s,p):
    # Page size as asked; slice height and character reference as in the last episode of the story.
    if not (isinstance(p['w'],int) and 256<=p['w']<=8192 and isinstance(p['h'],int) and 256<=p['h']<=200000):raise ValueError('size')
    last=next((i for i in reversed(s['items']) if i['story']==p['story'] and not i.get('trash')),None)
    try:before=(open_doc(last['id'])[0] if last else None) or {}
    except ValueError:before={}
    layers=[dict(name=name,id=str(uuid.uuid4()),tiles={},mask={},x=0,y=0,s=1,r=0,fx=1,fy=1,alpha=100,blend='source-over',visible=True,locked=False,group='') for name in ('Background','Character','Effects')]
    data=dict(w=p['w'],h=p['h'],slice=before.get('slice') or 1280,layers=layers,activeLayer=layers[1]['id'],revision=1,story=p['story'])
    if any(c['id']==before.get('charRef') for c in s['chars']):data.update({k:before[k] for k in ('charRef','charBox','charPower') if k in before})
    return data
def copy_episode(ep,home):
    # Pictures are shared by name, so only the project file is copied. The layers get ids of their own: the copy and its
    # character must not be taken for those of the first episode.
    data,_=open_doc(ep)
    if not data:raise ValueError('missing')
    for k in ('writer','seq'):data.pop(k,None)
    data.update(revision=1,story=home)
    text=json.dumps(data,ensure_ascii=False)
    for l in data['layers']:
        if len(l['id'])==36:text=text.replace(l['id'],str(uuid.uuid4()))
    return text
def move_story(s,item,to):
    # Characters go along: the old story keeps those of this episode, the new one gets the one this episode uses.
    old=item['story']
    try:ref=(open_doc(item['id'])[0] or {}).get('charRef')
    except ValueError as e:
        if str(e)=='locked':raise
        ref=None
    home={i['id']:i['story'] for i in s['items']}
    for c in s['chars']:
        seen={home.get(c['ep']),*c.get('also',[])}
        if old not in seen:continue
        if c['ep']==item['id']:c['also']=sorted((seen|{old})-{to,None})
        elif c['id']==ref and to not in seen:c['also']=sorted({*c.get('also',[]),to})
    item['story']=to
    s['items'].remove(item)
    s['items'].append(item)
def change_story(p):
    with gate:
        s=read_story()
        if p is None:return show_story(s)
        action,stories,items=p['action'],s['stories'],s['items']
        more={}
        name=str(p.get('name') or '').strip()[:120]
        if action in ('rename','move','trash','thumb','copy','send'):
            item=next((i for i in items if i['id']==p['id']),None)
            if not item:raise ValueError('episode')
        if action in ('title','bin','add'):
            book=next((v for v in stories if v['id']==p['story' if action=='add' else 'id']),None)
            if not book:raise ValueError('story')
        if action=='story':
            more['added']=uuid.uuid4().hex[:12]
            stories.append(dict(id=more['added'],name=name or STORY_NAME+str(len(stories)+1)))
        elif action=='title':book['name']=name or book['name']
        elif action=='bin':book['trash']=bool(p['trash'])
        elif action=='rename':item['name']=name or item['name']
        elif action=='move':
            # 'before': the episode it goes in front of; without it, the end.
            items.remove(item)
            items.insert(next((k for k,i in enumerate(items) if i['id']==p.get('before')),len(items)),item)
        elif action=='trash':item['trash']=bool(p['trash']) # the file stays where it is, so it can always come back
        elif action=='thumb':
            if not p['thumb'].startswith('data:image/jpeg;base64,') or len(p['thumb'])>200000:raise ValueError('thumb')
            item.update(thumb=p['thumb'],w=int(p['w']),h=int(p['h']))
        elif action=='char':
            char={k:p['char'][k] for k in ('id','name','tiles','mask','ep','box','power')}
            for part in ('tiles','mask'):
                for t in char[part].values():
                    if not re.fullmatch('[a-f0-9]{64}',t['id']):raise ValueError('tile')
            also=next((c['also'] for c in s['chars'] if c['id']==char['id'] and c.get('also')),None)
            if also:char['also']=also
            s['chars']=[c for c in s['chars'] if c['id']!=char['id']]+[char]
        elif action=='copy':
            text=copy_episode(item['id'],item['story'])
            more['added']=uuid.uuid4().hex[:12]
            path=episode(more['added'])
            tmp=path.with_suffix('.tmp')
            tmp.write_text(text,encoding='utf8')
            tmp.replace(path)
            items.insert(items.index(item)+1,dict(item,id=more['added'],name=name or item['name']))
        elif action=='send':
            to=p['story']
            if not to:
                to=uuid.uuid4().hex[:12]
                stories.append(dict(id=to,name=name or STORY_NAME+str(len(stories)+1)))
            if not any(v['id']==to and not v.get('trash') for v in stories):raise ValueError('story')
            if to!=item['story']:move_story(s,item,to)
        elif action=='add':
            data=new_episode(s,p)
            more['added']=uuid.uuid4().hex[:12]
            path=episode(more['added'])
            tmp=path.with_suffix('.tmp')
            tmp.write_text(json.dumps(data,ensure_ascii=False),encoding='utf8')
            tmp.replace(path)
            items.append(dict(id=more['added'],story=p['story'],name=name or EPISODE_NAME.strip(),w=p['w'],h=p['h']))
        else:raise ValueError('action')
        tmp=storyfile.with_suffix('.tmp')
        tmp.write_text(json.dumps(s,ensure_ascii=False),encoding='utf8')
        if storyfile.exists():
            spare=storyfile.with_suffix('.bak.tmp')
            spare.write_bytes(read_doc(storyfile))
            spare.replace(storyfile.with_suffix('.bak'))
        tmp.replace(storyfile)
        return show_story(s,**more)
def slices(data):
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w') as archive:
        for j,s in enumerate(data):
            archive.writestr(f'{j+1:04}.png',base64.b64decode(s.split(',')[1]))
    return buf.getvalue()


import sqlite3
from contextlib import closing
library=root/'library'/'assets.sqlite3'
def assets(p=None,key=None):
    with closing(sqlite3.connect(library,timeout=30)) as db,db:
        db.execute('CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, meta TEXT, thumb TEXT, image BLOB)')
        if key:
            return db.execute('SELECT image FROM items WHERE id=?',(key,)).fetchone()[0]
        if p is None:
            return json.dumps([dict(json.loads(meta),thumb=thumb) for meta,thumb in db.execute('SELECT meta,thumb FROM items ORDER BY rowid DESC')]).encode()
        action=p['action']
        if action=='create':
            pic=readpic(p['image'])
            if pic.width*pic.height>40000000:raise ValueError('image too large')
            pic=pic.convert('RGBA')
            if not pic.getbbox():raise ValueError('empty')
            buf=io.BytesIO()
            pic.save(buf,'PNG')
            k=uuid.uuid4().hex
            meta=dict(id=k,w=pic.width,h=pic.height,created=datetime.datetime.now().isoformat(timespec='seconds'),fav=False,trash=False)
            for field in ('name','category','tags','prompt','seed','strength','stylePower','kind','settings58','instruction','repairSeed','denoise','scale','angle','fx','fy','blend','alpha'):
                if field in p:meta[field]=p[field]
            pic.thumbnail((240,220))
            db.execute('INSERT INTO items VALUES(?,?,?,?)',(k,json.dumps(meta),encode(pic),buf.getvalue()))
        elif action=='update':
            k=p['id']
            meta=json.loads(db.execute('SELECT meta FROM items WHERE id=?',(k,)).fetchone()[0])
            for field in ('name','category','tags','fav','trash'):
                if field in p:meta[field]=p[field]
            db.execute('UPDATE items SET meta=? WHERE id=?',(json.dumps(meta),k))
        else:raise ValueError('action')
        return json.dumps(meta).encode()


brushfile=root/'library'/'brushes.json'
def brushdb(data=None):
    with gate:
        current=json.loads(brushfile.read_bytes()) if brushfile.exists() else dict(revision=0,items=[],stars=[])
        if data is None:return json.dumps(current).encode()
        if current['revision']!=data.get('revision') or len(data['items'])>500:raise ValueError('reload')
        data['revision']+=1
        encoded=json.dumps(data,ensure_ascii=False).encode()
        if len(encoded)>2000000:raise ValueError('too large')
        tmp=brushfile.with_suffix('.tmp')
        tmp.write_bytes(encoded)
        if brushfile.exists():shutil.copyfile(brushfile,brushfile.with_suffix('.bak'))
        tmp.replace(brushfile)
        return encoded


presetfile=root/'library'/'p-manga.json'
def preset():
    # Model, LoRA and P11 picture used by Layer AI. Copied once from the history record it came from,
    # so deleting history can no longer stop generation. Without either, generation works without P11.
    with gate:
        if presetfile.exists():return presetfile.read_bytes()
        source=history/'8e1625774d9448b780da011d4cad6a1c.json'
        if not source.exists():return json.dumps(dict(model='animagine.safetensors',lora='LineAniRedmondV2-Lineart-LineAniAF.safetensors',style='')).encode()
        record=json.loads(source.read_bytes())
        out=json.dumps({k:record.get(k,'') for k in ('model','lora','style')}).encode()
        tmp=presetfile.with_suffix('.tmp')
        tmp.write_bytes(out)
        tmp.replace(presetfile)
        return out


class Handler(BaseHTTPRequestHandler):
    def handle_route(self):
        if self.headers.get('Host')!='127.0.0.1:18784':return self.send_error(403)
        try:
            typ='text/plain; charset=utf-8'
            if self.command=='POST':
                if self.headers.get('Origin')!='http://127.0.0.1:18784':return self.send_error(403)
                raw=self.rfile.read(int(self.headers['Content-Length']))
                data=json.loads(raw)
                if self.path=='/brushes':out=brushdb(data)
                elif self.path=='/assets':out=assets(data)
                elif self.path=='/canvas':out=store_canvas(data)
                elif re.fullmatch('/canvas/[a-f0-9]{12}',self.path):out=store_canvas(data,self.path[8:])
                elif self.path=='/story':out=story(data)
                elif self.path=='/slices':out=slices(data);typ='application/zip'
                elif self.path=='/cut':out=cut(data)
                elif self.path=='/detail':out=detail(data)
                elif self.path=='/save':
                    tmp=project.with_suffix('.tmp')
                    tmp.write_bytes(raw)
                    if project.exists():shutil.copyfile(project,project.with_suffix('.bak'))
                    tmp.replace(project)
                    out=b'ok'
                elif self.path=='/export':
                    out=export(data)
                    typ='application/zip'
                elif self.path=='/generate':out=run(data)
                elif self.path=='/repair':out=repair(data)
                elif self.path=='/ink':out=ink(data['raw'],data['level']).encode()
                else:return self.send_error(404)
            elif self.path=='/':
                typ='text/html; charset=utf-8'
                out=Path('v058/home.html').read_bytes()
            elif re.fullmatch('/ep/(1|[a-f0-9]{12})',self.path):
                typ='text/html; charset=utf-8'
                out=Path('v058/index.html').read_bytes()
            elif self.path=='/ai':
                typ='text/html; charset=utf-8'
                out=Path('v058/ai.html').read_bytes()
            elif self.path=='/canvas':out=load_canvas()
            elif re.fullmatch('/canvas/[a-f0-9]{12}',self.path):out=load_canvas(self.path[8:])
            elif self.path=='/story':out=story()
            elif re.fullmatch('/tile/[a-f0-9]{64}',self.path):
                typ='image/png'
                out=(folder/(self.path[6:]+'.png')).read_bytes()
            elif self.path=='/brushes':out=brushdb()
            elif self.path=='/assets':out=assets()
            elif re.fullmatch('/assets/[a-f0-9]{32}',self.path):
                typ='image/png'
                out=assets(key=self.path[8:])
            elif self.path=='/preset':out=preset()
            elif self.path=='/fonts':out=json.dumps(fonts(),ensure_ascii=False).encode('utf8')
            elif self.path=='/models':out=json.dumps(dict(model=models('checkpoints'),lora=models('loras'))).encode()
            elif self.path=='/history':out=json.dumps(listing()).encode()
            elif re.fullmatch('/history/[a-z0-9_]+',self.path):out=(history/(self.path.split('/')[-1]+'.json')).read_bytes()
            elif self.path=='/load':out=project.read_bytes() if project.exists() else b'null'
            elif self.path=='/status':
                try:out=api('system_stats')['devices'][0]['name'].encode()
                except OSError:
                    self.send_response(503)
                    self.end_headers()
                    return
            else:return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type',typ)
            self.send_header('Cache-Control','no-store')
            self.end_headers()
            self.wfile.write(out)
        except Exception as e:
            import traceback
            traceback.print_exc()
            self.send_error(500,str(e).encode('ascii','replace').decode())
    do_GET=do_POST=handle_route
if __name__=='__main__':
    srv=ThreadingHTTPServer(('127.0.0.1',18784),Handler)
    log=open(root/'v058-ai.log','w')
    proc=subprocess.Popen([sys.executable,'main.py','--port','18214','--disable-auto-launch','--deterministic','--input-directory',str(root/'input'),'--output-directory',str(root/'output'),'--temp-directory',str(root/'temp'),'--user-directory',str(root/'user')],cwd=comfy,stdout=log,stderr=log)
    if '--test' not in sys.argv:webbrowser.open('http://127.0.0.1:18784')
    try:srv.serve_forever()
    finally:proc.terminate()












