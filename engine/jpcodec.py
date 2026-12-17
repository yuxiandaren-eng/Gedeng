"""Minimal byte-pair codec for the local Whisper vocabulary.
All byte pieces, merge order, and model special ids come from tokenizer.json.
Do not interpret special tokens embedded in user text.
"""
import json, re
from pathlib import Path
from functools import lru_cache

def u16(text):
    return len(text.encode('utf-16-le'))//2

class PieceCodec:
    _parts=re.compile(r"'s|'t|'re|'ve|'m|'ll|'d| ?[^\W\d_]+| ?\d+| ?(?:[^\s\w]|_)+|\s+(?!\S)|\s+",re.UNICODE)
    def __init__(self,filename='whisper/tokenizer.json'):
        data=json.loads(Path(filename).read_bytes())
        specials={v['content']:v['id'] for v in data['added_tokens']}
        self.prompt=[specials[id] for id in ('<|startoftranscript|>','<|ja|>','<|transcribe|>')]
        self.end=specials['<|endoftext|>']
        self.time=specials['<|notimestamps|>']+1
        m=data['model']
        self.vocab=m['vocab']
        self.ranks={tuple(s.split(' ')):i for i,s in enumerate(m['merges'])}
        direct=set(range(33,127))|set(range(161,173))|set(range(174,256))
        missing=[b for b in range(256) if b not in direct]
        self.letters=[chr(b if b in direct else 256+missing.index(b)) for b in range(256)]
        inverse={c:i for i,c in enumerate(self.letters)}
        self.table={value:bytes(inverse[ch] for ch in key) for key,value in self.vocab.items() if value<self.end}

    @lru_cache(maxsize=4096)
    def word(self,s):
        parts=[self.letters[n] for n in s.encode('utf8')]
        while len(parts)>1:
            options=((self.ranks.get(pair,10**8),pair) for pair in zip(parts,parts[1:]))
            score,target=min(options)
            if score==10**8:break
            merged=[]
            i=0
            while i<len(parts):
                if i+1<len(parts) and (parts[i],parts[i+1])==target:
                    merged.append(''.join(target))
                    i+=2
                else:
                    merged.append(parts[i])
                    i+=1
            parts=merged
        return tuple(self.vocab[x] for x in parts)

    def encode(self,text):
        return [n for s in self._parts.findall(text) for n in self.word(s)]

    def decode(self,ids):
        return b''.join(self.table.get(n,b'') for n in ids).decode('utf8','replace')

    def pieces(self,ids):
        """Yield character start, end, token start, token end without breaking UTF-8."""
        pos=begin=0
        group=b''
        for i,n in enumerate(ids):
            group+=self.table.get(n,b'')
            try:s=group.decode('utf8')
            except UnicodeDecodeError:continue
            if s: yield pos,pos+len(s),begin,i+1
            begin=i+1
            pos+=len(s)
            group=b''
        if group:
            yield pos,pos+len(group.decode('utf8','replace')),begin,len(ids)
