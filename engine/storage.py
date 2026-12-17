"""GeDeng per-Windows-user library migration. Called before WebView2 opens.
Copy to a new directory, verify, publish, then atomically commit the pointer.
Never merge two libraries. Old locations remain available as backups.
"""
import hashlib,json,os,sys,uuid,shutil,time
from pathlib import Path

def machine_root():
    return Path(os.environ['GEDENG_PRIVATE_ROOT'])
def location():
    return machine_root()/'library-community.json'
def current():
    return Path(os.environ['GEDENG_DATA_ROOT'])
def app_dir():
    return Path(__file__).absolute().parent.parent
def safe(p):
    if not p.is_absolute() or not p.drive.endswith(':') or len(str(p))>192:
        raise ValueError('请选择路径较短的本地磁盘文件夹。')
    for d in (p,*p.parents):
        if d.is_symlink() or d.is_junction():raise ValueError('请使用普通文件夹，不能使用链接目录。')
    return p
def write_json(p,data):
    tmp=p.with_name('.write-'+uuid.uuid4().hex)
    with tmp.open('x',encoding='utf-8') as f:
        json.dump(data,f,ensure_ascii=False)
        f.flush();os.fsync(f.fileno())
    os.replace(tmp,p)
def read_config():
    config=location()
    if not config.exists():return {}
    safe(config)
    doc=json.loads(config.read_bytes())
    if not isinstance(doc,dict) or not doc.get('root') or not doc.get('id'):
        raise ValueError('无法读取数据位置配置。')
    return doc
def marker(p):
    return p/'gedeng-library.json'
def check_root(p,identity):
    safe(p)
    if not marker(p).is_file() or json.loads(marker(p).read_bytes()).get('id')!=identity:
        raise ValueError('找不到原数据目录。请接回磁盘或恢复原位置，再启动歌灯。')
    for sub in ('WebView2','离线模型'):safe(p/sub)
    return p
def sha(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').digest()
def tree(source):
    if not source.is_dir():return
    safe(source)
    for f in source.rglob('*'):
        if f.is_symlink() or f.is_junction():raise ValueError('原数据含链接，已停止迁移。')
        if f.is_file() and f.name not in ('LOCK','lockfile'):
            yield f
def plan(old,legacy):
    # Only migrate site data. Browser caches and cookies are recreated.
    profile=Path('WebView2/EBWebView/Default')
    for sub in ['IndexedDB','Local Storage','WebStorage','File System']:
        for f in tree(old/profile/sub):
            yield f,f.relative_to(old)
    if not legacy:
        for sub in ('离线模型',):
            for f in tree(old/sub):
                yield f,f.relative_to(old)
    else:
        import model_store
        folder=app_dir()
        for key,(_,rel,total,expected,_) in model_store.CATALOG.items():
            for base in (folder/'Engine',):
                path=base/rel
                if path.is_file() and path.stat().st_size==total and not path.is_symlink() and sha(path).hex()==expected:
                    yield path,Path('离线模型')/rel
                    break

def migrate(old,new,identity,legacy):
    safe(new)
    if new.exists():
        raise ValueError('目标已有数据，请选择另一处空位置。')
    if new.is_relative_to(old) or old.is_relative_to(new):
        raise ValueError('请选择原数据目录以外的文件夹。')
    files=list(plan(old,legacy))
    new.parent.mkdir(parents=True,exist_ok=True)
    total=sum(f.stat().st_size for f,_ in files)
    if shutil.disk_usage(new.parent).free<total+32*1024**2:
        raise ValueError('所选磁盘空间不足，请换一个位置。')
    stage=new.parent/('.gedeng-staging-'+uuid.uuid4().hex)
    stage.mkdir()
    try:
        for sub in ('WebView2','离线模型'):(stage/sub).mkdir()
        for src,rel in files:
            target=stage/rel
            target.parent.mkdir(exist_ok=True,parents=True)
            shutil.copy2(src,target)
            if sha(src)!=sha(target):raise ValueError('复制校验失败，仍使用旧目录。')
        write_json(marker(stage),{'version':1,'id':identity,'created':int(time.time())})
        stage.rename(new)
    except BaseException:
        # Only our freshly-created staging folder is eligible for cleanup.
        if (stage.exists() and not stage.is_symlink() and not stage.is_junction()
                and stage.resolve().parent==new.parent.resolve() and stage.name.startswith('.gedeng-staging-')):
            shutil.rmtree(stage,ignore_errors=True)
        raise
    return total

def target(parent,identity):
    return safe(safe(parent)/'歌灯协作版数据'/('个人-'+identity[:12]))

def boot():
    home=safe(machine_root())
    home.mkdir(parents=True,exist_ok=True)
    conf=read_config()
    if not conf:
        identity=uuid.uuid4().hex
        old=home
        new=target(app_dir().parent,identity)
        try:total=migrate(old,new,identity,True)
        except PermissionError:
            new=target(app_dir(),identity)
            total=migrate(old,new,identity,True)
        conf=dict(root=str(new),id=identity,firstCopy=total)
        write_json(location(),conf)
        return new,''
    identity=conf['id']
    old=check_root(Path(conf['root']),identity)
    if not conf.get('pending'):return old,''
    new=Path(conf.pop('pending'))
    try:
        size=migrate(old,new,identity,False)
        conf.update(root=str(new),previous=str(old),firstCopy=size)
        write_json(location(),conf)
        return new,'数据已复制并校验。原目录保留作备份。'
    except (OSError,ValueError):
        conf['root']=str(old)
        write_json(location(),conf)
        return old,'迁移未完成，仍使用原数据。请检查目标空间和写入权限。'

def report(job):
    from worker import Problem
    try:
        root=current()
        conf=read_config()
        action=job.get('action')
        if action in ('plan','cancel'):
            if not conf or Path(conf['root'])!=root:raise ValueError('此位置由运行环境管理，无法在此处迁移。')
            if action=='cancel':conf.pop('pending',None)
            else:
                if job.get('confirm') is not True or not os.environ.get('GEDENG_CHOSEN'):
                    raise ValueError('请先从文件夹选择器选择新位置。')
                parent=safe(Path(os.environ['GEDENG_CHOSEN']))
                new=target(parent,conf['id'])
                if not parent.is_dir() or new.exists() or new.is_relative_to(root) or root.is_relative_to(new) or parent.is_relative_to(app_dir()):
                    raise ValueError('请选用程序和原数据目录以外的新位置。')
                total=sum(f.stat().st_size for f,_ in plan(root,False))
                if shutil.disk_usage(parent).free<total+32*1024**2:
                    raise ValueError('所选磁盘的可用空间不足。')
                conf['pending']=str(new)
            write_json(location(),conf)
        elif action!='info':raise ValueError('不支持的存储操作。')
        def size(where):
            return sum(f.stat().st_size for f in tree(root/where))
        return dict(path=str(root),pending=conf.get('pending',''),previous=conf.get('previous',''),
                    library=size('WebView2/EBWebView/Default/IndexedDB'),web=size('WebView2'),
                    weights=size('离线模型'),free=shutil.disk_usage(root).free)
    except ValueError as e:raise Problem(str(e)) from None
    except (KeyError,OSError):raise Problem('暂时无法检查数据目录，请确认磁盘可用。') from None

if __name__=='__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    try:
        root,notice=boot()
        print(root)
        print(notice)
    except (ValueError,OSError,KeyError,TypeError) as exc:
        print('ERROR')
        print(str(exc) if type(exc) is ValueError else '无法准备本机数据。请检查程序是否完整、原磁盘是否可用、目录是否可写。')
        sys.exit(2)
