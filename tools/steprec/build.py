# Builds the game's footsteps from the recordings (all CC0, Freesound): finds the single steps, keeps the most ordinary ones, evens them out.
import numpy as np,subprocess,base64,json,sys,warnings
warnings.filterwarnings('ignore')
import cut
S=44100
def clean(name):  # hiss under the steps taken off (a plain spectral gate, from the quietest tenth of the recording)
    x=np.fromfile(f'wav/{name}.f32','f4').astype(float); N=1024; H=256; w=np.hanning(N+1)[:-1]; n=(len(x)-N)//H; i=np.arange(N)+H*np.arange(n)[:,None]; F=np.fft.rfft(x[i]*w,axis=1); P=np.abs(F)**2; q=np.argsort(P.sum(1)); nz=P[q[:max(8,n//10)]].mean(0)
    g=np.maximum(1-2.2*nz/np.maximum(P,1e-14),0.02)**.5; k=np.array([.25,.5,.25]); g=np.apply_along_axis(lambda v:np.convolve(v,k,'same'),1,g); y=np.zeros(len(x)); Y=np.fft.irfft(F*g,axis=1)*w
    for j in range(n): y[j*H:j*H+N]+=Y[j]
    y/=1.5; y.astype('f4').tofile(f'wav/{name}~.f32')
def get(name,m,maxlen):
    clean(name); st=cut.steps(name+'~','_run' in name or 'x' in ''); p=cut.pick(st,40); L=[s for s in p if s['n']%2==0]; R=[s for s in p if s['n']%2]; out=[]
    if min(len(L),len(R))<m//2: q=p[:m]
    else: q=[v for a in zip(L[:m//2],R[:m//2]) for v in a]
    for s in q:
        y=s['y'][:int(maxlen*S)].copy(); a=int(.002*S); y[:a]*=np.linspace(0,1,a); b=int(min(.07,len(y)/S*.3)*S); y[-b:]*=np.cos(np.linspace(0,np.pi/2,b))**2; r=max(np.sqrt((y[j:j+2205]**2).mean()) for j in range(0,max(1,len(y)-2205),441)); out.append(y*(.12/r)*10**(np.clip(s['r50']-np.median([t['r50'] for t in q]),-2,2)/20))
    return out
def soften(y,db,f0=2500):  # the very sharpest of the tap rounded off, as a fresh sole on a dirty floor has it
    Y=np.fft.rfft(y,2*len(y)); f=np.fft.rfftfreq(2*len(y),1/S); return np.fft.irfft(Y*10**(-db/20*np.clip(np.log2(np.maximum(f,1)/f0),0,2)),2*len(y))[:len(y)]
def ease(y,top=.42):  # the tap at the front held back, so a step lands rather than clicks: a few ms of gain, never clipped
    n=int(.004*S); a=np.abs(y); pad=np.concatenate([a,np.zeros(n)]); m=np.lib.stride_tricks.sliding_window_view(np.concatenate([np.zeros(n),pad]),2*n+1).max(1)[:len(y)]; g=np.minimum(1,(top/np.maximum(m,1e-6))**.8); k=np.hanning(n); g=np.convolve(np.pad(g,n,mode='edge'),k/k.sum(),'same')[n:-n]; y=y*g; r=max(np.sqrt((y[j:j+2205]**2).mean()) for j in range(0,max(1,len(y)-2205),441)); return y*(.12/r)
def slow(y,k): i=np.arange(int(len(y)/k))*k; return np.interp(i,np.arange(len(y)),y)
def mix(a,b,g): n=max(len(a),len(b)); o=np.zeros(n); o[:len(a)]+=a; o[:len(b)]+=b*g; return o
if __name__=='__main__':
    SHOE=sys.argv[1] if len(sys.argv)>1 else '13'; NAME={'10':'startassneakers','11':'sneakers','13':'sportshoes'}[SHOE]; out={}
    for s in ('concrete','paving','ceramic','lino','wood','carpet','soil'):
        if len(sys.argv)>2 and s not in sys.argv[2]: continue
        out[s]=[[soften(y,3) for y in get(f'{s}_{SHOE}{c}_{NAME}_{g}',8,m)] for c,g,m in (('a','walk',.34),('c','run',.25))]; print(s,[len(q) for q in out[s]])
    if len(sys.argv)<=2:
        g=get('grass_foley1',8,.34); m=get('metal_foley2',8,.34); print('grass',len(g),'metal',len(m))
        if SHOE!='10': out['carpet'][0]=[soften(slow(y,.9),4,1500) for y in get(f'carpet_{SHOE}c_{NAME}_run',8,.27)] # (the walks on carpet are mostly hiss)
        out['grass']=[[mix(y*.8,g[i%len(g)],.5) for i,y in enumerate(q)] for q in out['soil']]; out['metal']=[[mix(y*.75,m[i%len(m)],.55) for i,y in enumerate(q)] for q in out['lino']]
    for k in out: out[k]=[[ease(y) for y in q] for q in out[k]]
    np.save(f'set{SHOE}.npy',out,allow_pickle=True)
    for k,q in out.items():
        for w,z in zip(('walk','run'),q):
            c=[];p=[];d=[]
            for y in z: Y=np.abs(np.fft.rfft(y))**2; f=np.fft.rfftfreq(len(y),1/S); c.append((Y*f).sum()/Y.sum()); p.append(np.abs(y).max()); e,h=cut.env(y); i=e.argmax(); b=np.where(e[i:]<e[i]*.1)[0]; d.append((b[0] if len(b) else 0)*h/S*1000)
            print(f'{k:9s}{w:5s} {len(z)} centre {np.median(c):5.0f} Hz ({min(c):.0f}-{max(c):.0f}) peak {np.median(p):.2f} dies in {np.median(d):.0f} ms')
