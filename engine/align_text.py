"""Order-preserving text anchors, with support for omissions and repeated verses."""
import unicodedata, difflib
import numpy as np

def normalized(s):
    s=unicodedata.normalize('NFKC',s).casefold()
    return ''.join(chr(ord(x)-96) if 'ァ'<=x<='ヶ' else x for x in s if x.isalnum())

def correspond(a,b,prior=None):
    """Global alignment. Keep a byte per cell for backtracking, only two score rows.
    The small time prior resolves ties in identical refrains in favour of order.
    """
    n,m=len(a),len(b)
    if not n or not m:return []
    if n*m>18000000:
        return [(i+k,j+k) for i,j,size in difflib.SequenceMatcher(None,a,b,autojunk=False).get_matching_blocks() for k in range(size)]
    target=np.array([ord(x) for x in b],np.int32)
    jj=np.arange(m+1,dtype=np.float32)
    positions=(jj[1:]-.5)/m if prior is None else np.asarray(prior)
    prev=-jj
    path=np.empty((n,m),np.uint8)
    for i,x in enumerate(a):
        cost=np.where(target==ord(x),2.7,-1.35)-np.minimum(2.,4.5*np.abs((i+.5)/n-positions))
        match=prev[:-1]+cost
        skip=prev[1:]-1
        base=np.empty(m+1)
        base[0]=-i-1
        base[1:]=np.maximum(match,skip)
        row=np.maximum.accumulate(base+jj)-jj
        path[i]=np.where(row[1:]>base[1:]+1e-6,2,match<skip)
        prev=row
    out=[];i,j=n-1,m-1
    while i>=0 and j>=0:
        direction=path[i,j]
        if direction==0:
            if a[i]==b[j]:out.append((i,j))
            i-=1;j-=1
        elif direction==1:i-=1
        else:j-=1
    return out[::-1]

def anchor_lines(guide,items,duration,zones,bursts=()):
    texts=[normalized(l) for l in guide]
    source=''.join(texts)
    coords=[]
    for t,s in items:
        coords.extend((t,c) for c in normalized(s))
    matched=dict(correspond(source,''.join(c for t,c in coords),[t/duration for t,c in coords]))
    units=np.array([max(2,len(s)) for s in texts],float)
    boundaries=np.r_[0,np.cumsum(units)]
    points={};support=[]
    off=0
    for i,s in enumerate(texts):
        hits=[(k,coords[matched[off+k]][0]) for k in range(len(s)) if off+k in matched]
        off+=len(s)
        confidence=len(hits)/max(1,len(s))
        support.append(confidence)
        if not hits or (confidence<.32 and len(hits)<5):continue
        if len(hits)>2 and hits[-1][1]-hits[0][1]>max(10,len(s)*.88):
            # A weak match may cover an instrumental or an omitted verse.
            breaks=np.diff([h[1] for h in hits])
            cut=int(np.argmax(breaks))+1
            hits=max([hits[:cut],hits[cut:]],key=len)
            support[-1]=len(hits)/max(1,len(s))
        k,t=hits[0]
        if len(hits)>1:
            k2,t2=hits[-1]
            step=min(.44,max(.08,(t2-t)/max(1,k2-k)))
        else:step=.19
        points[i]=max(0,t-min(3,k*step))
    for regions in (zones,bursts):
        if len(regions)!=len(texts) or len(texts)<3:continue
        strong=[abs(t-regions[i][0]) for i,t in points.items() if support[i]>.44]
        if len(strong)<min(3,len(texts)) or np.mean(np.asarray(strong)<1.2)<.7:continue
        for k,region in enumerate(regions):
            if k not in points or support[k]<.42 or abs(points[k]-region[0])>1.45:
                if k in points and abs(points[k]-region[0])>1.45:support[k]=min(support[k],.3)
                points[k]=region[0]
        break
    if 0 not in points:points[0]=zones[0][0] if zones and zones[0][0]<duration*.35 else 0.
    points[len(texts)]=duration
    ix=sorted(points)
    times=np.interp(boundaries,[boundaries[i] for i in ix],np.maximum.accumulate([points[i] for i in ix]))
    minlen=min(.18,duration/(len(texts)*3))
    for i in reversed(range(len(texts))):
        times[i]=min(times[i],times[i+1]-minlen)
    for i in range(len(texts)):
        times[i]=max(times[i],times[i-1]+minlen if i else 0)
    return [float(t) for t in times],support

def windows(times,lengths):
    """Find short, overlapping speech windows within the model's 30s context."""
    out=[];i=0
    while i<len(lengths):
        j=i+1
        used=lengths[i]
        while j<len(lengths) and times[j]-times[i]<20 and times[j+1]-times[i]<24.5 and used+lengths[j]<330:
            used+=lengths[j];j+=1
        left=max(0.,times[i]-1.75)
        right=min(times[-1],times[j]+.62,left+29.35)
        if right-left<.45:left=max(0,right-.45)
        out.append((i,j,left,right));i=j
    return out
