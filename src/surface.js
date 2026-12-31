// Shared look for every solid thing in the world: settled snow that grows and melts, wet stone, worn edges, grime near the ground, broken-up tiling.
import * as THREE from 'three';
import {envU,envTex,WIND} from './weather.js';
export const PARS=`varying vec3 vSW,vSN;varying vec4 vE;varying vec2 vO;uniform sampler2D hMap,tMap;
float gY(vec2 p){return texture2D(hMap,((p+vec2(320.,500.))*.5+.5)/vec2(321.,471.)).x;}
`;
// snow: how readily snow settles; wet: 0..1; edge: chipped bevels on building faces; ground: grime and drifted snow at the foot; macro: large-scale colour breakup;
// round: centre of a boulder; snow then follows its overall shape, not every bump
// desat/tint recolour the photo texture; wind: {k,flut} bends rooted plants; cloth: animated hanging fabric; cap: snow blanket geometry
// near: things that may stand between the camera and the player (branches, tents) dissolve close to the lens and along the line of sight.
// x: fully solid from this depth on, y: depth of the player, 0 in cutscenes
export const camFade={value:new THREE.Vector2(1,0)};
export function surface(m,o={}){if(m.userData.surf)return m;const {snow=1,wet=1,edge=0,ground=0,macro=.35,desat=0,tint=null,wind=null,cloth=0,cap=0,sharp=1,trail=0,round=null,near=0}=o;m.userData.surf=1;m.userData.snow=1;const old=m.onBeforeCompile;
  const vs=s=>{s.uniforms.uE={value:envU};s.uniforms.hMap=envTex.height;s.uniforms.tMap=envTex.trail;
    s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
uniform vec4 uE[8];varying vec3 vSW,vSN;varying vec4 vE;varying vec2 vO;attribute vec4 aE;attribute vec2 aO;${cloth||cap?'attribute vec4 aX;':''}
float eH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float eN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(eH(i),eH(i+vec2(1,0)),f.x),mix(eH(i+vec2(0,1)),eH(i+vec2(1,1)),f.x),f.y);}
${wind?WIND:''}`).replace('#include <begin_vertex>',`#include <begin_vertex>
mat4 sM=modelMatrix;
#ifdef USE_INSTANCING
sM=modelMatrix*instanceMatrix;
#endif
${wind?`{vec3 r=sM[3].xyz;float s2=dot(sM[1].xyz,sM[1].xyz);float h=transformed.y*sqrt(s2);vec3 off=eWind(r,h,${wind.k.toFixed(5)},${wind.flut?`${wind.flut.toFixed(3)}*aO.x`:'0.'},(sM*vec4(position,0.)).xyz+r);transformed+=(transpose(mat3(sM))*off)/s2;}`:''}
${cloth?`{float g=.35+uE[1].z;float w=min(uE[0].w,14.);float t=aX.x*aX.x*.35+aX.x*.65;float ph=uE[0].x*(2.2+w*.22)+aX.z*6.283;vec3 wd=vec3(uE[1].x,0.,uE[1].y);float f=dot(wd,normal);
 float a=t*aX.w*(.05+.045*w*g);transformed+=normal*(f*t*aX.w*w*.055*g+a*(sin(ph-aX.x*5.+aX.y*2.)*.55+sin(ph*1.7-aX.x*8.+aX.y*4.)*.28));transformed.y+=t*abs(f)*aX.w*w*.018*g;}`:''}
${cap?`{float am=smoothstep(.12,.98,uE[3].x+(eN(position.xz*.35)-.5)*.35);transformed-=aX.xyz*(aX.w+.14)*(1.-am);}`:''}`).replace('#include <project_vertex>',`#include <project_vertex>
vSW=(sM*vec4(transformed,1.)).xyz;vE=aE;vO=aO;`)};
  m.onBeforeCompile=(s,r)=>{old?.call(m,s,r);vs(s);if(near)s.uniforms.uN=camFade;
    s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\n{mat4 q=modelMatrix;\n#ifdef USE_INSTANCING\nq=modelMatrix*instanceMatrix;\n#endif\nvSN=normalize(mat3(q)*objectNormal);'+(round?`vSN=normalize(vSN*.45+normalize(mat3(q)*(position-vec3(${round.map(v=>v.toFixed(4)).join()}))));`:'')+'}');
    s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_pars_fragment>','#include <clipping_planes_pars_fragment>\n'+(near?'uniform vec2 uN;\n':'')+PARS)
    .replace('#include <color_fragment>',`#include <color_fragment>
${near?`{float z=vViewPosition.z,a=smoothstep(uN.x*.78,uN.x,z);if(uN.y>0.)a=min(a,max(smoothstep(.27,.38,length(vViewPosition.xy)/max(z,.01)),smoothstep(uN.y-.7,uN.y-.1,z)));if(a<.996&&a<=fract(52.9829*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584)))))discard;}`:''}
 vec3 sw=vSW,sn=normalize(vSN)*(gl_FrontFacing?1.:-1.);float px=length(fwidth(sw));vec2 tp=abs(sn.y)>.6?sw.xz:vec2(sw.x+sw.z*.93,sw.y);float n1=eN(tp*1.1),n2=eN(tp*4.7);float bev=0.;vec3 tilt=vec3(0.);
 ${desat||tint?`diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.33))),${desat.toFixed(2)})*vec3(${(tint||[1,1,1]).map(x=>x.toFixed(3)).join()});`:''}
 ${macro?`{float a=eN(sw.xz*.23+sw.y*.31),b=eN(vec2(sw.x+sw.z,sw.y*.18)*2.3);diffuseColor.rgb*=1.+(a-.5)*${macro.toFixed(2)}+(b-.5)*${(macro*.45).toFixed(2)};}`:''}
 diffuseColor.rgb*=1.+vO.y;
 ${wind?'':'float eo=clamp(vO.x,0.,1.);diffuseColor.rgb*=mix(1.,.42,eo);'}
 ${edge?`if(vE.z>0.){vec2 d=vE.zw-abs(vE.xy);float w=(.012+.055*n2*n2)*${edge.toFixed(2)};float mm=min(d.x,d.y);if(px<w*1.5){bev=(1.-smoothstep(0.,w,mm))*(1.-smoothstep(w*.6,w*1.5,px));
  vec3 Px=dFdx(-vViewPosition),Py=dFdy(-vViewPosition);vec2 a=dFdx(vE.xy),b=dFdy(vE.xy);float det=a.x*b.y-a.y*b.x;if(abs(det)>1e-12){vec3 Tu=(b.y*Px-a.y*Py)/det,Tv=(a.x*Py-b.x*Px)/det;tilt=(d.x<d.y?normalize(Tu)*sign(vE.x):normalize(Tv)*sign(vE.y))*bev;}
  diffuseColor.rgb*=1.+bev*(.55*n1-.08);}}`:''}
 ${ground?`{float h=sw.y-gY(sw.xz);float g=(1.-smoothstep(.0,.9+n1*.7,h))*(1.-sn.y);diffuseColor.rgb*=mix(vec3(1.),vec3(.52,.50,.47),g*.85);}`:''}`)
    .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
 float lum0=dot(diffuseColor.rgb,vec3(.33));float sk=0.;
 ${wet?`{float w=uE[3].y*${wet.toFixed(2)}*(.55+.45*sn.y);diffuseColor.rgb*=1.-.42*w;roughnessFactor=mix(roughnessFactor,.16+.25*n2,w*.8);}`:''}
 ${snow?`{float lee=dot(sn.xz,-uE[1].xy)*.10;float up=sn.y+(n1*.6+n2*.4-.5)*.5+lee+(lum0-.22)*.25;float lo=mix(1.05,.36,clamp(uE[3].x*${snow.toFixed(2)},0.,1.));
  sk=smoothstep(lo,lo+.10*${sharp.toFixed(1)}+.02,up)*step(.02,uE[3].x)*(1.-clamp(vO.x*${wind?0:1}.,0.,1.)*.85);
  ${ground?'{float h=sw.y-gY(sw.xz);sk=max(sk,(1.-smoothstep(.02,.10+.30*n1*n1+.12*n2,h))*smoothstep(.35,.7,uE[3].x));}':''}
  // wind-driven rime clings to the weather side
  sk=max(sk,smoothstep(.62,.95,n2*.35+n1*.35+eN(tp*17.)*.3+dot(sn.xz,-uE[1].xy)*.25)*.35*smoothstep(.7,1.1,uE[3].x)*${wind||round?'0.':'1.'});
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.84,.90)*(.94+.1*n2),sk);roughnessFactor=mix(roughnessFactor,.82,sk);}`:''}
 ${trail?`vec2 tg=vec2(0.);if(uE[5].w>.5&&sn.y>.8&&px<.12){vec2 tu=(sw.xz-uE[5].xy)/uE[5].z+.5;float ed=max(abs(tu.x-.5),abs(tu.y-.5));if(ed<.495){vec2 t=vec2(1.4/float(textureSize(tMap,0).x),0.);float w=smoothstep(.495,.44,ed)*smoothstep(.12,.05,px)*sk;float tr=texture2D(tMap,tu).x*w;tg=vec2(texture2D(tMap,tu+t.xy).x-texture2D(tMap,tu-t.xy).x,texture2D(tMap,tu+t.yx).x-texture2D(tMap,tu-t.yx).x)*w;diffuseColor.rgb*=1.-clamp(tr,0.,1.)*vec3(.25,.23,.16);}}`:''}`)
    .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=1.-sk;')
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 ${snow?'normal=normalize(mix(normal,nonPerturbedNormal,sk*.75));':''}${trail?'normal=normalize(normal+(viewMatrix*vec4(tg.x,0.,tg.y,0.)).xyz*1.5);':''}${edge?'if(bev>0.)normal=normalize(normal+tilt*(1.-sk*.5)*1.3);':''}`)};
  const id='sf'+JSON.stringify(o)+m.type+(old?old.toString().length:0);m.customProgramCacheKey=()=>id;
  if(wind||cloth||cap){const d=m.userData.depth=new THREE.MeshDepthMaterial({map:m.map,alphaTest:m.alphaTest,side:THREE.DoubleSide});d.onBeforeCompile=vs;d.customProgramCacheKey=()=>'d'+id}
  return m}
// Plain meshes that need no weathering options still go through here for backwards compatibility with materials.js users
export const snowify=(m,amt=1)=>surface(m,{snow:amt,ground:0});
