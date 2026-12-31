// Weather: one shared state for wind, cloud, precipitation, settled snow, wetness and lightning.
// Every PBR material in the game reads it through the uniform array uE (see ENV below), so nothing has to be wired up per material.
import * as THREE from 'three';
const V3=THREE.Vector3,{clamp,lerp}=THREE.MathUtils;
// uE layout: 0 time, wind travel x, wind travel z, wind speed | 1 wind dir x, dir z, gust 0..1, shelter
// 2 cloud shadow strength, cloud offset x, offset z, cover | 3 settled snow, wetness, puddles, drifting snow
// 4 direction to sun xyz, daylight 0..1 | 5 trail map centre x, z, size, on | 6 player x,y,z, sparkle | 7 flash, precipitation, frost, fog
export const envU=new Float32Array(32);
export const envTex={trail:{value:null},ground:{value:null},height:{value:null}}; // shared texture uniforms, filled by terrain.js / world.js
export const ENV=`uniform vec4 uE[8];
float eH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float eN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(eH(i),eH(i+vec2(1,0)),f.x),mix(eH(i+vec2(0,1)),eH(i+vec2(1,1)),f.x),f.y);}
float eCloud(vec3 w){if(uE[2].x<.01)return 1.;vec2 q=(w.xz+uE[4].xz/max(uE[4].y,.12)*(420.-w.y))*.0042-uE[2].yz;float n=eN(q)*.62+eN(q*2.3+7.)*.28+eN(q*5.1)*.10;return 1.-uE[2].x*smoothstep(.62-uE[2].w*.42,.80-uE[2].w*.34,n);}
`;
// Wind bend for anything rooted: w = world root, h = height above root, returns world-space offset. Same code in colour and shadow passes.
export const WIND=`vec3 eWind(vec3 root,float h,float k,float flut,vec3 seed){float s=uE[0].w;vec2 d=uE[1].xy;
 float g=eN((root.xz-uE[0].yz*.6)*.021);g=g*g*1.7+.18;float ph=dot(root.xz,vec2(.37,.53));
 float sway=(.62+.38*sin(uE[0].x*(1.1+.25*sin(ph))+ph))*g;float b=min(h*h*k*s*sway,h*.32);
 vec3 o=vec3(d.x*b,-b*b/max(h,1.)*.5,d.y*b);
 float f=flut*(.25+g)*min(s,14.)*.09;o+=vec3(sin(uE[0].x*5.3+seed.x*3.1+seed.y*1.7),sin(uE[0].x*6.1+seed.z*2.7+seed.x),sin(uE[0].x*4.7+seed.y*2.3+seed.z))*f;return o;}
`;
// ---- global patch: cloud shadows and a second, wide shadow map on the sun for every standard material
{const L=THREE.ShaderLib.physical;L.uniforms.uE={value:envU};
 const C=THREE.ShaderChunk,a=C.lights_fragment_begin,i=a.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'),j=a.indexOf('#if ( NUM_RECT_AREA_LIGHTS',i);
 if(i<0||j<0)console.warn('weather: three.js light chunk changed, cloud shadows off');
 else C.lights_fragment_begin=a.slice(0,i)+`#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	{ getDirectionalLightInfo( directionalLights[ 0 ], directLight );
	float eS = 1.0;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	if ( receiveShadow ) {
		DirectionalLightShadow s0 = directionalLightShadows[ 0 ];
		#if NUM_DIR_LIGHT_SHADOWS > 1
		vec2 eq = abs( vDirectionalShadowCoord[ 0 ].xy - .5 ) * 2.; float eb = smoothstep( .82, .97, max( eq.x, eq.y ) );
		float n0 = eb < 1. ? getShadow( directionalShadowMap[ 0 ], s0.shadowMapSize, s0.shadowIntensity, s0.shadowBias, s0.shadowRadius, vDirectionalShadowCoord[ 0 ] ) : 1.;
		DirectionalLightShadow s1 = directionalLightShadows[ 1 ];
		float n1 = eb > 0. ? getShadow( directionalShadowMap[ 1 ], s1.shadowMapSize, s1.shadowIntensity, s1.shadowBias, s1.shadowRadius, vDirectionalShadowCoord[ 1 ] ) : 1.;
		eS = mix( n0, n1, eb );
		#else
		eS = getShadow( directionalShadowMap[ 0 ], s0.shadowMapSize, s0.shadowIntensity, s0.shadowBias, s0.shadowRadius, vDirectionalShadowCoord[ 0 ] );
		#endif
	}
	#endif
	#ifdef ENV_PARS
	eS *= eCloud( cameraPosition - ( vec4( vViewPosition, 0. ) * viewMatrix ).xyz );
	#endif
	directLight.color *= eS;
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
#endif
`+a.slice(j);
 L.fragmentShader=L.fragmentShader.replace('#include <common>','#define ENV_PARS\n#include <common>\n'+ENV)}
// ---- weather states
const S={ // cover greys the sky, sh = moving cloud shadow, sun/fog multiply the mood, snow/rain rates, wind multiplies, settle = where lying snow heads, wet
 clear:{cover:.05,sh:.25,sun:1.05,fog:.75,snow:.05,rain:0,wind:.8,settle:-.10,wet:.12},
 broken:{cover:.28,sh:.85,sun:1,fog:1,snow:.12,rain:0,wind:1,settle:0,wet:.08},
 overcast:{cover:.75,sh:.4,sun:.5,fog:1.3,snow:.18,rain:0,wind:1.1,settle:0,wet:.08},
 fog:{cover:.6,sh:.2,sun:.55,fog:5,snow:.05,rain:0,wind:.35,settle:-.05,wet:.45},
 lightSnow:{cover:.55,sh:.55,sun:.72,fog:1.6,snow:.5,rain:0,wind:1,settle:.10,wet:.05},
 heavySnow:{cover:.9,sh:.3,sun:.5,fog:2.2,snow:1,rain:0,wind:1.05,settle:.22,wet:0},
 blizzard:{cover:1,sh:.1,sun:.32,fog:3.8,snow:1.35,rain:0,wind:1.7,settle:.3,wet:0},
 sleet:{cover:.95,sh:.2,sun:.42,fog:2,snow:.3,rain:.9,wind:1.15,settle:-.15,wet:.9}};
// first entry is the signature look the story opens with; later ones may drift in
const ALLOW={dawn:['broken','clear','fog','lightSnow','broken'],day:['broken','clear','lightSnow','broken','overcast'],dusk:['broken','clear','lightSnow','fog'],night:['broken','clear','lightSnow','fog'],burning:['broken'],storm:['heavySnow','blizzard','heavySnow','sleet','lightSnow'],summit:['broken','lightSnow','clear','heavySnow']};
export class Weather{
  constructor(){this.s={...S.broken};this.from={...this.s};this.to={...this.s};this.k=1;this.T=1;this.name='broken';this.mood='dawn';this.next=60;this.t=0;this.gust=.4;this.travel=new V3();this.cloud=new THREE.Vector2();this.snowOff=new V3();this.settled=.85;this.wet=0;this.flash=0;this.bolt=0;this.nextBolt=9;this.thunder=[];this.wind=new V3(1.5,0,.7);this.speed=1.7;this.base=1.7;this.ang=.42;this.auto=true;this.i=0}
  // T seconds to get there; 0 jumps
  set(name,T=16){if(!S[name])return;this.name=name;this.from={...this.s};this.to={...S[name]};this.k=0;this.T=T;if(!T){this.s={...this.to};this.k=1}}
  hold(name,T=4){this.auto=false;this.set(name,T)}  // tests and story: pin one state, release() to drift again
  release(){this.auto=true;this.next=20}
  setMood(name,M,instant,T=7){this.mood=name;this.i=0;this.next=45+Math.random()*30;this.targetBase=1.7*(M.wind??1);this.moodSnow=M.settled??.85;this.storm=name=='storm';if(this.auto)this.set(ALLOW[name][0],instant?0:T);if(instant){this.base=this.targetBase;this.settled=this.moodSnow+this.s.settle;this.wet=this.s.wet}}
  update(dt,alt,sunDir,day){const s=this.s;this.t+=dt;
    if(this.auto&&(this.next-=dt)<0){const A=ALLOW[this.mood];let n;do n=A[Math.random()*A.length|0];while(n==this.name&&A.some(x=>x!=n));if(n=='sleet'&&alt>88)n='heavySnow';this.set(n,12+Math.random()*10);this.next=50+Math.random()*50}
    if(this.k<1){this.k=Math.min(1,this.k+dt/Math.max(this.T,.01));const e=this.k*this.k*(3-2*this.k);for(const q in s)s[q]=lerp(this.from[q],this.to[q],e)}
    this.base+=((this.targetBase??1.7)-this.base)*(1-Math.exp(-dt*.6));
    // gusts: slow swell plus sharper bursts; exposed ground blows harder
    const t=this.t,g=.5+.28*Math.sin(t*.31)+.20*Math.sin(t*.83+1.3)*Math.sin(t*.19)+.16*Math.sin(t*2.1+Math.sin(t*.7)*2);this.gust+=(clamp(g,.05,1.15)-this.gust)*Math.min(1,dt*3);
    this.speed=this.base*s.wind*(.55+.95*this.gust)*(1+clamp((alt-60)/260,0,.35));const a=this.ang+.35*Math.sin(t*.043)+.12*Math.sin(t*.27);this.wind.set(Math.cos(a)*this.speed,0,Math.sin(a)*this.speed);
    this.travel.addScaledVector(this.wind,dt);this.cloud.x+=this.wind.x*dt*.0042*1.1+dt*.004;this.cloud.y+=this.wind.z*dt*.0042*1.1+dt*.0015;
    // lying snow and wetness lag behind the weather
    const snowT=clamp((this.moodSnow??.85)+s.settle,0,1.15);this.settled+=clamp(snowT-this.settled,-dt*.010,dt*.014);this.wet+=(s.wet-this.wet)*(1-Math.exp(-dt*(s.wet>this.wet?.12:.03)));
    // lightning: bolt flickers now, thunder arrives late by distance
    if(this.storm&&s.cover>.8){if((this.nextBolt-=dt)<0){this.nextBolt=9+Math.random()*22;const d=.5+Math.random()*3.5;this.bolt=1;this.boltT=0;this.boltPow=clamp(1.5/d,.35,1.6);this.boltAz=Math.random()*6.283;this.thunder.push({at:t+d*2.9,v:this.boltPow})}}
    if(this.bolt){this.boltT+=dt;const b=this.boltT;this.flash=this.boltPow*(b<.07?1:b<.13?.15:b<.22?.85:Math.max(0,.5-(b-.22)*1.6));if(b>.55){this.bolt=0;this.flash=0}}
    const E=envU;E[0]=t;E[1]=this.travel.x;E[2]=this.travel.z;E[3]=this.speed;E[4]=Math.cos(a);E[5]=Math.sin(a);E[6]=this.gust;E[8]=s.sh*day;E[9]=this.cloud.x;E[10]=this.cloud.y;E[11]=clamp(s.cover,0,1);E[12]=this.settled;E[13]=this.wet;E[14]=clamp(this.wet*1.6-.5,0,1);E[15]=clamp((this.speed-3)/12,0,1)*clamp(this.settled,0,1);E[16]=sunDir.x;E[17]=sunDir.y;E[18]=sunDir.z;E[19]=day;E[28]=this.flash;E[29]=s.snow+s.rain;E[31]=s.fog}
}
export const W=new Weather();
// ---- falling snow, sleet and ash: instanced streaks in a box that follows the camera
export class Precip{
  constructor(scene,n){this.n=n;const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);const p=new Float32Array(n*4);for(let i=0;i<n*4;i++)p[i]=Math.random();g.setAttribute('seed',new THREE.InstancedBufferAttribute(p,4));
    this.off=new V3();this.m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{off:{value:this.off},vel:{value:new V3()},c:{value:new V3()},col:{value:new THREE.Color(1,1,1)},a:{value:.6},rain:{value:0},t:{value:0},px:{value:.0014}},
     vertexShader:`attribute vec4 seed;uniform vec3 off,vel,c;uniform float rain,t,px;varying vec2 q;varying float f,rn;
void main(){vec3 b=vec3(46.,26.,46.);float near=step(.86,seed.w);b*=mix(1.,.42,near);rn=step(fract(seed.w*41.),rain);
 vec3 r=vec3(1.+(seed.y-.5)*.5,1.+(seed.x-.5)*.6,1.+(seed.z-.5)*.5);vec3 p=seed.xyz*b+off*r*mix(1.,.0,0.);p.y-=rn*t*6.5;float w=1.-rn;
 p.x+=w*(sin(t*1.3+seed.w*60.)*.35+sin(t*.6+seed.z*40.)*.5);p.z+=w*(cos(t*1.1+seed.w*50.)*.35+sin(t*.5+seed.x*40.)*.5);p.y+=w*sin(t*1.7+seed.x*30.)*.12;
 p=mod(p-c+b*.5,b)-b*.5+c;vec3 v=vel*r;v.y-=rn*6.5;
 vec4 A=viewMatrix*vec4(p,1.),B=viewMatrix*vec4(p-v*mix(.018,.045,rn),1.);float z=-A.z;f=(1.-smoothstep(10.,22.,z))*smoothstep(.5,1.8,z);
 vec2 d=A.xy/max(z,.1)-B.xy/max(-B.z,.1);float l=length(d);d=l>1e-5?d/l:vec2(0.,1.);vec2 n=vec2(-d.y,d.x);float s=mix(.007+.013*fract(seed.w*17.),.004,rn);float s2=max(s,px*z*.8);f*=s/s2;
 vec4 m=mix(B,A,position.y*.5+.5);m.xy+=(n*position.x+d*position.y)*s2;q=position.xy;gl_Position=f>.004?projectionMatrix*m:vec4(2.,2.,2.,1.);}`,
     fragmentShader:`uniform vec3 col;uniform float a;varying vec2 q;varying float f,rn;void main(){float d=mix(length(q),abs(q.x),rn);gl_FragColor=vec4(col*mix(1.45,.8,rn),smoothstep(1.,.25,d)*f*a*mix(1.,.45,rn));}`});
    this.o=new THREE.Mesh(g,this.m);this.o.frustumCulled=false;this.o.renderOrder=7;scene.add(this.o);this.g=g}
  update(dt,cam,ash){const u=this.m.uniforms,s=W.s,fall=ash?-.35:1.25+W.speed*.05;u.vel.value.set(W.wind.x,-fall,W.wind.z);this.off.addScaledVector(u.vel.value,dt);u.c.value.copy(cam.position);u.t.value=W.t;const tot=ash?.55:Math.min(1.35,s.snow+s.rain)/1.35;u.rain.value=ash?0:s.rain/Math.max(.01,s.rain+s.snow);this.g.instanceCount=Math.floor(this.n*tot);u.a.value=.92}
}
