"""GeDeng local Japanese singing and speech alignment. No external I/O."""
import re, unicodedata, math
from statistics import median
from pathlib import Path
from worker import Problem
import numpy as np
from jpcodec import PieceCodec, u16
from voices import RATE, Activity, waveform
from align_text import normalized, anchor_lines, windows, correspond

PUNCT='、。！？…，.,;:?!♪〜 　「」『』'
NOISE=re.compile(r'(ご?(?:視聴|清聴|清覧|覧いただき).{0,6}ありがとう|チャンネル登録|字幕(?:を|制作|提供)|お疲れ様でした[。!！]*$|Thanks? for watching|amara\.org)',re.I)
def clamp(x,low,high):
    return min(high,max(low,x))
def clean_text(s):
    return re.sub(r'\s+',' ',s.replace('\ufffd','')).strip(' 　、,，')
def unlikely(s):
    part=normalized(s)
    return not part or NOISE.search(s) or (len(part)>=12 and (len(set(part))<=2 or re.search(r'(.{1,12})\1{4,}',part)))
def safe_float(x):
    x=float(x)
    return x if math.isfinite(x) else .0

class Listener:
    def __init__(self,signal,activity):
        import ctranslate2 as ct
        from faster_whisper.feature_extractor import FeatureExtractor
        self.ct=ct
        import model_store,contextlib
        with contextlib.chdir(model_store.runtime_files('voice')):
            self.model=ct.models.Whisper('whisper',device='cpu',compute_type='int8',intra_threads=4,inter_threads=1)
        self.codec=PieceCodec()
        self.extract=FeatureExtractor(feature_size=80)
        self.vad=activity;self.wave=signal
        self.dur=len(signal)/RATE
        self.last=None

    def encode(self,a,b):
        left=max(0,round(a*RATE));right=min(len(self.wave),round(b*RATE),left+RATE*30)
        if self.last and self.last[:2]==(left,right):return self.last[2:]
        y=self.wave[left:right]
        if len(y)<1000:y=np.pad(y,(0,1000-len(y)))
        features=self.extract(y,padding=0)[:,:3000]
        n=features.shape[1]
        values=np.full((1,80,3000),min(-.8,float(features.min())),dtype=np.float32)
        values[0,:,:n]=features
        encoded=self.model.encode(self.ct.StorageView.from_array(values))
        self.last=(left,right,encoded,n)
        return encoded,n

    def recognize(self,a,b,free=False):
        tok=self.codec
        enc,n=self.encode(a,b)
        prompt=tok.prompt+([tok.time-1] if free else [])
        result=self.model.generate(enc,[prompt],beam_size=5 if free else 3,max_length=356,
                return_scores=True,return_no_speech_prob=True,max_initial_timestamp_index=1200,
                no_repeat_ngram_size=10,repetition_penalty=1.01 if free else 1.027)[0]
        active=self.vad.confidence(a,b)
        score=safe_float(result.scores[0])
        no_voice=safe_float(result.no_speech_prob)
        ids=result.sequences_ids[0]
        if (no_voice>.79 and score<-.72) or score<-1.35 or (active<.055 and score<-.9):
            return [],score
        spans=[];start=0;part=[]
        for k in ids:
            if k>=tok.time:
                t=clamp((k-tok.time)*.02,0,b-a)
                if part:
                    text=clean_text(tok.decode(part))
                    if not unlikely(text):spans.append((a+start,a+max(t,start),text))
                    part=[]
                start=t
            elif 0<=k<tok.end:part.append(k)
        if part:
            text=clean_text(tok.decode(part))
            if not unlikely(text):spans.append((a+start,b,text))
        return spans,score

    def trace(self,a,b,strings):
        """Cross-attention realignment. One blank token absorbs an instrumental lead-in."""
        if not strings:return []
        tok=self.codec
        ids=tok.encode(' ')
        ranges=[]
        for s in strings:
            bits=tok.encode(s)
            k=len(ids);ids.extend(bits)
            ranges.append((k,bits))
            if not s.endswith(('。','!','?','！','？')):ids.extend(tok.encode('。'))
        if len(ids)>432:raise Problem('有一段歌词过密，请将长行分开，或缩短音频后再试。')
        enc,n=self.encode(a,b)
        result=self.model.align(enc,tok.prompt,[ids],num_frames=[n])[0]
        first={}
        for row,col in result.alignments:first.setdefault(row,min(b,a+.02*col))
        times=[first.get(k,b) for k in range(len(ids)+1)]
        conf=result.text_token_probs
        records=[]
        for s,(start,bits) in zip(strings,ranges):
            pieces=[]
            for p,q,j,k in tok.pieces(bits):
                score=max(conf[start+j:start+k] or [0.])
                pieces.append((p,q,times[start+j],times[start+k],safe_float(score)))
            records.append(pieces)
        return records

    def song_lines(self,source,info,other):
        """Use both decodes as evidence. A sustained vowel alone is not a line break.
        Project the second pass's spaces and span edges onto actual first-pass
        tokens. The original recognized words remain intact for human review.
        """
        if len(info)<5 or not re.search(r'[ぁ-ヺ一-龯]',source):return None
        if not any(m[2]+.37<m[3] for m in info):return None
        norms=[normalized(source[p:q]) for p,q,*_ in info]
        first=''.join(norms)
        if len(first)<7:return None
        seconds=[]; edges={}; pos=0
        for z,(_,_,s) in enumerate(other):
            if z:edges[pos]=4
            for ix,w in enumerate(re.findall(r'\S+',s)):
                if ix:edges[pos]=max(2,edges.get(pos,0))
                part=normalized(w);pos+=len(part);seconds.append(part)
        second=''.join(seconds)
        pairs=correspond(first,second) if second else []
        mapped={}
        if len(pairs)>=.60*max(len(first),len(second)):
            rev={b:a for a,b in pairs}
            for k,weight in edges.items():
                if k in rev and (k-1 not in rev or rev[k]-rev[k-1]<=2):
                    mapped[rev[k]]=weight
                elif k-1 in rev and k+1 in rev and rev[k+1]-rev[k-1]==2:
                    mapped[rev[k-1]+1]=weight
        starts=[]; offsets=[]; evidence={}; pos=0;last=0
        clean=[]
        for j,((p,q,t,e,prob),token) in enumerate(zip(info,norms)):
            if not token:continue
            # Fused leading spaces belong to the new word. Non-verbal markers
            # between two words remain in the prior line.
            cut=p+len(source[p:q])-len(source[p:q].lstrip())
            before=source[last:cut]
            left=source[:cut].rstrip()
            if starts:
                rank=mapped.get(pos,0)
                if before and re.search(r'\s',before) and not re.search('[a-zA-Z]$',left):rank+=3
                if left.endswith(('。','！','？','?','!','」','』')):rank=10
                if left.endswith(('、',',')):rank+=2
                if token[0] in 'ゃゅょぁぃぅぇぉっー':rank=0
                if rank:evidence[len(starts)]=rank
            # Token boundaries assigned to a long instrumental rest are not
            # good start estimates. Treat them as a search range, not a beat.
            estimate=max(t,e-min(.69,.33*len(token)+.08))
            starts.append(estimate);offsets.append(cut);pos+=len(token)
            clean.append((cut,q,t,e,prob))
            last=q
        if len(starts)<4:return None
        rate=(clean[-1][3]-starts[0])/max(len(first),1)
        if rate<.255 and not evidence:return None
        if rate<.195:return None
        offsets.append(len(source))
        starts.append(clean[-1][3])
        # Identify unusually wide gaps in this phrase relative to its own
        # pacing. A whole kanji or several kana can legitimately span a beat.
        widths=[(m[3]-m[2])/max(1,len(normalized(source[m[0]:m[1]]))) for m in clean]
        unit=clamp(median(widths),.15,.58)
        for j in range(1,len(clean)):
            raw=source[offsets[j]:offsets[j+1]].strip()
            if not raw or raw[0] in 'ゃゅょぁぃぅぇぉっーャュョァィゥェォッ':continue
            if source[offsets[j]-1:offsets[j]].isascii() and raw[0].isascii() and raw[0].isalnum():continue
            if (evidence.get(j+1,0)>=2 or evidence.get(j-1,0)>=2):continue
            if widths[j]>max(.98,unit*2.38) and starts[j]-starts[j-1]>max(.91,unit*1.77):
                evidence[j]=max(evidence.get(j,0),2)
            if starts[j]-clean[j-1][3]>1.22:evidence[j]=max(evidence.get(j,0),3)
        if not evidence and starts[-1]-starts[0]>8.6:return None
        # Work in phrases. Do not leave a single trailing kana behind because
        # the model lingered on the last note. Long unpunctuated runs still
        # get safe fallbacks on particles.
        cuts=[0];end=len(clean)
        for j in range(1,end):
            first_ix=cuts[-1];dur=starts[j]-starts[first_ix]
            text=source[offsets[first_ix]:offsets[j]].strip()
            n=len(normalized(text));rank=evidence.get(j,0)
            tail=len(normalized(source[offsets[j]:]))
            if tail<2 and rank<10:continue
            natural=bool(text) and text[-1] in 'がにてともねらばでをのはよたるういすだ'
            if rank>=10 or (rank>=4 and n>=2 and dur>.82) or (rank>0 and n>=3 and dur>=1.25) or (n>18 and natural and dur>5.4) or n>=28 or (dur>9.7 and n>=6 and natural):
                cuts.append(j)
        cuts.append(end)
        result=[]
        for ia,ib in zip(cuts,cuts[1:]):
            low,high=offsets[ia],offsets[ib]
            jp=clean_text(source[low:high])
            if not jp or unlikely(jp):continue
            marks=[(max(0,p-low),min(len(jp),q-low),t,e,prob) for p,q,t,e,prob in clean[ia:ib] if p-low<len(jp)]
            if not marks:continue
            pa,pb,t,e,prob=marks[0]
            expect=clamp(unit*max(1,pb-pa),.23,.72)
            cue=max(t,min(e-.12,e-expect))
            onset=self.vocal_attack(t,e,cue)
            marks[0]=(pa,pb,onset,e,prob)
            result.append((jp,onset,marks,True))
        if normalized(''.join(r[0] for r in result))!=first:return None
        return result or None

    def vocal_attack(self,t,e,guess):
        """Refine the onset only inside the first aligned token's vicinity.
        Prefer sustained changes in the vocal band to individual drum hits.
        """
        lo=max(0,t-.29,guess-.49)
        hi=min(e-.018,guess+.38,self.dur-.08)
        if e-t<.24 or hi<=lo+.05:return max(0,t-.03)
        step=.02
        grid=np.arange(max(0,lo-.17),min(self.dur-.041,hi+.17),step)
        if len(grid)<8:return guess
        idx=(grid*RATE).astype(int)
        samples=np.lib.stride_tricks.sliding_window_view(self.wave,640)[idx]
        spec=np.fft.rfft(samples*np.hanning(640))[:,32:144]
        energy=np.sqrt(np.sum(np.abs(spec)**2,axis=1))
        floor=max(.001,np.quantile(energy,.17)*.47)
        changes=[]
        for j in range(4,len(energy)-4):
            x=grid[j]
            if x<lo or x>hi:continue
            before=np.mean(energy[j-4:j])
            after=np.mean(energy[j:j+5])
            sustain=np.mean(energy[j+3:j+8])
            score=np.log((after+floor)/(before+floor))-.86*abs(x-guess)
            score+=.5*np.log((sustain+floor)/(floor+np.mean(energy)))
            changes.append((score,x))
        score,onset=max(changes,default=(0,guess))
        if score>.34:return max(0,float(onset)-.029)
        return max(0,guess-.035)

    def fragments(self,a,b,spans,other=None):
        """Convert recognized chunks to singable lines, respecting pauses and punctuation."""
        if not spans:return [],[]
        texts=[s for _,_,s in spans]
        if sum(len(self.codec.encode(t))+1 for t in texts)>425:
            raise Problem('听写结果出现过多碎片，请提供词本或使用较短的片段。')
        pieces=self.trace(a,b,texts)
        rows=[];chars=[]
        for source,info,stamp in zip(texts,pieces,spans):
            if other is not None and len(texts)==1:
                phrases=self.song_lines(source,info,other)
                if phrases:
                    rows.extend(phrases);continue
            cuts=[0]
            centers=[]
            for p,q,t,end,prob in info:
                val=source[p:q]
                # A boundary between notes often lies in the middle of an interval.
                lo=max(t,end-min(.6,.16*(q-p)+.024))
                if end-t>.38:
                    nearby=[u for u,v in self.vad.zones if t+.08<=u<end+.03 and end-u<.48]
                    if nearby:lo=min(nearby,key=lambda u:abs(u-lo))-.045
                centers.append(lo)
                if normalized(val):chars.append((lo,val))
            for i,(p,q,t,end,prob) in enumerate(info):
                if i and p>cuts[-1] and len(source[cuts[-1]:p].strip(PUNCT))>=3:
                    prev=info[i-1]
                    dist=centers[i]-centers[i-1]
                    pause=dist>max(.66,(prev[1]-prev[0])*.25+.32)
                    onset=any(centers[i-1]+.17<u<=centers[i]+.18 and (centers[i]-u)<.24 for u,v in self.vad.zones)
                    split=(pause or onset) and source[p] not in PUNCT
                    if split and source[p] in 'ゃゅょぁぃぅぇぉっーャュョァィゥェォッ':split=False
                    if split and 'ァ'<=source[p-1]<='ヺ' and 'ァ'<=source[p]<='ヺ' and dist<.8:split=False
                    if split or (p-cuts[-1]>=23 and source[p-1] in 'がにててもねらばとでをのはよ '):
                        cuts.append(p)
                if source[q-1] in '。！？!?」』' or (source[q-1] in '、,' and q-cuts[-1]>=6) or q-cuts[-1]>=31:
                    if q>cuts[-1]:cuts.append(q)
            if cuts[-1]!=len(source):cuts.append(len(source))
            for c,d in zip(cuts,cuts[1:]):
                text=clean_text(source[c:d])
                if unlikely(text):continue
                part=[(max(0,p-c),q-c,t,e,prob) for p,q,t,e,prob in info if p>=c and p<d]
                if not part:continue
                start=max(part[0][2],stamp[0] if not c and stamp[0]-part[0][2]<1.2 else a)
                rows.append((text,start,part,False))
        return rows,chars

    def measure(self,s,marks,rough,guide_hit=None,region=None,sung=False):
        active=[m for m in marks if normalized(s[m[0]:m[1]])]
        if not active:active=marks
        if not active:
            t=min(self.dur-.1,rough)
            return dict(jp=s,t=t,end=min(self.dur,t+2),words=[],quality=0,why='缺少发音线索')
        gaps=[(y[2]-x[2])/(x[1]-x[0]) for x,y in zip(active,active[1:]) if .045<(y[2]-x[2])/(x[1]-x[0])<.62]
        per=clamp(median(gaps) if gaps else .17,.09,.34)
        init,tail=active[0],active[-1]
        start=init[2]
        next_t=active[1][2] if len(active)>1 else init[3]
        typical=(init[1]-init[0])*per
        if next_t-start>max(.55,typical*2.5):
            start=max(start,next_t-typical-.055)
        if rough-start>1.4 and rough<next_t:start=rough
        near=[(abs(u-start),u,v) for u,v in self.vad.zones if start-.47<=u<=min(start+.62,next_t+.11)]
        if region and (abs(region[0]-start)<.78 or (region[0]<=next_t+.21 and abs(region[0]-next_t)<.76)):
            start=region[0]-.058
        elif near:
            _,u,v=min(near);start=start*.32+(u-.055)*.68
        start=max(0.,rough if sung else start-.015)
        stop=max(tail[2]+.09,tail[3])
        expected=max(.19,per*max(1,tail[1]-tail[0]))
        if stop-tail[2]>max(1.90 if sung else 1.15,expected*2.7):stop=tail[2]+expected+.1
        if region and abs(region[1]-stop)<1.2:stop=region[1]+.04
        else:
            found=[(abs(v-stop),v) for u,v in self.vad.zones if abs(v-stop)<.46 and u<stop and v>tail[2]-.06]
            if found:stop=min(found)[1]+.04
            else:stop+=.10
        if sung:stop=max(stop,min(tail[2]+1.92,tail[3]+.14))
        stop=min(self.dur,max(start+.12,stop))
        # Token timings and language confidence are separate, both are fallible.
        probabilities=[m[4] for m in active]
        language=float(np.mean(probabilities))
        acoustic=self.vad.confidence(start,stop)
        quality=.80*language+.20*min(1.,acoustic*1.8)
        why=''
        if guide_hit is not None:
            quality=.64*quality+.36*guide_hit
            if guide_hit<.24 and language<.74:why='识别内容与词本差异较大'
        if not why and quality<.51:why='发音匹配较弱'
        if not why and (stop-start<.24 or stop-start>max(10,len(s)*1.05)):why='时长异常'
        if not why and acoustic<.025 and language<.54:why='人声较弱'
        if not why and active[-1][2]-active[0][2]<.09 and len(s)>4:why='字音过于集中'
        words=[]
        for p,q,t,e,_ in active:
            off=u16(s[:p])
            at=round(max(t if words else start,start),3)
            if at>=stop-.01 or (words and (off<=words[-1]['offset'] or at<=words[-1]['at']+.008)):continue
            words.append(dict(offset=off,at=at))
        return dict(jp=s,t=start,end=stop,words=words,quality=round(clamp(quality,0,1),3),why=why)

def join_refrains(rows):
    """Keep consecutive short calls together, including across analysis windows."""
    out=[]
    for r in rows:
        if out:
            last=out[-1];s=normalized(last['jp']);t=normalized(r['jp'])
            gap=r['t']-last['end']
            if last.get('_sung') and r.get('_sung') and 2<=len(t)<=7 and s==t and -.30<gap<1.25 and r['end']-last['t']<6.9:
                off=u16(last['jp'])+1
                last['jp']+=' '+r['jp']
                last['words'].extend(dict(offset=w['offset']+off,at=w['at']) for w in r['words']
                                     if not last['words'] or w['at']>last['words'][-1]['at'])
                last['end']=r['end'];last['quality']=min(last['quality'],r['quality'])
                last['why']=last['why'] or r['why']
                continue
        out.append(r)
    return out

def compare_hearings(rows,other):
    """A second decode shares the encoder. Disagreement is a review cue,
    not permission to silently substitute words or to invent a missing line.
    """
    strings=[normalized(r['jp']) for r in rows]
    words=normalized(''.join(s for _,_,s in other))
    hits={i for i,j in correspond(''.join(strings),words)}
    pos=0
    for row,text in zip(rows,strings):
        found=sum(j in hits for j in range(pos,pos+len(text)))
        pos+=len(text)
        if row['why']:continue
        if found<.75*len(text):row['why']='两次听写有差异，建议听原声'
        elif len(text)>16 and row['quality']<.84:row['why']='长句连读，建议核对分句'
        elif re.search('[ァ-ヺー]{3,}',row['jp']) and row['quality']<.92:row['why']='片假名词可能有误'

def held_notes(rows,vad):
    """A single sung vowel can last well after the last text token.
    Extend only up to a supported release before the next lyric, never across
    another row. Speech activity and consonant energy are independent cues.
    """
    for i,row in enumerate(rows):
        stop=row['end']
        limit=rows[i+1]['t'] if i+1<len(rows) else vad.duration
        if row.pop('_sung',False):
            # Preserve long final syllables without stretching over an interlude.
            if .18<limit-stop<1.55:row['end']=min(limit-.06,stop+.68)
            elif limit-stop>=1.55:row['end']=min(limit-.06,stop+.59)
            stop=row['end']
        if limit-stop<.20:continue
        for u,v in vad.zones:
            if u>stop+.06:break
            if not (u<=stop+.06 and stop+.16<=v<=min(stop+4,limit+.1)):continue
            if vad.confidence(stop,min(v,limit))<.23:continue
            edges=[x for a,x in vad.bursts if a<=stop+.13 and abs(v-x)<.27]
            if not edges:
                edges=[x for a,x in vad.bursts if a<=stop+.13 and v<x<min(v+.62,limit)]
            end=min(edges,key=lambda x:abs(x-v))+.045 if edges else v+.018
            row['end']=min(limit,end)
            break
    if len(vad.bursts)==len(rows) and len(rows)>3:
        good=[abs(pair[0]-r['t'])<.42 for pair,r in zip(vad.bursts,rows)]
        if sum(good)>=.82*len(rows):
            for i,(r,(u,v)) in enumerate(zip(rows,vad.bursts)):
                if not good[i] or not r['words']:continue
                # Missing or weak VAD around this line. Do not trim on noise
                # alone unless all the word locations fit inside this burst.
                if v<r['words'][-1]['at']+.04 or v<r['t']+.18:continue
                if .33<r['end']-v<1.2 and vad.confidence(v+.08,r['end'])<.12:
                    r['end']=v+.07
                if .28<v-r['end']<1.25 and vad.confidence(r['t'],r['end'])<.12:
                    r['end']=v+.04

def regularize(rows,duration):
    """Guarantee valid, monotone player input without losing an original line."""
    if not rows:raise Problem('没有听清可用的日语歌词。请选择含清晰人声的音频，或提供日文词本辅助对时。')
    if len(rows)>1200 or any(len(row['jp'])>100 for row in rows):raise Problem('分句过长或过多，请分段处理。')
    minimum=min(.14,duration/(len(rows)*2))
    if minimum<.021:raise Problem('歌词数量与音频时长明显不符，请检查文件。')
    prev=-minimum
    for i,row in enumerate(rows):
        start=max(prev+minimum,min(duration-(len(rows)-i)*minimum,row['t']))
        if abs(start-row['t'])>.12:row['why']='相邻时间重叠'
        row['t']=round(start,3)
        prev=start
    for i,row in enumerate(rows):
        t=row['t'];limit=rows[i+1]['t'] if i+1<len(rows) else duration
        if limit-t<.26:row['why']='起唱点过近'
        row['end']=round(min(limit,max(t+.07,row['end'])),3)
        row['words']=[q for q in row['words'] if t<=q['at']<row['end']]
        if row['words'] and row['words'][0]['offset']==0:row['words'][0]['at']=t
    return rows

def transcribe(pcm,guide,notify,enhance=True,channels=1):
    notify(5,'分析音频中的人声和间奏')
    a=waveform(pcm,channels,enhance)
    duration=len(a)/RATE
    vad=Activity(a)
    if guide and (sum(len(normalized(s)) for s in guide)>max(64,duration*20) or len(guide)>duration*3+3):
        raise Problem('词本与音频时长不太相符。请确认选中的是同一版本，或切换到快速估时。')
    notify(12,'加载本机日语模型')
    engine=Listener(a,vad)
    lengths=[len(engine.codec.encode(s))+1 for s in guide]
    short=duration<=29.65 and sum(lengths)<398
    rows=[];detected=[];anchors=[]
    if not guide or not short:
        chunks=list(vad.chunks())
        total=55 if guide else 78
        for i,(left,right) in enumerate(chunks):
            notify(17+total*i/len(chunks),'听辨日语片段  %s / %s'%(i+1,len(chunks)))
            spans,score=engine.recognize(left,right,free=not guide)
            second=[]
            if not guide:
                notify(17+total*(i+.6)/len(chunks),'交叉检查听写  %s / %s'%(i+1,len(chunks)))
                second,_=engine.recognize(left,right)
                if not spans and second:spans=second;second=[]
            if not spans:continue
            fragments,coords=engine.fragments(left,right,spans,second if not guide else None)
            anchors.extend(coords)
            if not guide:
                first_new=len(detected)
                for text,start,bits,sung in fragments:
                    row=engine.measure(text,bits,start,sung=sung)
                    if sung:row['_sung']=True
                    if score<-.74 and row['quality']<.58 and not row['why']:row['why']='听写不确定'
                    if not row['why'] and row['quality']<.72:row['why']='建议核对听写'
                    if row['quality']<.34 and vad.confidence(row['t'],row['end'])<.06:continue
                    if detected and row['jp']==detected[-1]['jp'] and row['t']-detected[-1]['end']<-.28:continue
                    detected.append(row)
                compare_hearings(detected[first_new:],second)
    if guide:
        if short:segments=[(0,len(guide),0,duration)];times=[0.]*len(guide);support=[None]*len(guide)
        else:
            times,support=anchor_lines(guide,anchors,duration,vad.zones,vad.bursts)
            segments=windows(times,lengths)
        for q,(i,j,left,right) in enumerate(segments):
            base=16 if short else 73
            notify(base+(95-base)*q/len(segments),'按原词对齐第 %d 至 %d 句'%(i+1,j))
            measured=engine.trace(left,right,guide[i:j])
            for k,marks in enumerate(measured,i):
                region=vad.zones[k] if len(vad.zones)==len(guide) else None
                rows.append(engine.measure(guide[k],marks,times[k],support[k],region))
        if all(r['quality']<.34 for r in rows) and not vad.zones:
            raise Problem('音频与词本没有可靠的发音匹配，请检查是否为纯伴奏，或选择快速估时。')
        if all(r['why'] for r in rows) and median(r['quality'] for r in rows)<.36:
            raise Problem('音频与词本几乎没有可靠匹配。请确认歌曲版本、原文和行序，或选择快速估时。')
    else:rows=join_refrains(detected)
    notify(97,'检查起唱点与逐词时间')
    held_notes(rows,vad)
    rows=regularize(rows,duration)
    return dict(rows=rows,origin='aligned' if guide else 'heard',uncertain=sum(bool(r['why']) for r in rows))
