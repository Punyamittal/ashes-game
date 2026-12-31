// A few crows riding the wind far above the valley. Everything happens in the vertex shader: one draw call, eleven birds.
import * as THREE from 'three';
import {W} from './weather.js';
export class Birds{
  constructor(scene,n=11){const g=new THREE.InstancedBufferGeometry();
    // body, then two jointed wings (x = side, z = forward, uv.x = how far out along the wing)
    const P=[0,0,.34, -.06,0,-.05, .06,0,-.05,  -.06,0,-.05, 0,0,-.38, .06,0,-.05],U=[0,0,0,0,0,0,0,0,0,0,0,0];
    for(const s of[1,-1]){const a=[s*.03,0,.14],b=[s*.03,0,-.12],c=[s*.42,0,.20],d=[s*.40,0,-.10],e=[s*.86,0,-.02];for(const [q,u] of[[a,0],[b,0],[c,.5],[b,0],[d,.5],[c,.5],[c,.5],[d,.5],[e,1]]){P.push(...q);U.push(u,s)}}
    g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));const S=new Float32Array(n*4);for(let i=0;i<n*4;i++)S[i]=Math.random();g.setAttribute('seed',new THREE.InstancedBufferAttribute(S,4));g.instanceCount=n;
    this.m=new THREE.ShaderMaterial({side:THREE.DoubleSide,transparent:true,uniforms:{t:{value:0},c:{value:new THREE.Vector3()},col:{value:new THREE.Color('#0c0d10')},a:{value:0}},
      vertexShader:`attribute vec4 seed;uniform float t;uniform vec3 c;varying float f;
vec3 path(float T){float r=34.+34.*seed.x;float a=T*(.10+.05*seed.y)+seed.z*1.6;vec2 d=vec2(sin(T*.021),cos(T*.017))*45.;return c+vec3(cos(a)*r+d.x,seed.w*16.+sin(T*.23+seed.x*6.)*4.,sin(a)*r*.8+d.y);}
void main(){vec3 p=path(t),q=path(t+.25),v=q-p,q2=path(t+.5)-q;vec3 z=normalize(v),x=normalize(cross(vec3(0.,1.,0.),z)),y=cross(z,x);float bank=dot(q2-v,x)*14.;
 // flap in bursts, glide between them
 float burst=smoothstep(.1,.5,sin(t*.7+seed.x*20.)),w=sin(t*(9.+seed.y*3.)+seed.z*30.);vec3 o=position*1.15;float k=uv.x;o.y+=k*(.10+burst*w*.42*k+(1.-burst)*.10);o.x*=1.-.12*k*abs(w)*burst;
 o=vec3(o.x*cos(bank)-o.y*sin(bank),o.x*sin(bank)+o.y*cos(bank),o.z);vec4 m=viewMatrix*vec4(p+x*o.x+y*o.y+z*o.z,1.);f=smoothstep(330.,170.,-m.z);gl_Position=projectionMatrix*m;}`,
      fragmentShader:'uniform vec3 col;uniform float a;varying float f;void main(){gl_FragColor=vec4(col,a*f);}'});
    this.o=new THREE.Mesh(g,this.m);this.o.frustumCulled=false;scene.add(this.o)}
  // they keep away in storms, at night and over the burning village
  update(dt,cam,calm,ground){const u=this.m.uniforms;u.t.value=W.t;u.a.value+=((calm&&W.speed<9&&W.s.snow<.9?1:0)-u.a.value)*Math.min(1,dt*.4);this.o.visible=u.a.value>.02;const c=u.c.value;if(!this.set||c.distanceTo(cam)>260){c.set(cam.x+20,ground+48,cam.z-95);this.set=1}else{c.x+=(cam.x+20-c.x)*dt*.05;c.z+=(cam.z-95-c.z)*dt*.05;c.y+=(ground+48-c.y)*dt*.05}}
}
