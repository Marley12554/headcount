"""Everything the thing in the building is heard as, made here from nothing (no recordings). One family with the kill's blare."""
import numpy as np, sys, subprocess, os
from base import *
from base import filt as _f
TAU=2*np.pi
def T(n): return np.arange(n)/S
def rng(s): return np.random.default_rng(s)
def noise(n,s): return rng(s).standard_normal(n)
def bp(x,lo,hi,n=2): return hp(lp(x,hi,n),lo,n)
def nb(n,seed,lo,hi): return nrm(bp(noise(n,seed),lo,hi)) # a band of noise, as loud as any other
def fade(x,a=.003,b=.05):
    x=x.copy(); i=int(a*S); j=int(b*S); x[:i]*=np.linspace(0,1,i)[:,None] if x.ndim>1 else np.linspace(0,1,i); w=np.linspace(1,0,j); x[-j:]*=w[:,None] if x.ndim>1 else w; return x
def peak(x,p=.9): return x*p/np.abs(x).max()
def dbenv(keys,n,sm=.01): return 10**(env(keys,n,sm)/20)
def drop(n,f0,f1,t,dec,drive=1.): # a weight coming down: a falling low note, pushed till it has overtones a small speaker can play
    t_=T(n); f=f1+(f0-f1)*np.exp(-t_/t); x=np.sin(TAU*np.cumsum(f)/S)*np.exp(-t_/dec)*np.minimum(1,t_/.002); return np.tanh(x*drive)/np.tanh(drive)
def rough(n,hz,depth,seed): # the rasp that makes a sound alarming: fast uneven beating
    p=TAU*np.cumsum(hz*np.exp(.18*wander(n,7,seed)))/S; return 1-depth*(.5-.5*np.cos(p))
def grains(n,rate,seed,dur=.004,lo=300,hi=1800): # a throat's rattle: separate wet clicks, unevenly spaced. rate: over time
    r=rng(seed); y=np.zeros(n); t=0.; R=env(rate,n)
    while True:
        k=int(t*S)
        if k>=n: break
        t+=1/max(R[k],.5)*r.uniform(.65,1.4)
        if R[k]<1: continue
        m=int(r.uniform(.6,1.8)*dur*S)*6; g=r.standard_normal(m)*np.exp(-np.arange(m)/(m/6)); e=min(n,k+m); y[k:e]+=g[:e-k]*r.uniform(.35,1)
    return bp(y,lo,hi)
def comb(parts): return sum(parts)

# ---------- voices ----------
def spot():
    n=int(2.1*S); y=0; hold=[[0,-2],[.02,2],[.1,3],[.5,1],[.95,.5],[1.2,-4],[1.6,-14],[2.1,-40]]
    for i,(a,b,late) in enumerate([(1.,1.,0),(1.,1.0595,.05),(1.5,1.414,.08),(.5,.5,0),(2.,2.13,.03)]):
        B=392.; f=[[0,B*.3*a],[.03,B*.55*a],[.09+late*.4,B*.9*a],[.2+late,B*b*1.04],[.45,B*b],[.9,B*b*(1.05+.02*(-1)**i)],[1.15,B*b*.8],[1.55,B*b*.45],[2.1,B*b*.3]]
        y=y+[1,.85,.7,.8,.45][i]*voice(n,f,900+41*i,[[0,1.3],[.05,.6],[.4,.5],[1.1,.8],[1.6,1.6],[2.1,2]],jit=.02,flut=.018,alive=.6)
    y=y*rough(n,74,.55,5); x=y+.22*breath(y,0,19,1200,8000)*rms(y); x=push(x,1.5)
    x=mouth(space(x,33,20,.4,5000),[[0,[(420,200,8)],1500],[.04,[(760,300,9),(1500,400,6)],5000],[.12,[(900,320,9),(1900,480,9),(3100,800,8)],9500],[.9,[(820,320,9),(2100,480,10),(3300,800,8)],9000],[1.4,[(500,260,8),(1200,400,6)],3500],[2.1,[(320,200,6)],1200]])
    return out(space(x,35,420,.34,3000),hold,low=2,bite=5,swell=1.,seed=91)
def call(k): # while it runs you down: short, thrown out on a breath
    D=[.62,.8,.55][k]; n=int((D+.25)*S); B=[277.,233.,311.][k]; y=0
    for i,b in enumerate([1,1.0595,1.45,.5]):
        f=[[0,B*.5*b],[.04,B*.95*b],[.1,B*b*1.06],[D*.6,B*b*[1.12,.9,1.2][k]],[D,B*b*.6],[D+.25,B*b*.4]]
        y=y+[1,.8,.6,.8][i]*voice(n,f,1200+100*k+17*i,[[0,1.4],[.06,.7],[D*.7,.7],[D,1.6],[D+.25,2]],jit=.025,flut=.02,alive=.6)
    y*=rough(n,[62,51,80][k],.6,40+k); x=push(y+.2*breath(y,0,60+k)*rms(y),1.4)
    x=mouth(space(x,70+k,16,.4),[[0,[(400,200,8)],1500],[.06,[(720,300,9),(1500,450,8),(2800,800,6)],7500],[D*.7,[(640,280,8),(1700,450,8)],7000],[D,[(420,220,7)],2000],[D+.25,[(300,200,6)],1000]])
    return out(space(x,75+k,240,.25,2500),[[0,-2],[.03,1],[D*.65,0],[D,-12],[D+.25,-40]],bite=4,seed=95+k)
def lost(): # you're gone. It lets the breath out, and the note in it sinks apart
    n=int(2.4*S); y=0
    for i,b in enumerate([1,1.06,.5]):
        f=[[0,96*b],[.2,128*b],[.7,118*b],[1.5,(82-6*i)*b],[2.4,(52-5*i)*b]]
        y=y+[1,.7,.8][i]*voice(n,f,1500+13*i,[[0,1.6],[.3,.95],[1.4,1.25],[2.4,1.9]],jit=.02,flut=.012,alive=.6,top=6000)
    x=y*rough(n,29,.7,51)+.35*grains(n,[[0,0],[.5,12],[1.5,30],[2.2,9],[2.4,0]],52)/.2*0; x=x+.35*breath(y,0,53,400,4000)*rms(y); x=push(x,1.2)
    x=mouth(space(x,54,30,.5),[[0,[(300,160,8)],900],[.3,[(520,240,9),(1100,320,7)],3500],[1.4,[(380,200,9),(900,300,6)],2200],[2.4,[(260,160,7)],800]])
    return out(space(x,55,380,.3,1800),[[0,-14],[.25,0],[.9,0],[1.7,-7],[2.4,-40]],low=3,bite=1,seed=56)
def moan(k): # looking for you: low, turning up at the end like a question it already knows the answer to
    D=[1.7,2.1][k]; n=int(D*S); B=[73.,61.][k]; y=0
    for i,b in enumerate([1,1.07]):
        f=[[0,B*b*.9],[D*.35,B*b],[D*.7,B*b*(1.03+.04*i)],[D*.88,B*b*(1.34+.1*i)],[D,B*b*1.42]]
        y=y+[1,.65][i]*voice(n,f,1700+50*k+9*i,[[0,1.8],[D*.4,1.15],[D*.9,1.05],[D,1.8]],jit=.016,flut=.01,alive=.6,top=4500,half=[[0,.2],[D*.6,.5],[D,.1]])
    y*=rough(n,[23,19][k],.8,171+k); x=push(y+.3*breath(y,0,180+k,500,3500)*rms(y),1.1)
    x=mouth(space(x,182+k,34,.5),[[0,[(260,150,8)],700],[D*.4,[(430,200,10),(980,300,7)],2400],[D*.9,[(560,240,10),(1300,320,9)],3600],[D,[(400,220,8)],1500]])
    return out(space(x,185+k,300,.25,1800),[[0,-22],[D*.3,-1],[D*.8,0],[D*.95,-6],[D,-36]],low=3,bite=1.5,seed=187+k)
def rattle(k): # its throat, working: separate wet knocks, close together and then not
    D=[1.3,1.9,1.0][k]; n=int(D*S); r=[[[0,34],[D*.4,17],[D*.8,9],[D,0]],[[0,8],[D*.5,26],[D*.75,44],[D,0]],[[0,22],[D*.7,13],[D,0]]][k]
    a=grains(n,r,200+k,.005,220,1500); b=grains(n,r,200+k,.0022,1400,4200); e=lp(np.abs(a),60)
    low=voice(n,[[0,58],[D,49]],210+k,[[0,1.4],[D,1.7]],jit=.03,flut=.02,alive=.6,top=2500)*e/e.max()
    x=nrm(a)+.28*nrm(b)+.55*nrm(low)
    x=mouth(x,[[0,[(380,160,11),(1150,260,8)],4200],[D*.6,[(300,140,11),(1420,260,9)],3800],[D,[(420,180,10),(980,260,7)],3000]])
    return peak(fade(tips(space(x,220+k,90,.2,2500),4.),.004,.12),.85)
def air(k,inn): # breath through too much throat: slow, wet, with a note under it that isn't quite there
    D=([1.15,1.4,1.0] if inn else [1.5,1.9,1.25])[k]; n=int(D*S); s=(300 if inn else 340)+10*k
    sh=[[0,-34],[.12*D,-13],[.55*D,-2],[.82*D,0],[.93*D,-14],[D,-46]] if inn else [[0,-30],[.08*D,-5],[.2*D,0],[.5*D,-5],[.8*D,-15],[D,-46]]
    q=noise(n,s)*(1+.35*wander(n,28,s+1)); w=grains(n,[[0,6],[D*.5,22 if inn else 30],[D,5]],s+2,.004,500,2600)
    v=voice(n,[[0,64 if inn else 78],[D*.5,74 if inn else 66],[D,82 if inn else 52]],s+3,[[0,1.9],[D*.5,1.35],[D,1.9]],jit=.03,flut=.02,alive=.7,top=3000)*rough(n,27,.8,s+4)
    x=nrm(bp(q,250,6000))+.38*nrm(w)+(.42 if inn else .75)*v
    x=mouth(x,[[0,[(500,240,8),(1500,500,5)],3500],[D*.5,[(760,300,10),(2050,600,8)],5200],[D,[(980,340,9),(2600,700,8)],5600]] if inn else [[0,[(820,320,9),(1900,600,7)],5200],[D*.35,[(560,260,10),(1350,450,7)],3600],[D,[(340,200,9),(900,400,4)],1700]])
    return peak(fade(tips(hp(x,95,3)*dbenv(sh,n,.03),3.2),.01,.08),.8)
def far(k): # somewhere else in the building. Long, held, and nothing you know makes it
    D=[4.2,3.6,5.0,3.0][k]; n=int(D*S); B=[116.5,98.,87.3,138.6][k]; y=0; g=[[1,1.06,1.5],[1,.945,1.414],[1,1.03,2.1],[1,1.19,.5]][k]
    for i,b in enumerate(g):
        f=[[0,B*b*.8],[.5,B*b],[D*.55,B*b*(1+.02*(-1)**i)],[D*.8,B*b*[.84,1.12,.7,.9][k]],[D,B*b*[.6,1.0,.5,.7][k]]]
        y=y+[1,.7,.45][i]*voice(n,f,400+60*k+11*i,[[0,2.2],[.6,1.05],[D*.7,1.15],[D,2.2]],jit=.014,flut=.008,alive=.7,top=5000,shift=[[0,0],[D*.4,[6,11,19,4][k]],[D,0]])
    x=push(y+.12*breath(y,0,470+k)*rms(y),1.05)
    x=mouth(space(x,480+k,40,.5),[[0,[(300,160,8)],700],[.8,[(520,220,10),(1080,300,8)],3200],[D*.6,[(430,200,10),(1350,300,8)],2800],[D,[(280,160,8)],700]])
    return out(space(x,490+k,900,.55,2200),[[0,-30],[.5,-3],[D*.4,0],[D*.7,-3],[D,-40]],low=1,bite=2,seed=495+k)

# ---------- the hit when it sees you, and drums ----------
def st(l,r): return np.stack([l,r],1)
def sting():
    n=int(3.0*S); t=T(n); L=0;R=0
    for i,(f,p) in enumerate([(73.4,.5),(77.8,.3),(110,.7),(116.5,.4),(155.6,.2),(164.8,.8),(233.1,.35),(246.9,.65),(370,.15),(392,.85)]):
        v=voice(n,[[0,f*.94],[.05,f*1.01],[.5,f],[3,f*(1-.03*(i%2))]],2000+31*i,[[0,.75],[.15,.6],[1.2,1.2],[3,2]],jit=.006,flut=.004,alive=.4,top=9000)*[1,.9,.9,.8,.75,.7,.6,.55,.4,.35][i]; L=L+v*(1-p);R=R+v*p
    e=dbenv([[0,-1],[.03,1],[.18,-3],[.7,-5],[1.6,-14],[3,-50]],n); hit=drop(n,150,38,.05,.34,2.5)*2.6+drop(n,430,170,.03,.09,1.5)*1.3
    crack=lp(noise(n,2100),6500)*np.exp(-t/.018)*1.5+nb(n,2101,160,1100)*np.exp(-t/.09)*1.3
    q=[]
    for ch,s in ((L,1),(R,2)): x=push(nrm(ch)*e+.0,1.); x=x*1.0+hit+crack*(1 if s==1 else .9); q.append(space(x,2200+s,480,.35,2600)[:n])
    x=st(*q); x=np.tanh(x/np.sqrt((x**2).mean())*.42); return peak(fade(x,.0005,.3),.95)
def drum(k):
    n=int([.95,.5,.8][k]*S); t=T(n)
    if k==0: x=drop(n,150,46,.05,.2,3.)*1.0+nb(n,2300,110,460)*np.exp(-t/.075)*.75+nb(n,2301,450,1900)*np.exp(-t/.016)*.6
    elif k==1: x=drop(n,230,104,.03,.07,2.)*.8+nb(n,2310,180,900)*np.exp(-t/.035)*.7+nb(n,2311,900,3200)*np.exp(-t/.007)*.5
    else: x=nb(n,2320,130,700)*np.exp(-t/.10)*.7+nb(n,2321,600,1900)*np.minimum(1,t/.05)*np.exp(-t/.14)*.3+drop(n,105,42,.06,.26,3.)*.8
    x=space(x,2330+k,[260,120,420][k],.3,1800)[:n]; return peak(fade(np.tanh(nrm(x)*.55),.0005,.06),.95)

# ---------- beds that go round ----------
def pw(n,hz,seed): # wander, but it comes back to where it started
    m=max(3,int(round(n/S*hz))); v=rng(seed).standard_normal(m); u=np.arange(n)*m/n; i=u.astype(int); f=u-i; f=f*f*(3-2*f); return v[i%m]*(1-f)+v[(i+1)%m]*f
def wrapspace(x,seed,ms,mix,dark): # echo of the whole loop, laid round
    n=len(x); m=int(ms/1000*S*5); t=np.arange(m)/S; r=noise(m,seed)*np.exp(-t/(ms/1000)); r=lp(r,dark,1); r/=np.sqrt((r**2).sum()); h=np.zeros(n); np.add.at(h,np.arange(m)%n,r); return x+mix*np.fft.irfft(np.fft.rfft(x)*np.fft.rfft(h),n)
def cfilt(x,H): q=np.fft.rfftfreq(len(x),1/S); return np.fft.irfft(np.fft.rfft(x)*H(q),len(x))
def chase(): # 12 s: a chord that never stops climbing, sawing at you in quick strokes
    D=12.; n=int(D*S); u=np.arange(n)/n; out_=[]
    for ch in (0,1):
        y=np.zeros(n)
        for j,det in enumerate([1,1.0595,1.4983*1.03]):
            for o in range(7): # octaves, sliding up one over the loop, fading in at the bottom and out at the top
                pos=o+u; f=38.*det*2**pos; f=f*np.exp(.004*pw(n,4,3000+j*10+ch)); a=np.exp(-((pos-3.1)/1.55)**2); ph=TAU*np.cumsum(f)/S; ph=ph+u*(TAU*np.round(ph[-1]/TAU)-ph[-1])
                for h in range(1,9): y+=a*[1,.8,.6][j]*h**-.9*np.where(f*h<7500,1,0)*np.sin(ph*h+j+ch*1.3*h)*(1+.4*pw(n,5+h,3100+o*20+h+j*7+ch*500))
        beat=(u*D*150/60*2)%1; saw=.34+.66*np.exp(-beat*2.6)*(1-np.exp(-beat*40)); acc=np.where(((u*D*150/60*2).astype(int)%8)==np.array(0),1.25,1.); x=nrm(y)*saw*acc
        x=np.tanh(x*.9); x=cfilt(x,lambda q:1/np.sqrt(1+(70/np.maximum(q,1e-3))**4)/np.sqrt(1+(q/5200)**4)*10**((4/(1+((q-1100)/500)**2)-4/(1+((q-250)/120)**2))/20)); out_.append(wrapspace(x,3300+ch,240,.35,2600))
    return st(*out_)
def near(): # 8 s: high, thin, shaking. In as it closes on you
    D=8.; n=int(D*S); u=np.arange(n)/n; o=[]
    for ch in (0,1):
        y=np.zeros(n)
        for j,f0 in enumerate([622.3,659.3,932.3,987.8,1318.5,1396.9,1864.7]):
            c=np.round(f0*D)/D; w=pw(n,6.3,3400+j+ch*50); ph=TAU*c*u*D+.9*pw(n,9,3450+j+ch*50)*2.2; tr=.55+.45*np.cos(TAU*np.round((11+j*.7)*D)*u+j*1.7+ch)
            y+=[1,1,.8,.8,.55,.55,.35][j]*(np.sin(ph)+.5*np.sin(2*ph+1)+.33*np.sin(3*ph+2)+.2*np.sin(4*ph))*tr*(1+.35*w)
        h=noise(n,3500+ch); y=nrm(y)+.22*nrm(cfilt(h,lambda q:np.exp(-((np.log2(np.maximum(q,1)/3000))/.7)**2)))*(.5+.5*np.cos(TAU*np.round(12*D)*u))
        o.append(wrapspace(cfilt(y,lambda q:1/np.sqrt(1+(q/6500)**4)/np.sqrt(1+(450/np.maximum(q,1e-3))**4)),3550+ch,300,.4,3500))
    return st(*o)
def search(): # 20 s: it's in here somewhere. Mostly not much: a floor that hums wrong, and now and then something drawn across metal, far off
    D=20.; n=int(D*S); u=np.arange(n)/n; o=[]; r=rng(3600)
    ev=[(r.uniform(0,1),r.uniform(2.6,5.),r.choice([196.,207.7,277.2,311.1,415.3]),r.uniform(.2,.8),r.uniform(.4,1)) for _ in range(6)]
    for ch in (0,1):
        y=np.zeros(n)
        for j,(f,a) in enumerate([(55.,1.),(58.3,.75),(110.,.5),(116.7,.45),(164.8,.3),(174.6,.22),(233.,.16)]):
            c=np.round(f*D)/D; y+=a*np.sin(TAU*c*u*D+j+ch*.8+1.2*pw(n,.5,3610+j+ch*30))*(.6+.4*np.cos(TAU*(1+j%3)*u+j*1.1))
        y=nrm(np.tanh(nrm(y)*.8))*.5
        for i,(at,d,f,p,a) in enumerate(ev):
            m=int(d*S); k=np.arange(m)/m; e=np.sin(np.pi*k)**1.6; x=np.zeros(m)
            for h,rt in enumerate([1,1.483,2.09,2.756,3.61,4.42]): x+=np.sin(TAU*np.cumsum(f*rt*(1-.05*k*k)*np.exp(.006*wander(m,9,3700+i*9+h)))/S+h)*[1,.7,.6,.4,.3,.2][h]*(1+.6*wander(m,13,3750+i*9+h))
            np.add.at(y,(int(at*n)+np.arange(m))%n,x*e*a*.28*(p if ch else 1-p)*1.6)
        b=noise(n,3800+ch); b=cfilt(b,lambda q:np.exp(-((np.log2(np.maximum(q,1)/420))/.9)**2)); y+=nrm(b)*.16*(.5-.5*np.cos(TAU*4*u))
        o.append(wrapspace(cfilt(y,lambda q:1/np.sqrt(1+(40/np.maximum(q,1e-3))**4)/np.sqrt(1+(q/4200)**4)),3900+ch,700,.5,2000))
    return st(*o)
def wrench(k): # thin steel torn open with one pull
    n=int([1.1,.9][k]*S); t=T(n); y=0
    for i,f in enumerate([172,263,391,540,777,1130,1610]): y=y+np.sin(TAU*f*t*(1+.004*np.sin(9*t+i))+i)*np.exp(-t/(.07+.05/(1+i)))*[1,.9,.8,.6,.4,.25,.15][i]
    sl=grains(n,[[0,0],[.05,70],[.3,140],[.42,30],[n/S,0]],2400+k,.006,350,2600)
    x=nrm(y)*.55+nrm(sl)*1.1*dbenv([[0,-6],[.25,0],[.5,-14],[n/S,-40]],n)+drop(n,190,70,.04,.10,2.5)*1.1+nb(n,2410+k,250,3500)*np.exp(-t/.04)*1.3
    return peak(fade(np.tanh(nrm(space(x,2420+k,180,.3,2600)[:n])*.6),.0005,.08),.95)

def cards(k): # a fistful of plastic badges swinging into each other and into it: dry, flat slaps, no ring in them
    n=int(.5*S); r=rng(2500+k); y=np.zeros(n); t=0.; m_=[5,7,4,9][k]
    for i in range(m_):
        at=int(t*S); t+=r.exponential(.028)+.006; m=int(.03*S); q=np.arange(m)/S; f=r.uniform(1300,2700)
        g=nb(m,2510+k*20+i,f*.6,f*1.5)*np.exp(-q/r.uniform(.0016,.0034))*np.minimum(1,q/.0004)+.7*nb(m,2700+k*20+i,300,900)*np.exp(-q/.006); e=min(n,at+m); y[at:e]+=g[:e-at]*r.uniform(.3,1)*(1-.5*i/m_)
    y=nrm(y)*.4+nb(n,2600+k,900,4200)*dbenv([[0,-26],[.04,-17],[.22,-24],[.5,-50]],n)*.4
    return peak(fade(space(y,2650+k,50,.12,3500)[:n],.0005,.08),.8)
def drag(k): # the bad foot, hauled along behind
    D=[.62,.8,.5][k]; n=int(D*S); g=grains(n,[[0,30],[D*.5,95],[D,20]],2800+k,.005,240,1500)
    x=nb(n,2810+k,180,900)*.8*(1+.5*wander(n,17,2820+k))+nb(n,2830+k,900,3000)*.3*(1+.6*wander(n,26,2840+k))+nrm(g)*.7
    return peak(fade(x*dbenv([[0,-20],[.08,-4],[D*.7,0],[D*.92,-6],[D,-30]],n),.01,.05),.8)
def sniff(k): # smelling for you: short pulls of air, one on another, then a long one
    D=[1.7,1.35][k]; n=int(D*S); keys=[[0,-40]]; at=.03; r=rng(2900+k)
    for i in range([3,2][k]): d=r.uniform(.12,.17); keys+=[[at,-30],[at+.03,-5],[at+d*.7,-1],[at+d,-24]]; at+=d+r.uniform(.05,.1)
    keys+=[[at,-30],[at+.15,-7],[D-.2,0],[D-.06,-9],[D,-46]]
    x=nb(n,2910+k,700,6500)*(1+.3*wander(n,31,2920+k))+.35*nrm(grains(n,[[0,14],[D,34]],2930+k,.003,600,3000))
    x=mouth(x,[[0,[(900,260,9),(2300,500,9)],5500],[D,[(1250,300,10),(3100,700,9)],7000]])
    return peak(fade(tips(hp(x,150,3)*dbenv(keys,n,.012),3.2),.004,.06),.8)
def slam(k): # its weight into a door: the leaf, the frame, everything on the wall
    n=int([.9,1.1,1.5][k]*S); t=T(n)
    x=drop(n,170,58,.04,.13,3.)*1.0+nb(n,2950+k,140,620)*np.exp(-t/.07)*1.0+nb(n,2960+k,700,3200)*np.exp(-t/.012)*.8
    r=rng(2970+k)
    for i in range([3,4,9][k]): # the latch and the frame jumping (the last one: it gives)
        at=int(r.uniform(.03,[.16,.2,.55][k])*S); m=n-at; q=np.arange(m)/S; x[at:]+=nb(m,2980+k*20+i,350,2400)*np.exp(-q/r.uniform(.008,.03))*r.uniform(.2,.6)
    if k==2: x+=nrm(grains(n,[[0,0],[.02,160],[.25,60],[.8,0]],2999,.004,400,3000))*dbenv([[0,-4],[.4,-10],[1.5,-50]],n)*.9
    x=space(x,3000+k,260,.35,2200)[:n]; return peak(fade(np.tanh(nrm(x)*.5),.0005,.1),.95)
ONE={'spot':(spot,80),'sting':(sting,96),'lost':(lost,56)}
for k in range(3): ONE[f'call{k}']=(lambda k=k:call(k),64); ONE[f'rattle{k}']=(lambda k=k:rattle(k),56); ONE[f'in{k}']=(lambda k=k:air(k,True),48); ONE[f'out{k}']=(lambda k=k:air(k,False),48); ONE[f'drum{k}']=(lambda k=k:drum(k),56)
for k in range(2): ONE[f'moan{k}']=(lambda k=k:moan(k),48); ONE[f'wrench{k}']=(lambda k=k:wrench(k),64)
for k in range(4): ONE[f'far{k}']=(lambda k=k:far(k),40)
for k in range(4): ONE[f'cards{k}']=(lambda k=k:cards(k),64)
for k in range(3): ONE[f'drag{k}']=(lambda k=k:drag(k),48); ONE[f'slam{k}']=(lambda k=k:slam(k),64)
for k in range(2): ONE[f'sniff{k}']=(lambda k=k:sniff(k),56)
LOOP={'chase':(chase,80),'near':(near,72),'search':(search,48)}
if __name__=='__main__':
    os.makedirs('out',exist_ok=True); want=sys.argv[1:]
    for k,(f,br) in {**ONE,**LOOP}.items():
        if want and k not in want: continue
        x=f(); 
        if k in LOOP: x=peak(np.tanh(x/np.sqrt((x**2).mean())*.5),.9); L=len(x); x=np.concatenate([x,x[:int(.5*S)]]) # (half a second over, so it can go round wherever a decoder starts it)
        ch=1 if x.ndim==1 else 2; x.astype('f4').tofile(f'out/{k}.f32')
        sr=['-ar','32000'] if br<=56 else []
        subprocess.run(['ffmpeg','-y','-v','error','-f','f32le','-ar',str(S),'-ac',str(ch),'-i',f'out/{k}.f32',*sr,'-c:a','libmp3lame','-b:a',f'{br}k',f'out/{k}.mp3'],check=True)
        m=x if ch==1 else x.mean(1); X=np.abs(np.fft.rfft(m*np.hanning(len(m))))**2; q=np.fft.rfftfreq(len(m),1/S); E=X.sum(); p=lambda a,b:round(100*X[(q>=a)&(q<b)].sum()/E)
        print(f"{k:8s} {len(m)/S:5.2f}s {os.path.getsize(f'out/{k}.mp3')//1024:4d}K peak {np.abs(x).max():.2f} rms {20*np.log10(rms(x)):6.1f} | <90 {p(0,90)} 90-300 {p(90,300)} 300-1k {p(300,1000)} 1-4k {p(1000,4000)} >4k {p(4000,2e4)} | cen {(X*q).sum()/E:.0f}",flush=True)
