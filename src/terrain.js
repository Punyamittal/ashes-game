// Terrain: analytic height function shared by rendering, physics and placement.
import {pixels} from './loading.js';
import * as THREE from 'three';
import {envTex} from './weather.js';
export const ss=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const P=new Uint8Array(512);{let s=1234;const r=()=>(s=(s*16807)%2147483647)/2147483647;const p=[...Array(256).keys()];for(let i=255;i>0;i--){const j=r()*(i+1)|0;[p[i],p[j]]=[p[j],p[i]]}for(let i=0;i<512;i++)P[i]=p[i&255]}
export function noise(x,y){const X=Math.floor(x),Y=Math.floor(y),fx=x-X,fy=y-Y,u=fx*fx*fx*(fx*(fx*6-15)+10),v=fy*fy*fy*(fy*(fy*6-15)+10),g=(i,j,dx,dy)=>{const h=P[P[i&255]+(j&255)]/255*6.2832;return Math.cos(h)*dx+Math.sin(h)*dy};
  const a=g(X,Y,fx,fy),b=g(X+1,Y,fx-1,fy),c=g(X,Y+1,fx,fy-1),d=g(X+1,Y+1,fx-1,fy-1);return (a+(b-a)*u+(c+(d-c)*u-(a+(b-a)*u))*v)*1.5}
export const fbm=(x,y,o=5)=>{let a=.5,s=0;for(let i=0;i<o;i++){s+=a*noise(x,y);x=x*2.03+7.1;y=y*2.03-3.7;a*=.5}return s};
const ridge=(x,y)=>{let a=.5,s=0,w=1;for(let i=0;i<6;i++){let n=1-Math.abs(noise(x,y));n*=n*w;w=Math.min(1,n*1.6);s+=a*n;x=x*2.07+3.3;y=y*2.07+9.1;a*=.5}return s};
// x, z, height, flat radius
export const PATH=[[0,330,12,46],[12,245,18,6],[-32,185,36,7],[0,132,57,9],[0,60,61,60],[-8,-18,62,8],[-56,-66,78,7],[-72,-130,97,14],[-8,-196,108,34],[54,-256,130,7],[34,-318,152,8],[0,-385,162,46]];
export const LOC={village:PATH[0],gate:PATH[3],academy:PATH[4],ridge:PATH[7],pass:PATH[8],summit:PATH[11]};
// Side trails: each leaves the main trail and rejoins it, so the two ways run side by side and keep crossing
export const BRANCH={
  forest:[PATH[5],[24,-72,80,6],[-14,-118,92,6],PATH[7]],
  cliff:[PATH[7],[-92,-182,108,6],[-52,-232,113,6],PATH[8]],
  chains:[PATH[8],[-42,-270,126,6],[-60,-345,152,7],PATH[11]],
  hollow:[PATH[1],[78,262,24,7],[150,232,38,30],[128,166,50,7],[62,140,56,7],PATH[3]],
  muster:[PATH[0],[-88,312,14,8],[-168,268,18,44],[-150,178,24,15],[-88,140,46,7],PATH[3]]};
// [from, to, wiggle]
const SEGS=[];for(let i=0;i<PATH.length-1;i++)SEGS.push([PATH[i],PATH[i+1],i>1&&i!=3?3:0]);for(const k in BRANCH)for(let i=0;i<BRANCH[k].length-1;i++)SEGS.push([BRANCH[k][i],BRANCH[k][i+1],-2.5]);
export function corridor(x,z){let W=0,Hh=0,best=1e9;
  for(let i=0;i<SEGS.length;i++){const [a,b,wg]=SEGS[i],dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz);let t=((x-a[0])*dx+(z-a[1])*dz)/(L*L);t=Math.min(1,Math.max(0,t));
    let px=a[0]+dx*t,pz=a[1]+dz*t;if(wg)px+=Math.sin(t*Math.PI*2)*wg;const da=Math.hypot(x-a[0],z-a[1])-a[3],db=Math.hypot(x-b[0],z-b[1])-b[3];
    const d=Math.max(0,Math.min(Math.hypot(x-px,z-pz)-3.2,da,db));
    const r0=a[3]*.95,r1=b[3]*.95,s=Math.min(1,Math.max(0,(L*t-r0)/(L-r0-r1))),h=a[2]+(b[2]-a[2])*s,w=1/Math.pow(Math.max(d,.6),4);W+=w;Hh+=w*h;best=Math.min(best,d)}
  return [best,Hh/W]}
// ---- the river: x, z, water level, half width. It falls out of the western peaks, runs wide over the ford and ends under the ice of a tarn
const RP=[[-328,112,98,3],[-300,122,84,3],[-278,130,70,3.2],[-256,141,57,3.4],[-236,150,45,3.6],[-216,158,36,3.8],[-198,166,29.8,4.2],[-187,170,28.2,4.8],[-182.5,172,27.6,5],[-180,173,24.95,5.4],[-172,176,24.5,6.5],[-160,179,24.3,8],[-150,179,24.28,8.2],[-140,180,24.24,7.6],[-130,185,23.8,6],[-121,194,22.7,4.6],[-113,208,20.9,4],[-107,224,19,4],[-103,237,17.9,5],[-101,244,17.72,6]];
export const TARN={x:-98,z:254,r:14,y:17.7};
export const RIVER=[];for(let i=0;i<RP.length-1;i++){const p=[RP[Math.max(0,i-1)],RP[i],RP[i+1],RP[Math.min(RP.length-1,i+2)]],n=Math.max(1,Math.ceil(Math.hypot(p[2][0]-p[1][0],p[2][1]-p[1][1])/1.6));for(let k=0;k<n;k++){const t=k/n,q=j=>.5*(2*p[1][j]+(p[2][j]-p[0][j])*t+(2*p[0][j]-5*p[1][j]+4*p[2][j]-p[3][j])*t*t+(3*p[1][j]-p[0][j]-3*p[2][j]+p[3][j])*t*t*t),l=j=>p[1][j]+(p[2][j]-p[1][j])*t;RIVER.push({x:q(0),z:q(1),y:l(2),w:l(3)})}}{const e=RP.at(-1);RIVER.push({x:e[0],z:e[1],y:e[2],w:e[3]})}
const NOR={a:1e9,y:0,w:0};
// nearest point of the river: a = distance from its middle, y = water level, w = half width there
export function riverAt(x,z){if(x>-60||z<70||z>300)return NOR;let m=1e18,b=0;for(let i=0;i<RIVER.length;i++){const r=RIVER[i],d=(r.x-x)*(r.x-x)+(r.z-z)*(r.z-z);if(d<m){m=d;b=i}}const r=RIVER[b];if(m>3600)return NOR;let a=Math.sqrt(m),y=r.y,w=r.w;const n=RIVER[Math.min(RIVER.length-1,b+1)],p=RIVER[Math.max(0,b-1)],tx=n.x-p.x,tz=n.z-p.z,L=Math.hypot(tx,tz)||1,s=((x-r.x)*tx+(z-r.z)*tz)/L;if(b>0&&b<RIVER.length-1){a=Math.abs((x-r.x)*tz-(z-r.z)*tx)/L;const o=s>0?n:p,k=Math.min(1,Math.abs(s)/1.6);y+=(o.y-r.y)*k;w+=(o.w-r.w)*k}return{a,y,w}}
// cut the bed and raise low banks. d = distance from the trails: on them the ground is never lowered, so the ford stays a place to walk
function carve(x,z,y,d){const q=Math.hypot(x+168,z-240);if(q<9)y+=.85*(1-ss(2.6,8.5,q));if(x>-60||z<70||z>300)return y;const w=ss(0,6,d),r=riverAt(x,z);
  if(r.a<60){const deep=.30+1.25*ss(2,10,d),bed=r.a<r.w?r.y-deep*(1-.8*(r.a/r.w)**2):r.y+.4+(r.a-r.w)*1.05+.0*d,cut=Math.min(y,bed+(r.a<r.w?0:1.2*noise(x*.21,z*.21)));y+=(cut-y)*w;const lo=r.y-.28+.40*ss(r.w-1.5,r.w+1.5,r.a);if(lo>y)y+=(lo-y)*(1-ss(r.w+2.5,r.w+9,r.a))}
  const t=Math.hypot(x-TARN.x,z-TARN.z);if(t<TARN.r+30){const bed=t<TARN.r?TARN.y-1.7*(1-(t/TARN.r)**2):TARN.y+.25+(t-TARN.r)*.8;y+=(Math.min(y,bed)-y)*w;if(t>TARN.r-1&&t<TARN.r+6&&r.a>r.w+1)y=Math.max(y,TARN.y+.3*ss(TARN.r-1,TARN.r+2,t))}
  return y}
export function heightAt(x,z,c=corridor(x,z)){return carve(x,z,landAt(x,z,c),c[0])}
function landAt(x,z,c){const [d,h]=c;const t=ss(0,46,d),far=Math.min(1,d/330);
  return h+fbm(x*.11,z*.11,3)*.35*(1-t)*ss(0,3,d+.4)+t*(fbm(x*.02,z*.02,5)*20+d*.30*(1-far*.6)+(ridge(x*.0042+5,z*.0042+2)-.28)*260*ss(10,320,d)+fbm(x*.07,z*.07,4)*5)}
export const AREA={x0:-320,z0:-500,w:640,d:940,step:2};
export async function buildTerrain(){
  const matP=terrainMaterial(); // textures decode while the heights are worked out
  const {x0,z0,w,d,step}=AREA,nx=w/step,nz=d/step,H=new Float32Array((nx+1)*(nz+1)),pos=new Float32Array((nx+1)*(nz+1)*3),aP=new Float32Array((nx+1)*(nz+1)),nor=new Float32Array(pos.length),idx=new Uint32Array(nx*nz*6);
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const k=j*(nx+1)+i,x=x0+i*step,z=z0+j*step,c=corridor(x,z);H[k]=heightAt(x,z,c);pos.set([x,H[k],z],k*3);aP[k]=1-ss(-.2,5,c[0]+fbm(x*.13,z*.13,3)*4)}
  for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){const k=j*(nx+1)+i,a=H[j*(nx+1)+Math.min(nx,i+1)]-H[j*(nx+1)+Math.max(0,i-1)],b=H[Math.min(nz,j+1)*(nx+1)+i]-H[Math.max(0,j-1)*(nx+1)+i],l=Math.hypot(a,2*step,b);nor.set([-a/l,2*step/l,-b/l],k*3)}
  let q=0;for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+nx+1;idx.set([a,b,a+1,a+1,b,b+1],q);q+=6}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('aPath',new THREE.BufferAttribute(aP,1));g.setIndex(new THREE.BufferAttribute(idx,1));
  // far mountains
  const fs=20,fn=354,fg=new THREE.PlaneGeometry(fs*fn,fs*fn,fn,fn).rotateX(-Math.PI/2),fp=fg.attributes.position;
  for(let i=0;i<fp.count;i++){const x=fp.getX(i),z=fp.getZ(i)-30;fp.setZ(i,z);const inside=x>x0+50&&x<x0+w-50&&z>z0+50&&z<z0+d-50,edge=x>x0-fs&&x<x0+w+fs&&z>z0-fs&&z<z0+d+fs;const r=Math.hypot(x,z+30);let y=heightAt(x,z);y+=ss(500,1500,r)*ridge(x*.0011+9,z*.0011)*620*(1-ss(2400,3500,r)*.5);fp.setY(i,inside?y-70:edge?y-14:y)}
  fg.computeVertexNormals();fg.setAttribute('aPath',new THREE.BufferAttribute(new Float32Array(fp.count),1));
  {const t=new THREE.DataTexture(H,nx+1,nz+1,THREE.RedFormat,THREE.FloatType);t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;envTex.height.value=t}
  const mat=await matP;const m=new THREE.Mesh(g,mat),f=new THREE.Mesh(fg,mat);m.receiveShadow=true;m.castShadow=true;return{mesh:m,far:f,H,nx,nz};
}
async function texArray(names,suf,srgb){const n=1024,data=await pixels(names.map(k=>`/tex/${k}_${suf}.jpg`),n);
  const t=new THREE.DataArrayTexture(data,n,n,names.length);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.onUpdate=()=>{t.image.data=null;t.onUpdate=null};t.needsUpdate=true;return t}
async function terrainMaterial(){const L=['snow_02','rock_face_03','brown_mud_rocks_01','forrest_ground_01','rocky_trail','cobblestone_floor_08'];const [D,N,A]=await Promise.all([texArray(L,'diff',true),texArray(L,'nor'),texArray(L,'arm')]);
  const m=new THREE.MeshStandardMaterial({roughness:1,metalness:0});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{tD:{value:D},tN:{value:N},tA:{value:A},gMap:envTex.ground,tMap:envTex.trail});
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float aPath;varying float vPath;varying vec3 vW,vWN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvPath=aPath;vW=position;vWN=normal;');
    s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_pars_fragment>',`#include <clipping_planes_pars_fragment>
precision highp sampler2DArray;uniform sampler2DArray tD,tN,tA;uniform sampler2D gMap,tMap;varying float vPath;varying vec3 vW,vWN;vec3 gN;float gR,gSp;
// each layer is read twice at unrelated scales so no tile repeats in view
// explicit gradients let whole layers be skipped where snow or rock hides them
void lay(vec2 uv,vec2 gx,vec2 gy,float l,float s,out vec3 d,out vec3 n,out vec3 a){const mat2 R=mat2(.8,.6,-.6,.8);vec2 u1=uv*s,x1=gx*s,y1=gy*s;float fw=length(abs(x1)+abs(y1)),k=mix(smoothstep(.35,.65,eN(uv*.19))*.65,1.,smoothstep(.10,.30,fw));
 // far off only the large copy is read: the small one has blurred to a flat colour there
 d=vec3(0.);n=vec3(0.);a=vec3(0.);if(k<.98){d=textureGrad(tD,vec3(u1,l),x1,y1).rgb;n=textureGrad(tN,vec3(u1,l),x1,y1).xyz;a=textureGrad(tA,vec3(u1,l),x1,y1).rgb;}
 if(k>.02){vec2 u2=R*u1*.27+.37,x2=R*x1*.27,y2=R*y1*.27;d=mix(d,textureGrad(tD,vec3(u2,l),x2,y2).rgb,k);n=mix(n,textureGrad(tN,vec3(u2,l),x2,y2).xyz,k);a=mix(a,textureGrad(tA,vec3(u2,l),x2,y2).rgb,k);}n=n*2.-1.;}
float dune(vec2 p){vec2 w=uE[1].xy;vec2 q=vec2(dot(p,w),dot(p,vec2(-w.y,w.x)));return eN(p*.16)*.55+eN(q*vec2(.95,.28))*.10+eN(q*vec2(3.1,.8)+4.)*.028;}
`)
    .replace('#include <map_fragment>',`vec3 wn=normalize(vWN);vec3 d0,n0,a0,d1,n1,a1,d3,n3,a3;vec3 gX=dFdx(vW),gY=dFdy(vW);float px=length(abs(gX)+abs(gY));float nz=eN(vW.xz*.35)*.6+eN(vW.xz*1.7)*.4,n9=eN(vW.xz*7.3),big=eN(vW.xz*.035);
 vec2 gu=(vW.xz+vec2(320.,500.))/vec2(640.,940.);vec3 gm=gu.x>0.&&gu.y>0.&&gu.x<1.&&gu.y<1.?texture2D(gMap,gu).rgb:vec3(0.);
 float hi=smoothstep(8.,60.,vW.y),S=uE[3].x;
 // bare earth: needle litter in the woods, mud and gravel where people walk, cobbles on the school's road
 float wear=clamp(gm.g+(nz-.5)*.35*step(.03,gm.g),0.,1.);
 float pav=smoothstep(.30,.42,gm.b+(eN(vW.xz*1.9)-.5)*.30*step(.02,gm.b));
 float cov=S*1.45-.42+hi*.22*S-wear*(.62+.25*S)-pav*.25+(nz-.5)*.85+(big-.5)*.55-smoothstep(.86,.70,wn.y)*.6;
 float rk=smoothstep(.80,.66,wn.y+(nz-.5)*.16);
 d1=vec3(.1);n1=vec3(0.,0.,1.);a1=vec3(1.,.9,0.);d0=vec3(.8);n0=vec3(0.,0.,1.);a0=vec3(1.);
 if(cov<.62&&rk<.999){
 lay(vW.xz,gX.xz,gY.xz,3.,.30,d3,n3,a3);d3=mix(vec3(dot(d3,vec3(.33))),d3,.55)*vec3(.86,.80,.72);
 lay(vW.xz,gX.xz,gY.xz,2.,.34,d1,n1,a1);d1=mix(vec3(dot(d1,vec3(.33))),d1,.7)*vec3(1.02,.93,.82);
 float mud=smoothstep(.12,.5,wear);d1=mix(d3,d1,mud);n1=mix(n3,n1,mud);a1=mix(a3,a1,mud);
 float grv=smoothstep(.45,.62,eN(vW.xz*.42+11.)*.7+n9*.3)*(.35+.65*mud);if(grv>.01){vec3 d4,n4,a4;lay(vW.xz,gX.xz,gY.xz,4.,.42,d4,n4,a4);d4=mix(vec3(dot(d4,vec3(.33))),d4,.18)*.8;d1=mix(d1,d4,grv);n1=mix(n1,n4,grv);a1=mix(a1,a4,grv);}
 if(pav>.01){vec2 q=vW.xz*.40;vec2 qx=gX.xz*.4,qy=gY.xz*.4;vec3 d5=textureGrad(tD,vec3(q,5.),qx,qy).rgb,n5=textureGrad(tN,vec3(q,5.),qx,qy).xyz*2.-1.,a5=textureGrad(tA,vec3(q,5.),qx,qy).rgb;d5=mix(vec3(dot(d5,vec3(.33))),d5,.5)*(.72+.35*nz);d1=mix(d1,d5,pav);n1=mix(n1,n5,pav);a1=mix(a1,a5,pav);}
 }
 d1=mix(d1,vec3(dot(d1,vec3(.33)))*vec3(.95,.98,1.04),.75*smoothstep(60.,130.,vW.y));
 float hgt=dot(d1,vec3(.33))*1.6+a1.r*.25;
 // snow: deep off the path, trodden thin on it, never on steep ground; the edge follows stones and ruts
 if(cov>-.05&&rk<.999)lay(vW.xz,gX.xz,gY.xz,0.,.28,d0,n0,a0);d0=mix(vec3(dot(d0,vec3(.33))),d0,.35);d0=mix(d0,vec3(.84,.87,.92),.35);
 float sn=smoothstep(-.05,.10,cov-hgt*.42)*step(.02,S);float packed=smoothstep(.75,.05,cov-hgt*.42)*(.35+.65*smoothstep(.05,.4,wear));
 d0*=mix(vec3(1.),vec3(.70,.665,.62),packed*.62);
 // dunes and wind ripples
 float e=max(.10,px*1.5);vec2 dg=vec2(0.);if(px<1.2&&cov>-.05&&rk<.999){float h0=dune(vW.xz),hx=dune(vW.xz+vec2(e,0.)),hz=dune(vW.xz+vec2(0.,e));dg=vec2(hx-h0,hz-h0)/e*smoothstep(1.2,.1,px)*1.15;}
 // footprints
 float tr=0.;vec2 tg=vec2(0.);if(uE[5].w>.5&&px<.12){vec2 tu=(vW.xz-uE[5].xy)/uE[5].z+.5;float ed=max(abs(tu.x-.5),abs(tu.y-.5));if(ed<.495){vec2 t=vec2(1.4/float(textureSize(tMap,0).x),0.);float w=smoothstep(.495,.44,ed)*smoothstep(.12,.05,px);tr=texture2D(tMap,tu).x*w;tg=vec2(texture2D(tMap,tu+t.xy).x-texture2D(tMap,tu-t.xy).x,texture2D(tMap,tu+t.yx).x-texture2D(tMap,tu-t.yx).x)*w;}}
 float shallow=smoothstep(.45,.0,cov-hgt*.42);sn*=1.-clamp(tr,0.,1.)*shallow*.85;
 vec3 ns=vec3(n0.xy*.75-dg*vec2(1.,-1.)+tg*vec2(1.,-1.)*1.5,1.);d0*=1.-clamp(tr,0.,1.)*vec3(.25,.23,.16);
 // wet earth and puddles in the ruts
 float wet=uE[3].y*(1.-sn);d1*=1.-.45*wet;float pud=smoothstep(.62,.74,1.-hgt*.9+(nz-.5)*.5+wear*.25)*uE[3].z*(1.-sn)*smoothstep(.96,.99,wn.y);
 vec3 dc=mix(d1,d0,sn),aa=mix(a1,vec3(1.,.72,0.),sn);vec3 nn=mix(n1*vec3(1.25,1.25,1.),ns,sn);
 // drifting snow crawls over the ground in thin ropes
 {float D=uE[3].w;if(D>.02){vec2 w=uE[1].xy;vec2 q=vec2(dot(vW.xz-uE[0].yz*1.05,w),dot(vW.xz,vec2(-w.y,w.x)));float r=eN(q*vec2(.22,1.25)+eN(q*.35)*1.6);float s=smoothstep(.60,.90,r)*D*smoothstep(.25,.75,eN((vW.xz-uE[0].yz*.6)*.035));dc=mix(dc,vec3(.80,.84,.90),s*.75*(1.-pud));}}
 nn=mix(nn,vec3(0.,0.,1.),pud);dc=mix(dc,dc*.45,pud);
 vec3 flatN=normalize(vec3(nn.x+wn.x*1.,abs(nn.z)*max(wn.y,.2),-nn.y+wn.z));
 if(rk>.001){vec3 bw=pow(abs(wn),vec3(5.));bw*=step(.02,bw/dot(bw,vec3(1.)));bw/=dot(bw,vec3(1.));vec3 dx=vec3(0.),nx=dx,ax=dx,dz=dx,nz2=dx,az=dx,dy=dx,ny=dx,ay=dx;if(bw.x>0.)lay(vW.zy,gX.zy,gY.zy,1.,.085,dx,nx,ax);if(bw.z>0.)lay(vW.xy,gX.xy,gY.xy,1.,.085,dz,nz2,az);if(bw.y>0.)lay(vW.xz,gX.xz,gY.xz,1.,.085,dy,ny,ay);
  vec3 rd=dx*bw.x+dz*bw.z+dy*bw.y,ra=ax*bw.x+az*bw.z+ay*bw.y;rd=mix(vec3(dot(rd,vec3(.33))),rd,.28)*vec3(.80,.86,.95);
  vec3 rn=wn+(vec3(0.,nx.y,nx.x)*bw.x+vec3(nz2.x,nz2.y,0.)*bw.z+vec3(ny.x,0.,-ny.y)*bw.y)*1.5;
  // crags: the same scan again at mountain scale, so distant faces keep ledges and gullies instead of flat facets
  {float fr=smoothstep(.25,2.5,px)*.9+.35;vec3 cx=textureGrad(tN,vec3(vW.zy*.0105,1.),gX.zy*.0105,gY.zy*.0105).xyz*2.-1.,cz=textureGrad(tN,vec3(vW.xy*.0105,1.),gX.xy*.0105,gY.xy*.0105).xyz*2.-1.,ex=textureGrad(tN,vec3(vW.zy*.0026+.3,1.),gX.zy*.0026,gY.zy*.0026).xyz*2.-1.,ez=textureGrad(tN,vec3(vW.xy*.0026+.3,1.),gX.xy*.0026,gY.xy*.0026).xyz*2.-1.;cx=cx*.7+ex*.9;cz=cz*.7+ez*.9;rn+=(vec3(0.,cx.y,cx.x)*bw.x+vec3(cz.x,cz.y,0.)*bw.z)*2.3*fr;rd*=.72+.5*textureGrad(tA,vec3(vW.xz*.004+vW.y*.006,1.),gX.xz*.004,gY.xz*.004).r;}
  rn=normalize(rn);float st=eN(vec2(vW.y*.09+eN(vW.xz*.02)*4.,vW.x*.004));rd*=.80+.4*st;rd*=1.-.35*uE[3].y;
  float ledge=smoothstep(.46,.62,rn.y+(nz-.5)*.45-(1.-S)*.35)*.94;rd=mix(rd,vec3(.80,.84,.90),ledge);
  dc=mix(dc,rd,rk);flatN=normalize(mix(flatN,rn,rk));aa=mix(aa,ra,rk);sn=mix(sn,ledge,rk);}
 float con=gm.r;dc*=mix(.55,1.,aa.r)*(1.-.50*con*con*(1.-.45*sn));diffuseColor.rgb=dc;gN=flatN;gR=clamp(mix(aa.g,.30,wet*.6),.35,1.);gR=mix(gR,.05,pud);
 // glitter: single crystals that catch the sun, faded out before they get smaller than a pixel
 gSp=0.;if(px<.03&&sn>.3){vec2 c=floor(vW.xz*110.);float r=eH(c);vec3 v=normalize(cameraPosition-vW);float a=fract(r*37.+dot(v,vec3(9.1,7.3,8.7)));gSp=step(.988,r)*smoothstep(.10,.0,abs(a-.5))*smoothstep(.03,.008,px)*sn;}`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=gR;').replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
    .replace('#include <opaque_fragment>','outgoingLight+=reflectedLight.directDiffuse*gSp*9.;\n#include <opaque_fragment>')};
  return m}
