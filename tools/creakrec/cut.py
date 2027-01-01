import numpy as np,sys,subprocess,base64,json; sys.path.insert(0,'/tmp'); import hunt
S=44100
def box(v,w):
    c=np.concatenate([[0],np.cumsum(v)]); i=np.arange(len(v)); a=np.maximum(0,i-w//2); b=np.minimum(len(v),i+w-w//2); return np.maximum(0,c[b]-c[a])/w
def cut(i,a,b,rate=1.0,lo=180,hi=6000,name=''):
    x=np.fromfile(f'/tmp/fs/{i}.f32','f4').astype(float)[int(a*S):int(b*S)]
    if rate!=1: n=int(len(x)/rate); x=np.interp(np.arange(n)*rate,np.arange(len(x)),x)
    F=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/S); F*=1/np.sqrt(1+(lo/np.maximum(f,1))**6)*1/np.sqrt(1+(f/hi)**6); x=np.fft.irfft(F,len(x))
    u=int(.012*S); d=int(.16*S); x[:u]*=np.linspace(0,1,u); x[-d:]*=np.cos(np.linspace(0,np.pi/2,d))**1.5
    w=int(.05*S); r=np.sqrt(box(x**2,w)); r0=box(r,int(.25*S))+1e-6  # the level evened a little, so one creak isn't twice another
    x=x*(np.max(r0)/np.maximum(r0,np.max(r0)*.25))**.35; r=np.sqrt(box(x**2,w)).max(); return np.clip(x/r*.16,-.98,.98)
C={
 # one clean squeak each: nothing between its harmonics (no crackle, no overload), 750 to 910 Hz, no bursts
 'sq0':(196149,0,1.25,1.0),'sq1':(759169,3.55,4.75,1.0),'sq2':(546994,8.2,9.1,1.0),'sq3':(546994,4.3,5.2,1.0),'sq4':(546994,12.32,13.05,1.0),
}
out={}
for k,v in C.items():
    x=cut(*v); x.astype('f4').tofile(f'/tmp/cr/new_{k}.f32'); print(k,round(len(x)/S,2),'peak',round(np.abs(x).max(),2)); out[k]=x

L=[];tot=0
for k,x in out.items():
    y=np.concatenate([np.zeros(int(.06*S)),x,np.zeros(int(.04*S))]); p=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar','44100','-ac','1','-i','-','-ar','24000','-b:a','48k','-map_metadata','-1','-id3v2_version','0','-write_xing','0','-f','mp3','-'],input=y.astype('f4').tobytes(),capture_output=True).stdout; tot+=len(p); L.append(f"  {k}: '{base64.b64encode(p).decode()}',")
open('/home/claude/headcount/src/game/creakClips.js','w').write("""// Hinges: real ones. Recordings from freesound.org, all released under CC0 (public domain, no credit required): 196149 (Brighella),
// 759169 (Pieq) and 546994 (Sheyvan). One unbroken squeak each, above the pitch of any voice and never in bursts (a creak in even
// bursts at a voice's pitch is heard as something laughing), and clean: nothing between its harmonics. The ones that crackled or had
// been recorded too hot sounded broken in the game. Cut and packed by tools/creakrec/cut.py, checked by tools/creakrec/clean.py.
export const CREAK_CLIPS = {
"""+'\n'.join(L)+"\n};\n"); print('bytes',tot)
