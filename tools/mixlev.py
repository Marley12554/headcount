"""What's in a recording from tools/mixrec.mjs: second by second, how loud, how loud to a phone (nothing under 300 Hz), peaks, left and right.
usage: python3 tools/mixlev.py scene [scene...] [step=1]"""
import numpy as np, sys
S=44100; step=1.; names=[]
for a in sys.argv[1:]:
    if a.startswith('step='): step=float(a[5:])
    else: names.append(a)
db=lambda v:20*np.log10(v+1e-9)
for k in names:
    x=np.fromfile(f'/tmp/mix-{k}.f32','f4').reshape(-1,2).astype(float); n=len(x); q=np.fft.rfftfreq(n,1/S); H=1/np.sqrt(1+(300/np.maximum(q,1e-3))**8); ph=np.stack([np.fft.irfft(np.fft.rfft(x[:,c])*H,n) for c in (0,1)],1)
    w=int(.05*S); w4=int(.4*S)
    print(f'{k}: peak {np.abs(x).max():.3f}, at the limit {100*(np.abs(x)>.955).mean():.3f}% of the time, whole {db(np.sqrt((x**2).mean())):.1f} dB')
    for i in range(0,n-int(step*S)+1,int(step*S)):
        s=x[i:i+int(step*S)]; p=ph[i:i+int(step*S)]; lo=lambda y,m:max(db(np.sqrt((y[j:j+m]**2).mean())) for j in range(0,max(1,len(y)-m),m//2)); qu=np.percentile([db(np.sqrt((s[j:j+w]**2).mean())) for j in range(0,len(s)-w,w)],20)
        print(f'  {i/S:5.1f}s  loudest 50ms {lo(s,w):6.1f}  over .4s {lo(s,min(w4,len(s)//2)):6.1f}  phone {lo(p,w):6.1f}  between {qu:6.1f}  L-R {db(np.sqrt((s[:,0]**2).mean()))-db(np.sqrt((s[:,1]**2).mean())):5.1f}')
