// Render pipeline: HDR scene (MSAA) -> half-res AO + shadowed volumetric fog -> composite (contact shadow, aerial haze) -> bloom -> DOF, tone map, grade.
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ENV,envU,envTex} from './weather.js';
const VS='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const COMMON=`precision highp float;varying vec2 vUv;uniform sampler2D tC,tDep;uniform mat4 iP,iV,P;uniform vec3 camP,sun,sunC,fogC;uniform float fogD,fogH,fogY,ao;uniform vec2 res;
vec3 vp(vec2 u){vec4 p=iP*vec4(vec3(u,texture2D(tDep,u).x)*2.-1.,1.);return p.xyz/p.w;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;
const RANGE=150; // metres of ray-marched fog; analytic haze takes over beyond
class ScenePass extends Pass{
  constructor(scene,cam,rt,q){super();this.scene=scene;this.cam=cam;this.rt=rt;this.steps=q.vol;const v=x=>({value:x});
    const u={tC:v(rt.texture),tDep:v(rt.depthTexture),iP:v(new THREE.Matrix4()),iV:v(new THREE.Matrix4()),P:v(new THREE.Matrix4()),camP:v(new THREE.Vector3()),sun:v(new THREE.Vector3()),sunC:v(new THREE.Color()),fogC:v(new THREE.Color()),fogD:v(.002),fogH:v(.02),fogY:v(40),ao:v(1),res:v(new THREE.Vector2()),uE:v(envU),shaft:v(1),
      S0:v(null),S1:v(null),M0:v(new THREE.Matrix4()),M1:v(new THREE.Matrix4()),hMap:envTex.height,tH:v(null),hres:v(new THREE.Vector2()),contact:v(q.contact?1:0),mist:v(1),frame:v(0),snowC:v(new THREE.Color())};
    const mk=(fs,ex={})=>new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:u,vertexShader:VS,fragmentShader:fs,...ex});
    // ---- half resolution: rgb = scattered light, a = transmittance; second target = AO
    if(this.steps||q.ao)this.half=mk(`#define STEPS ${this.steps||1}
${COMMON}${ENV}layout(location=1) out highp vec4 oA;uniform highp sampler2DShadow S0,S1;uniform mat4 M0,M1;uniform sampler2D hMap;uniform float shaft,mist,frame;
float lit(vec3 w){float v=1.;vec4 a=M0*vec4(w,1.),b=M1*vec4(w,1.);vec2 e=abs(a.xy-.5),f=abs(b.xy-.5);if(max(e.x,e.y)<.48&&a.z<1.)v=textureLod(S0,vec3(a.xy,a.z-.0006),0.);else if(max(f.x,f.y)<.49&&b.z<1.)v=textureLod(S1,vec3(b.xy,b.z-.002),0.);return v;}
void main(){vec2 U=(floor(vUv*res+.25)+.5)/res;vec3 p=vp(U);float dp=texture2D(tDep,U).x;vec3 wd=normalize((iV*vec4(normalize(p),0.)).xyz);float a0=ign(floor(gl_FragCoord.xy));
 float o=1.;
 ${q.ao?`if(dp<1.&&ao>0.){vec2 e=1./res;vec3 r=vp(U+vec2(e.x,0.))-p,l=p-vp(U-vec2(e.x,0.)),t=vp(U+vec2(0.,e.y))-p,b=p-vp(U-vec2(0.,e.y));vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
  float R=clamp(-p.z*.05,.30,2.2),s=0.;float pr=min(R*P[1][1]*.5/-p.z,.12);
  for(int i=0;i<14;i++){float f=(float(i)+.5)/14.,a=a0*6.283+float(i)*2.39996;vec2 q=(floor((vUv+vec2(cos(a)*res.y/res.x,sin(a))*pr*sqrt(f))*res)+.5)/res;vec3 v=vp(q)-p;float d=length(v);s+=max(0.,dot(v,n)/(d+.001)-.10)*smoothstep(R*1.6,R*.3,d);}
  o=clamp(1.-s/14.*2.5*ao,0.,1.);}`:''}
 vec3 L=vec3(0.);float T=1.;
 ${this.steps?`float dist=dp<1.?length(p):4200.,end=min(dist,${RANGE}.);float sd=dot(wd,sun);float ph=.24+.76*pow(max(sd,0.),5.)*1.6+2.2*pow(max(sd,0.),40.);
 float prev=0.;for(int i=0;i<STEPS;i++){float f=(float(i)+a0)/float(STEPS);float t1=end*f*f*.75+end*f*.25;float dt=t1-prev;if(i==0)dt=t1;prev=t1;vec3 w=camP+wd*t1;
  vec2 hu=((w.xz+vec2(320.,500.))*.5+.5)/vec2(321.,471.);float g=texture2D(hMap,hu).x,h=max(w.y-g,0.);
  float n=eN(w.xz*.045-uE[0].yz*.045+w.y*.05)*.65+eN(w.xz*.13-uE[0].yz*.10+w.y*.11)*.35;
  float s=fogD*(.55+.45*exp(-max(w.y-fogY,-20.)*fogH))+fogD*mist*(2.6*exp(-h*.22)+.9*exp(-h*.05))*smoothstep(.25,.85,n)*uE[7].w;
  s+=uE[3].w*.011*exp(-h*1.6)*smoothstep(.45,.9,n)*1.3;
  float vis=lit(w)*(uE[2].x>.01?eCloud(w):1.);vec3 src=fogC*(.62+.38*(1.-exp(-h*.15)))+sunC*vis*ph*shaft+vec3(.5,.62,1.)*uE[7].x*.35;
  float tr=exp(-s*max(dt,0.));L+=src*T*(1.-tr);T*=tr;}`:''}
 gl_FragColor=vec4(L,T);oA=vec4(o,0.,0.,1.);}`,{glslVersion:THREE.GLSL3});
    if(this.half){this.half.fragmentShader=this.half.fragmentShader.replace(/gl_FragColor/g,'oC').replace(/varying/g,'in').replace(/texture2D/g,'texture').replace('layout(location=1)','layout(location=0) out highp vec4 oC;\nlayout(location=1)');this.half.vertexShader=VS.replace('varying','out');
      this.hrt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,count:2,depthBuffer:false})}
    u.tH.value=this.hrt?.textures[0]||null;u.tA={value:this.hrt?.textures[1]||null};
    this.m=mk(`${COMMON}${ENV}uniform sampler2D tH,tA;uniform vec2 hres;uniform float contact;
void main(){vec3 c=texture2D(tC,vUv).rgb;float dp=texture2D(tDep,vUv).x;vec3 p=vp(vUv);vec3 wd=normalize((iV*vec4(normalize(p),0.)).xyz);
 float dist=dp<1.?length(p):4200.;float sd=max(dot(wd,sun),0.);float o=1.;vec4 V=vec4(0.,0.,0.,1.);
 ${this.half?`{vec2 h=1./hres;float W=0.;V=vec4(0.);o=0.;vec2 b=(floor(vUv*hres-.5)+.5)*h;for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 q=b+vec2(x,y)*h;float z=-vp(q).z;float w=1./(.02+abs(z+p.z)/max(-p.z,.1)*4.)*(x==0||x==1?1.:.6)*(y==0||y==1?1.:.6);V+=texture2D(tH,q)*w;o+=texture2D(tA,q).x*w;W+=w;}V/=W;o/=W;}`:''}
 if(dp<1.){float lum=dot(c,vec3(.33));c*=mix(o*mix(vec3(.94,.97,1.06),vec3(1.),o),vec3(1.),smoothstep(1.2,4.,lum));
  if(contact>0.&&dist<45.){vec3 s=normalize((vec4(sun,0.)*iV).xyz);float L=.10+dist*.022,occ=0.,j=ign(gl_FragCoord.xy+17.);for(int i=0;i<8;i++){vec3 q=p+s*L*(float(i)+j+.35)/8.;vec4 k=P*vec4(q,1.);vec2 u=k.xy/k.w*.5+.5;float z=vp(u).z,dz=z-q.z;if(dz>.012+dist*.0016&&dz<L*.9)occ=max(occ,1.-float(i)/9.);}c*=1.-occ*.42*uE[4].w*smoothstep(45.,25.,dist);}}
 // aerial haze past the marched range (or everywhere when the march is off)
 float d2=max(dist-${this.steps?RANGE:0}.,0.);float y0=camP.y+wd.y*(dist-d2),hy=wd.y*d2,k=abs(hy)<.01?1.:(1.-exp(-hy*fogH))/(hy*fogH);float od=fogD*d2*.62+fogD*1.6*exp(-max(y0-fogY,-20.)*fogH)*d2*max(k,0.)*.35;
 vec3 T=exp(-od*vec3(.86,1.,1.18));float sk=1.;if(dp>=1.)sk=.92*smoothstep(.36,-.02,wd.y);T=mix(vec3(1.),T,sk);
 vec3 fc=fogC*(1.+.25*sd)+sunC*(pow(sd,6.)*.30+pow(sd,60.)*.5);
 c=c*T+fc*(1.-T);c=c*V.a+V.rgb;float bad=c.x+c.y+c.z;if(isnan(bad)||isinf(bad))c=vec3(0.);/* one broken pixel would spread over the screen through the bloom */gl_FragColor=vec4(clamp(c,vec3(0.),vec3(60.)),1.);}`);
    this.q=new FullScreenQuad(this.m);if(this.half)this.hq=new FullScreenQuad(this.half)}
  setSize(w,h){this.rt.setSize(w,h);this.m.uniforms.res.value.set(w,h);const a=Math.ceil(w/2),b=Math.ceil(h/2);this.hrt?.setSize(a,b);this.m.uniforms.hres.value.set(a,b)}
  render(r,w){const u=this.m.uniforms,c=this.cam;r.setRenderTarget(this.rt);r.clear();r.render(this.scene,c);this.info={calls:r.info.render.calls,tris:r.info.render.triangles};u.iP.value.copy(c.projectionMatrixInverse);u.P.value.copy(c.projectionMatrix);u.iV.value.copy(c.matrixWorld);u.camP.value.setFromMatrixPosition(c.matrixWorld);
    if(this.half&&this.near?.shadow.map){u.S0.value=this.near.shadow.map.depthTexture;u.S1.value=(this.far?.shadow.map||this.near.shadow.map).depthTexture;u.M0.value.copy(this.near.shadow.matrix);u.M1.value.copy((this.far?.shadow.map?this.far:this.near).shadow.matrix);r.setRenderTarget(this.hrt);this.hq.render(r)}
    r.setRenderTarget(this.renderToScreen?null:w);this.q.render(r)}
}
class FinalPass extends Pass{
  constructor(rt){super();this.m=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{tC:{value:null},tDep:{value:rt.depthTexture},near:{value:.1},far:{value:6000},focus:{value:5},dof:{value:0},exp:{value:1},tint:{value:new THREE.Color(1,1,1)},sat:{value:1.05},con:{value:1.03},vig:{value:.30},hurt:{value:0},fade:{value:0},fadeC:{value:new THREE.Color(0,0,0)},time:{value:0},res:{value:new THREE.Vector2()}},vertexShader:VS,
  fragmentShader:`precision highp float;varying vec2 vUv;uniform sampler2D tC,tDep;uniform float near,far,focus,dof,exp,sat,con,vig,hurt,fade,time;uniform vec3 tint,fadeC;uniform vec2 res;
float lin(vec2 u){float z=texture2D(tDep,u).x*2.-1.;return 2.*near*far/(far+near-z*(far-near));}
float coc(float d){return clamp(abs(1./focus-1./d)*focus*1.1-.06,0.,1.)*dof;}
// film curve: ACES shoulder, softer toe so shadows keep detail, and highlights drift to white
vec3 aces(vec3 c){c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
void main(){vec3 c=texture2D(tC,vUv).rgb;
 if(dof>0.){float d=lin(vUv),m=coc(d);vec3 s=c;float w=1.;float a0=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.28;for(int i=0;i<36;i++){float f=sqrt((float(i)+.5)/36.),a=a0+float(i)*2.39996;vec2 u=vUv+vec2(cos(a)*res.y/res.x,sin(a))*f*.016*max(m,.0);float k=coc(lin(u));float ww=smoothstep(f-.25,f+.05,k/(max(m,.001))+.0);s+=min(texture2D(tC,u).rgb,vec3(2.2))*ww;w+=ww;}if(m>.02)c=s/w;}
 c*=exp*tint;c+=.0035*tint*(1.-smoothstep(0.,.06,dot(c,vec3(.33))));c=aces(c*1.65);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,sat);c=(c-.5)*con+.5;
 // split tone: cool shadows, faintly warm highlights
 c*=mix(vec3(.965,1.,1.05),vec3(1.012,1.,.982),smoothstep(.0,.75,l));
 vec2 q=vUv-.5;float v=dot(q,q);c*=1.-v*vig*1.6;c=mix(c,vec3(.45,.02,.0),hurt*smoothstep(.08,.5,v));float gr=fract(sin(dot(gl_FragCoord.xy+time*61.,vec2(12.98,78.23)))*43758.5)-.5;c+=gr*.022*(1.-l*.6);
 gl_FragColor=vec4(fade>=1.?fadeC:mix(c,fadeC,fade),1.);}`});this.q=new FullScreenQuad(this.m)}
  setSize(w,h){this.m.uniforms.res.value.set(w,h)}
  render(r,w,rd){this.m.uniforms.tC.value=rd.texture;r.setRenderTarget(this.renderToScreen?null:w);this.q.render(r)}
}
// lod: tree swap distance; vol: fog march steps (0 = off); far: wide shadow map size; grass: tufts; precip: flakes; lights: how many fires light the scene at once
export const QUALITY={low:{name:'low',lod:50,pr:.7,msaa:0,shadow:1024,ao:0,vol:0,contact:0,far:0,grass:0,precip:2500,trail:0,lights:3},medium:{name:'medium',lod:50,pr:.85,msaa:2,shadow:1536,ao:1,vol:8,contact:0,far:1024,grass:6000,precip:5000,trail:512,lights:4},high:{name:'high',lod:78,pr:1.15,msaa:4,shadow:3072,ao:1,vol:20,contact:1,far:2048,grass:26000,precip:11000,trail:1024,lights:6}};
export class Renderer{
  constructor(scene,cam,quality){const q=this.q=QUALITY[quality]||QUALITY.high,r=this.r=new THREE.WebGLRenderer({powerPreference:'high-performance',antialias:false});r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFShadowMap;r.toneMapping=THREE.NoToneMapping;r.outputColorSpace=THREE.LinearSRGBColorSpace;r.info.autoReset=true;document.getElementById('view').append(r.domElement);
    const rt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:q.msaa});rt.depthTexture=new THREE.DepthTexture(4,4,THREE.UnsignedIntType);
    this.scenePass=new ScenePass(scene,cam,rt,q);this.scenePass.m.uniforms.ao.value=q.ao;this.bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.22,.6,1.7);this.final=new FinalPass(rt);
    const c=this.c=new EffectComposer(r,new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType}));c.addPass(this.scenePass);c.addPass(this.bloom);c.addPass(this.final);this.cam=cam;Renderer.it=this;
    const f=()=>{r.setPixelRatio(Math.min(devicePixelRatio,1.5)*Math.min(1,q.pr));r.setSize(innerWidth,innerHeight);c.setPixelRatio(r.getPixelRatio());c.setSize(innerWidth,innerHeight);cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix()};addEventListener('resize',f);f()}
  // every full-screen shader, built side by side in the driver
  compile(){const S=new THREE.Scene(),g=new THREE.PlaneGeometry(2,2),b=this.bloom;for(const m of[this.scenePass.m,this.scenePass.half,this.final.m,b.materialHighPassFilter,b.compositeMaterial,b.blendMaterial,...(b.separableBlurMaterials||[])])if(m)S.add(new THREE.Mesh(g,m));return this.r.compileAsync(S,new THREE.OrthographicCamera(-1,1,1,-1,0,1))}
  render(dt){const u=this.final.m.uniforms;u.near.value=this.cam.near;u.far.value=this.cam.far;u.time.value=(u.time.value+dt)%100;this.c.render(dt)}
}
