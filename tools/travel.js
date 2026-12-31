// Travel test: steps the game deterministically and reports jumps, arrival and speed changes.
(async()=>{const g=G,st=g.step.bind(g),P=g.P,V=P.p.constructor,dt=1/60,O={};g.step=()=>{};const tick=()=>new Promise(r=>setTimeout(r));
const M=g.npc.mira;
// 1. follower while the player runs a winding route
{const x0=P.p.x,z0=P.p.z;M.at(x0+3,z0+3,0);g.follow(M);let mx=0,seenMx=0,far=0,mdv=0,pv=0,moved=0;const pp=M.p.clone(),I=g.input;for(let i=0;i<60*28;i++){I.KeyW=i<60*20;I.ShiftLeft=i>300&&i<900;P.st=100;g.yaw=-.35+Math.sin(i/140)*.9;const vis=g.seen(M.p);st(dt);const d=Math.hypot(M.p.x-pp.x,M.p.z-pp.z);if(d>mx)mx=d;if(d>.3)moved++;if((vis||g.seen(M.p))&&d>seenMx)seenMx=d;const v=M.speed;mdv=Math.max(mdv,Math.abs(v-pv)/dt);pv=v;far=Math.max(far,M.p.distanceTo(P.p));pp.copy(M.p)}
 O.follow={maxStep:+mx.toFixed(3),maxStepSeen:+seenMx.toFixed(3),relocations:moved,farthest:+far.toFixed(1),endGap:+M.p.distanceTo(P.p).toFixed(2),maxAccel:+mdv.toFixed(1)};I.KeyW=I.ShiftLeft=false;g.follower=null;M.dest=null}
// 2. scripted walks
const walk=async(n,from,to,sp)=>{M.at(...from,0);let ok=false,t=0,mx=0,in_=0,vm=0;const pp=M.p.clone();(Array.isArray(to[0])?M.walk(to,sp):M.walk(...to,sp)).then(()=>ok=true);let L=0;while(!ok&&t<60){st(dt);t+=dt;const d=Math.hypot(M.p.x-pp.x,M.p.z-pp.z);L+=d;mx=Math.max(mx,d);vm=Math.max(vm,M.speed);pp.copy(M.p);if(Math.round(t*60)%30==0)await tick();await null}const e=Array.isArray(to[0])?to.at(-1):to;O[n]={ok,t:+t.toFixed(1),len:+L.toFixed(1),straight:+Math.hypot(e[0]-from[0],e[1]-from[1]).toFixed(1),maxStep:+mx.toFixed(3),top:+vm.toFixed(2),miss:+Math.hypot(M.p.x-e[0],M.p.z-e[1]).toFixed(2)}};
await walk('straight',[0,75],[0,65]);await walk('behind',[0,65],[0,75],1.45);await walk('run',[0,75],[-6,50],3.4);await walk('path',[-6,75],[[6,72],[6,60],[-6,56]],1.45);await walk('tiny',[0,60],[.4,60.2],1.45);
await walk('aroundHall',[24,40],[38,40],3);await walk('throughGateWall',[14,92],[14,106],3);
g.step=st;return O})()
