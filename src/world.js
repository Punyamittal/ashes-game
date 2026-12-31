import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {buildTerrain,heightAt,corridor,AREA,LOC,BRANCH,RIVER,riverAt,fbm} from './terrain.js';
import {tex,loadGLB} from './materials.js';
import {W,Precip,envU,envTex} from './weather.js';
import {surface,snowify,camFade} from './surface.js';
import {Sky} from './sky.js';
import {layout} from './layout.js';
import {Builder,materials} from './buildings.js';
import './places.js';
import {Batch,roll,wrap,slim} from './detail.js';
import {upload,texturesReady} from './loading.js';
import {Water} from './water.js';
import {Forest} from './forest.js';
import {MeshoptSimplifier as MS} from 'three/addons/libs/meshopt_simplifier.module.js';
import {GroundMap,Trail,Grass,road,side,valley,VALLEY} from './ground.js';
import {Birds} from './birds.js';
import {Renderer} from './render.js';
const V3=THREE.Vector3;let sd=99;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647,rr=(a,b)=>a+(b-a)*rnd();
const uvBox=(g,s=.34)=>{g=g.index?g.toNonIndexed():g;const p=g.attributes.position,n=g.attributes.normal,u=g.attributes.uv;for(let i=0;i<p.count;i++){const a=Math.abs(n.getX(i)),b=Math.abs(n.getY(i)),c=Math.abs(n.getZ(i));if(b>a&&b>c)u.setXY(i,p.getX(i)*s,p.getZ(i)*s);else if(a>c)u.setXY(i,p.getZ(i)*s,p.getY(i)*s);else u.setXY(i,p.getX(i)*s,p.getY(i)*s)}return g};
// fewer triangles from the same vertices, so normals and texture stay put
const thin=(g,k,err)=>{if(!g.index||g.index.count<3000)return g;const p=g.attributes.position,P=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){P[i*3]=p.getX(i);P[i*3+1]=p.getY(i);P[i*3+2]=p.getZ(i)}const [ix]=MS.simplify(new Uint32Array(g.index.array),P,3,Math.floor(g.index.count*k/3)*3,err),o=new THREE.BufferGeometry();for(const n in g.attributes)o.setAttribute(n,g.attributes[n]);o.setIndex(new THREE.BufferAttribute(new Uint32Array(ix),1));return o};
export {snowify};
export class World{
  constructor(scene){this.scene=scene;this.dyn=[];this.fires=[];this.lods=[];this.batches=[];this.weather=W;this.wind=W.wind;this.sunDir=new V3(.4,.5,.6)}
  async init(done){const T=performance.now(),tm=this.loadMs=[],progress=x=>{tm.push([x,Math.round(performance.now()-T)]);done(x)};await RAPIER.init();await MS.ready;this.R=RAPIER;const pw=this.pw=new RAPIER.World({x:0,y:-14,z:0}),q=this.q=Renderer.it.q,r=Renderer.it.r;
    this.sky=new Sky(this.scene,r,q.name);const t=await buildTerrain();progress(.2);await this.sky.load();slim(t.mesh.geometry);slim(t.far.geometry);this.scene.add(t.mesh,t.far);t.mesh.renderOrder=2;t.far.renderOrder=3; // the ground costs most per pixel, so everything that hides it is drawn first
    progress(.3);
    // rapier heightfield is column-major: rows along z, cols along x
    const {nx,nz,H}=t,hf=new Float32Array((nx+1)*(nz+1));for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++)hf[i*(nz+1)+j]=H[j*(nx+1)+i];
    pw.createCollider(RAPIER.ColliderDesc.heightfield(nz,nx,hf,{x:AREA.w,y:1,z:AREA.d}).setTranslation(AREA.x0+AREA.w/2,0,AREA.z0+AREA.d/2).setFriction(1));
    const S=this.sun=new THREE.DirectionalLight('#fff',3);S.castShadow=true;S.shadow.bias=-.0004;S.shadow.normalBias=.06;S.shadow.radius=1.6;this.scene.add(S,S.target);
    // second light carries no light: it only owns the wide shadow map that weather.js blends in past the near one
    if(q.far){const F=this.sunFar=new THREE.DirectionalLight('#000',1);F.castShadow=true;F.shadow.mapSize.set(q.far,q.far);F.shadow.bias=-.0012;F.shadow.normalBias=.35;F.shadow.radius=1.4;F.shadow.autoUpdate=false;Object.assign(F.shadow.camera,{left:-250,right:250,top:250,bottom:-250,near:1,far:900});F.shadow.camera.updateProjectionMatrix();this.scene.add(F,F.target);this.farC=new V3(1e6,0,0);this.farD=new V3()}
    Object.assign(Renderer.it.scenePass,{near:S,far:this.sunFar});this.hemi=new THREE.HemisphereLight('#bcd4ff','#5a4a40',0);this.scene.add(this.hemi);
    this.mats=materials();const p=LOC.summit;this.sealPos=new V3(p[0],p[2],p[1]);layout(this,rnd,rr);this.makeSeal();progress(.42);
    const B=this.build=new Builder(this);B.academy();B.village();B.ruins();B.trails();B.braziers();B.valleyRoads();B.muster();B.hollow();B.ford();B.council();this.water=new Water(this.scene);this.regions={};B.K.build(this.mats,(m,region)=>{slim(m.geometry);this.scene.add(m);(this.regions[region]??=[]).push(m)});for(const s of B.smoke)this.fires.push(s);
    // lamplight that falls out of the hall and dormitory windows into the yard
    for(const [x,h,z] of[[-18.6,3.2,48.2],[-18.6,3.2,59.8],[23.6,2.6,57]])this.fires.push({p:new V3(x,this.yard.y+h,z),s:1,on:false,kind:'window'});
    this.regions.villageWhole.forEach(m=>m.visible=false);for(const [k,b] of[['muster',2],['hollow',2],['ford',3]])this.lods.push({far:null,near:this.regions[k],c:new V3(BRANCH[k=='hollow'?k:'muster'][b][0],0,BRANCH[k=='hollow'?k:'muster'][b][1]),max:420});progress(.58);
    await this.props();progress(.72);await this.forest(r,q);progress(.82);this.ground_();this.precip=new Precip(this.scene,q.precip);if(q.trail)this.trail=new Trail(q.trail);this.birds=new Birds(this.scene);if(q.grass)this.grass=new Grass(this.scene,q.grass);progress(.84);await this.warm(r);progress(.9)}
  // build every shader side by side in the driver before the first frame, under the same lights and target the game will use
  async warm(r){await texturesReady();const R=Renderer.it,sp=R.scenePass;this.mood('dawn',R);const key=new THREE.PointLight('#fff',0,7,1.6),old=r.getRenderTarget();this.scene.add(key);r.setRenderTarget(sp.rt);try{const p=r.compileAsync(this.scene,sp.cam),q=R.compile();r.setRenderTarget(old);await Promise.all([p,q,upload(r,this.scene)])}catch(e){console.warn('warm-up skipped',e)}r.setRenderTarget(old);this.scene.remove(key)}
  // optional last step once the characters are in the scene (see HOOKS.md): their shaders and textures, before the first frame
  async finish(){const R=Renderer.it,r=R.r,old=r.getRenderTarget();try{r.setRenderTarget(R.scenePass.rt);const p=r.compileAsync(this.scene,R.scenePass.cam);r.setRenderTarget(old);await Promise.all([p,upload(r,this.scene)])}catch(e){r.setRenderTarget(old);console.warn('warm-up skipped',e)}}
  ground(x,z){return heightAt(x,z)}
  // print a foot: world position, radius, depth in metres (.05 = a full print), heading
  stamp(x,z,r=.15,depth=.05,yaw=0){this.trail?.stamp(x,z,r*1.15,Math.min(1,depth/.05),yaw)}
  ground_(){const g=this.gmap=new GroundMap(),R=this.rec;
    for(const [a,c,e,f] of R.walls)g.rect((a+e)/2,(c+f)/2,Math.hypot(e-a,f-c),2.2,Math.atan2(-(f-c),e-a),2.2);for(const t of R.towers)g.blob(t.x,t.z,t.r*1.9,1);g.rect(-29,54,17,36,0,2.6);g.rect(31,58,12,42,0,2.6);
    for(const c of R.cottages){g.rect(c.x,c.z,c.w+1.4,c.d+1.4,c.ry,1.8);const s=Math.sin(c.ry),k=Math.cos(c.ry);const X=c.x+s*(c.d/2+1),Z=c.z+k*(c.d/2+1);g.line([[X,Z],[(X*2+0)/3+rr(-2,2),(Z*2+328)/3+rr(-2,2)],[rr(-3,3),328+rr(-3,3)]],1.7,.85);g.blob(X,Z,2.4,.6,'g');if(c.burnt)g.blob(c.x,c.z,9,.7,'g')}
    for(const c of R.columns)g.blob(c.x,c.z,3,.9);for(const c of R.pillars)g.blob(c.x,c.z,4,.9);for(const f of R.fence)g.blob(f[0],f[2],.7,.6);for(const o of this.contact||[])g.blob(o[0],o[1],o[2],o[3]??.8,o[4]);
    // gravel shows along the river and on its banks
    for(const r of RIVER)g.blob(r.x,r.z,r.w+2.2,.34,'g');
    // main road: a worn line everywhere, cut stone near the school. Side trails: narrow and faint
    const P=road();g.line(P.map(p=>[p[0],p[1]]),2.6,.95);for(let i=1;i<P.length;i++){const [x,z,s]=P[i];if((s==2||s==3||s==4)&&(z>104||z<12))g.line([P[i-1],P[i]],3.4,.75,'b')}for(const k in BRANCH)if(!VALLEY.includes(k))g.line(side(k),1.5,.6);
    // riders' roads: broad and trodden, with two wheel ruts
    for(const k of VALLEY){const Q=side(k),off=o=>Q.map((p,i)=>{const a=Q[Math.max(0,i-1)],b=Q[Math.min(Q.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[p[0]-(b[1]-a[1])/l*o,p[1]+(b[0]-a[0])/l*o]});g.line(off(0),4.2,.42);g.line(off(.8),.55,.8);g.line(off(-.8),.55,.8)}
    g.blob(0,326,5.5,.9,'g');g.blob(LOC.ridge[0],LOC.ridge[1],7,.45,'g');g.blob(LOC.pass[0],LOC.pass[1],15,.40,'g');for(let i=0;i<20;i++){const a=i/20*6.283;g.blob(LOC.summit[0]+Math.sin(a)*17,LOC.summit[1]+Math.cos(a)*17,3,.42,'g')}
    this.dress?.(g);g.done()}
  makeSeal(){const sP=LOC.summit;const g=[];const ring=(a,b)=>g.push(new THREE.RingGeometry(a,b,90));ring(13.6,14);ring(12.2,12.35);ring(7,7.3);for(let i=0;i<24;i++){const a=i/24*6.283,q=new THREE.PlaneGeometry(.16,1.0+.3*(i%3));q.rotateZ((i*37%11)*.3);q.translate(0,13,0);q.rotateZ(a);g.push(q);if(i%2){const t=new THREE.PlaneGeometry(.12,.7);t.rotateZ(1.2);t.translate(.1,12.95,0);t.rotateZ(a);g.push(t)}}for(let i=0;i<7;i++){const a=i/7*6.283,b=(i+3)/7*6.283,A=new THREE.Vector2(Math.cos(a)*12.2,Math.sin(a)*12.2),B=new THREE.Vector2(Math.cos(b)*12.2,Math.sin(b)*12.2),L=A.distanceTo(B),q=new THREE.PlaneGeometry(L,.13);q.rotateZ(Math.atan2(B.y-A.y,B.x-A.x));q.translate((A.x+B.x)/2,(A.y+B.y)/2,0);g.push(q)}
    this.seal=new THREE.Mesh(mergeGeometries(g).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:new THREE.Color(.5,1.8,4),transparent:true,opacity:.8,depthWrite:false,blending:THREE.AdditiveBlending,side:2,polygonOffset:true,polygonOffsetFactor:-4}));this.seal.position.set(sP[0],sP[2]+.42,sP[1]);this.scene.add(this.seal);}
  async props(){const L=k=>loadGLB(`/models/${k}/${k}_game.glb`);const K=['boulder_01','namaqualand_boulder_02','fern_02','Lantern_01','wine_barrel_01','horse_statue_01'];const G=await Promise.all(K.map(L)),M={};K.forEach((k,i)=>M[k]=G[i].scene);this.models=M;
    const WR=await(await fetch('/models/boulder_01/boulder_wrap.json')).json();
    const batch=(root,all,far,snow=1)=>{if(!all.length)return;root.updateMatrixWorld(true);let o=null;root.traverse(x=>{if(x.isMesh)o=x});o.geometry.computeBoundingSphere();const S=o.geometry.boundingSphere,opt={snow,round:S.center.toArray(),desat:.6,tint:snow<.5?[.50,.53,.56]:[.80,.83,.88],sharp:1.6},m=surface(o.material.clone(),opt);m.side=THREE.FrontSide;
      const list=all.map(a=>new THREE.Matrix4().multiplyMatrices(a,o.matrixWorld)),lv=(to,g,m)=>({to,parts:[{g,m,cast:true}]});let L;
      // the boulder_01 scan is loose triangles that no simplifier can thin out, so its far levels are a clean shell with the scan's colour baked on
      if(far=='wrap'){const w=surface(new THREE.MeshStandardMaterial({map:tex('boulder_wrap_diff',true),normalMap:tex('boulder_wrap_nor',false),normalScale:new THREE.Vector2(.8,.8),roughness:.92}),opt);L=[lv(16,o.geometry,m),lv(62,wrap(WR.mid),w),lv(420,wrap(WR.far),w)]}else L=[lv(26,o.geometry,m),lv(70,thin(o.geometry,.40,.01),m),lv(420,thin(o.geometry,.10,.05),m)];
      this.batches.push(new Batch(this.scene,list,L,{radius:S.radius}));this.lods.push(roll(list))};
    const ferns=(root,all)=>{root.updateMatrixWorld(true);root.traverse(o=>{if(!o.isMesh)return;this.batches.push(new Batch(this.scene,all.map(a=>new THREE.Matrix4().multiplyMatrices(a,o.matrixWorld)),[{to:60,parts:[{g:o.geometry,m:snowify(o.material.clone(),.8),cast:false}]}]))})};
    const mk=(x,y,z,s,r)=>new THREE.Matrix4().compose(new V3(x,y,z),new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-.25,.25),r??rr(0,6.28),rr(-.25,.25))),new V3(s,s,s));
    const size=o=>{const b=new THREE.Box3().setFromObject(o);return b.getSize(new V3())};
    const la=[],lb=[],lf=[],ra=[],rb=[];const sa=size(M.boulder_01),sb=size(M.namaqualand_boulder_02),ma=Math.max(sa.x,sa.z),mb=Math.max(sb.x,sb.z);
    for(let i=0;i<5200&&la.length+lb.length<520;i++){const x=rr(-190,190),z=rr(-470,390),d=corridor(x,z)[0];if(d<1.5||d>120||rnd()<d/140||valley(x,z)<9||riverAt(x,z).a<14)continue;if(Math.abs(x)<52&&z>2&&z<116)continue;const r=d<8?rr(.5,1.6):rr(1,5.5),y=this.ground(x,z)-r*.18,l=rnd()<.5;(l?la:lb).push(mk(x,y,z,r*2/(l?ma:mb)));(this.contact??=[]).push([x,z,r*1.7,.85]);if(r>.9)this.pw.createCollider(RAPIER.ColliderDesc.ball(r*.72).setTranslation(x,y+r*.35,z))}
    for(let i=0;i<900;i++){const r=RIVER[24+rnd()*(RIVER.length-26)|0],q=rr(-1,1),x=r.x+rr(-1,1)+q*r.w*.35,z=r.z+q*(r.w+1.6),R=riverAt(x,z),d=corridor(x,z)[0];if(R.a>R.w+1.8)continue;const big=d>7&&rnd()<.28,s=big?rr(.7,1.9):rr(.10,d<1?.24:.45);if(!big&&i%2)continue;const y=this.ground(x,z)-s*(big?.35:.25),l=rnd()<.5;(l?ra:rb).push(mk(x,y,z,s*2/(l?ma:mb)));if(big){this.contact.push([x,z,s*1.5,.6]);this.pw.createCollider(RAPIER.ColliderDesc.ball(s*.72).setTranslation(x,y+s*.35,z))}}
    batch(M.boulder_01,la,'wrap');batch(M.namaqualand_boulder_02,lb);batch(M.boulder_01,ra,'wrap',.45);batch(M.namaqualand_boulder_02,rb,0,.45);for(let i=0;i<900&&lf.length<170;i++){const x=rr(-70,70),z=rr(225,385),d=corridor(x,z)[0];if(d>1&&d<40)lf.push(mk(x,this.ground(x,z),z,rr(.9,1.7)))}ferns(M.fern_02,lf);
    const y=this.yard.y;const hs=size(M.horse_statue_01).y;for(const [x,z,r] of[[-7,93,.3],[7,93,-.3]]){const s=M.horse_statue_01.clone();s.scale.setScalar(3/hs);const g=this.ground(x,z);s.position.set(x,g+1.35,z);s.rotation.y=r;const base=new THREE.Mesh(uvBox(new THREE.BoxGeometry(2,2.2,3)),this.mats.trim);base.position.set(x,g+.25,z);base.rotation.y=r;base.castShadow=base.receiveShadow=true;s.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;snowify(o.material,.8)}});this.scene.add(s,base);this.pw.createCollider(RAPIER.ColliderDesc.cuboid(1,2,1.5).setTranslation(x,g+1.5,z))}
    // dynamic barrels + crates
    const bs=size(M.wine_barrel_01),bb=new THREE.Box3().setFromObject(M.wine_barrel_01),ctr=bb.getCenter(new V3());this.barrel=(x,yy,z)=>{const g=new THREE.Group(),m=M.wine_barrel_01.clone(),s=1.0/bs.y;m.scale.setScalar(s);m.position.copy(ctr).multiplyScalar(-s);m.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true});g.add(m);return this.dynamic(g,RAPIER.ColliderDesc.cylinder(.5,bs.x*s*.48).setDensity(90),x,yy+.52,z)};
    const cg=uvBox(new THREE.BoxGeometry(.9,.9,.9),1);this.crate=(x,yy,z)=>{const m=new THREE.Mesh(cg,this.mats.wood);m.castShadow=m.receiveShadow=true;return this.dynamic(m,RAPIER.ColliderDesc.cuboid(.45,.45,.45).setDensity(70),x,yy+.46,z)};
    for(const [x,z] of[[12,48],[13.1,48.4],[12.4,49.6],[13,66],[12.1,65]])this.barrel(x,y,z);this.barrel(12.6,y+1.05,48.9);for(let i=0;i<3;i++)for(let j=0;j<3-i;j++)this.crate(13.4,y+i*.95,60+j*1+i*.5);
    for(const [x,z] of[[4,322],[5,321.4],[-7,331],[-9,309]])this.barrel(x,this.ground(x,z),z);for(const [x,z] of[[9,333],[9.4,334.3],[-5,342]])this.crate(x,this.ground(x,z),z);
    const ls=size(M.Lantern_01).y;for(const [x,z] of[[-16,46],[-16,62],[18,75.5]]){const l=M.Lantern_01.clone();l.scale.setScalar(.6/ls);l.position.set(x,y,z);this.scene.add(l)}}
  dynamic(obj,desc,x,y,z){const body=this.pw.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x,y,z).setAngularDamping(.6).setLinearDamping(.1));this.pw.createCollider(desc.setFriction(.8).setRestitution(.15),body);this.scene.add(obj);const o={obj,body,home:new V3(x,y,z)};this.dyn.push(o);return o}
  removeDyn(o){this.scene.remove(o.obj);this.pw.removeRigidBody(o.body);this.dyn.splice(this.dyn.indexOf(o),1)}
  rock(p,r,v){this._rg??=[0,1,2].map(k=>{const g=new THREE.IcosahedronGeometry(1,4),q=g.attributes.position;for(let i=0;i<q.count;i++){const a=new V3().fromBufferAttribute(q,i).normalize();let f=1;for(let c=0;c<9;c++){const n=new V3(Math.sin(c*7+k*3),Math.cos(c*5+k),Math.sin(c*11+k*2)).normalize();f=Math.min(f,.78/Math.max(.01,a.dot(n)))}a.multiplyScalar(f*(1+fbm(a.x*2+k*9,a.y*2+a.z,3)*.25));q.setXYZ(i,a.x,a.y,a.z)}g.computeVertexNormals();return uvBox(g,.5)});const m=new THREE.Mesh(this._rg[Math.random()*3|0],this.mats.rock);m.scale.setScalar(r);m.castShadow=m.receiveShadow=true;const o=this.dynamic(m,RAPIER.ColliderDesc.ball(r*.82).setDensity(200),p.x,p.y,p.z);o.body.setLinvel(v,true);o.body.setAngvel({x:Math.random()*8-4,y:Math.random()*8-4,z:Math.random()*8-4},true);return o}
  async forest(r,q){const F=this.trees=new Forest(this,r,q,rnd);await F.load();const cells={};let n=0;for(let i=0;i<40000&&n<3000;i++){const X=rr(-300,300),Z=rr(-470,420),d=corridor(X,Z)[0];if(d<3.5||rnd()<d/260||valley(X,Z)<7.5||riverAt(X,Z).a<riverAt(X,Z).w+1.6||Math.hypot(X+98,Z-254)<18)continue;if(Math.abs(X)<50&&Z>4&&Z<114)continue;const y=this.ground(X,Z);if(y>205||fbm(X*.018,Z*.018,3)<-.16)continue;const sl=Math.abs(this.ground(X+2,Z)-y)+Math.abs(this.ground(X,Z+2)-y);if(sl>3.2)continue;if(Z<-300&&d<20)continue;n++;const k=(rnd()*3|0)+'_'+Math.floor(X/64)+'_'+Math.floor(Z/64);const e=new THREE.Euler(rr(-.04,.04),rr(0,6.3),rr(-.04,.04)),s=rr(.65,1.55);(cells[k]??=[]).push(new THREE.Matrix4().compose(new V3(X,y-.35,Z),new THREE.Quaternion().setFromEuler(e),new V3(s,s,s)));if(d<60)(this.contact??=[]).push([X,Z,1.5*s,.7]);if(d<30)this.pw.createCollider(RAPIER.ColliderDesc.capsule(3,.35).setTranslation(X,y+3,Z))}F.plant(cells);this.treeCount=n}
  // blend to a mood over seconds in play; jump when the story cuts (cutscene, fade, chapter start)
  // T: blend over that many seconds even inside a cutscene (a fast run still jumps); el = seconds before the first house burns
  mood(name,R,T=0,el=0){const M=MOODS[name],G=globalThis.G,cine=document.body.classList.contains('cine'),fade=R.final.m.uniforms.fade.value>.6;const slow=T>0&&this.M&&G?.running&&!fade,now=!slow&&(!this.M||!G||!G.running||cine||fade||!G.P.control||G.chI!==this.chI);this.chI=G?.chI;this.moodName=name;const l0=this.lum;this.lum={night:.10,burning:.16,dusk:.42,storm:.42,summit:.45}[name]||.9;this.T=slow?T:6;this.ease=slow?{l0,l1:this.lum,w0:G.windK??1,w1:M.wind??1}:null;if(slow)this.lum=l0;
    this.fromDisc=this.M?.disc;this.M=M;this.k=now?1:0;this.from=now?null:{...this.c,sc:this.c.sc.clone(),fog:this.c.fog.clone(),tint:this.c.tint.clone(),gS:[...this.c.gS],scol:[...this.c.scol]};this.fromSun=this.baseSun?.clone();this.toSun=new V3(...M.sun).normalize();this.drift=0;if(now)this.c=this.target(M);
    this.sky.mood(M,now);W.setMood(name,M,now,slow?T:7);{const V=this.fires.filter(x=>x.kind=='village'),P=G?.P?.p;if(slow&&M.burn&&P)V.sort((a,b)=>a.p.distanceTo(P)-b.p.distanceTo(P));V.forEach((x,i)=>{const w=slow&&M.burn;x.on=!!M.burn&&!w;x.g=w?0:1;x.wait=w?el+i/V.length*T*.75:0})}for(const x of this.fires)if(x.kind=='village');else if(x.kind=='window')x.on=name=='night'||name=='dusk'||name=='storm';const whole=name=='dusk'||name=='burning';this.regions.villageWhole.forEach(m=>m.visible=whole);this.regions.villageBurnt.forEach(m=>m.visible=!whole);
    // only chimneys follow the village: braziers stay as the story left them
    for(const f of this.fires)if(f.kind=='chimney')f.on=f.region!='villageWhole'&&f.region!='villageBurnt'||f.region==(whole?'villageWhole':'villageBurnt');
    if(now){this.farC?.set(1e6,0,0);this.apply(0)}}
  target(M){return{si:M.si,glow:M.glow,fd:M.fd,fh:M.fh??.025,fy:M.fy??20,exp:M.exp,sat:M.sat||1.02,glass:M.glass??1.2,env:M.env??1,stars:M.stars||0,sc:new THREE.Color(M.sc),fog:new THREE.Color(...M.fog),tint:new THREE.Color(...(M.tint||[1,1,1])),gS:M.over,sg:M.skyG,scol:M.scol||[1,1,1]}}
  apply(dt){const M=this.M,T=this.target(M),c=this.c,L=THREE.MathUtils.lerp,s=W.s;if(this.k<1){this.k=Math.min(1,this.k+dt/this.T);const E=this.ease;let e=this.k*this.k*(3-2*this.k);const F=this.from;
    // light fades by ratio, not by amount: a linear fall to dark would look sudden at its end
    if(E){const r=Math.min(1,Math.max(.1,(E.l1/E.l0)**2));if(r<.95)e=(1-r**e)/(1-r);this.lum=L(E.l0,E.l1,e);const g=globalThis.G;if(g){g.windK=L(E.w0,E.w1,e);if(g.fx)g.fx.lum=this.lum}}this.e=e;for(const n in T)if(typeof T[n]=='number')c[n]=L(F[n],T[n],e);else if(T[n].isColor)c[n].copy(F[n]).lerp(T[n],e);else c[n]=T[n].map((v,i)=>L(F[n][i],v,e));this.sky.u.k.value=e;this.baseSun=e<.5?this.fromSun:this.toSun}else{this.sky.u.k.value=1;this.baseSun=this.toSun}
    // houses catch one after another and their fires grow
    if(M.burn)for(const f of this.fires)if(f.wait>0){if((f.wait-=dt)<=0)f.on=true}else if(f.g<1)f.g=Math.min(1,f.g+dt/3.5);
    const dip=this.k<1?Math.abs(2*this.e-1):1;
    // the sun creeps along its arc while a mood lasts
    this.drift=Math.min(.16,this.drift+dt*.00035);const a=this.drift,b=this.baseSun;this.sunDir.set(b.x*Math.cos(a)-b.z*Math.sin(a),b.y,b.x*Math.sin(a)+b.z*Math.cos(a));this.sky.place(M,this.sky.u.pB.value);this.sky.u.pB.value.z+=a/(2*Math.PI);
    const over=s.cover,night=c.stars>0,sunK=s.sun*dip;this.sun.color.copy(c.sc);this.sun.intensity=c.si*sunK+W.flash*(night?1.2:2.2);if(W.flash>.05)this.sun.color.lerp(_fl,Math.min(1,W.flash));
    const u=Renderer.it.scenePass.m.uniforms,f=Renderer.it.final.m.uniforms;u.sun.value.copy(this.sunDir);u.sunC.value.copy(c.sc).multiplyScalar(c.glow*sunK*(1-over*.45));_c.copy(c.fog);const g=(_c.r+_c.g+_c.b)/3;_c.lerp(_g.setRGB(g*.93,g*.98,g*1.08),over*.6);u.fogC.value.copy(_c);u.fogD.value=c.fd*(.45+.55*s.fog);u.fogH.value=c.fh;u.fogY.value=c.fy;f.exp.value=c.exp;f.sat.value=c.sat*(1-over*.10);f.tint.value.copy(c.tint);this.mats.glass.emissiveIntensity=c.glass;this.mats.lamp.emissiveIntensity=2+c.glass*1.6;
    const pc=this.precip?.m.uniforms.col.value;if(pc){const l=(g*1.15+c.si*sunK*.13)*(1+W.flash*2);pc.setRGB(c.scol[0]*l,c.scol[1]*l,c.scol[2]*l);if(M.burn&&this.k>.4)pc.setRGB(...c.scol)}
    const up=this.sunDir.y*c.si*sunK,B=c.sg,sn=.25+.45*Math.min(1,W.settled);this.scene.environmentIntensity=c.env*(1+W.flash*1.5);
    this.sky.update(dt,{over:Math.max(0,over-.18)/.82,overG:c.gS,sunDir:this.sunDir,sunC:c.sc,disc:(this.k<1&&this.e<.5?this.fromDisc:M.disc)?dip:0,stars:c.stars,haze:_c,gnd:[0,1,2].map(i=>sn*(up/Math.PI*c.sc.toArray()[i]+B[i]*(1-over)*.75+c.gS[i]*over*.75))})}
  update(dt,focus,cam,q){const cine=globalThis.G?.cineOn||globalThis.G?.menuOn;camFade.value.set(cine?.9:2.6,cine||!focus?0:Math.max(0,cam.position.distanceTo(focus)-.4));const ld=q.lod||105;for(const b of this.batches)b.update(cam.position,b.tree?ld:q.name=='high'?1:.75);for(const l of this.lods){const d=Math.hypot(l.c.x-cam.position.x,l.c.z-cam.position.z);if(l.far){const n=d<(l.swap||ld),f=!n&&d<(l.max||1e9);for(const m of l.near)m.visible=n;for(const m of l.far)m.visible=f}else for(const m of l.near)m.visible=d<l.max}
    W.update(dt,cam.position.y,this.sunDir,this.M?.stars?.15:1);if(this.M)this.apply(dt);globalThis.G?.wind?.copy?.(this.wind);
    const S=this.sun,k=q.shadow;if(S.shadow.mapSize.x!=k)S.shadow.mapSize.set(k,k);const r=this.shadowR||46;Object.assign(S.shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:1,far:420});S.shadow.camera.updateProjectionMatrix();
    // snap to texels so shadows do not shimmer
    const z=this.sunDir,x=_x.set(0,1,0).cross(z).normalize(),y=_y.copy(z).cross(x),put=(L,R,n,D)=>{const t=2*R/n,a=Math.round(focus.dot(x)/t)*t,b=Math.round(focus.dot(y)/t)*t,c=focus.dot(z);L.target.position.set(0,0,0).addScaledVector(x,a).addScaledVector(y,b).addScaledVector(z,c);L.position.copy(L.target.position).addScaledVector(z,D)};put(S,r,k,210);
    if(this.sunFar&&(this.farC.distanceTo(focus)>45||this.farD.angleTo(z)>.012)){put(this.sunFar,250,q.far,450);this.farC.copy(focus);this.farD.copy(z);this.sunFar.shadow.needsUpdate=true}
    for(const o of this.dyn){const p=o.body.translation(),w=o.body.rotation();o.obj.position.set(p.x,p.y,p.z);o.obj.quaternion.set(w.x,w.y,w.z,w.w);if(p.y<-60||p.y<this.ground(p.x,p.z)-6){o.body.setTranslation({x:p.x,y:this.ground(p.x,p.z)+1,z:p.z},true);o.body.setLinvel({x:0,y:0,z:0},true)}if(o.life!=null&&(o.life-=dt)<1.2){o.obj.scale.multiplyScalar(Math.max(0,1-dt*3))}}
    for(const o of[...this.dyn])if(o.life<=0)this.removeDyn(o);const P=globalThis.G?.P;if(P){envU[24]=P.p.x;envU[25]=P.p.y;envU[26]=P.p.z}
    W.water=this.water.near(cam.position);this.trail?.update(dt,Renderer.it.r,focus);this.precip.update(dt,cam,!!this.M?.burn&&this.k>.4);this.birds.update(dt,cam.position,!!this.M&&!this.M.stars&&this.moodName!='storm',this.ground(focus.x,focus.z));this.grass?.update(cam.position);this.seal.material.opacity=.55*(1+.25*Math.sin(performance.now()*.002))}
}
const _c=new THREE.Color(),_g=new THREE.Color(),_fl=new THREE.Color('#bcd0ff'),_x=new V3(),_y=new V3();
// sky: which photographed sky, skyG its gain per channel, over = colour of overcast that rolls in, settled = lying snow, fd = haze per metre
export const MOODS={
  dawn:{sky:'dawn',skyG:[.60,.56,.60],over:[.34,.35,.38],env:1,sun:[.55,.32,.6],sc:'#ffbe86',si:4.6,glow:.42,fog:[.30,.325,.38],fd:.0012,tint:[1.03,1,.95],sat:1.0,exp:.90,settled:.66,disc:1,glass:.9},
  day:{sky:'day',skyG:[.50,.53,.60],over:[.55,.58,.63],env:1,sun:[.5,.62,.45],sc:'#fff0dc',si:5.0,glow:.22,fog:[.42,.50,.62],fd:.0008,exp:.74,settled:.85,disc:1,glass:.45},
  dusk:{sky:'dusk',skyG:[.30,.26,.30],over:[.17,.16,.19],env:1.1,sun:[-.65,.20,.45],sc:'#ff8a4c',si:3.9,glow:.42,fog:[.17,.145,.165],fd:.0016,tint:[1.04,1.0,.94],sat:.98,exp:1.12,settled:.62,glass:2.0,wind:1.6,disc:1},
  night:{sky:'dusk',skyG:[.012,.018,.036],over:[.016,.022,.036],env:1.6,sun:[-.4,.6,.35],sc:'#9db8ff',si:.95,glow:.03,fog:[.015,.022,.040],fd:.0018,exp:1.75,tint:[.92,.98,1.12],sat:.92,settled:.85,scol:[.8,.9,1.2],glass:2.1,stars:.10},
  burning:{sky:'storm',skyG:[.040,.022,.018],over:[.05,.026,.02],env:1.2,sun:[-.4,.6,.35],sc:'#8fa8ff',si:.42,glow:.03,fog:[.060,.034,.024],fd:.0042,sat:.95,exp:1.45,tint:[1.06,.98,.93],scol:[2.4,.7,.18],settled:.45,glass:2,burn:true,wind:2.2,stars:.001},
  storm:{sky:'storm',skyG:[.34,.37,.43],over:[.30,.33,.39],env:1,sun:[.3,.5,.55],sc:'#c4d4ee',si:1.6,glow:.10,fog:[.20,.225,.275],fd:.0017,exp:1.05,tint:[.96,.99,1.05],sat:.92,settled:.95,wind:5,glass:1.3},
  summit:{sky:'dusk',skyG:[.42,.35,.36],over:[.26,.24,.27],env:1.05,sun:[-.5,.24,-.72],sc:'#ff8450',si:4.3,glow:.40,fog:[.215,.175,.185],fd:.0011,fy:120,tint:[1.04,1.0,.92],sat:.98,exp:1.0,settled:.80,wind:4,disc:1}};
