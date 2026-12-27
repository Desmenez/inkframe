import base64,http.client,io,json,os,random,subprocess,sys,time,urllib.request,webbrowser,uuid,shutil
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
proc=None # ComfyUI, started at the end of this file
def stopped():
    # Its port closes a moment before the process is gone.
    try:return proc is not None and proc.wait(1) is not None
    except subprocess.TimeoutExpired:return False
def api(path,data=None):
    # 'ai stopped' tells the page that waiting does not help. An AI that is still starting, or that answers with an error, is not stopped.
    try:
        with urllib.request.urlopen('http://127.0.0.1:18214/api/'+path,json.dumps(data).encode() if data else None,timeout=15) as f:return json.load(f)
    except urllib.error.HTTPError:raise
    except (OSError,http.client.HTTPException) as e:
        if stopped():raise RuntimeError('ai stopped') from e
        raise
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
# ---------- panels from the script ----------
# ask_ai is the only place that knows which AI reads the text: another one can be used by changing that function alone.
TEXT_AI='gemma4_12b_int8_convrot.safetensors'
asking={}
def ask_ai(system,text,seed,job,most=2048):
    if TEXT_AI not in models('text_encoders'):raise RuntimeError('nomodel')
    n=lambda cls,**x:{'class_type':cls,'inputs':x}
    sampling={'sampling_mode':'on','sampling_mode.temperature':.6,'sampling_mode.top_k':64,'sampling_mode.top_p':.95,'sampling_mode.min_p':.05,'sampling_mode.repetition_penalty':1.0,'sampling_mode.presence_penalty':0.0,'sampling_mode.seed':seed}
    g={'1':n('CLIPLoader',clip_name=TEXT_AI,type='stable_diffusion'),
    '2':n('TextGenerateV2',clip=['1',0],prompt=text,system_prompt=system,max_length=most,thinking=False,use_default_template=True,mtp='auto',**sampling),
    '3':n('PreviewAny',source=['2',0])}
    try:key=job['key']=api('prompt',{'prompt':g})['prompt_id']
    except urllib.error.HTTPError as e:raise RuntimeError('ai failed') from e
    except OSError as e:raise RuntimeError('ai wait') from e
    for _ in range(900):
        time.sleep(1)
        if job['stop']:
            tell_ai('queue',{'delete':[key]})
            tell_ai('interrupt',{'prompt_id':key})
            raise RuntimeError('stopped')
        try:h=api('history/'+key).get(key)
        except OSError:continue # busy loading the model
        if h:
            if '3' not in h['outputs']:raise RuntimeError('stopped' if job['stop'] else 'ai failed')
            return h['outputs']['3']['text'][0]
    tell_ai('interrupt',{'prompt_id':key})
    raise RuntimeError('ai failed')
def tell_ai(path,data): # these answer without text
    try:api(path,data)
    except (OSError,ValueError,RuntimeError):pass
# The answer is short on purpose (this model writes 2-3 tokens a second here): spoken lines are named by number, so their words are never copied by the AI.
PLAN_AI="""You are the storyboard editor of a black-and-white Thai manga / vertical webtoon. You split the given script into comic panels. Spoken lines in the script have a number: #1, #2, #3.

Answer with one line of text for each panel and nothing else, in this form:
size | visible characters | numbers of the spoken lines | picture

Example:
big | - | - | มุมกว้าง ตลาดกลางคืน คนเดินแน่น
wide | มิน, ต้น | 1,2 | มินยื่นถุงขนมให้ต้น ต้นทำหน้างง
small | ต้น | 3 | โคลสอัพตาต้นเบิกกว้าง
small | - | - | ถุงขนมหล่นพื้น

- size: "big" for a turning point, a new place or a strong moment (at most one in five panels), "wide" for normal panels, "small" for quick reactions, details and close-ups. Two "small" panels stand side by side, so use "small" in pairs.
- visible characters: names as they are in the character list or the script, "-" when nobody is visible.
- numbers: the spoken lines heard in this panel, "-" when it is silent. Every number of the script is used exactly once, in order. At most three in one panel: use more panels for a longer conversation and change the camera.
- picture: in Thai, one short sentence of at most 15 words: camera, pose, expression. Only what can be drawn, no dialogue.

Follow the order of the script. Do not add events that are not in the script; a silent panel for the place or a reaction is fine."""
def read_panels(text): # every line in the asked form; whatever is around them is skipped
    out=[]
    for line in text.splitlines():
        v=[x.strip() for x in line.strip().strip('|').split('|',3)]
        size=re.sub('[^a-z]','',v[0].lower())
        if len(v)<4 or size not in ('big','wide','small') or not v[3]:continue
        who=[w.strip()[:120] for w in v[1].split(',') if w.strip(' -')][:12]
        out.append(dict(size=size,who=who,lines=[int(n) for n in re.findall(r'\d{1,5}',v[2])][:40],picture=v[3][:2000]))
    return out
# One panel, described for the drawing AI in the English words that it knows.
WORDS_AI="""You write the prompt for an anime / manga image model (Illustrious, danbooru style tags) for one comic panel. The panel is described in Thai.

Answer with one line and nothing else, in this form:
subject | tags

Examples:
human | 1girl, 1boy, girl handing paper bag to boy, boy confused, tilted head, school uniform, night market, medium shot
background | wide shot, night market, crowded street, food stalls, hanging lanterns

- subject: "human" when a person is visible, "animal" for an animal, "object" for a thing without people, "background" for a place without people.
- tags: 6 to 16 short English tags or phrases, separated by commas. First the number of people (1girl, 1boy, 2boys), then pose, action, expression, looks and clothes, place, and the camera (close-up, upper body, wide shot, from above).
- Never use names: say how the character looks, from the character notes. If the notes do not say it, do not invent it.
- Only what is in this panel. The panels before it only help to know the place.
- No Thai, no dialogue, no colors except black hair or white hair, no words about style, quality, panels or speech bubbles."""
def read_words(text):
    for line in text.splitlines():
        subject,bar,tags=line.strip().strip('|').partition('|')
        subject=re.sub('[^a-z]','',subject.lower())
        if not bar and line.count(',')>2: # only the tags: it forgets the first word now and then
            subject,tags='human' if re.search(r'\b\d+\+?(girl|boy)s?\b',line) else 'free',line
        tags=[' '.join(t.split()).strip(' ."') for t in re.split('[,|]',tags)]
        tags=[t for t in dict.fromkeys(tags) if t and t.isascii()]
        if subject in ('human','animal','object','background','free') and tags:return dict(subject=subject,words=', '.join(tags[:24])[:700])
def plan(p):
    global asking
    if p['action']=='stop':
        asking['stop']=True
        return b'{}'
    if p['action'] not in ('ask','words'):raise ValueError('action')
    job=asking=dict(stop=False)
    if p['action']=='words':
        text=''
        who=[c['name'].strip()+(': '+' '.join(c['text'].split())[:400] if c['text'].strip() else '') for c in p['who'] if c['name'].strip()][:8]
        if who:text+='Characters in this panel:\n'+'\n'.join(who)+'\n\n'
        if p['before'].strip():text+='The panels before it:\n'+p['before'].strip()[:600]+'\n\n'
        text+='The panel:\n'+p['picture'].strip()[:2000]
        return answer(p,job,lambda seed:read_words(ask_ai(WORDS_AI,text,seed,job,220)))
    text=''
    if p['plot'].strip():text+='Synopsis, only for understanding:\n'+p['plot'].strip()[:2000]+'\n\n'
    cast=[c['name'].strip()+': '+' '.join(c['text'].split())[:300] for c in p['cast'] if c['name'].strip()][:30]
    if cast:text+='Characters:\n'+'\n'.join(cast)+'\n\n'
    if p['before'].strip():text+='The panels just before this part (already done, do not repeat them):\n'+p['before'].strip()[:800]+'\n\n'
    text+='Script to split into panels:\n<<<\n'+p['script'].strip()[:6000]+'\n>>>'
    def panels(seed):
        out=read_panels(ask_ai(PLAN_AI,text,seed,job))
        return out and dict(panels=out)
    return answer(p,job,panels)
def answer(p,job,ask): # one retry when the AI does not keep to the form
    while not lock.acquire(timeout=1): # one AI job at a time
        if job['stop']:raise RuntimeError('stopped')
    done=False
    try:
        for _ in range(2):
            out=ask(random.randrange(2**32))
            if out:break
        else:raise RuntimeError('answer')
        done=not p['last']
        return json.dumps(out,ensure_ascii=False).encode('utf8')
    finally:
        if not done:tell_ai('free',dict(unload_models=True,free_memory=True)) # the drawing AI needs the memory
        lock.release()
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
    # Written text is only here: 'plot' and 'cast' (characters: id, name, text) of a story, 'script' of an episode.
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
    return fresh(data,home)
def fresh(data,home):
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
def write_story(s):
    tmp=storyfile.with_suffix('.tmp')
    tmp.write_text(json.dumps(s,ensure_ascii=False),encoding='utf8')
    if storyfile.exists():
        spare=storyfile.with_suffix('.bak.tmp')
        spare.write_bytes(read_doc(storyfile))
        spare.replace(storyfile.with_suffix('.bak'))
    tmp.replace(storyfile)
def written(part,v):
    if part=='cast':
        if not isinstance(v,list) or len(v)>500:raise ValueError('long')
        for c in v:
            if set(c)!={'id','name','text'} or not re.fullmatch('[a-f0-9]{12}',c['id']) or not isinstance(c['name'],str) or not isinstance(c['text'],str):raise ValueError('cast')
            if len(c['name'])>120 or len(c['text'])>20000:raise ValueError('long')
    elif not isinstance(v,str):raise ValueError('text')
    elif len(v)>200000:raise ValueError('long')
    return v
def fill_text(s,old):
    # From a backup: only text that is empty here, and stories that are gone but had text.
    count=0
    for name,parts in (('stories',('plot','cast')),('items',('script',))):
        for v in old[name]:
            here=next((i for i in s[name] if i['id']==v['id']),None)
            if not here:
                if name=='stories' and any(v.get(k) for k in parts):
                    s[name].append(dict(v))
                    count+=1
                continue
            for k in parts:
                if v.get(k) and not here.get(k):
                    here[k]=v[k]
                    count+=1
    return count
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
        elif action=='write':
            # 'was': the text the page started from. Other text here means that another window saved meanwhile.
            part=p['part']
            if part not in ('plot','cast','script'):raise ValueError('part')
            home=next((v for v in (items if part=='script' else stories) if v['id']==p['id']),None)
            if not home:raise ValueError('episode' if part=='script' else 'story')
            value,now=written(part,p['value']),home.get(part) or ([] if part=='cast' else '')
            if now==value:return show_story(s)
            if now!=p['was']:raise ValueError('changed')
            home[part]=value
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
        write_story(s)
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


# ---------- backup ----------
# <chosen folder>/INKFRAME-Backup: 'pictures' (the pictures of all episodes, by content, never deleted), 'files' (every
# other file, named by its sha256) and 'copies/<time>.json' (which files belong to that time). A copy is written last,
# so an unfinished one never shows. Restoring only adds: nothing that is here now is replaced.
from pathlib import PurePosixPath
keepfile=root/'backup058.json'
try:conf=json.loads(keepfile.read_bytes())
except (OSError,ValueError):conf={}
keepstate=dict(error='',bad=0)
saving=threading.Lock() # one backup or restore at a time; always taken before 'gate'
marks={}                # file -> (size and time, sha256) of the last backup, so unchanged files are not read again
sha=lambda raw:hashlib.sha256(raw).hexdigest()
def put(path,raw):
    tmp=path.with_name(path.name+'.tmp')
    with open(tmp,'wb') as f:
        f.write(raw)
        f.flush()
        os.fsync(f.fileno())
    tmp.replace(path)
def set_conf(**new):
    conf.update(new)
    put(keepfile,json.dumps(conf,ensure_ascii=False).encode())
def place():
    # Never made again here: another disk can have the same drive letter.
    if not conf.get('dir'):raise ValueError('nodir')
    base=Path(conf['dir'])
    if not all((base/k).is_dir() for k in ('pictures','files','copies')):raise ValueError('gone')
    return base
def stamps(base):
    return sorted((e.name[:-5] for e in os.scandir(base/'copies') if re.fullmatch('\\d{8}-\\d{6}\\.json',e.name)),reverse=True)
def read_copy(base,k):
    if not re.fullmatch('\\d{8}-\\d{6}',k):raise ValueError('copy')
    try:return json.loads((base/'copies'/(k+'.json')).read_bytes())['files']
    except (ValueError,KeyError,TypeError) as e:raise ValueError('spoiled') from e
def piece(base,files,rel):
    raw=(base/'files'/files[rel]).read_bytes()
    if sha(raw)!=files[rel]:raise ValueError('spoiled')
    return raw
def read_library(path):
    # Copied by SQLite itself, so a picture that is being added cannot spoil the copy.
    tmp=root/'library'/'backup.tmp'
    try:
        with closing(sqlite3.connect(path,timeout=30)) as a,closing(sqlite3.connect(tmp)) as b:a.backup(b)
        return tmp.read_bytes()
    finally:tmp.unlink(missing_ok=True)
def make_copy():
    base=place()
    have={e.name for e in os.scandir(base/'files')}
    files,bad={},0
    def read(rel,path):
        nonlocal bad
        try:
            info=path.stat()
            mark=(info.st_size,info.st_mtime_ns)
            if rel in marks and marks[rel][0]==mark and marks[rel][1] in have:files[rel]=marks[rel][1]
            else:return rel,mark,read_library(path) if path==library else read_doc(path)
        except FileNotFoundError:pass
        except (OSError,sqlite3.Error) as e: # one file that cannot be read must not stop the rest
            bad+=1
            print('backup: cannot read',path.name,repr(e)[:200],file=sys.stderr)
    def keep(got):
        if not got:return
        rel,mark,raw=got
        k=sha(raw)
        if k not in have:
            put(base/'files'/k,raw)
            have.add(k)
        files[rel]=k
        if mark:marks[rel]=(mark,k)
    kinds=('.inkframe','.bak','.json','.sqlite3')
    with gate: # only reading here: a slow backup disk must not hold up saving
        s=read_story()
        if not any(p.stat().st_size for p in folder.glob('*.inkframe')) and not any(v.get(k) for v in [*s['stories'],*s['items']] for k in ('plot','cast','script')):return False # nothing drawn or written yet
        got=[read('project/'+p.name,p) for p in sorted(folder.iterdir()) if p.suffix in kinds]
        got.append(('index',None,show_story(s)))
    for g in got:keep(g)
    del got
    for name,where in (('library',root/'library'),('history',history)):
        for p in sorted(where.iterdir()) if where.is_dir() else ():
            if p.suffix in kinds:keep(read(name+'/'+p.name,p))
    keep(read('old/'+project.name,project))
    pics={e.name:e.stat().st_size for e in os.scandir(base/'pictures')}
    for e in os.scandir(folder):
        if not re.fullmatch('[a-f0-9]{64}\\.png',e.name) or pics.get(e.name)==e.stat().st_size:continue
        try:raw=read_doc(Path(e.path))
        except OSError:raw=b''
        if sha(raw)==e.name[:64]:put(base/'pictures'/e.name,raw)
        elif e.name not in pics:bad+=1 # damaged here; a good one in the backup stays
    keepstate['bad']=bad
    last=stamps(base)
    try:same=bool(last) and read_copy(base,last[0])==files
    except ValueError:same=False
    if not same:
        put(base/'copies'/f'{datetime.datetime.now():%Y%m%d-%H%M%S}.json',json.dumps(dict(files=files)).encode())
        try:thin(base)
        except (OSError,ValueError) as e:print('backup: cannot thin',repr(e)[:200],file=sys.stderr)
    return True
def thin(base):
    # Keeps the newest 24 copies, one a day for 30 days and one a month for ever.
    names=stamps(base)
    stay=set(names[:24])
    for size,count in ((8,30),(6,None)):
        first={}
        for k in names:first.setdefault(k[:size],k)
        stay|=set(list(first.values())[:count])
    if len(stay)==len(names):return
    used={v for k in stay for v in read_copy(base,k).values()} # raises when one cannot be read: then nothing is deleted
    for k in names:
        if k not in stay:(base/'copies'/(k+'.json')).unlink()
    for e in os.scandir(base/'files'):
        if re.fullmatch('[a-f0-9]{64}',e.name) and e.name not in used and e.stat().st_mtime<time.time()-86400:os.unlink(e.path)
def disk_error(e):
    if isinstance(e,ValueError):return e
    if getattr(e,'winerror',None) in (39,112) or getattr(e,'errno',None)==28:return ValueError('full')
    try:place()
    except (OSError,ValueError):return ValueError('gone')
    return ValueError('disk')
def backup():
    with saving:
        try:
            if make_copy():set_conf(last=time.time())
            keepstate['error']=''
        except (OSError,ValueError) as e:
            print('backup failed',repr(e)[:300],file=sys.stderr)
            keepstate['error']=str(disk_error(e))
            raise ValueError(keepstate['error']) from e
def keep_going():
    time.sleep(30)
    while True:
        try:
            if conf.get('dir'):backup()
        except Exception as e:print('backup',repr(e)[:300],file=sys.stderr) # shown on the first page; tried again later
        time.sleep(600)
def bring(base,ids):
    # Puts back pictures that are missing or damaged here. Returns those the backup does not have either.
    lost=[]
    for k in sorted(ids):
        if not re.fullmatch('[a-f0-9]{64}',k):raise ValueError('spoiled')
        if not broken(k):continue
        try:raw=(base/'pictures'/(k+'.png')).read_bytes()
        except FileNotFoundError:raw=b''
        if sha(raw)==k:put(folder/(k+'.png'),raw)
        else:lost.append(k)
    return lost
def restore(p):
    # With 'id': that episode, as a new one next to the present one. Without: everything that is missing here.
    with saving:
        base=place()
        files=read_copy(base,p['copy'])
        index=json.loads(piece(base,files,'index'))
        whole=not p.get('id')
        ready,failed,lost=[],0,0
        for i in index['items']:
            if not whole and i['id']!=p['id']:continue
            rels=['project/'+episode(i['id']).with_suffix(k).name for k in ('.inkframe','.bak')]
            if not any(k in files for k in rels):continue
            if whole:
                try:
                    with gate:
                        if open_doc(i['id'])[0]:continue
                except ValueError as e:
                    if str(e)=='locked':raise
            data=None
            for rel in rels:
                try:
                    data=json.loads(piece(base,files,rel))
                    ids=tile_ids(data)
                    break
                except (OSError,ValueError,KeyError,TypeError,AttributeError):data=None
            if not data:
                failed+=1
                continue
            gone=bring(base,ids)
            lost+=len(gone)
            if gone:data['lost']=sorted({*data.get('lost',[]),*gone})
            ready.append((i,data))
        if not whole and not ready:raise ValueError('spoiled')
        refs={d.get('charRef') for _,d in ready}
        chars=[c for c in index['chars'] if whole or c['id'] in refs]
        for c in chars:bring(base,{t['id'] for part in ('tiles','mask') for t in c[part].values()})
        more=dict(restored=len(ready),failed=failed,lost=lost,extra=0)
        with gate:
            s=read_story()
            for i,data in ready:
                home=i['story']
                then=next((v for v in index['stories'] if v['id']==home),dict(id=home,name=STORY_NAME+'1'))
                book=next((v for v in s['stories'] if v['id']==home),None)
                if not book:s['stories'].append(dict(then))
                elif not any(v['story']==home and episode(v['id']).exists() for v in s['items']):book.update({k:v for k,v in then.items() if not (k in ('plot','cast') and book.get(k))})
                if not whole:next(v for v in s['stories'] if v['id']==home).pop('trash',None)
                item={k:v for k,v in i.items() if k!='saved'}
                at=next((k for k,v in enumerate(s['items']) if v['id']==i['id']),None)
                if whole and not episode(i['id']).exists():
                    for k in ('writer','seq'):data.pop(k,None)
                    text=json.dumps(data,ensure_ascii=False)
                    if at is None:s['items'].append(item)
                    else:s['items'][at]=item
                else:
                    text=fresh(data,home)
                    item.update(id=uuid.uuid4().hex[:12],name=(i['name'][:80]+str(p.get('tail') or ''))[:120])
                    item.pop('trash',None)
                    # Next to the present one, but only while that is still in the same story.
                    s['items'].insert(at+1 if at is not None and s['items'][at]['story']==home else len(s['items']),item)
                    more['story']=home
                put(episode(item['id']),text.encode())
            for c in chars:
                if any(v['id']==c['id'] for v in s['chars']):continue
                if not whole:c['also']=sorted({*c.get('also',[]),*(i['story'] for i,_ in ready)})
                s['chars'].append(c)
            if whole:more['extra']=fill_text(s,index)
            write_story(s)
        if whole:more['extra']+=restore_rest(base,files)
        return show_story(s,**more)
def restore_rest(base,files):
    # Library, brushes, AI history and the old project: only what does not exist here.
    count=0
    for rel in files:
        where,name=PurePosixPath(rel).parent.name,PurePosixPath(rel).name
        home=dict(library=root/'library',history=history,old=root).get(where)
        if not home or not re.fullmatch('[\\w-]+\\.json',name) or (home/name).exists():continue
        home.mkdir(exist_ok=True)
        put(home/name,piece(base,files,rel))
        count+=1
    if 'library/'+library.name in files:
        assets() # makes the table on a new computer
        tmp=root/'library'/'restore.tmp'
        try:
            put(tmp,piece(base,files,'library/'+library.name))
            with closing(sqlite3.connect(tmp)) as old,closing(sqlite3.connect(library,timeout=30)) as db,db:
                if old.execute("SELECT 1 FROM sqlite_master WHERE name='items'").fetchone():
                    for row in old.execute('SELECT id,meta,thumb,image FROM items ORDER BY rowid'):
                        count+=db.execute('INSERT OR IGNORE INTO items VALUES(?,?,?,?)',row).rowcount
        finally:tmp.unlink(missing_ok=True)
    return count
def drives():
    import ctypes
    k=ctypes.windll.kernel32
    out=[]
    for n in range(26):
        d=chr(65+n)+':\\'
        if not k.GetLogicalDrives()>>n&1 or k.GetDriveTypeW(d) not in (2,3,4):continue
        label=ctypes.create_unicode_buffer(261)
        try:free=shutil.disk_usage(d).free
        except OSError:continue # an empty card reader
        k.GetVolumeInformationW(d,label,261,None,None,None,None,0)
        out.append(dict(path=d,name=label.value,free=free,same=same_drive(d)))
    return out
def disk_number(drive):
    # Two letters can be parts of one disk, which would lose both. None: a network or cloud drive.
    import ctypes
    from ctypes import wintypes as w
    k=ctypes.WinDLL('kernel32')
    k.CreateFileW.restype=w.HANDLE
    k.CreateFileW.argtypes=[w.LPCWSTR,w.DWORD,w.DWORD,w.LPVOID,w.DWORD,w.DWORD,w.HANDLE]
    k.DeviceIoControl.argtypes=[w.HANDLE,w.DWORD,w.LPVOID,w.DWORD,w.LPVOID,w.DWORD,ctypes.POINTER(w.DWORD),w.LPVOID]
    k.CloseHandle.argtypes=[w.HANDLE]
    h=k.CreateFileW('\\\\.\\'+drive,0,3,None,3,0,None)
    if h in (None,w.HANDLE(-1).value):return None
    try:
        out,size=(w.DWORD*3)(),w.DWORD()
        return (out[0],out[1]) if k.DeviceIoControl(h,0x2D1080,None,0,out,12,ctypes.byref(size),None) else None
    finally:k.CloseHandle(h)
def same_drive(d):
    a,b=Path(d).drive.lower(),root.drive.lower()
    return a==b or len(a)==2 and disk_number(a) is not None and disk_number(a)==disk_number(b)
def look(where):
    if not where:return dict(dir='',drives=drives())
    d=Path(where)
    if not d.is_absolute():raise ValueError('folder')
    names=[]
    try:
        for e in os.scandir(d):
            try:
                if e.is_dir() and not e.stat(follow_symlinks=False).st_file_attributes&6:names.append(e.name) # not hidden or system
            except OSError:pass
    except OSError as e:raise ValueError('folder') from e
    return dict(dir=str(d),up='' if d.parent==d else str(d.parent),names=sorted(names,key=str.lower),same=same_drive(d))
def choose(where):
    d=Path(where)
    if not d.is_absolute() or not d.is_dir():raise ValueError('folder')
    base=d if d.name=='INKFRAME-Backup' else d/'INKFRAME-Backup'
    if base.resolve().is_relative_to(code.parent):raise ValueError('inside')
    with saving:
        try:
            for k in ('pictures','files','copies'):(base/k).mkdir(parents=True,exist_ok=True)
            put(base/'copies'/'check',b'ok')
            (base/'copies'/'check').unlink()
        except OSError as e:raise ValueError('write') from e
        if str(base)!=conf.get('dir'):
            marks.clear()
            set_conf(dir=str(base),last=0)
        keepstate.update(error='',bad=0)
def backups(p=None):
    if p:
        action=p['action']
        try:
            if action=='look':return json.dumps(look(p['dir']),ensure_ascii=False).encode()
            if action=='list':return json.dumps(stamps(place())).encode()
            if action=='open':
                base=place()
                files=read_copy(base,p['copy'])
                s=json.loads(piece(base,files,'index'))
                s['items']=[i for i in s['items'] if any('project/'+episode(i['id']).with_suffix(k).name in files for k in ('.inkframe','.bak'))]
                return json.dumps(s,ensure_ascii=False).encode()
            if action=='restore':return restore(p)
        except OSError as e:raise disk_error(e) from e
        if action=='set':choose(p['dir'])
        elif action=='now':backup()
        else:raise ValueError('action')
    return json.dumps(dict(dir=conf.get('dir',''),last=conf.get('last',0),same=bool(conf.get('dir')) and same_drive(conf['dir']),**keepstate),ensure_ascii=False).encode()


class Handler(BaseHTTPRequestHandler):
    def log_request(self,*a):
        if self.path!='/alive':super().log_request(*a) # the page asks every few seconds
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
                elif self.path=='/backup':out=backups(data)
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
                elif self.path=='/plan':out=plan(data)
                elif self.path=='/ink':out=ink(data['raw'],data['level']).encode()
                else:return self.send_error(404)
            elif self.path=='/alive':out=b'ok'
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
            elif self.path=='/backup':out=backups()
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
    threading.Thread(target=keep_going,daemon=True).start()
    try:srv.serve_forever()
    finally:proc.terminate()












