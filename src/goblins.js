// The mountain goblins: fighters (spear, knife, sling), their chief Skarn, and camp folk. Same interface as Ghoul, so g.fight works unchanged.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {Humanoid,CLIPS,loadModel} from './anim.js';
import {Ghoul,NPC,Mover} from './entities.js';
import {loadGLB} from './materials.js';
import {foe,arms} from './allies.js';
const Enemy=Object.getPrototypeOf(Ghoul),V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),rnd=(a=1,b)=>b==null?Math.random()*a:a+Math.random()*(b-a),angD=(a,b)=>{let d=(b-a)%(Math.PI*2);if(d>Math.PI)d-=Math.PI*2;if(d<-Math.PI)d+=Math.PI*2;return d},dirOf=y=>V(Math.sin(y),0,Math.cos(y));
const SIZE=.69;                     // the models are built at human bone length; this makes a goblin about 1.3 m
Object.assign(CLIPS,{
 gobThrust:{d:.86,hit:[.44,.56],k:[[0,{}],[.34,{uR:[-.55,.30,0],lR:[1.75,0],hR:[.35,0,0],uL:[.75,.10,0],lL:[.70,0],spine:[.10,-.35,0],chest:[.02,-.45,0],hips:[0,-.2,0],tL:[.65,.12,0],kL:[.85],tR:[-.15,.12,0],kR:[.6]}],[.47,{uR:[1.10,-.05,0],lR:[.15,0],hR:[1.20,0,0],uL:[.3,.35,0],lL:[.9,0],spine:[.34,.30,0],chest:[.14,.42,0],hips:[0,.25,0],head:[-.35,0,0],tL:[1.0,.1,0],kL:[1.0],tR:[-.55,.1,0],kR:[.3]}],[.86,{}]]},
 gobStab:{d:.62,hit:[.30,.42],k:[[0,{}],[.22,{uR:[1.5,.9,-.3],lR:[1.7,0],spine:[.10,-.35,0],chest:[.05,-.4,0],tL:[.6,.12,0],kL:[.9],kR:[.7]}],[.33,{uR:[1.0,-.45,.2],lR:[.4,0],hR:[.7,0,0],spine:[.42,.30,0],chest:[.2,.4,0],head:[-.4,0,0],tL:[.9,.1,0],kL:[1.0],tR:[-.45,.1,0],kR:[.4]}],[.62,{}]]},
 gobSling:{d:1.5,hit:[1.02,1.04],k:[[0,{}],[.30,{uR:[2.35,.55,0],lR:[1.25,0],uL:[.9,.3,0],lL:[.4,0],spine:[-.05,-.30,0],chest:[-.05,-.3,0],tL:[.3,.12,0],kL:[.4]}],[.85,{uR:[2.55,.70,0],lR:[1.45,0],uL:[1.1,.2,0],lL:[.3,0],spine:[-.10,-.35,0],chest:[-.10,-.35,0],tL:[.35,.12,0],kL:[.4]}],[1.05,{uR:[1.35,-.05,0],lR:[.15,0],uL:[.2,.4,0],spine:[.30,.35,0],chest:[.15,.35,0],tL:[.7,.1,0],kL:[.7],tR:[-.4,.1,0]}],[1.5,{}]]}});
// ---- looks: a few skin and hide tones over one model
const TONES=[[1,1,1],[.80,.84,.88],[1.12,.98,.84],[.90,.80,.72]],HIDES=[[1,1,1],[.70,.74,.80],[1.25,1.05,.80],[.62,.52,.46]],VM=new Map();
const vary=(m,k,c)=>{const id=m.uuid+k;if(!VM.has(id)){const n=m.clone();n.onBeforeCompile=m.onBeforeCompile;n.customProgramCacheKey=m.customProgramCacheKey;n.color.multiply(new THREE.Color(...c));VM.set(id,n)}return VM.get(id)};
export function dress(h,i=0,j=i){const t=TONES[i%TONES.length],c=HIDES[j%HIDES.length];h.root.traverse?.(o=>{const k=o.isMesh&&o.userData.gk;if(k=='hide')o.material=vary(o.material,'h'+j%HIDES.length,c);else if(k=='skin')o.material=vary(o.material,'t'+i%TONES.length,t);else if(k=='fur')o.material=calm(o.material);else if(k=='eye')o.material=vary(o.material,'e',[1.15,.80,.34])});return h}
// fur strips end in a point without a usable normal; without a cap they flash white
const calm=m=>{const id=m.uuid+'c';if(!VM.has(id)){const n=m.clone();n.roughness=.8;n.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(vec3(.02),min(outgoingLight,vec3(1.)),lessThan(abs(outgoingLight),vec3(1e4)));\n#include <opaque_fragment>')};n.customProgramCacheKey=()=>'gobfur';VM.set(id,n)}return VM.get(id)};
// ---- weapons, made from scraps
let WM;const wm=()=>WM??={wood:new THREE.MeshStandardMaterial({color:'#4a3524',roughness:.85}),iron:new THREE.MeshStandardMaterial({color:'#6d665e',metalness:.9,roughness:.55}),edge:new THREE.MeshStandardMaterial({color:'#a9aaa8',metalness:1,roughness:.35}),cord:new THREE.MeshStandardMaterial({color:'#57432c',roughness:.95})};
const put=(g,ge,m,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>{const o=new THREE.Mesh(ge,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=true;g.add(o);return o};
const blade=(pts,t)=>{const s=new THREE.Shape(pts.map(p=>new THREE.Vector2(...p)));const g=new THREE.ExtrudeGeometry(s,{depth:t,bevelEnabled:true,bevelSize:t*.8,bevelThickness:t*.5,bevelSegments:1});g.translate(0,0,-t/2);return g.rotateY(-Math.PI/2).rotateX(0)};   // shape x runs along +z
export function gear(kind){const g=new THREE.Group(),m=wm();
  if(kind=='spear'){put(g,new THREE.CylinderGeometry(.013,.016,1.75,8),m.wood,0,0,.22,Math.PI/2);put(g,blade([[0,-.012],[.05,-.034],[.23,0],[.05,.034],[0,.012]],.005),m.edge,0,0,1.09);for(let i=0;i<4;i++)put(g,new THREE.TorusGeometry(.017,.004,5,10),m.cord,0,0,1.02+i*.017)}
  else if(kind=='knife'){put(g,new THREE.CylinderGeometry(.014,.016,.13,8),m.wood,0,0,0,Math.PI/2);put(g,blade([[0,-.020],[.24,-.026],[.36,.016],[.20,.022],[0,.018]],.004),m.edge,0,0,.065)}
  else if(kind=='sling'){for(const s of[1,-1])put(g,new THREE.CylinderGeometry(.004,.004,.46,5),m.cord,.012*s,-.23,0,0,0,.03*s);put(g,new THREE.SphereGeometry(.034,10,8),m.iron,0,-.47,0);g.userData.swing=1}
  else{put(g,new THREE.CylinderGeometry(.018,.022,.62,8),m.wood,0,0,.05,Math.PI/2);put(g,blade([[0,-.05],[.10,-.15],[.52,-.13],[.60,.02],[.40,.045],[0,.035]],.010),m.iron,0,0,.32);for(let i=0;i<5;i++)put(g,new THREE.TorusGeometry(.024,.006,6,12),m.cord,0,0,-.12+i*.05)}
  if(kind=='cleaver')g.scale.setScalar(.82);return g}
arms.gear=gear;
export class Goblin extends Enemy{
  constructor(g,x,z,o={}){super();this.G=g;const big=o.s>.9;this.s=(o.s||.8)/.8*rnd(.96,1.05);this.role=o.role||(big?'spear':['spear','knife','spear','sling'][(g._gobN=(g._gobN||0)+1)%4]);const sc=SIZE*this.s;
    this.m=new Mover(g.world,V(x,g.world.ground(x,z)+.05,z),.26*this.s,1.28*this.s);this.h=dress(new Humanoid(g.models[o.model||'goblin'],{base:o.model?'brute':'armed',scale:sc,stride:.95}),o.tone??(Math.random()*4|0),o.hide??(Math.random()*4|0));
    this.h.ground=(x,z)=>g.world.ground(x,z);this.h.stamp=(x,z,y)=>g.world.stamp?.(x,z,.12*sc,.04,y);g.scene.add(this.h.root);this.w=gear(this.role);this.h.hand.R.add(this.w);
    this.hp=this.max=o.hp||42;this.dmg=o.dmg||7;this.yaw=o.yaw??rnd(6.28);this.cd=rnd(.6,2);this.rad=0;this.sp=rnd(4.3,5.0);this.st=0;this.slow=0;this.rise=o.rise?.7:0;this.back=0;this.turnT=rnd(1,3);this.cw=Math.random()<.5?1:-1;this.blood=[.42,.05,.03];this.name=o.name||'Goblin'}
  get p(){return this.m.p}hitPoint(){return this.p.clone().add(V(0,.85*this.s,0))}
  stagger(t){this.st=t;this.h.clip=null;this.h.play('hurt',.6)}
  onHurt(d,dir,kb,type){this.m.kb.addScaledVector(dir,kb*1.15);if(!this.h.clip||type=='push'||kb>5||Math.random()<.75){this.h.clip=null;this.h.play('hurt');this.st=Math.max(this.st,type=='push'?1:.34)}this.back=Math.max(this.back,.9)}
  die(dir,kb){this.m.dispose();this.h.ragdoll(this.G.world.pw,V(dir.x*(3+kb*.7),2.0+kb*.22,dir.z*(3+kb*.7)));this.gone=9}
  remove(){if(!this.dead)this.m.dispose();this.h.dispose(this.G.world.pw)}
  // a stone from the sling: small, quick, seen coming
  stone(P,l){const g=this.G,q=this.h.b.handR.getWorldPosition(V()),t=l/19,T=P.p.clone().addScaledVector(P.vel,t*.5).add(V(0,1.1,0)),v=T.sub(q).divideScalar(t);v.y+=4.9*t;const m=new THREE.Mesh(Goblin.SG??=new THREE.DodecahedronGeometry(.045,1),wm().iron);m.position.copy(q);m.castShadow=true;g.scene.add(m);let life=2.5;
    g.temps.push(dt=>{life-=dt;v.y-=9.8*dt;const s=v.length()*dt,d=v.clone().normalize(),c=P.chest();let end=life<=0;if(!P.dead&&m.position.distanceTo(c)<.55){P.hurt(this.dmg,d.clone().setY(0).normalize(),3,this);end=true}else if(g.world.pw.castRay(new RAPIER.Ray(m.position,d),s,true,RAPIER.QueryFilterFlags.EXCLUDE_KINEMATIC)){g.fx.dust(m.position.clone(),.25,3);end=true}if(end){m.removeFromParent();return false}m.position.addScaledVector(v,dt);return true})}
  think(dt,ts,d,l,v){const g=this.G,h=this.h,P=foe(this),c=h.clip,ux=d.x/(l||1),uz=d.z/(l||1);
    if(c&&c.name!='hurt'){if(c.t<c.hit[0]*.85)this.yaw+=angD(this.yaw,Math.atan2(d.x,d.z))*Math.min(1,dt*5);const thrown=this.role=='sling';if(!thrown&&c.t<c.hit[0]&&l>1.2)v.copy(dirOf(this.yaw)).multiplyScalar(this.role=='spear'?2.0:3.4);
      if(!this.done&&c.t>=c.hit[0]){this.done=true;g.sound.play('swing',.5);if(thrown)this.stone(P,l);else{const f=dirOf(this.yaw),R=(this.role=='spear'?2.5:1.75)*Math.sqrt(this.s);if(l<R&&(d.x*f.x+d.z*f.z)/l>.55&&Math.abs(d.y)<1.6)P.hurt(this.dmg,f,3.5,this)}this.back=rnd(1.0,1.9);this.cw*=Math.random()<.4?-1:1}return}
    this.yaw+=angD(this.yaw,Math.atan2(d.x,d.z))*Math.min(1,dt*8*ts);this.back-=dt;if((this.turnT-=dt)<0){this.turnT=rnd(1.5,4);this.cw*=-1}
    if(this.role=='sling'){const near=l<6.5;if(near)v.set(-ux,0,-uz).multiplyScalar(3.6);else if(l>15)v.set(ux,0,uz).multiplyScalar(this.sp*.9);else v.set(uz*this.cw,0,-ux*this.cw).multiplyScalar(.8);
      if(this.cd<=0&&l>4.5&&l<19&&g.enemies.filter(e=>e!=this&&!e.dead&&e.h?.clip?.name=='gobSling').length<1){h.play('gobSling',ts);this.done=false;this.cd=rnd(3,4.8);v.set(0,0,0)}return}
    // two at a time come in; the others circle just out of reach, and whoever has struck jumps back
    const busy=g.enemies.filter(e=>e!=this&&!e.dead&&e.foe===P&&(e.go||(e.h?.clip&&e.h.clip.name!='hurt'))).length,R=this.role=='spear'?2.2:1.5;if(this.back>0||l>9||this.st>0)this.go=false;else if(this.cd<=0&&busy<2)this.go=true;
    if(this.go){if(l<R){this.go=false;h.play(this.role=='spear'?'gobThrust':'gobStab',ts*rnd(.95,1.1));this.done=false;this.cd=rnd(1.4,2.8);if(Math.random()<.5)g.sound.play('growl',.45)}else v.set(ux,0,uz).multiplyScalar(this.sp);return}
    if(this.back>0&&l<4.6)v.set(-ux+uz*.5*this.cw,0,-uz-ux*.5*this.cw).multiplyScalar(3.7);else if(l>6)v.set(ux,0,uz).multiplyScalar(this.sp*(l>10?1.1:.7));else{const k=(l-4.4)*.9;v.set(ux*k+uz*1.5*this.cw,0,uz*k-ux*1.5*this.cw)}}
  update(dt){const g=this.G,h=this.h,P=this.dead?g.player:foe(this);if(this.dead){h.updateRagdoll(dt,g.world.pw);this.gone-=dt;if(this.gone<1.6)h.root.position.y-=dt*.45;if(this.gone<=0){h.dispose(g.world.pw);return false}return true}
    this.slow=Math.max(0,this.slow-dt);const ts=this.slow>0?.35:1,d=V().subVectors(P.p,this.p),l=Math.hypot(d.x,d.z),v=V();this.cd-=dt*ts;this.st-=dt;
    if(this.rise>0){if(!this.hop){this.hop=1;this.m.vy=4.2;this.m.grounded=false}this.rise-=dt}else if(this.st<=0&&!P.dead&&g.aggro&&(this.seen||l<30)){this.seen=true;this.think(dt,ts,d,l,v)}
    for(const e of g.enemies)if(e!=this&&!e.dead&&e.p){const q=V().subVectors(this.p,e.p);q.y=0;const k=q.length();if(k<1.0&&k>.01)v.addScaledVector(q,(1.0-k)/k*4)}
    this.m.move(v.multiplyScalar(ts),dt);this.vs=(this.vs||0)+(Math.hypot(v.x,v.z)-(this.vs||0))*Math.min(1,dt*8);const f=dirOf(this.yaw),fw=v.x*f.x+v.z*f.z,sd=v.x*f.z-v.z*f.x;h.lookAt=P.chest();h.root.position.copy(this.p);h.root.rotation.y=this.yaw;h.root.updateMatrixWorld(true);h.update(dt*ts,{speed:this.vs,fwd:this.vs>.1?fw/Math.max(this.vs,.1):1,side:this.vs>.1?sd/Math.max(this.vs,.1):0});
    if(this.w.userData.swing){const c=h.clip;this.w.rotation.set(c?.name=='gobSling'&&c.t<c.hit[0]?-c.t*17:Math.sin(h.t*2)*.12,0,0)}return true}
}
// The chief. Slow to anger, reads the fight, never flees.
export class Skarn extends Goblin{
  constructor(g,x,z,o={}){super(g,x,z,{s:.80*.82/SIZE,hp:o.hp||380,dmg:o.dmg||15,model:'skarn',role:'cleaver',tone:0,hide:0,name:'Skarn',...o});this.boss=true;this.hard=true;this.sp=3.3;this.poise=0}
  onHurt(d,dir,kb,type){this.poise+=d;this.m.kb.addScaledVector(dir,kb*.35);if(this.poise>75||type=='push'&&!this.h.clip){this.poise=0;this.h.clip=null;this.h.play('hurt',.6);this.st=.8}}
  think(dt,ts,d,l,v){const g=this.G,h=this.h,P=foe(this),c=h.clip,ux=d.x/(l||1),uz=d.z/(l||1);
    if(c&&c.name!='hurt'){if(c.t<c.hit[0]*.7)this.yaw+=angD(this.yaw,Math.atan2(d.x,d.z))*Math.min(1,dt*4);if(c.t<c.hit[0]&&l>1.7)v.copy(dirOf(this.yaw)).multiplyScalar(2.6);
      if(!this.done&&c.t>=c.hit[0]){this.done=true;g.sound.play('swing',1.4);const f=dirOf(this.yaw);if(l<2.7&&(d.x*f.x+d.z*f.z)/l>(c.name=='slash3'?.6:.1)&&Math.abs(d.y)<1.8)P.hurt(this.dmg*(c.name=='slash3'?1.5:1),f,c.name=='slash3'?9:6,this);if(c.name=='slash3'){g.fx.dust(this.p.clone().addScaledVector(f,1.5),1,8);g.fx.shake=Math.max(g.fx.shake,.18)}if(c.name=='slash1'&&Math.random()<.6)this.next='slash2'}return}
    this.yaw+=angD(this.yaw,Math.atan2(d.x,d.z))*Math.min(1,dt*5*ts);const go=(n,r)=>{h.play(n,r*ts*(this.hp<this.max*.45?1.18:1));this.done=false;this.cd=rnd(1.1,2.1)};
    if(this.next&&l<3.2){go(this.next,.85);this.next=null}else if(this.cd<=0&&l<2.5)Math.random()<.38?go('slash3',.62):go('slash1',.72);else if(l>2.1)v.set(ux,0,uz).multiplyScalar(this.sp*(l>7?1.25:.8));else v.set(uz*this.cw,0,-ux*this.cw).multiplyScalar(.9)}
}
// Somebody of the camp who does not fight: an ordinary NPC (walk, talk, gestures) in a goblin's body
export function folk(g,o={}){const n=new NPC(g,o.model||'goblin',{scale:(o.scale||SIZE)*(o.model?1:rnd(.95,1.05)),...(o.npc||{})});dress(n.h,o.tone??(o.model?0:Math.random()*4|0),o.hide??(o.model?0:Math.random()*4|0));if(o.gear)n.h.hand.R.add(gear(o.gear));return n}
export async function loadGoblins(g){for(const n of['goblin','skarn','ugga']){const src=await loadGLB(`/models/${n}.glb`);src.scene.traverse(o=>{if(o.isMesh&&!o.userData.gk&&!o.userData.ok)o.userData.gk=/^(skin|mh_face)/.test(o.material.name)?'skin':/^(cloth|leather)/.test(o.material.name)?'hide':o.material.name.startsWith('hair')?'fur':o.material.name.startsWith('mh_eye')?'eye':'-'});g.models[n]=await loadModel(n)}g.Goblin=Goblin;g.Skarn=Skarn;g.goblinFolk=o=>folk(g,o)}
