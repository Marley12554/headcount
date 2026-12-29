import numpy as np,json,sys
S=44100; seen=json.load(open('/tmp/fs/seen.json'))
def feats(x):
    # per 40 ms: how much of it is one tone, at what pitch; how spiky
    W=1764; out=[]
    pk=max(1e-6,np.sqrt(np.convolve(x**2,np.ones(882)/882,'same').max()))
    for i in range(0,len(x)-2*W,W//2):
        w=x[i:i+2*W]; r=np.sqrt((w**2).mean())
        if r<pk*.1: out.append((r/pk,0,0,0)); continue
        F=np.fft.rfft(w*np.hanning(len(w)),4*len(w)); P=np.abs(F)**2; f=np.arange(len(P))*S/(4*len(w)); P[f<60]=0; c=np.fft.irfft(P); c/=c[0]+1e-12
        L=np.arange(S//4000,S//65); C=c[L]; 
        # skip the first fall from zero lag
        z=np.argmax(C<0) if (C<0).any() else 0; m=C[z:].max() if z<len(C) else 0; j=z+np.argmax(C[z:]>m*.88) if m>0 else 0
        while j+1<len(C) and C[j+1]>C[j]: j+=1
        env=np.abs(w); e=env[:len(env)//44*44].reshape(-1,44).max(1); sp=e.max()/(np.median(e)+1e-9)
        out.append((r/pk,float(m),S/L[j] if m>0 else 0,sp))
    return np.array(out)
def judge(x):
    q=feats(x); on=q[:,0]>.1
    if on.mean()<.5: return None
    t,f,sp=q[on,1],q[on,2],q[on,3]
    voice=((t>.45)&(f>65)&(f<520)).mean(); squeak=((t>.4)&(f>=520)).mean(); tick=(sp>7).mean(); hiss=((t<.4)&(sp<5)).mean()
    d=20*np.log10(np.maximum(q[:,0],1e-3)); d=np.convolve(d,[.25,.5,.25],'same'); b=0; low=d[0]; up=False
    for v in d:
        if not up and v>low+7 and v>-16: up=True; b+=1; top=v
        elif up: top=max(top,v); 
        if up and v<top-7: up=False; low=v
        elif not up: low=min(low,v)
    return dict(voice=voice,squeak=squeak,tick=tick,hiss=hiss,bursts=b,f=float(np.median(f[t>.4])) if (t>.4).any() else 0,on=on.mean())
if __name__=='__main__':
    R=[]
    for i,a in seen.items():
        try: x=np.fromfile(f'/tmp/fs/{i}.f32','f4').astype(float)
        except: continue
        W=int(1.15*S)
        for s in range(0,max(1,len(x)-W),int(.2*S)):
            w=x[s:s+W]
            if np.abs(w).max()<.02 or len(w)<W*.6: continue
            j=judge(w)
            if j: R.append((max(j['squeak'],0)+.8*j['tick']-1.5*j['voice']-.9*j['hiss']-.12*max(0,j['bursts']-2),i,s/S,j))
    R.sort(key=lambda r:-r[0]); n={}
    for r in R:
        n[r[1]]=n.get(r[1],0)+1
        if n[r[1]]>2: continue
        j=r[3]; print(f"{r[0]:.2f} {r[1]} @{r[2]:.1f} {seen[r[1]].get('title','')[:38]:38} voice {j['voice']:.2f} squeak {j['squeak']:.2f} tick {j['tick']:.2f} hiss {j['hiss']:.2f} bursts {j['bursts']} f {j['f']:.0f}")
        if sum(min(v,2) for v in n.values())>34: break
