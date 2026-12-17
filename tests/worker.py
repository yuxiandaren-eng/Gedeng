"""Smoke tests for the newly staged Python worker. No audio, keys or network."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile


def verify(value, what):
    if not value:
        raise ValueError(what)


def main():
    engine = Path(sys.argv[1]).resolve()
    python = engine/'python.exe'
    with tempfile.TemporaryDirectory(dir=engine.parent) as tmp:
        env=dict(os.environ, GEDENG_PRIVATE_ROOT=tmp, GEDENG_DATA_ROOT=tmp)
        def request(**body):
            raw=subprocess.check_output([python,'-I','-B','-u','worker.pyc'],cwd=engine,
                env=env,input=json.dumps(dict(body,job=1)).encode('ascii')+b'\n',timeout=40)
            return json.loads(raw.splitlines()[-1])
        result=request(op='check',method='local')
        verify(result['type']=='done' and not result['assets'], result.get('message','Inventory failed'))
        result=request(op='translate',method='openai',lines=['朝です'],online=False)
        verify(result['type']=='error' and '尚未同意' in result['message'],'Online consent required')
        code="""import align_text, numpy, ctranslate2, onnxruntime
guide=['あおいそら','まどをひらく','あおいそら']
heard=[(1.25,'アオイソラ'),(5.5,'マドヲヒラク'),(9.75,'アオイソラ')]
ts,hits=align_text.anchor_lines(guide,heard,13,[])
if list(ts[:3])!=[1.25,5.5,9.75] or min(hits)!=1:
    raise ValueError('Repeated line or kana normalization error')
"""
        subprocess.run([python,'-I','-B','-c',code],cwd=engine,env=env,check=True,timeout=60)
    print('Worker, consent, native runtime and repeated-line tests passed')


if __name__=='__main__':
    main()
