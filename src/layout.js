// Solid layout of every building: colliders only, at exactly the positions the story relies on.
// buildings.js reads the records kept here (w.rec) and dresses them; change looks there, positions here.
import {valley} from './ground.js';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {corridor,LOC} from './terrain.js';
const V3=THREE.Vector3;
export function layout(w,rnd,rr){
  const rec=w.rec={walls:[],towers:[],arches:[],cottages:[],columns:[],pillars:[],braziers:[],banners:[],fence:[],graves:[]},pw=w.pw,G=(x,z)=>w.ground(x,z);
  const box=(x,y,z,W,h,d,ry=0,rx=0,rz=0)=>pw.createCollider(RAPIER.ColliderDesc.cuboid(W/2,h/2,d/2).setTranslation(x,y+h/2,z).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ'))));
  const cyl=(x,y,z,r0,r1,h)=>pw.createCollider(RAPIER.ColliderDesc.cylinder(h/2,Math.max(r0,r1)).setTranslation(x,y+h/2,z));
  const arch=(k,x,y,z,ry,aw,h,W,Hh,d)=>{const c=Math.cos(ry),q=Math.sin(ry),t=(W-aw)/2;for(const s of[1,-1]){const o=s*(aw/2+t/2);pw.createCollider(RAPIER.ColliderDesc.cuboid(t/2,Hh/2,d/2).setTranslation(x+c*o,y+Hh/2,z-q*o).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0,ry,0))))}rec.arches.push({k,x,y,z,ry,w:aw,h,W,H:Hh,d})};
  const tower=(x,z,y,r,h,k)=>{cyl(x,y-6,z,r*1.08,r,h+6);rec.towers.push({x,y,z,r,h,k})};
  const brazier=(x,z,y=G(x,z),s=1)=>{cyl(x,y,z,.28*s,.10*s,.9*s);w.fires.push({p:new V3(x,y+1.25*s,z),s:.75*s,on:true,kind:'brazier'});rec.braziers.push([x,y,z,s])};
  // ---- academy
  {const Y=rec.Y=LOC.academy[2]-.15,x0=-42,x1=42,z0=12,z1=104;box(0,Y-.4,60,34,.62,56);
    const wall=(a,c,e,f)=>{const L=Math.hypot(e-a,f-c),ry=Math.atan2(-(f-c),e-a);box((a+e)/2,Y-7,(c+f)/2,L,15,2.2,ry);rec.walls.push([a,c,e,f])};
    wall(x0,z0,x0,z1);wall(x1,z0,x1,z1);wall(x0,z1,-6,z1);wall(6,z1,x1,z1);wall(x0,z0,-14,z0);wall(-2,z0,x1,z0);
    arch('south',0,Y-1.2,z1,0,5.2,7.2,12,11.5,3.4);arch('north',-8,Y-1.2,z0,0,5.2,7.2,12,11.5,3.4);
    for(const [x,z] of[[x0,z0],[x1,z0],[x0,z1],[x1,z1]])tower(x,z,Y,4.2,14,'corner');for(const k of[-8.6,8.6])tower(k,z1,Y,2.7,14.5,'gate');for(const k of[-16.6,.6])tower(k,z0,Y,2.7,14.5,'gate');
    const hx=-29,hz=54;box(hx,Y-4,hz,15,17,36);for(let i=0;i<6;i++)box(hx+8.1,Y-1,hz-14.5+i*5.8,1.5,11.5,1.3);arch('hall',hx+8.2,Y,hz,Math.PI/2,3,5.4,5,7.6,1.6);box(hx+7.6,Y,hz,3.1,5.4,.3,Math.PI/2);for(let i=0;i<3;i++)box(hx+9.4+i*.45,Y-.4,hz,.9,.75-i*.17,6);
    tower(hx-1,hz-23,Y,6.2,31,'great');tower(hx-6,hz+20,Y,4.4,23,'hall');
    const ex=31;box(ex,Y-4,58,11,12,42);arch('dorm',ex-6,Y,75.5,-Math.PI/2,2,3.6,3.4,4.8,1.2);
    for(const [x,z] of[[-10,86],[10,86],[-13,34],[13,34],[-3.6,97],[3.6,97]])brazier(x,z,Y+(Math.abs(z-60)<28?.22:0));
    cyl(0,Y+.12,56,9.6,9.6,.16);cyl(0,Y+.16,56,9.1,9.1,.16);w.yard=new V3(0,Y+.25,56)}
  // ---- village
  w.houses=[];for(const [x,z,r,b] of[[-17,338,.9],[-20,318,1.5],[15,341,-1.1],[21,322,-1.7,1],[-6,354,2.8],[12,303,-.7,1],[-14,300,.7]]){const W=6.6+rnd(),d=8+rnd()*2,Y=Math.min(...[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,c])=>G(x+a*W/2,z+c*d/2)));
    box(x,Y-1,z,W,2.6,d,r);box(x,Y+1.6,z,W-.15,1.7,d-.15,r);rec.cottages.push({x,z,ry:r,w:W,d,Y,burnt:!!b});w.houses.push(new V3(x,Y+3.5,z));w.fires.push({p:new V3(x,Y+3.6,z),s:3.2,on:false,kind:'village'})}
  {const y=G(0,326);cyl(0,y-.5,326,1.3,1.3,1.4);cyl(0,y+.905,326,1.05,1.05,.02);for(const k of[-1,1])box(k*1.15,y+.7,326,.16,2,.16);rec.well=[0,y,326];
    for(let i=0;i<26;i++){const a=i/26*6.283;if(Math.abs(Math.sin(a+Math.PI/2)+1)<.12)continue;const x=Math.sin(a)*39,z=330+Math.cos(a)*39;if(z<295||valley(x,z)<8)continue;const g=G(x,z);box(x,g+.75,z,8.6,.14,.08,a);rec.fence.push([x,g,z,a])}
    for(const k of[-1.1,1.1]){const x=26+k,z=344,g=G(x,z);box(x,g-.3,z-1,.75,1.35,.2,0,-.06,k*.03);rec.graves.push([x,g,z,k])}w.graves=new V3(26,G(26,344),345.6)}
  // ---- ruins at the pass and the summit
  {const p=LOC.pass,s=LOC.summit;for(let i=0;i<9;i++){const a=i/9*6.283+.3,x=p[0]+Math.sin(a)*25,z=p[1]+Math.cos(a)*25,h=rr(2,8.5);if(corridor(x,z)[0]>0)continue;const g=G(x,z);cyl(x,g-1,z,1.05,.95,h+1);box(x,g-.4,z,2.6,.9,2.6,a);rec.columns.push({x,z,g,h,a})}
    arch('pass',p[0]+26,G(p[0]+26,p[1]-26)-1,p[1]-26,-.75,4.6,6.6,8,9,2);
    for(let i=0;i<12;i++){const a=i/12*6.283+.26,x=s[0]+Math.sin(a)*33,z=s[1]+Math.cos(a)*33;if(Math.cos(a)>.93)continue;const h=[11,6,9.5,3,10.5,8,11,4,10,7,11,5][i],g=G(x,z);box(x,g-1,z,3.4,1.9,3.4,a);const ry=a+rr(-.05,.05),rx=rr(-.04,.04),rz=rr(-.04,.04);box(x,g+.8,z,2,h,2,ry,rx,rz);rec.pillars.push({x,z,g,h,a,ry,rx,rz})}
    cyl(s[0],s[2]-.45,s[1],15,14.8,.85)}
}
