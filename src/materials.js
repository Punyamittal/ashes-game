import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js';
const tl=new THREE.TextureLoader(), cache={};
export const maxAniso={v:8};
export function tex(name,srgb,rep=1){
  const k=name+srgb+rep; if(cache[k])return cache[k];
  const t=tl.load('/tex/'+name+'.jpg'); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(rep,rep); t.anisotropy=maxAniso.v;
  if(srgb)t.colorSpace=THREE.SRGBColorSpace; return cache[k]=t;
}
export function pbr(set,{rep=1,normal=1,desat=0,...o}={}){
  const arm=tex(set+'_arm',false,rep);
  return new THREE.MeshStandardMaterial({map:tex(set+'_diff',true,rep),normalMap:tex(set+'_nor',false,rep),normalScale:new THREE.Vector2(normal,normal),roughnessMap:arm,metalnessMap:arm,aoMap:arm,metalness:1,roughness:1,...o});
}
// Procedural normal maps (height function -> normal)
function normalFrom(size,h,str){
  const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d'),im=x.createImageData(size,size),H=new Float32Array(size*size);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++)H[j*size+i]=h(i/size,j/size);
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const a=H[j*size+(i+1)%size]-H[j*size+(i+size-1)%size],b=H[((j+1)%size)*size+i]-H[((j+size-1)%size)*size+i];
    const nx=-a*str,ny=b*str,l=Math.hypot(nx,ny,1),k=(j*size+i)*4;im.data[k]=(nx/l*.5+.5)*255;im.data[k+1]=(ny/l*.5+.5)*255;im.data[k+2]=(1/l*.5+.5)*255;im.data[k+3]=255}
  x.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t;
}
function cells(n,seed){ let s=seed;const r=()=>(s=(s*16807)%2147483647)/2147483647;const P=[];
  for(let j=0;j<n;j++)for(let i=0;i<n;i++)P.push([(i+(j%2)*.5+.25+r()*.32)/n,(j+.25+r()*.32)/n]);
  return (u,v)=>{let a=9,b=9;const ci=Math.floor(u*n),cj=Math.floor(v*n);
    for(let dj=-1;dj<=1;dj++)for(let di=-2;di<=1;di++){const p=P[((cj+dj+n)%n)*n+((ci+di+n)%n)];let dx=Math.abs(u-p[0]),dy=Math.abs(v-p[1]);dx=Math.min(dx,1-dx);dy=Math.min(dy,1-dy);const d=Math.hypot(dx,dy)*n;if(d<a){b=a;a=d}else if(d<b)b=d}
    return [a,b]};}
let _scale,_skin;
const scaleN=()=>_scale??=(()=>{const f=cells(14,77),g=cells(40,5);return normalFrom(512,(u,v)=>{const [a,b]=f(u,v);return Math.min(1,(b-a)*2.6)*.8+(1-a)*.3+g(u,v)[0]*.06},3.2)})();
const skinN=()=>_skin??=(()=>{const f=cells(60,31),g=cells(23,9);return normalFrom(512,(u,v)=>{const [a,b]=f(u,v);return Math.min(.4,b-a)*.5+g(u,v)[0]*.18},.8)})();
let _hair;const hairT=()=>_hair??=(()=>{const c=document.createElement('canvas');c.width=512;c.height=512;const x=c.getContext('2d');
  for(let k=0;k<4;k++)for(let i=0;i<95;i++){const u=k*128+8+Math.random()*112,e=Math.abs((u-k*128-64)/56),l=(1-.45*e*e)*(.62+Math.random()*.38)*512,g=120+Math.random()*135|0;x.strokeStyle=`rgb(${g},${g},${g})`;x.lineWidth=1.6+Math.random()*2.6;x.beginPath();x.moveTo(u,0);x.quadraticCurveTo(u+(Math.random()-.5)*16,l*.5,u+(64+k*128-u)*.25*Math.random(),l);x.stroke()}
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t})();
const rim=(m,col,str,pow=3)=>{m.onBeforeCompile=s=>{s.uniforms.rimC={value:new THREE.Color(col)};s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nuniform vec3 rimC;')
  .replace('#include <opaque_fragment>',`float rf=pow(1.-saturate(dot(normalize(vViewPosition),normal)),${pow.toFixed(1)});outgoingLight+=rimC*rf*${str.toFixed(3)}*(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse);\n#include <opaque_fragment>`)};return m};
// Skin: light wraps past the terminator, red scattering furthest, as under real skin
const sss=m=>{m.onBeforeCompile=s=>{const c=THREE.ShaderChunk.lights_physical_pars_fragment,a='reflectedLight.directDiffuse += irradiance * diffuseBRDF';if(!c.includes(a))console.warn('sss: shader chunk changed');
  // diffuse only: feeding wrapped light to the specular term blows up at grazing angles
  s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_pars_fragment>',c.replace(a,'vec3 sw=vec3(.22,.10,.07);vec3 skinE=pow(clamp((vec3(dot(geometryNormal,directLight.direction))+sw)/(1.+sw),0.,1.),vec3(1.15))*directLight.color;reflectedLight.directDiffuse += skinE * diffuseBRDF'))};return m};
// Clothes that have been worn. vRest is the point on the unposed body, so dirt and scuffs stay in place when someone moves.
// cloth: single threads up close, uneven dye, damp mud at the hem. leather: grain, pale scuffs, dust on the boots. metal: dents and dull patches
const WORN={cloth:`vec2 wu=vNormalMapUv;float px=length(fwidth(wu))*46.;float yarn=(.5+.5*sin(wu.x*290.))*(.5+.5*sin(wu.y*290.+3.1416*step(.5,fract(wu.x*46.15))));diffuseColor.rgb*=mix(1.,.80+.40*yarn,clamp(1.2-px*3.,0.,1.));
  float dye=wn(vRest*9.)*.6+wn(vRest*31.)*.4;diffuseColor.rgb*=.86+.28*dye;float mud=smoothstep(.62,.06,vRest.y+.16*wn(vRest*17.)-.08);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.041,.031),mud*.55);wornR=mud*-.12+(dye-.5)*.1;`,
 leather:`vec3 gr=texture2D(wornT,vNormalMapUv*1.7).rgb;float lum=dot(gr,vec3(.333))/.038;diffuseColor.rgb*=mix(1.,lum,.85);float sc=smoothstep(.62,.90,wn(vRest*vec3(150.,60.,150.))*.5+wn(vRest*330.)*.5);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.6+vec3(.014,.010,.006),sc*.5);
  float patina=wn(vRest*12.);diffuseColor.rgb*=.80+.36*patina;float mud=smoothstep(.20,.01,vRest.y+.09*wn(vRest*38.)-.03);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.036,.029,.022),mud*.62);wornR=sc*.14-patina*.16+mud*.12;`,
 metal:`float d1=wn(vRest*46.),d2=wn(vRest*150.);diffuseColor.rgb*=.78+.34*d1;wornR=(d1-.5)*.30+(d2-.5)*.18;`,
 trim:`float dye=wn(vRest*14.);diffuseColor.rgb*=.82+.30*dye;float mud=smoothstep(.34,.04,vRest.y+.12*wn(vRest*19.)-.05);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.043,.032),mud*.45);wornR=0.;`};
const worn=(m,k)=>{const T=k=='leather'?tex('brown_leather_diff',true):null;m.onBeforeCompile=s=>{if(T)s.uniforms.wornT={value:T};
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>','#include <begin_vertex>\nvRest=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vRest;float wornR=0.;${T?'uniform sampler2D wornT;':''}
float wh(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float wn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(wh(i),wh(i+vec3(1,0,0)),f.x),mix(wh(i+vec3(0,1,0)),wh(i+vec3(1,1,0)),f.x),f.y),mix(mix(wh(i+vec3(0,0,1)),wh(i+vec3(1,0,1)),f.x),mix(wh(i+vec3(0,1,1)),wh(i+vec3(1)),f.x),f.y),f.z);}`)
   .replace('#include <color_fragment>','#include <color_fragment>\n'+WORN[k]).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+wornR,.12,1.);')
   .replace('#include <opaque_fragment>',k=='cloth'?'float rf=pow(1.-saturate(dot(normalize(vViewPosition),normal)),3.);outgoingLight+=rf*.45*(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse);\n#include <opaque_fragment>':'#include <opaque_fragment>')};m.customProgramCacheKey=()=>'worn-'+k;return m};
// Woven border: one repeat, thread by thread. Light thread on a dark ground, coloured by the vertex colour
const _bd={};function border(b){if(_bd[b])return _bd[b];const N=256,H=new Float32Array(N*N),L=new Float32Array(N*N),tri=x=>Math.abs(((x%1)+1)%1-.5)*2;
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const u=i/N,v=j/N,e=Math.min(v,1-v);let h=0;if(e<.05)h=.9;else if(e<.085)h=.1;else if(e<.115)h=.75;else if(e<.15)h=.1;else{const y=(v-.5)/.35;
     if(!b){// two cords that cross, a diamond in every loop
       const a=Math.sin(u*6.2832)*.72,c=-a,over=Math.cos(u*6.2832)>0,da=Math.abs(y-a),dc=Math.abs(y-c),w=.20;h=da<w&&(over||dc>=w+.05)?1-da*2:dc<w&&(!over||da>=w+.05)?1-dc*2:0;const q=Math.abs(tri(u*2+.5)-0)*1.0+Math.abs(y)*1.15;if(q<.30&&h==0)h=.8}
     else{// leaves on a stem
       const s=Math.abs(y)<.07?.8:0,k=(u*3)%1,l=Math.abs(y)-.10,m=k-.15-l*.62;h=Math.max(s,l>0&&l<.80&&Math.abs(m)<.24*Math.sin(Math.min(1,l/.80)*3.1416)**.7?.95-Math.abs(m)*1.6:0)}}
   const th=.5+.5*Math.sin((h>.05?i+j:i-j)*6.2832/8);H[j*N+i]=h*.8+th*.22;L[j*N+i]=(h>.05?.95:.30)*(.78+.32*th)}
  const nor=normalFrom(N,(u,v)=>H[(Math.min(N-1,v*N|0))*N+(u*N|0)%N],2.6),c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d'),im=x.createImageData(N,N);for(let i=0;i<N*N;i++){const g=Math.min(255,L[i]*235);im.data.set([g,g,g,255],i*4)}x.putImageData(im,0,0);
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=8;return _bd[b]=[map,nor]}
const S=THREE.DoubleSide;
export function charMaterial(name){
  name=name.replace(/\.\d+$/,'');
  if(name.startsWith('mh_')){const [,k,who]=name.split('_'),t=(f,srgb=true)=>{const x=tl.load('/tex/chars/'+f);x.flipY=false;x.anisotropy=8;if(srgb)x.colorSpace=THREE.SRGBColorSpace;return x};
    if(k=='face'){const m=sss(new THREE.MeshPhysicalMaterial({map:t(who+'_skin.jpg'),vertexColors:true,normalMap:t(who+'_nor.jpg',false),normalScale:new THREE.Vector2(.42,.42),roughness:.50,specularIntensity:.62,clearcoat:.12,clearcoatRoughness:.42}));return m}
    if(k=='hair')return new THREE.MeshPhysicalMaterial({map:t(who+'_hair.png'),normalMap:t(who+'_hairn.jpg',false),normalScale:new THREE.Vector2(1.1,1.1),alphaTest:.3,alphaToCoverage:true,side:S,roughness:.56,specularIntensity:.4});
    if(k=='brow'||k=='lash')return new THREE.MeshStandardMaterial({map:t(k=='lash'?'lash.png':who+'_brow.png'),transparent:true,alphaTest:.04,depthWrite:false,side:S,roughness:.8,polygonOffset:true,polygonOffsetFactor:-1});
    if(k=='eye')return new THREE.MeshPhysicalMaterial({map:t(who+'_eye.png'),alphaTest:.5,roughness:.18,clearcoat:1,clearcoatRoughness:.02,specularIntensity:.6});
    if(k=='teeth')return new THREE.MeshPhysicalMaterial({map:t('teeth.jpg'),roughness:.25,color:'#cfc8bd'})}
  switch(name){
    case 'skin':return rim(new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.52,normalMap:skinN(),normalScale:new THREE.Vector2(.35,.35),sheen:.15,sheenColor:new THREE.Color(.9,.45,.32),sheenRoughness:.5,specularIntensity:.55}),'#ff7a5a',.18,2.5);
    case 'hair':{const m=new THREE.MeshPhysicalMaterial({vertexColors:true,map:hairT(),alphaTest:.35,alphaToCoverage:true,roughness:.72,specularIntensity:.45,side:S});// strand tips have no usable normal and flash white near a fire: limit their brightness
      m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(vec3(.02),outgoingLight,lessThan(abs(outgoingLight),vec3(1e4)));outgoingLight*=min(1.,.9/max(max(outgoingLight.r,outgoingLight.g),max(outgoingLight.b,1e-3)));\n#include <opaque_fragment>')};m.customProgramCacheKey=()=>'fur';return m}
    case 'brow':return new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8});
    case 'eye':return new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.08,clearcoat:1,clearcoatRoughness:.03});
    case 'cloth':{const m=pbr('fabric_pattern_07',{vertexColors:true,normal:1.15,side:S});m.map=null;m.metalnessMap=null;m.metalness=0;return worn(m,'cloth')}
    case 'leather':{const m=pbr('brown_leather',{vertexColors:true,normal:1.35});m.map=null;m.metalnessMap=null;m.metalness=0;m.roughness=.95;m.side=S;return worn(m,'leather')}
    case 'metal':{const m=pbr('brown_leather',{vertexColors:true,normal:.35});m.map=null;m.metalnessMap=null;m.metalness=1;m.roughness=.62;return worn(m,'metal')}
    case 'trim':case 'trimb':{const [map,nor]=border(name=='trimb');return worn(new THREE.MeshStandardMaterial({vertexColors:true,map,normalMap:nor,normalScale:new THREE.Vector2(1.1,1.1),roughness:.74,metalness:.12,side:S}),'trim')}
    case 'mail':{const t=(f,c)=>{const x=tl.load('/tex/chars/'+f);x.wrapS=x.wrapT=THREE.RepeatWrapping;x.anisotropy=8;if(c)x.colorSpace=THREE.SRGBColorSpace;return x};return new THREE.MeshStandardMaterial({vertexColors:true,color:'#e6e6ea',map:t('mail_h.jpg',true),normalMap:t('mail_nor.jpg'),normalScale:new THREE.Vector2(1.2,1.2),metalness:.85,roughness:.48})}
    case 'bone':return new THREE.MeshStandardMaterial({vertexColors:true,roughness:.48});
    case 'hide':return rim(new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.55,normalMap:skinN(),normalScale:new THREE.Vector2(1.3,1.3),clearcoat:.25,clearcoatRoughness:.4}),'#8fb4c8',.6,2.5);
    case 'scale':{const m=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.42,metalness:.12,normalMap:scaleN(),normalScale:new THREE.Vector2(1.5,1.5),clearcoat:.35,clearcoatRoughness:.38});return m}
    case 'membrane':return rim(new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.6,side:S,normalMap:skinN(),normalScale:new THREE.Vector2(1.5,1.5),emissive:'#3a0904',emissiveIntensity:.35}),'#ff4020',.6,2);
    case 'rock':{const m=pbr('rock_face_03',{vertexColors:true,normal:1.4,rep:.55,color:'#dfe9f6'});m.metalnessMap=null;m.metalness=0;return m}
    // golem stone: the photo gives only light and dark, the colour comes from the model. Very bright model colour is settled snow, which hides the photo
    case 'golemrock':{const m=pbr('rock_face_03',{vertexColors:true,normal:1.5,rep:.8,color:'#ffffff'});m.metalnessMap=null;m.metalness=0;const old=m.onBeforeCompile;m.onBeforeCompile=(s,r)=>{old?.call(m,s,r);s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`float gSnow=smoothstep(.40,.66,min(vColor.r,min(vColor.g,vColor.b)));float gL=dot(diffuseColor.rgb,vec3(.3,.55,.15));
      diffuseColor.rgb=mix(mix(vec3(gL),diffuseColor.rgb,.05)*vec3(4.0,4.1,4.3)*vColor.rgb,vec3(.80,.85,.92)*(.90+.10*smoothstep(.05,.3,gL)),gSnow);`).replace('#include <normal_fragment_maps>','vec3 gN=normal;\n#include <normal_fragment_maps>\nnormal=normalize(mix(normal,gN,gSnow*.75));')};m.customProgramCacheKey=()=>'golemrock';return m}
    case 'ice':return new THREE.MeshPhysicalMaterial({color:'#5aa6d6',roughness:.10,metalness:0,emissive:'#0c4a80',emissiveIntensity:.55,clearcoat:1,transparent:true,opacity:.88});
    case 'frostglow':return new THREE.MeshStandardMaterial({color:'#000',emissive:"#39a9ff",emissiveIntensity:7});
    case 'glow':return new THREE.MeshStandardMaterial({color:'#000',emissive:'#ffb040',emissiveIntensity:7});
  }
  console.warn('no material',name);return new THREE.MeshStandardMaterial({color:'magenta'});
}
const gl=new GLTFLoader(),gc={};
export const loadGLB=u=>gc[u]??=gl.loadAsync(u);
export const loadHDR=u=>new HDRLoader().loadAsync(u).then(t=>{t.mapping=THREE.EquirectangularReflectionMapping;return t});
