// Records what the game would play, exactly as it mixes it, while a scene runs: the real game stepped frame by frame inside an offline
// audio context. usage: node tools/mixrec.mjs scene [scene...]  -> /tmp/mix-<scene>.f32 (stereo, 44100). The scenes are in SCENES below;
// MUTE=music,feet,mouth,world leaves parts out. tools/mixlev.py says what's in them
import { open } from './harness.mjs'; import fs from 'fs';
const sr = 44100, MUTE = (process.env.MUTE || '').split(',');
// each: [seconds, set(G) , at: [[time, (G) => ...], ...]]. E(name, data) tells the sound something by hand
const SCENES = {
  // it walks up a corridor towards you from 26 m and past
  walkup: [16, `G.game.tp(26, L*4, 25.5, Math.PI/2)`, `if(!G.x0) G.x0=1; const x=2+t*1.6, n=Math.floor(t/0.62); mon(x,25.5,1.6); if(n!==G.sn){G.sn=n; step('walk',n&1?1:-1,0.7); badge(0.35)}`],
  above: [8, `G.game.tp(12, L*4, 25.5, 0)`, `const x=6+t*1.6, n=Math.floor(t/0.62); mon(x,25.5,1.6,L+1); if(n!==G.sn){G.sn=n; step('walk',n&1?1:-1,0.7,L+1)}`],
  spot: [14, `G.game.tp(26, L*4, 25.5, Math.PI/2)`, `if(t<3){mon(10,25.5,0); } else if(!G.sp){G.sp=1; mode('spot'); E('mon:spot',{who:'player',first:true,d:16})} if(t>3.75&&!G.sc){G.sc=1; mode('chase'); E('mon:chase',{who:'player'})} if(t>3.75){const u=t-3.75, x=10+Math.min(12,u*1.7), n=Math.floor(u/0.19); mon(x,25.5,6.7); if(n!==G.sn){G.sn=n; step('run',n&1?1:-1,1,L,n%4<2?'fist':'foot')}}`],
  spotfar: [6, `G.game.tp(27.5, L*4, 25.5, Math.PI/2)`, `if(t<2){mon(2.5,25.5,0); } else if(!G.sp){G.sp=1; mode('spot'); E('mon:spot',{who:'player',first:true,d:25})}`],
  search: [24, `G.game.tp(26, L*4, 25.5, Math.PI/2)`, `if(!G.sp){G.sp=1; mode('chase'); E('mon:spot',{who:'player',first:true,d:9}); E('mon:chase',{who:'player'});} if(t>4&&!G.ss){G.ss=1; mode('search'); E('mon:lost',{}); E('mon:search',{})} const x=20-5*Math.cos(t*0.35), n=Math.floor(t/0.75); mon(x,25.5,1.7); if(t>4&&n!==G.sn){G.sn=n; step('stalk',n&1?1:-1,0.6)}`],
  quiet: [6, `G.game.tp(26, L*4, 25.5, Math.PI/2)`, `G.monster.active=false`],
  below: [8, `G.game.tp(12, L*4, 25.5, 0)`, `const x=6+t*1.6, n=Math.floor(t/0.62); mon(x,25.5,1.6,L-1); if(n!==G.sn){G.sn=n; step('walk',n&1?1:-1,0.7,L-1)}`],
  locker: [16, `G.game.tp(26, L*4, 25.5, Math.PI/2); G.hiding.inside={door:true}; G.hiding.state='in'`, `const x=2+t*1.75, n=Math.floor(t/0.7); mode(G.monster.mode=='x'?'':'search'); mon(x,25.5,1.6); if(n!==G.sn){G.sn=n; step('stalk',n&1?1:-1,0.6)}`],
  // the real one, doing what it does: it sees you down a corridor and you stand there; it hunts for you while you're shut in; it saw you get in
  realcatch: [16, `G.game.tp(26, L*4, 25.5, Math.PI/2)`, `if(t>1&&!G.pt){G.pt=1; real(8,25.5,-Math.PI/2)}`, 1],
  realwalk: [16, `G.game.tp(26, L*4, 25.5, -Math.PI/2)`, `if(!G.pt){G.pt=1; G.player.crouching=true; real(6,25.5,-Math.PI/2); G.monster.brain.see=()=>{}; G.monster.brain.deaf=1; G.monster.brain.lookAround=null}`, 1],
  realsearch: [40, `G.game.tp(26, L*4, 25.5, Math.PI/2)`, `if(t>0.3&&!G.pt){G.pt=1; real(16,25.5,-Math.PI/2); const B=G.monster.brain; B.believe({who:'player',where:'floor',level:L,x:26,y:L*4,z:25.5,kind:'seen',vx:0,vz:0}); B.hunt('player','test'); const s=G.hiding.spots.filter(q=>q.level===L&&q.door).sort((a,b)=>Math.hypot(a.front.x-26,a.front.z-25.5)-Math.hypot(b.front.x-26,b.front.z-25.5))[0]; G.game.tp(s.front.x,L*4,s.front.z,s.yaw); G.hiding.enter(s); G.monster.brain.k.saw=null}`, 1],
  realrip: [18, `const g=G.world.floors.get(L).grid; let S=null; for (const s of G.hiding.spots) { if (s.level!==L||!s.door) continue; for (let r=8;r>3.5&&!S;r-=0.5) for (let k=0;k<32&&!S;k++) { const x=s.front.x+Math.cos(k*0.196)*r, z=s.front.z+Math.sin(k*0.196)*r, w=g.nearestWalkable(x,z,0.3); if (w&&!g.losBlocked(x,1.9,z,s.front.x,1.2,s.front.z)&&g.findPath(x,z,s.front.x,s.front.z,20000)) S=[s,x,z]; } if (S) break; } G.s0=S; G.game.tp(S[0].front.x, L*4, S[0].front.z, S[0].yaw)`, `const [s,x,z]=G.s0; if(t>0.5&&!G.pt){G.pt=1; G.flashlight.on=true; real(x,z,Math.atan2(-(s.front.x-x),-(s.front.z-z)))} if(G.monster.mode==='spot'&&!G.en){G.en=1; G.hiding.enter(s)}`, 1],
  hidein: [12, `G.game.tp(26, L*4, 25.5, Math.PI/2)`, `G.monster.active=false; const c=[['Open','metal',1],['Shut','metal',1],['Open','metal',0],['Shut','metal',0],['Open','plywood',1],['Shut','plywood',1],['Open','plywood',0],['Shut','plywood',0],['Open','desk',1],['Shut','desk',1]], n=Math.floor(t); if(n!==G.sn&&n>0&&c[n-1]){G.sn=n; const p=G.player.pos; G.audio.play('hide'+c[n-1][0],{mat:c[n-1][1],hard:!!c[n-1][2],pos:{x:p.x-0.5,y:p.y+1.1,z:p.z},occl:0})}`],
  round: [8, `G.game.tp(24.5, L*4, 25.5, 0)`, `const x=27-t*0.5, n=Math.floor(t/0.62); mon(26,34.5-0,1.6); if(n!==G.sn){G.sn=n; step('walk',n&1?1:-1,0.7)}`],
  you: [6, `G.game.tp(26, L*4, 25.5, Math.PI/2)`, `G.monster.active=false; const n=Math.floor(t/0.5); if(n!==G.sn){G.sn=n; G.audio.play('step',{surface:'carpet',v:0.8,run:0,foot:n&1,vol:3.2,pos:{x:30,y:G.player.pos.y+0.05,z:25.5},rev:0.6})}`],
};
export async function record(name, { level = 1 } = {}) {
  const [sec, set, tick, real] = SCENES[name]; const { ev, close } = await open({ w: 320, h: 180 });
  const s = await ev(async ({ sec, set, tick, sr, level, MUTE, REAL }) => {
    const G = __G, L = level; G.game.startHeadless(); if (G.partner) G.partner.enable(false); G.setFlag('sealed'); const play0 = G.audio.constructor.prototype.play; G.audio.constructor.prototype.play = function (n, o) { if (!['breathIn', 'breathOut', 'step', 'tile'].includes(n)) (window.__pl || (window.__pl = [])).push(n + '@' + (this.ctx ? this.ctx.currentTime.toFixed(1) : '')); return play0.call(this, n, o); }; G.tune = { ...(G.tune || {}) };
    new Function('G', 'L', set)(G, L); G.game.sim(0.1); const y = L * 4;
    const off = new OfflineAudioContext(2, Math.ceil(sr * sec), sr), Cls = G.audio.constructor, save = window.AudioContext; window.AudioContext = function () { return off; }; const a = new Cls(); a.cricketJobs = []; a.init(); a.openGate = a.gateTo = () => {}; window.AudioContext = save; G.audio = a;
    while (!a.mo.ready) await new Promise((r) => setTimeout(r, 50)); a.mo.surfaces(); while (a.mo.making) await new Promise((r) => setTimeout(r, 50));
    const mo = G.monster; if (!REAL) mo.update = () => {}; mo.active = false; G.tune = { ...(G.tune || {}), wakeAt: 0 }; const real = (x, z, yaw) => { const B = mo.brain; mo.appear(L, x, z, yaw); B.where = 'floor'; B.enc = false; B.seen = 0; B.setPlan('patrol', 't', { force: true, pause: 0 }); }, EVS = []; for (const n of ['mon:mode', 'mon:spot', 'mon:chase', 'mon:lost', 'mon:search', 'mon:giveup', 'mon:sniff', 'mon:rip', 'mon:grab', 'mon:kill', 'mon:gone', 'mon:door', 'mon:hear', 'mon:step', 'mon:scuff', 'mon:badges', 'mon:amb', 'mon:lunge']) G.on(n, (e) => EVS.push([+off.currentTime.toFixed(2), n.slice(4), e && (e.how || e.to || e.gait || '')])); const ev0 = (await 0, G.emit);
    const E = ev0, mode = (m) => { mo.mode = m; mo.encounter = (mo.encounter || 0) + (m === 'spot' ? 1 : 0); mo.prey = m === 'patrol' ? null : 'player'; };
    const mon = (x, z, sp, lv = L) => { mo.active = true; mo.level = lv; mo.pos.set(x, lv * 4, z); if (mo.face) mo.face.set(x, lv * 4 + 1.9, z); if (mo.brain) mo.brain.where = 'floor'; };
    const step = (gait, side, force, lv = L, limb = 'foot') => { const f = G.world.floors.get(lv); E('mon:step', { x: mo.pos.x, y: lv * 4, z: mo.pos.z, n: { x: 0, y: 1, z: 0 }, limb, side, drag: 0, gait, force, where: 'floor', level: lv, surface: f.surfaceAt(mo.pos.x, mo.pos.z) }); };
    const badge = (k) => E('mon:badges', { k }); mode('patrol'); mo.encounter = 0;
    const f = new Function('G', 'L', 't', 'mon', 'step', 'mode', 'E', 'badge', 'real', tick), dt = 1 / 30, info = [];
    if (MUTE.includes('music')) a.mo.music.gain.value = 0; if (MUTE.includes('world')) a.box.gain.value = 0; if (MUTE.includes('feet')) a.mo.feet.inp.gain.value = 0; if (MUTE.includes('mouth')) a.mo.mouth.inp.gain.value = 0;
    for (let n = 0; n * dt < sec - 0.05; n++) off.suspend(n * dt + 1e-6).then(() => { try { f(G, L, n * dt, mon, step, mode, E, badge, real); G.game.sim(dt); if (n % 15 === 0) info.push([+(n * dt).toFixed(1), a.mo.info()]); } catch (e) { info.push(['ERR', e.message + e.stack]); } off.resume(); });
    const o = await off.startRendering(), A = o.getChannelData(0), B = o.getChannelData(1), q = new Float32Array(A.length * 2); for (let i = 0; i < A.length; i++) { q[2 * i] = A[i]; q[2 * i + 1] = B[i]; }
    const u = new Uint8Array(q.buffer); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return { b: btoa(t), info, pl: window.__pl, evs: EVS };
  }, { sec, set, tick, sr, level, MUTE, REAL: !!real });
  fs.writeFileSync(`/tmp/mix-${name}${MUTE[0] ? '-no-' + MUTE.join('-') : ''}.f32`, Buffer.from(s.b, 'base64')); fs.writeFileSync(`/tmp/mix-${name}.json`, JSON.stringify(s.info)); for (const i of s.info.filter((_, k, a) => k % Math.ceil(a.length / 7) === 0)) console.log(name, JSON.stringify(i).slice(0, 230));
  if (real) { const n = {}; for (const e of s.evs) { const k = e[1] + (e[2] ? ':' + e[2] : ''); (n[k] = n[k] || [0, e[0]])[0]++; } console.log(name + ' events (how many, first at): ' + Object.entries(n).map(([k, v]) => `${k} ${v[0]} @${v[1]}`).join(', ')); }
  console.log('also played:', (s.pl || []).join(' ')); await Promise.race([close(), new Promise((r) => setTimeout(r, 4000))]);
}
for (const k of process.argv.slice(2)) await record(k);
process.exit(0);
