"""Build the community desktop application in a fresh staging directory."""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / 'build'
DIST = ROOT / 'dist'
ARTIFACT = 'Gedeng-community-2.2.1-dev-Windows-x64.zip'
RUNTIME = (
    'Gedeng-Windows-x64.zip',
    'https://github.com/yuxiandaren-eng/Gedeng/releases/download/v2.2.0/Gedeng-Windows-x64.zip',
    'c11c4190704a9afa1f84e22c9127a583986b0e8f6dcff35853433de6d2a616ce')
SDK = (
    'webview2.nupkg',
    'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3537.50/'
    'microsoft.web.webview2.1.0.3537.50.nupkg',
    '5ea526bbd728adda0da4d31219267e96460494a427e4894c4e09d9f320f4b9aa')


def digest(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def run(*args, cwd=ROOT):
    subprocess.run(list(map(str, args)), cwd=cwd, check=True)


def cached(spec, args):
    name, url, expected = spec
    path = args.cache / name
    if not path.exists():
        if args.offline:
            raise SystemExit(f'Missing {path}. Download {url} and verify SHA-256 {expected}.')
        print('Downloading', url, flush=True)
        for attempt in range(3):
            part = None
            try:
                req = urllib.request.Request(url, headers={'User-Agent':'Gedeng-source-build/2.2.1'})
                with urllib.request.urlopen(req, timeout=90) as response:
                    if not response.geturl().startswith('https://'):
                        raise ValueError('HTTPS required')
                    with tempfile.NamedTemporaryFile(dir=args.cache, delete=False) as tmp:
                        part = Path(tmp.name)
                        shutil.copyfileobj(response, tmp, 1024*1024)
                if digest(part) != expected:
                    raise ValueError(f'SHA-256 mismatch for {name}. Download discarded.')
                part.replace(path)
                break
            except (OSError, ValueError) as exc:
                if attempt == 2:
                    raise SystemExit(f'{exc}\nManually place {url} in {path}.') from exc
                time.sleep(2 + attempt)
            finally:
                if part is not None:
                    part.unlink(missing_ok=True)
    if digest(path) != expected:
        raise SystemExit(f'Invalid SHA-256 for {path}. Replace it with the exact file from {url}')
    print('SHA-256 OK:', name, flush=True)
    return path


def copy_entry(z, name, dest):
    dest.parent.mkdir(exist_ok=True, parents=True)
    dest.write_bytes(z.read(name))


def resources(runtime, sdk, args):
    # Only immutable data comes from the signed-off 2.2.0 resource block.
    # No application code from its HTML is executed.
    with zipfile.ZipFile(sdk) as z:
        for n in ['LICENSE.txt','NOTICE.txt','build/native/include/WebView2.h',
                  'build/native/include/WebView2EnvironmentOptions.h',
                  'build/native/x64/WebView2LoaderStatic.lib']:
            copy_entry(z, n, BUILD/'sdk'/n)
    exe = BUILD/'release/Gedeng/Gedeng.exe'
    with zipfile.ZipFile(runtime) as z:
        copy_entry(z, 'Gedeng/Gedeng.exe', exe)
    data = exe.read_bytes()
    start = data.index(b'const PACK={') + len(b'const PACK=')
    pack, _ = json.JSONDecoder().raw_decode(data[start:data.index(b'</script>',start)].decode('utf8'))
    demo = {k: pack['audio'][k] for k in ('music','original','trial')}
    (BUILD/'demo.json').write_text(json.dumps(demo),encoding='utf8')
    image = re.search(rb'data:image/png;base64,([a-zA-Z0-9+/=]+)', data)
    (BUILD/'scene.png').write_bytes(base64.b64decode(image[1], validate=True))
    target = BUILD/'reader'
    if args.reader_dir:
        target.mkdir(exist_ok=True)
        for filename in ('reader.js','study-lexicon.json.gz'):
            src = args.reader_dir/filename
            if src.resolve() != (target/filename).resolve():
                shutil.copyfile(src, target/filename)
    else:
        run(sys.executable, '-B','-X','utf8','reader/recover.py',exe,target)
    run('node','scripts/icon.cjs')
    run('node','scripts/pack.cjs')


def assemble(runtime, folder, args):
    # Whitelist original runtime files. No user libraries or previously built
    # Python workers, page, or desktop executable are copied into the package.
    with zipfile.ZipFile(runtime) as z:
        for n in z.namelist():
            if n.endswith('/') or not n.startswith(('Gedeng/Engine/','Gedeng/许可/','Gedeng/试用素材/')):
                continue
            dest = folder / n.removeprefix('Gedeng/')
            if not dest.resolve().is_relative_to(folder.resolve()):
                raise ValueError(n)
            if dest.parent == folder/'Engine' and dest.suffix in ('.pyc','.py'):
                continue
            copy_entry(z,n,dest)
    engine = folder/'Engine'
    shutil.copyfile(ROOT/'engine/ct2/__init__.py',engine/'Lib/ctranslate2/__init__.py')
    if args.native_dll:
        shutil.copyfile(args.native_dll, engine/'gedeng_reader.dll')
    # Compile with the Python version shipped in the verified Windows runtime.
    compile_py = """import sys,py_compile
from pathlib import Path
for p in sorted(Path(sys.argv[1]).glob('*.py')):
    py_compile.compile(str(p), cfile=p.stem+'.pyc', dfile='gedeng/'+p.name, doraise=True,
                       invalidation_mode=py_compile.PycInvalidationMode.UNCHECKED_HASH)
"""
    run(engine/'python.exe','-I','-B','-c',compile_py, ROOT/'engine',cwd=engine)
    for name in ('worker','storage','cloud','listen','align_text'):
        if not (engine/(name+'.pyc')).exists():
            raise ValueError('Missing compiled module: '+name)
    shutil.copyfile(BUILD/'Gedeng.exe',folder/'Gedeng.exe')
    for name in ['LICENSE.md','THIRD-PARTY.txt','NOTICE.md','icon-licenses.txt']:
        shutil.copyfile(ROOT/name,folder/name)
    for source, target in [('docs/DATA.md','数据与联网说明.txt'), ('docs/FIRST-RUN.txt','先读我.txt')]:
        (folder/target).write_text((ROOT/source).read_text(encoding='utf8'), encoding='utf-8-sig')
    (folder/'使用许可.txt').write_text((ROOT/'LICENSE.md').read_text(encoding='utf8'), encoding='utf-8-sig')
    notice = folder/'许可/来源与使用说明.txt'
    text = notice.read_text(encoding='utf-8-sig')
    text = text.replace('歌灯 2.2.0 个人免费版','歌灯 2.2.1-dev 非官方构建')
    text = text.replace('个人版请分享官方下载链接。','本构建适用随包的非商业协作许可。')
    notice.write_text(text,encoding='utf-8-sig')
    shutil.copyfile(ROOT/'THIRD-PARTY.txt',folder/'许可/开放组件一览.txt')
    run(sys.executable,'-B','-X','utf8','tests/worker.py',engine)
    if any(p.suffix=='.pyc' and p.parent!=engine for p in engine.rglob('*.pyc')):
        raise ValueError('Unexpected bytecode found in runtime')


def package(runtime, args):
    DIST.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=BUILD,prefix='stage-') as tmp:
        folder = Path(tmp)/'Gedeng'
        assemble(runtime,folder,args)
        archive = Path(tmp)/ARTIFACT
        with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
            for p in sorted(folder.rglob('*')):
                if p.is_file():
                    entry = zipfile.ZipInfo(p.relative_to(tmp).as_posix(),(2026,12,17,0,0,0))
                    entry.create_system=0
                    z.writestr(entry,p.read_bytes(),compress_type=zipfile.ZIP_DEFLATED)
        with zipfile.ZipFile(archive) as z:
            if z.testzip() is not None:
                raise ValueError('Archive CRC failure')
        final = DIST/ARTIFACT
        checksum = digest(archive)
        archive.replace(final)
        (DIST/(ARTIFACT+'.sha256')).write_text(checksum+'  '+ARTIFACT+'\n',encoding='ascii')
    print('Built:',final,'\nSHA-256:',checksum)


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--cache', type=Path, default=ROOT/'.cache', help='Folder for two SHA-256 pinned archives')
    ap.add_argument('--offline', action='store_true', help='No downloads. Both archives must be cached.')
    ap.add_argument('--prepare',action='store_true',help='Only build the embedded page and run JS tests')
    ap.add_argument('--reader-dir',type=Path,help='Use a custom rebuilt dictionary and reader.js')
    ap.add_argument('--native-dll',type=Path,help='Use a locally rebuilt gedeng_reader.dll')
    args=ap.parse_args()
    if sys.version_info < (3,11):
        raise SystemExit('Python 3.11+ required.')
    if not shutil.which('node'):
        raise SystemExit('Node.js 22+ is required.')
    if sys.platform != 'win32' and not args.prepare:
        raise SystemExit('Windows x64 required for the desktop build. Use --prepare for UI work.')
    if int(subprocess.check_output(['node','-p','process.versions.node.split(".")[0]'])) < 22:
        raise SystemExit('Node.js 22+ is required.')
    args.cache.mkdir(parents=True,exist_ok=True)
    BUILD.mkdir(exist_ok=True)
    runtime, sdk = (cached(spec,args) for spec in (RUNTIME,SDK))
    resources(runtime,sdk,args)
    run('node','reader/test.cjs',BUILD/'reader')
    run('node','tests/web.cjs')
    run('node','tests/grammar.cjs')
    if not args.prepare:
        run('cmd.exe','/d','/c',r'scripts\compile.cmd')
        package(runtime,args)


if __name__ == '__main__':
    main()
