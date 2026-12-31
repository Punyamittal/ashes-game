// Armies at a distance. Each kind is one low-detail body whose poses are baked into a texture and drawn as instances;
// the few nearest to the player are real characters. const c=await g.crowd({at:[x,z],kinds:['soldier','rider','goblin'],n:100,mood:'stand',to:[x,z],yaw}); c.mood('cheer'); c.remove()
import * as THREE from 'three';
import {Humanoid} from './anim.js';
import {heightAt} from './terrain.js';
import {loadAnimal,meshY} from './creatures2.js';
import {HorseRig,Rider} from './horse.js';
import {dress,gear,loadGoblins} from './goblins.js';
import {makeSword,angD} from './entities.js';
import {loadGLB} from './materials.js';
import {Trooper,fight} from './allies.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),rnd=(a=1,b)=>b==null?Math.random()*a:a+Math.random()*(b-a),SC={soldier:1,goblin:.69,rider:1};
const FLAT={mh_face:[.42,.25,.175],mh_hair:[.05,.034,.024],mh_teeth:0,mh_lash:0,mh_brow:0,mh_eye:0,mail:[.060,.060,.066],metal:null,fur:null};
// ---- one light body out of many detailed meshes: vertices that share a cell of the grid become one
class Body{
  constructor(){this.v=[];this.c=[];this.ix=[];this.f=0}
  add(root,cell,tint,face){root.updateMatrixWorld(true);root.traverse(o=>{if(!o.isMesh||!o.visible||o.isInstancedMesh)return;let p=o,vis=true;while(p){vis&&=p.visible;p=p.parent}if(!vis)return;
    const key=o.userData.mat||'',k=Object.keys(FLAT).find(q=>key.startsWith(q)),fc=k=='mh_face'&&face||(k?FLAT[k]:null);if(fc===0)return;const g=o.geometry,P=g.attributes.position,C=g.attributes.color,I=g.index,cl=!o.isSkinnedMesh?.012:cell*(/^(mh_face|metal|leather)/.test(key)?.75:/^hair|^mh_hair/.test(key)?1.7:1);
    const dim=/^metal/.test(key)?.38:1;const map=new Map(),at=new Int32Array(P.count),mc=[].concat(o.material)[0].color,sk=o.isSkinnedMesh;
    for(let i=0;i<P.count;i++){const id=Math.floor(P.getX(i)/cl)+','+Math.floor(P.getY(i)/cl)+','+Math.floor(P.getZ(i)/cl);let n=map.get(id);if(n==null){n=this.v.length;map.set(id,n);this.v.push({o,i,p:V(P.getX(i),P.getY(i),P.getZ(i)),sk});this.c.push([0,0,0,0])}at[i]=n;const c=this.c[n];const q=fc||[C?C.getX(i):.5,C?C.getY(i):.5,C?C.getZ(i):.5];c[0]+=q[0]*(fc?1:mc.r*dim)*tint;c[1]+=q[1]*(fc?1:mc.g*dim)*tint;c[2]+=q[2]*(fc?1:mc.b*dim)*tint;c[3]++}
    const seen=new Set(),m=I?I.count:P.count;for(let i=0;i<m;i+=3){const a=at[I?I.getX(i):i],b=at[I?I.getX(i+1):i+1],c=at[I?I.getX(i+2):i+2];if(a==b||b==c||a==c)continue;const s=[a,b,c].sort((x,y)=>x-y).join();if(seen.has(s))continue;seen.add(s);this.ix.push(a,b,c)}})}
  start(frames){const n=this.v.length;this.W=Math.min(2048,n);this.rows=Math.ceil(n/this.W);this.H=this.rows*frames;this.P=new Float32Array(this.W*this.H*4);this.N=new Float32Array(this.W*this.H*4)}
  // the pose as it stands now becomes the next frame
  snap(root,off){root.updateMatrixWorld(true);const q=V(),n=this.v.length,base=this.f*this.rows*this.W*4,P=this.P,N=this.N;for(let i=0;i<n;i++){const v=this.v[i];q.copy(v.p);if(v.sk){v.o.applyBoneTransform(v.i,q)}q.applyMatrix4(v.o.matrixWorld);if(off)q.sub(off);P[base+i*4]=q.x;P[base+i*4+1]=q.y;P[base+i*4+2]=q.z}
    const a=V(),b=V(),c=V(),g=(t,i)=>t.set(P[base+i*4],P[base+i*4+1],P[base+i*4+2]);for(let i=0;i<this.ix.length;i+=3){const x=this.ix[i],y=this.ix[i+1],z=this.ix[i+2];g(a,x);g(b,y);g(c,z);b.sub(a);c.sub(a);b.cross(c);for(const k of[x,y,z]){N[base+k*4]+=b.x;N[base+k*4+1]+=b.y;N[base+k*4+2]+=b.z}}
    for(let i=0;i<n;i++){const j=base+i*4,l=Math.hypot(N[j],N[j+1],N[j+2])||1;N[j]/=l;N[j+1]/=l;N[j+2]/=l}this.f++}
  done(clips){const n=this.v.length,g=new THREE.BufferGeometry(),col=new Float32Array(n*3),id=new Float32Array(n);for(let i=0;i<n;i++){const c=this.c[i];for(let k=0;k<3;k++)col[i*3+k]=c[k]/c[3];id[i]=i}
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(this.P.slice(0,n*4)).reduce((o,x,i)=>{if(i%4<3)o[(i>>2)*3+i%4]=x;return o},new Float32Array(n*3)),3));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(n*3),3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('vid',new THREE.BufferAttribute(id,1));g.setIndex(this.ix);
    const T=a=>{const t=new THREE.DataTexture(a,this.W,this.H,THREE.RGBAFormat,THREE.FloatType);t.needsUpdate=true;return t};const U={tP:{value:T(this.P)},tN:{value:T(this.N)},uS:{value:new THREE.Vector2(this.W,this.rows)}};
    const hook=m=>{m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
attribute float vid;attribute vec4 clip;uniform sampler2D tP,tN;uniform vec2 uS;vec4 bk(sampler2D t,float f){return texelFetch(t,ivec2(int(mod(vid,uS.x)),int(f*uS.y+floor(vid/uS.x))),0);}
vec3 pose(sampler2D t){float x=clip.w*clip.y,a=floor(x);return mix(bk(t,clip.x+mod(a,clip.y)).xyz,bk(t,clip.x+mod(a+1.,clip.y)).xyz,x-a);}`).replace('#include <beginnormal_vertex>','vec3 objectNormal=pose(tN);').replace('#include <begin_vertex>','vec3 transformed=pose(tP);')};m.customProgramCacheKey=()=>'crowd';return m};
    const m=hook(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,side:THREE.DoubleSide})),d=hook(new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}));this.v=null;this.P=this.N=null;return{g,m,d,clips,tris:this.ix.length/3,U}}
}
// which material each mesh had in the file, even after loadModel has replaced it
const tag=async names=>{for(const n of names){const G=await loadGLB(`/models/${n}.glb`),J=G.parser.json,A=G.parser.associations;G.scene.traverse(o=>{const a=o.isMesh&&A.get(o);if(a&&a.meshes!=null)o.userData.mat=J.materials[J.meshes[a.meshes].primitives[a.primitives||0].material]?.name||''})}};
const HUMAN={stand:[6,4.2],march:[16,0],cheer:[12,.95],fight:[14,1.25]},SPEED={soldier:1.35,goblin:1.45,rider:1.8};
function arm(h,kind,i=0){if(kind=='goblin')h.hand.R.add(gear(i%3?'spear':'knife'));else{const s=makeSword();h.hand.R.add(s)}}
function setPose(h,mood,kind){h.gesture=mood=='cheer'?'cheer':null;h.stance=mood=='stand'||mood=='march'||mood=='cheer'?(kind=='goblin'?'armed':null):'guard'}
// step the animation far enough to settle, then take frames over exactly one loop
function bakeHuman(g,kind){const h=new Humanoid(g.models[kind],{scale:SC[kind]});if(kind=='goblin')dress(h,0,0);arm(h,kind,1);h.seed=0;h.blink=99;h.ground=null;h.noIK=true;const B=new Body(),clips={};let total=0;for(const k in HUMAN)total+=HUMAN[k][0];h.update(1/60,{});B.add(h.root,kind=='goblin'?.040/SC[kind]*.9:.055,1,kind=='goblin'?[.215,.158,.104]:null);B.start(total);
  for(const k in HUMAN){const[N]=HUMAN[k];let[,T]=HUMAN[k];setPose(h,k,kind);h.clip=null;const sp=k=='march'?SPEED[kind]:0,upd=dt=>h.update(dt,{speed:sp});for(let i=0;i<80;i++)upd(1/60);
    if(k=='march'){let w=0;const p0=()=>h.phase-Math.floor(h.phase);let a=p0();while(w++<400){upd(1/120);const b=p0();if(b<a)break;a=b}let t=0;a=p0();const s=h.phase;let c=0;while(c++<800){upd(1/240);t+=1/240;const b=p0();if(b<a)break;a=b}T=t}
    if(k=='cheer')T=6.2832/6.6;const st=B.f;for(let i=0;i<N;i++){if(k=='fight'&&i==3){h.play('slash1',.9)}const n=Math.max(1,Math.round(T/N*120));for(let j=0;j<n;j++)upd(T/N/n);B.snap(h.root)}clips[k]=[st,N,T]}
  h.root.removeFromParent();return B.done(clips)}
function bakeRider(g,src){const r=new HorseRig(src,{coat:'brown',livery:'blue'}),h=new Humanoid(g.models.soldier,{}),who={h},H={r,yaw:0,v:0,pushCape(){}};h.seed=0;h.blink=99;r.ground=()=>0;h.ground=()=>0;r.place(0,0,0);const R=new Rider(H,who);H.rider=R;R.u=1;const root=new THREE.Group();r.mesh.sh?.forEach?.(o=>o.visible=false);root.add(r.root,h.root);let z=0;const step=(v,dt)=>{H.v=v;z+=v*dt;r.pos.set(0,0,z);r.foot=true;r.update(dt);r.root.updateMatrixWorld(true);R.n0=r.b.head.getWorldPosition(V()).z;R.update(dt)};
  for(let i=0;i<60;i++)step(0,1/60);const B=new Body();B.add(root,.080,1);const S={stand:[6,4,0],march:[16,0,SPEED.rider],cheer:[6,4,0],fight:[16,0,7]};let tot=0;for(const k in S)tot+=S[k][0];B.start(tot);const clips={},off=V();
  for(const k in S){let[N,T,v]=S[k];for(let i=0;i<150;i++)step(v,1/60);if(v)T=1/r.freq;const st=B.f;for(let i=0;i<N;i++){const n=Math.max(1,Math.round(T/N*120));for(let j=0;j<n;j++)step(v,T/N/n);off.set(0,0,z);B.snap(root,off)}clips[k]=[st,N,T]}
  return B.done(clips)}
const BAKED={};
export class Crowd{
  constructor(g,o){this.g=g;this.o={n:100,kinds:['soldier'],mood:'stand',real:12,...o};this.dead=false;this.near=[];this.men=[];this.sets={};this.t=0;this.k=0}
  async build(){const g=this.g,o=this.o,kinds=o.kinds.filter(k=>k!='rider'||g.models.soldier);for(const k of kinds)if(!BAKED[k]){if(k=='goblin'&&!g.models.goblin)await loadGoblins(g);const t=performance.now();BAKED[k]=k=='rider'?bakeRider(g,await loadAnimal('horse')):bakeHuman(g,k);BAKED[k].ms=performance.now()-t;await new Promise(r=>setTimeout(r,0))}
    if(this.dead)return this;const[cx,cz]=o.at,P=g.P.p,face=o.yaw??(o.to?Math.atan2(o.to[0]-cx,o.to[1]-cz):Math.atan2(P.x-cx,P.z-cz)),fx=Math.sin(face),fz=Math.cos(face),y0=heightAt(cx,cz),share=kinds.map(k=>k=='rider'?.5:1),sum=share.reduce((a,b)=>a+b,0);let row=0;
    kinds.forEach((k,ki)=>{const n=Math.round(o.n*share[ki]/sum),gap=k=='rider'?2.6:k=='goblin'?1.35:1.25,cols=Math.max(4,Math.round(Math.sqrt(n*2.4))),L=[];let made=0;for(let i=0;made<n&&i<n*3;i++){const c=i%cols,r=row+Math.floor(i/cols),j=k=='goblin'?.55:.13,sx=(c-(cols-1)/2)*gap+rnd(-j,j),sz=-r*gap*1.25+rnd(-j,j),x=cx+fz*sx+fx*sz,z=cz-fx*sx+fz*sz,y=meshY(x,z);if(Math.abs(y-y0)>7||Math.abs(heightAt(x+.6,z)-heightAt(x-.6,z))>1.1)continue;L.push({k,x,z,y,ty:y,yaw:face+rnd(-.12,.12),ox:x-cx,oz:z-cz,s:rnd(.95,1.05),ph:Math.random(),tr:rnd(.93,1.07),mood:o.mood,next:null,wait:0,real:null,gone:false});made++}row+=Math.ceil(n/cols)+1;
      const B=BAKED[k],im=new THREE.InstancedMesh(B.g.clone(),B.m,Math.max(1,L.length));im.customDepthMaterial=B.d;im.castShadow=im.receiveShadow=true;im.frustumCulled=false;im.count=L.length;const A=new THREE.InstancedBufferAttribute(new Float32Array(L.length*4),4);A.setUsage(THREE.DynamicDrawUsage);im.geometry.setAttribute('clip',A);im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);const c=new THREE.Color();L.forEach((m,i)=>{const q=rnd(.82,1.15);im.setColorAt(i,c.setRGB(q*rnd(.95,1.05),q,q*rnd(.92,1.05)))});g.scene.add(im);this.sets[k]={im,A,L,B};this.men.push(...L)});
    if(o.to){this.goal=o.to;if(o.mood=='march')this.dir=face}this.tick(1e-4);g.temps.push(dt=>{if(this.dead)return false;this.tick(dt);return true});return this}
  mood(m,to){this.o.mood=m;if(to)this.o.to=this.goal=to;for(const q of this.men){q.next=m;q.wait=rnd(.9)}return this}
  // An army that is led: it marches in the player's footsteps, some way behind, joins in when there is a fight and then marches on
  follow(dt){const g=this.g,o=this.o,P=g.P.p;if(g.cineOn)return;const E=g.enemies.some(e=>!e.dead);if(E){this.calm=0;o.mood='fight'}else{this.calm=(this.calm??9)+dt;if(this.calm>2.5)o.mood='march'}
    if((this.ft=(this.ft||0)-dt)>0)return;this.ft=.4;const T=g.trail,b=T?.findLast(t=>Math.hypot(t.x-P.x,t.z-P.z)>13),c=this.goal;
    // take the next step only once Arin has really moved on, so that nobody walks backwards
    if(b&&(!c||Math.hypot(c[0]-P.x,c[1]-P.z)>15))this.goal=[b.x,b.z];
    if(!this.goal)return;const[gx,gz]=this.goal,GB=V(gx,0,gz);for(const m of this.men){if(m.t)continue;const tx=gx+m.ox*.8,tz=gz+m.oz*.8,l=Math.hypot(tx-m.x,tz-m.z);if(l>3&&m.mood!='march'&&!m.next&&(!E||l>14)){m.next='march';m.wait=rnd(.7)}
      // whoever has fallen far behind catches up while nobody is looking
      if(l>38&&!m.real){const y=meshY(tx,tz);if(Math.abs(y-heightAt(gx,gz))<9&&!g.seen({x:m.x,y:m.y,z:m.z},3)&&!g.seen({x:tx,y,z:tz},3)){m.x=tx;m.z=tz;m.y=m.ty=y;m.mood='stand'}}}}
  tick(dt){if(this.o.lead)this.follow(dt);this.t+=dt;const g=this.g,P=g.P.p,o=this.o,M=new THREE.Matrix4(),Q=new THREE.Quaternion(),UP=V(0,1,0),S=V(),p=V(),cp=g.cam.position;this.k++;
    for(const k in this.sets){const{im,A,L,B}=this.sets[k];for(let i=0;i<L.length;i++){const m=L[i];if(m.next&&(m.wait-=dt)<=0){m.mood=m.next;m.next=null}
        m.run=1;if(m.mood=='march'&&this.goal&&!m.t){const w0=o.lead?.8:1,tx=this.goal[0]+m.ox*w0,tz=this.goal[1]+m.oz*w0,dx=tx-m.x,dz=tz-m.z,l=Math.hypot(dx,dz);if(l<.5){m.mood='stand'}else{const w=Math.atan2(dx,dz);let e=(w-m.yaw)%6.2832;e=e>3.1416?e-6.2832:e<-3.1416?e+6.2832:e;m.yaw+=e*Math.min(1,dt*2);if(o.lead)m.run=1+Math.min(k=='rider'?2.6:1.2,Math.max(0,(l-3)*.2));const v=SPEED[k]*m.s*m.run*Math.min(1,l*.8+.2);m.x+=Math.sin(m.yaw)*v*dt;m.z+=Math.cos(m.yaw)*v*dt}}
        if((this.k+i)%6==0)m.ty=meshY(m.x,m.z);m.y+=(m.ty-m.y)*Math.min(1,dt*9);const gal=k=='rider'&&m.mood=='march'&&m.run>2.2,c=B.clips[gal?'fight':m.mood]||B.clips.stand;m.ph=(m.ph+dt/c[2]*(gal?SPEED.rider*m.run/7:m.mood=='march'?m.run:m.tr))%1;A.setXYZW(i,c[0],c[1],0,m.ph);
        M.compose(p.set(m.x,m.real||(!g.cineOn&&Math.abs(m.y+1.2-cp.y)<2.5&&Math.hypot(m.x-cp.x,m.z-cp.z)<(k=='rider'?2.6:1.1))?-500:m.y,m.z),Q.setFromAxisAngle(UP,m.yaw),S.setScalar(m.s));im.setMatrixAt(i,M)}
      A.needsUpdate=true;im.instanceMatrix.needsUpdate=true}
    // real people for the nearest few (never riders: those are Stable's work)
    if((this.rt=(this.rt||0)-dt)<=0){this.rt=.35;const L=this.men.filter(m=>m.k!='rider').map(m=>[Math.hypot(m.x-P.x,m.z-P.z)-(m.real?2.5:0),m]).filter(q=>q[0]<17).sort((a,b)=>a[0]-b[0]).slice(0,o.real).map(q=>q[1]),W=new Set(L);for(const m of this.men)if(m.t)W.add(m);for(const m of this.men)if(m.real&&!W.has(m))this.free(m);let made=0;for(const m of L)if(!m.real&&made++<2)this.take(m)}
    const war=this.war(dt);for(const m of this.men)if(m.real&&!(war&&this.step(m,dt))){const h=m.real;if(h.cMood!=m.mood){h.cMood=m.mood;setPose(h,m.mood,m.k)}if(m.mood=='fight'&&!h.clip&&Math.random()<dt*.6)h.play(m.k=='goblin'?'gobStab':'slash1',.9);h.root.position.set(m.x,m.y,m.z);h.root.rotation.y=m.yaw;h.lookAt=Math.hypot(m.x-P.x,m.z-P.z)<9?g.P.chest():null;h.root.updateMatrixWorld(true);h.update(dt,{speed:m.mood=='march'?SPEED[m.k]*m.s*(m.run||1):0})}}
  // while there are enemies about, up to four men run in from the ranks and fight; afterwards they walk back
  war(dt){const g=this.g,E=g.enemies.filter(e=>!e.dead),on=E.length&&!g.cineOn&&this.o.mood=='fight';this.E=E;if(!on&&!this.out)return false;if(on&&(this.wt=(this.wt||0)-dt)<=0){this.wt=.5;const T=this.men.filter(m=>m.t),near=m=>Math.min(...E.map(e=>Math.hypot(e.p.x-m.x,e.p.z-m.z)));
      // soldiers and goblins in turn, two at a time, so that both peoples are seen fighting
      const L=T.length<4?this.men.filter(m=>m.k!='rider'&&!m.t).map(m=>[near(m)+3*T.filter(t=>t.k==m.k).length*(this.o.kinds.length>1?4:0),m,near(m)]).filter(q=>q[2]<42&&Math.hypot(q[1].x-g.P.p.x,q[1].z-g.P.p.z)<46).sort((a,b)=>a[0]-b[0]).slice(0,Math.min(2,4-T.length)):[];
      // nobody swings at empty air: those with no enemy near cheer the others on
      for(const m of this.men)if(!m.t&&!m.next&&!(this.o.lead&&m.mood=='march')){const w=near(m)<8?'fight':'cheer';if(m.mood!=w){m.next=w;m.wait=rnd(1.2)}}
      for(const [,m] of L){if(!m.real)this.take(m);m.hx??=m.x;m.hz??=m.z;m.t=new Trooper(g,m.k,m.real,m.x,m.y,m.z,m.yaw);this.out=true}}return true}
  step(m,dt){const t=m.t;if(!t){if(m.mood=='fight'&&this.E.length){let b=null,s=14;for(const e of this.E){const l=Math.hypot(e.p.x-m.x,e.p.z-m.z);if(l<s){s=l;b=e}}if(b)m.yaw+=angD(m.yaw,Math.atan2(b.p.x-m.x,b.p.z-m.z))*Math.min(1,dt*3)}return false}
    if(fight(t,dt)){m.x=t.p.x;m.y=m.ty=t.p.y;m.z=t.p.z;m.yaw=t.yaw;return true}
    // a led army has no fixed place to go back to: he simply marches on with the others
    const back=this.o.lead&&!t.b,dx=m.hx-m.x,dz=m.hz-m.z,l=Math.hypot(dx,dz),h=m.real;if(l<.25||back){t.end();m.t=null;m.hx=m.hz=null;h.cMood=null;this.out=this.men.some(q=>q.t);return false}
    if(t.b)return this.stand(m,h,dt,0);m.yaw+=angD(m.yaw,Math.atan2(dx,dz))*Math.min(1,dt*4);const v=Math.min(1.7,l*2+.3);m.x+=Math.sin(m.yaw)*v*dt;m.z+=Math.cos(m.yaw)*v*dt;t.p.set(m.x,m.y,m.z);t.yaw=m.yaw;return this.stand(m,h,dt,v)}
  stand(m,h,dt,v){h.root.position.set(m.x,m.y,m.z);h.root.rotation.y=m.yaw;h.root.updateMatrixWorld(true);h.update(dt,{speed:v});return true}
  take(m){const pool=this.pool??={};let h=(pool[m.k]??=[]).pop();if(!h){h=new Humanoid(this.g.models[m.k],{scale:SC[m.k]});if(m.k=='goblin')dress(h,Math.random()*4|0,Math.random()*4|0);arm(h,m.k,Math.random()*3|0);h.ground=(x,z)=>this.g.world.ground(x,z);this.g.scene.add(h.root)}h.root.scale.setScalar(SC[m.k]*m.s);h.root.visible=true;h.cMood=null;h.phase=m.ph;m.real=h}
  free(m){if(m.t){m.t.end();m.t=null}m.real.root.visible=false;(this.pool[m.k]??=[]).push(m.real);m.real=null}
  remove(){if(this.dead)return;this.dead=true;for(const m of this.men)if(m.real)this.free(m);for(const k in this.pool||{})for(const h of this.pool[k])h.root.removeFromParent();for(const k in this.sets){const{im}=this.sets[k];im.removeFromParent();im.geometry.dispose();im.dispose()}}
}
// The story may call this without waiting: mood() and remove() work at once
export function installCrowd(g){const ready=tag(['soldier','goblin','horse']);ready.catch(e=>console.error('crowd',e));g.crowd=o=>{const c=new Crowd(g,o);c.ready=ready.then(()=>c.build());c.ready.catch(e=>console.error('crowd',e));return c};return ready}
