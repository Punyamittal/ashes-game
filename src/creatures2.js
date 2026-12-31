// Wildlife: living ambience only. Nothing here can hurt, block or distract the enemy code.
// Entry point: const wild = spawnWildlife(game); wild.update(dt) each step; wild.dispose().
import * as THREE from 'three';
import * as SK from 'three/addons/utils/SkeletonUtils.js';
import {loadGLB} from './materials.js';
import {BRANCH,heightAt,corridor,AREA,PATH,LOC,noise} from './terrain.js';import {story} from './story.js';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),{clamp,lerp}=THREE.MathUtils,PI=Math.PI,TAU=PI*2,fr=x=>x-Math.floor(x),sst=x=>{x=x<0?0:x>1?1:x;return x*x*(3-2*x)},ss=(a,b,x)=>sst((x-a)/(b-a)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt)),rnd=(a=0,b=1)=>a+Math.random()*(b-a),pick=a=>a[Math.random()*a.length|0];

// ------------------------------------------------------------ ground: the drawn 2 m grid, not the smooth function, so feet meet the visible surface
const GN=Math.round(AREA.w/AREA.step)+1,GM=Math.round(AREA.d/AREA.step)+1,GH=new Float32Array(GN*GM).fill(NaN);
const gh=(i,j)=>{const k=j*GN+i;let h=GH[k];if(h!==h)h=GH[k]=heightAt(AREA.x0+i*AREA.step,AREA.z0+j*AREA.step);return h};
export function meshY(x,z){const u=(x-AREA.x0)/AREA.step,v=(z-AREA.z0)/AREA.step;if(u<0||v<0||u>=GN-1||v>=GM-1)return heightAt(x,z);const i=u|0,j=v|0,a=u-i,b=v-j,h1=gh(i+1,j),h2=gh(i,j+1);if(a+b<=1){const h0=gh(i,j);return h0+(h1-h0)*a+(h2-h0)*b}const h3=gh(i+1,j+1);return h3+(h2-h3)*(1-a)+(h1-h3)*(1-b)}

// ------------------------------------------------------------ materials
export const wildU={t:{value:0},wind:{value:V(1,0,.4)},night:{value:0},frost:{value:0}};
function data(n,f,srgb=false){const d=new Uint8Array(n*n*4);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const c=f(i/n,j/n),k=(j*n+i)*4;for(let q=0;q<4;q++)d[k+q]=clamp(c[q]??1,0,1)*255}const t=new THREE.DataTexture(d,n,n);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t}
// strand map: R = height at which this hair ends, G = tone of its lock, B = slow variation. 0.32 m per tile
let _fur;const furTex=()=>_fur??=(()=>{const N=46,M=13,R=[],Q=[];for(let i=0;i<N*N;i++)R.push([Math.random(),Math.random(),.45+.55*Math.random(),Math.random()]);for(let i=0;i<M*M;i++)Q.push([Math.random(),Math.random(),Math.random()]);
  const cell=(u,v,n,L)=>{let b=9,w=null;const x=u*n,y=v*n,ci=Math.floor(x),cj=Math.floor(y);for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const p=L[((cj+dj+n)%n)*n+((ci+di+n)%n)],d=Math.hypot(ci+di+.15+p[0]*.7-x,cj+dj+.15+p[1]*.7-y);if(d<b){b=d;w=p}}return[b,w]};
  return data(512,(u,v)=>{const [d,p]=cell(u,v,N,R),[e,q]=cell(u,v,M,Q);return[clamp((1-d*1.25)*p[2]*(1.12-.45*e),0,1),.35+.4*p[3]+.25*q[2],1-e,1]})})();
let _vane;const vaneTex=()=>_vane??=data(256,(u,v)=>{const s=Math.abs(u-.44),b=Math.sin((v*46+s*34)*TAU)*.5+.5;const nx=(u<.44?-1:1)*(s<.03?.55:.10)+(b-.5)*.16,ny=(b-.5)*.22;return[.5+nx*.5,.5+ny*.5,.95,1]});
let _plume;const plumeTex=()=>_plume??=data(512,(u,v)=>{const n=26,y=v*n;let h=0,X=0,Y=0;for(let r=0;r<2;r++){const j=Math.floor(y)-r,x=u*n+(((j%2)+2)%2)*.5,cx=x-Math.floor(x)-.5,cy=(y-j)*.72;const d=Math.hypot(cx*1.15,cy-.35);if(d<.72&&(1-r*.3)>h){h=1-r*.3;X=cx;Y=cy-.35}}return[.5+X*.55,.5+Y*.42,.9,1]});
const SG=new WeakMap();// one shell geometry per level of detail, shared by every animal of a kind
const shellGeo=(o,l)=>{let a=SG.get(o);if(!a)SG.set(o,a=LODN.map(n=>{const g=new THREE.InstancedBufferGeometry();g.index=o.index;for(const k in o.attributes)g.setAttribute(k,o.attributes[k]);g.instanceCount=n;return g}));return a[l]};
function furMat(o={}){ // o: N shells (0 = skin), tint, spirit
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88,metalness:0,color:o.tint||'#fff'}),N=o.N||0;if(N){m.alphaTest=.5;m.alphaToCoverage=true}
  const U=m.userData.u={uN:{value:N||1},uLen:{value:o.len??1},uFade:{value:1},uSkin:{value:o.skin?1:0},uRimC:{value:new THREE.Color(o.rim||'#ffffff')},uRim:{value:o.rimK??.55},uGlow:{value:new THREE.Color(o.glow||'#000')},uFrostK:{value:o.frost??.5},uWhite:{value:o.white||0}};
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U,{tFur:{value:furTex()},uT:wildU.t,uWindV:wildU.wind,uFrost:wildU.frost});
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>\nuniform float uN,uLen,uT;uniform vec3 uWindV;varying float vH,vL;varying vec2 vF;varying vec3 vUpN;`)
     .replace('#include <begin_vertex>',`#include <begin_vertex>\nvF=uv*4.0;vL=color.a*.10*uLen;
#ifdef SHELL
vH=(float(gl_InstanceID)+1.)/uN;vec3 cmb=vec3(0.,-.50,-.86);cmb-=objectNormal*dot(cmb,objectNormal);float sw=sin(uT*3.1+position.z*7.+position.y*5.)*.5+.5;
transformed+=objectNormal*vL*vH*(1.-.38*vH)*.86+(cmb*(.35+.80*vH)+vec3(sin(uT*2.3+position.z*9.),0.,0.)*.10*sw*length(uWindV)*.3*vH)*vL*vH;
#else
vH=0.;
#endif`).replace('#include <project_vertex>',`#include <project_vertex>\nvUpN=inverseTransformDirection(transformedNormal,viewMatrix);`);
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>\nuniform sampler2D tFur;uniform vec3 uRimC,uGlow;uniform float uFade,uRim,uSkin,uFrost,uFrostK,uWhite;varying float vH,vL;varying vec2 vF;varying vec3 vUpN;vec3 fS;`)
     .replace('#include <color_fragment>',`#include <color_fragment>\nfS=texture2D(tFur,vF).rgb;{float lm=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.78,.84)*(.62+.85*sqrt(lm)),uWhite);}float vD=length(vViewPosition);
float dth=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(uFade<.999&&dth>uFade)discard;
float tone=(.80+.36*fS.g)*(.84+.32*texture2D(tFur,vF*.17).b);
#ifdef SHELL
if(vL<.0045)discard;float ha=fS.r-vH*.82;diffuseColor.a=clamp(ha/max(fwidth(fS.r)*1.2,.04)+.5,0.,1.);diffuseColor.rgb*=mix(.50,1.14,vH)*tone;
#else
diffuseColor.a=1.;diffuseColor.rgb*=mix(mix(1.,.45,smoothstep(.003,.018,vL)),1.,uSkin)*tone;
#endif
float fz=smoothstep(.35,.95,normalize(vUpN).y+(fS.b-.5)*.6)*uFrost*uFrostK*mix(.35,1.,vH);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92),fz);`)
     .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>\nnormal=normalize(normal+(vec3(dFdx(fS.r),dFdy(fS.r),0.)*-.5*smoothstep(9.,2.,vD)*step(.5,1.-uSkin*.5)));`)
     .replace('#include <opaque_fragment>',`float rf=pow(1.-saturate(dot(normalize(vViewPosition),normal)),2.6);outgoingLight+=uRimC*rf*uRim*(reflectedLight.directDiffuse*1.3+reflectedLight.indirectDiffuse)+uGlow*(.10+rf*1.6+vH*.12);outgoingLight=mix(vec3(.02),min(outgoingLight,vec3(2.2)),vec3(lessThan(abs(outgoingLight),vec3(1e4))));\n#include <opaque_fragment>`)};
  if(N)m.defines={...m.defines,SHELL:1};m.customProgramCacheKey=()=>'wfur'+(N?1:0);return m}
function glossMat(eye='#ffb040',k=1){const m=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.26,clearcoat:.6,clearcoatRoughness:.12});const U=m.userData.u={uFade:{value:1},uEyeC:{value:new THREE.Color(eye)},uEyeK:{value:k}};m.onBeforeCompile=s=>{Object.assign(s.uniforms,U,{uNight:wildU.night});s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uFade,uNight,uEyeK;uniform vec3 uEyeC;')
  .replace('#include <color_fragment>','#include <color_fragment>\nif(uFade<.999&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>uFade)discard;')
  .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=uEyeC*smoothstep(.12,.30,vColor.r-vColor.b)*uNight*uEyeK*pow(saturate(dot(normalize(vViewPosition),normal)),2.);')};const g0=m.onBeforeCompile;m.onBeforeCompile=s=>{g0(s);s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=min(outgoingLight,vec3(3.));\n#include <opaque_fragment>')};m.customProgramCacheKey=()=>'wgloss';return m}
const antlerMat=c=>{const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62,color:c||'#fff',emissive:c?'#34404c':'#000'});if(c)m.color.set('#d6e4ff').multiplyScalar(4.2);const U=m.userData.u={uFade:{value:1}};m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform float uFade;').replace('#include <color_fragment>','#include <color_fragment>\nif(uFade<.999&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>uFade)discard;')};m.customProgramCacheKey=()=>'wantl';return m};
const MATS={};
function birdMats(k){return MATS[k]??=k=='raven'?{feather:new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.60,side:2,normalMap:vaneTex(),normalScale:new THREE.Vector2(.6,.6),sheen:.45,sheenColor:new THREE.Color('#33458a'),sheenRoughness:.38}),plume:new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.68,normalMap:plumeTex(),normalScale:new THREE.Vector2(.28,.28),sheen:.45,sheenColor:new THREE.Color('#33458a'),sheenRoughness:.4}),gloss:glossMat('#000',0)}
  :{feather:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.74,side:2,normalMap:vaneTex(),normalScale:new THREE.Vector2(.9,.9)}),plume:new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,normalMap:plumeTex(),normalScale:new THREE.Vector2(.38,.38)}),gloss:glossMat('#ffb040',.0)}}
const LODN=[14,9,5];
function furSet(k,o){return MATS[k]??={skin:furMat({...o,N:0}),far:furMat({...o,N:0,skin:1}),sh:LODN.map(N=>furMat({...o,N})),gloss:glossMat(o.eye||'#ffb040',o.eyeK??1),antler:antlerMat(o.antler)}}

// ------------------------------------------------------------ models
function rebind(scene){scene.updateMatrixWorld(true);const w=new Map(),sk=new Set();scene.traverse(o=>{if(o.isBone)w.set(o,o.getWorldPosition(V()));if(o.isSkinnedMesh)sk.add(o)});for(const [b,p] of w){b.quaternion.identity();b.scale.set(1,1,1);b.position.copy(p);if(w.has(b.parent))b.position.sub(w.get(b.parent))}for(const m of sk){m.skeleton.bones.forEach((b,i)=>m.skeleton.boneInverses[i].makeTranslation(-w.get(b).x,-w.get(b).y,-w.get(b).z));m.bindMatrix.identity();m.bindMatrixInverse.identity()}scene.updateMatrixWorld(true)}
const srcs={};
export const loadAnimal=n=>srcs[n]??=loadGLB(`/models/${n}.glb`).then(g=>{if(!g.scene.userData.rb){g.scene.userData.rb=1;rebind(g.scene)}return g.scene});
function clone(src){const root=SK.clone(src),b={},mesh={};root.traverse(o=>{if(o.isBone){b[o.name]=o;o.userData.r0=o.position.clone();o.matrixAutoUpdate=true}if(o.isMesh)(mesh[o.material.name.replace(/\.\d+$/,'')]??=[]).push(o)});
  const abs={};for(const n in b){const p=V();let o=b[n];while(o&&o.isBone){p.add(o.userData.r0);o=o.parent}abs[n]=p}return{root,b,mesh,abs}}

// ------------------------------------------------------------ quadruped rig
// Legs are driven by footfall phase. A planted foot is a fixed world point; the body moves over it and IK fills in the joints.
const GAIT={ // touchdown phase LH RH LF RF, share of the stride on the ground
  walk:{o:[0,.5,.25,.75],b:.63},trot:{o:[0,.5,.5,1],b:.43},gallop:{o:[0,.12,.43,.56],b:.27},bound:{o:[0,.05,.46,.52],b:.24}};
export const SPEC={
  wolf:{r:1.55,cy:.55,clr:[.085,.10],neckRest:.10,chainTail:5,tailUp:0,run:'gallop',lk:[1.25,.6],bob:1,flex:1,fRoll:.8},
  stag:{r:2.3,cy:1.1,clr:[.13,.15],neckRest:0,chainTail:2,tailUp:0,run:'bound',lk:[1.3,.6],bob:1,flex:.6,fRoll:.7},
  ibex:{r:1.5,cy:.6,clr:[.10,.11],neckRest:0,chainTail:2,tailUp:0,run:'bound',lk:[1.2,.6],bob:1,flex:.6,fRoll:.7}};
const QA=()=>new THREE.Quaternion(),E=new THREE.Euler(),q1=QA(),q2=QA(),q3=QA(),v1=V(),v2=V(),v3=V();
const zx=(q,d,t)=>{const cz=Math.cos(d/2),sz=Math.sin(d/2),cx=Math.cos(t/2),sx=Math.sin(t/2);return q.set(cz*sx,sz*sx,sz*cx,cz*cx)};
export class QuadRig{
  constructor(src,kind,o={}){const c=clone(src);Object.assign(this,c);this.kind=kind;this.o={scale:1,...o};const sp=this.sp=SPEC[kind];const S=this.S=this.o.scale;this.root.scale.setScalar(S);const A=this.abs;
    this.h=A.scapL.y;this.hl=(A.femL.y+A.humL.y)/2;this.len=A.chest.z-A.hips.z;
    this.legs=['LH','RH','LF','RF'].map((n,i)=>{const s=n[0],hind=n[1]=='H',B=hind?['fem','tib','met','toe']:['hum','rad','car','paw'],P=B.map(k=>A[k+s]),[a,e,w,k]=P,yz=(p,q)=>Math.hypot(p.y-q.y,p.z-q.z),an=(p,q)=>Math.atan2(q.z-p.z,q.y-p.y);
      return{n,s,hind,i,B:B.map(k=>this.b[k+s]),P,l1:yz(a,e),l2:yz(e,w),a1:an(a,e),a2:an(e,w),wk:V(0,w.y-k.y,w.z-k.z),mx:w.x-k.x,kh:k.y,nx:k.x,nz:k.z,dl:Math.atan2(w.x-a.x,-(w.y-a.y)),on:true,w:V(),from:V(),foot:V(),u:0,q0:0,th:0,roll:0,air:0,first:true,scap:hind?null:this.b['scap'+s]}});
    this.ph=Math.random();this.t=Math.random()*50;this.pos=V();this.yaw=0;this.speed=0;this.vel=V();this.pp=V();this.off=[0,.5,.25,.75];this.beta=.63;this.g='walk';this.gw={walk:1,trot:0,gallop:0};this.slope=0;this.side=0;this.om=0;this.pyaw=0;this.acc=0;
    this.pose={neck:0,head:0,jaw:0,ear:0,tail:0,crouch:0,front:0,sit:0};this.tg={...this.pose};this.look=[0,0,0,0];this.lookAt=null;this.tail=Array.from({length:8},()=>[0,0,0,0]);this.brR=1;this.br=0;this.earT=[0,0];this.earC=[0,0];this.earN=0;this.seed=Math.random()*99;this.slide=0;this.slideN=0;
    this.setMats(o.mats);this.root.traverse(m=>{if(m.isMesh){m.boundingSphere=new THREE.Sphere(V(0,sp.cy,0),sp.r);m.frustumCulled=true;m.receiveShadow=true;m.castShadow=true}});this.lod=-9;this.setLod(0)}
  setMats(M){this.M=M;const A=(k,m)=>this.mesh[k]?.forEach(o=>o.material=m);A('fur',M.skin);A('gloss',M.gloss);A('antler',M.antler);this.shells=(this.mesh.fur||[]).map(o=>{const s=new THREE.SkinnedMesh(shellGeo(o.geometry,0),M.sh[0]);s.userData.src=o.geometry;s.bind(o.skeleton,o.bindMatrix);s.bindMode=o.bindMode;s.castShadow=false;s.receiveShadow=true;s.boundingSphere=new THREE.Sphere(V(0,this.sp.cy,0),this.sp.r);o.parent.add(s);return s})}
  setLod(l){if(l==this.lod)return;this.lod=l;for(const s of this.shells){s.visible=l<3;if(l<3){s.material=this.M.sh[l];s.geometry=shellGeo(s.userData.src,l)}}this.mesh.fur?.forEach(o=>o.material=l<3?this.M.skin:this.M.far);for(const k in this.mesh)for(const o of this.mesh[k])o.castShadow=l<4;for(const s of this.shells)s.castShadow=false}
  shadow(on){if(this.sh===on)return;this.sh=on;for(const k in this.mesh)for(const o of this.mesh[k])o.castShadow=on}
  place(x,z,yaw){this.pos.set(x,0,z);this.pp.copy(this.pos);this.yaw=this.pyaw=yaw;this.vel.set(0,0,0);this.speed=0;this.slope=0;this.first=true;for(const l of this.legs)l.first=true}
  ground(x,z){return meshY(x,z)}
  static stride(v,h){const u=v/Math.sqrt(9.8*h);return Math.max(.42,u<1.6?2.05*Math.pow(u,.62):2.05*Math.pow(1.6,.62)+(u-1.6)*1.02)*h}
  update(dt){
    if(dt<=0)return;const S=this.S,H=this.hl*S,p=this.pos,b=this.b,A=this.abs,sp=this.sp,P=this.pose,T=this.tg;this.t+=dt;const t=this.t;
    const ivx=(p.x-this.pp.x)/dt,ivz=(p.z-this.pp.z)/dt;this.pp.copy(p);const kv=1-Math.exp(-dt*14);this.vel.x+=(ivx-this.vel.x)*kv;this.vel.z+=(ivz-this.vel.z)*kv;const v=Math.hypot(this.vel.x,this.vel.z);this.acc=damp(this.acc,clamp((v-this.speed)/dt,-12,12),6,dt);this.speed=v;
    const om=wrap(this.yaw-this.pyaw)/dt;this.pyaw=this.yaw;this.om=damp(this.om,clamp(om,-4,4),7,dt);
    for(const k in P)P[k]=damp(P[k],T[k],k=='jaw'||k=='ear'?9:k=='front'||k=='neck'?2.6:4,dt);
    const u=v/Math.sqrt(9.8*H),moving=v>.12;
    // gait choice with hysteresis, then blended timing
    if(this.g=='walk'&&u>.74)this.g='trot';else if(this.g=='trot'&&u<.56)this.g='walk';else if(this.g=='trot'&&u>1.62)this.g='gallop';else if(this.g=='gallop'&&u<1.32)this.g='trot';
    for(const k in this.gw)this.gw[k]=damp(this.gw[k],this.g==k?1:0,6,dt);const W=this.gw,G=this.g=='gallop'?GAIT[sp.run]:GAIT[this.g];
    for(let i=0;i<4;i++)this.off[i]+=clamp(G.o[i]-this.off[i],-dt*.9,dt*.9);const bt=G.b-(this.g=='walk'?.09*clamp((u-.25)/.5,0,1):.05*clamp((u-1)/2,0,1));this.beta+=clamp(bt-this.beta,-dt*.7,dt*.7);const be=this.beta;
    const L=QuadRig.stride(v,H)*(1-.7*Math.min(.6,Math.abs(this.slope))),f=moving?clamp(v/L,.35,4.2):0,Tst=f?1/f:1;this.ph+=dt*f;const ph=this.ph,mv=this.mv=damp(this.mv||0,moving?1:0,7,dt);this.freq=f;
    const cy=Math.cos(this.yaw),sy=Math.sin(this.yaw),wx=(x,z)=>p.x+(x*cy+z*sy)*S,wz=(x,z)=>p.z+(-x*sy+z*cy)*S;
    // terrain under shoulders and hips
    const zf=A.humL.z,zh=A.femL.z,gF=(this.ground(wx(.1,zf),wz(.1,zf))+this.ground(wx(-.1,zf),wz(-.1,zf)))/2,gH=(this.ground(wx(.1,zh),wz(.1,zh))+this.ground(wx(-.1,zh),wz(-.1,zh)))/2,gl=this.ground(wx(.25,0),wz(.25,0)),gr=this.ground(wx(-.25,0),wz(-.25,0));
    const sl=Math.atan2(gF-gH,(zf-zh)*S),kS=this.first?1:1-Math.exp(-dt*9),y0=(gF+gH)/2;this.slope+=(clamp(sl,-.65,.65)-this.slope)*kS;this.side+=(clamp(Math.atan2(gl-gr,.5*S),-.4,.4)-this.side)*kS;this.gy=this.first?y0:this.gy+(y0-this.gy)*(1-Math.exp(-dt*14));
    this.root.position.set(p.x,this.gy,p.z);this.root.rotation.set(0,this.yaw,0);const gy=this.gy;
    // body motion from the footfalls
    const C=x=>Math.cos(x*TAU),h=this.h,ww=W.walk*mv,wt=W.trot*mv,wg=W.gallop*mv,run=clamp((u-1.3)/1.5,0,1);
    let bob=wt*-.020*h*C(2*(ph-be/2))+wg*(.030+.02*run)*h*C(ph-.92)+ww*.007*h*C(2*(ph-.32)),pitch=ww*.018*C(2*(ph-.32))+wg*-.085*C(ph-.19)*(.6+.4*run)-this.acc*.006,flex=wg*sp.flex*C(ph-.93)*(.6+.4*run),lat=ww*Math.sin((ph-.05)*TAU)*.055+wt*Math.sin(ph*TAU)*.022;
    const breath=Math.sin(this.br+=dt*(1.5+this.brR*1.6)*(1+this.brR*.9));this.brR=damp(this.brR,clamp(.25+u*.9,.25,2.2),u>this.brR?.5:.12,dt);
    const idle=1-mv,shift=Math.sin(t*.31+this.seed)*.6+Math.sin(t*.19+this.seed*2)*.4,om2=clamp(this.om,-2.2,2.2),turn=om2*.075*(.4+.6*mv),roll=clamp(-this.om*v*.028,-.26,.26)-this.side*.35+ww*.02*Math.sin((ph+.18)*TAU)+idle*shift*.022;
    const crouch=P.crouch*h*.16+Math.abs(this.slope)*.05*h+run*.03*h;
    // spine chain in root space
    const R=this.R??={hips:QA(),chest:QA(),hp:V(),cp:V()};
    const front=P.front;  // lower the forehand to graze or bow
    const hx=-this.slope+pitch-flex*.20+front*.10,s1=flex*.15+front*.06,s2=flex*.13+front*.06,s3=-flex*.05+front*.02;
    b.hips.position.copy(b.hips.userData.r0);b.hips.position.y+=bob-crouch+.030*h*(1-mv);
    // the hips follow the ground under the hips; the chest follows from the pitch
    b.hips.position.y+=((gH+(gF-gH)*((A.hips.z-zh)/(zf-zh)))-gy)/S;b.hips.position.x+=idle*shift*.018*h+ww*Math.sin((ph-.32+.25)*TAU)*.012*h;b.hips.position.z+=-flex*.03*h;
    b.hips.quaternion.setFromEuler(E.set(hx,-turn*1.4-lat*1.1,roll,'YXZ'));b.spine1.quaternion.setFromEuler(E.set(s1,turn+lat*.8,-roll*.1,'YXZ'));b.spine2.quaternion.setFromEuler(E.set(s2,turn+lat*.8,-roll*.1,'YXZ'));b.chest.quaternion.setFromEuler(E.set(s3+breath*.004*(.6+this.brR),turn+lat*.4,-roll*.15,'YXZ'));
    R.hp.copy(b.hips.position);R.hips.copy(b.hips.quaternion);R.cp.copy(R.hp);R.chest.copy(R.hips);for(const n of['spine1','spine2','chest']){R.cp.add(v1.copy(b[n].userData.r0).applyQuaternion(R.chest));R.chest.multiply(b[n].quaternion)}
    const k=1+breath*.010*(.5+this.brR*.5);b.spine2.scale.set(k,1+(k-1)*.6,1);b.chest.scale.set(1/k,1/(1+(k-1)*.6),1);
    this.solve(dt,ph,be,Tst,f,moving,mv,W,u,cy,sy,gy);
    // head: ears first, then head, neck last
    let ly=0,lp=0;const nk=b.neck0;if(this.lookAt){v1.copy(this.lookAt).sub(p);const lx=(v1.x*cy-v1.z*sy)/S,lz=(v1.x*sy+v1.z*cy)/S-A.head.z,lh=(this.lookAt.y-gy)/S-(A.head.y+.02);ly=Math.atan2(lx,lz);lp=-Math.atan2(lh,Math.hypot(lx,lz));this.la=ly;if(Math.abs(ly)>2.5)ly=0;ly=clamp(ly,-sp.lk[0],sp.lk[0]);lp=clamp(lp,-sp.lk[1],sp.lk[1])}else this.la=null;
    const K=this.look;K[0]=damp(K[0],ly,5.5,dt);K[1]=damp(K[1],lp,5.5,dt);K[2]=damp(K[2],ly,2.6,dt);K[3]=damp(K[3],lp,2.6,dt);
    const nod=ww*.050*C(2*(ph-.60))+wt*.010*C(2*ph)+wg*.10*C(ph-.62),lvl=-(hx+s1+s2+s3)*.72;// the head stays the steadiest part
    const nk0=sp.neckRest+P.neck+nod+mv*.10*W.trot+wg*(.24+.16*run)+lvl*.45,idl=idle*(Math.sin(t*.47+this.seed)*.03);
    b.neck0.quaternion.setFromEuler(E.set(nk0+K[3]*.22+idl,K[2]*.34+turn*1.3-lat*1.0,-roll*.25,'YXZ'));b.neck1.quaternion.setFromEuler(E.set(P.neck*.72+nod*.6+wg*.10+lvl*.35+K[3]*.25,K[2]*.33+turn*1.2-lat*.8,-roll*.3,'YXZ'));
    b.head.quaternion.setFromEuler(E.set(P.head-(P.neck*.55+nod*1.35+wg*.34*(1+.5*run)+mv*.05*W.trot)+lvl*.20+K[1]-K[3]*.47,K[0]-K[2]*.67+idle*Math.sin(t*.37+this.seed*3)*.03,(K[0]-K[2])*.15-roll*.3,'YXZ'));
    b.jaw.quaternion.setFromEuler(E.set(P.jaw*.42+(this.kind=='wolf'?clamp(this.brR-.9,0,1)*(.12+.035*Math.sin(this.br*2.6)):0)+(this.chew?Math.max(0,Math.sin(t*8.5))*.10:0),this.chew?Math.sin(t*8.5+1)*.05:0,0));
    if((this.earN-=dt)<0){this.earN=rnd(.5,3.2);const e=Math.random()<.5?0:1;this.earT[e]=rnd(-.5,.5);if(Math.random()<.4)this.earT[1-e]=this.earT[e]*-1}
    for(let e=0;e<2;e++){const s=e?-1:1;let g=this.earT[e];if(this.la!=null&&Math.abs(this.la)<2.4)g=clamp(this.la*s,-.35,.9)*-.6;this.earC[e]=damp(this.earC[e],g,13,dt);b[e?'earR':'earL'].quaternion.setFromEuler(E.set(-P.ear*.95-wg*.45,s*(this.earC[e]*-.8+P.ear*.5),s*-P.ear*.45,'YXZ'))}
    // tail: a chain of damped springs driven by what the pelvis does
    const n=sp.chainTail,dr=clamp(-om2*.16-lat*2.2,-.5,.5)+idle*Math.sin(t*1.1+this.seed)*.05*(1+P.tail),up=-(P.tail*.55)-wg*.42-wt*.22-ww*.05+hx*-.5;
    for(let i=0;i<n;i++){const c=this.tail[i],ty=i?this.tail[i-1][0]*.85:dr,tx=(i?this.tail[i-1][1]*.55:up)-(i>1?P.tail*.10:0)+(i==1?bob*3:0),st=120-i*14,dm=13-i*1.4,m=Math.min(dt,.033);c[2]+=((ty-c[0])*st-c[2]*dm)*m;c[3]+=((tx-c[1])*st-c[3]*dm)*m;c[0]=clamp(c[0]+c[2]*m,-.7,.7);c[1]=clamp(c[1]+c[3]*m,-.9,.6);b['tail'+i].quaternion.setFromEuler(E.set(-c[1]*-1*(i<2?1:.7),c[0],0,'YXZ'))}
    this.first=false}
  solve(dt,ph,be,Tst,f,moving,mv,W,u,cy,sy,gy){const S=this.S,p=this.pos,R=this.R,A=this.abs,h=this.h,reach=.30*h*(1+.5*clamp(u-.8,0,1));let stepping=false;for(const l of this.legs)if(!l.on&&!l.moving)stepping=true;
    const yf=this.om*be*Tst*.5,vx=this.vel.x,vz=this.vel.z;
    for(const l of this.legs){const q=fr(ph-this.off[l.i]),nx=l.nx,nz=l.nz-(l.hind?.045*h*(1-mv):0);
      if(l.first){l.w.set(p.x+(nx*cy+nz*sy)*S,0,p.z+(-nx*sy+nz*cy)*S);l.w.y=this.ground(l.w.x,l.w.z);l.foot.copy(l.w);l.on=true;l.first=false;l.u=0}
      // where the foot wants to stand now, in world space
      const hx=p.x+(nx*cy+nz*sy)*S,hz=p.z+(-nx*sy+nz*cy)*S;
      if(l.on){const dx=l.w.x-hx,dz=l.w.z-hz,d=Math.hypot(dx,dz)/S;
        if(moving){const left=1-q;if((q>=be&&left>.16)||(d>reach*1.45&&left>.1)){l.on=false;l.moving=true;l.q0=Math.max(q,.0);l.qe=1;if(q<be)l.q0=q;l.u=0;l.from.copy(l.w)}}
        else if(!stepping&&(d>.055*h||Math.abs(wrap(this.yaw-(l.yaw??this.yaw)))>.4)){l.on=false;l.moving=false;l.u=0;l.from.copy(l.w);stepping=true}}
      if(!l.on){let trem=0,du;if(l.moving&&moving){const un=clamp((q-l.q0)/(1-l.q0),0,1);if(un<l.u-.35)l.u=1;else l.u=Math.max(l.u,un);trem=(1-l.u)*(1-l.q0)*Tst;du=(1-l.q0)*Tst}else{l.u+=dt/.30;trem=0;du=.3}
        const ya=this.yaw+this.om*trem,c2=Math.cos(ya+yf*.0),s2=Math.sin(ya),lead=moving&&l.moving?be*Tst*.5:0;
        const tx=p.x+vx*(trem+lead)+(nx*c2+nz*s2)*S,tz=p.z+vz*(trem+lead)+(-nx*s2+nz*c2)*S,ty=this.ground(tx,tz);
        if(l.u>=.999){l.on=true;l.w.set(tx,ty,tz);l.foot.copy(l.w);l.yaw=this.yaw;l.plant=true}
        else{const e=l.u*l.u*(3-2*l.u),lift=(this.sp.clr[l.hind?0:1]*(.55+.65*clamp(u,0,1.6))*h*(l.moving?1:.55))*Math.pow(Math.sin(PI*Math.pow(l.u,.82)),1.15)*S;l.foot.set(lerp(l.from.x,tx,e),lerp(l.from.y,ty,e)+lift,lerp(l.from.z,tz,e))}}
      else l.foot.copy(l.w);
      // root space
      const ax=(l.foot.x-p.x)/S,az=(l.foot.z-p.z)/S,fx=ax*cy-az*sy,fz=ax*sy+az*cy,fy=(l.foot.y-gy)/S;
      const B=l.hind?R.hips:R.chest,O=l.hind?R.hp:R.cp,ref=l.hind?A.hips:A.chest;
      // phase within support, for heel-off and toe roll
      const dz0=(fz-l.nz)/h,su=l.on?(moving?clamp(q/be,0,1):0):0;let th,roll;
      if(l.on){const late=ss(.62,1,su)*mv;th=clamp(-dz0*(l.hind?.85:.55),-.3,.75)+late*(l.hind?.30:.34);roll=late*.55*this.sp.fRoll}
      else{const uu=l.u,fl=Math.sin(PI*Math.pow(uu,.62)),big=l.moving?1:.6;th=l.hind?(.62+.35*clamp(u,0,1.5))*fl*big-.16*ss(.6,1,uu):(1.15+.45*clamp(u,0,1.3))*fl*big-.10*ss(.6,1,uu);roll=(l.moving?.9:.5)*Math.sin(PI*Math.pow(uu,.5))+(l.moving?(1-uu)*(1-uu)*.5:0)-.18*ss(.55,.95,uu)*(1-ss(.95,1,uu))}
      const kq=1-Math.exp(-dt*(l.on?22:34));l.th+=(th-l.th)*kq;l.roll+=(roll-l.roll)*kq;
      const kx=fx,ky=fy+l.kh*(1+.55*Math.max(0,l.roll)*(l.on?1:.3)),kz=fz-l.kh*0+Math.max(0,l.roll)*l.kh*.35*(l.on?1:0);
      const ct=Math.cos(l.th),st=Math.sin(l.th),wX=kx+l.mx,wY=ky+l.wk.y*ct-l.wk.z*st,wZ=kz+l.wk.y*st+l.wk.z*ct;
      let ox,oy,oz,par;const a=l.P[0];
      if(l.hind){v1.copy(a).sub(ref).applyQuaternion(B).add(O);par=B}
      else{const s0=A['scap'+l.s];const sr=clamp((fz-l.nz)/h*-.42,-.30,.30)-this.pose.crouch*.1;q3.setFromEuler(E.set(sr,0,0));l.scap.quaternion.copy(q3);v1.copy(s0).sub(ref).applyQuaternion(B).add(O);q3.premultiply(B);v2.copy(a).sub(s0).applyQuaternion(q3);v1.add(v2);
        // muscle sling: the shoulder gives when the foot is loaded and drops when it must reach further
        par=l.pq??=QA();par.copy(q3)}
      ox=v1.x;oy=v1.y;oz=v1.z;let dx=wX-ox,dy=wY-oy,dz=wZ-oz;const d0=Math.atan2(dx,-dy)-l.dl,cd=Math.cos(-d0),sd=Math.sin(-d0),ry=dx*sd+dy*cd;let D=Math.hypot(ry,dz);const mx=(l.l1+l.l2)*.9985,mn=Math.abs(l.l1-l.l2)+.02;l.over=Math.max(0,D-mx);D=clamp(D,mn,mx);
      const ba=Math.atan2(dz,ry),ca=clamp((l.l1*l.l1+D*D-l.l2*l.l2)/(2*l.l1*D),-1,1),ang=ba+(l.hind?-1:1)*Math.acos(ca),ey=Math.cos(ang)*l.l1,ez=Math.sin(ang)*l.l1,low=Math.atan2(Math.sin(ba)*D-ez,Math.cos(ba)*D-ey);
      const Q=l.Q??=[QA(),QA(),QA(),QA()];zx(Q[0],d0,ang-l.a1);zx(Q[1],d0,low-l.a2);zx(Q[2],d0*.4,l.th);zx(Q[3],0,l.on?-this.slope*(1-l.roll)*.9+l.roll:l.roll);
      l.B[0].quaternion.copy(q1.copy(par).invert()).multiply(Q[0]);for(let i=1;i<4;i++)l.B[i].quaternion.copy(q1.copy(Q[i-1]).invert()).multiply(Q[i])}}
  head(o=V()){this.b.head.updateWorldMatrix(true,false);return o.setFromMatrixPosition(this.b.head.matrixWorld)}
  fade(v){for(const m of[this.M.skin,this.M.far,...this.M.sh,this.M.gloss,this.M.antler])m.userData.u.uFade.value=v}
  dispose(){this.root.removeFromParent();this.root.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose()})}
}

// ------------------------------------------------------------ bird rig
const YZ=(q,z,y,x=0)=>q.setFromEuler(E.set(x,y,z,'ZYX'));
export class BirdRig{
  constructor(src,kind,scale=1){Object.assign(this,clone(src));this.kind=kind;this.root.scale.setScalar(scale);this.S=scale;const M=birdMats(kind),A=this.abs;for(const k in this.mesh)for(const o of this.mesh[k]){o.material=M[k];o.castShadow=true;o.receiveShadow=true;o.boundingSphere=new THREE.Sphere(V(),kind=='eagle'?1.5:.8);o.frustumCulled=true}
    this.leg=-A.footL.y;this.fold=1;this.foldT=1;this.fl=Math.random()*TAU;this.amp=0;this.ampT=0;this.rate=kind=='eagle'?2.6:4.4;this.pitch=0;this.bank=0;this.pt=0;this.legT=0;this.leg2=0;this.t=Math.random()*40;this.look=[0,0];this.lt=[0,0];this.ln=0;this.jaw=0;this.tailF=0;this.hop=0;this.up=0;this.crouch=0;this.crT=0;
    this.W=[];for(const [s,q] of[[1,'L'],[-1,'R']]){const B=['wing1','wing2','wing3','p0','p1','p2','p3','p4','s0','s1','s2'];const fan=kind=='eagle'?[12,80]:[16,80];const yf=B.map((n,i)=>{if(i==0)return 1.20;if(i==1)return -.98;if(i==2)return 1.28;if(i<8){const t=(i-3)/4;return(PI/2-THREE.MathUtils.degToRad(lerp(fan[0],fan[1],Math.pow(t,.85))))+.02+t*.05}return .02+(i-8)*.02});
      this.W.push({s,q,b:B.map(n=>this.b[n+q]),par:[-1,0,1,2,2,2,2,2,1,1,0],F:yf.map((y,i)=>YZ(QA(),s*(i==0?-1.38:i<3?-1.30:-1.36),s*y,0)),O:B.map(QA)})}}
  update(dt){this.t+=dt;const t=this.t,b=this.b,A=this.abs;this.fold=damp(this.fold,this.foldT,this.foldT?5:8,dt);this.amp=damp(this.amp,this.ampT,4,dt);this.leg2=damp(this.leg2,this.legT,5,dt);this.crouch=damp(this.crouch,this.crT,9,dt);const F=this.fold,open=1-F;this.fl+=dt*this.rate*TAU*(.75+.25*this.amp);
    // downstroke takes a little longer than the upstroke; the wing is broad going down and half folded coming up
    let x=fr(this.fl/TAU);const dn=.56,ph=x<dn?x/dn*.5:.5+(x-dn)/(1-dn)*.5,c=Math.cos(ph*TAU),sn=Math.sin(ph*TAU),am=this.amp,upk=Math.max(0,-sn)*am,dnk=Math.max(0,sn)*am;
    const glide=1-am,el=.10+glide*(.10+.02*Math.sin(t*1.7))+am*(.12+.72*c),el2=am*(.30*Math.cos((ph-.06)*TAU)-.10)-glide*.03,el3=am*.34*Math.cos((ph-.12)*TAU)+glide*.05,br=this.brake||0;
    for(const w of this.W){const {s,O}=w;const e=el+this.bank*0,tw=.16*dnk-.30*upk-br*.55;
      YZ(O[0],s*e,s*(.06+.30*upk-.10*dnk),tw);YZ(O[1],s*(e+el2),s*(-.06-.36*upk+.04*dnk),tw);YZ(O[2],s*(e+el2+el3),s*(.10+.62*upk+glide*.10),tw*1.1);
      for(let i=3;i<8;i++){const k=(i-3)/4,lag=am*.30*Math.cos((ph-.21)*TAU)*(1-k*.4)+glide*(.16-.10*k);YZ(O[i],s*(e+el2+el3*.7+lag*.55),s*(.08+.50*upk*(1-k*.3)+glide*.06),tw*(1-.2*k))}
      for(let i=8;i<11;i++)YZ(O[i],s*(e+el2*(i<10?.8:.2)),s*(.04+.05*upk),tw*.7);
      if(F>.001)for(let i=0;i<11;i++){const k=sst(clamp(F*1.25-(i<3?0:.12),0,1));O[i].slerp(w.F[i],k)}
      const nar=1-.52*sst(F);for(let i=3;i<11;i++)w.b[i].scale.x=nar;
      for(let i=0;i<11;i++){const p=w.par[i];if(p<0)w.b[i].quaternion.copy(O[i]);else w.b[i].quaternion.copy(q1.copy(O[p]).invert()).multiply(O[i])}}
    const perch=F*(1-this.leg2*0),bp=lerp(this.pitch,-.44+this.pt,F),hp=this.crouch*.03;b.body.quaternion.setFromEuler(E.set(bp,0,lerp(this.bank,0,F),'YXZ'));
    b.body.position.set(0,this.leg*.94*F-hp-am*open*.035*c*(this.kind=='eagle'?1.4:1)+F*Math.sin(t*1.9)*.0012,0);
    // head: quick turns with stillness between, as birds do
    if((this.ln-=dt)<0){this.ln=rnd(.35,2.6);this.lt=[rnd(-1.1,1.1),rnd(-.25,.3)];if(this.lookY!=null&&Math.random()<.65)this.lt=[clamp(this.lookY,-1.5,1.5),0]}
    this.look[0]=damp(this.look[0],F>.5?this.lt[0]:0,16,dt);this.look[1]=damp(this.look[1],F>.5?this.lt[1]:0,16,dt);const lv=-bp;b.neck.quaternion.setFromEuler(E.set(lerp(lv*.35,lv*.45-.18+(this.peck||0)*.9,F),this.look[0]*.4,0,'YXZ'));b.head.quaternion.setFromEuler(E.set(lerp(lv*.45,lv*.55+.20+(this.peck||0)*.4,F)+this.look[1],this.look[0]*.6,-lerp(this.bank,0,F)*.7,'YXZ'));b.jaw.quaternion.setFromEuler(E.set(this.jaw*.4,0,0));
    b.tail.quaternion.setFromEuler(E.set(lerp(-.06-am*.06*c+br*.6,.24+Math.sin(t*2.1)*.012,F),0,lerp(-this.bank*.5,0,F),'YXZ'));const ts=1+open*(.35+br*.8);b.tail.scale.set(ts,1,1);
    for(const s of['L','R']){const st=F+open*this.leg2,k=s=='L'?1:-1,stp=(this.step||0)*Math.sin(t*13+(k>0?0:PI))*F;b['thigh'+s].quaternion.setFromEuler(E.set(-bp*F+lerp(1.42,-.35*this.leg2*open-.12,st)-this.crouch*.55+stp*.5,0,0));b['shank'+s].quaternion.setFromEuler(E.set(lerp(.22,.18,st)+this.crouch*1.0,0,0));b['foot'+s].quaternion.setFromEuler(E.set(lerp(1.0,-.06-open*this.leg2*.5,st)-this.crouch*.45-stp*.5,0,0))}}
  dispose(){this.root.removeFromParent();this.root.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.dispose()})}
}
export const looks={furSet,birdMats,get LOOKS(){return LOOKS}};

// ------------------------------------------------------------ world queries
class Land{
  constructor(g){this.g=g;this.w=g.world;this.cells=new Map();this.key=(x,z)=>(Math.floor(x/8)+500)*2000+Math.floor(z/8)+500;const M=new THREE.Matrix4(),p=V();
    // tree trunks, read from the instanced forest; harmless if the forest is built another way
    try{for(const l of this.w.lods||[]){if(!l.far||!l.near?.length)continue;const im=l.near[0];for(let i=0;i<im.count;i++){im.getMatrixAt(i,M);p.setFromMatrixPosition(M).applyMatrix4(im.matrixWorld);const k=this.key(p.x,p.z);(this.cells.get(k)||this.cells.set(k,[]).get(k)).push([p.x,p.z])}}}catch(e){}}
  tree(x,z,r){let b=null,bd=r;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const c=this.cells.get(this.key(x+i*8,z+j*8));if(c)for(const t of c){const d=Math.hypot(t[0]-x,t[1]-z);if(d<bd){bd=d;b=t}}}return b?[b[0],b[1],bd]:null}
  slope(x,z,e=1.5){return Math.hypot(meshY(x+e,z)-meshY(x-e,z),meshY(x,z+e)-meshY(x,z-e))/(2*e)}
  solid(x,z){// buildings, big rocks
    const y=meshY(x,z),pw=this.w.pw,R=this.w.R;if(!R)return false;const h=pw.castRay(new R.Ray({x,y:y+14,z},{x:0,y:-1,z:0}),13.4,true,R.QueryFilterFlags.ONLY_FIXED);return !!h}
  sees(ax,ay,az,bx,by,bz,wide=.9){const n=Math.ceil(Math.hypot(bx-ax,bz-az)/2.5);for(let i=1;i<n;i++){const t=i/n,x=lerp(ax,bx,t),z=lerp(az,bz,t);if(meshY(x,z)>lerp(ay,by,t))return false;if(i>1&&i<n-1&&this.tree(x,z,i<3?.9:wide))return false}return true}
  // Best standing place seen from (ax,az): d0..d1 metres away, off the trail, not too steep, clear line of sight
  find(ax,az,d0,d1,{off=7,steep=.55,flat=0,dir=null,cone=PI,n=100,high=0}={}){let b=null,s=-1e9;const ay=meshY(ax,az)+1.7;for(let i=0;i<n;i++){const a=dir==null?i*2.39996:dir+(i/n*2-1)*cone,d=lerp(d0,d1,fr(i*.618)),x=ax+Math.sin(a)*d,z=az+Math.cos(a)*d;const sl=this.slope(x,z);if(sl>steep||sl<flat||corridor(x,z)[0]<off||this.tree(x,z,2.2)||this.solid(x,z))continue;const y=meshY(x,z),k=(this.sees(ax,ay,az,x,y+.35,z,2.9)?7:this.sees(ax,ay,az,x,y+.35,z,1.7)?4:this.sees(ax,ay,az,x,y+.35,z)?1.5:0)-sl*2-Math.abs(d-(d0+d1)/2)*.03+high*(y-ay)*.08+Math.random()*.4;if(k>s){s=k;b=[x,z]}}return b}
  // the same question for many places at once: one pass over the triangles, done while the game loads. P: [{x,z,max}] gets y and flat
  tops(P){const C=new Map(),k=(i,j)=>i*4096+j,F=Math.floor;for(const q of P){q.y=meshY(q.x,q.z);q.flat=true;const c=k(F(q.x)+2000,F(q.z)+2000);(C.get(c)||C.set(c,[]).get(c)).push(q)}
    const M=Object.values(this.w.mats||{}),a=V(),b=V(),c=V();for(const o of this.g.scene.children){if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||!M.includes(o.material))continue;o.updateMatrixWorld();const p=o.geometry.attributes.position,I=o.geometry.index,n=I?I.count:p.count,g=i=>I?I.getX(i):i,id=o.matrixWorld.elements.every((v,i)=>v==(i%5?0:1));
      const hit=q=>{const d=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);if(Math.abs(d)<1e-9)return;const u=((b.z-c.z)*(q.x-c.x)+(c.x-b.x)*(q.z-c.z))/d,v=((c.z-a.z)*(q.x-c.x)+(a.x-c.x)*(q.z-c.z))/d;if(u<0||v<0||u+v>1)return;const y=u*a.y+v*b.y+(1-u-v)*c.y;if(y>q.y&&y<q.max){q.y=y;v1.copy(b).sub(a).cross(v2.copy(c).sub(a)).normalize();q.flat=Math.abs(v1.y)>.8}};
      for(let i=0;i<n;i+=3){a.fromBufferAttribute(p,g(i));b.fromBufferAttribute(p,g(i+1));c.fromBufferAttribute(p,g(i+2));if(!id){a.applyMatrix4(o.matrixWorld);b.applyMatrix4(o.matrixWorld);c.applyMatrix4(o.matrixWorld)}
        const x0=F(Math.min(a.x,b.x,c.x)),x1=F(Math.max(a.x,b.x,c.x)),z0=F(Math.min(a.z,b.z,c.z)),z1=F(Math.max(a.z,b.z,c.z));if((x1-x0+1)*(z1-z0+1)>40){for(const q of P)if(q.x>=x0&&q.x<=x1+1&&q.z>=z0&&q.z<=z1+1)hit(q)}else for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){const l=C.get(k(x+2000,z+2000));if(l)l.forEach(hit)}}}}
  // top of whatever is drawn at this place (walls, roofs, posts). Only used when a bird picks its perches
  top(x,z,y0){this.stat??=this.g.scene.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh&&Object.values(this.w.mats).includes(o.material));const r=this.rc??=new THREE.Raycaster();r.set(V(x,y0,z),V(0,-1,0));r.far=60;const h=r.intersectObjects(this.stat,false)[0],g=meshY(x,z);this.flat=!h||h.point.y<=g||Math.abs(h.face.normal.y)>.8;return h&&h.point.y>g?h.point.y:g}
}
// ------------------------------------------------------------ animals with legs
class Beast{
  constructor(W,kind,mats,scale,x,z,yaw=rnd(0,TAU)){this.W=W;this.g=W.g;this.kind=kind;this.r=new QuadRig(W.src[kind],kind,{scale,mats});this.r.place(x,z,yaw);this.p=this.r.pos;this.sp=0;this.want=0;this.goal=null;this.acc=rnd(0,.02);this.t=rnd(0,9);this.steep=kind=='ibex'?1.25:.72;this.turn=kind=='wolf'?3.2:2.3;W.g.scene.add(this.r.root);this.skip=0;this.breathT=0}
  go(x,z,sp){this.goal=[x,z];this.want=sp}
  stop(){this.goal=null;this.want=0}
  dist(q){return Math.hypot(q.x-this.p.x,q.z-this.p.z)}
  face(q,k=1.6,dt){const a=wrap(Math.atan2(q.x-this.p.x,q.z-this.p.z)-this.r.yaw);if(Math.abs(a)>.5||this.turning){this.turning=Math.abs(a)>.12;this.r.yaw+=clamp(a,-k*dt,k*dt)}}
  move(dt){const L=this.W.land,p=this.p,r=this.r;let want=this.goal?this.want:0;
    if(this.goal){const gx=this.goal[0]-p.x,gz=this.goal[1]-p.z,d=Math.hypot(gx,gz);if(d<Math.max(.7,this.sp*.35)){this.goal=null;this.arrived=true}else{
      let a=Math.atan2(gx,gz);
      // look ahead and choose the heading with the least trouble
      if((this.st=(this.st||0)-dt)<=0){this.st=.14;const la=2.2+this.sp*.55,y=meshY(p.x,p.z);let best=0,bs=1e9;for(const o of[0,.35,-.35,.75,-.75,1.25,-1.25,1.9,-1.9]){const h=a+o,x=p.x+Math.sin(h)*la,z=p.z+Math.cos(h)*la,g=(meshY(x,z)-y)/la,t=L.tree(x,z,1.9)||L.tree((x+p.x)/2,(z+p.z)/2,1.3);let c=Math.abs(o)*1.0+(Math.abs(g)>this.steep?(Math.abs(g)-this.steep)*12+3:Math.abs(g)*.7)+(t?5:0)+Math.abs(wrap(h-r.yaw))*.25;if(c<bs&&L.solid(x,z))c+=6;if(c<bs){bs=c;best=o}}this.steer=best;this.block=bs}
      a+=this.steer||0;const e=wrap(a-r.yaw),tr=this.turn*(this.sp>5?.75:1);r.yaw+=clamp(e*3.2,-tr,tr)*dt;want*=clamp(1.25-Math.abs(e)*.62,.14,1);if(d<this.sp*1.3)want=Math.min(want,Math.max(.7,d*.9))}}
    const ac=want>this.sp?(want>4?6.5:2.0):5;this.sp+=clamp(want-this.sp,-ac*dt,ac*dt);if(this.sp<.02&&!want)this.sp=0;
    // steep ground slows everything down
    const sl=(meshY(p.x+Math.sin(r.yaw)*.8,p.z+Math.cos(r.yaw)*.8)-meshY(p.x,p.z))/.8,v=this.sp*(sl>0?1/(1+sl*.7):1/(1-sl*.25));p.x+=Math.sin(r.yaw)*v*dt;p.z+=Math.cos(r.yaw)*v*dt;
    const t=L.tree(p.x,p.z,.55);if(t){const k=(.55-t[2])/(t[2]||.1);p.x+=(p.x-t[0])*k*.5;p.z+=(p.z-t[1])*k*.5}}
  animate(dt){// distance decides how often and how finely the body is drawn
    const c=this.g.cam.position,d=Math.hypot(c.x-this.p.x,c.y-(this.r.gy||c.y),c.z-this.p.z);this.d=d;const cam=this.W.camF,vis=(this.p.x-c.x)*cam.x+(this.p.z-c.z)*cam.z>-3;const S=this.r.S;this.acc+=dt;const every=d<30?(vis?1:3):d<60?(vis?2:6):vis?3:10;
    this.r.root.visible=!(this.g.cineOn&&d<5);if(++this.skip>=every){this.skip=0;this.r.update(Math.min(this.acc,.12));this.acc=0;
      this.r.setLod(d<8*S?0:d<17*S?1:d<32*S?2:3);this.r.shadow(d<44)}
    const w=this.g.world;if(w.stamp)for(const l of this.r.legs)if(l.plant){l.plant=false;if(d<40)w.stamp(l.w.x,l.w.z,.05*S,.5,this.r.yaw)}
    if(d<16&&vis&&this.W.cold){this.breathT-=dt*(1+this.r.brR);if(this.breathT<0){this.breathT=3.4;const h=this.r.head(V()),f=V(Math.sin(this.r.yaw+this.r.look[0]),0,Math.cos(this.r.yaw+this.r.look[0]));const lu=.42*(this.g.fx.lum??.9);this.g.fx.smo?.emit({p:h.addScaledVector(f,.26*S),v:f.multiplyScalar(.45).add(V(0,.10,0)),l:1.3,s0:.10*S,s1:.55*S,c0:[lu*.9,lu*.96,lu*1.05],a:.085,w:.5,dr:.97})}}}
  remove(){this.r.dispose()}
}
class Group{
  constructor(W){this.W=W;this.g=W.g;this.m=[];this.fadeV=0;this.fadeT=1;this.mats=[]}
  setFade(dt,k=1.1){if(this.fadeV==this.fadeT)return;this.fadeV=clamp(this.fadeV+Math.sign(this.fadeT-this.fadeV)*dt*k,0,1);if(Math.abs(this.fadeV-this.fadeT)<dt*k)this.fadeV=this.fadeT;for(const b of this.m)if(b.r.fade)b.r.fade(this.fadeV)}
  center(){const c=V();for(const b of this.m)c.add(b.p);return c.multiplyScalar(1/Math.max(1,this.m.length))}
  gone(){return this.fadeV<=0&&this.fadeT==0}
  remove(){this.m.forEach(b=>b.remove());this.m=[]}
}
// Red deer or ibex: graze, lift the head, stare, and bolt
class Herd extends Group{
  constructor(W,o,at){super(W);const {kind='stag',n=4,look='deer'}=o;this.kind=kind;this.home=at;this.alert=0;this.state='calm';const mats=furSet(look+W.gid,LOOKS[look]);
    for(let i=0;i<n;i++){const a=i*2.4+rnd(),d=i?1.8+1.7*Math.sqrt(i):0;let x=at[0]+Math.sin(a)*d,z=at[1]+Math.cos(a)*d;if(W.land.tree(x,z,1.4)){x+=1.7;z-=1.2}const male=kind=='ibex'?i<2:i==0,b=new Beast(W,kind,mats,kind=='ibex'?(male?1.05:.86):male?1.04:rnd(.80,.90),x,z);if(!male)for(const o of b.r.mesh.antler||[])o.visible=false;b.male=male;b.mode='graze';b.mt=rnd(1,8);this.m.push(b)}
    this.offCast=W.g.on('cast',()=>{if(this.near<48)this.bolt()})}
  bolt(){if(this.state=='flee')return;this.state='flee';this.ft=0;const P=this.g.P.p,c=this.center(),a0=Math.atan2(c.x-P.x,c.z-P.z);let best=a0,bs=-1e9;for(let i=-4;i<=4;i++){const a=a0+i*.26,x=c.x+Math.sin(a)*38,z=c.z+Math.cos(a)*38,k=-Math.abs(i)*.25-this.W.land.slope(x,z)*3-(Math.abs(meshY(x,z)-meshY(c.x,c.z))>22?4:0)+Math.min(6,corridor(x,z)[0])*.3;if(k>bs){bs=k;best=a}}this.dir=best;this.m.forEach((b,i)=>{b.delay=rnd(0,.35)+(b.male?.12:0);b.mode='flee'})}
  update(dt){const P=this.g.P.p,c=this.center(),d=this.near=Math.hypot(c.x-P.x,c.z-P.z),run=this.g.P.vel.length()>5,fight=this.g.enemies.length>0,ib=this.kind=='ibex',R=ib?30:32,F=ib?14:17;
    if(this.state!='flee'){if(d<F||(run&&d<F+8)||(fight&&d<45))this.bolt();else if(d<R)this.state='alert';else if(d>R+6)this.state='calm'}else{this.ft+=dt;if(this.ft>6.5&&d>48){this.state='calm';this.m.forEach(b=>{b.stop();b.mode='look';b.mt=rnd(2,5)})}}
    this.setFade(dt);
    for(const b of this.m){b.t+=dt;const r=b.r,T=r.tg;
      if(this.state=='flee'){b.delay-=dt;T.neck=0;T.front=0;T.tail=1;T.ear=.6;r.chew=false;r.lookAt=null;if(b.delay<0){if(!b.goal||b.arrived){b.arrived=false;const a=this.dir+rnd(-.22,.22);b.go(b.p.x+Math.sin(a)*24,b.p.z+Math.cos(a)*24,ib?6.2:9.5)}b.want=(ib?6.2:9.5)*(this.ft>4.5?.55:1)*(b.male?.95:1)}else r.lookAt=v3.copy(P).setY(P.y+1.5).clone()}
      else if(this.state=='alert'){b.stop();T.neck=-.10;T.front=0;T.tail=.4;T.ear=0;r.chew=b.t%5<1.2&&!b.male;r.lookAt=(b.la??=V()).copy(P).setY(P.y+1.5);b.mode='look';b.mt=rnd(1,4)}
      else{b.mt-=dt;if(b.mt<0){const q=Math.random();if(q<.55){b.mode='graze';b.mt=rnd(6,15)}else if(q<.80){b.mode='look';b.mt=rnd(2.5,6);b.la2=V(b.p.x+rnd(-20,20),r.gy+1.6,b.p.z+rnd(-20,20))}else{b.mode='walk';b.mt=9;const a=rnd(0,TAU),k=rnd(2,6);b.go(this.home[0]+Math.sin(a)*k,this.home[1]+Math.cos(a)*k,ib?.8:1.15)}}
        const gr=b.mode=='graze'&&b.sp<.1;T.neck=gr?(ib?1.25:1.30):b.mode=='walk'?.18:0;T.front=gr?1.5:0;T.head=gr?(ib?-.12:-.40)+.10*Math.sin(b.t*.8):0;T.tail=0;T.ear=0;r.chew=b.mode!='walk'&&b.t%9<6;r.lookAt=b.mode=='look'?b.la2:null;if(gr&&b.t%7<dt*1.5&&Math.random()<.6)b.go(b.p.x+Math.sin(r.yaw)*.9,b.p.z+Math.cos(r.yaw)*.9,.55)}
      b.move(dt);b.animate(dt)}
    if(this.state=='calm'){if(this.ft)this.home=[c.x,c.z],this.ft=0}
  }
  remove(){this.offCast?.();super.remove()}
}
// Frost wolves: they pace the traveller through the trees, watch, howl, and never attack
class Pack extends Group{
  constructor(W,o,at){super(W);this.howlT=rnd(5,9);this.state='shadow';this.alt=0;const mats=furSet('wolves',LOOKS.frost);const n=o.n||4;for(let i=0;i<n;i++){const a=i*2.1,b=new Beast(W,'wolf',mats,[1.42,1.28,1.24,1.18,1.2][i],at[0]+Math.sin(a)*(i?2.6+i*.5:0),at[1]+Math.cos(a)*(i?2.6+i*.5:0));b.slot=(i-(n-1)/2)*.17;b.far=i?rnd(2,9):0;b.think=i*.3;this.m.push(b)}this.off=W.g.on('cast',()=>{this.scare=5})}
  update(dt){const g=this.g,P=g.P.p,pv=g.P.vel,fight=g.enemies.length>0;this.scare=Math.max(0,(this.scare||0)-dt);const want=fight||this.scare>0?44:g.cineOn?34:25,L=this.W.land;let mn=1e9;this.setFade(dt,.8);
    for(const b of this.m){const d=b.dist(P);mn=Math.min(mn,d);const r=b.r,T=r.tg;b.t+=dt;b.think-=dt;
      if(d<want*.52&&!b.fleeing){b.fleeing=true;b.goal=null}if(b.fleeing&&d>want*.95)b.fleeing=false;
      const a0=Math.atan2(b.p.x-P.x,b.p.z-P.z),D=want+b.far;
      if(b.think<0&&!(b.howl>0)){b.think=rnd(.8,1.6);const mvn=pv.length()>1;if(b.fleeing||mvn&&Math.abs(d-D)>4||Math.abs(d-D)>9||!b.goal&&Math.random()<.10){let best=null,bs=-1e9;const lead=mvn?2.4:0;for(let k=-5;k<=5;k++){const a=a0+k*.16+b.slot*(k?0:.4),x=P.x+pv.x*lead+Math.sin(a)*D,z=P.z+pv.z*lead+Math.cos(a)*D,cd=corridor(x,z)[0];const s=-Math.abs(k)*.22-Math.max(0,L.slope(x,z)-.35)*5-(cd<6?3:0)-Math.abs(meshY(x,z)-P.y)*.05-(L.tree(x,z,1.5)?2:0)-(this.m.some(o=>o!=b&&Math.hypot((o.goal?.[0]??o.p.x)-x,(o.goal?.[1]??o.p.z)-z)<3)?1.5:0);if(s>bs){bs=s;best=[x,z]}}if(best){const e=Math.hypot(best[0]-b.p.x,best[1]-b.p.z);b.go(...best,b.fleeing?9.5:e>16||pv.length()>5?6.4:e>6?3.1:1.4)}}}
      const still=!b.goal&&b.sp<.1;if(b.howl>0){b.howl-=dt;const k=ss(0,.6,b.howl)*ss(4.6,3.8,b.howl);T.neck=-.62*k;T.head=-.62*k;T.jaw=.55*k;T.ear=k*.9;r.lookAt=null}
      else{T.head=0;T.jaw=0;T.ear=b.fleeing?.8:d<15?.35:0;T.neck=still?(b.t%17<4?.55:.06):.12;T.crouch=still?(d<20?.35:.1):b.sp<2.4?.35:0;T.tail=b.fleeing?-.5:.15;r.lookAt=b.fleeing||T.neck>.5?null:(b.la??=V()).copy(P).setY(P.y+1.4)}
      if(still&&!b.howl)b.face(P,1.5,dt);b.move(dt);b.animate(dt)}
    this.near=mn;if((this.howlT-=dt)<0){this.howlT=rnd(22,40);const s=this.m.filter(b=>!b.goal&&b.sp<.1&&!b.fleeing);if(s.length&&!fight){const b=s[0];b.howl=4.6;this.W.voice('howl',b.dist(P));for(const o of s.slice(1))if(Math.random()<.6){o.howl=4.6+rnd(.4,1.6);setTimeout(()=>this.W.voice('howl',o.dist(P),rnd(.9,1.2)),rnd(700,2200))}}}}
  remove(){this.off?.();super.remove()}
}
// The white stag: stands where the trail turns, looks back once, and is gone into the snow
class Spirit extends Group{
  // o.way: places to wait at, one after another; o.stay: only watches; o.keep: distance at which it leaves
  constructor(W,o,at){super(W);this.o=o;this.i=0;if(o.way)at=o.way[0];const b=new Beast(W,'stag',furSet('spirit'+W.gid,LOOKS.spirit),1.18,at[0],at[1]);const P=W.g.P.p;b.r.yaw=b.r.pyaw=Math.atan2(P.x-at[0],P.z-at[1])+(Math.random()<.5?1.25:-1.25);if(o.way?.[1])b.r.yaw=b.r.pyaw=Math.atan2(o.way[1][0]-at[0],o.way[1][1]-at[1]);b.r.place(at[0],at[1],b.r.yaw);this.m=[b];this.state='watch';this.t=0;this.lt=new THREE.PointLight('#d8e8ff',0,16,1.5);W.g.scene.add(this.lt)}
  update(dt){const b=this.m[0],P=this.g.P.p,d=this.near=b.dist(P),r=b.r,T=r.tg,w=this.o.way,war=this.g.enemies.length>0;this.t+=dt;b.t+=dt;
    if(this.state=='watch'){r.lookAt=(b.la??=V()).copy(P).setY(P.y+1.5);T.neck=b.t%14>12.4?.35:-.04;T.ear=0;
      if(w&&!war&&this.i<w.length-1&&d<15){this.state='lead';this.i++;b.arrived=false;b.go(...w[this.i],3)}
      else if(war&&d<60||(w?d<8.5:this.o.stay?d<9:d<(this.o.keep||21)||d<34&&this.t>14)){this.state='leave';this.t=0;const a=Math.atan2(b.p.x-P.x,b.p.z-P.z)+rnd(-.4,.4);b.go(b.p.x+Math.sin(a)*22,b.p.z+Math.cos(a)*22,2.0)}}
    else if(this.state=='lead'){r.lookAt=null;T.neck=0;const q=w[this.i],e=Math.hypot(q[0]-b.p.x,q[1]-b.p.z);b.want=d<9?7.5:d<14?4.6:3.0;
      if(war){this.state='watch'}else if(d<17&&e<5&&this.i<w.length-1){this.i++;b.go(...w[this.i],b.want)}else if(!b.goal){this.state='watch';this.t=0}}
    else{r.lookAt=this.t>1.6&&this.t<3.4?(b.la.copy(P).setY(P.y+1.5)):null;T.neck=0;if(this.t>3.2){this.fadeT=0}}
    this.setFade(dt,this.state=='leave'?.36:.45);b.move(dt);b.animate(dt);const f=this.fadeV,h=v1.copy(b.p).setY(r.gy+1.5);this.lt.position.copy(h).addScaledVector(v2.copy(this.g.cam.position).sub(h).setY(0).normalize(),2.6);this.lt.position.y+=1.5;this.lt.intensity=f*(3.2+.5*Math.sin(b.t*1.3))*(this.W.dark?1.6:.25);
    const rate=this.state=='leave'&&f<.98?90:9;if(b.d<60)for(let i=rate*dt;i>0;i--)if(Math.random()<i)this.g.fx.add?.emit({p:V(b.p.x+rnd(-.5,.5)+Math.sin(r.yaw)*rnd(-.8,1),r.gy+rnd(.2,2.3),b.p.z+rnd(-.5,.5)+Math.cos(r.yaw)*rnd(-.8,1)),v:V(this.g.wind.x*.25+rnd(-.2,.2),rnd(.1,.7),this.g.wind.z*.25+rnd(-.2,.2)),l:rnd(.9,2.2),s0:rnd(.025,.07),s1:.01,c0:[.55,.85,1.3],c1:[.15,.3,.6],a:.55})}
  remove(){this.lt.removeFromParent();super.remove()}
}
// ------------------------------------------------------------ birds
class Bird{
  constructor(W,kind,scale,p,yaw=rnd(0,TAU)){this.W=W;this.g=W.g;this.kind=kind;this.r=new BirdRig(W.src[kind],kind,scale);this.p=p.clone();this.v=V();this.yaw=yaw;this.state='perch';this.t=rnd(0,9);this.st=0;this.r.legT=this.r.leg2=1;this.r.foldT=this.r.fold=1;W.g.scene.add(this.r.root);this.big=kind=='eagle';this.cr=this.big?13:9.5;this.idle=rnd(1,5);this.skip=0;this.acc=0;this.bankv=0}
  launch(away,to){if(this.state!='perch')return;this.state='jump';this.st=0;this.away=away;this.to=to}
  steer(dt,tx,ty,tz,sp,k){const d=v1.set(tx-this.p.x,ty-this.p.y,tz-this.p.z),l=d.length()||1;d.multiplyScalar(sp/l);const o=Math.atan2(this.v.x,this.v.z);this.v.x=damp(this.v.x,d.x,k,dt);this.v.y=damp(this.v.y,d.y,k*1.2,dt);this.v.z=damp(this.v.z,d.z,k,dt);const n=Math.atan2(this.v.x,this.v.z),tr=wrap(n-o)/Math.max(dt,.001);this.bankv=damp(this.bankv,clamp(-tr*Math.hypot(this.v.x,this.v.z)*.075,-1.0,1.0),4,dt);return l}
  update(dt){this.t+=dt;this.st+=dt;const r=this.r,p=this.p,P=this.g.P.p;const S=r.S;
    if(this.state=='perch'){r.foldT=1;r.ampT=0;r.legT=1;r.brake=0;this.v.set(0,0,0);r.bank=0;r.pitch=0;r.lookY=wrap(Math.atan2(P.x-p.x,P.z-p.z)-this.yaw);
      if((this.idle-=dt)<0){this.idle=rnd(1.2,6);const q=Math.random();if(this.onGround&&q<.45){this.hp={t:0,a:rnd(-.9,.9),n:1+(Math.random()*3|0)}}else if(this.onGround&&q<.8)this.pk=rnd(.7,1.8);else if(q>.9&&!this.big){this.caw=.7;this.W.voice('caw',Math.hypot(P.x-p.x,P.z-p.z))}else if(this.ruf==null&&q>.82)this.ruf=.6}
      r.peck=damp(r.peck||0,this.pk>0?.55+.45*Math.sin(this.t*11):0,14,dt);this.pk=(this.pk||0)-dt;r.jaw=this.caw>0?Math.abs(Math.sin(this.caw*9)):0;if(this.caw>0){this.caw-=dt;r.pt=-.12}else r.pt=0;if(this.ruf>0){this.ruf-=dt;r.foldT=.86+.1*Math.sin(this.t*40)}else this.ruf=null;
      r.hopY=0;const h=this.hp;if(h){h.t+=dt/.26;const u=Math.min(1,h.t);this.yaw+=h.a*dt*2.2;const st=.17*S;p.x+=Math.sin(this.yaw)*st*dt/.26*(u<1?1:0);p.z+=Math.cos(this.yaw)*st*dt/.26*(u<1?1:0);r.hopY=Math.sin(u*PI)*.055*S;r.crT=u<.15||u>.85?.6:0;if(this.gfix)p.y=this.gfix(p.x,p.z);if(h.t>=1.25){h.t=0;if(--h.n<=0)this.hp=null}}else r.crT=0}
    else if(this.state=='jump'){r.crT=this.st<.13?1:0;if(this.st>.10)r.foldT=0;if(this.st>.15){this.state='fly';this.st=0;this.hp=null;r.peck=0;this.v.set(Math.sin(this.away)*2.6,this.big?3.2:3.6,Math.cos(this.away)*2.6);this.W.voice('flap',Math.hypot(P.x-p.x,P.z-p.z),this.big?.6:1)}}
    else{// flying
      const T=this.to;let sp=this.cr,k=1.5,ty=T.y;const dx=T.x-p.x,dz=T.z-p.z,h=Math.hypot(dx,dz),land=T.land;
      if(land){const app=this.big?20:9;if(h>app)ty=Math.max(T.y+app*.35,p.y+(this.st<2?3:0));else ty=T.y+.12*h;sp=h<app?lerp(this.big?3.6:2.4,this.cr,ss(0,app,h)):this.cr;k=lerp(5,1.5,ss(0,app,h))}
      const l=this.steer(dt,T.x,ty,T.z,sp*(this.st<1?.55+.45*this.st:1),this.st<.5?.9:k);p.addScaledVector(this.v,dt);const g=meshY(p.x,p.z)+(land&&h<14?.1:this.big?6:2.2);if(p.y<g){p.y=damp(p.y,g,8,dt);this.v.y=Math.max(this.v.y,1)}
      const hs=Math.hypot(this.v.x,this.v.z);if(hs>.4)this.yaw+=wrap(Math.atan2(this.v.x,this.v.z)-this.yaw)*Math.min(1,dt*7);const near=land?1-ss(this.big?3:1.2,this.big?11:5,l):0;r.brake=near;r.legT=near>.35?1:0;r.bank=this.bankv*(1-near);r.pitch=damp(r.pitch,-Math.atan2(this.v.y,Math.max(2,hs))*.65-near*.75-(this.st<.7?.35:0),6,dt);r.foldT=0;
      // flap to climb and brake, glide when level or sinking
      this.fb=(this.fb||0)-dt;if(this.fb<0){this.fl=!this.fl;this.fb=this.fl?rnd(.9,2.2)*(this.big?1.2:1):this.big?rnd(3.5,8):rnd(.5,1.6)}const need=clamp((this.v.y+.4)/2.4,0,1);r.ampT=Math.max(this.st<1.8?1:0,near*.8,need,this.fl?(this.big?.55:.75):0);r.rate=(this.big?1.9:4.3)*(1+.35*Math.max(near,this.st<1?1:0));
      if(land&&l<(this.big?.5:.22)){this.state='perch';this.st=0;p.set(T.x,T.y,T.z);this.onGround=T.ground;this.gfix=T.gfix;this.idle=rnd(1,3);r.crT=.9;this.at=T}}
    this.acc+=dt;const c=this.g.cam.position,d=this.d=c.distanceTo(p),F=this.W.camF,vis=(p.x-c.x)*F.x+(p.z-c.z)*F.z>-2,every=vis?(d<45*S?1:2):6;r.root.visible=!(this.g.cineOn&&d<2.5);if(++this.skip>=every){this.skip=0;r.update(Math.min(.1,this.acc));this.acc=0;const sh=d<40;if(sh!==this.sh){this.sh=sh;for(const k in r.mesh)for(const o of r.mesh[k])o.castShadow=sh}}
    r.root.position.set(p.x,p.y+(r.hopY||0),p.z);r.root.rotation.set(0,this.yaw,0);
    // birds on a slope lean with it so both feet touch
    if(this.state=='perch'&&this.onGround=='snow'||this.state=='perch'&&this.nx){if(this.nk!==p.x){this.nk=p.x;const e=.3;this.nx=(meshY(p.x-e,p.z)-meshY(p.x+e,p.z))/(2*e);this.nz=(meshY(p.x,p.z-e)-meshY(p.x,p.z+e))/(2*e)}q1.setFromUnitVectors(v1.set(0,1,0),v2.set(this.nx*.9,1,this.nz*.9).normalize());r.root.quaternion.premultiply(q1)}}
  remove(){this.r.dispose()}
}
class Flock extends Group{ // ravens with a shared list of perches
  constructor(W,o){super(W);this.fadeV=this.fadeT=1;this.sp=o.map(({x,z,y,ground})=>({x,z,y,ground,land:true,gfix:ground?(a,b)=>ground=='yard'?W.g.world.yard.y-.03:meshY(a,b):null}));const idx=this.sp.map((_,i)=>i).sort(()=>Math.random()-.5);for(let i=0;i<Math.min(o.n,this.sp.length-2);i++){const s=this.sp[idx[i]],fi=o.flyin,fa=rnd(0,TAU),b=new Bird(W,'raven',rnd(1.02,1.18),fi?V(s.x+Math.sin(fa)*34,s.y+20+i*2,s.z+Math.cos(fa)*34):V(s.x,s.y,s.z));if(fi){b.state='fly';b.st=3;b.to=s;b.circ=rnd(2,7);b.r.foldT=b.r.fold=0;b.r.legT=b.r.leg2=0;b.v.set(-Math.sin(fa)*8,0,-Math.cos(fa)*8)}b.at=s;s.b=b;b.onGround=s.ground;b.gfix=s.gfix;this.m.push(b)}this.off=W.g.on('cast',()=>{for(const b of this.m)if(b.state=='perch'&&b.dist0<34)this.up(b,rnd(0,.5))})}
  up(b,delay=0){if(b.wait>0)return;b.wait=delay+.001}
  goNext(b){const P=this.g.P.p,free=this.sp.filter(s=>!s.b&&Math.hypot(s.x-P.x,s.z-P.z)>13);const s=free.length?pick(free):null;if(b.at)b.at.b=null;const a=Math.atan2(b.p.x-P.x,b.p.z-P.z)+rnd(-.5,.5);if(s){s.b=b;b.at=s;b.launch(a,s)}else b.launch(a,{x:b.p.x+Math.sin(a)*40,y:b.p.y+16,z:b.p.z+Math.cos(a)*40});b.circ=s&&Math.random()<.55?rnd(4,9):0}
  update(dt){const P=this.g.P.p;let n=1e9;for(const b of this.m){const d=b.dist0=Math.hypot(b.p.x-P.x,b.p.y-P.y-1,b.p.z-P.z);n=Math.min(n,d);
      if(b.wait>0){b.wait-=dt;if(b.wait<=0){b.wait=0;if(b.state=='perch')this.goNext(b)}}
      if(b.state=='perch'&&b.st>1.2&&!b.wait){const R=b.onGround?6.5:5.2;if(d<R+(this.g.P.vel.length()>5?3.5:0)||this.g.enemies.length&&d<24){this.up(b,rnd(.02,.18));for(const o of this.m)if(o!=b&&o.state=='perch'&&o.p.distanceTo(b.p)<7)this.up(o,rnd(.1,.6))}else if(b.st>18&&Math.random()<dt*.03)this.up(b)}
      if(b.state=='fly'&&b.circ>0){b.circ-=dt;const s=b.at,a=b.t*.55+b.idle;const keep=b.to;b.to={x:s.x+Math.sin(a)*15,y:s.y+8+2*Math.sin(b.t*.7),z:s.z+Math.cos(a)*15};b.update(dt);b.to=b.circ>0?keep:s}
      else{if(b.state=='fly'&&!b.to.land&&b.st>7){const f=this.sp.filter(s=>!s.b);if(f.length){const s=pick(f);s.b=b;b.at=s;b.to=s;b.st=2}else b.to={x:b.p.x+rnd(-30,30),y:b.p.y,z:b.p.z+rnd(-30,30)},b.st=2}b.update(dt)}}this.near=n}
  remove(){this.off?.();super.remove()}
}
// a wide platform of dead branches, woven round and round
function nest(p){const N=230,g=new THREE.CylinderGeometry(.55,1,1,5,1),m=new THREE.InstancedMesh(g,new THREE.MeshStandardMaterial({roughness:.95}),N),M=new THREE.Matrix4(),q=QA(),c=new THREE.Color();for(let i=0;i<N;i++){const t=i/N,a=i*2.39996,R=i<150?rnd(.72,1.12):rnd(0,.75),y=i<150?rnd(-.22,.34)-(R-.7)*.25:rnd(.02,.15),L=rnd(.7,1.5)*(i<150?1:.7);q.setFromEuler(E.set(PI/2+rnd(-.16,.16),a+PI/2+rnd(-.55,.55)+(i<150?0:rnd(0,3)),0,'YXZ'));M.compose(V(Math.sin(a)*R,y,Math.cos(a)*R),q,V(rnd(.010,.026),L,rnd(.010,.026)));m.setMatrixAt(i,M);const k=rnd(.6,1.3);m.setColorAt(i,c.setRGB(.145*k,.115*k,.09*k))}m.position.set(p.x,p.y+.05,p.z);m.castShadow=m.receiveShadow=true;return m}
class Eagle extends Group{ // one great eagle: soars, lands on a high place, looks down, leaves when battle starts
  constructor(W,o){super(W);this.fadeV=this.fadeT=1;this.c=o.c;this.R=o.R||46;this.alt=o.alt||34;const L=W.land,q=typeof o.perch=='function'?o.perch(L):o.perch;this.per=q&&{x:q[0],z:q[1],y:(q[3]?meshY(q[0],q[1])+q[3]:L.top(q[0],q[1],q[2]||400))+.01,land:true};this.a=rnd(0,TAU);const y=meshY(...this.c)+this.alt,b=this.b=new Bird(W,'eagle',o.s||2.1,V(this.c[0]+Math.sin(this.a)*this.R,y,this.c[1]+Math.cos(this.a)*this.R));this.m=[b];if(o.start=='perch'&&this.per){b.p.set(this.per.x,this.per.y,this.per.z);const P=W.g.P.p;b.yaw=Math.atan2(P.x-b.p.x,P.z-b.p.z);b.st=0}else{b.state='fly';b.st=3;b.r.foldT=b.r.fold=0;b.r.legT=b.r.leg2=0;b.v.set(Math.cos(this.a)*11,0,-Math.sin(this.a)*11);b.to={}}this.tm=rnd(12,20);if(o.nest&&this.per){this.nest=nest(this.per);W.g.scene.add(this.nest);this.per.y+=.30;if(o.start=='perch')b.p.y+=.30}}
  remove(){if(this.nest){this.nest.removeFromParent();this.nest.geometry.dispose();this.nest.material.dispose()}super.remove()}
  update(dt){const b=this.b,P=this.g.P.p;this.tm-=dt;const war=this.g.enemies.length>0,d=this.near=b.p.distanceTo(P);if(b.state=='perch'){if(war||d<13||this.tm<0){this.tm=rnd(26,44);const a=Math.atan2(b.p.x-P.x,b.p.z-P.z);this.a=Math.atan2(b.p.x-this.c[0],b.p.z-this.c[1])+.3;b.launch(a,{});if(d<60)this.W.voice('screech',d)}}
    else if(b.state=='fly'){if(this.tm<0&&this.per&&!war&&Math.hypot(this.per.x-P.x,this.per.z-P.z)>16){b.to=this.per}else if(!b.to.land||war){const pa=Math.atan2(b.p.x-this.c[0],b.p.z-this.c[1])+.55,R=this.R*(war?1.5:1);b.to={x:this.c[0]+Math.sin(pa)*R,y:meshY(...this.c)+this.alt*(war?1.5:1)+4*Math.sin(b.t*.13),z:this.c[1]+Math.cos(pa)*R}}}
    const s0=b.state;b.update(dt);if(s0=='fly'&&b.state=='perch')this.tm=rnd(18,30)}
}
// tints for each animal set
const LOOKS={deer:{len:1.3,rimK:.5,frost:.35},ibex:{rimK:.5,frost:.45},frost:{white:.55,tint:'#eef4fb',glow:'#0a0e13',rim:'#dcebff',rimK:.8,frost:.9,eye:'#bfe4ff',eyeK:1.6,len:1.12},spirit:{white:.93,antler:'#dcecff',rim:'#cfe6ff',rimK:1.1,glow:'#5a6470',frost:1.0,eye:'#cfeaff',eyeK:3,len:1.1,skin:0}};

// ------------------------------------------------------------ who lives where. Chapter 0 before the attack stays empty on purpose: "No birds, no deer."
const fence=i=>{const a=i/26*6.283;return[Math.sin(a)*39,330+Math.cos(a)*39,40]};
// places along one leg of a side trail, at its open edge
const trail=(B,i,j,t)=>t.map((k,n)=>{const a=B[i],b=B[j],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz),o=Math.sin(k*TAU)*-2.5;let x=a[0]+dx*k+o,z=a[1]+dz*k;const s=n%2?1:-1;return[x+dz/L*2.6*s,z-dx/L*2.6*s]});
const GROUPS=[
 {id:'mourners',when:(c,m)=>c==0&&m=='dawn',at:[26,344],R:80,make:W=>({n:3,perch:[fence(4),fence(5),fence(6),fence(3),[21,322,60],[-17,338,60]]})},
 {id:'gateDeer',when:(c,m)=>c==1&&m=='day',at:[-10,150],R:90,need:['stag'],make:W=>{const p=W.land.find(-10,148,24,42,{off:8,steep:.5});return p&&new Herd(W,{kind:'stag',n:4,look:'deer'},p)}},
 {id:'gateRavens',when:(c,m)=>c==1||c==2&&m=='night',at:[0,104],R:95,make:W=>({n:4,perch:[[-5,104,95],[3,104,95],[8.6,104,110],[-20,104,95],[22,104,95],[-30,104,95],[30,104,95],[-14,12,95]]})},
 {id:'yardRavens',when:(c,m)=>c==1,at:[4,66],R:62,make:W=>({n:4,perch:[[8,70,61.6,'yard'],[9.2,71.1,61.6,'yard'],[-9,72,61.6,'yard'],[10,41,61.6,'yard'],[7.6,69,61.6,'yard'],[25.4,60,90],[25.4,48,90],[-21,40,95],[31,70,95]]})},
 {id:'hallEagle',when:(c,m)=>c==1,at:[0,70],R:150,need:['eagle'],make:W=>new Eagle(W,{c:[-6,62],R:44,alt:36,perch:[-29,64,120]})},
 // Fork 2, the hidden way: the white stag waits among the trees, moves on when followed, and looks back
 {id:'lead1',when:(c,m)=>c==2&&m=='storm'&&story.on(2),at:[8,-46],R:36,once:1,need:['stag'],make:W=>new Spirit(W,{way:trail(BRANCH.forest,0,1,[.42,.60,.76])},0)},
 {id:'lead2',after:'lead1',when:(c,m)=>c==2&&m=='storm'&&story.on(2),at:[12,-86],R:30,once:1,need:['stag'],make:W=>new Spirit(W,{way:trail(BRANCH.forest,1,2,[.42,.64,.86])},0)},
 {id:'lead3',after:'lead2',when:(c,m)=>c==2&&m=='storm'&&story.on(2),at:[-20,-119],R:17,once:1,need:['stag'],make:W=>new Spirit(W,{way:trail(BRANCH.forest,2,3,[.42,.62])},0)},
 // Fork 2 and 3, the school's road: wolves keep level with the traveller
 {id:'pack',when:(c,m,P)=>c==2&&m=='storm'&&P.z<-32&&(P.z>-125?!story.on(2):story.v[3]===0),at:[-46,-88],R:85,out:150,need:['wolf'],make:W=>{const P=W.g.P.p;const p=W.land.find(P.x,P.z,28,42,{off:9,steep:.6});return p&&new Pack(W,{n:4},p)}},
 // Fork 3, the cliff path: a great eagle on its nest
 {id:'nest',when:(c,m)=>c==2&&m=='storm'&&story.on(3),at:[-90,-172],R:52,need:['eagle'],make:W=>new Eagle(W,{c:[-94,-186],R:34,alt:26,s:2.1,start:'perch',nest:1,perch:L=>{const p=L.find(-88,-166,13,27,{off:4.5,steep:1.0,high:2.5,dir:-2.6,cone:1.3})||L.find(-92,-182,10,26,{off:4,steep:1.4,high:2});return p&&[p[0],p[1],400]}})},
 // wherever Hollow fell on the road, ravens come down once it is quiet
 {id:'fallen',when:(c,m,P,W)=>(c==2&&m=='storm'&&(P.z>-125?!story.on(2):!story.on(3))||c==3&&m=='summit'&&!story.on(4))&&W.fell?.length>2&&P.z>-300,at:null,R:60,out:75,make:W=>{const f=W.fell;W.fell=[];return{n:5,flyin:1,perch:f.slice(-5).flatMap(q=>[[q[0]+rnd(-1,1),q[1]+rnd(-1,1),400,'snow'],[q[0]+rnd(-2.6,2.6),q[1]+rnd(-2.6,2.6),400,'snow']]).filter(q=>!W.land.solid(q[0],q[1])&&!W.land.tree(q[0],q[1],1))}}},
 {id:'passRavens',when:(c,m)=>c==2&&m!='night',at:[-8,-196],R:62,make:W=>{const q=LOC.pass,p=[];for(let i=0;i<9;i++){const a=i/9*6.283+.3;p.push([q[0]+Math.sin(a)*25,q[1]+Math.cos(a)*25,160])}return{n:4,min:1.4,perch:p}}},
 {id:'crag',when:(c,m,P,W)=>c==3&&m=='summit'&&story.v[4]===0&&!W.g.dragon,at:[30,-236],R:85,need:['ibex'],make:W=>{const p=W.land.find(34,-240,24,46,{off:7,steep:1.1,flat:.25,high:1});return p&&new Herd(W,{kind:'ibex',n:4,look:'ibex'},p)}},
 {id:'crag2',when:(c,m,P,W)=>c==3&&m=='summit'&&story.v[4]===0&&!W.g.dragon,at:[38,-312],R:70,need:['ibex'],make:W=>{const p=W.land.find(40,-306,24,44,{off:7,steep:1.1,flat:.25,high:1});return p&&new Herd(W,{kind:'ibex',n:3,look:'ibex'},p)}},
 {id:'peakEagle',when:(c,m,P,W)=>c==3&&m=='summit'&&story.v[4]===0&&!W.g.dragon,at:[40,-250],R:120,need:['eagle'],make:W=>new Eagle(W,{c:[44,-262],R:44,alt:30,start:'perch',perch:L=>{const p=L.find(40,-246,20,38,{off:5,steep:1.3,high:3});return p&&[p[0],p[1],400]}})},
 // Fork 4, the chain path: ibex on the ledges, and the stag where the parents stopped
 {id:'crag3',when:(c,m,P,W)=>c==3&&m=='summit'&&story.on(4)&&!W.g.dragon,at:[-34,-246],R:50,need:['ibex'],make:W=>{const p=W.land.find(-36,-254,20,42,{off:6,steep:1.1,flat:.2,high:1});return p&&new Herd(W,{kind:'ibex',n:4,look:'ibex'},p)}},
 {id:'camp',when:(c,m,P,W)=>c==3&&m=='summit'&&story.on(4)&&!W.g.dragon,at:[-58,-330],R:34,once:1,need:['stag'],make:W=>{const p=W.land.find(-59,-338,11,24,{off:1.5,steep:.6});return p&&new Spirit(W,{keep:9.5},p)}},
 // the ending: the deer and the birds have come back
 {id:'home',when:(c,m)=>c==3&&m=='dawn',at:[26,346],R:90,need:['stag'],make:W=>new Herd(W,{kind:'stag',n:5,look:'deer'},[9,376])},
 {id:'homeSpirit',when:(c,m)=>c==3&&m=='dawn',at:[26,346],R:90,need:['stag'],make:W=>new Spirit(W,{stay:1},[17,379])},
 {id:'homeRavens',when:(c,m)=>c==3&&m=='dawn',at:[26,344],R:90,make:W=>({n:4,perch:[fence(1),fence(2),fence(0),fence(3),fence(4),fence(25)]})},
];
class Wildlife{
  constructor(g){this.g=g;this.src={};this.live=new Map();this.perch={};this.done=new Set();this.camF=V(0,0,1);this.ms=0;this.on=true;this.ready={};this.t=0;this.fell=[];try{const t=performance.now();this.prep();this.prepMs=performance.now()-t}catch(e){console.warn('wildlife perches',e)}this.offK=g.on('kill',e=>{if(e.p)this.fell.push([e.p.x,e.p.z]);if(this.fell.length>8)this.fell.shift()});for(const n of['raven','stag','wolf','ibex','eagle'])loadAnimal(n).then(s=>{this.src[n]=s}).catch(e=>console.warn('wildlife model',n,e?.message||e))}
  // each perch tries a few spots around it and keeps the highest flat top
  prep(){const all=[],J=GROUPS.filter(d=>!d.need&&d.at).map(d=>{const o=d.make(this);return{id:d.id,o,c:o.perch.map(q=>Array.from({length:q[3]?1:7},(_,k)=>{const s=k?.9:0,a=k*2.4,e={x:q[0]+Math.sin(a)*s*(k/7+.3),z:q[1]+Math.cos(a)*s*(k/7+.3),max:q[2],ground:q[3]};all.push(e);return e}))}});this.land.tops(all);
    for(const{id,o,c}of J){const out=[];for(const l of c){let b=null;for(const e of l)if(e.flat&&(e.ground||!o.min||e.y>meshY(e.x,e.z)+o.min)&&(!b||e.y>b.y+.05))b=e;if(b)out.push({x:b.x,z:b.z,y:b.y+.004,ground:b.ground})}out.n=o.n;this.perch[id]=out}}
  get land(){return this._land??=new Land(this.g)}
  voice(k,d,v=1){const s=this.g.sound,x=s?.x;if(!x||x.state!='running')return;const a=v*clamp(1-d/110,0,1)**1.5;if(a<.02)return;
    if(k=='caw')for(let i=0;i<2+(Math.random()*2|0);i++){s.tone(.24,rnd(430,480),rnd(300,340),.045*a,'sawtooth',i*.34);s.noise(.24,1500,900,.11*a,'bandpass',3.5,i*.34)}
    else if(k=='flap')for(let i=0;i<5;i++)s.noise(.10,700*v,240*v,.10*a,'lowpass',.8,.05+i*.19);
    else if(k=='screech'){s.tone(.7,2500,1700,.03*a,'triangle');s.tone(.5,2300,1600,.022*a,'sawtooth',.55)}
    else if(k=='howl'){const t=x.currentTime,D=3.6,o=x.createOscillator(),o2=x.createOscillator(),G=x.createGain(),g2=x.createGain(),f=x.createBiquadFilter(),l=x.createOscillator(),lg=x.createGain(),b=rnd(.92,1.1);o.type='triangle';o2.type='sawtooth';f.type='lowpass';f.frequency.value=1150;for(const [q,m] of[[o,1],[o2,1.004]]){q.frequency.setValueAtTime(250*b*m,t);q.frequency.linearRampToValueAtTime(520*b*m,t+.7);q.frequency.linearRampToValueAtTime(485*b*m,t+2.3);q.frequency.linearRampToValueAtTime(300*b*m,t+D)}l.frequency.value=5.2;lg.gain.value=7;l.connect(lg);lg.connect(o.frequency);lg.connect(o2.frequency);g2.gain.value=.18;G.gain.setValueAtTime(.0001,t);G.gain.linearRampToValueAtTime(.10*a,t+.6);G.gain.setValueAtTime(.09*a,t+2.2);G.gain.exponentialRampToValueAtTime(.0005,t+D);o.connect(f);o2.connect(g2).connect(f);f.connect(G);G.connect(s.rv);const dry=x.createGain();dry.gain.value=.35;G.connect(dry).connect(s.m);for(const q of[o,o2,l]){q.start(t);q.stop(t+D)}}}
  update(dt){const g=this.g;if(!this.on||!g.running||g.menuOn&&!g.paused||!(dt>0)){if(!g.running&&this.live.size)this.clear();return}const t0=performance.now();this.t+=dt;dt=Math.min(dt,.08);
    const m=g.world.moodName,ch=g.chI,P=g.P.p;if(ch!==this.ch){this.ch=ch;this.clear();this.done.clear();this.fell=[];this._land&&(this._land.stat=null)}
    g.cam.getWorldDirection(this.camF);this.camF.y=0;this.camF.normalize();this.dark=/night|storm|burning/.test(m);this.cold=true;wildU.t.value+=dt;const ww=g.world.wind;if(ww?.isVector3)wildU.wind.value.copy(ww);else if(ww?.dir)wildU.wind.value.copy(ww.dir).multiplyScalar(ww.speed??1);else wildU.wind.value.copy(g.wind);
    wildU.night.value=damp(wildU.night.value,m=='night'||m=='storm'?1.5:m=='dusk'?.5:0,2,dt);wildU.frost.value=m=='storm'?.75:m=='summit'?.45:m=='day'?.18:.25;
    if((this.scan=(this.scan||0)-dt)<=0){this.scan=.4;for(const d of GROUPS){const l=this.live.get(d.id),at=d.at||this.fell.at(-1)||[1e4,0],ok=l&&!d.at||d.when(ch,m,P,this),r=Math.hypot(P.x-at[0],P.z-at[1]);
        if(l){// no longer wanted: walkers dissolve, birds stay until they are far off or a while has passed
          if(!ok){l.bye=(l.bye||0)+.4;l.fadeT=l.m[0]?.r.fade?0:1}if(l.gone()||(l.near??0)>(d.out||125)||l.bye>12||l.bye&&l.near>60){l.remove();this.live.delete(d.id)}}
        else if(ok&&r<d.R&&!this.live.has(d.after)&&!this.done.has(d.id)&&!g.enemies.length&&(d.need||['raven']).every(n=>this.src[n])&&!this.built){this.gid=d.id;let q;if(!d.at){const o=d.make(this);q=o.perch.length>4?new Flock(this,Object.assign(o.perch.map(([x,z])=>({x,z,y:meshY(x,z)+.004,ground:'snow'})),{n:o.n,flyin:1})):null}else if(!d.need){const c=this.perch[d.id];q=c?.length>2?new Flock(this,c):null}else q=d.make(this);if(q){this.live.set(d.id,q);q.setFade(1e-4);if(d.once)this.done.add(d.id)}else if(d.at)this.done.add(d.id);this.built=true}}this.built=false;
      }
    for(const l of this.live.values())l.update(dt);const e=performance.now()-t0;this.ms+=(e-this.ms)*.03;this.peak=Math.max(e,(this.peak||0)*.995)}
  clear(){for(const l of this.live.values())l.remove();this.live.clear()}
  dispose(){this.on=false;this.offK?.();this.clear()}
}
/** Living ambience. Call once after game.world and game.player exist, then update(dt) every step. */
export function spawnWildlife(game){return new Wildlife(game)}
