// The mountain river and the frozen tarn it feeds. The bed is cut in terrain.js (RIVER, TARN); this draws the moving surface on top.
import * as THREE from 'three';
import {RIVER,TARN} from './terrain.js';
import {envTex} from './weather.js';
export class Water{
  constructor(scene){const P=[],N=[],U=[],G=[],D=[],ix=[],C=12;let s=0;
    RIVER.forEach((r,i)=>{const a=RIVER[Math.max(0,i-1)],b=RIVER[Math.min(RIVER.length-1,i+1)],l=Math.hypot(b.x-a.x,b.z-a.z)||1,tx=(b.x-a.x)/l,tz=(b.z-a.z)/l;if(i)s+=Math.hypot(r.x-RIVER[i-1].x,r.z-RIVER[i-1].z);const st=Math.max(0,(a.y-b.y)/l),sp=Math.min(4.5,.75+st*4.5),W=r.w+2.4;
      for(let j=0;j<=C;j++){const t=(j/C*2-1)*W;P.push(r.x-tz*t,r.y,r.z+tx*t);N.push(0,1,0);U.push(s,t);G.push(sp,r.w,st,0);D.push(tx,tz)}if(i)for(let j=0;j<C;j++){const q=(i-1)*(C+1)+j,k=q+C+1;ix.push(q,q+1,k,k,q+1,k+1)}});
    // tarn: a disc of ice, a little uneven at the rim where the ground cuts it off
    const o=P.length/3,R=TARN.r+3;P.push(TARN.x,TARN.y,TARN.z);N.push(0,1,0);U.push(0,0);G.push(.1,TARN.r,0,1);D.push(1,0);for(let i=0;i<=40;i++){const a=i/40*6.28319;P.push(TARN.x+Math.sin(a)*R,TARN.y,TARN.z+Math.cos(a)*R);N.push(0,1,0);U.push(Math.sin(a)*R,Math.cos(a)*R);G.push(.1,TARN.r,0,1);D.push(1,0);if(i)ix.push(o,o+i,o+i+1)}
    const g=new THREE.BufferGeometry(),f=(n,a,k)=>g.setAttribute(n,new THREE.Float32BufferAttribute(a,k));f('position',P,3);f('normal',N,3);f('uv',U,2);f('aG',G,4);f('aD',D,2);g.setIndex(ix);
    const m=this.m=new THREE.MeshStandardMaterial({roughness:.1,transparent:true,side:2});m.onBeforeCompile=s=>{s.uniforms.hMap=envTex.height;
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aG;attribute vec2 aD;varying vec4 vG;varying vec2 vD2,vQ;varying vec3 vR;').replace('#include <begin_vertex>','#include <begin_vertex>\nvG=aG;vD2=aD;vQ=uv;vR=position;');
      s.fragmentShader=s.fragmentShader.replace('#include <clipping_planes_pars_fragment>',`#include <clipping_planes_pars_fragment>
varying vec4 vG;varying vec2 vD2,vQ;varying vec3 vR;uniform sampler2D hMap;
float wv(vec2 p){return eN(p*vec2(.9,1.9))*.55+eN(p*vec2(2.3,4.1)+7.)*.30+eN(p*vec2(6.1,8.3)+3.)*.15;}
// two copies of the pattern slide downstream and take turns, so the surface flows for ever without stretching
float fl(vec2 p,float v,float a,float b,float k){return mix(wv(p-vec2(v*a*2.6,0.)),wv(p-vec2(v*b*2.6,0.)+vec2(31.,17.)),k);}`)
      .replace('#include <map_fragment>',`float T=uE[0].x,sp=vG.x,hw=vG.y;vec2 q=vQ;float a=fract(T*.38),b=fract(a+.5),k=abs(a*2.-1.);float px=length(fwidth(vR));
 vec2 hu=((vR.xz+vec2(320.,500.))*.5+.5)/vec2(321.,471.);float dep=max(0.,vR.y-texture2D(hMap,hu).x);
 float e=max(.05,px),h0=fl(q,sp,a,b,k),hs=fl(q+vec2(e,0.),sp,a,b,k),ht=fl(q+vec2(0.,e),sp,a,b,k);vec2 gr=vec2(hs-h0,ht-h0)/e;float rough=smoothstep(.05,.7,vG.z);
 float amp=(.10+.10*smoothstep(.6,.2,dep)+.45*rough)*(1.-.75*smoothstep(.05,.8,px));
 // stones under the surface throw standing waves and foam
 float stone=eN(vR.xz*1.15+5.);float broken=smoothstep(.56,.80,h0+(stone-.5)*.35+rough*.55);float shallow=smoothstep(.62,.12,dep);
 // foam is torn into fine threads that slide with the current; on a fall it hangs in long strands
 float th=mix(fl(q*vec2(1.5,3.2)+11.,sp*1.5,a,b,k),eN(vec2(q.x*1.1-T*3.2,q.y*7.))*.6+eN(vec2(q.x*2.3-T*5.,q.y*19.))*.4,rough);float lace=smoothstep(.50,.66,th);
 float foam=clamp(lace*(broken*(.06+.80*shallow*smoothstep(.50,.72,stone))+smoothstep(.10,.02,dep)*.45)+rough*(.30+.65*lace),0.,1.);foam*=.7+.3*eN(vR.xz*11.);
 // shelf ice along the banks, whole sheet on the tarn
 float n1=eN(vR.xz*.55),n2=eN(vR.xz*2.3);float edge=abs(q.y)-(hw-1.3-2.0*n1-.5*n2);float ice=smoothstep(-.05,.10,edge)*(1.-rough*.8)*step(.02,uE[3].x);ice=max(ice,vG.w);float rim=smoothstep(-.35,-.04,edge)*(1.-ice)*(1.-vG.w);
 float cr=abs(eN(vR.xz*.42+n2*.25)-.5),cr2=abs(eN(vR.xz*1.3+9.)-.5);float crack=(1.-smoothstep(.0,.014+px*.1,cr))*.8+(1.-smoothstep(.0,.012+px*.1,cr2))*.35;float drift=smoothstep(.42,.66,eN(vR.xz*.11+uE[1].xy*2.)*.6+n1*.4+(uE[3].x-.8)*.4);
 vec3 wc=mix(vec3(.050,.135,.140),vec3(.012,.060,.078),smoothstep(.15,1.1,dep));wc=mix(wc,vec3(.70,.76,.80),foam);wc+=vec3(.05,.07,.07)*rim;
 vec3 ic=mix(vec3(.16,.27,.33),vec3(.55,.68,.75),crack*.8+n2*.18);ic=mix(ic,vec3(.80,.84,.90),max(drift,(1.-vG.w)*.55));
 diffuseColor.rgb=mix(wc,ic,ice);float al=mix(1.-exp(-dep*3.0),.94,foam);al=mix(al,mix(.90,1.,vG.w),ice);
 // rings spread from anyone wading
 vec2 pv=vR.xz-uE[6].xz;float pd=length(pv);float ring=abs(uE[6].y-vR.y)<1.2?sin(pd*13.-T*10.)*exp(-pd*1.15)*.55*smoothstep(.1,.4,pd):0.;
 vec2 wg=(gr.x*vD2+gr.y*vec2(-vD2.y,vD2.x))*amp*(1.-ice)+pv/max(pd,.1)*ring*(1.-ice);wg+=vec2(n2-.5,n1-.5)*.05*ice;
 vec3 nW=normalize(vec3(-wg.x,1.,-wg.y));vec3 vW2=normalize(cameraPosition-vR);float fr=.02+.98*pow(1.-max(dot(nW,vW2),0.),5.);diffuseColor.a=clamp(max(al,fr*1.15),0.,1.)*smoothstep(.0,.035+.16*n2*ice,dep);`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(.07,.65,foam),mix(.16,.8,max(drift,1.-vG.w)),ice);')
      .replace('#include <normal_fragment_maps>','normal=normalize((viewMatrix*vec4(nW,0.)).xyz);')
      // the banks and firs stand dark in the reflection, the sky opens above them
      .replace('#include <opaque_fragment>',`{vec3 r=reflect(-vW2,nW);float az=atan(r.x,r.z);float line=.25+.13*eN(vec2(az*7.,2.))+.09*eN(vec2(az*31.,5.));float open=smoothstep(line-.03,line+.05,r.y);vec3 sp0=reflectedLight.indirectSpecular;float sl=dot(sp0,vec3(.33));outgoingLight+=(mix(sp0,vec3(sl)*vec3(.84,.98,1.12),.55)*(.34+.22*smoothstep(line-.25,line,r.y))-sp0)*(1.-open)*(1.-ice*.5);}
#include <opaque_fragment>`)};
    m.customProgramCacheKey=()=>'river';this.o=new THREE.Mesh(g,m);this.o.receiveShadow=true;this.o.renderOrder=1;scene.add(this.o)}
  // how loud the water is here, 0..1
  near(p){let m=1e9;for(let i=0;i<RIVER.length;i+=3){const r=RIVER[i],d=(r.x-p.x)**2+(r.z-p.z)**2+(r.y-p.y)**2;if(d<m)m=d}return Math.max(0,1-Math.sqrt(m)/70)**2}
}
