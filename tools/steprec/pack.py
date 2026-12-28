# Packs build.py's steps into src/game/stepClips.js: one small mp3 a floor, eight walking steps then eight running, each in a slot of its own
import numpy as np,subprocess,base64
S=44100; W=.40; R=.31; o=np.load('set13.npy',allow_pickle=True).item(); L=[]; tot=0
for k,(w,r) in o.items():
    x=np.zeros(int(S*(.1+8*W+8*R+.05)));
    for i in range(16):
        y=(w+r)[i][:int(S*(.355 if i<8 else .265))].copy(); b=int(.05*S); y[-b:]*=np.cos(np.linspace(0,np.pi/2,b))**2; a=int(S*(.1+(i*W if i<8 else 8*W+(i-8)*R)+.03)); x[a:a+len(y)]+=y
    x=np.clip(x*1.1,-.99,.99); p=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar','44100','-ac','1','-i','-','-ar','24000','-b:a','40k','-map_metadata','-1','-id3v2_version','0','-write_xing','0','-f','mp3','-'],input=x.astype('f4').tobytes(),capture_output=True).stdout; tot+=len(p); L.append(f"  {k}: '{base64.b64encode(p).decode()}',")
open('/home/claude/headcount/src/game/stepClips.js','w').write("""// Footsteps: real ones. One pair of sports shoes, walked and run over each floor by sturmankin (freesound.org/people/sturmankin,
// sounds 272250 272292 273068 273107 272108 272127 272510 272549 273366 273401 271885 271910 278910 278927), the grass under them
// FOLEY_Footsteps_Grass_001 (149233) and the metal FOLEY_Footsteps_Metal_002 (149454). All released under CC0 (public domain, no credit
// required). Cut, evened out and packed by tools/steprec. Each clip: eight walking steps in slots of WALK seconds, then eight running
// ones in slots of RUN, from LEAD on; left and right in turn.
export const LEAD = 0.1, WALK = 0.4, RUN = 0.31;
export const STEP_CLIPS = {
"""+'\n'.join(L)+"\n};\n"); print(tot)
