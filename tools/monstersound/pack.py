import base64, os, sys
sys.argv=['x']; exec(open('make.py').read().split("if __name__")[0])
names=list(ONE)+list(LOOP); o=["// What the monster is heard as besides its footfalls (those are made on the spot, mstep.js): its breath, its voice, the badges, doors and","// lockers giving, the hit when it sees you, and the music of being chased and of being looked for. All made from nothing, overtone by overtone, no recording","// in any of it (tools/monstersound has how). Small MP3s, decoded once the sound has started up. The last three go round.","export const LOOPS_LEN = { chase: 12, near: 8, search: 20 };","export const CLIPS = {"]
for k in names: o.append(f"  {k}: '{base64.b64encode(open(f'out/{k}.mp3','rb').read()).decode()}',")
open('/home/claude/headcount/src/game/moClips.js','w').write('\n'.join(o)+'\n};\n'); print(os.path.getsize('/home/claude/headcount/src/game/moClips.js')//1024,'K')
