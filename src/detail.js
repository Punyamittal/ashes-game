// Detail by distance for things that stand still in large numbers. One batch holds every copy of one thing; each level is a single instanced mesh
// that is refilled when the camera has moved a few metres, so a whole forest costs a handful of draw calls.
import * as THREE from 'three';
export class Batch{
  // list: matrices. levels: [{to: metres, parts:[{g,m,cast}]}], nearest first. radius: size of one copy at scale 1
  constructor(scene,list,levels,{radius=0,step=3}={}){this.n=list.length;this.step2=step*step;this.at=new THREE.Vector3(1e9,0,0);this.src=new Float32Array(this.n*16);this.pos=new Float32Array(this.n*3);this.r=new Float32Array(this.n);
    list.forEach((m,i)=>{this.src.set(m.elements,i*16);const e=m.elements;this.pos.set([e[12],e[13],e[14]],i*3);this.r[i]=Math.hypot(e[4],e[5],e[6])*radius});
    this.levels=levels.map(l=>{const buf=new THREE.InstancedBufferAttribute(new Float32Array(this.n*16),16);buf.setUsage(THREE.DynamicDrawUsage);const o=l.parts.map(p=>{const im=new THREE.InstancedMesh(p.g,p.m,0);im.instanceMatrix=buf;im.castShadow=!!p.cast;im.receiveShadow=true;im.frustumCulled=false;if(p.m.userData.depth)im.customDepthMaterial=p.m.userData.depth;scene.add(im);return im});return{to:l.to,buf,o,n:0}})}
  update(c,scale=1){if((c.x-this.at.x)**2+(c.z-this.at.z)**2+(c.y-this.at.y)**2<this.step2)return;this.at.copy(c);const L=this.levels;for(const l of L)l.n=0;
    for(let i=0;i<this.n;i++){const d=Math.hypot(this.pos[i*3]-c.x,this.pos[i*3+2]-c.z)-this.r[i];for(const l of L)if(d<l.to*scale){l.buf.array.set(this.src.subarray(i*16,i*16+16),16*l.n++);break}}
    for(const l of L){l.buf.clearUpdateRanges();l.buf.addUpdateRange(0,l.n*16);l.buf.needsUpdate=true;for(const o of l.o){o.count=l.n;o.visible=l.n>0}}}
}
// the shape other code expects when it asks the world where the trees and rocks are
export const roll=list=>({far:[],near:[{count:list.length,visible:true,matrixWorld:new THREE.Matrix4(),getMatrixAt(i,M){M.copy(list[i])}}],c:new THREE.Vector3(),swap:1});
// a wrapped boulder from tools/bake_boulder.py
export const wrap=j=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(j.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(j.n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(j.u,2));g.setIndex(j.i);return g};
// drop the copy in main memory once the graphics card has it
const drop=function(){this.array=new this.array.constructor(0)};
export function slim(g){g.computeBoundingSphere();g.computeBoundingBox();for(const k in g.attributes)g.attributes[k].onUpload?.(drop);g.index?.onUpload(drop);return g}
