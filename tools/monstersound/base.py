"""Round 4: a held blare from something alive that isn't an animal. No recordings at all: every voice is made here,
one overtone at a time, so it can hold a note like a horn and still never sit still the way a machine does."""
import numpy as np
S=44100
rms=lambda x:np.sqrt((x**2).mean()+1e-15); nrm=lambda x:x/rms(x)
def filt(x,H): m=len(x)+S//4; q=np.fft.rfftfreq(m,1/S); return np.fft.irfft(np.fft.rfft(x,m)*H(q),m)[:len(x)]
hp=lambda x,f,n=2:filt(x,lambda q:1/np.sqrt(1+(f/np.maximum(q,1e-3))**(2*n)))
lp=lambda x,f,n=2:filt(x,lambda q:1/np.sqrt(1+(q/f)**(2*n)))
def env(keys,n,sm=.012):
    k=np.array(keys,float); e=np.interp(np.arange(n)/S,k[:,0],k[:,1]); m=max(1,int(sm*S)); return np.convolve(np.pad(e,(m//2,m-m//2-1),mode='edge'),np.ones(m)/m,'valid')
def wander(n,hz,seed):   # slow drift with rounded corners, never the same twice
    r=np.random.default_rng(seed); u=np.arange(n)/S*hz; i=u.astype(int); f=u-i; f=f*f*(3-2*f); v=r.standard_normal(int(n/S*hz)+3); return v[i]*(1-f)+v[i+1]*f
def voice(n,f0,seed,slope,jit=.006,flut=.004,alive=.35,shift=None,stretch=0.,half=None,top=11000):
    """one throat. f0: its note over time. slope: how fast the overtones fall off (small = blaring). alive: each overtone
    swells and drifts on its own. shift (Hz) / stretch: overtones moved off the whole-number places every horn and every animal
    has them. half: how strongly it splits into every second beat."""
    f=env(f0,n)*np.exp(jit*wander(n,5,seed)+flut*wander(n,23,seed+1)); ph=2*np.pi*np.cumsum(f)/S; s=env(slope,n); r=np.random.default_rng(seed+2)
    sh=2*np.pi*np.cumsum(env(shift,n))/S if shift else 0.; y=np.zeros(n); K=int(top/f.min())
    H=env(half,n,.03) if half else None
    for k in range(1,K+1):
        kk=k*np.sqrt(1+stretch*k*k); fk=f*kk; 
        if fk.min()>top: break
        a=k**(-s)*np.exp(alive*wander(n,3+min(k,12)*.5,seed+10*k))*np.clip((top-fk)/1500,0,1); y+=a*np.cos(ph*kk+sh+r.uniform(0,6.283)*(.35 if k<6 else 1)+alive*1.2*wander(n,4,seed+10*k+5))
        if H is not None and k<40: y+=H*a*np.cos(ph*(kk-.5)+sh+r.uniform(0,6.283)+alive*wander(n,6,seed+10*k+7))
    return nrm(y)
def breath(x,f,seed,lo=700,hi=6500): # air going past, in time with the voice
    r=np.random.default_rng(seed).standard_normal(len(x)); e=lp(np.abs(x),400); return nrm(hp(lp(r,hi),lo)*e/e.max())
def mouth(x,keys):   # what the sound comes out through, opening: [t,[(Hz,width,dB)..],lowpass]
    n=1024;h=128; w=np.hanning(n); q=np.fft.rfftfreq(n,1/S); z=np.pad(x,(n,n)); y=np.zeros(len(z)); W=np.zeros(len(z))
    def H(k): 
        g=np.zeros(len(q)); 
        for f,b,d in k[1]: g+=d/(1+((q-f)/(b/2))**2)
        return g-10*np.log10(1+(q/k[2])**4)
    T=[k[0] for k in keys]; Hs=[H(k) for k in keys]
    for i in range(0,len(z)-n,h):
        t=(i-n/2)/S; j=max(0,min(len(T)-2,int(np.searchsorted(T,t))-1)); a=np.clip((t-T[j])/(T[j+1]-T[j]),0,1); y[i:i+n]+=np.fft.irfft(np.fft.rfft(z[i:i+n]*w)*10**((Hs[j]*(1-a)+Hs[j+1]*a)/20))*w; W[i:i+n]+=w*w
    return (y/np.maximum(W,1e-3))[n:n+len(x)]
def space(x,seed,ms,mix,dark=3000):   # a smear with no repeat in it: a big chest (short) or the building (long)
    m=int(ms/1000*S*5); t=np.arange(m)/S; r=np.random.default_rng(seed).standard_normal(m)*np.exp(-t/(ms/1000))*np.minimum(1,t/.004); r=lp(r,dark,1); r/=np.sqrt((r**2).sum()); L=len(x)+m; return x+mix*np.fft.irfft(np.fft.rfft(x,L)*np.fft.rfft(r,L),L)[:len(x)]
def push(x,d): x=nrm(x)*d; y=np.where(x>0,1.12*x/(1+np.abs(x)**2.4)**(1/2.4),x/(1+np.abs(x)**1.8)**(1/1.8)); return nrm(hp(y,40))
def tips(x,c):   # only the tips held back, nothing squared off
    x=nrm(x); a=np.abs(x); w=int(.004*S); m=a.copy()
    for k in (1,2,4,8,16,32,64): m=np.maximum(m,np.maximum(np.roll(m,k),np.roll(m,-k)))
    return x*np.convolve(np.pad(np.minimum(1,c/np.maximum(m,1e-9)),(w//2,w-w//2-1),mode='edge'),np.ones(w)/w,'valid')
def out(x,shape,c=2.15,low=2,bite=4,swell=1.3,seed=1):   # swell: it's held by breath, so the level leans and strains, dB
    x=filt(hp(x,42,2),lambda q:10**((low/(1+(q/170)**4)+bite/(1+(1400/np.maximum(q,1))**3))/20)); x=tips(x,c); x=x*10**((env(shape,len(x),.008)+swell*wander(len(x),3.2,seed)+.45*swell*wander(len(x),11,seed+1))/20); x=tips(x,c*1.25)
    a=int(.004*S); x[:a]*=np.linspace(0,1,a); b=int(.06*S); x[-b:]*=np.linspace(1,0,b); return x*.94/np.abs(x).max()
D=2.3; n=int(D*S); HOLD=[[0,-3],[.02,1],[.06,2.5],[.2,0],[.6,.5],[1.1,0],[1.55,.8],[1.68,-3],[1.8,-13],[2.0,-24],[2.3,-44]]
def one():
    """ONE THROAT, one huge note: BW-AAAH, held, still climbing a little when it's cut"""
    f=[[0,60],[.03,76],[.075,110],[.13,104],[.5,105],[1.1,109],[1.55,114],[1.7,96],[2.3,60]]
    v=voice(n,f,101,[[0,1.5],[.06,1.1],[.12,.62],[.6,.5],[1.5,.45],[1.8,1.3],[2.3,2]],jit=.017,flut=.011,alive=.5,half=[[0,0],[.25,.1],[.5,.32],[.8,.18],[1.2,.42],[1.6,.3],[2.3,0]])
    u=voice(n,[[t,h*2.005] for t,h in f],131,[[0,1.6],[.12,.8],[1.6,.7],[2.3,2]],jit=.021,flut=.013,alive=.5)
    x=v+.45*u; x=x+.13*breath(x,f,7); x=push(x,1.25)
    x=mouth(space(x,3,18,.45),[[0,[(230,150,9)],500],[.025,[(360,200,9),(680,260,4)],1600],[.075,[(620,260,10),(1040,340,8),(2300,700,6)],6500],[.6,[(700,280,10),(1180,360,9),(2650,800,8)],8000],[1.5,[(780,300,10),(1330,380,9),(2900,800,9)],8500],[1.75,[(420,240,8),(800,300,4)],2200],[2.3,[(250,200,6)],700]])
    return out(space(x,5,260,.32,2200),HOLD,seed=61)
def two():
    """MANY AT ONCE: it opens as one note and tears into four that don't belong together, and holds them there grinding"""
    y=0; sp=[(1.0,1.0,0),(1.0,1.0595,.06),(1.5,1.414,.10),(2.0,2.13,.03),(3.0,2.83,.14)]
    for i,(a,b,late) in enumerate(sp):
        base=207.; f=[[0,base*.6*a],[.03+late*.3,base*.78*a],[.075+late*.3,base*a],[.2+late,base*b*1.015],[.35+late,base*b],[1.0,base*b*(1+.012*(-1)**i)],[1.55,base*b*(1-.02*(-1)**i)],[1.75,base*b*.86],[2.3,base*b*.6]]
        v=voice(n,f,200+37*i,[[0,1.6],[.1,.85],[.4,.62],[1.5,.55],[1.8,1.4],[2.3,2]],jit=.013+.003*i,flut=.010,alive=.55); y=y+[1,.9,.75,.6,.42][i]*v
    x=y+.10*breath(y,0,9)*rms(y); x=push(x,1.15)
    x=mouth(space(x,13,24,.5),[[0,[(260,160,8)],600],[.025,[(450,220,8),(900,300,4)],2000],[.075,[(560,300,8),(1500,420,8),(2700,700,7)],8500],[.7,[(640,300,8),(1650,450,9),(3000,800,8)],9000],[1.55,[(580,300,8),(1500,450,9),(3200,800,8)],9000],[1.8,[(400,260,7)],2400],[2.3,[(260,200,5)],800]])
    return out(space(x,15,320,.38,2800),HOLD,bite=3,seed=71)
def three():
    """NOT FROM HERE: overtones in places no throat or horn puts them, bending while the note holds, with a thin second voice screaming inside"""
    f=[[0,44],[.06,62],[.12,84],[.3,82],[.6,73],[.95,77],[1.5,92],[1.75,74],[2.3,46]]
    v=voice(n,f,301,[[0,1.4],[.12,.6],[1.5,.5],[1.8,1.2],[2.3,2]],jit=.014,flut=.010,alive=.65,shift=[[0,0],[.12,14],[.5,46],[.9,30],[1.5,71],[2.3,15]],stretch=.0007)
    w=voice(n,[[0,250],[.12,408],[.4,455],[.9,392],[1.5,498],[1.8,330],[2.3,200]],331,[[0,2],[.15,1.05],[1.5,.9],[2.3,2]],jit=.022,flut=.016,alive=.6,shift=[[0,0],[.3,55],[1.5,90],[2.3,0]],top=9000)
    t=np.arange(n)/S; p=2*np.pi*np.cumsum(env([[0,8],[.4,10],[1.6,17],[2.3,9]],n)*np.exp(.12*wander(n,4,341)))/S; pulse=1-.5*(.5-.5*np.cos(p))*env([[0,0],[.25,.3],[.7,1],[2.3,1]],n)
    x=(v+.5*w)*pulse; x=x+.12*breath(x,0,11,1500,8000); x=push(x,1.2)
    x=mouth(space(x,23,30,.6,4500),[[0,[(200,140,8)],600],[.06,[(300,180,8),(900,300,4)],1500],[.14,[(470,220,9),(1250,260,10),(2350,420,9)],8000],[.55,[(540,220,9),(1020,240,10),(2750,420,10)],9500],[1.0,[(440,220,9),(1420,260,10),(2200,420,10)],9500],[1.55,[(560,220,9),(1120,240,10),(3000,420,10)],9500],[1.8,[(330,220,8)],2500],[2.3,[(220,200,5)],800]])
    return out(space(x,25,380,.42,3500),HOLD,bite=6,seed=81)
TAKES={'b1-one-note':one,'b2-many':two,'b3-not-from-here':three}
if __name__=='__main__':
    from mach import f0,swing,steady
    def rep(name,x):
        s=x[int(.12*S):int(1.1*S)]; m=int(.1*S); fs=[f0(s[i:i+m],50,300) for i in range(0,len(s)-m,m)]; lev=[20*np.log10(rms(s[i:i+m])) for i in range(0,len(s)-m,m)]
        e=lp(np.abs(s),200); E=np.abs(np.fft.rfft((e-e.mean())*np.hanning(len(e)))); q=np.fft.rfftfreq(len(e),1/S); r=np.sqrt((E[(q>18)&(q<75)]**2).sum())/ (len(e)*e.mean())
        X=np.abs(np.fft.rfft(s*np.hanning(len(s))))**2; q=np.fft.rfftfreq(len(s),1/S); cen=(X*q).sum()/X.sum(); ph=hp(x[:int(.6*S)],450,4)
        k=x[:int(.6*S)]; ee=np.array([rms(k[i:i+441]) for i in range(0,len(k)-441,220)])
        print(f"{name:18s} note clear {np.mean([c for _,c in fs]):.2f} | fall over 1 s {lev[-1]-lev[0]:+5.1f} dB, moves {np.std(lev):.1f} | lines alike {steady(s):.2f} | rattle {r*100:5.2f} | centre {cen:4.0f} Hz | loud after {np.argmax(ee>.8*np.median(ee[20:]))*5:3d} ms | rms {20*np.log10(rms(k)):.1f} phone {20*np.log10(rms(ph)):.1f} | {' '.join(f'{f:.0f}' for f,_ in fs)}")
    L=lambda p:np.fromfile(p,'f4').astype(float)
    rep('take 2',L('/home/claude/scream2/2-beast.f32')); [rep(k,L(f'/home/claude/scream3/{k}.f32')) for k in ('r1-break','r2-throats','r3-torn')]
    for k,f in TAKES.items(): x=f(); x.astype('f4').tofile(k+'.f32'); rep(k,x)
