// Who fights whom. Enemies choose between the player and everyone who fights beside them (foe), and companions, soldiers and camp goblins fight back (fight).
// An ally never dies: at 0 health they go down on one knee for a few seconds, enemies leave them alone, then they get up again.
import * as THREE from 'three';
import {makeSword,blocked,groundY,angD,dirOf} from './entities.js';
export const arms={};// goblins.js puts its weapon maker here (importing it would load the files in the wrong order)
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),rnd=(a=1,b)=>b==null?Math.random()*a:a+Math.random()*(b-a),flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function axe(){const g=new THREE.Group(),w=new THREE.MeshStandardMaterial({color:'#5a4028',roughness:.85}),m=new THREE.MeshStandardMaterial({color:'#8d8f90',metalness:.95,roughness:.38}),a=(ge,mt,x,y,z,rx=0)=>{const o=new THREE.Mesh(ge,mt);o.position.set(x,y,z);o.rotation.x=rx;o.castShadow=true;g.add(o)};
  a(new THREE.CylinderGeometry(.015,.018,.78,10),w,0,0,.20,Math.PI/2);const s=new THREE.Shape();s.moveTo(-.03,.03);s.lineTo(.03,.03);s.lineTo(.075,-.12);s.quadraticCurveTo(0,-.155,-.075,-.12);s.closePath();const h=new THREE.ExtrudeGeometry(s,{depth:.016,bevelEnabled:true,bevelSize:.004,bevelThickness:.006,bevelSegments:2});h.translate(0,0,-.008).rotateY(Math.PI/2);a(h,m,0,0,.52);return g}
const SWORD={style:'blade',dmg:13,hp:130,cd:[1.1,2.2],arm:makeSword};
const PROF={cassian:SWORD,vessa:{...SWORD,cd:[1,1.9]},skarn:{...SWORD,dmg:17,hp:190,cd:[1.4,2.4],arm:()=>arms.gear?.('cleaver')},father:{...SWORD,dmg:12,arm:axe},
  oswin:{style:'mage',dmg:16,hp:120,cd:[2.4,3.8]},mira:{style:'mage',dmg:13,hp:100,cd:[2.1,3.4]},
  mother:{style:'wary',dmg:8,hp:80,cd:[1.6,2.8],arm:()=>arms.gear?.('knife')},ugga:{style:'wary',dmg:7,hp:70,cd:[1.8,3],arm:()=>arms.gear?.('knife')},senna:{style:'wary',dmg:6,hp:70,cd:[2,3]},
  soldier:{...SWORD,dmg:9,hp:85,cd:[1.4,2.8],arm:null},goblin:{...SWORD,dmg:7,hp:60,cd:[1.2,2.4],arm:null}};
const live=g=>g.enemies.filter(e=>!e.dead);
// A bout in Skarn's ring, his guard's answer, or a lesson (story sets g.duel): the others watch
const duel=g=>g.duel||(g.npc.skarn?.h.root.visible&&g.Goblin&&g.enemies.some(e=>e instanceof g.Goblin));
// ---- the enemy's side
const able=n=>n.m?!n.dead:!!n.b&&!n.dead&&n.h.root.visible;
export const allies=g=>[...Object.values(g.npc||{}),...(g.troops||[])].filter(n=>n.b&&able(n));
export const everyone=g=>[g.player,...allies(g)];
export function foe(e){const g=e.G,P=g.player,c=e.h?.clip,f=e.foe;
  if(f&&able(f)&&((c&&c.name!='hurt')||g.time<e.foeT))return f;
  const L=everyone(g).filter(able);if(!L.length)return e.foe=P;let b=P,s=1e9;
  for(const n of L){const k=flat(n.p,e.p)+2.6*g.enemies.filter(x=>x!==e&&!x.dead&&x.foe===n).length+(n===P?(e.boss?-2:-.3):n.b.pr.style=='wary'?4:0)+rnd(1.5);if(k<s){s=k;b=n}}
  e.foe=b;e.foeT=g.time+(e.boss?rnd(4,7):rnd(2,3.6));return b}
// ---- friendly fire: Arin and those who fight beside him can hurt each other, but only in a fight, never in a scene or a duel
export const FRIENDLY_FIRE=true;
export const mates=(g,n)=>!FRIENDLY_FIRE||g.cineOn||duel(g)?[]:(n?everyone(g):allies(g)).filter(o=>o!==n&&able(o));
// the friends a blow reaches: within r in front of p, cone = cosine of the half angle
export const inReach=(L,p,f,r,cone)=>L.filter(o=>{const x=o.p.x-p.x,z=o.p.z-p.z,l=Math.hypot(x,z);return l<r&&(x*f.x+z*f.z)/(l||1)>cone&&Math.abs(o.p.y-p.y)<2.4});
// does a friend stand between n and what they aim at?
const inWay=(n,g,yaw,dist,w)=>{const f=dirOf(yaw);return mates(g,n).some(o=>{const x=o.p.x-n.p.x,z=o.p.z-n.p.z,t=x*f.x+z*f.z;return t>.2&&t<dist&&Math.abs(x*f.z-z*f.x)<w})};
// a stray blow of an ally counts half, so that a crowded fight stays fair
export const STRAY=.5;
// ---- the ally's side. n is an NPC or a Trooper
const ready=(n,g)=>n.h.root.visible&&!n.horse&&!g.cineOn&&g.aggro&&PROF[n.name]&&!duel(g)&&flat(n.p,g.player.p)<(g.troops?.has(n)?50:34);
function begin(n){const pr=PROF[n.name],b=n.b={pr,hp:pr.hp,cd:rnd(.3,1.2),down:0,guard:0,kb:V(),side:Math.random()<.5?1:-1,turn:rnd(1,3),tt:0,off:0,pt:0,after:0,w:n.h.o.weapon};n.vel??=V();n.vel.set(Math.sin(n.yaw),0,Math.cos(n.yaw)).multiplyScalar(n.speed||0);if(b.arm=n.arm??=pr.arm?.()){n.h.hand.R.add(b.arm);n.h.o.weapon=true}}
export function rest(n){const b=n.b;if(!b)return;b.arm?.removeFromParent();n.h.o.weapon=b.w;if(/^(armed|guard|kneel)$/.test(n.h.stance||''))n.h.stance=n.h.o.base;n.h.emote='calm';n.h.lookAt=null;n.lv=n.speed||0;n.b=null}
export function hurtAlly(n,d,dir,kb){const b=n.b,g=n.G;if(!b||b.down>0||b.inv>0)return false;b.inv=.4;const h=n.h,at=n.p.clone().add(V(0,1.2*h.o.scale,0)).addScaledVector(dir,-.3);
  if((b.arm||b.pr.arm===null)&&!h.clip&&dirOf(n.yaw).dot(dir)<-.2&&Math.random()<.5){b.guard=.55;d*=.2;kb*=.5;g.sound.play('steel',.5);g.fx.burst(at,8,[4,3,1.6],[2,.7,.1],4,.05,.35)}
  else{h.clip=null;h.play('hurt');g.sound.play('hit',.5)}
  b.hp-=d;b.kb.addScaledVector(dir,kb*.6);if(b.hp<=0){b.down=rnd(6,8);b.foe=null;h.clip=null;h.gesture=null}return true}
const pick=(n,b,g)=>{let r=null,s=1e9;for(const e of live(g)){const l=flat(e.p,n.p);if(flat(e.p,g.player.p)>20&&l>9)continue;const k=l+3*allies(g).filter(a=>a!==n&&a.b.foe===e).length-(e.foe===n?3:0);if(k<s){s=k;r=e}}return r};
// One step of an ally in a fight. False: nothing to fight, the caller moves them as usual
export function fight(n,dt){const g=n.G,h=n.h,P=g.player,w=g.world;let b=n.b;if(!ready(n,g)){if(b)rest(n);return false}
  const any=g.enemies.some(e=>!e.dead);if(!any){if(b&&(b.after+=dt)>1.5)rest(n);if(b?.down>0){b.down=0;h.stance=b.arm?'armed':h.o.base}return false}
  // an order from the story comes first, unless an enemy is already close
  if(n.dest&&!n.dest.near){if(!live(g).some(e=>flat(e.p,n.p)<5.5))return false;n.dest.r()}n.dest=null;
  if(!b){begin(n);b=n.b}b.after=0;const pr=b.pr,sc=h.o.scale,v=V();b.inv-=dt;b.cd-=dt;b.guard-=dt;let yaw=n.yaw,rate=8;h.emote='angry';
  if(b.down>0){b.down-=dt;h.stance='kneel';h.lookAt=null;if(b.down<=0){b.hp=pr.hp*.6;b.cd=1}}
  else{if((b.tt-=dt)<=0||!b.foe||b.foe.dead||!g.enemies.includes(b.foe)){b.tt=rnd(1,1.8);if(!h.clip||h.clip.name=='hurt'||!b.foe||b.foe.dead)b.foe=pick(n,b,g)}
    const e=b.foe,c=h.clip;if((b.turn-=dt)<0){b.turn=rnd(1.4,3.6);b.side*=-1}h.stance=b.guard>0?'guard':b.arm||pr.arm===null?'armed':h.o.base;
    if(!e){const l=flat(P.p,n.p);if(l>5)v.set(P.p.x-n.p.x,0,P.p.z-n.p.z).multiplyScalar(4.4/l)}
    else{const dx=e.p.x-n.p.x,dz=e.p.z-n.p.z,l=Math.hypot(dx,dz)||1,ux=dx/l,uz=dz/l,R=1.75*Math.sqrt(sc)+(e.rad||0);yaw=Math.atan2(dx,dz);h.lookAt=e.hitPoint();
      if(c&&c.name!='hurt'){rate=c.t<c.hit[0]?12:0;
        if(c.name!='cast'&&c.t>.08&&c.t<c.hit[0]&&l>R*.75)v.copy(dirOf(n.yaw)).multiplyScalar(2.6);
        if(!b.done&&c.t>=c.hit[0]){b.done=true;if(c.name=='cast')bolt(n,e,pr.dmg);else{g.sound.play('swing',.45);const f=dirOf(n.yaw);if(l<R+.75&&f.x*ux+f.z*uz>.45&&Math.abs(e.p.y-n.p.y)<2.4){const at=e.hitPoint().lerp(n.p.clone().add(V(0,1.2*sc,0)),.35);g.sound.play(e.hard?'steel':'hit',.5);g.fx.burst(at,9,e.hard?[4,3,1.6]:e.blood||[1.2,.12,.08],e.hard?[2,.6,.1]:[.25,.01,.01],4,.07,.45);strike(e,n,pr.dmg*(c.heavy?1.5:1),f,c.heavy?4:2,at)}
          for(const o of inReach(mates(g,n),n.p,f,1.55,.7))o.hurt(pr.dmg*STRAY,f,2)}}}
      else if(c){}
      else if(pr.style=='mage'){if(b.cd<=0&&l<19&&l>2.2&&blocked(w,n.p,yaw,Math.max(.5,l-1.2-(e.rad||0)))===null&&!(inWay(n,g,yaw,l,.95)&&(b.cd=.2))){h.play('cast',.95);b.done=false;b.cd=rnd(...pr.cd)}
        else if(l<5+(e.rad||0))v.set(-ux+uz*.5*b.side,0,-uz-ux*.5*b.side).multiplyScalar(3.3);else if(l>13)v.set(ux,0,uz).multiplyScalar(4.2);else v.set(uz*b.side,0,-ux*b.side).multiplyScalar(.9)}
      else{const go=()=>{const q=Math.random();h.play(q<.45?'slash1':q<.85?'slash2':'slash3',rnd(.9,1.04));b.done=false;b.cd=rnd(...pr.cd)};
        if(pr.style=='wary'&&!(l<1.9&&b.cd<=0)){// keeps the player between themselves and the danger
          const q=V(P.p.x-e.p.x,0,P.p.z-e.p.z).normalize().multiplyScalar(2.6).add(P.p),qx=q.x-n.p.x,qz=q.z-n.p.z,ql=Math.hypot(qx,qz);if(ql>.8)v.set(qx,0,qz).multiplyScalar(Math.min(4.2,ql*2)/ql)}
        else if(b.cd<=0&&b.guard<=0&&!(l<R&&inWay(n,g,yaw,1.5,.6)&&(b.cd=.25))){if(l<R)go();else v.set(ux,0,uz).multiplyScalar(l>6?5.2:3.7)}
        else{const k=THREE.MathUtils.clamp((l-R-1.1)*1.3,-2.6,4.6);v.set(ux*k+uz*1.1*b.side,0,uz*k-ux*1.1*b.side)}}}
    // stay with the player: whoever gives ground does not run off across the field
    if(!g.troops?.has(n)&&!(h.clip&&h.clip.name!='hurt')){const x=P.p.x-n.p.x,z=P.p.z-n.p.z,l=Math.hypot(x,z);if(l>9){const k=Math.min(4.5,(l-9)*.8)/l;v.x+=x*k;v.z+=z*k}}
    // room for everyone
    for(const o of[P,...allies(g),...live(g)])if(o!==n){const x=n.p.x-o.p.x,z=n.p.z-o.p.z,k=Math.hypot(x,z),r=o===P?1.15:.95+(o.rad||0);if(k<r&&k>.01){v.x+=x/k*(r-k)*4;v.z+=z/k*(r-k)*4}}
    // round walls and trunks
    const sp=v.length();if(sp>.3){const a=Math.atan2(v.x,v.z);if((b.pt-=dt)<=0){b.pt=.12;b.off=0;if(blocked(w,n.p,a,1.1)!==null){b.off=null;for(const o of[.6,-.6,1.2,-1.2,1.8,-1.8])if(blocked(w,n.p,a+o*b.side,1.1)===null){b.off=o*b.side;break}}}if(b.off===null)v.set(0,0,0);else if(b.off)v.set(Math.sin(a+b.off)*sp,0,Math.cos(a+b.off)*sp)}}
  n.vel.lerp(v,1-Math.exp(-dt*7));const mx=(n.vel.x+b.kb.x)*dt,mz=(n.vel.z+b.kb.z)*dt,ml=Math.hypot(mx,mz);b.kb.multiplyScalar(Math.exp(-dt*6));
  if(ml>1e-5){const a=Math.atan2(mx,mz),x=n.p.x+Math.sin(a)*.5,z=n.p.z+Math.cos(a)*.5;if(Math.abs(w.ground(x,z)-w.ground(n.p.x,n.p.z))<.75&&blocked(w,n.p,a,.38)===null){n.p.x+=mx;n.p.z+=mz}else{n.vel.multiplyScalar(.5);b.pt=0}}
  n.p.y+=(groundY(w,n.p.x,n.p.z,n.p.y+1.4)-n.p.y)*Math.min(1,dt*12);
  const s=Math.hypot(n.vel.x,n.vel.z);if(s>4.4&&!h.clip&&!(b.down>0)){yaw=Math.atan2(n.vel.x,n.vel.z);rate=8}n.yaw+=angD(n.yaw,yaw)*Math.min(1,dt*rate);n.speed=s;
  const f=dirOf(n.yaw),r=h.root;r.position.copy(n.p);r.rotation.set(0,n.yaw,0);r.updateMatrixWorld(true);h.update(dt,{speed:s,fwd:s>.3?THREE.MathUtils.clamp((n.vel.x*f.x+n.vel.z*f.z)/s,-1,1):1,side:s>.3?THREE.MathUtils.clamp((n.vel.x*f.z-n.vel.z*f.x)/s,-1,1):0});r.updateMatrixWorld(true);return true}
// An ally wears a boss down but leaves the last blow to the player. The more of them there are, the less each blow counts, so that a battle is not won without Arin
export function strike(e,n,d,dir,kb,at){if(e.dead)return;d/=1+.3*Math.max(0,allies(e.G).length-1);if(e.boss){d=Math.min(d*.6,e.hp-1);if(d<=0)return}e.hurt(d,dir,kb,'ally',at);if(!e.dead&&!e.boss&&Math.random()<.5&&able(n)){e.foe=n;e.foeT=e.G.time+2.5}}
function bolt(n,e,dmg){const g=n.G,p=n.h.b.handL.getWorldPosition(V()).add(dirOf(n.yaw).multiplyScalar(.25)),d=e.hitPoint().sub(p).normalize();g.shoot({p,v:d.multiplyScalar(27),r:.32,dmg,kind:'fire',own:'p',by:n});g.sound.play('fire',.6)}
// ---- a man of a crowd who steps out of the ranks to fight
export class Trooper{constructor(g,name,h,x,y,z,yaw){this.G=g;this.name=name;this.h=h;this.p=V(x,y,z);this.yaw=yaw;this.vel=V();this.speed=0;(g.troops??=new Set()).add(this)}
  get dead(){return this.b?.down>0}chest(){return this.p.clone().add(V(0,1.25*this.h.o.scale,0))}hurt(d,dir,kb=4){return hurtAlly(this,d,dir,kb)}end(){rest(this);this.G.troops.delete(this)}}
