// The flashlight a frame at a time, walking up to things and past them and looking round, and all over every floor: how much does it change in
// one frame? (swing: degrees; beam: %; fill, the light coming back off what it's on: 0 to 1.6; light: cm it moves in your hand)
// usage: node tools/lightstep.mjs [v]
import { open } from './harness.mjs';
const { ev, close } = await open({ w: 320, h: 180 });
const out = await ev((verb) => { const G=__G,P=G.player,F=G.flashlight; G.game.startHeadless(); G.setFlag('sealed'); G.setFlag('obj.in'); window.requestAnimationFrame=()=>0; G.renderer.render=()=>{}; G.monster.active=false; G.monster.update=()=>{}; G.director.update=()=>{}; if(G.partner)G.partner.enable(false); F.toggle(true);
 const S=-Math.PI/2, W=Math.PI/2, rows=[];
 const go=(name,ax,az,bx,bz,yaw,pit,y=-4,cr=false,yaw2=yaw)=>{ const D=Math.hypot(bx-ax,bz-az), v=cr?1.1:2.0, n=Math.max(60,Math.round((D/v)*60)); let was=null; const top={swing:0,adapt:0,fill:0,fpos:0,pos:0}, at={}; const log=[];
  const Gd=G.world.floors.get(-1).grid; const put=(x,z,yw)=>{ if(!cr){const c=Gd.collide(x,z,.3); x=c[0]; z=c[1];} P.pos.set(x,y,z); P.vel.set(0,0); P.yaw=yw; P.pitch=pit; };
  P.crouch=cr; G.input.crouchLatch=cr; G.game.tp(ax,y,az,yaw,pit); for(let i=0;i<90;i++){ put(ax,az,yaw); G.game.frame(1/60);} 
  for(let i=0;i<=n+30;i++){ const k=Math.min(1,i/n), x=ax+(bx-ax)*k, z=az+(bz-az)*k; put(x,z,yaw+(yaw2-yaw)*k); G.game.frame(1/60);
   const c=G.cam.position, q=F.q.clone().invert(), d=F.dir.clone().applyQuaternion(q), p=F.pos.clone().sub(c).applyQuaternion(q), b=F.bounce.position.clone().sub(c).applyQuaternion(q);
   const now={d,p,b,s:F.spot.intensity,f:F.bounce.intensity}; 
   if(was&&i>2){ const m={swing:d.angleTo(was.d)*57.3, adapt:Math.abs(now.s/was.s-1)*100, fill:Math.abs(now.f-was.f), fpos:b.distanceTo(was.b)*100, pos:p.distanceTo(was.p)*100}; for(const kk in m) if(m[kk]>top[kk]){top[kk]=m[kk];at[kk]=[+x.toFixed(2),+z.toFixed(2)];} if(verb&&i%2==0) log.push([x.toFixed(2),F.hitDist.toFixed(2),(F.gazeDist||0).toFixed(2),F.inK.toFixed(2),now.s.toFixed(0),now.f.toFixed(2),(d.x*57.3).toFixed(1),(d.y*57.3).toFixed(1),b.toArray().map(v=>v.toFixed(2))].join(' ')); }
   was=now; }
  rows.push(name.padEnd(26)+` swing ${top.swing.toFixed(2)} deg | beam ${top.adapt.toFixed(1)}% | fill ${top.fill.toFixed(3)} | fill moves ${top.fpos.toFixed(1)} cm | light moves ${top.pos.toFixed(1)} cm  @${at.swing} @${at.fill}`); rows.push(...log); };
 go('opening to bay, stand',32.2,29.6,34.5,29.6,S,-0.2);
 if(!verb){ go('opening, stand, aim lower',32.2,29.6,34.5,29.6,S,-0.35); go('opening, crouched',32.2,29.6,34.5,29.6,S,-0.05,-4,true); go('through it, crouched',33,29.5,37.5,29.5,S,-0.05,-4,true); go('the other opening',31.6,29.5,30.35,29.5,W,-0.25); go('other, crouched through',31.6,29.5,28.3,29.5,W,-0.05,-4,true);
 go('plain wall',32,31,34.5,31,S,0); go('along a wall, brushing it',36.5,29.3,44,29.3,S+0.25,-0.1); go('past the opening, along',34.4,31.6,34.4,29.4,0,-0.1); go('sweep across the opening',33.2,29.5,33.2,29.51,S+0.8,-0.25,-4,false,S-0.8); go('sweep in the bay',38,31,38,31.01,0,-0.05,-4,false,6.28); go('sweep in office',31,30,31,30.01,0,-0.05,-4,false,6.28);
  let seed=5; const rnd=()=>((seed=(seed*16807)%2147483647)/2147483647); const all=[]; // all over: walking about and looking round, every floor
  for(const L of [-1,0,1,2]){ const f=G.world.floors.get(L); if(!f) continue; const g=f.grid, m={fill:[],swing:[],beam:[],pos:[]}; for(let w=0;w<14;w++){ let x,z,n=0; do{ x=g.sx0/5+rnd()*(g.sx1-g.sx0)/5; z=g.sz0/5+rnd()*(g.sz1-g.sz0)/5; }while(!g.navOk(Math.floor(x*5),Math.floor(z*5))&&++n<500); let yw=rnd()*6.28, vy=0, was=null; const pit=-.3+rnd()*.5; G.game.tp(x,f.y,z,yw,pit);
    for(let i=0;i<220;i++){ if(i%50===0) vy=(rnd()-.5)*3; yw+=vy/60; const c=g.collide(x-Math.sin(yw)*2/60,z-Math.cos(yw)*2/60,.3); x=c[0]; z=c[1]; P.pos.set(x,f.y,z); P.vel.set(0,0); P.yaw=yw; P.pitch=pit; G.game.frame(1/60); const q=F.q.clone().invert(), now={d:F.dir.clone().applyQuaternion(q),p:F.pos.clone().sub(G.cam.position).applyQuaternion(q),s:F.spot.intensity,f:F.bounce.intensity}; if(was&&i>40){ m.fill.push(Math.abs(now.f-was.f)); m.swing.push(now.d.angleTo(was.d)*57.3); m.beam.push(Math.abs(now.s/was.s-1)*100); m.pos.push(now.p.distanceTo(was.p)*100);} was=now; } }
    rows.push('floor '+L+': '+Object.entries(m).map(([k,v])=>{ v.sort((a,b)=>a-b); return k+' worst '+v[v.length-1].toFixed(3)+' 99% '+v[Math.floor(v.length*.99)].toFixed(3)}).join(' | ')); }
  const t0=performance.now(); for(let i=0;i<2000;i++) F.update(1/60,G.cam,P); rows.push('update '+((performance.now()-t0)/2000).toFixed(3)+' ms'); }
 return rows; }, process.argv[2] === 'v');
console.log(out.join('\n')); await close(); process.exit(0);
