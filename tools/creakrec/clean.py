import numpy as np,json,sys; sys.path.insert(0,'/tmp'); import hunt
S=44100; seen=json.load(open('/tmp/fs/seen.json'))

def rough(x):
    # share of the sound that isn't its own harmonics: a clean squeak has next to none, an overloaded one is full of it
    W=2048; H=1024; o=[]
    pk=np.sqrt(np.convolve(x**2,np.ones(2048)/2048,'same').max())
    for i in range(0,len(x)-W,H):
        w=x[i:i+W]; r=np.sqrt((w**2).mean())
        if r<pk*.15: continue
        P=np.abs(np.fft.rfft(w*np.blackman(W),4*W))**2; f=np.arange(len(P))*S/(4*W); m=(f>300)&(f<9000)
        # the fundamental: the f0 whose harmonics hold the most
        best=0
        for f0 in np.geomspace(500,3600,160):
            k=np.round(f/f0); near=(np.abs(f-k*f0)<70)&(k>0)&m; s=P[near].sum()/P[m].sum(); s-=.55*near[m].mean()
            if s>best: best=s; b=(f0,P[near].sum()/P[m].sum(),near[m].mean())
        # how high the floor between the harmonics stands, against the harmonics themselves (dB)
        f0=b[0]; k=np.round(f/f0); near=(np.abs(f-k*f0)<90)&(k>0)&(f<6000); btw=(np.abs(f/f0-np.floor(f/f0)-.5)<.22)&(f>f0)&(f<6000)
        o.append((b[1],10*np.log10(P[btw].mean()/P[near].mean()+1e-9),f0))
    return np.array(o) if o else None
if __name__=='__main__':
    for k in 'long0 long1 long2 metal0 metal1 metal2 wood0 wood1'.split():
        q=rough(np.fromfile(f'/tmp/cr/new_{k}.f32','f4').astype(float)); print(k,'in harmonics %.2f floor %.0f dB f0 %.0f'%tuple(np.median(q,0)))
    R=[]
    for i,a in seen.items():
        try: x=np.fromfile(f'/tmp/fs/{i}.f32','f4').astype(float)
        except: continue
        W=int(.85*S)
        for s in range(0,max(1,len(x)-W),int(.25*S)):
            w=x[s:s+W]
            if np.abs(w).max()<.02: continue
            j=hunt.judge(w)
            if not j or j['voice']>.08 or j['squeak']<.75 or j['bursts']>2: continue
            q=rough(w); 
            if q is None or len(q)<14: continue
            m=np.median(q,0); R.append((m[1],i,s/S,m,j['on'],j['bursts'],np.abs(x).max()))
    R.sort(key=lambda r:r[0]); n={}
    for r in R:
        n[r[1]]=n.get(r[1],0)+1
        if n[r[1]]>3: continue
        print(f"floor {r[0]:.0f} dB {r[1]} @{r[2]:.2f} {seen[r[1]].get('title','')[:34]:34} harm {r[3][0]:.2f} f0 {r[3][2]:.0f} on {r[4]:.2f} bursts {r[5]} srcpeak {r[6]:.2f}")
