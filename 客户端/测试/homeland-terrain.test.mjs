import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {generateValley} from '../源码/valley.js';
import {valleySize,valleySpan} from '../源码/valley-size.js';

const seeds=['渭水','河洛7','天地玄黄','245','江岸🌾','河洛374'];
const lands=seeds.map(generateHomeland);

test('正式游戏与河谷行军共用默认尺寸和完整坐标跨度，仅改变地图中心',()=>{
 const valley=generateValley('渭水');
 assert.deepEqual(valleySize,{width:180,height:120});
 assert.equal(valley.width,valleySize.width);
 assert.equal(valley.height,valleySize.height);
 const span=valleySpan(valley);
 assert.deepEqual(span,{xMax:179*Math.sqrt(3),zMax:119*1.5});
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

test('聚点和三户都在岸上，田块四角可达，沟渠入河，高地勘察前封闭',()=>{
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
   assert.ok(!passable(p.x,p.z,false));
   assert.ok(passable(p.x,p.z,true));
  }
  for(let i=1;i<trail.length;i++){
   const a=trail[i-1],b=trail[i];
   for(let step=0;step<=40;step++){
    assert.ok(passable(a.x+(b.x-a.x)*step/40,a.z+(b.z-a.z)*step/40,true),land.seed);
   }
  }
 }
});

test('大地图覆盖远处山脉、森林、湖盆和峡谷，河道南北都有可横穿的浅滩',()=>{
 for(const land of lands){
  const {west,east,fords,passable,biome,bounds}=land;
  assert.equal(fords.length,14);
  assert.ok(fords.some(p=>p.z< -78)&&fords.some(p=>p.z>78));
  for(const {x,z} of fords){
   assert.equal(biome(x,z),'ford');
   for(let u=west(z)-.3;u<=east(z)+.3;u+=.04)assert.ok(passable(u,z,false),land.seed);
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

test('夏朝仅生成粮食、木材、石料三种资源，村落与部族覆盖各方，西岸近村有八处可站立位置',()=>{
 for(const land of lands){
  const {features,passable}=land;
  const distance=p=>Math.hypot(p.x,p.z);
  assert.ok(features.length>=195&&features.length<=267);
  assert.ok(features.every(p=>passable(p.x,p.z,false)));
  const kinds=['wood','grain','stone','village','tribe'];
  assert.deepEqual(new Set(features.map(p=>p.kind)),new Set(kinds));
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
   if(kind==='tribe')assert.ok(points.every(p=>p.r>=3.5));
   if(kind==='village'){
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

test('迁居队可从聚点前往近村和远处地标，勘察后能上高地',()=>{
 for(const land of lands){
  const {features,hub,shelters,fords}=land;
  const {send}=createLocalMarch(land,land.ground);
  const unit={x:hub.x,z:.12,id:2};
  const village=features.find(p=>p.kind==='village');
  const edges=[features.reduce((a,b)=>a.x<b.x?a:b),features.reduce((a,b)=>a.x>b.x?a:b)];
  assert.ok(edges[0].x<land.bounds.minX+10&&edges[1].x>land.bounds.maxX-10);
  for(const p of [village,...edges,fords[0],...shelters]){
   const state={trail:+shelters.includes(p),moved:0,founded:true};
   assert.equal(send(unit,p.x,p.z,state),'',land.seed+' '+(p.name||'渡口或高地'));
  }
 }
});
