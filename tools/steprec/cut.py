import numpy as np,glob,os,sys
S=44100
def env(x,w=220,h=110):
    c=np.concatenate([[0],np.cumsum(x*x)]); i=np.arange(0,len(x)-w,h); return np.sqrt((c[i+w]-c[i])/w+1e-14),h
def steps(name,run):
    x=np.fromfile(f'wav/{name}.f32','f4').astype(float)
    # rumble off
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/S); X*=1/np.sqrt(1+(55/np.maximum(f,1))**6); x=np.fft.irfft(X,len(x))
    e,h=env(x); k=9; s=np.convolve(e,np.ones(k)/k,'same'); mind=int((.22 if run else .33)*S/h); fl=np.percentile(e,8)
    th=np.percentile(s,92)*.25; pk=[i for i in range(mind,len(s)-mind) if s[i]>th and s[i]>=s[i-mind:i+mind+1].max()]
    out=[]
    for n,p in enumerate(pk):
        nx=pk[n+1] if n+1<len(pk) else len(e)-1; i=p
        lim=max(p-int(.12*S/h),0); q=np.where(e[lim:p+1]<max(fl*2.5,e[p-4:p+5].max()*.06))[0]; a=(lim+q[-1])*h if len(q) else lim*h
        L=int((.26 if run else .36)*S); b=min(a+L,nx*h-int(.05*S)); y=x[a:b].copy()
        if len(y)<.14*S: continue
        pre=np.sqrt((x[max(0,a-1500):a]**2).mean()) if a>200 else 0; pkv=np.abs(y).max(); r50=max(np.sqrt((y[j:j+2205]**2).mean()) for j in range(0,min(len(y)-2205,6000),441))
        if pre>r50*.12: continue
        Y=np.abs(np.fft.rfft(y,16384))**2; fr=np.fft.rfftfreq(16384,1/S); bands=np.array([Y[(fr>=lo)&(fr<lo*1.6)].sum() for lo in (60,96,154,246,393,629,1007,1611,2577,4124,6598)]); bl=10*np.log10(bands/bands.sum()+1e-6)
        cen=(Y*fr).sum()/Y.sum(); ee,hh=env(y); pi=ee.argmax(); below=np.where(ee[pi:]<ee[pi]*.1)[0]; t20=(below[0]*hh/S*1000) if len(below) else 999
        # ring: how far the strongest narrow line stands over what's round it
        sm=np.convolve(Y,np.ones(61)/61,'same')+1e-12; ring=10*np.log10((Y/sm)[(fr>200)&(fr<4000)].max())
        g=np.convolve((e[a//h:b//h]),np.ones(5)/5,'same')
        out.append(dict(y=y,n=n,r50=20*np.log10(r50),pk=pkv,cen=cen,bl=bl,t20=t20,ring=ring,crest=20*np.log10(pkv/r50),len=len(y)/S))
    return out
def pick(st,m):
    r=np.array([s['r50'] for s in st]); med=np.median(r); keep=[s for s in st if abs(s['r50']-med)<5] or st; B=np.median([s['bl'] for s in keep],0)
    for s in keep: s['odd']=np.abs(s['bl']-B).mean()+max(0,s['ring']-13)*.4+abs(s['r50']-med)*.25
    keep.sort(key=lambda s:s['odd']); return keep[:m]
if __name__=='__main__':
    for f in sorted(glob.glob('wav/*.f32')):
        n=os.path.basename(f)[:-4]; run='_run' in n; st=steps(n,run); p=pick(st,8); g=lambda k:np.median([s[k] for s in p])
        print(f"{n:36s} found {len(st):3d}  r50 {g('r50'):6.1f} cen {g('cen'):5.0f} t20 {g('t20'):4.0f} ms ring {g('ring'):4.1f} crest {g('crest'):4.1f} odd {g('odd'):4.1f} len {g('len'):.2f}")
