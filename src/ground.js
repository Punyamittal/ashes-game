// Everything the ground knows about: a painted map of wear, paving and contact shade, a trail map of footprints, and wind-bent dry grass.
import * as THREE from 'three';
import {envU,envTex,ENV,W} from './weather.js';
import {PATH,BRANCH,AREA} from './terrain.js';
const PX=.3125,GW=2048,GH=3008; // metres per texel, covers 640 x 940 m
// ---- red: contact shade beside solid things, green: trodden earth, blue: paving, drawn once at load
export class GroundMap{
  constructor(){const c=this.c=document.createElement('canvas');c.width=GW;c.height=GH;const x=this.x=c.getContext('2d');x.fillStyle='#000';x.fillRect(0,0,GW,GH);x.globalCompositeOperation='lighter';x.scale(1/PX,1/PX);x.translate(-AREA.x0,-AREA.z0)}
  blob(X,Z,r,a=.8,ch='r'){const x=this.x,g=x.createRadialGradient(X,Z,0,X,Z,r),v=Math.round(255*a),f=t=>`rgba(${ch=='r'?v:0},${ch=='g'?v:0},${ch=='b'?v:0},${t})`;g.addColorStop(0,f(1));g.addColorStop(.55,f(.75));g.addColorStop(1,f(0));x.fillStyle=g;x.fillRect(X-r,Z-r,2*r,2*r)}
  // soft rectangle, e.g. the foot of a wall
  rect(X,Z,w,d,ry,soft=1.6,a=.8,ch='r'){const x=this.x;x.save();x.translate(X,Z);x.rotate(-ry);const v=Math.round(255*a*.34);x.fillStyle=`rgb(${ch=='r'?v:0},${ch=='g'?v:0},${ch=='b'?v:0})`;for(const k of[1,.55,.2])x.fillRect(-w/2-soft*k,-d/2-soft*k,w+2*soft*k,d+2*soft*k);x.restore()}
  line(pts,w,a,ch='g'){const x=this.x;x.lineCap=x.lineJoin='round';for(const [k,m] of[[1.7,.25],[1.15,.35],[.6,.4]]){const v=Math.round(255*a*m);x.strokeStyle=`rgb(${ch=='r'?v:0},${ch=='g'?v:0},${ch=='b'?v:0})`;x.lineWidth=w*k;x.beginPath();pts.forEach((p,i)=>i?x.lineTo(p[0],p[1]):x.moveTo(p[0],p[1]));x.stroke()}}
  done(){const t=new THREE.CanvasTexture(this.c);t.flipY=false;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.anisotropy=4;t.colorSpace=THREE.NoColorSpace;envTex.ground.value=t;this.data=this.x.getImageData(0,0,GW,GH).data;return t}
  at(X,Z){const i=Math.round((X-AREA.x0)/PX),j=Math.round((Z-AREA.z0)/PX);if(i<0||j<0||i>=GW||j>=GH)return[0,0,0];const k=(j*GW+i)*4;return[this.data[k]/255,this.data[k+1]/255,this.data[k+2]/255]}
}
// centre line of the main road, same bends as corridor() uses
export function road(step=2){const out=[];for(let i=0;i<PATH.length-1;i++){const a=PATH[i],b=PATH[i+1],L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(L/step);for(let k=0;k<n;k++){const t=k/n;out.push([a[0]+(b[0]-a[0])*t+(i>1&&i!=3?Math.sin(t*Math.PI*2)*3:0),a[1]+(b[1]-a[1])*t,i,t])}}out.push([...PATH.at(-1).slice(0,2),PATH.length-2,1]);return out}
// centre lines of the side trails, with the wiggle corridor() gives them
export function side(k,step=2){const B=BRANCH[k],out=[];for(let i=0;i<B.length-1;i++){const a=B[i],b=B[i+1],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step);for(let j=0;j<n;j++){const t=j/n;out.push([a[0]+(b[0]-a[0])*t-Math.sin(t*Math.PI*2)*2.5,a[1]+(b[1]-a[1])*t,i,t])}}const e=B.at(-1);out.push([e[0],e[1],B.length-2,1]);return out}
// roads for riders: how far a point is from the middle of the nearest one
export const VALLEY=['hollow','muster'].filter(k=>BRANCH[k]);let VP;
export function valley(x,z){VP??=VALLEY.flatMap(k=>side(k,3));let m=1e9;for(const p of VP){const d=(p[0]-x)**2+(p[1]-z)**2;if(d<m)m=d}return Math.sqrt(m)}
// ---- footprints: a texture that follows the player, stamped by feet, softened by wind and snowfall. Value = depth, slightly negative = pushed-up rim
const N=20;
export class Trail{
  constructor(size){this.size=size;this.M=34;const o={type:THREE.HalfFloatType,format:THREE.RedFormat,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};this.a=new THREE.WebGLRenderTarget(size,size,o);this.b=new THREE.WebGLRenderTarget(size,size,o);this.c=new THREE.Vector2(1e6,1e6);this.q=[];this.acc=0;this.first=true;
    this.m=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{tP:{value:null},sh:{value:new THREE.Vector2()},c:{value:new THREE.Vector2()},s:{value:Array.from({length:N},()=>new THREE.Vector4())},y:{value:new Float32Array(N)},n:{value:0},fade:{value:0}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`varying vec2 u;uniform sampler2D tP;uniform vec2 sh,c;uniform vec4 s[${N}];uniform float y[${N}];uniform int n;uniform float fade;void main(){vec2 p=u+sh;float v=p.x<0.||p.y<0.||p.x>1.||p.y>1.?0.:texture2D(tP,p).x;v-=sign(v)*min(abs(v),fade);vec2 w=c+(u-.5)*${this.M}.;for(int i=0;i<${N};i++){if(i>=n)break;vec2 d=w-s[i].xy;float a=y[i];d=vec2(d.x*cos(a)-d.y*sin(a),d.x*sin(a)+d.y*cos(a));d.y+=.1*s[i].z*abs(d.x)/s[i].z;float r=length(d*vec2(1.75,1.))/s[i].z;float k=s[i].w*(smoothstep(1.,.62,r)-.28*smoothstep(.95,1.15,r)*smoothstep(1.6,1.2,r));if(k>0.)v=max(v,k);else if(k<0.)v=v>0.?v*.8:min(v,k);}gl_FragColor=vec4(v,0.,0.,1.);}`});
    this.scene=new THREE.Scene();const q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.m);q.frustumCulled=false;this.scene.add(q);this.cam=new THREE.Camera();this.steps=new Map();this.auto=true}
  stamp(x,z,r=.17,d=1,yaw=0){if(this.q.length<200)this.q.push([x,z,r,d,yaw])}
  // until real foot contacts are wired in, derive steps from how far each body has moved
  walk(id,p,yaw,o){const s=this.steps.get(id);if(!s){this.steps.set(id,{x:p.x,z:p.z,k:1});return}const d=Math.hypot(p.x-s.x,p.z-s.z);if(d>6){s.x=p.x;s.z=p.z;return}if(d<o.step)return;const a=Math.atan2(p.x-s.x,p.z-s.z);s.x=p.x;s.z=p.z;s.k=-s.k;this.stamp(p.x+Math.cos(a)*o.gap*s.k,p.z-Math.sin(a)*o.gap*s.k,o.r,o.d,a)}
  update(dt,r,focus){const t=this.M/this.size*8,cx=Math.round(focus.x/t)*t,cz=Math.round(focus.z/t)*t,mv=cx!=this.c.x||cz!=this.c.y;this.acc+=dt;const u=this.m.uniforms;if(!this.first&&!mv&&!this.q.length&&this.acc<.5)return;
    u.sh.value.set((cx-this.c.x)/this.M,(cz-this.c.y)/this.M);if(this.first)u.sh.value.set(9,9);this.c.set(cx,cz);u.c.value.copy(this.c);u.fade.value=this.acc*(.007+.02*W.s.snow+.0012*W.speed);this.acc=0;const n=Math.min(N,this.q.length);for(let i=0;i<n;i++){const q=this.q[i];u.s.value[i].set(q[0],q[1],q[2],q[3]);u.y.value[i]=q[4]}u.n.value=n;this.q.splice(0,n);u.tP.value=this.a.texture;
    const old=r.getRenderTarget();r.setRenderTarget(this.b);r.render(this.scene,this.cam);r.setRenderTarget(old);[this.a,this.b]=[this.b,this.a];envTex.trail.value=this.a.texture;envU[20]=cx;envU[21]=cz;envU[22]=this.M;envU[23]=1;this.first=false}
}
// ---- dry winter grass and seed stalks: one instanced mesh that wraps around the camera, planted on the height map
export class Grass{
  constructor(scene,n){const P=[],U=[],ix=[];let v=0;const rnd=(()=>{let s=77;return()=>(s=(s*16807)%2147483647)/2147483647})();for(let b=0;b<7;b++){const a=rnd()*6.28,l=.55+rnd()*.5,o=[Math.sin(a)*rnd()*.10,Math.cos(a)*rnd()*.10],lean=.15+rnd()*.45,w=.0075+rnd()*.006,dx=Math.sin(a),dz=Math.cos(a);for(let k=0;k<3;k++){const t=k/2,c=lean*t*t*l,h=l*(t-.18*lean*t*t),W=w*(1-t*.85);for(const s of[-1,1]){P.push(o[0]+dx*c+dz*W*s,h,o[1]+dz*c-dx*W*s);U.push(b/7+.01,t)}if(k<2)ix.push(v,v+1,v+2,v+2,v+1,v+3);v+=2}}
    const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setAttribute('normal',new THREE.Float32BufferAttribute(P.map((_,i)=>i%3==1?1:0),3));g.setIndex(ix);const s=new Float32Array(n*4);for(let i=0;i<n*4;i++)s[i]=rnd();g.setAttribute('seed',new THREE.InstancedBufferAttribute(s,4));g.instanceCount=n;
    const m=this.m=new THREE.MeshStandardMaterial({color:'#fff',roughness:.95,side:2});this.c={value:new THREE.Vector3()};
    m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uE:{value:envU},hMap:envTex.height,gMap:envTex.ground,tMap:envTex.trail,cc:this.c});
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 seed;uniform sampler2D hMap,gMap,tMap;uniform vec3 cc;varying vec3 vG;\n'+ENV.replace(/float eCloud[^\n]*\n/,'uniform float zz;\n')).replace('uniform float zz;','')
       .replace('#include <beginnormal_vertex>','vec3 objectNormal=vec3(0.,1.,0.);').replace('#include <begin_vertex>',`vec3 transformed=position;{const float L=64.;vec2 b=seed.xy*L;b=mod(b-cc.xz+L*.5,L)-L*.5+cc.xz;float d=distance(b,cc.xz);
 vec2 hu=((b+vec2(320.,500.))*.5+.5)/vec2(321.,471.);float y=texture2D(hMap,hu).x,sl=abs(texture2D(hMap,hu+vec2(1./321.,0.)).x-y)+abs(texture2D(hMap,hu+vec2(0.,1./471.)).x-y);vec3 gm=texture2D(gMap,(b+vec2(320.,500.))/vec2(640.,940.)).rgb;
 float cl=eN(b*.16)*.6+eN(b*.55+9.)*.4;float keep=step(.47-.10*gm.r+gm.g*.5+gm.b*1.2+sl*.10+max(0.,b.y<-150.?.10:0.),cl)*step(d,L*.5-1.);keep*=step(b.y<140.?.55:.0,seed.w)*step(sl,2.6);
 float tall=step(.88,seed.z);float s=(.32+.55*seed.z*cl)*mix(1.,1.7,tall)*smoothstep(L*.5,L*.5-10.,d)*keep;float buried=clamp(uE[3].x-.35,0.,1.)*.20;
 float a=seed.w*40.;transformed.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*transformed.xz;transformed*=vec3(s*1.15,s,s*1.15);float h=transformed.y;float g=eN((b-uE[0].yz*.6)*.05);float w=min(uE[0].w,16.)*(.25+g*1.1)*.030;
 transformed.xz+=uE[1].xy*h*(w*(1.+h)+.10*w*sin(uE[0].x*(5.+seed.x*3.)+seed.y*20.));transformed.y*=1.-min(.55,w*.55);vec2 pl=b-uE[6].xz;float pd=length(pl);transformed.xz+=pl/max(pd,.05)*smoothstep(.75,.1,pd)*h*.9;transformed.y*=1.-.55*smoothstep(.6,.1,pd);
 vec2 tu=(b-uE[5].xy)/max(uE[5].z,1.)+.5;float tr=uE[5].w>.5?texture2D(tMap,tu).x:0.;transformed.y*=1.-.8*clamp(tr,0.,1.);
 transformed+=vec3(b.x,y-buried,b.y);if(s<.02)transformed=vec3(b.x,y-3.,b.y);vG=vec3(uv.y,seed.x,(1.-step(.02,s))+tall);}`);
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vG;').replace('#include <map_fragment>',`vec3 gc=mix(vec3(.115,.085,.045),mix(vec3(.36,.27,.13),vec3(.44,.37,.22),fract(vG.y*7.)),vG.x*.85+.1);gc=mix(gc,vec3(.75,.79,.85),smoothstep(.75,1.,vG.x)*.35*uE[3].x);diffuseColor.rgb=gc*(1.-.35*uE[3].y);`).replace('#include <normal_fragment_begin>','vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 nonPerturbedNormal=normal;')};
    m.customProgramCacheKey=()=>'grass';this.o=new THREE.Mesh(g,m);this.o.frustumCulled=false;this.o.receiveShadow=true;scene.add(this.o)}
  update(c){this.c.value.copy(c)}
}
