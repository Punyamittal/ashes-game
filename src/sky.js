// Sky: photographed cloudscapes (Poly Haven CC0) that drift with the wind, blend between moods, grey over with the weather,
// and light the scene through a matching environment map. Night adds stars and a moon.
import * as THREE from 'three';
import {W,envU} from './weather.js';
// file, sun azimuth (u) and height in the photo (degrees), measured by tools/make-skies.mjs
const SKIES={day:['kloofendal_48d_partly_cloudy_puresky',.5951,47.9],dawn:['kloppenheim_06_puresky',.6094,6.9],dusk:['belfast_sunset_puresky',.6228,3.3],storm:['overcast_soil_puresky',.4755,60.9]};
const FS=`precision highp float;varying vec3 vD;uniform vec4 uE[8];uniform sampler2D tA,tB,tS;uniform vec4 pA,pB;uniform vec3 gA,gB,gS,sun,sunC,gnd,moon,haze;uniform float k,t,stars,cap,disc,over,bAz;
#define PI 3.14159265
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
// p = photo sun u, photo sun height, wanted sun azimuth u, wanted sun height (radians)
vec3 smp(sampler2D s,vec3 d,vec4 p){float e=asin(clamp(d.y,-1.,1.)),S=max(p.w,.01);e=e<0.?e*.3:(e<S?e*p.y/S:p.y+(e-S)*(PI*.5-p.y)/(PI*.5-S));vec2 u=vec2(atan(d.z,d.x)/(2.*PI)+.5-p.z+p.x,e/PI+.5);vec3 c=textureLod(s,vec2(fract(u.x),max(u.y,.503)),cap*3.).rgb;return c*c*12.;}
// two overlapping phases of the same photo slide along the wind, so clouds travel without a visible reset
vec3 flow(sampler2D s,vec3 d,vec4 p,float rate){float y=max(d.y,.0)+.12;vec2 w=uE[1].xy*.16;float a=fract(t*rate),b=fract(t*rate+.5);vec3 q=d/y;
 return mix(smp(s,normalize(vec3(q.x-w.x*(a-.5),q.y,q.z-w.y*(a-.5))),p),smp(s,normalize(vec3(q.x-w.x*(b-.5),q.y,q.z-w.y*(b-.5))),p),abs(a*2.-1.));}
void main(){vec3 d=normalize(vD);float up=max(d.y,0.);vec3 D=normalize(vec3(d.x,max(d.y,.001),d.z));
 vec3 c=k<1.?flow(tA,D,pA,.012)*gA:vec3(0.);if(k>0.)c=mix(c,flow(tB,D,pB,.012)*gB,k);
 float sd=max(dot(d,sun),0.);
 // low scud and overcast roll in with the weather
 if(over>.01){vec3 o=flow(tS,D,vec4(.4755,1.06,.4755,1.06),.03)*gS;vec2 q=D.xz/(up+.16)*1.6-uE[2].yz*3.;float n=n2(q)*.55+n2(q*2.1+3.)*.28+n2(q*4.7)*.17;float m=smoothstep(1.05-over*1.15,1.45-over*1.1,n+.35);o*=.72+.5*n;c=mix(c,o,m*min(1.,over*1.3));}
 if(stars>0.){float cl=clamp(dot(c,vec3(.4))/max(stars,.001)*.0+.0,0.,1.);vec3 p=d*190.,i=floor(p);float h=h3(i);vec3 f=fract(p)-.5;float s=step(.9975,h)*smoothstep(.32,.0,length(f))*(.35+.65*h3(i+7.))*(.75+.25*sin(t*(2.+h*900.)+h*4000.));
  float mw=n2(vec2(dot(d,vec3(.6,.3,-.74))*9.,atan(d.x,d.y)*3.))*exp(-pow(dot(d,normalize(vec3(.75,.25,.6)))*4.2,2.));
  float clr=(1.-over)*smoothstep(.02,.25,d.y)*(1.-cap);float cm=smoothstep(.25,.62,dot(c,vec3(.33))/max(gB.b,.0001)*.30);c+=stars*(vec3(.8,.88,1.)*s*1.6+vec3(.20,.24,.36)*mw*.10)*clr*(1.-cm);
  float md=dot(d,moon),r=.9997;if(md>.998){vec3 x=normalize(cross(moon,vec3(0,1,0)));vec2 u=vec2(dot(d-moon,x),dot(d-moon,cross(x,moon)))/.021;float q=dot(u,u);if(q<1.){float ma=.62+.38*smoothstep(.3,.62,n2(u*2.6+4.)*.6+n2(u*6.+2.)*.4);c=mix(c,vec3(1.25,1.3,1.4)*ma*stars*4.*(1.-over*.8),smoothstep(1.,.9,q));}}c+=stars*vec3(.35,.45,.7)*(pow(max(md,0.),900.)*.5+pow(max(md,0.),40.)*.07)*(1.-over*.6);}
 c+=sunC*(disc*smoothstep(.99985,.99993,sd)*18.+pow(sd,900.)*disc*1.2+pow(sd,24.)*.10)*(1.-over*.92)*(1.-cap);
 // lightning lights the cloud from inside
 if(uE[7].x>0.){float a=atan(d.z,d.x);float l=.5+.5*cos(a-bAz);float n=n2(D.xz/(up+.2)*3.+bAz*9.);c+=vec3(.55,.66,1.)*uE[7].x*pow(l,5.)*(.3+1.3*n*n)*(1.-up*.6)*1.6;}
 c=mix(c,haze,smoothstep(.16,-.02,d.y)*.35*(1.-cap*.5));
 if(d.y<0.&&cap>0.)c=mix(c,gnd,smoothstep(0.,-.12,d.y));
 gl_FragColor=vec4(max(c,0.),1.);}`;
export class Sky{
  constructor(scene,r,q){this.scene=scene;this.r=r;this.size=q=='low'?1024:q=='medium'?2048:4096;this.tex={};
    const v=(x=1,y=1,z=1)=>({value:new THREE.Vector3(x,y,z)}),u=this.u={uE:{value:envU},tA:{value:null},tB:{value:null},tS:{value:null},pA:{value:new THREE.Vector4()},pB:{value:new THREE.Vector4()},gA:v(),gB:v(),gS:v(),sun:v(),sunC:v(),gnd:v(),moon:v(-.4,.6,.35),haze:v(),k:{value:1},t:{value:0},stars:{value:0},cap:{value:0},disc:{value:0},over:{value:0},bAz:{value:0}};u.moon.value.normalize();
    const VS=`varying vec3 vD;void main(){vD=mat3(modelMatrix)*position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*vD,1.);gl_Position=p.xyww;}`;
    this.m=new THREE.ShaderMaterial({uniforms:u,vertexShader:VS,fragmentShader:FS,side:THREE.BackSide,depthWrite:false,depthFunc:THREE.LessEqualDepth});this.dome=new THREE.Mesh(new THREE.BoxGeometry(2,2,2),this.m);this.dome.frustumCulled=false;this.dome.renderOrder=900;scene.add(this.dome);
    this.capS=new THREE.Scene();const d=new THREE.Mesh(this.dome.geometry,this.m);d.frustumCulled=false;this.capS.add(d);this.pm=new THREE.PMREMGenerator(r);this.age=99;this.sig=0}
  async load(){await Promise.all(Object.entries(SKIES).map(async([k,[f]])=>{const im=await createImageBitmap(await(await fetch(`/sky/${f}.jpg`)).blob(),{imageOrientation:'flipY',colorSpaceConversion:'none',resizeWidth:this.size,resizeHeight:this.size/2,resizeQuality:'high'});const t=new THREE.Texture(im);t.flipY=false;t.wrapS=THREE.RepeatWrapping;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.needsUpdate=true;this.tex[k]=t}));this.u.tS.value=this.tex.storm}
  place(M,p){const [,su,se]=SKIES[M.sky],az=Math.atan2(M.sun[2],M.sun[0])/(2*Math.PI)+.5,el=Math.asin(M.sun[1]/Math.hypot(...M.sun));p.set(su,se*Math.PI/180,az,M.sky=='storm'?se*Math.PI/180:Math.min(el,M.skyH??.30+Math.max(0,el-.5)))}
  // start blending towards a mood; World drives k
  mood(M,instant){const u=this.u;if(this.cur&&!instant){u.tA.value=u.tB.value;u.pA.value.copy(u.pB.value);u.gA.value.copy(u.gB.value)}u.tB.value=this.tex[M.sky];this.place(M,u.pB.value);u.gB.value.set(...M.skyG);if(!this.cur||instant){u.tA.value=u.tB.value;u.pA.value.copy(u.pB.value);u.gA.value.copy(u.gB.value)}this.cur=M;u.k.value=instant?1:0;if(instant)this.age=99}
  update(dt,st){const u=this.u;u.t.value=W.t;u.over.value=st.over;u.gS.value.set(...st.overG);u.sun.value.copy(st.sunDir);u.sunC.value.set(st.sunC.r,st.sunC.g,st.sunC.b);u.disc.value=st.disc;u.stars.value=st.stars;u.haze.value.set(st.haze.r,st.haze.g,st.haze.b);u.gnd.value.set(...st.gnd);if(W.bolt)u.bAz.value=W.boltAz;
    // refresh the light probe when the sky has changed enough to matter
    this.age+=dt;const sig=u.k.value*3+st.over*4+st.gnd[1]*2;if(this.age>90||(this.age>.7&&Math.abs(sig-this.sig)>.06)){this.age=0;this.sig=sig;u.cap.value=1;const f=envU[28];envU[28]=0;const rt=this.pm.fromScene(this.capS,0,.1,10);envU[28]=f;u.cap.value=0;this.scene.environment=rt.texture;this.old?.dispose();this.old=rt}}
}
