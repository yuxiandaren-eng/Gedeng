"""Offline translation of missing lines, with conservative quality checks."""
import re,unicodedata
from pathlib import Path
from worker import Problem
from study import plain

def prepare(text):
    source=unicodedata.normalize('NFKC',text).strip()
    source=re.sub(r'(?<=[ぁ-ヿ一-龯々、。])\s+(?=[ぁ-ヿ一-龯々])','',source)
    source=source.translate(str.maketrans('觸戀顏殘','触恋顔残'))
    for old,new in (('あたし','私'),('ぼくは','僕は'),('きみ','君'),('ねぇ','ねえ'),('ずぶぬれ','びしょ濡れ'),('どしゃぶり','土砂降り'),('渚','海辺'),('ぬくもり','温もり'),('心ん中','心の中'),('わかんない','わからない'),('じゃねぇ','じゃない')):
        source=source.replace(old,new)
    source=re.sub(r'([てで])る(?=よ|ね|ん|んだ|[。!?！？]|$)',r'\1いる',source)
    if re.search('空|夜景|星|夕日|夕焼け|風景|花|海|景色|瞳|笑顔',source):
        source=source.replace('きれい','美しい').replace('綺麗','美しい')
    source=re.sub(r'海[へに]行(き|こ|く|っ)',r'海辺に行\1',source)
    return source

def clean(raw,src):
    s=re.sub(r'[\r\n\t ]+',' ',raw).strip()
    s=re.sub(r'(?<=[\u3400-\u9fff]) +(?=[\u3400-\u9fff])','',s)
    s=re.sub(r'(?<=[\u3400-\u9fff]),\s*','，',s)
    s=s.replace(' 。','。').replace(' ?','？').replace(' !','！')
    if s.endswith('.') and not s.endswith('..'):s=s[:-1]+'。'
    # Natural target-side fixes for very frequent Japanese forms.
    if '天気' in src and 'ですね' in src:s=s.replace('天气好吧','天气真好啊')
    if '一緒に' in src and re.search(r'ましょう[。！!?]*$',src):
        s=s.replace('让我们一起','我们一起')
        if s.startswith('我们一起') and s.endswith('。') and not s.endswith('吧。'):s=s[:-1]+'吧。'
    if '海辺' in src or ('海へ' in src and '泳' not in src):s=s.replace('去海里','去海边').replace('去海洋','去海边')
    if '気持ちいい' in src or '気持ちがいい' in src:
        s=s.replace('风的感觉很好','风吹得很舒服').replace('风很舒服','风吹得很舒服')
    if 'きれい' in src or '綺麗' in src:
        s=re.sub(r'是美丽的([。！]?)$',r'真美\1',s)
    if re.search(r'会いましょう[。！!?]*$',src):
        s=re.sub(r'我们(也)?会在',lambda m:'我们'+(m[1] or '')+'在',s)
        s=re.sub(r'见面[。！]?$',r'见面吧。',s)
    if '今のうちに' in src:
        s=s.replace('到目前为止','趁现在').replace('迄今为止','趁现在')
    if re.search(r'そう言う[よね]?[。！!?]*$',src):
        s=re.sub(r'我说[。！]?$',r'我会这么说。',s)
    return plain(s,src)

def suspect(text,source):
    if not text or len(text)>max(38,len(source)*3+4):return True
    if re.search(r'⁇|�|<unk>|__..__|(.{1,6})\1\1\1|[あ-んァ-ヺ]{2}',text):return True
    return not re.search(r'[\u3400-\u9fff]',text) and bool(re.search('[A-Za-zぁ-んァ-ヶ]',source))

def translate(lines,notify):
    notify(5,'加载本机日中翻译模型')
    import ctranslate2 as ct
    import sentencepiece as sp
    import model_store,contextlib
    with contextlib.chdir(model_store.runtime_files('mt')):
        model=ct.Translator('translate',device='cpu',compute_type='int8',intra_threads=4,inter_threads=1)
    codec=sp.SentencePieceProcessor(model_proto=Path('translate/sentencepiece.model').read_bytes())
    values=[];flag=[]
    step=6
    for i in range(0,len(lines),step):
        group=lines[i:i+step]
        ready=[prepare(s) for s in group]
        notify(10+87*i/len(lines),'补全中文译文  %d / %d'%(min(i+len(group),len(lines)),len(lines)))
        batch=[]
        for s in ready:
            lang='__en__' if re.search('[a-zA-Z]',s) and not re.search('[ぁ-ヿ一-龯]',s) else '__ja__'
            batch.append([lang]+codec.encode(s,out_type=str)+['</s>'])
        out=model.translate_batch(batch,target_prefix=[['__zh__'] for _ in group],beam_size=4,
                 no_repeat_ngram_size=4,repetition_penalty=1.08,
                 max_decoding_length=max(32,min(165,max(map(len,ready))*2+12)),num_hypotheses=3,return_scores=True)
        for src,s,r in zip(group,ready,out):
            options=[]
            for hyp in r.hypotheses:
                words=[t for t in hyp if t not in ('__zh__','</s>','<s>')]
                val=clean(codec.decode(words),src)
                if not suspect(val,src):options.append(val)
            if not options:
                flag.append(src)
                values.append('')
                continue
            text=options[0]
            if len(text)<max(2,len(src)*.25) or text==src or (len(src)>4 and re.search(r'[,、はでがとをに]$',s)):flag.append(src)
            values.append(text[:260])
    notify(99,'检查译文与重复句')
    return dict(values=values,flag=flag)
