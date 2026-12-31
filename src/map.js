// The map: a round one in the corner that turns with the view, a large one on M, and one waypoint set by the player.
// installMap(g) once after loading. It only reads the game (g.marker, g.foeMark, g.enemies, g.npc, g.horse); the player's own waypoint is g.way, never g.marker.
import * as THREE from 'three';
import {PATH,BRANCH,LOC,RIVER,TARN,heightAt,corridor,riverAt} from './terrain.js';
const X0=-240,X1=220,Z0=-450,Z1=390,S=2.2,W=Math.round((X1-X0)*S),H=Math.round((Z1-Z0)*S),clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const GOLD='#e6bd70',TEAL='#5fd0c4',RED='#d8412f',FRIEND='#8fc3ee';
// name, x, z, first chapter in which it is written on the map
const PLACES=[['Dunhollow',...LOC.village,0],['Highmere Academy',...LOC.academy,1],['Goblin camp',...BRANCH.hollow[2],2],['The muster field',...BRANCH.muster[2],4],['The ford',...BRANCH.muster[3],4],['The ridge',...LOC.ridge,3],['The high pass',...LOC.pass,3],['The summit',...LOC.summit,3]].map(p=>({n:p[0],x:p[1],z:p[2],ch:p.at(-1)}));
// ---- the trails as lines, with the same bends as in terrain.js
const TRAILS=[];{const add=(a,b,w)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(2,Math.ceil(L/4)),l=[];for(let i=0;i<=n;i++){const t=i/n;l.push([a[0]+(b[0]-a[0])*t+(w?Math.sin(t*Math.PI*2)*w:0),a[1]+(b[1]-a[1])*t])}TRAILS.push(l)};
  for(let i=0;i<PATH.length-1;i++)add(PATH[i],PATH[i+1],i>1&&i!=3?3:0);for(const k in BRANCH)for(let i=0;i<BRANCH[k].length-1;i++)add(BRANCH[k][i],BRANCH[k][i+1],-2.5)}
const N=[],E=[];{const at=new Map(),node=p=>{const k=Math.round(p[0]*10)+','+Math.round(p[1]*10);if(!at.has(k)){at.set(k,N.length);N.push(p);E.push([])}return at.get(k)};for(const l of TRAILS)for(let i=1;i<l.length;i++){const a=node(l[i-1]),b=node(l[i]),d=Math.hypot(N[a][0]-N[b][0],N[a][1]-N[b][1]);E[a].push([b,d]);E[b].push([a,d])}}
// the way from one point to another along the trails; straight on when both are close together
export function route(ax,az,bx,bz){const near=(x,z)=>{let m=1e9,k=0;for(let i=0;i<N.length;i++){const d=Math.hypot(N[i][0]-x,N[i][1]-z);if(d<m){m=d;k=i}}return[k,m]},D=Math.hypot(ax-bx,az-bz),[a]=near(ax,az),[b]=near(bx,bz);if(D<28||a==b)return[[ax,az],[bx,bz]];
  const d=new Float64Array(N.length).fill(1e9),from=new Int32Array(N.length).fill(-1),done=new Uint8Array(N.length);d[a]=0;for(;;){let u=-1,m=1e9;for(let i=0;i<N.length;i++)if(!done[i]&&d[i]<m){m=d[i];u=i}if(u<0||u==b)break;done[u]=1;for(const[v,l]of E[u])if(d[u]+l<d[v]){d[v]=d[u]+l;from[v]=u}}
  const L=[];for(let u=b;u>=0;u=from[u])L.push(N[u]);L.reverse();
  // do not walk back to a point of the trail that is already behind, nor past the goal and back
  while(L.length>1&&Math.hypot(L[1][0]-ax,L[1][1]-az)<Math.hypot(L[1][0]-L[0][0],L[1][1]-L[0][1])+1)L.shift();while(L.length>1&&Math.hypot(L.at(-2)[0]-bx,L.at(-2)[1]-bz)<Math.hypot(L.at(-2)[0]-L.at(-1)[0],L.at(-2)[1]-L.at(-1)[1])+1)L.pop();
  return[[ax,az],...L,[bx,bz]]}
export const length=L=>{let s=0;for(let i=1;i<L.length;i++)s+=Math.hypot(L[i][0]-L[i-1][0],L[i][1]-L[i-1][1]);return s};
// ---- the drawn sheet: shaded hills, contour lines, woods, water, trails and walls, painted once in short slices
async function paint(w){const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),G=3,nx=Math.ceil((X1-X0)/G)+1,nz=Math.ceil((Z1-Z0)/G)+1,h=new Float32Array(nx*nz);let t=performance.now();const rest=async()=>{if(performance.now()-t>7){await new Promise(r=>setTimeout(r,12));t=performance.now()}};
  for(let j=0;j<nz;j++){for(let i=0;i<nx;i++)h[j*nx+i]=heightAt(X0+i*G,Z0+j*G);await rest()}
  const hy=(px,pz)=>{const u=clamp((px-X0)/G,0,nx-1.001),v=clamp((pz-Z0)/G,0,nz-1.001),i=u|0,j=v|0,a=u-i,b=v-j,k=j*nx+i;return(h[k]*(1-a)+h[k+1]*a)*(1-b)+(h[k+nx]*(1-a)+h[k+nx+1]*a)*b};
  const im=x.createImageData(W,H),D=im.data;let sd=7;const rnd=()=>(sd=sd*16807%2147483647)/2147483647;
  for(let j=0;j<H;j++){for(let i=0;i<W;i++){const px=X0+i/S,pz=Z0+j/S,y=hy(px,pz),dx=hy(px+2,pz)-hy(px-2,pz),dz=hy(px,pz+2)-hy(px,pz-2),l=Math.hypot(dx,4,dz),lit=clamp((-dx*-.62+4*.72+dz*.30)/l,0,1.1),high=clamp((y-30)/150,0,1),st=Math.hypot(dx,dz)/4;
      let r=201+22*high,g=184+30*high,b=148+56*high;const s=.55+.55*lit;r*=s;g*=s;b*=s*1.02;
      const e=y/10,f=Math.abs(e-Math.round(e))*10/Math.max(.05,st)*S;if(f<.8&&st>.04){const k=Math.round(e)%5==0?.70:.86;r*=k;g*=k;b*=k}
      const n=(rnd()-.5)*9;D.set([r+n,g+n,b+n,255],(j*W+i)*4)}await rest()}
  x.putImageData(im,0,0);const X=q=>(q-X0)*S,Z=q=>(q-Z0)*S;x.lineCap=x.lineJoin='round';
  const line=(L,s,w_,dash=[])=>{x.strokeStyle=s;x.lineWidth=w_;x.setLineDash(dash);x.beginPath();L.forEach((p,i)=>i?x.lineTo(X(p[0]),Z(p[1])):x.moveTo(X(p[0]),Z(p[1])));x.stroke();x.setLineDash([])};
  // water: a dark bank under a blue bed, as wide as the river really is
  for(const[k,s]of[[1.5,'#4d6470'],[0,'#7fa2b1']]){x.strokeStyle=s;for(let i=1;i<RIVER.length;i++){const a=RIVER[i-1],b=RIVER[i];x.lineWidth=(a.w*2+k)*S*.9;x.beginPath();x.moveTo(X(a.x),Z(a.z));x.lineTo(X(b.x),Z(b.z));x.stroke()}x.fillStyle=s;x.beginPath();x.arc(X(TARN.x),Z(TARN.z),(TARN.r+k*.6)*S,0,7);x.fill()}
  // firs where there are woods: off the trails and not on the steepest ground
  for(let i=0;i<5200;i++){const px=X0+rnd()*(X1-X0),pz=Z0+rnd()*(Z1-Z0),d=corridor(px,pz)[0],y=hy(px,pz),st=Math.hypot(hy(px+2,pz)-hy(px-2,pz),hy(px,pz+2)-hy(px,pz-2))/4;if(i%60==0)await rest();if(d<7||st>.95||y>150||Math.abs(px)<48&&pz>4&&pz<112||riverAt(px,pz).a<12||rnd()<y/210)continue;const a=X(px),b=Z(pz),q=2.6+rnd()*1.8;x.fillStyle='#4a5340b8';x.beginPath();x.moveTo(a,b-q*1.7);x.lineTo(a+q*.72,b+q*.4);x.lineTo(a-q*.72,b+q*.4);x.fill()}
  for(const l of TRAILS)line(l,'#5a4128b0',6);for(const l of TRAILS)line(l,'#ead9b0',3.4);
  const R=w.rec||{};x.fillStyle='#d9c8a0';if(R.walls?.length){const p=R.walls.flatMap(q=>[[q[0],q[1]],[q[2],q[3]]]),xs=p.map(q=>q[0]),zs=p.map(q=>q[1]);x.globalAlpha=.75;x.fillRect(X(Math.min(...xs)),Z(Math.min(...zs)),(Math.max(...xs)-Math.min(...xs))*S,(Math.max(...zs)-Math.min(...zs))*S);x.globalAlpha=1}
  const box=(cx,cz,a,b,ry,f)=>{x.save();x.translate(X(cx),Z(cz));x.rotate(-ry);x.fillStyle=f;x.strokeStyle='#33261a';x.lineWidth=1.4;x.fillRect(-a*S/2,-b*S/2,a*S,b*S);x.strokeRect(-a*S/2,-b*S/2,a*S,b*S);x.restore()};
  for(const q of R.walls||[])line([[q[0],q[1]],[q[2],q[3]]],'#33261a',6);if(R.walls?.length){box(-29,54,15,36,0,'#7c5a43');box(31,58,11,42,0,'#7c5a43');x.strokeStyle='#6b5338';x.lineWidth=1.5;x.beginPath();x.arc(X(0),Z(56),9.6*S,0,7);x.stroke()}
  for(const q of R.towers||[]){x.fillStyle='#8a6a50';x.strokeStyle='#33261a';x.lineWidth=2;x.beginPath();x.arc(X(q.x),Z(q.z),q.r*S,0,7);x.fill();x.stroke()}for(const q of R.cottages||[])box(q.x,q.z,q.w,q.d,q.ry,'#7c5a43');
  for(const q of[...(R.columns||[]),...(R.pillars||[])]){x.fillStyle='#4b4036';x.fillRect(X(q.x)-2.5,Z(q.z)-2.5,5,5)}
  {const v=x.createRadialGradient(W/2,H/2,H*.25,W/2,H/2,H*.62);v.addColorStop(0,'#4a2f1500');v.addColorStop(1,'#4a2f1590');x.fillStyle=v;x.fillRect(0,0,W,H)}return c}
const CSS=`#mini{right:30px;top:28px;width:190px;text-align:center;font-size:13px;text-shadow:0 1px 4px #000}#mini canvas{display:block;width:190px;height:190px}#mini p{margin-top:4px}#mini kbd{margin-right:6px}
#way{left:0;top:0;text-align:center;font-size:13px;text-shadow:0 1px 4px #000;display:none;will-change:transform}#way s{display:block;width:13px;height:13px;margin:0 auto 5px;background:${TEAL};border-radius:50% 50% 50% 0;transform:rotate(-45deg);box-shadow:0 0 10px #5fd0c4aa}
#map{inset:0;display:none;pointer-events:auto;background:#07090c}#map.on{display:block}#map canvas{position:absolute;inset:0;width:100%;height:100%;cursor:crosshair}#map header{position:absolute;left:34px;top:26px;max-width:340px;text-shadow:0 1px 6px #000,0 0 14px #000;pointer-events:none}#map header small{color:#d9b36c;font-size:14px}#map header p{font-size:21px;line-height:1.3}
#map footer{position:absolute;left:34px;right:34px;bottom:26px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;pointer-events:none}#map footer button{pointer-events:auto;font-size:16px;padding:9px 16px}#map footer span{margin-left:auto;background:#0b0d10cc;padding:9px 16px;font-size:15px}#map button[disabled]{opacity:.4;cursor:default}
@media(max-height:620px){#mini,#mini canvas{width:140px}#mini canvas{height:140px}}`;
export function installMap(g){if(g.map)return g.map;const st=document.createElement('style');st.textContent=CSS;document.head.append(st);const el=(t,p,h='')=>{const e=document.createElement(t);e.innerHTML=h;p.append(e);return e},$=s=>document.querySelector(s);
  const mini=el('div',$('#hud'),'<canvas></canvas><p><kbd>M</kbd>Map</p>');mini.id='mini';const wayEl=el('div',$('#hud'),'<s></s><span></span>');wayEl.id='way';
  const big=el('div',$('#ui'),'<canvas></canvas><header><small></small><p></p></header><footer><button>Close</button><button>Show Arin</button><button>Remove waypoint</button><span>Click: set waypoint &nbsp; Drag: move &nbsp; Wheel: zoom &nbsp; M: close</span></footer>');big.id='map';
  const mc=mini.firstChild,bc=big.firstChild,[bClose,bMe,bDel]=big.querySelectorAll('button');let sheet=null,open=false,last=0,R=null,rt=0,V={x:0,z:0,k:3},drag=null;g.way=null;paint(g.w).then(c=>{sheet=c;if(open)drawBig()}).catch(e=>console.error('map',e));
  const goal=()=>g.marker||g.foeMark?.()||null,foes=()=>(g.enemies||[]).filter(e=>!e.dead&&e.p),friends=()=>Object.values(g.npc||{}).filter(n=>n.p&&n.h?.root?.visible);
  const heading=()=>g.P.yaw,target=()=>g.way||g.marker;
  const way=(p)=>{g.way=p?new THREE.Vector3(p[0],g.w.ground(p[0],p[1])+2.2,p[1]):null;R=null;bDel.disabled=!p;g.sound?.play?.('ui')};bDel.disabled=true;
  const path=()=>{const T=target(),P=g.P.p;if(!T)return R=null;const now=performance.now();if(!R||R.T!==T||R.tx!=T.x||R.tz!=T.z||now-rt>700){rt=now;R={T,tx:T.x,tz:T.z,L:route(P.x,P.z,T.x,T.z)}}else R.L[0]=[P.x,P.z];return R};
  // ---- marks shared by both maps; T turns a place into canvas pixels
  const dot=(x,p,r,f)=>{x.fillStyle=f;x.strokeStyle='#14100c';x.lineWidth=r*.4;x.beginPath();x.arc(p[0],p[1],r,0,7);x.fill();x.stroke()},dia=(x,p,r,f)=>{x.fillStyle=f;x.strokeStyle='#14100c';x.lineWidth=r*.3;x.beginPath();x.moveTo(p[0],p[1]-r);x.lineTo(p[0]+r,p[1]);x.lineTo(p[0],p[1]+r);x.lineTo(p[0]-r,p[1]);x.closePath();x.fill();x.stroke()},
    pin=(x,p,r,f)=>{x.fillStyle=f;x.strokeStyle='#14100c';x.lineWidth=r*.3;x.beginPath();x.moveTo(p[0],p[1]);x.bezierCurveTo(p[0]-r*1.5,p[1]-r*1.5,p[0]-r,p[1]-r*3,p[0],p[1]-r*3);x.bezierCurveTo(p[0]+r,p[1]-r*3,p[0]+r*1.5,p[1]-r*1.5,p[0],p[1]);x.fill();x.stroke();x.fillStyle='#14100c';x.beginPath();x.arc(p[0],p[1]-r*1.95,r*.42,0,7);x.fill()},
    arrow=(x,p,a,r)=>{x.save();x.translate(p[0],p[1]);x.rotate(a);x.fillStyle='#fff6df';x.strokeStyle='#14100c';x.lineWidth=r*.24;x.beginPath();x.moveTo(0,-r*1.25);x.lineTo(r*.85,r);x.lineTo(0,r*.5);x.lineTo(-r*.85,r);x.closePath();x.fill();x.stroke();x.restore()},
    trail=(x,L,T,f,w)=>{x.setLineDash([w*.1,w*2.1]);x.lineCap='round';for(const[c,q]of[['#14100c',w*1.7],[f,w]]){x.strokeStyle=c;x.lineWidth=q;x.beginPath();L.forEach((p,i)=>{const s=T(p[0],p[1]);i?x.lineTo(s[0],s[1]):x.moveTo(s[0],s[1])});x.stroke()}x.setLineDash([])};
  // ---- small map: what lies ahead is up
  const drawMini=()=>{const px=mc.clientWidth*(Math.min(2,devicePixelRatio)||1)|0;if(!px)return;if(mc.width!=px)mc.width=mc.height=px;const x=mc.getContext('2d'),c=px/2,r=c-px*.035,P=g.P.p,k=r/(g.P.horse?80:58),a=g.yaw,ca=Math.cos(a),sa=Math.sin(a),u=px/190;x.clearRect(0,0,px,px);
    const T=(wx,wz)=>{const dx=(wx-P.x)*k,dz=(wz-P.z)*k;return[c+dx*ca-dz*sa,c+dx*sa+dz*ca]},edge=p=>{const dx=p[0]-c,dy=p[1]-c,l=Math.hypot(dx,dy),m=r-7*u;return l>m?[c+dx/l*m,c+dy/l*m,1]:p};
    x.save();x.beginPath();x.arc(c,c,r,0,7);x.clip();x.fillStyle='#8d7d60';x.fillRect(0,0,px,px);if(sheet){x.translate(c,c);x.rotate(a);x.scale(k/S,k/S);x.drawImage(sheet,-(P.x-X0)*S,-(P.z-Z0)*S);x.setTransform(1,0,0,1,0,0)}const q=path();if(q)trail(x,q.L,T,g.way?TEAL:GOLD,3*u);x.restore();
    x.strokeStyle='#14100c';x.lineWidth=5*u;x.beginPath();x.arc(c,c,r,0,7);x.stroke();x.strokeStyle='#b8985c';x.lineWidth=2*u;x.stroke();
    const inside=(p)=>Math.hypot(p[0]-c,p[1]-c)<r-4*u;for(const n of friends()){const p=T(n.p.x,n.p.z);if(inside(p))dot(x,p,3.6*u,FRIEND)}const h=g.horse?.main;if(h&&!g.P.horse){const p=T(h.p.x,h.p.z);if(inside(p))dot(x,p,3.6*u,'#b98a5a')}
    for(const e of foes()){const p=edge(T(e.p.x,e.p.z));dot(x,p,(e.boss?6:p[2]?3:4.2)*u,RED)}
    const G=goal();if(G)dia(x,edge(T(G.x,G.z)),7*u,GOLD);if(g.way){const p=edge(T(g.way.x,g.way.z));p[2]?dot(x,p,5*u,TEAL):pin(x,p,5.5*u,TEAL)}arrow(x,[c,c],a-heading()+Math.PI,7.5*u);
    const n=[c+Math.sin(a)*r,c-Math.cos(a)*r];x.fillStyle='#14100c';x.beginPath();x.arc(n[0],n[1],8*u,0,7);x.fill();x.fillStyle='#f3e6c4';x.font=`${12*u}px Georgia,serif`;x.textAlign='center';x.textBaseline='middle';x.fillText('N',n[0],n[1]+.5*u)};
  // ---- large map: north is up
  const view=()=>{const k=devicePixelRatio||1;return{w:bc.clientWidth,h:bc.clientHeight,d:k}},fit=()=>{const v=view();V.k=clamp(V.k,Math.max(v.h/(Z1-Z0),.5),9);const hw=v.w/2/V.k,hh=v.h/2/V.k;V.x=hw*2>X1-X0?(X0+X1)/2:clamp(V.x,X0+hw,X1-hw);V.z=hh*2>Z1-Z0?(Z0+Z1)/2:clamp(V.z,Z0+hh,Z1-hh)};
  const toMap=(sx,sy)=>{const v=view();return[V.x+(sx-v.w/2)/V.k,V.z+(sy-v.h/2)/V.k]};
  function drawBig(){fit();const v=view(),x=bc.getContext('2d');if(bc.width!=v.w*v.d|0||bc.height!=v.h*v.d|0){bc.width=v.w*v.d;bc.height=v.h*v.d}x.setTransform(v.d,0,0,v.d,0,0);x.fillStyle='#07090c';x.fillRect(0,0,v.w,v.h);const T=(a,b)=>[v.w/2+(a-V.x)*V.k,v.h/2+(b-V.z)*V.k],o=T(X0,Z0);
    if(sheet){x.imageSmoothingQuality='high';x.drawImage(sheet,o[0],o[1],(X1-X0)*V.k,(Z1-Z0)*V.k);x.strokeStyle='#b8985c';x.lineWidth=2;x.strokeRect(o[0],o[1],(X1-X0)*V.k,(Z1-Z0)*V.k)}else{x.fillStyle='#e9e4d8';x.font='20px Georgia,serif';x.textAlign='center';x.fillText('The map is being drawn',v.w/2,v.h/2)}
    const P=g.P.p,q=path();if(q)trail(x,q.L,T,g.way?TEAL:GOLD,4);
    x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';const f=clamp(13+V.k*1.6,15,24);x.font=`italic ${f}px "Palatino Linotype",Palatino,Georgia,serif`;for(const p of PLACES)if((g.chI??0)>=p.ch){const s=T(p.x,p.z);s[1]-=26+V.k*2;x.strokeStyle='#efe2c0e0';x.lineWidth=5;x.strokeText(p.n,s[0],s[1]);x.fillStyle='#2b1d10';x.fillText(p.n,s[0],s[1])}
    for(const n of friends())dot(x,T(n.p.x,n.p.z),5,FRIEND);const h=g.horse?.main;if(h&&!g.P.horse)dot(x,T(h.p.x,h.p.z),5,'#b98a5a');for(const e of foes())dot(x,T(e.p.x,e.p.z),e.boss?9:5.5,RED);const G=goal();if(G)dia(x,T(G.x,G.z),11,GOLD);if(g.way)pin(x,T(g.way.x,g.way.z),9,TEAL);arrow(x,T(P.x,P.z),Math.PI-heading(),12);
    // legend and compass
    const L=[['Arin',p=>arrow(x,p,0,7)],['Goal',p=>dia(x,p,7,GOLD)],['Your waypoint',p=>pin(x,[p[0],p[1]+8],5.5,TEAL)],['Friends',p=>dot(x,p,5,FRIEND)],['Horse',p=>dot(x,p,5,'#b98a5a')],['Enemies',p=>dot(x,p,5,RED)]],lx=v.w-178;x.fillStyle='#0b0d10cc';x.fillRect(lx,26,144,L.length*25+18);x.font='15px "Palatino Linotype",Georgia,serif';x.textAlign='left';L.forEach((l,i)=>{const y=48+i*25;l[1]([lx+20,y]);x.fillStyle='#e9e4d8';x.fillText(l[0],lx+38,y+1)});
    big.querySelector('header small').textContent=g.chName||'';const t=g.way||null,d=t?Math.round(length(route(P.x,P.z,t.x,t.z))):0,ob=$('#obj').classList.contains('on')?$('#obj p').textContent:'';big.querySelector('header p').textContent=ob||'';if(t)bDel.textContent=`Remove waypoint (${d} m)`;else bDel.textContent='Remove waypoint'}
  const me=()=>{V.x=g.P.p.x;V.z=g.P.p.z};
  const show=()=>{if(open||!g.running||g.menuOn||g.cineOn||g.paused||g.choosing||g.vid||!g.P.control)return;open=true;g.menuOn=g.paused=true;for(const k in g.input)if(k!='lk')g.input[k]=false;document.exitPointerLock?.();$('#hud').classList.remove('on');big.classList.add('on');me();const T=target();if(T){const d=Math.max(Math.abs(T.x-V.x)/innerWidth,Math.abs(T.z-V.z)/innerHeight);V.x=(V.x+T.x)/2;V.z=(V.z+T.z)/2;V.k=clamp(.62/Math.max(d,1e-3),1.4,3.6)}else V.k=3;drawBig();g.sound?.play?.('ui')};
  const hide=()=>{if(!open)return;open=false;drag=null;big.classList.remove('on');g.menuOn=g.paused=false;g.last=performance.now();g.touched=g.last;$('#hud').classList.add('on');g.lockMouse();g.sound?.play?.('ui')};
  addEventListener('keydown',e=>{if(e.repeat)return;if(open){e.stopImmediatePropagation();if(['KeyM','Escape','Tab'].includes(e.code)){e.preventDefault();hide()}return}if(e.code=='KeyM')show()},true);
  const stop=e=>e.stopPropagation();for(const n of['mousedown','mouseup','click','contextmenu'])big.addEventListener(n,e=>{stop(e);if(n=='contextmenu')e.preventDefault()});
  big.addEventListener('wheel',e=>{stop(e);const a=toMap(e.clientX,e.clientY);V.k*=Math.exp(-Math.sign(e.deltaY)*.18);fit();const b=toMap(e.clientX,e.clientY);V.x+=a[0]-b[0];V.z+=a[1]-b[1];drawBig()},{passive:true});
  bc.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,vx:V.x,vz:V.z,b:e.button,m:false};bc.setPointerCapture?.(e.pointerId)});bc.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.m=true;if(drag.m){V.x=drag.vx-dx/V.k;V.z=drag.vz-dy/V.k;drawBig()}});
  bc.addEventListener('pointerup',e=>{const d=drag;drag=null;if(!d||d.m)return;if(d.b==2)way(null);else if(d.b==0){const p=toMap(e.clientX,e.clientY);if(g.way){const s=Math.hypot(g.way.x-p[0],g.way.z-p[1])*V.k;if(s<16){way(null);drawBig();return}}if(p[0]>X0&&p[0]<X1&&p[1]>Z0&&p[1]<Z1)way(p)}drawBig()});bc.addEventListener('pointercancel',()=>drag=null);
  bClose.onclick=hide;bMe.onclick=()=>{me();drawBig()};bDel.onclick=()=>{way(null);drawBig()};addEventListener('resize',()=>open&&drawBig());
  // ---- every frame: the waypoint in the world, and the small map 15 times a second
  const old=g.ui.update.bind(g.ui);g.ui.update=()=>{old();const w=g.way,P=g.P.p;let on=false;if(w&&!g.cineOn){const d=Math.hypot(w.x-P.x,w.z-P.z);if(d<5){way(null);g.ui.hint('You have reached your waypoint',3);g.sound?.play?.('chime')}else{on=true;const v=w.clone().applyMatrix4(g.cam.matrixWorldInverse),p=v.z<0&&g.ui.proj(w),x=p?clamp(p[0],50,innerWidth-50):v.x>0?innerWidth-60:60,y=p?clamp(p[1],70,innerHeight-130):innerHeight*.5;wayEl.style.transform=`translate(${x-20}px,${y-20}px)`;wayEl.lastChild.textContent=Math.round(d)+' m'}}wayEl.style.display=on?'block':'none';
    const n=performance.now();if(!g.cineOn&&n-last>66){last=n;drawMini()}};
  return g.map={show,hide,way,view:V,get open(){return open},get ready(){return!!sheet}}}
