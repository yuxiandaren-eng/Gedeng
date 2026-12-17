"""Local vocal activity evidence and light stereo centre enhancement."""
import numpy as np
from pathlib import Path
from worker import Problem

RATE=16000
STEP=512/RATE

def center_band(mid,side):
    """Attenuate stereo ambience, low bass and hard-panned sounds.
    This is a phase-preserving mask, not an isolated vocal recording.
    """
    n=1024; hop=256
    h=np.sqrt(np.hanning(n+1)[:-1]).astype('float32')
    freq=np.fft.rfftfreq(n,1/RATE)
    bass=(.32+.68*np.clip((freq-60)/125,0,1)).astype('float32')
    length=mid.size
    left=np.pad(mid,(n,n))
    right=np.pad(side,(n,n))
    y=np.zeros_like(left)
    for z in range(0,length+n,512*hop):
        stop=min(z+512*hop,length+n)
        def spec(x):
            b=np.lib.stride_tricks.sliding_window_view(x[z:stop+n-1],n)[::hop]
            return np.fft.rfft(b*h)
        p=spec(left);s=spec(right)
        power=np.abs(p)**2
        mask=(.21+.79*power/(power+2.6*np.abs(s)**2+1e-8))*bass
        buf=np.fft.irfft(p*mask,n=n)*h*.5
        for j in range(len(buf)):
            ix=z+j*hop
            y[ix:ix+n]+=buf[j]
    return y[n:n+length].copy()

def waveform(pcm,channels,enhance):
    raw=np.frombuffer(pcm,dtype='<i2')
    a=raw.astype('float32')/32768
    if channels==2:
        x=a.reshape((-1,2))
        mid=(x[:,0]+x[:,1])*.5
        side=(x[:,0]-x[:,1])*.5
        if np.dot(mid,mid)<.012*np.dot(side,side):a=x[:,0].copy()
        elif enhance and np.dot(side,side)>1e-5:a=center_band(mid,side)
        else:a=mid
    if np.max(np.abs(a))<.0007:raise Problem('音频几乎没有声音，请确认选中了含人声的文件。')
    a*=min(5,.9/max(.001,float(np.max(np.abs(a)))))
    return np.ascontiguousarray(a)

def group(mask,pad=0):
    edges=np.diff(np.r_[0,np.array(mask,dtype='int8'),0])
    regions=[]
    for a,b in zip(np.flatnonzero(edges==1),np.flatnonzero(edges==-1)):
        if regions and a-regions[-1][1]<=pad:regions[-1][1]=int(b)
        else:regions.append([int(a),int(b)])
    return regions

class Activity:
    def __init__(self,a):
        self.duration=len(a)/RATE
        data=np.pad(a,(64,(-len(a))%512))
        frames=np.lib.stride_tricks.sliding_window_view(data,576)[::512]
        self.energy=np.sqrt(np.mean(frames[:,64:]**2,axis=1))
        import onnxruntime as ort
        opt=ort.SessionOptions()
        opt.intra_op_num_threads=1;opt.inter_op_num_threads=1
        opt.log_severity_level=3
        opt.enable_cpu_mem_arena=False
        session=ort.InferenceSession(Path('voice.onnx').read_bytes(),sess_options=opt,providers=['CPUExecutionProvider'])
        state={k:np.zeros((1,1,128),dtype='float32') for k in ('h','c')}
        raw=[]
        for i in range(0,len(frames),1024):
            score,state['h'],state['c']=session.run(None,dict(input=np.ascontiguousarray(frames[i:i+1024]),**state))
            raw.extend(score.reshape(-1))
        self.score=np.asarray(raw,dtype='float32')
        self.activity=np.convolve(self.score,[.2,.6,.2],'same')
        self.zones=self.segments()
        self.bursts=self.high_band(a)
    def high_band(self,a):
        # Detect sustained upper harmonics and consonants. This secondary cue
        # can fill gaps left by a speech VAD under music; never accept it alone.
        if len(a)<2048:return []
        frames=np.lib.stride_tricks.sliding_window_view(a,1024)[::512]
        win=np.hanning(1024).astype('float32')
        chunks=[]
        for begin in range(0,len(frames),512):
            amps=np.abs(np.fft.rfft(frames[begin:begin+512]*win))[:,220:480]
            chunks.append(np.sqrt(np.mean(amps**2,axis=1)))
        profile=np.convolve(np.concatenate(chunks),np.ones(5)/5,'same')
        floor,peak=np.quantile(profile,[.20,.90])
        if peak<.0001 or floor>peak*.38:return []
        threshold=max(floor*2.1,peak*.26)
        return [(round(max(0,(i-1)*STEP),3),round(min(self.duration,(j+2)*STEP),3))
                for i,j in group(profile>threshold,8) if j-i>=14 and profile[i:j].max()>peak*.52]
    def segments(self):
        peak=float(np.quantile(self.score,.945))
        threshold=min(.44,max(.055,peak*.44))
        blocks=[]
        for i,j in group(self.activity>=threshold,6):
            if j-i<4 or np.max(self.score[i:j])<.19:continue
            blocks.append((round(max(0,(i-2)*STEP),3),round(min(self.duration,(j+1)*STEP),3)))
        return blocks
    def confidence(self,start,end):
        v=self.score[max(int(start/STEP),0):max(1,int(end/STEP)+1)]
        if not len(v):return 0.
        return float(.6*np.mean(v)+.4*np.quantile(v,.92))
    def chunks(self):
        """Prefer the midpoint of a long VAD gap. Retain weakly detected vocals."""
        start=0.
        while self.duration-start>28.9:
            window=np.arange(int((start+17.5)/STEP),min(len(self.score),int((start+27.7)/STEP)))
            score=np.array([np.mean(self.score[j-6:j+7])+.58*np.mean(self.energy[j-3:j+4]) for j in window])
            score+=.014*np.abs(window*STEP-start-24)
            # Ignore long spans the VAD missed. Prefer instrumental breaks
            # supported by both acoustic cues over a pause inside a verse.
            blocks=sorted(self.zones+self.bursts)
            prev=start
            for lo,hi in blocks:
                if hi<start:continue
                dist=lo-prev
                mid=np.clip((prev+lo)*.5,start+17.52,start+27.64)
                if dist>.28 and prev+.09<mid<lo-.09:
                    score[np.argmin(np.abs(window*STEP-mid))]-=min(.72,dist*.24)
                prev=max(prev,hi)
            for a,b in zip(self.zones,self.zones[1:]):
                mid=(a[1]+b[0])*.5
                if .26<b[0]-a[1]<6 and start+17.5<mid<start+27.7:
                    score[np.argmin(np.abs(window*STEP-mid))]-=min(.18,(b[0]-a[1])*.14)
            end=round(float(window[int(score.argmin())]*STEP),3)
            yield start,end
            start=end
        yield start,self.duration
