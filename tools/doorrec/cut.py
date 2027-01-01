import numpy as np,subprocess,base64,json,sys,os
from scipy.signal import butter,sosfilt,sosfiltfilt
from seg import load,desc,db
S=32000
# name: file, from, to, (shelf: how much of what's over 2 kHz is kept), speed
C={
 'fireO1':('475312',.06,.52,.7,1),'fireO2':('453969',.42,.9,.4,1),'fireO3':('557348',1.04,1.42,.5,1),'fireO4':('473797',.43,.9,.35,.94),
 'steelO1':('637479',.05,.55,.3,1),'steelO2':('406639',1.28,1.5,.45,.92),'steelO3':('473797',1.8,2.15,.4,1),
 'heavyS1':('557348',6.83,7.3,.55,.96),'heavyS2':('637479',2.1,2.58,.35,.92),'heavyS3':('402375',.265,.72,1,.95),'heavyS4':('385192',2.37,2.75,.25,.9),'heavyS5':('453960',2.93,3.5,.5,.84),
 'woodO1':('627768',1.04,1.38,.5,1),'woodO2':('627769',1.12,1.45,.5,1),'woodO3':('627768',7.5,7.9,.5,1),'woodO4':('718872',1.8,2.05,.4,.95),
 'woodS1':('627768',4.48,4.85,.6,1),'woodS2':('627769',9.93,10.35,.7,1),'woodS3':('627768',10.33,10.72,.6,1),'woodS4':('873019',.275,.66,.3,1),'woodS5':('453960',.42,.86,.6,1.05),
 'execS1':('453960',6.56,7.1,.45,.95),'execS2':('453960',2.93,3.5,.45,1),
 'glassO1':('125529',.2,.48,.6,1),'glassO2':('125529',10.44,10.78,.6,1),
 'glassS1':('736558',1.12,1.55,.6,1),'glassS2':('736558',3.42,3.8,.5,1),'glassS3':('736558',5.24,5.6,.6,1),
 'gateO1':('718872',4.16,4.34,.25,1.05),'gateS1':('537737',.41,.72,1,1.15),'gateS2':('718872',5.48,5.8,.7,1.1)}
hp=butter(2,55,'high',fs=S,output='sos');lo=butter(2,2000,'low',fs=S,output='sos');top=butter(2,7500,'low',fs=S,output='sos')
bs=butter(1,230,'low',fs=S,output='sos')
cache={};out={};os.makedirs('out',exist_ok=True);tot=0
for n,(f,a,b,keep,sp) in C.items():
  if f not in cache:cache[f]=load(f'src/{f}.mp3')
  x=cache[f][int(a*S):int(b*S)].astype(float).copy()
  if sp!=1:x=np.interp(np.arange(0,len(x)-1,sp),np.arange(len(x)),x)
  x=sosfiltfilt(hp,np.pad(x,(0,0)));l=sosfiltfilt(lo,x);x=sosfiltfilt(top,l+(x-l)*keep)
  for _ in range(3): # (a phone plays little under 250: no clip is more than about two thirds that)
    if desc(x)[0]>66: u=sosfiltfilt(bs,x);x=x-u*.35
  k=int(.003*S);x[:k]*=np.linspace(0,1,k);k=int(.13*S);x[-k:]*=np.cos(np.linspace(0,np.pi/2,k))**2
  w=int(.05*S);r=lambda y:max(np.sqrt((y[i:i+w]**2).mean()) for i in range(0,max(1,len(y)-w),w//4))
  for _ in range(3): x*=.16/r(x);p=.16*4.2;x=np.where(abs(x)<p*.6,x,np.sign(x)*(p*.6+p*.4*np.tanh((abs(x)-p*.6)/(p*.4))))
  ll,mi,hi,c=desc(x);x=np.r_[x,np.zeros(200)];x.astype(np.float32).tofile('t.f32')
  subprocess.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar',str(S),'-ac','1','-i','t.f32','-ar','24000','-codec:a','libmp3lame','-b:a','40k','-write_xing','0','-map_metadata','-1','-id3v2_version','0',f'out/{n}.mp3']);z=os.path.getsize(f'out/{n}.mp3');tot+=z
  print(f'{n:8} {len(x)/S:.2f}s pk {abs(x).max():.2f} at {np.argmax(abs(x))/S*1000:.0f}ms  <250 {ll:.0f}% mid {mi:.0f}% >2k {hi:.0f}% c{c:.0f}  {z}b')
  out[n]=base64.b64encode(open(f'out/{n}.mp3','rb').read()).decode();x.astype(np.float32).tofile(f'out/{n}.f32')
print(tot);json.dump(out,open('clips.json','w'))

H='''// Doors: real ones. Recordings from freesound.org, all released under CC0 (public domain, no credit required), by number:
// %s.
// O is the handle or push bar with its latch drawing back, S the leaf coming home with its latch catching, as one sound. Cut, evened out
// and packed by tools/doorrec/cut.py.
export const DOOR_CLIPS = {
'''%', '.join(sorted({c[0] for c in C.values()}))
open('doorClips.js','w').write(H+''.join(f"  {k}: '{v}',\n" for k,v in out.items())+'};\n')
