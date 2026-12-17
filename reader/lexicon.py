"""Build the CC BY-SA 4.0 Japanese-Chinese index. See README.md for attribution."""
from collections import defaultdict
from contextlib import closing
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import gzip
import json
import re
import sqlite3
import subprocess
import unicodedata


COMPRESSED = "793d26a8963bff8b4dc39e83190d6f1608449f25aa5a8b5f9163c44e8c39b684"
DATABASE = "86d95f8f0760ce6cc8505c467c6b5613010a3ba8a0ea4c9e9427eb521f0e29bc"


def verify(path, expected):
    digest = sha256()
    with path.open("rb") as source:
        for data in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(data)
    if digest.hexdigest() != expected:
        raise ValueError(f"Unexpected SHA-256 for {path.name}")


def unpack(source, cache):
    if source.suffix.lower() != ".zst":
        verify(source, DATABASE)
        return source
    verify(source, COMPRESSED)
    db = cache / "tomoshi.db"
    # Node 24 includes a streaming Zstandard decoder. Keep large data off the heap.
    script = """
    const {pipeline} = require('node:stream/promises');
    const {createZstdDecompress} = require('node:zlib');
    pipeline(process.stdin, createZstdDecompress(), process.stdout)
      .catch(e => { console.error(e); process.exitCode = 1 });
    """
    with source.open("rb") as f, db.open("xb") as out:
        subprocess.run(["node", "-e", script], stdin=f, stdout=out, check=True)
    verify(db, DATABASE)
    return db


to_hiragana = str.maketrans({n: n-96 for n in range(0x30a1, 0x30f7)})


def hira(t):
    return unicodedata.normalize('NFKC', t).translate(to_hiragana)


def kind(poses):
    p=' '.join(poses)
    if 'Godan verb' in p or 'godan verb' in p: return '5'
    if 'Ichidan verb' in p or 'ichidan verb' in p: return '1'
    if 'Kuru verb' in p: return 'k'
    if 'suru verb' in p or 'suru' in p and 'verb' in p: return 's'
    if 'adjective (keiyoushi)' in p or 'adjective (keiyōshi)' in p:return 'i'
    if 'adjectival nouns' in p:return 'a'
    if 'adverb' in p:return 'd'
    if 'noun' in p:return 'n'
    return ''
not_common = re.compile('obsol|archaic|historical|dated term|vulgar|rare term|derogatory|slang|manga')
def compact(glosses):
    bits=[]
    for value in glosses:
        for x in value.get('text','').split('；'):
            x=x.strip()
            if not x or x in bits or len('；'.join(bits+[x]))>21: continue
            bits.append(x)
            if len(bits)>1:break
        if len(bits)>1:break
    return '；'.join(bits)


def select_glosses(cn):
    mapping = {}
    scores = {}

    def put(key, kana, meaning, weight):
        if weight <= scores.get(key, -1000) or not key:
            return
        if not re.search(r'[ぁ-ゖァ-ヺ一-龥々]', key):
            return
        scores[key] = weight
        mapping[key] = [kana, meaning]

    q = '''SELECT e.id,e.data,z.data,f.rank
           FROM entries e JOIN zh_defs z ON z.entry_id=e.id AND z.locale='zh-CN'
           LEFT JOIN freq_rank f ON e.id=f.entry_id ORDER BY e.id'''
    for entry_id, encoded, zh, rank in cn.execute(q):
        e = json.loads(encoded)
        if not e['kana'] or not e['senses']:
            continue
        sense = e['senses'][0]
        pos = ' '.join(sense['pos'])
        usage = ' '.join(sense['misc'])
        kanji = e['kanji']
        kana = e['kana']
        first = (kanji or kana)[0]['text']
        functional = bool(re.search('pronoun|particle|auxiliary|conjunction|interjection', pos))
        grammar = bool(re.search('verb|adjective|adverb', pos))
        if not rank:
            if sense['field'] or re.search('obsol|archaic|historical|dated term|vulgar|rare term|derogatory|slang|manga',usage):
                continue
            if not (functional or grammar and len(first) <= 5 or not kanji and len(first) <= 4):
                continue
        meanings = []
        for zh_sense in json.loads(zh)['senses'].values():
            for phrase in zh_sense.get('glosses',[]):
                for part in phrase.get('text','').split('；'):
                    part = part.strip()
                    if not part or part in meanings:
                        continue
                    if len(part) > 30 and meanings:
                        continue
                    if len('；'.join(meanings+[part])) > 22 and meanings:
                        continue
                    meanings.append(part)
                    if len(meanings) == 3:
                        break
                if len(meanings) == 3:
                    break
            if len(meanings) >= 2:
                break
        if not meanings:
            continue
        gloss = '；'.join(meanings[:3])
        score = (100 if rank else 0) - (rank or 0) / 1000
        if bool(re.search('prefix|suffix|counter', pos)):
            score -= 50
        if 'pronoun' in pos:
            score += 36
        if 'particle' in pos:
            score += 60
        if 'auxiliary' in pos:
            score += 15
        if 'archai' in usage or 'obsol' in usage:
            score -= 100
        for i,k in enumerate(kanji[:3]):
            if i and ('rare' in str(k['info']) or 'out-dated' in str(k['info'])):
                continue
            choice = next((form for form in kana if not form['restricted_to'] or k['text'] in form['restricted_to']),None)
            if choice:
                put(k['text'],hira(choice['text']),gloss,score - 45*i)
        for i,form in enumerate(kana[:2]):
            key = form['text']
            reading = hira(key)
            priority = score - 45*i
            if not kanji or 'word usually written using kana alone' in usage:
                priority += 30
            if kanji and len(key) == 1 and not functional:
                continue
            if not rank and kanji and len(key) <= 2 and not functional:
                continue
            put(key, reading, gloss, priority)
            if key != reading:
                put(reading, reading, gloss, priority-80)

    fixes = {
        'は': '提示话题，读作 wa', 'が':'标记主语；但是', 'の':'的；表示所属或说明', 'を':'标记动作的对象，读作 o',
        'に':'在；向；到', 'で':'在；用；通过', 'と':'和；表示引用或条件', 'へ':'向；往，读作 e',
        'も':'也；连……都', 'まで':'直到；到……为止', 'から':'从；因为', 'よ':'提醒或强调语气', 'ね':'表示确认或共鸣',
        'や':'列举部分事物', 'な':'感叹；禁止；形容动词接名词', 'か':'表示疑问或选择', 'わ':'句末表语气',
        'た':'表示过去或完成','だ':'是；表示判断', 'て':'连接动作或状态','です':'是（礼貌说法）','ない':'没有；不',
        'そう':'那样；看来；听说', 'よう':'样子；好像', 'こと':'事情；把前面的内容当作名词', 'もの':'东西；事物',
        'いる':'在；有；正在', 'ある':'有；在', 'する':'做；进行', 'なる':'成为；变得', 'し':'还；而且',
        'ん':'口语中常由「の」变来','さ':'语气助词；把形容词变成名词','もう':'已经；再；就要', 'でも':'但是；即使；也',
        'きみ':'你', 'あなた':'你', 'ぼく':'我', 'わたし':'我', 'おれ':'我（随意说法）','いま':'现在', 'いつ':'什么时候',
        'それ':'那个；那件事','これ':'这个；这件事','ここ':'这里','そこ':'那里','なに':'什么','きっと':'一定；肯定',
        'やさしい':'温柔的；简单的', 'あの':'那个；那时的','この':'这个；这边的','その':'那个；那件事的',
        'ずっと':'一直；比……得多','まだ':'还；尚未', 'ば':'如果；只要','なら':'如果是；既然','ほど':'程度；越……越',
        'ほう':'方向；一方；比较的对象','ほしい':'想要；希望', 'だけ':'只；仅仅', 'より':'比；从', 'みたい':'好像；像……一样',
        'みる':'看；试着做', 'いい':'好的；可以', 'すき':'喜欢；喜爱','ひと':'人；某人','まま':'保持原样；就这样',
        'あした':'明天','あす':'明天', 'きょう':'今天','ひ':'天；太阳；火','あい':'爱；感情', 'あめ':'雨；糖果',
    }
    for key,gloss in fixes.items():
        mapping[key] = [key,gloss]
    for key,val in {'君':['きみ','你'], '僕':['ぼく','我'], '人':['ひと','人；某人'], '明日':['あした','明天'], '今日':['きょう','今天'], '花火':['はなび','烟花；焰火'], '私':['わたし','我'], '愛':['あい','爱；感情'], '雨':['あめ','雨'], '心':['こころ','心；心情；想法'], '今':['いま','现在'], '空':['そら','天空'], '時':['とき','时候；时间']}.items():
        mapping[key]=val
    mapping.update({
        '彼':['かれ','他；男朋友'], '下':['した','下面；下方'], '他':['ほか','其他；别的'],
        '未来':['みらい','未来；将来'], '言葉':['ことば','话；词语；语言'], '何':['なに','什么'],
        'お前':['おまえ','你（随意的说法）'], '大丈夫':['だいじょうぶ','没事；没问题；安全'],
        '声':['こえ','声音；嗓音'], '今度':['こんど','这次；下次'], '後':['あと','后面；之后'],
        '前':['まえ','前面；以前'], '日':['ひ','天；日子；太阳'], 'てる':['てる','「ている」的口语形式；也可指照耀'],
        'いつか':['いつか','总有一天；以前某个时候'], 'ねえ':['ねえ','喂；我说（引起注意）'],
        'ただ':['ただ','只是；仅仅；普通'], 'あと':['あと','在……之后；还剩；另外'],
        'かえる':['かえる','回去；改变；青蛙'], 'あげる':['あげる','给；为别人做；抬起'],
        'くれる':['くれる','给我；为我做'], 'ほら':['ほら','看；你看（提醒对方）'],
        'だろう':['だろう','大概……吧；对吧'], 'でしょう':['でしょう','……吧；对吧'],
        'しまう':['しまう','做完；不小心做了；收起'], 'いらない':['いらない','不要；不需要'],
        'したい':['したい','想做'], 'って':['って','说是；叫作；说到……'], 'なぜ':['なぜ','为什么'],
        'けれど':['けれど','虽然；可是'], 'でも':['でも','但是；即使；也'],
        'とも':['とも','一起；即使；当然'], 'いのち':['いのち','生命；性命'],
    })
    return mapping


def add_inflections(db, source):
    # Record exactly the dictionary reading, class and valency, with no guesses at a
    # transitivity partner. A form marked both ways must keep both possibilities.
    pool=defaultdict(dict)
    q="""SELECT e.id,e.data,z.data,f.rank FROM entries e
         JOIN zh_defs z ON z.entry_id=e.id AND z.locale='zh-CN'
         LEFT JOIN freq_rank f ON e.id=f.entry_id ORDER BY e.id"""
    for entry_id, raw, z, rank in db.execute(q):
        e=json.loads(raw)
        ks=e['kanji'][:3]
        rs=e['kana'][:3]
        if not rs or not e['senses']:continue
        zhs=json.loads(z).get('senses',{})
        kinds={}
        for si,s in enumerate(e['senses']):
            code=kind(s['pos'])
            if not code or s['field'] or not_common.search(' '.join(s['misc'])): continue
            if code not in '51ks' and (si or not rank):continue
            zh=compact(zhs.get(str(si),{}).get('glosses',[]))
            if not zh:continue
            if code not in kinds:kinds[code]=[zh,set(),si,'usually written using kana alone' in ' '.join(s['misc'])]
            for p,v in [('transitive verb','T'),('intransitive verb','I')]:
                if p in s['pos']:kinds[code][1].add(v)
        if not kinds:continue
        for ri,r in enumerate(rs):
            reading=hira(r['text'])
            if not reading or 'rare' in str(r['info']):continue
            forms=[(k['text'],ki,False) for ki,k in enumerate(ks) if
                   (not r['restricted_to'] or k['text'] in r['restricted_to']) and not re.search('rare|out-dated',str(k['info']))]
            if len(reading)>=2 and (not ks or rank):
                forms.append((r['text'],0,True))
            for w,ki,kana_only in forms:
                if w not in source:continue
                first_read,first_zh=source[w][:2]
                for code,(zh,tr,si,common_kana) in kinds.items():
                    if code not in '51ks' and (first_read==reading and first_zh.startswith(zh) or kana_only): continue
                    if code=='s' and not tr:continue
                    val='B' if len(tr)>1 else next(iter(tr),'')
                    weight=(120 if rank else 0) - (rank or 0)/1000 - ri*20 - ki*25 - si*12
                    if first_read==reading and first_zh.startswith(zh): weight+=60
                    if kana_only and (common_kana or not ks):weight+=34
                    key=(reading,code)
                    old=pool[w].get(key)
                    if old and old[0]>weight: continue
                    # Kana spellings can be homophones. Do not assign the valency
                    # of a less common kanji spelling to an unrelated dictionary gloss.
                    if kana_only and (not first_zh.startswith(zh) and not common_kana and ks and w!='いる'):continue
                    pool[w][key]=(weight,val,zh)
    for word,items in pool.items():
        forms=[]
        for (reading,code),(score,val,zh) in sorted(items.items(),key=lambda x:-x[1][0])[:6]:
            first_read,first_zh=source[word][:2]
            if not val and reading==first_read and first_zh.startswith(zh):continue
            if code not in '51ks' and reading==first_read and len(items)==1:continue
            forms.append([reading,code+val,'' if first_zh.startswith(zh) else zh])
        if forms:source[word].append(forms)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("tomoshi", type=Path, help="v2026-11-16 .db.zst or unpacked .db")
    parser.add_argument("output", type=Path, help="directory for study-lexicon.json.gz")
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    with TemporaryDirectory(dir=args.output) as tmp:
        db = unpack(args.tomoshi.resolve(), Path(tmp).resolve())
        with closing(sqlite3.connect(db.as_uri() + "?mode=ro&immutable=1", uri=True)) as connection:
            source = select_glosses(connection)
            add_inflections(connection, source)
    blob = json.dumps(source, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    compressed = gzip.compress(blob, compresslevel=9, mtime=0)
    (args.output / "study-lexicon.json.gz").write_bytes(compressed)
    print(f"Words: {len(source)}  JSON SHA-256: {sha256(blob).hexdigest()}")


if __name__ == "__main__":
    main()
