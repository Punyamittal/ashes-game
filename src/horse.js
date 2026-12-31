// The horse: a rig driven by footfalls (walk, trot, canter, gallop, jump), a rider who absorbs the gait, and the stable that owns them.
// Game use: this.horse=spawnStable(this) after loading, this.horse.update(dt) once per step. Everything else is optional, see HOOKS.md.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {QuadRig,SPEC,loadAnimal,looks,meshY} from './creatures2.js';
import {charMaterial} from './materials.js';
import {Mover,groundY,dirOf,yawTo,angD} from './entities.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),{clamp,lerp}=THREE.MathUtils,PI=Math.PI,TAU=PI*2,fr=x=>x-Math.floor(x),sst=x=>{x=x<0?0:x>1?1:x;return x*x*(3-2*x)},ss=(a,b,x)=>sst((x-a)/(b-a)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt)),rnd=(a=0,b=1)=>a+Math.random()*(b-a);
const QA=()=>new THREE.Quaternion(),E=new THREE.Euler(),q1=QA(),q2=QA(),q3=QA(),v1=V(),v2=V(),v3=V(),UP=V(0,1,0),C1=x=>Math.cos(x*TAU);
SPEC.horse={r:1.75,cy:1.1,clr:[.095,.105],neckRest:0,lk:[1.25,.6],fRoll:.75};
const GAIT={ // touchdown LH RH LF RF, share of the stride on the ground, for the left lead; the right lead is its mirror half a stride on
  walk:{o:[.30,.80,.55,.05],b:.63},trot:{o:[.30,.80,.80,.30],b:.42},canter:{o:[.30,1.0,.58,.30],b:.40},gallop:{o:[.12,1.0,.52,.38],b:.27}},ORD=['walk','trot','canter','gallop'],UPV=[2.7,5.4,9.0],DNV=[2.2,4.7,8.2];
const mirror=o=>[fr(o[1]+.5),fr(o[0]+.5),fr(o[3]+.5),fr(o[2]+.5)];
const strideOf=v=>v<.6?.9:.98+v*.418;
const zx=(q,d,t)=>{const cz=Math.cos(d/2),sz=Math.sin(d/2),cx=Math.cos(t/2),sx=Math.sin(t/2);return q.set(cz*sx,sz*sx,sz*cx,cz*cx)};
export const COATS={cinder:{tint:[2.1,1.75,1.4],hair:'#231b17'},bay:{tint:[2.9,2.6,2.3],hair:'#2a211c'},brown:{tint:[1.9,2.2,2.5],hair:'#1f1916'},black:{tint:[.60,1.0,1.7],hair:'#17151a'},chestnut:{tint:[4.0,3.5,2.9],hair:'#6d3c1e'},dun:{tint:[5.2,7.2,7.6],hair:'#33291f'},grey:{white:.72,hair:'#a9adb3'}};   // tints multiply the dark bay base; white markings are capped in the shader
const LIVERY={red:'#a3271f',blue:'#3f5f93',green:'#55703f',grey:'#8f8a80',ochre:'#b0813a'},MC={};
const M_=(k,f)=>MC[k]??=f();
function matsFor(coat='bay',livery='red'){const c=COATS[coat]||COATS.bay,S=looks.furSet('horse-'+coat,{rimK:.12,frost:.04,white:c.white||0,eyeK:0});if(!S.done){S.done=1;for(const m of[S.skin,S.far,...S.sh]){m.roughness=1;const c0=m.onBeforeCompile,k0=m.customProgramCacheKey();m.onBeforeCompile=(s,r)=>{c0(s,r);s.fragmentShader=s.fragmentShader.replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectDiffuse*=2.6;').replace('#include <roughnessmap_fragment>','diffuseColor.rgb=min(diffuseColor.rgb,vec3(.50,.48,.45));\n#include <roughnessmap_fragment>')};m.customProgramCacheKey=()=>k0+'h';if(c.tint)m.color.setRGB(...c.tint)}}
  return{...S,hair:M_('h'+coat,()=>{const m=charMaterial('hair').clone();m.color=new THREE.Color(c.hair).multiplyScalar(2.3);m.roughness=.82;m.alphaTest=.3;const U=m.userData.u={uSnow:{value:0}};m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRp=position;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uSnow;varying vec3 vRp;').replace('#include <alphatest_fragment>','{float n=sin(vRp.x*190.+sin(vRp.y*120.)*2.)*sin(vRp.y*150.+vRp.z*110.)*.5+.5;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92),smoothstep(1.02-uSnow*.75,1.15-uSnow*.55,n));}\n#include <alphatest_fragment>').replace('#include <lights_fragment_end>','#include <lights_fragment_end>\nreflectedLight.indirectDiffuse*=2.2;').replace('#include <opaque_fragment>','outgoingLight=mix(vec3(.02),min(outgoingLight,vec3(1.1)),lessThan(abs(outgoingLight),vec3(1e4)));\n#include <opaque_fragment>')};m.customProgramCacheKey=()=>'hsnow';return m}),leather:M_('le',()=>charMaterial('leather')),metal:M_('me',()=>{const m=charMaterial('metal').clone();m.roughness=.5;const o0=m.onBeforeCompile;m.onBeforeCompile=(s,r)=>{o0?.call(m,s,r);s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(vec3(.02),min(outgoingLight,vec3(1.4)),lessThan(abs(outgoingLight),vec3(1e4)));\n#include <opaque_fragment>')};m.customProgramCacheKey=()=>'hmetal';return m}),cloth:M_('c'+livery,()=>{const m=charMaterial('cloth').clone();m.onBeforeCompile=()=>{};m.color=new THREE.Color(LIVERY[livery]||livery).multiplyScalar(.80);m.side=THREE.DoubleSide;return m})}}

export class HorseRig extends QuadRig{
  constructor(src,o={}){super(src,'horse',{...o,mats:o.mats||matsFor(o.coat,o.livery)});this.g='walk';this.gw={walk:1,trot:0,canter:0,gallop:0};this.lead=0;this.off=[...GAIT.walk.o];this.mane=[0,1,2,3].map(()=>[0,0,0,0]);this.tl=[0,1,2,3,4].map(()=>[0,0,0,0]);this.sw=0;this.swT=rnd(2,6);this.stir=[[0,0],[0,0]];this.chv=0;this.wind=V(1,0,.4);this.toss=0;this.lift=0;this.airT=0;this.vy=0;this.rollN=this.pitchN=0;this.bobN=0;this.hipP=0}
  setMats(M){super.setMats(M);for(const k of['hair','leather','metal','cloth'])this.mesh[k]?.forEach(o=>o.material=M[k])}
  setLod(l){super.setLod(l<1?1:l+1)}
  bare(on=true){for(const k of['leather','metal','cloth'])this.mesh[k]?.forEach(o=>o.visible=!on)}
  update(dt){
    if(dt<=0)return;const S=this.S,p=this.pos,b=this.b,A=this.abs,P=this.pose,T=this.tg,h=this.h;this.t+=dt;const t=this.t,air=this.airT>0;
    const ivx=(p.x-this.pp.x)/dt,ivz=(p.z-this.pp.z)/dt;this.pp.copy(p);const kv=1-Math.exp(-dt*14);this.vel.x+=(ivx-this.vel.x)*kv;this.vel.z+=(ivz-this.vel.z)*kv;const cy=Math.cos(this.yaw),sy=Math.sin(this.yaw),v=Math.hypot(this.vel.x,this.vel.z),fwd=this.vel.x*sy+this.vel.z*cy<-.1?-1:1;this.acc=damp(this.acc,clamp((v-this.speed)/dt,-12,12),5,dt);this.speed=v;
    const om=wrap(this.yaw-this.pyaw)/dt;this.pyaw=this.yaw;this.om=damp(this.om,clamp(om,-3,3),6,dt);
    for(const k in P)P[k]=damp(P[k],T[k],k=='jaw'||k=='ear'?9:k=='front'||k=='neck'?2.4:4,dt);
    // gait by speed with hysteresis; the lead leg is the inside one
    const vs=v/Math.sqrt(S);let gi=ORD.indexOf(this.g);const g0=gi;if(!air){if(gi<3&&vs>UPV[gi])gi++;else if(gi>0&&vs<DNV[gi-1])gi--}this.g=ORD[gi];if(gi>=2&&g0<2)this.lead=this.om<-.06?.5:this.om>.06?0:Math.random()<.5?0:.5;
    const W=this.gw;for(const k in W)W[k]=damp(W[k],this.g==k?1:0,5.5,dt);const G=GAIT[this.g],o=this.lead&&gi>=2?mirror(G.o):G.o,moving=v>.12;
    for(let i=0;i<4;i++){let d=fr(o[i]-this.off[i]+.5)-.5;this.off[i]+=clamp(d,-dt*.8,dt*.8)}const L=strideOf(vs)*S*(fwd<0?.75:1)*(1-.5*Math.min(.5,Math.abs(this.slope)));this.beta+=clamp(Math.min(G.b,[.99,.92,.98,1.06][gi]*S/L)-this.beta,-dt*.9,dt*.9);const be=this.beta,f=moving&&!air?clamp(v/L,.4,2.6):0,Tst=f?1/f:1;this.ph+=dt*f*fwd;const ph=this.ph,mv=this.mv=damp(this.mv||0,moving?1:0,6,dt);this.freq=f;
    const wx=(x,z)=>p.x+(x*cy+z*sy)*S,wz=(x,z)=>p.z+(-x*sy+z*cy)*S,zf=A.humL.z,zh=A.femL.z,gF=this.ground(wx(0,zf),wz(0,zf)),gH=this.ground(wx(0,zh),wz(0,zh)),gl=this.ground(wx(.25,0),wz(.25,0)),gr=this.ground(wx(-.25,0),wz(-.25,0));
    const kS=this.first?1:1-Math.exp(-dt*8),y0=air?this.lift:(gF+gH)/2,sl=air?clamp(this.vy/Math.max(5,v)*.75,-.4,.45):Math.atan2(gF-gH,(zf-zh)*S);this.slope+=(clamp(sl,-.55,.55)-this.slope)*kS;this.side+=(clamp(Math.atan2(gl-gr,.5*S),-.35,.35)*(air?0:1)-this.side)*kS;this.gy=this.first||air?y0:this.gy+(y0-this.gy)*(1-Math.exp(-dt*(14+v)));if(Math.abs(this.gy-y0)>1.6)this.gy=y0;
    this.root.position.set(p.x,this.gy,p.z);this.root.rotation.set(0,this.yaw,0);const gy=this.gy;
    const lp=ph-(gi>=2?this.lead:0),ga=air?0:1,ww=W.walk*mv*ga,wt=W.trot*mv*ga,wc=W.canter*mv*ga,wg=W.gallop*mv*ga,wr=wc+wg,run=clamp((vs-6)/5,0,1);
    const bob=wt*-.034*C1(2*(ph-.51))+wc*.052*C1(lp-.93)+wg*.040*C1(lp-.88)+ww*.009*C1(2*(ph-.62)),pitch=ww*.014*C1(2*(ph-.62))+wc*-.075*C1(lp-.03)+wg*-.058*C1(lp-.06)-this.acc*.009,flex=wg*.24*C1(lp-.80)*(.6+.4*run)+wc*.10*C1(lp-.86),lat=ww*Math.sin((ph-.35)*TAU)*.050+wt*Math.sin((ph-.3)*TAU)*.018;
    this.brPh=(this.br||0);const uB=clamp(v/6,0,1.6),breath=Math.sin(this.br+=dt*(1.1+this.brR*2.0)*(1+this.brR*.8));this.brR=damp(this.brR,.22+uB,uB>this.brR?.3:.07,dt);
    const idle=1-mv,shift=(Math.sin(t*.27+this.seed)*.6+Math.sin(t*.17+this.seed*2)*.4),om2=clamp(this.om,-1.6,1.6),turn=om2*.10*(.4+.6*mv),roll=clamp(-this.om*v*.030,-.27,.27)-this.side*.30+ww*.014*Math.sin((ph+.48)*TAU)+idle*shift*.018,brake=clamp(-this.acc/6,0,1)*ga;
    const crouch=P.crouch*h*.10+Math.abs(this.slope)*.04*h+run*.025*h+brake*.05*h+(this.landK||0)*.09*h;this.landK=damp(this.landK||0,0,6,dt);
    const R=this.R??={hips:QA(),chest:QA(),hp:V(),cp:V()},front=P.front,hx=-this.slope+pitch-flex*.20+front*.10-brake*.07,s1=flex*.14+front*.05+brake*.03,s2=flex*.12+front*.05,s3=-flex*.05+front*.02;this.rollN=roll;this.pitchN=hx+s1+s2;this.bobN=bob;
    b.hips.position.copy(b.hips.userData.r0);b.hips.position.y+=bob-crouch+.008*h*idle;b.hips.position.y+=air?0:((gH+(gF-gH)*((A.hips.z-zh)/(zf-zh)))-gy)/S;b.hips.position.x+=idle*shift*.022*h+ww*Math.sin((ph-.37)*TAU)*.010*h;b.hips.position.z+=-flex*.03*h-brake*.03*h;
    b.hips.quaternion.setFromEuler(E.set(hx,-turn*1.4-lat*1.1,roll,'YXZ'));b.spine1.quaternion.setFromEuler(E.set(s1,turn+lat*.8,-roll*.08,'YXZ'));b.spine2.quaternion.setFromEuler(E.set(s2,turn+lat*.8,-roll*.08,'YXZ'));b.chest.quaternion.setFromEuler(E.set(s3,turn+lat*.4,-roll*.12,'YXZ'));
    R.hp.copy(b.hips.position);R.hips.copy(b.hips.quaternion);R.cp.copy(R.hp);R.chest.copy(R.hips);for(const n of['spine1','spine2','chest']){R.cp.add(v1.copy(b[n].userData.r0).applyQuaternion(R.chest));R.chest.multiply(b[n].quaternion)}
    const k=1+breath*.008*(.6+this.brR*.6);b.spine1.scale.set(k,1+(k-1)*.6,1);b.spine2.scale.set(1/k,1/(1+(k-1)*.6),1);
    this.solve(dt,ph,be,Tst,f,moving,mv,W,v,cy,sy,gy,air);
    // head and neck: ears first, then head, neck last; the neck balances the canter and stretches at the gallop
    let ly=0,lk=0;if(this.lookAt){v1.copy(this.lookAt).sub(p);const lx=(v1.x*cy-v1.z*sy)/S,lz=(v1.x*sy+v1.z*cy)/S-A.head.z,lh=(this.lookAt.y-gy)/S-A.head.y;ly=Math.atan2(lx,lz);lk=-Math.atan2(lh,Math.hypot(lx,lz));this.la=ly;if(Math.abs(ly)>2.5)ly=0;ly=clamp(ly,-1.25,1.25);lk=clamp(lk,-.4,.5)}else this.la=null;
    const K=this.look;K[0]=damp(K[0],ly,4.5,dt);K[1]=damp(K[1],lk,4.5,dt);K[2]=damp(K[2],ly,2.2,dt);K[3]=damp(K[3],lk,2.2,dt);this.toss=Math.max(0,this.toss-dt/.9);const ts=Math.sin(this.toss*PI*5)*Math.sin(this.toss*PI);
    const nod=ww*.055*C1(2*(ph-.42))+wt*.008*C1(2*ph)+wc*.085*C1(lp-.66)+wg*.075*C1(lp-.60),lvl=-(hx+s1+s2+s3)*.70,coll=brake*-.16+wt*-.05,nk0=P.neck+nod+wc*.03+wg*(.20+.10*run)+(air?-.12:0)+coll+lvl*.45,id=idle*Math.sin(t*.41+this.seed)*.025;
    b.neck0.quaternion.setFromEuler(E.set(nk0+K[3]*.22+id,K[2]*.36+turn*1.3-lat,-roll*.25,'YXZ'));b.neck1.quaternion.setFromEuler(E.set(P.neck*.62+nod*.6+wg*.12+lvl*.35+K[3]*.25+coll*.5,K[2]*.36+turn*1.1-lat*.8,-roll*.3,'YXZ'));
    b.head.quaternion.setFromEuler(E.set(P.head-(P.neck*.45+nod*1.35+wg*.38)+lvl*.20+K[1]-K[3]*.47-coll*.6+this.toss*.10,K[0]-K[2]*.72+idle*Math.sin(t*.33+this.seed*3)*.04+ts*.10,(K[0]-K[2])*.15-roll*.3+ts*.24,'YXZ'));
    b.jaw.quaternion.setFromEuler(E.set(P.jaw*.32+(this.chew?Math.max(0,Math.sin(t*7.2))*.07:0),this.chew?Math.sin(t*7.2+1)*.05:0,0));
    if((this.earN-=dt)<0){this.earN=rnd(.6,3.4);const e=Math.random()<.5?0:1;this.earT[e]=rnd(-1.3,.5);if(Math.random()<.45)this.earT[1-e]=this.earT[e]}
    for(let e=0;e<2;e++){const s=e?-1:1;let g=this.earT[e];if(this.la!=null&&Math.abs(this.la)<2.2)g=clamp(this.la*s*.8,-1.1,.6);this.earC[e]=damp(this.earC[e],g,11,dt);b[e?'earR':'earL'].quaternion.setFromEuler(E.set(-P.ear*1.0-wg*.55+.08*this.earC[e],s*-this.earC[e]*.9,s*(-.10-P.ear*.25),'YXZ'))}
    // hair: damped springs fed by speed, turn, the bounce of the neck, and wind
    const ny=gy+bob*S+(R.cp.y-b.hips.position.y),nv=(ny-(this.nyP??ny))/dt;this.nyP=ny;const na=clamp((nv-(this.nvP??nv))/dt,-40,40);this.nvP=nv;this.chv=damp(this.chv,na,22,dt);const wi=this.wind,wl=(wi.x*cy-wi.z*sy)*.03,wb=(-(wi.x*sy+wi.z*cy)+v)*.045,gst=1+.5*Math.sin(t*1.7+this.seed)*Math.sin(t*.83),m=Math.min(dt,.033),lift=clamp(-this.chv*.012,-.10,.34);
    const spring=(c,ax,az,st,dm)=>{c[2]+=((ax-c[0])*st-c[2]*dm)*m;c[3]+=((az-c[1])*st-c[3]*dm)*m;c[0]=clamp(c[0]+c[2]*m,-.9,1.15);c[1]=clamp(c[1]+c[3]*m,-.8,.8)};
    for(let i=0;i<4;i++){const c=this.mane[i],n=['mane0','mane1','mane2','fore'][i],fl=Math.sin(t*(6+v*.6)-i*1.1)*Math.min(.10,v*.012);spring(c,clamp(wb*gst*.62,-.15,.66)*(i==3?-.0:1)+fl,wl*gst-om2*v*.030-lift+fl*.7-ts*.8,95-i*9,7.5);const pit=(b.neck0.quaternion.x+b.neck1.quaternion.x)*2;b[n].quaternion.setFromEuler(E.set(i==3?clamp(c[0]-pit*.5,-.25,.7)*.6:c[0]*.72-clamp(pit*.45,-.3,.7),0,c[1],'YXZ'))}
    if((this.swT-=dt)<0){this.swT=rnd(2.5,11)*(mv>.5?1.6:1);this.sw=(Math.random()<.5?-1:1)*rnd(.5,1)}this.sw*=Math.exp(-dt*2.6);
    const car=wt*.16+wc*.34+wg*.52+run*.10+(air?.3:0),drv=this.sw*Math.sin((this.swT%1)*0+t*6.2)*.55-om2*.10-lat*1.6;
    for(let i=0;i<5;i++){const c=this.tl[i],pr=i?this.tl[i-1]:null,tx=(i==0?car*.9:i==1?car*.45:clamp(wb*.34,-.03,.24)*(i==2?1:.55))+(pr?(pr[0]-(i==1?car*.9:0))*.22:0)+(i?lift*.30:0)-(i==2?hx*.0:0),tz=(i==0?drv*.35:drv*.55)+wl*gst*.5+(pr?pr[1]*.55:0)+Math.sin(t*(3+v*.8)-i*1.0)*Math.min(.09,.012+v*.010);spring(c,tx,tz,110-i*15,8.5-i*.7);b['tail'+i].quaternion.setFromEuler(E.set(c[0]-(i==0?hx*.35:0),0,c[1],'YXZ'))}
    for(let i=0;i<2;i++){const c=this.stir[i],s=i?-1:1;c[1]+=((-roll*1.0+(this.foot?s*.02:0)-c[0])*70-c[1]*6)*m;c[0]+=c[1]*m;b[i?'stirR':'stirL'].quaternion.setFromEuler(E.set(-(this.pitchN)*(this.foot?.55:.9)+(this.foot?0:clamp(this.acc*.03,-.2,.2)+wr*.12*C1(lp)),0,(this.foot?-roll*.3:c[0])+(this.foot?0:s*Math.max(0,this.chv*-.004)),'YXZ'))}
    this.first=false}
  solve(dt,ph,be,Tst,f,moving,mv,W,v,cy,sy,gy,air){const S=this.S,p=this.pos,R=this.R,A=this.abs,h=this.h,u=v/Math.sqrt(9.8*this.hl*S),reach=.30*h*(1+.55*clamp(u-.8,0,1.2));let stepping=false;for(const l of this.legs)if(!l.on&&!l.moving)stepping=true;const vx=this.vel.x,vz=this.vel.z;
    for(const l of this.legs){const q=fr((ph-this.off[l.i])*1),nx=l.nx,nz=l.nz+(l.hind?-.02:.0)*h*(1-mv);l.plant=false;
      if(l.first){l.w.set(p.x+(nx*cy+nz*sy)*S,0,p.z+(-nx*sy+nz*cy)*S);l.w.y=this.ground(l.w.x,l.w.z);l.foot.copy(l.w);l.on=true;l.first=false;l.u=0}
      let th,roll,fx,fy,fz;
      if(air){ // tucked over the fence, reaching for the ground on the way down
        const up=clamp(this.vy/5,-1,1),dn=clamp(-up,0,1),k=1-Math.exp(-dt*11),tz=l.hind?nz-.30*Math.max(0,up)+.10*dn:nz+.12+.16*dn,ty=l.hind?.30+.16*(1-Math.abs(up)):.50-.34*dn;l.a??=[nx,0,nz];if(!l.air){l.air=true;const ax=(l.foot.x-p.x)/S,az=(l.foot.z-p.z)/S;l.a=[ax*cy-az*sy,(l.foot.y-gy)/S,ax*sy+az*cy]}l.a[0]+=(nx-l.a[0])*k;l.a[1]+=(ty-l.a[1])*k;l.a[2]+=(tz-l.a[2])*k;[fx,fy,fz]=l.a;l.foot.set(p.x+(fx*cy+fz*sy)*S,gy+fy*S,p.z+(-fx*sy+fz*cy)*S);l.on=false;th=l.hind?.75*(1-dn):1.55*(1-dn*.95);roll=.8*(1-dn)}
      else{if(l.air){l.air=false;l.on=false;l.moving=true;l.from.copy(l.foot);l.q0=q;l.u=0;if(!l.hind){l.moving=false;l.u=.45}}
        const hx=p.x+(nx*cy+nz*sy)*S,hz=p.z+(-nx*sy+nz*cy)*S;
        if(l.on){const d=Math.hypot(l.w.x-hx,l.w.z-hz)/S;
          if(moving){const left=1-q;if((q>=be&&left>.16)||(d>reach*1.45&&left>.1)){l.on=false;l.moving=true;l.q0=q;l.u=0;l.from.copy(l.w)}}
          else if(!stepping&&(d>.065*h||Math.abs(wrap(this.yaw-(l.yaw??this.yaw)))>.35)){l.on=false;l.moving=false;l.u=0;l.from.copy(l.w);stepping=true}}
        if(!l.on){let trem=0;if(l.moving&&moving){const un=clamp((q-l.q0)/(1-l.q0),0,1);if(un<l.u-.35)l.u=1;else l.u=Math.max(l.u,un);trem=(1-l.u)*(1-l.q0)*Tst}else l.u+=dt/.34;
          const ya=this.yaw+this.om*trem,c2=Math.cos(ya),s2=Math.sin(ya),lead=moving&&l.moving?be*Tst*.5:0,tx=p.x+vx*(trem+lead)+(nx*c2+nz*s2)*S,tz=p.z+vz*(trem+lead)+(-nx*s2+nz*c2)*S,ty=this.ground(tx,tz);
          if(l.u>=.999){l.on=true;l.w.set(tx,ty,tz);l.foot.copy(l.w);l.yaw=this.yaw;l.plant=true;this.onStep?.(l,v)}
          else{const e=l.u*l.u*(3-2*l.u),lift=this.sp.clr[l.hind?0:1]*(.55+.75*clamp(u,0,1.6))*h*(l.moving?1:.5)*Math.pow(Math.sin(PI*Math.pow(l.u,.82)),1.15)*S;l.foot.set(lerp(l.from.x,tx,e),lerp(l.from.y,ty,e)+lift,lerp(l.from.z,tz,e))}}
        else l.foot.copy(l.w);
        const ax=(l.foot.x-p.x)/S,az=(l.foot.z-p.z)/S;fx=ax*cy-az*sy;fz=ax*sy+az*cy;fy=(l.foot.y-gy)/S;
        const dz0=(fz-l.nz)/h,su=l.on&&moving?clamp(q/be,0,1):0;
        if(l.on){const late=ss(.64,1,su)*mv;th=clamp(-dz0*(l.hind?.85:.35),-.3,.75)+late*(l.hind?.28:.26);roll=late*.55*this.sp.fRoll;if(this.rest==l.n)roll+=.55}
        else{const uu=l.u,fl=Math.sin(PI*Math.pow(uu,.62)),big=l.moving?1:.6;th=l.hind?(.55+.38*clamp(u,0,1.5))*fl*big-.14*ss(.6,1,uu):(1.05+.50*clamp(u,0,1.3))*fl*big-.06*ss(.6,1,uu);roll=(l.moving?.85:.5)*Math.sin(PI*Math.pow(uu,.5))+(l.moving?(1-uu)*(1-uu)*.5:0)-.16*ss(.55,.95,uu)*(1-ss(.95,1,uu))}}
      const B=l.hind?R.hips:R.chest,O=l.hind?R.hp:R.cp,ref=l.hind?A.hips:A.chest,kq=1-Math.exp(-dt*(l.on?22:32));l.th+=(th-l.th)*kq;l.roll+=(roll-l.roll)*kq;
      const kx=fx,ky=fy+l.kh*(1+.40*Math.max(0,l.roll)*(l.on?1:.3)),kz=fz+Math.max(0,l.roll)*l.kh*.35*(l.on?1:0),ct=Math.cos(l.th),st=Math.sin(l.th),wX=kx+l.mx,wY=ky+l.wk.y*ct-l.wk.z*st,wZ=kz+l.wk.y*st+l.wk.z*ct;let par;const a=l.P[0];
      if(l.hind){v1.copy(a).sub(ref).applyQuaternion(B).add(O);par=B}
      else{const s0=A['scap'+l.s],sr=clamp((fz-l.nz)/h*-.42,-.30,.30);q3.setFromEuler(E.set(sr,0,0));l.scap.quaternion.copy(q3);v1.copy(s0).sub(ref).applyQuaternion(B).add(O);q3.premultiply(B);v2.copy(a).sub(s0).applyQuaternion(q3);v1.add(v2);par=l.pq??=QA();par.copy(q3)}
      const dx=wX-v1.x,dy=wY-v1.y,dz=wZ-v1.z,d0=Math.atan2(dx,-dy)-l.dl,cd=Math.cos(-d0),sd=Math.sin(-d0),ry=dx*sd+dy*cd;let D=Math.hypot(ry,dz);const mx=(l.l1+l.l2)*.9985,mn=Math.abs(l.l1-l.l2)+.02;l.over=Math.max(0,D-mx);D=clamp(D,mn,mx);
      const ba=Math.atan2(dz,ry),ca=clamp((l.l1*l.l1+D*D-l.l2*l.l2)/(2*l.l1*D),-1,1),ang=ba+(l.hind?-1:1)*Math.acos(ca),ey=Math.cos(ang)*l.l1,ez=Math.sin(ang)*l.l1,low=Math.atan2(Math.sin(ba)*D-ez,Math.cos(ba)*D-ey);
      const Q=l.Q??=[QA(),QA(),QA(),QA()];zx(Q[0],d0,ang-l.a1);zx(Q[1],d0,low-l.a2);zx(Q[2],d0*.4,l.th);zx(Q[3],0,l.on?-this.slope*(1-l.roll)*.9+l.roll:l.roll);
      l.B[0].quaternion.copy(q1.copy(par).invert()).multiply(Q[0]);for(let i=1;i<4;i++)l.B[i].quaternion.copy(q1.copy(Q[i-1]).invert()).multiply(Q[i])}}
}

// ------------------------------------------------------------ rider
// The seated pose is anim.js stance 'ride' with h.ride={p,k,lean}; this class places pelvis, feet and hands exactly on the moving horse
const SAD=V(0,1.45,.06),SEAT=1.595,STIR=[.300,.905,.055]; // saddle bone at rest, hip bone height when seated, ankle in the stirrup
const key=(K,u)=>{let i=0;while(i<K.length-2&&u>K[i+1][0])i++;const a=K[i],b=K[i+1],h=b[0]-a[0],f=clamp((u-a[0])/h,0,1),p=K[i-1]||a,n=K[i+2]||b,f2=f*f,f3=f2*f,r=[];for(let j=1;j<a.length;j++){const m0=i?(b[j]-p[j])/(b[0]-p[0])*h:0,m1=i<K.length-2?(n[j]-a[j])/(n[0]-a[0])*h:0;r.push((2*f3-3*f2+1)*a[j]+(f3-2*f2+f)*m0+(3*f2-2*f3)*b[j]+(f3-f2)*m1)}return r};
// getting on, from the ground (0) to the seat (1). x is the side the rider comes from.
const ON={pel:[[0,.90,.955,.12],[.16,.74,.94,.11],[.30,.60,1.10,.09],[.46,.40,1.50,.04],[.60,.21,1.74,.0],[.76,.04,1.77,-.01],[.90,0,1.67,0],[1,0,SEAT,0]],yaw:[[0,-1.57],[.30,-1.42],[.46,-1.15],[.60,-.80],[.76,-.22],[.9,0],[1,0]],lean:[[0,.04],[.16,.16],[.30,.34],[.46,.40],[.60,.52],[.76,.34],[.9,.08],[1,0]],
  near:[[0,.90,.092,.22],[.09,.62,.62,.26],[.17,...STIR],[1,...STIR]],far:[[0,.90,.092,.02],[.24,.90,.092,.02],[.34,.84,.34,-.06],[.46,.62,1.12,-.40],[.58,.34,1.84,-.62],[.68,-.04,1.92,-.55],[.79,-.38,1.52,-.20],[.91,-STIR[0],STIR[1],STIR[2]],[1,-STIR[0],STIR[1],STIR[2]]],
  hn:[[0,.72,.86,.30],[.12,.05,1.66,.34],[.80,.05,1.66,.34],[1,.075,1.70,.43]],hf:[[0,.72,.86,-.06],[.15,.07,1.63,-.17],[.52,.07,1.63,-.17],[.72,-.05,1.66,.31],[1,-.075,1.70,.43]]};
const rot=(bone,from,to)=>{q1.setFromUnitVectors(from.normalize(),to.normalize()).multiply(bone.getWorldQuaternion(q2));bone.quaternion.copy(bone.parent.getWorldQuaternion(q2).invert()).multiply(q1);bone.updateMatrixWorld(true)};
function ik(U,L,F,T,pole){const H=U.getWorldPosition(V()),K=L.getWorldPosition(V()),A=F.getWorldPosition(V()),a=H.distanceTo(K),l=K.distanceTo(A),D=T.clone().sub(H),d=clamp(D.length(),Math.abs(a-l)+.02,(a+l)*.998);D.normalize();const P=pole.clone().addScaledVector(D,-pole.dot(D)).normalize(),ca=clamp((a*a+d*d-l*l)/(2*a*d),-1,1),K2=H.clone().addScaledVector(D,ca*a).addScaledVector(P,Math.sqrt(1-ca*ca)*a),A2=H.clone().addScaledVector(D,d);rot(U,K.sub(H),K2.clone().sub(H));L.getWorldPosition(K);F.getWorldPosition(A);rot(L,A.sub(K),A2.sub(K))}
export class Rider{
  constructor(horse,who){this.horse=horse;this.who=who;this.h=who.h;this.u=0;this.dir=1;this.side=1;this.ry=0;this.rv=0;this.lean=0;this.sit=0;this.gr=this.h.ground;this.h.noIK=true;this.h.clip=null;this.h.stance='ride';this.h.ride={p:0,k:0,lean:0};this.h.gesture=null;
    // the sword goes to the hip, the cape learns about the horse's back
    who.sheath?.put();if(who.sword){const s=who.sword;this.sw={p:s.position.clone(),q:s.quaternion.clone(),par:s.parent};this.h.b.hips.add(s);s.position.set(.215,.05,.03);s.quaternion.setFromEuler(E.set(1.95,-.60,.10,'YXZ'))}
    if(who.cape){const c=who.cape,H=horse;c.sim=function(dt,w){Object.getPrototypeOf(c).sim.call(c,dt,w);H.pushCape(c)}}}
  end(){const w=this.who;this.h.noIK=false;this.h.stance=this.h.o.base||null;this.h.ride=null;this.h.ground=this.gr;this.h.lookAt=null;if(this.sw){const s=w.sword;this.sw.par.add(s);s.position.copy(this.sw.p);s.quaternion.copy(this.sw.q)}if(w.cape)delete w.cape.sim;this.h.root.rotation.set(0,this.h.root.rotation.y,0);this.h.pl=null}
  // world position of a point given in the horse's own frame; k: 0 stands on the ground, 1 moves with the saddle
  at(x,y,z,k,o=V()){const H=this.horse,r=H.r,S=r.S;o.set(x-SAD.x,y-SAD.y,z-SAD.z).applyMatrix4(r.b.saddle.matrixWorld);if(k<1){const c=Math.cos(H.yaw),s=Math.sin(H.yaw),wx=r.pos.x+(x*c+z*s)*S,wz=r.pos.z+(-x*s+z*c)*S;v3.set(wx,(y<.5?r.ground(wx,wz):r.gy)+y*S,wz);o.lerp(v3,1-k)}return o}
  update(dt){const H=this.horse,r=H.r,h=this.h,b=h.b,u=this.u,s=this.side,seat=ss(.88,1,u),k=ss(.12,.5,u),W=r.gw,mv=r.mv||0,v=r.speed,hs=h.o.scale;
    // seat: rise to the trot, follow the canter, stand a little at the gallop
    const wt=W.trot*mv,wc=W.canter*mv,wg=W.gallop*mv,ph=r.ph,lp=ph-r.lead,post=wt*Math.max(0,Math.sin((ph-.18)*TAU)),rise=(post*.085+wc*(.016+.016*C1(lp-.1))+wg*(.075+.012*C1(lp))+(r.airT>0?.13:0)+(r.landK||0)*-.02)*seat,off=-r.bobN*.35*seat;
    h.stance=u>.35?'ride':null;h.ride.p=W.trot>.5?ph*2:lp;h.ride.k=(W.walk*mv*.35+wt*.30+wc*.85+wg*.55)*seat;h.ground=null;h.update(dt,{speed:0});
    this.ry+=(rise+Math.max(-.02,off)-this.ry)*(1-Math.exp(-dt*20));const slope=r.slope,lean=(this.lean=damp(this.lean,.05+wt*.13+post*.10+wc*(.13+.05*C1(lp-.55))+wg*.50+(r.airT>0?.40*clamp(r.vy/4,-.3,1):0)+slope*.55+clamp(r.acc*.03,-.22,.22),9,dt))*seat;
    const pel=key(ON.pel,u),yw=key(ON.yaw,u)[0]*s,ln=key(ON.lean,u)[0]+lean,C=structuredClone(h.cur);C.hips=[0,0,0];C.y=[0];C.spine[0]=C.spine[0]*seat+ln*.42;C.chest[0]=C.chest[0]*seat+ln*.33;C.neck[0]-=ln*.30;C.head[0]-=ln*.30;h.apply(0,C);
    const P=this.at(pel[0]*s,pel[1]+this.ry+(hs-1)*.1,pel[2]-(wg*.05+(r.airT>0?.05:0))*seat-lean*.03,k,V()),yaw=H.yaw+yw,Q=h.root.quaternion;q3.setFromEuler(E.set(clamp(r.pitchN,-.5,.5)*.35*seat+ln*.22,yaw,r.rollN*.80*k,'YXZ'));Q.copy(q3);b.hips.position.copy(b.hips.userData.rest);b.hips.quaternion.identity();h.root.position.copy(P).sub(v1.copy(b.hips.position).multiplyScalar(hs).applyQuaternion(Q));
    h.root.updateMatrixWorld(true);const fw=V(0,0,1).applyQuaternion(Q),lf=V(1,0,0).applyQuaternion(Q);
    for(const S of'LR'){const q=S=='L'?1:-1,near=q==s,f=key(near?ON.near:ON.far,u),kk=near?ss(.08,.18,u):u<.5?ss(.3,.45,u):1,T=this.at(f[0]*s,f[1],f[2],kk,V()),in_=near?ss(.12,.2,u):ss(.86,.95,u);
      if(in_>0){const st=r.b['stir'+S];v1.set((STIR[0]-.262)*q,STIR[1]-1.230,STIR[2]-.115).applyMatrix4(st.matrixWorld);T.lerp(v1,in_*.9)}
      ik(b['upperLeg'+S],b['lowerLeg'+S],b['foot'+S],T,fw.clone().multiplyScalar(1).addScaledVector(lf,q*.42*(.3+.7*in_)));
      const F=b['foot'+S];q3.setFromEuler(E.set(lerp(near?.1:.75*Math.sin(clamp(u,0,1)*PI),-.16,in_),yaw+q*.22,0,'YXZ'));F.quaternion.copy(F.parent.getWorldQuaternion(q2).invert()).multiply(q3);F.updateMatrixWorld(true)}
    const nod=clamp((b0(r)-this.n0)*.45,-.10,.12)*seat;
    for(const S of'LR'){const q=S=='L'?1:-1,near=q==s,f=key(near?ON.hn:ON.hf,u),w=ss(.0,.10,u),T=this.at(f[0]*s,f[1]+(hs-1)*.1+this.ry*.35*seat+lean*-.02,f[2]+(nod+wg*.10+lean*.06)*seat,Math.max(k,.6),V());if(w<1)T.lerp(b['hand'+S].getWorldPosition(v2),1-w);
      if(S=='R'&&u>=1){this.fr=damp(this.fr||0,h.gesture&&h.gesture!='clasp'?1:0,6,dt);if(this.fr>.01)T.lerp(b.handR.getWorldPosition(v2),this.fr)}// a talking rider takes the right hand off the reins
      ik(b['upperArm'+S],b['lowerArm'+S],b['hand'+S],T,V(0,-1,0).addScaledVector(fw,-.75).addScaledVector(lf,q*.35))}
    h.root.updateMatrixWorld(true);h.ground=this.gr}
}
const b0=r=>{r.b.head.getWorldPosition(v2);return(v2.x-r.pos.x)*Math.sin(r.yaw)+(v2.z-r.pos.z)*Math.cos(r.yaw)};

// ------------------------------------------------------------ reins and tether: thin leather tubes rebuilt each frame
class Strap{constructor(scene,n=2,seg=14,r=.0085){this.n=n;this.seg=seg;this.r=r;this.P=new Float32Array(n*(seg+1)*5*3);this.N=new Float32Array(this.P.length);const ix=[];for(let k=0;k<n;k++)for(let i=0;i<seg;i++)for(let j=0;j<5;j++){const a=(k*(seg+1)+i)*5+j,b=(k*(seg+1)+i)*5+(j+1)%5;ix.push(a,a+5,b,b,a+5,b+5)}const g=this.g=new THREE.BufferGeometry();g.setIndex(ix);g.setAttribute('position',new THREE.BufferAttribute(this.P,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('normal',new THREE.BufferAttribute(this.N,3).setUsage(THREE.DynamicDrawUsage));this.m=new THREE.Mesh(g,MC.strap??=new THREE.MeshStandardMaterial({color:'#2b1a10',roughness:.75}));this.m.frustumCulled=false;this.m.castShadow=true;scene.add(this.m)}
  // pts: world points, a smooth curve runs through them
  set(k,pts,org){const{seg,r,P,N}=this,cv=(this.cv??=new THREE.CatmullRomCurve3());cv.points=pts;this.m.position.copy(org);const p=v1,q=v2,a=v3,b=V();let o=k*(seg+1)*15;for(let i=0;i<=seg;i++){cv.getPoint(i/seg,p);cv.getPoint(Math.min(1,i/seg+.02),q);if(i==seg){cv.getPoint(.98,q);q.sub(p).negate()}else q.sub(p);q.normalize();a.set(q.z,0,-q.x);if(a.lengthSq()<1e-6)a.set(1,0,0);a.normalize();b.crossVectors(q,a);for(let j=0;j<5;j++){const c=Math.cos(j*1.2566),s=Math.sin(j*1.2566);for(let x=0;x<3;x++){const n=a.getComponent(x)*c+b.getComponent(x)*s;N[o]=n;P[o++]=p.getComponent(x)-org.getComponent(x)+n*r}}}this.g.attributes.position.needsUpdate=this.g.attributes.normal.needsUpdate=true}
  dispose(){this.m.removeFromParent();this.g.dispose()}}

// ------------------------------------------------------------ the horse in the world
const FIX=RAPIER.QueryFilterFlags.ONLY_FIXED,ID={x:0,y:0,z:0,w:1};
export class Horse{
  constructor(g,src,o={}){this.g=g;this.o=o;this.S=o.scale||1;this.r=new HorseRig(src,{scale:this.S,coat:o.coat||'bay',livery:o.livery||'red'});g.scene.add(this.r.root);this.yaw=o.yaw||0;this.v=0;this.lw=0;this.wantV=0;this.wish=null;this.breath=1;this.fresh=1;this.mode='idle';this.mt=rnd(2,6);this.rider=null;this.st=new Strap(g.scene,2);
    const m=this.m=new Mover(g.world,V(o.x||0,0,o.z||0),.48,1.75);m.c.setMaxSlopeClimbAngle(.80);m.c.setMinSlopeSlideAngle(1.0);m.c.enableAutostep(.42,.25,false);m.c.enableSnapToGround(.6);m.c.setCharacterMass(450);
    // long body, so nobody walks through neck or rump
    this.long=g.world.pw.createCollider(RAPIER.ColliderDesc.capsule(.72,.27).setRotation(new THREE.Quaternion().setFromAxisAngle(V(1,0,0),PI/2)).setTranslation(0,.25,.02).setCollisionGroups(0x00010001),m.body);this.r.ground=(x,z)=>this.floor(x,z);this.r.onStep=(l,v)=>this.step(l,v);this.head=V();this.sn=rnd(6,16);this.at(o.x||0,o.z||0,o.yaw||0,o.y)}
  get p(){return this.m.p}
  floor(x,z){const g=this.far?meshY(x,z):Math.max(meshY(x,z)-.3,-1e3);if(this.far)return g;const y=this.m.p.y+1.0,h=this.g.world.pw.castRay(new RAPIER.Ray({x,y,z},{x:0,y:-1,z:0}),3.2,false,FIX),b=meshY(x,z);if(!h)return b;const t=y-h.timeOfImpact;return t>this.m.p.y+.62?b:Math.max(t,b-.25)}
  at(x,z,yaw=this.yaw,y){const h=y??groundY(this.g.world,x,z,meshY(x,z)+3);this.m.teleport(V(x,h+.03,z));this.yaw=yaw;this.v=0;this.lw=0;this.wish=null;this.goal=null;this.r.pos.copy(this.m.p);this.r.place(x,z,yaw);this.turnBody();for(let i=0;i<12;i++)this.r.update(1/60);this.r.root.updateMatrixWorld(true);return this}
  turnBody(){this.m.body.setRotation(q1.setFromAxisAngle(UP,this.yaw),false)}
  show(v=true){this.hidden=!v;this.r.root.visible=v;this.st.m.visible=v;if(this.tie)this.tie.m.visible=v;this.m.col.setEnabled(v);this.long.setEnabled(v);return this}
  step(l,v){const g=this.g,w=l.w;g.world.stamp?.(w.x,w.z,.085,.05,this.yaw);const d=this.r.root.position.distanceTo(g.cam.position);if(d>38)return;const k=clamp(1-d/38,0,1)*(this.rider?.who===g.P?1:.8),a=clamp(.25+v*.085,.25,1.1)*k;g.sound.noise?.(.075,430,120,.16*a,'lowpass');g.sound.tone?.(.07,120,58,.15*a,'sine');if(v>5&&this.lod<2){const n=v>8?2:1;for(let i=0;i<n;i++)g.fx.smoke(v1.copy(w).add(V(rnd(-.1,.1),.06,rnd(-.1,.1))),.17,[.72,.77,.85],.20,V(-Math.sin(this.yaw)*v*.10,.7,-Math.cos(this.yaw)*v*.10))}}
  // free distance ahead at chest height; low: something at knee height with free air above it
  free(yaw,len){const w=this.g.world,p=this.m.p,x=p.x+Math.sin(yaw)*len,z=p.z+Math.cos(yaw)*len,dy=clamp(this.floor(x,z)-p.y,-len*.8,len*.8),l=Math.hypot(len,dy),d={x:(x-p.x)/l,y:dy/l,z:(z-p.z)/l},c=(y,r)=>{const h=w.pw.castShape({x:p.x,y:p.y+y,z:p.z},ID,d,new RAPIER.Ball(r),0,l,true,FIX);return h?h.time_of_impact??h.toi??l:l},hi=c(1.38,.30);if(hi<l)return{d:hi,low:false};const lo=c(.62,.20);return{d:lo,low:lo<l}}
  // a roof overhead at two points in a row means the inside of a building
  roofed(yaw,a){const w=this.g.world,p=this.m.p;let n=0;for(const k of[a,a+2.2]){const x=p.x+Math.sin(yaw)*k,z=p.z+Math.cos(yaw)*k,y=p.y+1.9;if(w.pw.castRay(new RAPIER.Ray({x,y,z},{x:0,y:1,z:0}),13,false,FIX))n++}return n>1}
  // one step of movement: turn towards this.wish (a heading) with the turning circle of this speed, gather or lose speed, go
  drive(dt){const r=this.r,want0=this.wantV,air=!this.m.grounded&&this.jt>0;let want=want0;const e=this.wish==null?0:angD(this.yaw,this.wish),av=Math.abs(this.v),mx=Math.min(av<.5?1.15:1.6,8.8/Math.max(av,.1));
    if(want>0&&Math.abs(e)>.5)want=Math.min(want,Math.max(1.5,want*(1-(Math.abs(e)-.5)*.42)));
    let t=clamp(e*2.6,-mx,mx);if(av<.35&&want<.1&&Math.abs(e)<.12)t=0;this.lw+=(t-this.lw)*(1-Math.exp(-dt*(av>5?4.5:6)));if(air)this.lw*=.98;
    this.pt=(this.pt||0)-dt;if(this.pt<=0||this.fr==null){this.pt=.06;const look=1.3+av*.62+av*av*.045;this.fr=this.free(this.yaw,look);this.fl=look;if(!this.inside)this.rf=this.roofed(this.yaw,1.4+av*.35)&&!this.roofed(this.yaw,-.6)}
    // horses keep a length behind and half a length beside each other
    if(this.owner&&!air){const c=Math.cos(this.yaw),n=Math.sin(this.yaw);for(const o of this.owner.list)if(o!==this&&!o.hidden){const dx=o.p.x-this.p.x,dz=o.p.z-this.p.z,al=dx*n+dz*c,la=dx*c-dz*n;if(al>.4&&al<7&&Math.abs(la)<.95)want=Math.min(want,Math.max(0,o.v*Math.cos(angD(this.yaw,o.yaw))+(al-2.75)*1.1));if(want>.3&&Math.abs(al)<2.3&&Math.abs(la)<1.45&&this.wish!=null){const q=(1.45-Math.abs(la))*.30*(la>0?-1:1);t+=q}}}
    this.low=this.fr.low&&this.fr.d<this.fl-.05;let stop=this.fr.d<this.fl-.05?this.fr.d-1.12:9e9;if(this.rf)stop=Math.min(stop,.2);if(want>0&&!air&&!(this.jq>0)){if(stop<.12){want=0;if(this.v>2)this.v=Math.max(2,this.v-dt*16)}else want=Math.min(want,Math.sqrt(2*6.5*stop))}
    if(this.jq>0&&!air){this.jq-=dt;const f=this.free(this.yaw,this.v*.36+.8);if(f.low&&f.d<=this.v*.345+.35)this.leap();want=Math.max(want0,this.v)}
    this.blockedT=want<.1&&want0>.5?(this.blockedT||0)+dt:0;
    const sl=-r.slope;if(want>4&&Math.abs(sl)>.22)want=lerp(want,Math.min(want,4.2),ss(.22,.48,Math.abs(sl)));
    if(!air){if(av<.05&&want>.1){this.gath=(this.gath||0)+dt;if(this.gath<.22){want=0;r.tg.neck=-.07}}else if(av>.4)this.gath=0;const up=av<1.6?1.5:av<4.5?1.9:2.5,dn=this.pull?5.6:stop<8?6.4:want>.1?2.6:av>5?2.5:1.9;this.v+=clamp(want-this.v,-dt*dn,dt*up)}if(Math.abs(this.v)<.03&&!want)this.v=0;
    let s=this.lw*dt;if(this.wish!=null&&Math.abs(s)>Math.abs(e)&&s*e>0)s=e;const ny=this.yaw+s;if(Math.abs(s)>1e-5&&av<3&&!air){const p=this.m.p,hit=y=>this.g.world.pw.intersectionWithShape({x:p.x+Math.sin(y)*1.25,y:p.y+1.45,z:p.z+Math.cos(y)*1.25},ID,new RAPIER.Ball(.22),FIX);if(hit(ny)&&!hit(this.yaw))this.lw=0;else this.yaw=ny}else this.yaw=ny;
    const px=this.m.p.x,pz=this.m.p.z;this.turnBody();this.m.move(v1.set(Math.sin(this.yaw)*this.v,0,Math.cos(this.yaw)*this.v),dt);const go=Math.hypot(this.m.p.x-px,this.m.p.z-pz)/dt;if(!air&&Math.abs(this.v)>1&&go<Math.abs(this.v)*.55)this.v=Math.sign(this.v)*lerp(Math.abs(this.v),go,Math.min(1,dt*9));
    if(this.jt>0){this.jt-=dt;if(this.m.grounded&&this.jt<this.j0-.15){r.landK=clamp(-this.lvy/9,.3,1);this.jt=0;this.g.fx.dust(this.m.p,.55,6);this.g.sound.play('step',3)}else this.lvy=this.m.vy}
    if(this.rider)this.slip(dt);r.airT=this.jt>0?this.jt:0;r.vy=this.m.vy;r.lift=this.m.p.y}
  slip(dt){const r=this.r;if(r.slope<-.20&&this.v>4.5&&Math.random()<dt*.35){r.landK=.8;this.v*=.86;r.toss=.3;this.g.sound.play('step',2);this.g.fx.dust(this.m.p,.4,4)}}
  // Space asks for a jump; with something in the way the horse picks its own take-off point, so the top of the arc is over the fence
  jump(){if(this.jt>0||!this.m.grounded||this.v<2.4){if(this.rider)this.r.tg.neck=-.15;return false}const f=this.free(this.yaw,3+this.v*1.5);if(f.low){this.jq=1.6;return true}if(f.d<3+this.v*.5)return false;return this.leap()}
  leap(){this.jq=0;this.m.vy=clamp(6.2+this.v*.09,6.5,7.2);this.m.grounded=false;this.j0=this.jt=2.2;this.lvy=0;this.g.sound.play('step',2);return true}
  // ---- own life
  go(x,z,{v=4,near=1.6,pts=[],wait=null}={}){this.goal={x,z,v,near,pts:[...pts],wait,t:0,best:1e9};return new Promise(r=>this.goal.r=r)}
  steer(yaw,len){const f=this.free(yaw,len);if(f.d>=len-.05)return yaw;let b=yaw,bs=f.d;for(const o of[.35,-.35,.7,-.7,1.1,-1.1,1.6,-1.6]){const d=this.free(yaw+o,len).d,s=d-Math.abs(o)*len*.22-Math.abs(angD(this.yaw,yaw+o))*.4;if(s>bs){bs=s;b=yaw+o}}return b}
  think(dt){const g=this.g,P=g.P,r=this.r,T=r.tg;this.wantV=0;this.wish=null;
    const G=this.goal;if(G){const dx=G.x-this.p.x,dz=G.z-this.p.z,l=Math.hypot(dx,dz);G.t+=dt;if(l<G.best-.2){G.best=l;G.t=0}if(G.pts.length&&l<Math.max(1.6,this.v*.6)){[G.x,G.z]=G.pts.shift();G.best=1e9;G.t=0}else if(G.wait&&G.wait.p.distanceTo(this.p)>11){G.t=0;this.r.lookAt=G.wait.p.clone().add(V(0,1.5,0));return}else if(l<G.near||G.t>(G.max||6)){this.goal=null;G.r?.(l<G.near)}else{this.sp-=dt;if(!(this.sp>0)){this.sp=.14;this.sy=this.steer(Math.atan2(dx,dz),clamp(1.6+this.v*.55,1.8,Math.max(1.8,l)))}this.wish=this.sy;this.wantV=Math.min(G.v,G.pts.length?G.v:Math.sqrt(2*1.8*Math.max(0,l-G.near*.7))+.7);if(Math.abs(angD(this.yaw,this.sy))>1.2&&this.v<1)this.wantV=.8}}
    T.neck=T.front=T.head=T.ear=T.tail=0;r.chew=false;r.rest=null;r.lookAt=null;if(this.v>.3||G)return;
    // enemies near a riderless horse: ears back, then away
    if(!this.rider&&!this.tie){let e=null,d=8;for(const x of g.enemies)if(!x.dead){const q=x.p.distanceTo(this.p);if(q<d){d=q;e=x}}if(e){const a=yawTo(e.p,this.p)+rnd(-.5,.5);T.ear=1;this.go(this.p.x+Math.sin(a)*14,this.p.z+Math.cos(a)*14,{v:7,near:2});return}}
    this.mt-=dt;if(this.mt<0){const q=Math.random();this.mode=this.rider?(q<.5?'idle':'look'):q<.42?'graze':q<.62?'look':q<.85?'rest':'idle';this.mt=this.mode=='graze'?rnd(7,15):rnd(3,9);this.lk=V(this.p.x+rnd(-20,20),this.p.y+1.6,this.p.z+rnd(-20,20))}
    const dP=this.rider?.who===P?99:P.p.distanceTo(this.p);if(dP<5&&!this.rider&&this.mode!='graze'){r.lookAt=v2.copy(P.p).add(V(0,1.5,0)).clone();if(P.p.distanceTo(this.p)<2.2)T.neck=.06}
    else if(this.see)r.lookAt=this.see;else if(this.mode=='look')r.lookAt=this.lk;else if(this.mode=='graze'){T.neck=1.10;T.front=1.35;T.head=-.52+.08*Math.sin(r.t*.9);r.chew=true}else if(this.mode=='rest'){T.neck=.16;r.rest='LH'}}
  // what it notices: the nearest enemy, then a person close by. Ears and head follow; near an enemy it frets under the rider
  notice(dt){if((this.nt=(this.nt??rnd())-dt)>0)return;this.nt=.35;const g=this.g;let b=null,d=26;for(const e of g.enemies)if(!e.dead){const l=e.p.distanceTo(this.p);if(l<d){d=l;b=e}}const foe=!!b;if(!b){d=7;for(const k in g.npc||{}){const n=g.npc[k];if(n.h.root.visible&&n.horse!==this){const l=n.p.distanceTo(this.p);if(l<d){d=l;b=n}}}}
    if(b&&!foe&&Math.random()<.5)b=null;this.see=b?b.p.clone().add(V(0,1.3,0)):null;if(foe&&d<12&&!this.alarm){this.alarm=9;this.snort()}this.alarm=Math.max(0,(this.alarm||0)-.35);this.fret=foe?ss(14,4,d):0}
  // snow settles in mane and coat, and flies off when the horse shakes itself
  weather(dt){const g=this.g,f=g.world.weather?.snow??(g.windK>1.5?1:.45);this.snow=clamp((this.snow||0)+dt*(f*.011-(this.v>8?.006:0)),0,f>0?1:.6);const M=this.r.M;if(M.hair.userData.u)M.hair.userData.u.uSnow.value=this.snow;for(const m of[M.skin,M.far,...M.sh])m.userData.u.uFrostK.value=.25+.55*this.snow}
  // the player's hands: camera-relative like walking, but the horse has to bend round to it
  reins(dt){const g=this.g,I=g.input,P=g.P,T=this.r.tg,on=P.control&&!g.paused&&this.rider.u>=1&&!this.halt;T.neck=T.front=T.head=T.ear=0;this.r.chew=false;this.r.rest=null;this.r.lookAt=null;this.wish=null;this.wantV=0;this.pull=false;T.jaw=0;if(this.see)this.r.lookAt=this.see;
    if(on){const f=(I.KeyW?1:0)-(I.KeyS?1:0),s=(I.KeyD?1:0)-(I.KeyA?1:0),c=g.camDir(),y=Math.atan2(c.x,c.z);if(f||s){const w=y+Math.atan2(-s,f),e=Math.abs(angD(this.yaw,w));if(f<0&&!s&&e>2.0){this.pull=true;this.wantV=this.v>.4?0:-.85;T.neck=-.10;T.jaw=.25}else{this.wish=w;const sh=I.ShiftLeft||I.ShiftRight;this.sh=sh?(this.sh||0)+dt:0;this.hold=(this.hold||0)+dt;this.wantV=sh?(this.sh>1.1&&this.fresh>.02?11:7):this.hold<.7?1.8:4;if(I.ControlLeft||I.CapsLock)this.wantV=1.8;const m=!sh&&this.owner?.pace(this);if(m)this.wantV=m}}else{this.hold=0;this.sh=0}}
    this.fresh=clamp(this.fresh+dt*(this.v>9?-.055:this.v>6?.02:.09),0,1);if(this.fresh<=.02)this.sh=-3}
  update(dt){if(this.hidden||dt<=0||this.doneT===this.g.time)return;this.doneT=this.g.time;const g=this.g,r=this.r,cam=g.cam.position,dC=this.p.distanceTo(cam),me=this.rider?.who===g.P;this.far=dC>45;this.lod=dC<11?0:dC<26?1:dC<70?2:3;r.setLod(this.lod);
    if(this.lod<3)this.notice(dt);if(this===this.owner?.main)this.weather(dt);if(me)this.reins(dt);else if(this.lead&&!this.goal)this.follow(dt);else this.think(dt);
    if(this.fret>.1){r.tg.ear=Math.max(r.tg.ear,this.fret*.8);if(this.rider)r.tg.neck=-.08*this.fret}
    if(this.tie||this.pin){this.wantV=0;this.v=0;if(this.pin)this.wish=null}
    if(this.halt){this.wantV=0;if(Math.abs(this.v)<.7){const f=this.halt;this.halt=null;f()}}
    if(!(this.v==0&&!this.wantV&&this.wish==null&&this.m.grounded&&this.still>8)||me){this.drive(dt)}this.still=this.v==0&&!this.wantV?(this.still||0)+1:0;
    r.wind.copy(g.world.wind??g.wind);r.pos.copy(this.m.p);r.yaw=this.yaw;r.foot=!!this.rider&&this.rider.u>.9;r.update(dt);r.root.updateMatrixWorld(true);
    this.life(dt);if(this.lod<3)this.straps();else this.st.m.visible=false}
  life(dt){const r=this.r,g=this.g;if(this.lod>1)return;const out=Math.cos(r.br)<-.2;if(out&&(this.bt=(this.bt||0)-dt)<0){this.bt=.085;const k=r.brR,b=r.b.head;for(const s of[1,-1]){v1.set(.045*s,-.40,.30).applyMatrix4(b.matrixWorld);v2.set(s*.35,-.75,.65).transformDirection(b.matrixWorld);g.fx.smoke(v1,.045+.03*k,[.72,.77,.84],.055+.05*k,V(v2.x*(.6+k)+Math.sin(this.yaw)*this.v*.7,v2.y*.5+.25,v2.z*(.6+k)+Math.cos(this.yaw)*this.v*.7))}}
    if((this.sn-=dt)<0&&this.v<5){this.sn=rnd(12,34);this.snort()}}
  snort(){if(this.snow>.3){this.snow*=.55;const n=v1.set(0,.3,0).applyMatrix4(this.r.b.neck1.matrixWorld).clone();for(let i=0;i<10;i++)this.g.fx.smoke(n,.09,[.80,.85,.92],.22,V(rnd(-1.4,1.4),rnd(0,1),rnd(-1.4,1.4)))}const g=this.g,r=this.r,k=clamp(1-r.root.position.distanceTo(g.cam.position)/25,0,1);r.toss=1;r.tg.jaw=.25;g.sound.noise?.(.42,900,260,.30*k,'bandpass',.8);g.sound.noise?.(.20,420,180,.22*k,'lowpass',1,.10);r.b.head.updateWorldMatrix(true,false);for(let i=0;i<7;i++){const s=i%2?1:-1;v1.set(.045*s,-.40,.30).applyMatrix4(r.b.head.matrixWorld);v2.set(s*.4,-.8,.6).transformDirection(r.b.head.matrixWorld);g.fx.smoke(v1,.075,[.74,.79,.86],.15,v2.clone().multiplyScalar(rnd(.8,2)))}}
  straps(){const r=this.r,b=r.b,S=r.S,R=this.rider,on=R?ss(.8,1,R.u):0,o=r.root.position,w=(n,x,y,z)=>V(x,y,z).applyMatrix4(b[n].matrixWorld);this.st.m.visible=r.root.visible;const mid=w('neck0',0,.36,-.04);
    for(const s of[1,-1]){const q=s>0?'L':'R',bit=w('bit'+q,0,0,0),n1=w('neck1',.150*s,-.05,.06),rest=w('neck0',.075*s,.355,.02);let hand=rest;if(R&&on>0){const hw=R.h.b['hand'+q].localToWorld(V(.0,-.05,.02));if(q=='R'&&R.fr>.01)hw.lerp(R.h.b.handL.localToWorld(V(.0,-.05,.02)),ss(.05,.4,R.fr));hand=rest.clone().lerp(hw,on)}
      const m2=n1.clone().lerp(hand,.5);m2.y-=.05*(1-on*.4);m2.addScaledVector(v3.set(Math.cos(this.yaw),0,-Math.sin(this.yaw)),s*.075*(1-on*.5));this.st.set(s>0?0:1,[bit,n1.lerp(bit.clone().lerp(hand,.45),on*.35).addScaledVector(v3.set(Math.cos(this.yaw),0,-Math.sin(this.yaw)),s*.03),m2,hand,R&&on>.5?mid.clone().lerp(hand,.55).add(V(0,-.12,0)):mid],o)}
    if(this.tie){const a=w('bitL',0,0,0).lerp(w('bitR',0,0,0),.5),q=this.tie.p,m=a.clone().lerp(q,.5);m.y-=.22;this.tie.s.set(0,[a,m,q.clone()],o)}}
  tether(x,y,z){const s=new Strap(this.g.scene,1,14,.011);this.tie={p:V(x,y,z),s,m:s.m};return this}
  untether(){this.tie?.s.dispose();this.tie=null}
  // the cape lies on the croup instead of falling through it
  pushCape(c){const{X,O}=c,b=this.r.b,S=this.r.S,A=V(0,.02,-.02).applyMatrix4(b.hips.matrixWorld),B=V(0,-.06,-.02).applyMatrix4(b.spine2.matrixWorld),r=.285*S,D=V(0,-.10,-.02).applyMatrix4(b.hips.matrixWorld),j=this.r.abs.saddle,ro=x=>V(x,1.505-j.y,-.300-j.z).applyMatrix4(b.saddle.matrixWorld),w=q=>b['fem'+q].getWorldPosition(V()),th=(q,s)=>[V(.015*s,.03,-.03).applyMatrix4(b['fem'+q].matrixWorld),w(q).lerp(b['tib'+q].getWorldPosition(V()),.62),.195*S];for(const[P,Q,R]of[[A,B,r],[D,A,r*1.03],th('L',1),th('R',-1),[ro(-.27),ro(.27),.088*S]]){const dx=Q.x-P.x,dy=Q.y-P.y,dz=Q.z-P.z,dd=dx*dx+dy*dy+dz*dz||1e-6;for(let k=63;k<X.length;k+=3){const px=X[k]-P.x,py=X[k+1]-P.y,pz=X[k+2]-P.z,t=clamp((px*dx+py*dy+pz*dz)/dd,0,1),x=px-dx*t,y=py-dy*t,z=pz-dz*t,d=x*x+y*y+z*z;if(d<R*R){const l=Math.sqrt(d)||1e-6,m=(R-l)/l;X[k]+=x*m;X[k+1]+=y*m;X[k+2]+=z*m;O[k]+=(X[k]-O[k])*.35;O[k+1]+=(X[k+1]-O[k+1])*.6;O[k+2]+=(X[k+2]-O[k+2])*.35}}}}
  // riders in company: keep a place beside the leader, in the leader's frame
  follow(dt){const g=this.g,L=this.lead,P=L.who,ld=P.horse?.p||P.p,ly=P.horse?.yaw??P.yaw,lv=P.horse?Math.abs(P.horse.v):Math.hypot(P.vel?.x||0,P.vel?.z||0)||P.speed||0,T=this.r.tg;T.neck=T.front=T.head=T.ear=0;this.r.lookAt=null;this.r.chew=false;this.r.rest=null;const c=Math.cos(ly),s=Math.sin(ly),tx=ld.x+(L.x*c+L.z*s)+s*lv*.5,tz=ld.z+(-L.x*s+L.z*c)+c*lv*.5,dx=tx-this.p.x,dz=tz-this.p.z,l=Math.hypot(dx,dz);
    if(l>42&&g.seen&&!g.seen(this.p,3)){const q=(this.owner||{}).hide?.(ld,16,30);if(q){this.at(q.x,q.z,yawTo(q,ld));return}}
    this.wish=null;this.wantV=0;if(l>(this.moving?.9:2.4)){this.moving=true;this.sp=(this.sp||0)-dt;if(!(this.sp>0)){this.sp=.13;this.sy=this.steer(Math.atan2(dx,dz),clamp(1.8+this.v*.5,1.8,Math.max(1.8,l)))}this.wish=this.sy;const along=dx*s+dz*c;this.wantV=clamp(l>5?lv+(l-3)*.7+1:lv+along*.55,lv>.5?0:.9,11.5)}else{this.moving=lv>.6;if(lv>.6){this.wish=ly;this.wantV=lv}else if(Math.abs(angD(this.yaw,ly))>.7)this.wish=ly}}
  dispose(){this.untether();this.st.dispose();this.r.dispose();this.m.dispose()}
}

// ------------------------------------------------------------ the stable: the player's horse, companions, tethered horses, small cavalry
export class Stable{
  constructor(g){this.g=g;this.list=[];this.main=null;this.own=false;this.allow=true;this.ready=loadAnimal('horse').then(s=>{this.src=s;for(const f of this.q||[])f()});
    addEventListener('keydown',e=>{if(e.repeat||g.menuOn||g.cineOn||g.paused||g.choosing||!g.P.control)return;if(e.code=='KeyE')this.use();if(e.code=='KeyH')this.call()})}
  later(f){this.src?f():(this.q??=[]).push(f)}
  get riding(){return!!this.g.P.horse}
  add(o){const h=new Horse(this.g,this.src,o);h.owner=this;this.list.push(h);return h}
  remove(h){if(h.rider)this.off(h);h.dispose();this.list.splice(this.list.indexOf(h),1);if(h==this.main)this.main=null}
  clear(){for(const h of [...this.list])if(h!=this.main)this.remove(h)}
  // a standing place out of the camera's sight, near p
  hide(p,d0=20,d1=38){const g=this.g,c=g.cam.position,w=V(0,0,-1).transformDirection(g.cam.matrixWorld),back=Math.atan2(-w.x,-w.z);let b=null,bs=-1e9;for(let i=0;i<48;i++){const a=back+(i/48-.5)*TAU*.62*(i%2?1:.6),d=lerp(d0,d1,fr(i*.618)),x=p.x+Math.sin(a)*d,z=p.z+Math.cos(a)*d,y=meshY(x,z);if(g.seen?.(v1.set(x,y,z),3.5))continue;const sl=Math.hypot(meshY(x+1.5,z)-meshY(x-1.5,z),meshY(x,z+1.5)-meshY(x,z-1.5))/3;if(sl>.42||Math.abs(y-p.y)>d*.45)continue;const top=groundY(g.world,x,z,y+14);if(top>y+.8)continue;if(g.world.pw.intersectionWithShape({x,y:y+1.3,z},ID,new RAPIER.Ball(1),FIX))continue;let ok=0;for(let k=1;k<6;k++){const t=k/6,qx=lerp(x,p.x,t),qz=lerp(z,p.z,t),qy=meshY(qx,qz);if(!g.world.pw.intersectionWithShape({x:qx,y:qy+1.2,z:qz},ID,new RAPIER.Ball(.5),FIX))ok++}const s=ok*3-Math.abs(d-(d0+d1)/2)*.05-sl*6+Math.random();if(s>bs){bs=s;b=V(x,y,z)}}return b}
  // a new chapter starts with an empty road; runs before anything the story asks for
  turn(){const g=this.g;if(this.ch===g.chI)return;this.ch=g.chI;if(g.P.horse)this.off(g.P.horse);this.clear();this.main?.show(false);this.own=(g.chI||0)>=2}
  // story: "the horse waits here". Comes in from out of sight if the player could see it appear
  offer(x,z,yaw){this.turn();this.own=true;this.later(()=>{const g=this.g,H=this.main,Y=meshY(x,z);if(H?.rider)return;if(!H)this.main=this.add({x,z,yaw:yaw??rnd(0,TAU),coat:'cinder',livery:'red'});const h=this.main;if(H&&!h.hidden&&h.p.distanceTo(v1.set(x,h.p.y,z))<22)return;h.show(true);const seen=g.fadeV<.95&&g.seen?.(v1.set(x,Y,z),2.5);if(!seen)h.at(x,z,yaw??h.yaw);else{const q=this.hide(v1.set(x,Y,z).clone(),16,32);if(q){h.at(q.x,q.z,yawTo(q,{x,z}));h.go(x,z,{v:4,near:1.5})}else h.at(x,z,yaw??h.yaw)}});return this}
  // whistle
  call(){const g=this.g,P=g.P;if(!this.own||!this.allow||P.horse||P.mounting)return;g.sound.tone?.(.16,1750,2500,.10,'sine');g.sound.tone?.(.34,2550,1650,.11,'sine',.19);if(g.enemies.some(e=>e.boss&&!e.dead)){g.ui.hint('Your horse will not come near this enemy',3);return}
    this.later(()=>{const h=this.main??=this.add({coat:'cinder',livery:'red',x:P.p.x,z:P.p.z});const d=h.p.distanceTo(P.p),fresh=h.hidden||!h.placed;h.placed=true;if((fresh||d>46)&&!(!fresh&&g.seen?.(h.p,3))){const q=this.hide(P.p);if(!q){g.ui.hint('No answer. Try from more open ground',3);if(fresh)h.show(false);return}h.show(true);h.at(q.x,q.z,yawTo(q,P.p))}h.called=1;h.tt=0;this.fetch(h)})}
  fetch(h){const P=this.g.P;const d=dirOf(this.g.yaw+PI),s=V(d.z,0,-d.x),t=P.p.clone().addScaledVector(d,1.2).addScaledVector(s,h.p.clone().sub(P.p).dot(s)>0?1.9:-1.9);h.go(t.x,t.z,{v:h.p.distanceTo(P.p)>12?10:4,near:1.3}).then(ok=>{if(h.rider)return;h.called=0;if(h.p.distanceTo(P.p)<6)h.snort()})}
  // E
  use(){const g=this.g,P=g.P;if(P.horse){this.dismount();return true}if(P.mounting||P.h.clip)return false;let b=null,d=3.0;for(const h of this.list)if(!h.rider&&!h.hidden&&!h.tie&&!h.pin){const l=Math.min(h.p.distanceTo(P.p),V(h.p.x+Math.sin(h.yaw)*.8,h.p.y,h.p.z+Math.cos(h.yaw)*.8).distanceTo(P.p));if(l<d){d=l;b=h}}if(!b)return false;this.mount(b,P);return true}
  // who: Player or NPC. now: already in the saddle
  mount(h,who,now=false){const g=this.g,isP=who===g.P;if(h.rider||who.horse)return;h.goal=null;h.called=0;h.untether();h.wantV=0;const c=Math.cos(h.yaw),s=Math.sin(h.yaw),dx=who.p.x-h.p.x,dz=who.p.z-h.p.z,side=dx*c-dz*s>=-.15?1:-1;who.horse=h;if(isP)this.main=this.own?h:this.main??h;
    const S=h.S,mk=()=>{h.pin=false;const R=h.rider=new Rider(h,who);R.side=side;R.u=now?1:0;R.n0=b0(h.r);return R};
    if(isP){who.m.col.setEnabled(false);who.lock=null;who.blocking=false;who.armed=0;who.vel.set(0,0,0)}
    who.update=dt=>this.carry(h,who,dt);
    const drop=(n,f)=>who[n]=(...a)=>{this.off(h);return f?.(...a)??Object.getPrototypeOf(who)[n].apply(who,a)};
    if(isP){who.attack=()=>this.dismount();who.cast=()=>this.dismount();who.roll=()=>this.dismount();who.jump=()=>h.jump();who.drink=()=>{if(h.v<8)Object.getPrototypeOf(who).drink.call(who)};drop('place');drop('die');this.last=who.p.clone();if(!this.told){this.told=1;g.ui.hint('W A S D ride · Shift gallop · Space jump · E dismount',7)}}else{who.at=(x,z,yaw=0,y)=>{if(g.cineOn||g.fadeV>.5){this.unride(who);return who.at(x,z,yaw,y)}h.at(x,z,yaw,y);return who};who.walk=(x,z,sp)=>{const p=Array.isArray(x)?x:[[x,z]],v=(Array.isArray(x)?z:sp)||1.8;const[a,...o]=p;return h.go(a[0],a[1],{v,pts:o,near:1.2})}}
    if(now)mk();else{h.pin=true;const far=side*.90*S,T=()=>V(h.p.x+far*c+.12*s,h.p.y,h.p.z-far*s+.12*c),lx=dx*c-dz*s,lz=dx*s+dz*c,pts=[];if(Math.abs(lx)<.62){const zz=lz>0?1.55:-1.45;pts.push(V(h.p.x+side*1.05*c+zz*s,0,h.p.z-side*1.05*s+zz*c))}pts.push(T());h.walkIn={pts,t:0,yaw:h.yaw-PI/2*side,mk,sp:0}}}
  // runs instead of the rider's own update
  carry(h,who,dt){const g=this.g,isP=who===g.P,R=h.rider,H=who.h;
    if(isP){if(who.cine&&!this.cine||who.p.distanceTo(this.last)>1.5||who.dead){this.off(h);return who.update(dt)}for(const k in who.cd)who.cd[k]=Math.max(0,who.cd[k]-dt);who.inv-=dt;who.mp=Math.min(100,who.mp+dt*(g.enemies.length?5.5:14));who.st=Math.min(100,who.st+dt*26);H.emote=g.enemies.length?'angry':'calm'}
    else if(!H.root.visible){h.show(false);who.cape?.update(dt,V(),false);return}
    const w=h.walkIn;if(w){ // walk to the stirrup and turn to face the saddle
      w.t+=dt;const t=w.pts[0],dx=t.x-who.p.x,dz=t.z-who.p.z,l=Math.hypot(dx,dz),last=w.pts.length==1;h.r.lookAt=who.p.clone().add(V(0,1.4,0));w.sp=damp(w.sp,l<.05?0:Math.min(2.6,l*3.2+.35),8,dt);const s=Math.min(l,w.sp*dt);if(l>1e-4){who.p.x+=dx/l*s;who.p.z+=dz/l*s}const a=last&&l<.55?w.yaw:Math.atan2(dx,dz);who.yaw+=angD(who.yaw,a)*Math.min(1,dt*8);who.p.y=damp(who.p.y,h.floor(who.p.x,who.p.z),14,dt);if(!last&&l<.3)w.pts.shift();else if(last&&(l<.05&&Math.abs(angD(who.yaw,w.yaw))<.16||w.t>4)){h.walkIn=null;w.mk()}
      h.update(dt);who.sync();H.update(dt,{speed:w.sp});who.sync();who.cape?.update(dt,g.world.wind??g.wind);if(isP){who.vel.set(0,0,0);who.m.body.setTranslation({x:who.p.x,y:who.p.y+who.m.off,z:who.p.z},true);this.last=who.p.clone()}return}
    h.update(dt);if(!R)return;R.u=clamp(R.u+dt*(R.dir>0?1/1.75:-1/1.45),0,1);if(R.dir<0&&R.u<=0){this.off(h);return}
    H.lookAt=isP&&R.u>=1?(who.roadLook?who.roadLook():h.wish!=null?v3.copy(h.p).add(V(Math.sin(h.wish)*12,2.1,Math.cos(h.wish)*12)).clone():null):H.lookAt;
    const k=ss(.1,.9,R.u),c=Math.cos(h.yaw),s=Math.sin(h.yaw),f=R.side*.90*h.S;who.p.set(lerp(h.p.x+f*c+.12*s,h.p.x,k),lerp(h.p.y,h.r.gy+.80*h.S,k),lerp(h.p.z-f*s+.12*c,h.p.z,k));who.yaw=h.yaw+key(ON.yaw,R.u)[0]*R.side;
    R.update(dt);if(isP){who.vel.set(Math.sin(h.yaw)*h.v,0,Math.cos(h.yaw)*h.v);who.m.grounded=true;who.m.vy=0;who.m.body.setTranslation({x:who.p.x,y:who.p.y+who.m.off,z:who.p.z},true);who.sword.visible=who.unlocked.sword;this.last=who.p.clone()}else who.speed=h.v;
    who.cape?.update(dt,(this.wv??=V()).copy(g.world.wind??g.wind),true)}
  // step down on the free side
  dismount(who=this.g.P){const h=who.horse,R=h?.rider;if(!h||!R||R.dir<0||R.u<1||h.halt)return;const go=()=>{const clear=s=>{const c=Math.cos(h.yaw),z=Math.sin(h.yaw),x=h.p.x+s*.95*c,q=h.p.z-s*.95*z,y=h.floor(x,q);return Math.abs(y-h.p.y)<.55&&!this.g.world.pw.intersectionWithShape({x,y:y+1.05,z:q},ID,new RAPIER.Ball(.3),FIX)};const s=clear(1)?1:clear(-1)?-1:0;if(!s){who===this.g.P&&this.g.ui.hint('No room to step down here',2.5);return}R.side=s;R.dir=-1;h.pin=true;h.v=0};h.halt=go}
  // take the rider off at once (scene cuts, death, the end of the step down)
  off(h){if(h.rider?.dir<0)this.out={who:h.rider.who,yaw:h.yaw+.35*(h.rider.side||1),t:1.2};const R=h.rider,who=R?.who||this.list.length&&[this.g.P,...Object.values(this.g.npc||{})].find(x=>x.horse===h);h.walkIn=null;h.pin=false;h.halt=null;h.rider=null;h.wantV=0;h.wish=null;if(!who)return;for(const n of['update','attack','cast','roll','jump','drink','place','die','at','walk'])if(Object.hasOwn(who,n))delete who[n];who.horse=null;
    if(R){R.end();const c=Math.cos(h.yaw),s=Math.sin(h.yaw),f=R.side*.90*h.S;who.p.set(h.p.x+f*c+.12*s,0,h.p.z-f*s+.12*c);who.p.y=h.floor(who.p.x,who.p.z)+.03;who.yaw=h.yaw-PI/2*R.side}
    if(who===this.g.P){who.m.col.setEnabled(true);who.m.teleport(who.p.clone());who.vel.set(0,0,0);who.h.air=0}else{who.lv=who.lw=who.speed=0;h.lead=null}who.sync()}
  // an NPC on a horse of its own, riding with the player (or another rider). x left, z front, in metres
  ride(npc,{coat='brown',livery='blue',x=2.2,z=-.6,with:w,now=true,at}={}){this.turn();this.later(()=>{if(npc.horse)return;const p=at?V(at[0],0,at[1]):npc.p,h=this.add({coat,livery,x:p.x,z:p.z,yaw:at?.[2]??npc.yaw,scale:.98+Math.random()*.05});this.mount(h,npc,now);h.lead={who:w||this.g.P,x,z}})}
  unride(npc){const h=npc.horse;if(h){this.off(h);h.lead=null}}
  // two riders side by side: the player's horse falls in with a companion who is leading the way
  pace(h){let b=null,d=8;for(const o of this.list)if(o!==h&&o.rider&&o.goal){const l=o.p.distanceTo(h.p);if(l<d){d=l;b=o}}if(!b)return 0;const c=dirOf(b.yaw),al=(b.p.x-h.p.x)*c.x+(b.p.z-h.p.z)*c.z;return clamp(b.v+al*.45,.8,7)}
  // story: a mounted npc leads along points [[x,z],...] at a talking walk and waits when the player falls behind. Resolves at the end
  stroll(npc,pts,v=1.8){const h=npc.horse;if(!h)return npc.walk(pts,v);const[a,...o]=pts;return h.go(a[0],a[1],{v,pts:o,near:1.5,wait:this.g.P})}
  // the companion who follows on foot takes a horse when the player does, and steps down again afterwards
  company(dt){const g=this.g,P=g.P,f=g.follower;if(!f||g.cineOn||!this.ready||!this.src)return;const up=P.horse?.rider?.u>=1;
    if(up&&!f.horse&&!f.noRide&&f.h.root.visible){f.wt=(f.wt||0)+dt;let s=f.steed;if(s&&!this.list.includes(s))s=f.steed=null;if(!s){if(f.wt<1.2)return;const q=this.hide(f.p,14,26);if(!q)return;s=f.steed=this.add({x:q.x,z:q.z,yaw:yawTo(q,f.p),coat:f.coat||['brown','chestnut','dun','grey'][this.list.length%4],livery:f.livery||'blue'});s.go(f.p.x+1.4,f.p.z,{v:7,near:1.6})}
      const l=s.p.distanceTo(f.p);if(l<3){f.dest=null;f.speed=0;this.mount(s,f);s.lead={who:P,x:2.3,z:-.4};f.wt=0}else if(!s.goal&&!s.v)s.go(f.p.x,f.p.z,{v:7,near:1.8});else if(P.p.distanceTo(f.p)>30&&!g.seen?.(f.p)&&!g.seen?.(s.p,3)){this.mount(s,f,true);s.lead={who:P,x:2.3,z:-.4};f.wt=0}}
    if(!P.horse&&f.horse?.rider?.u>=1&&f.p.distanceTo(P.p)<14&&!f.horse.goal){f.wt=(f.wt||0)+dt;if(f.wt>1){f.wt=0;this.dismount(f)}}}
  // a horse standing at a rail or post
  tether(x,z,yaw=0,o={}){this.turn();this.later(()=>{const h=this.add({coat:o.coat||Object.keys(COATS)[this.list.length%6],livery:o.livery||'grey',x,z,yaw,...o});const f=dirOf(yaw),px=o.post?.[0]??x+f.x*1.9,pz=o.post?.[1]??z+f.z*1.9;h.tether(px,h.floor(px,pz)+(o.h||1.05),pz);o.then?.(h)})}
  // once per step, after the player and NPCs have been updated
  update(dt){const g=this.g,P=g.P;this.turn();
    // back on the ground: turn from the saddle to look past the horse's shoulder, so that a drawn blade is clear of it
    const o=this.out;if(o){o.t-=dt;const w=o.who;if(o.t<0||w.horse||g.cineOn||(w===g.P&&w.vel.length()>.4))this.out=null;else w.yaw+=angD(w.yaw,o.yaw)*Math.min(1,dt*5)}
    this.company(dt);for(const h of this.list){if(!h.rider&&!h.walkIn&&!h.hidden)h.update(dt)}
    if(P.control&&!P.horse&&!g.cineOn){let n=false;for(const h of this.list)if(!h.hidden&&!h.rider&&!h.tie&&h.p.distanceTo(P.p)<2.7)n=true;if(n&&!this.near&&!g.enemies.length)g.ui.hint('E to mount',3);this.near=n}}
  // camera: how much further back it should sit
  get back(){const h=this.g.P.horse;if(!h?.rider)return 0;return(1.15+clamp((h.v-4)/7,0,1)*1.5)*ss(.2,.9,h.rider.u)}
}
export const spawnStable=g=>new Stable(g);
