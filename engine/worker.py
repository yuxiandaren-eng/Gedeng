"""歌灯. Read one bounded request from stdin; never write customer content to disk."""
from pathlib import Path
import base64, binascii, json, os, sys, re
from time import monotonic
os.environ['OMP_NUM_THREADS']='4'
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['MKL_NUM_THREADS']='1'
os.environ['TOKENIZERS_PARALLELISM']='false'
request_id=0
def send(kind, **data):
    print(json.dumps(dict(type=kind,job=request_id,**data),ensure_ascii=True,allow_nan=False,separators=(',',':')),flush=True)

def notify(pct,message):
    send('progress',pct=round(pct),message=message)

class Problem(Exception):
    pass

def require_lines(lines,empty=False):
    if not isinstance(lines,list) or (not lines and not empty) or len(lines)>1200:
        raise Problem('每份练习最多 1200 句，请将长文本分开导入。')
    for l in lines:
        if not isinstance(l,str) or not l.strip() or len(l)>100 or '\0' in l:
            raise Problem('有歌词行为空或过长，请按句分行，每行最多 100 字。')
    return lines

def runtime_ok():
    import ctypes
    try:
        for name in ('msvcp140.dll','msvcp140_1.dll','vcomp140.dll'):
            ctypes.WinDLL(name,winmode=0x00000800)
        return True
    except OSError:
        return False

def models(job):
    import model_store
    try:
        result=model_store.manage(job,notify)
        if job.get('op')=='inventory':
            result.update(runtime=runtime_ok())
        return result
    except OSError:
        raise Problem('无法读写模型目录，请把歌灯完整解压到可写的普通文件夹。') from None

def process(job):
    method=job.get('method')
    op=job.get('op')
    if method=='local' and op=='storage':
        import storage
        return storage.report(job)
    if method=='local' and op in ('inventory','download','verify','uninstall'):
        return models(job)
    if op=='check' and method=='local':
        import teacher,model_store
        inventory=model_store.inventory()
        return dict(runtime=runtime_ok(),packs=inventory,assets=all(inventory[k]['installed'] and inventory[k]['complete'] for k in ('voice','mt')),
                    enhanced=teacher.installed(),avx=teacher.supported())
    if method=='gguf' and op=='translate':
        import teacher
        lines=require_lines(job.get('lines'))
        before=require_lines(job.get('before',[]),empty=True)[-2:]
        after=require_lines(job.get('after',[]),empty=True)[:2]
        return teacher.tutor(lines,before,after,notify)
    if op=='models' and method in ('ollama','lmstudio'):
        import cloud
        return dict(models=cloud.local_models(method))
    if (op,method) not in [('speech','local'),('translate','local'),('translate','qwen'),('translate','tutor'),('translate','deepseek'),('translate','openai'),('translate','ollama'),('translate','lmstudio')]:
        raise Problem('无法识别这项操作，请重新打开导入面板。')
    if method=='local':
        if not runtime_ok():
            raise Problem('本机缺少 Microsoft Visual C++ x64 运行库。点「AI 助教 → 离线模型」查看微软官方下载方式。')
        import model_store
        notify(2,'检查本机模型')
        model_store.require('voice' if op=='speech' else 'mt')
    remote=method in ('qwen','tutor','deepseek','openai')
    key=''
    if method!='local':
        import cloud
    if remote:
        if job.get('online') is not True:
            raise Problem('尚未同意使用联网服务。')
        key=str(job.get('key') or '').strip()
        if not re.fullmatch(r'[!-~]{6,512}',key):
            raise Problem('请检查服务密钥是否填写完整。')
    if op=='speech':
        guide=require_lines(job.get('guide',[]),empty=True)
        try:
            pcm=base64.b64decode(job.pop('pcm',''),validate=True)
        except (binascii.Error,TypeError,ValueError):
            raise Problem('音频数据不完整。请重新导入。') from None
        channels=job.get('channels',1)
        if channels not in (1,2) or not 8000*channels<=len(pcm)<=900*32000*channels or len(pcm)%(2*channels):
            raise Problem('自动识别支持 0.25 秒至 15 分钟的音频。')
        import listen
        return listen.transcribe(pcm,guide,notify,job.get('vocals') is True,channels)
    lines=require_lines(job.get('lines'))
    if method in ('tutor','deepseek','openai','ollama','lmstudio'):
        before=require_lines(job.get('before',[]),empty=True)[-2:]
        after=require_lines(job.get('after',[]),empty=True)[:2]
        return cloud.tutor(lines,key,job.get('workspace',''),notify,method,job.get('model',''),before,after,proof=job.get('proof') is True,artistic=job.get('artistic') is True)
    source=list(dict.fromkeys(lines))
    if remote:
        result=cloud.qwen(source,key,job.get('workspace',''),notify)
    else:
        import meaning
        result=meaning.translate(source,notify)
    if len(result['values'])!=len(source):
        raise Problem('翻译结果的句数有误，已保留原句。')
    lookup=dict(zip(source,result.pop('values')))
    return dict(values=[lookup[l] for l in lines],**result)

def main():
    global request_id
    start=monotonic()
    try:
        data=sys.stdin.buffer.readline(75*1024*1024+1)
        if len(data)>75*1024*1024: raise Problem('这次导入的数据太大，请缩短音频。')
        job=json.loads(data)
        del data
        request_id=int(job.get('job',0))
        val=process(job)
        send('done',elapsed=round(monotonic()-start,2),**val)
    except (Problem,ValueError) as e:
        msg=str(e) if isinstance(e,Problem) or getattr(e,'user_visible',False) else '无法处理这份输入，请检查文件和语言设置。'
        send('error',message=msg)
    except (ImportError,FileNotFoundError,OSError):
        send('error',message='本机组件未能加载。请完整解压歌灯，并确保 Engine 文件夹完整、路径不过长。')
    except MemoryError:
        send('error',message='可用内存不足，请关闭其他占用内存的软件，或缩短音频。')
    except Exception:
        send('error',message='本次分析没有完成。请检查音频是否能正常播放，或换一种处理方式。')
if __name__=='__main__':
    sys.modules['worker']=sys.modules[__name__]
    main()
