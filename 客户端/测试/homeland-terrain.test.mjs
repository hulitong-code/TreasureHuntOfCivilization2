import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {generateValley} from '../源码/valley.js';
import {valleySize,valleySpan,homelandSpan,metersPerUnit,worldPerUnit} from '../源码/valley-size.js';
import {createRequire} from 'node:module';
import {buildSites} from '../源码/homeland-sites.js';

const seeds=['渭水','河洛7','天地玄黄','245','江岸🌾','河洛374','0DTX3DR'];
const lands=seeds.map(generateHomeland);

test('正式游戏与河谷行军共用 240 × 149 标称尺寸，伊洛河谷每个逻辑坐标等距 465 米',()=>{
 const valley=generateValley('渭水');
 assert.deepEqual(valleySize,{width:240,height:149});
 assert.equal(valley.width,valleySize.width);
 assert.equal(valley.height,valleySize.height);
 assert.deepEqual(valleySpan(valley),{xMax:239*Math.sqrt(3),zMax:148*1.5});
 const span=homelandSpan();
 assert.deepEqual(span,{xMax:360,zMax:223.5});
 assert.equal(metersPerUnit,465);
 assert.equal(worldPerUnit,1.5);
 for(const land of lands){
  const {minX,maxX,minZ,maxZ}=land.bounds;
  assert.equal(maxX-minX,span.xMax);
  assert.equal(maxZ-minZ,span.zMax);
  assert.equal((minX+maxX)/2,-2);
  assert.equal((minZ+maxZ)/2,0);
  for(const x of [minX,maxX])for(const z of [minZ,maxZ]){
   assert.ok(Number.isFinite(land.ground(x,z)));
   assert.ok(!land.passable(x+Math.sign(x)*.0001,z,true));
   assert.ok(!land.passable(x,z+Math.sign(z)*.0001,true));
  }
 }
});

test('同一种子复原地貌、植被序列和开局布局，换种子保留河边奠基者',()=>{
 const a=lands[0],b=generateHomeland(' 渭水 '),c=lands[1];
 assert.throws(()=>generateHomeland(' '),/种子/);
 assert.deepEqual(a.founder,{x:0,z:0});
 assert.deepEqual(a.founder,c.founder);
 for(const key of ['hub','homes','shelters','plots','ditch','trail','fords','features']){
  assert.deepEqual(a[key],b[key]);
  assert.notDeepEqual(a[key],c[key]);
 }
 const west=a.scatter('-80_32'),east=a.scatter('72_32'),sample=b.scatter('-80_32');
 assert.notEqual(east(),a.scatter('-80_32')());
 for(let i=0;i<40;i++){
  east();a.random();
  assert.equal(west(),sample());
  b.random();
 }
 for(const z of [a.bounds.minZ,-48,-13,0,14,48,a.bounds.maxZ]){
  assert.equal(a.west(z),b.west(z));
  assert.notEqual(a.east(z),c.east(z));
  for(const x of [a.bounds.minX,-48,-21,0,12,48,a.bounds.maxX]){
   assert.equal(a.ground(x,z),b.ground(x,z));
   assert.equal(a.biome(x,z),b.biome(x,z));
   assert.equal(a.random(),b.random());
  }
 }
});

test('苇湾西侧与出生点同处缓地，开局即可自由穿过原台地和坡口',()=>{
 for(const {seed,ground,founder,passable} of lands){
  const base=ground(founder.x,founder.z);
  for(let i=0;i<=39;i++)for(let j=0;j<=60;j++){
   const x=-9+i/10,z=-3+j/10;
   assert.ok(Math.abs(ground(x,z)-base)<.16,seed+' '+x+' '+z);
   assert.ok(passable(x,z,false),seed+' '+x+' '+z);
  }
 }
});

test('聚点和三户都在岸上，田块四角可达，沟渠入河，勘察前即可走到迁居新址',()=>{
 for(const land of lands){
  const {passable,founder,hub,homes,plots,trail,ditch,shelters,west,ground}=land;
  assert.equal(plots.length,3);
  assert.equal(homes.length,3);
  assert.equal(shelters.length,3);
  for(const p of [founder,hub,...homes]){
   assert.ok(passable(p.x,p.z,false));
   assert.ok(west(p.z)-p.x>.72);
  }
  const mouth=ditch.at(-1);
  assert.ok(ground(mouth.x,mouth.z)<0);
  for(const {x,z,w,d,angle} of plots){
   for(const a of [-w/2,w/2])for(const b of [-d/2,d/2]){
    const u=x+a*Math.cos(angle)+b*Math.sin(angle),v=z-a*Math.sin(angle)+b*Math.cos(angle);
    assert.ok(passable(u,v,false),land.seed);
   }
  }
  for(const p of shelters){
   assert.ok(passable(p.x,p.z,false));
   assert.ok(passable(p.x,p.z,true));
  }
  for(let i=1;i<trail.length;i++){
   const a=trail[i-1],b=trail[i];
   for(let step=0;step<=40;step++){
    assert.ok(passable(a.x+(b.x-a.x)*step/40,a.z+(b.z-a.z)*step/40,false),land.seed);
   }
  }
 }
});

test('伊、洛汇流后注入黄河，涧河与瀍河先入洛河，主河线和山脊位置随种子保留',()=>{
 const reference=lands[0];
 for(const land of lands){
  const all=Object.fromEntries(land.rivers.map(({name,points})=>[name,points]));
  assert.equal(land.rivers.length,7);
  assert.deepEqual(land.ranges,reference.ranges);
  for(const name of ['黄河','洛河','伊河','伊洛河','涧河','济河']){
   assert.deepEqual(all[name],reference.rivers.find(r=>r.name===name).points);
  }
  for(const [branch,main] of [['伊河','伊洛河'],['洛河','伊洛河'],['伊洛河','黄河'],['涧河','洛河'],['瀍河','洛河']]){
   const {x,z}=all[branch].at(-1);
   assert.ok(all[main].some(p=>p.x===x&&p.z===z));
   assert.equal(land.biome(x,z),'water');
  }
  assert.ok(all.黄河.every(p=>p.z< -30));
  assert.ok(all.洛河[0].x<land.bounds.minX&&all.伊河[0].z>land.bounds.maxZ);
  for(const {name,points} of land.rivers){
   for(const {x,z} of points){
    const current={};
    assert.ok(land.shore(x,z,current)<0,name);
    assert.ok(Math.abs(Math.hypot(current.x,current.z)-1)<1e-8,name);
    assert.ok(['water','ford'].includes(land.biome(x,z)),name+' '+x+' '+z);
   }
  }
 }
});

test('河道两岸分布森林、山地和峡谷，各河段浅滩从实际水道横向贯通',()=>{
 for(const land of lands){
  const {west,east,fords,passable,biome,bounds}=land;
  assert.equal(fords.length,27);
  assert.equal(new Set(fords.map(p=>p.river)).size,land.rivers.length);
  for(const {x,z,width,angle} of fords){
   assert.equal(biome(x,z),'ford');
   for(let u=-width/2-.4;u<=width/2+.4;u+=.04){
    assert.ok(passable(x+u*Math.cos(angle),z+u*Math.sin(angle),false),land.seed);
   }
  }
  assert.ok(!passable((west(0)+east(0))/2,0,true));
  assert.ok(!passable(bounds.minX-1,0,true));
  assert.ok(!passable(0,bounds.maxZ+.1,true));
  for(const side of [-1,1]){
   const zones=new Set();
   for(let z=bounds.minZ;z<=bounds.maxZ;z++)for(let d=121;d<=bounds.maxX;d++){
    const x=d*side,zone=biome(x,z);
    zones.add(zone);
    if(zone==='mountain'||zone==='water')assert.ok(!passable(x,z,true));
   }
   for(const kind of ['hill','plain','forest','mountain','canyon','marsh','water'])assert.ok(zones.has(kind),kind);
  }
 }
});

test('伊洛河谷有六种资源，村落与两类部落散布四方，西岸近村有八处可站立位置',()=>{
 for(const land of lands){
  const {features,passable}=land;
  const distance=p=>Math.hypot(p.x,p.z);
  assert.ok(features.length>=221&&features.length<=303);
  assert.ok(features.every(p=>passable(p.x,p.z,false)));
  const kinds=['wood','grain','stone','village','tribe'];
  const rare={clay:[14,18],copper:[8,12],jade:[4,6]};
  assert.deepEqual(new Set(features.map(p=>p.kind)),new Set([...kinds,...Object.keys(rare)]));
  for(const [kind,[low,high]] of Object.entries(rare)){
   const points=features.filter(p=>p.kind===kind);
   assert.ok(points.length>=low&&points.length<=high);
   assert.ok(points.every(p=>distance(p)>16));
  }
  for(const kind of kinds){
   const points=features.filter(f=>f.kind===kind);
   for(const sx of [-1,1])for(const sz of [-1,1]){
    assert.ok(points.some(p=>sx*p.x>103&&sz*p.z>25),land.seed+' '+kind);
   }
   if(kind==='grain')assert.ok(distance(points[0])<=12);
   if(kind==='tribe'||kind==='village'){
    assert.equal(points.length,24);
    assert.equal(new Set(points.map(p=>p.name)).size,points.length);
   }
   if(kind==='tribe'){
    assert.ok(points.every(p=>p.r>=3.5));
    assert.deepEqual(new Set(points.map(p=>p.faction)),new Set(['neutral','hostile']));
    for(const name of ['高岸部落','石滩部落','赤岭部落'])assert.ok(points.some(p=>p.name===name));
   }
   if(kind==='village'){
    assert.ok(points.every(p=>p.faction==='neutral'));
    const first=points[0];
    assert.ok(first.x<land.west(first.z)-1.35);
    assert.ok(distance(first)>=9&&distance(first)<=15);
    for(const p of points)for(let j=0;j<8;j++){
     const a=j*Math.PI/4;
     assert.ok(passable(p.x+1.35*Math.cos(a),p.z+1.35*Math.sin(a),false));
    }
   }
  }
 }
});

test('更换种子会重新分配每类资源、各部落位置和阵营，同种子可以复原',()=>{
 for(const kind of ['grain','wood','stone','clay','copper','jade','tribe','village']){
  const signature=land=>land.features.filter(p=>p.kind===kind).map(({x,z})=>[x,z]);
  assert.equal(new Set(lands.map(land=>JSON.stringify(signature(land)))).size,seeds.length);
 }
 const tribes=land=>land.features.filter(p=>p.kind==='tribe').map(p=>[p.name,p.faction]);
 assert.notDeepEqual(tribes(lands[0]),tribes(lands[1]));
 assert.deepEqual(lands[0].features,generateHomeland(seeds[0]).features);
});

test('新产地均有独立三维外观和有效几何，部落门幡按敌我关系上色',()=>{
 const {Group,Color}=createRequire(new URL('../源码/package.json',import.meta.url))('three');
 const land=lands[0];
 const ores=['clay','copper','jade'].map(kind=>land.features.find(p=>p.kind===kind));
 const tribes=['neutral','hostile'].map(faction=>land.features.find(p=>p.kind==='tribe'&&p.faction===faction));
 const group=new Group();
 buildSites(group,{...land,features:[...ores,...tribes],fords:[]});
 for(const p of [...ores,...tribes]){
  const mesh=group.getObjectByName(p.name);
  assert.ok(mesh?.visible);
  const {position,color}=mesh.geometry.attributes;
  assert.ok(position.count>30&&position.count===color.count);
  assert.ok(position.array.every(Number.isFinite));
  if(p.kind==='tribe'){
   const rgb=new Color(p.faction==='hostile'?0xb73820:0x21736e);
   assert.ok(color.array.some((_,i)=>i%3===0&&
    Math.abs(color.array[i]-rgb.r)+Math.abs(color.array[i+1]-rgb.g)+Math.abs(color.array[i+2]-rgb.b)<.0001));
  }
 }
 const [clay,copper,jade]=ores.map(p=>group.getObjectByName(p.name).material);
 assert.ok(clay.roughness>copper.roughness&&copper.roughness>jade.roughness);
 assert.ok(copper.metalness>jade.metalness);
});

test('勘察前可在出生地西岸就近建木场和石场，资源场外围预留平地',()=>{
 for(const land of lands){
  const {features,hub,ground,passable,west}=land;
  const {send,tick}=createLocalMarch(land,ground);
  for(const kind of ['wood','stone']){
   const sites=features.filter(p=>p.kind===kind);
   const nearest=sites[0],distance=Math.hypot(nearest.x,nearest.z);
   assert.ok(distance>=6&&distance<=12,land.seed);
   assert.ok(nearest.x<west(nearest.z)-1.4);
   const crew={x:hub.x+1.02,z:.13,id:6};
   assert.equal(send(crew,nearest.x,nearest.z+.85,{trail:0,moved:0,founded:true}),'');
   tick(crew,90);
   assert.equal(crew.target,null);
   for(const site of sites){
    assert.ok(passable(site.x,site.z+.85,false));
    for(let j=0;j<16;j++){
     const a=j*Math.PI/8,x=site.x+1.45*Math.cos(a),z=site.z+1.45*Math.sin(a);
     assert.ok(passable(x,z,false),land.seed);
     assert.ok(Math.abs(ground(x,z)-ground(site.x,site.z))<.001);
    }
   }
  }
 }
});

test('勘察前迁居队可从聚点前往近村、远处地标和安置地',()=>{
 for(const land of lands){
  const {features,hub,shelters,fords}=land;
  const {send}=createLocalMarch(land,land.ground);
  const unit={x:hub.x,z:.12,id:2};
  const village=features.find(p=>p.kind==='village');
  const edges=[features.reduce((a,b)=>a.x<b.x?a:b),features.reduce((a,b)=>a.x>b.x?a:b)];
  assert.ok(edges[0].x<land.bounds.minX+10&&edges[1].x>land.bounds.maxX-10);
  const minerals=['clay','copper','jade'].map(kind=>features.find(p=>p.kind===kind));
  for(const p of [village,...edges,fords[0],...shelters,...minerals]){
   const state={trail:0,moved:0,founded:true};
   assert.equal(send(unit,p.x,p.z,state),'',land.seed+' '+(p.name||'渡口或安置地'));
  }
 }
});
