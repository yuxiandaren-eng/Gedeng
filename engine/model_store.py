"""Fixed, opt-in model downloads. No scripts, executable installers or archives.

The release pins the exact SHA-256, length and paths. HTTP never sees songs or
model API keys. Downloads resume in a sibling partial file; only fully verified
weights are installed. Existing unknown files are not deleted.
"""
from pathlib import Path
from time import monotonic, sleep
import hashlib,os,re,shutil
from worker import Problem

# These public links may redirect to time-limited object storage. The user
# cannot supply a URL, domain, filesystem path, command or archive name.
HF='https://huggingface.co/'
MS='https://modelscope.cn/models/'
QW='Qwen3-4B-Q4_K_M.gguf'
CATALOG={
    'voice':('日语听写与对时','whisper/model.bin',483546902,
        '3e305921506d8872816023e4c273e75d2419fb89b24da97b4fe7bce14170d671',
        (MS+'Systran/faster-whisper-small/resolve/master/model.bin',
         HF+'Systran/faster-whisper-small/resolve/main/model.bin')),
    'mt':('日中翻译','translate/model.bin',490667752,
        'a1826980fc5c037e69c7ac94fcb56c03001a66f380eb71863cc0a3879e71421b',
        (HF+'ishiki-emo/mojicast-m2m100-ct2/resolve/main/model.bin',)),
    'teacher':('离线千问 4B','Models/'+QW,2497280256,
        '7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5',
        (MS+'Qwen/Qwen3-4B-GGUF/resolve/master/'+QW,
         HF+'Qwen/Qwen3-4B-GGUF/resolve/main/'+QW))
}
SUPPORT={'voice':['voice.onnx','whisper/config.json','whisper/tokenizer.json','whisper/vocabulary.txt'],
         'mt':['translate/config.json','translate/sentencepiece.model','translate/shared_vocabulary.json'],
         'teacher':['gedeng_reader.dll','Models/LICENSE','Models/README.md']}
def model_root():
    target=os.environ.get('GEDENG_DATA_ROOT')
    if not target:return Path.cwd()
    p=Path(target)/'离线模型'
    if not p.is_absolute() or p.is_symlink() or p.is_junction():
        raise Problem('离线模型目录不可用。')
    p.mkdir(parents=True,exist_ok=True)
    return p

def runtime_files(key):
    # Model data follows the library. DLLs and tokenizers stay in Engine.
    root=model_root()
    if root==Path.cwd():return root
    for name in SUPPORT[key]:
        src=Path(name)
        if src.suffix not in ('.json','.txt','.model'):continue
        dst=root/name
        if dst.is_symlink() or dst.is_junction() or dst.parent.is_symlink() or dst.parent.is_junction():
            raise Problem('模型配套文件路径异常。')
        if dst.is_file() and dst.stat().st_nlink!=1:raise Problem('配套文件位置被占用。')
        if not dst.is_file() or digest(dst)!=digest(src):
            import uuid
            temp=dst.with_name('.support-'+uuid.uuid4().hex)
            shutil.copyfile(src,temp)
            os.replace(temp,dst)
    return root

def files(key):
    if not isinstance(key,str) or key not in CATALOG:raise Problem('没有这个可选模型。')
    root=model_root()
    p=root/CATALOG[key][1]
    part=p.with_name('.gedeng-'+key+'.partial')
    for x in (p.parent,p,part):
        if x.is_symlink() or x.is_junction() or not x.resolve().is_relative_to(root.resolve()):
            raise Problem('模型路径不符合要求，请完整解压程序后重试。')
        if x!=p.parent and x.exists() and (not x.is_file() or x.stat().st_nlink!=1):
            raise Problem('模型位置被占用，请换一个文件夹解压歌灯。')
    if root!=Path.cwd():p.parent.mkdir(parents=True,exist_ok=True)
    return p,part

def size(p):
    return p.stat().st_size if p.is_file() else 0

def digest(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()

def status(key,verify=False):
    label,path,total,sha,urls=CATALOG[key]
    p,tmp=files(key)
    have=size(p)
    ok=have==total
    verified=bool(verify and ok and digest(p)==sha)
    if verify:ok=verified
    return dict(installed=ok,verified=verified,broken=p.exists() and not ok,
                partial=min(total,size(tmp)),total=total,
                complete=all(size(Path(f))>0 for f in SUPPORT[key]))

def inventory():
    return {k:status(k) for k in CATALOG}

def require(key):
    label=CATALOG[key][0]
    state=status(key,True)
    if not state['complete']:raise Problem('配套文件不完整，请先重新解压轻量主包。')
    if not state['installed']:
        if state['broken']:raise Problem(label+'校验未通过，请在「离线模型」中校验并修复。')
        raise Problem('尚未安装'+label+'。请从「AI 助教 → 离线模型」按需下载。')

def allowed(url):
    from urllib.parse import urlsplit
    try:
        address=urlsplit(url)
        name=address.hostname or ''
        return (address.scheme=='https' and not address.username and not address.password
                and address.port in (None,443) and
                any(name==h or name.endswith('.'+h) for h in ('modelscope.cn','huggingface.co','hf.co','xethub.hf.co')))
    except ValueError:return False

def read_remote(url,start):
    import ssl,urllib.request as request
    class Trusted(request.HTTPRedirectHandler):
        def redirect_request(self,req,fp,code,msg,headers,newurl):
            if not allowed(newurl):
                raise OSError('model host not allowed')
            return super().redirect_request(req,fp,code,msg,headers,newurl)
    if not allowed(url):raise Problem('这个地址不在受信任的公开模型源中。')
    headers={'Accept-Encoding':'identity','User-Agent':'GeDengDesktop/2.0'}
    if start:headers['Range']='bytes=%d-'%start
    download=request.Request(url,headers=headers)
    opener=request.build_opener(Trusted,request.HTTPSHandler(context=ssl.create_default_context()))
    return opener.open(download,timeout=36)

def receive(url,tmp,total,progress):
    offset=size(tmp)
    if offset>total:raise Problem('之前的下载大小异常，请清除未完成的下载后重试。')
    if offset==total:return
    with read_remote(url,offset) as r:
        if r.status==206:
            header=r.headers.get('Content-Range','')
            m=re.fullmatch(r'bytes (\d+)-(\d+)/(\d+)',header)
            if not m or int(m[1])!=offset or int(m[3])!=total or not offset<=int(m[2])<total:
                raise OSError('incorrect download range')
        elif r.status==200:
            offset=0  # A server can ignore Range. Never append a second copy.
        else:raise OSError('bad status')
        remaining=total-offset
        length=int(r.headers.get('Content-Length') or '0')
        if length and length!=remaining:raise OSError('incorrect file length')
        if shutil.disk_usage(tmp.parent).free<remaining+32*1024**2:
            raise Problem('当前磁盘空间不足，请先腾出空间再继续。')
        t0=tick=monotonic()
        start=offset
        with tmp.open('ab' if offset else 'wb',buffering=0) as f:
            while True:
                data=r.read(min(262144,total-offset+1))
                if not data:break
                if offset+len(data)>total:raise OSError('larger than expected')
                if f.write(data)!=len(data):raise OSError('write interrupted')
                offset+=len(data)
                now=monotonic()
                if now-tick>.37 or offset==total:
                    tick=now
                    speed=(offset-start)/max(.05,now-t0)/1000000
                    progress(offset,speed)
            if offset!=total:raise OSError('premature end')
            os.fsync(f.fileno())

def install(key,notify):
    import http.client
    label,path,total,sha,urls=CATALOG[key]
    p,tmp=files(key)
    if not status(key)['complete']:raise Problem('配套文件不完整，请先完整解压歌灯轻量主包。')
    if key=='teacher':
        import teacher
        if not teacher.supported():raise Problem('本机不满足离线千问的处理器要求，请改用基础翻译或联网模型。')
    if size(p)==total and digest(p)==sha:
        notify(100,label+'已通过校验')
        return
    def progress(offset,speed):
        notify(min(97,2+95*offset/total),'%s　%.1f / %.1f MB　%.1f MB/s'%(label,offset/1e6,total/1e6,speed))
    if shutil.disk_usage(p.parent).free<max(0,total-size(tmp))+32*1024**2:
        raise Problem('请先腾出至少 %.2f GB 的磁盘空间。'%((total-size(tmp))/1e9+.04))
    for attempt in range(max(3,len(urls)*2)):
        url=urls[attempt%len(urls)]
        if size(tmp)<total:
            site='魔搭' if url.startswith(MS) else 'Hugging Face'
            notify(2+95*size(tmp)/total,('重新连接' if attempt else '正在连接')+site+' · '+label)
            try:
                receive(url,tmp,total,progress)
            except PermissionError:
                raise Problem('无法写入模型目录，请将歌灯完整解压至可写的普通文件夹。') from None
            except (http.client.HTTPException,OSError,ValueError) as e:
                if getattr(e,'errno',None)==28:raise Problem('磁盘空间不足。已保留下载进度。') from None
                if attempt+1<max(3,len(urls)*2):sleep(.4)
                continue
        notify(98,'正在校验文件 · '+label)
        if size(tmp)==total and digest(tmp)==sha:
            # Keep a pre-existing, nonmatching file with a unique backup name.
            if p.exists():
                import uuid
                old=p.with_name(p.name+'.backup-'+uuid.uuid4().hex[:10])
                p.rename(old)
                try:tmp.rename(p)
                except OSError:
                    if not p.exists():old.rename(p)
                    raise
            else:tmp.rename(p)
            notify(100,label+'已就绪')
            return
        # Only the application's own partial download may be discarded here.
        if tmp.is_file():tmp.unlink()
        if attempt+1==max(3,len(urls)*2):
            raise Problem('模型校验未通过，未安装。可以重新下载或复制完整文件。')
    raise Problem('模型下载未完成。已保留进度，请稍后继续，也可以复制已下载的模型。')

def manage(job,notify):
    op=job.get('op')
    if op=='inventory':return dict(packs=inventory())
    keys=job.get('packs')
    if not isinstance(keys,list) or not 1<=len(keys)<=3 or not all(isinstance(k,str) and k in CATALOG for k in keys) or len(set(keys))!=len(keys):
        raise Problem('请选择可用的离线模型。')
    if op=='download':
        if job.get('online') is not True:raise Problem('需要先确认本次下载。')
        total=sum(CATALOG[k][2] for k in keys)
        done=0
        for k in keys:
            install(k,lambda pct,msg:notify((100*done+pct*CATALOG[k][2])/total,msg))
            done+=CATALOG[k][2]
    elif op=='uninstall':
        if len(keys)!=1 or job.get('confirm') is not True:raise Problem('请先确认要移除的模型。')
        k=keys[0];p,tmp=files(k)
        if job.get('partial') is True:
            if tmp.is_file():tmp.unlink()
        elif status(k,True)['verified']:p.unlink()
        else:raise Problem('文件未通过校验，为避免误删，没有移除。')
    elif op=='verify':
        known=inventory()
        for i,k in enumerate(keys):
            notify(5+90*i/len(keys),'校验文件 · '+CATALOG[k][0])
            known[k]=status(k,True)
        return dict(packs=known)
    else:raise Problem('未知的模型操作。')
    result=inventory()
    for k in keys:
        if op=='download':result[k]['verified']=True
    return dict(packs=result)
