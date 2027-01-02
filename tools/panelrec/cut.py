# The generator panel's recorded sounds, cut, evened out and packed into src/game/panelClips.js. Run it in a folder whose src/ holds the
# recordings (tools/doorrec/get.sh <numbers>): python3 cut.py        All from freesound.org, released under CC0
import sys,os;sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'../doorrec'))
import numpy as np,subprocess,base64
from scipy.signal import butter,sosfilt
from seg import load,desc
S=32000
flt=lambda x,k,f,n=2:sosfilt(butter(n,f,k,fs=S,output='sos'),x)
def cut(f,a,b,sp=1,out=.1,att=.002):
  x=load(f'src/{f}.mp3')[int(a*S):int(b*S)].astype(float).copy()
  if sp!=1:x=np.interp(np.arange(0,len(x)-1,sp),np.arange(len(x)),x)
  k=max(1,int(att*S));x[:k]*=np.linspace(0,1,k);k=int(out*S);x[-k:]*=np.cos(np.linspace(0,np.pi/2,k))**2;return x
def mix(*p): # (at, gain, sound)
  o=np.zeros(max(int(a*S)+len(x) for a,g,x in p))
  for a,g,x in p:o[int(a*S):int(a*S)+len(x)]+=g*x
  return o
n1=lambda x:x/abs(x).max()
def level(x,rms,pk): # the loudest 50 ms at rms, peaks rounded off under pk
  w=int(.05*S);r=lambda y:max(np.sqrt((y[i:i+w]**2).mean()) for i in range(0,max(1,len(y)-w),w//4))
  for _ in range(4):x=x*rms/r(x);x=np.where(abs(x)<pk*.6,x,np.sign(x)*(pk*.6+pk*.4*np.tanh((abs(x)-pk*.6)/(pk*.4))))
  return x
C={}
# a large breaker's lever thrown: the spring taking up, then the slam, LEAD after the start (audio.js finds it). Slowed a
# little for its size, a small breaker's contacts on the front of it for the crack, and a big switch's low knock under it
LEAD=.07
a=n1(cut('131599',.255,.76,.88,.16));k0=int(np.argmax(abs(a)>.35));a=a[max(0,k0-int(LEAD*S)):]
C['brkOn']=level(flt(mix((0,1,a),(LEAD-.003,.5,n1(cut('130154',.049,.2,.92,.08))),(LEAD,.55,n1(cut('874828',1.178,1.3,.8,.06)))),'highpass',45),.3,.97)
# thrown off by itself: a kill switch's big double bang
C['brkTrip']=level(flt(n1(cut('377203',.748,1.16,.9,.15)),'highpass',45),.27,.95)
# let go of too soon: the lever dropping back on its stop
C['brkBack']=level(flt(flt(mix((0,1,n1(cut('874828',1.176,1.3,.86,.06))),(.004,.35,n1(cut('131599',.318,.6,.8,.15)))),'lowpass',3800),'highpass',50),.2,.9)
# its spring loading under your hand: dull small knocks
for i,(u,v) in enumerate([(.045,.13),(.945,1.05),(3.665,3.8)]):C[f'brkLoad{i+1}']=level(flt(cut('877302',u,v,.72,.05),'lowpass',5000),.12,.6)
# the arc as the contacts meet
C['brkArc']=level(flt(cut('385993',10.67,11.05,1,.2),'highpass',300),.09,.5)
# the relief valve letting go
x=flt(cut('457294',.0,1.55,.9,1.1,.006),'lowpass',7500);C['vent']=level(x,.13,.5)
os.makedirs('out',exist_ok=True);o=[];tot=0
for n,x in C.items():
  x=np.r_[x,np.zeros(200)];x.astype(np.float32).tofile(f'out/{n}.f32')
  subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(S),'-ac','1','-i',f'out/{n}.f32','-codec:a','libmp3lame','-b:a','64k','-write_xing','0','-map_metadata','-1','-id3v2_version','0',f'out/{n}.mp3'],check=True)
  b=open(f'out/{n}.mp3','rb').read();tot+=len(b);o.append(f"  {n}: 'data:audio/mpeg;base64,{base64.b64encode(b).decode()}',\n");l,m,h,c=desc(x)
  print(f'{n:9}{len(x)/S:.2f}s pk {abs(x).max():.2f} at {np.argmax(abs(x))/S*1000:.0f}ms <250 {l:.0f}% mid {m:.0f}% >2k {h:.0f}% c{c:.0f} {len(b)}b')
print(tot)
open('panelClips.js','w').write('''// The generator's panel, recorded: its breaker and its relief valve. From freesound.org, all released under CC0 (public domain, no credit
// required), by number: 130154, 131599, 377203, 385993, 457294, 874828, 877302. Cut and packed by tools/panelrec/cut.py.
// brkOn starts with its spring taking up, so the blow comes a little way in
export const PANEL_CLIPS = {
'''+''.join(o)+'};\n')
