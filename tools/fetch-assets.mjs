// Downloads CC0 assets from Poly Haven (polyhaven.com/license) into public/. Skips files already present.
import fs from 'fs';import path from 'path';import {createHash} from 'crypto';
const root=path.resolve(import.meta.dirname,'../public');
const TEX=['snow_02','snow_field_aerial','rock_face_03','aerial_rocks_02','rocky_terrain_02','forrest_ground_01','medieval_blocks_03','stone_brick_wall_001','castle_wall_slates','floor_tiles_02','roof_09','weathered_brown_planks','brown_leather','leather_red_02','fabric_pattern_07'];
const MOD=['boulder_01','namaqualand_boulder_02','rock_moss_set_01','fern_02','Lantern_01','wine_barrel_01','antique_katana_01','horse_statue_01'];
const HDR=['kiara_1_dawn','alps_field'];
const H={headers:{'User-Agent':'asset-fetcher/1.0'}};let total=0;
const jobs=[];
async function get(f,out){ if(!path.resolve(out).startsWith(root))throw Error('bad path '+out);
 if(fs.existsSync(out)&&fs.statSync(out).size===f.size){total+=f.size;return}
 const r=await fetch(f.url,H);if(!r.ok)throw Error(f.url+' '+r.status);const b=Buffer.from(await r.arrayBuffer());
 if(f.md5&&createHash('md5').update(b).digest('hex')!==f.md5)throw Error('md5 '+f.url);
 fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,b);total+=b.length}
const files=async k=>(await fetch('https://api.polyhaven.com/files/'+k,H)).json();
await Promise.all([
 ...TEX.map(async k=>{const f=await files(k);for(const [m,n] of [['Diffuse','diff'],['nor_gl','nor'],['arm','arm']]){const e=(f[m]||(m==='Diffuse'&&(f.col_1||f.coll1)))?.['1k']?.jpg;if(!e){console.log('MISSING',k,m,Object.keys(f).join());continue}jobs.push([e,`${root}/tex/${k}_${n}.jpg`])}}),
 ...MOD.map(async k=>{const f=await files(k);const e=f.gltf['1k'].gltf;jobs.push([e,`${root}/models/${k}/${k}.gltf`]);for(const [p,i] of Object.entries(e.include))jobs.push([i,`${root}/models/${k}/${p}`])}),
 ...HDR.map(async k=>{const f=await files(k);jobs.push([f.hdri['2k'].hdr,`${root}/hdri/${k}.hdr`])})]);
let i=0;const bad=[];await Promise.all(Array.from({length:8},async()=>{while(i<jobs.length){const [f,o]=jobs[i++];try{await get(f,o)}catch(e){bad.push(e.message)}}}));
console.log(jobs.length,'files',(total/1e6).toFixed(1)+'MB','failed:',bad);process.exit(bad.length?1:0);
