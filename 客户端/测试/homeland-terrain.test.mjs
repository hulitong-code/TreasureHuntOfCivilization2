import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';

const seeds=['渭水','河洛7','天地玄黄','1','245','6AB9K','江岸🌾','山河','旧邑','上游','河洛42','河洛374'];
const lands=seeds.map(generateHomeland);

test('同一种子复原地貌、植被序列和开局布局，换种子保留河边奠基者',()=>{
 const a=lands[0],b=generateHomeland(' 渭水 '),c=lands[1];
 assert.throws(()=>generateHomeland(' '),/种子/);
 assert.deepEqual(a.founder,{x:0,z:0});
 assert.deepEqual(a.founder,c.founder);
 for(const key of ['hub','homes','shelters','plots','ditch','trail','fords','features']){
  assert.deepEqual(a[key],b[key]);
  assert.notDeepEqual(a[key],c[key]);
 }
 for(const z of [-48,-13,0,14,48]){
  assert.equal(a.west(z),b.west(z));
  assert.notEqual(a.east(z),c.east(z));
  for(const x of [-48,-21,0,12,48]){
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

test('随机河道提供三处步行浅滩，水域和陡峰阻挡行军',()=>{
 for(const land of lands){
  const {west,east,fords,passable,biome,bounds}=land;
  assert.equal(fords.length,3);
  for(const {x,z} of fords){
   assert.equal(biome(x,z),'ford');
   for(let u=west(z)-.3;u<=east(z)+.3;u+=.04)assert.ok(passable(u,z,false),land.seed);
  }
  assert.ok(!passable((west(0)+east(0))/2,0,true));
  assert.ok(!passable(bounds.minX-1,0,true));
  assert.ok(!passable(0,bounds.maxZ+.1,true));
  const zones=new Set();
  for(let z=bounds.minZ;z<=bounds.maxZ;z+=.5)for(let x=bounds.minX;x<=bounds.maxX;x+=.5){
   const zone=biome(x,z);
   zones.add(zone);
   if(zone==='mountain'||zone==='water')assert.ok(!passable(x,z,true));
  }
  for(const kind of ['hill','plain','forest','mountain','canyon','marsh','water'])assert.ok(zones.has(kind));
 }
});

test('各类资源、村落、部族和渡口从聚点可达，打通山路可以上高地',()=>{
 for(const land of lands){
  const {features,hub,shelters,fords}=land;
  for(const kind of ['wood','grain','iron','stone','village','tribe']){
   const points=features.filter(f=>f.kind===kind);
   assert.ok(points.length>=2);
   if(kind==='tribe')assert.ok(points.every(p=>p.r>=3.5));
  }
  const {send}=createLocalMarch(land,land.ground);
  const unit={x:hub.x,z:.12,id:0};
  for(const p of [...features,...fords,...shelters]){
   const state={trail:+shelters.includes(p),moved:0};
   assert.equal(send(unit,p.x,p.z,state),'',land.seed+' '+(p.name||'渡口或高地'));
  }
 }
});
