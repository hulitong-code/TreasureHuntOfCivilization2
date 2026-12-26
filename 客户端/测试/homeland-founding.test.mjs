import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createFoundingVillage} from '../源码/homeland-hall.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHomeland} from '../源码/homeland-rules.js';

const {Group}=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const land=generateHomeland('0DTX3DR');
function start(){
 const region=new Group(),objects=region.userData.objects=[];
 const village=createFoundingVillage(region,land),game=createHomeland(land);
 const sync=()=>{
  const changed=village.sync(game.state);
  village.updateFallbacks();
  return changed;
 };
 return {game,region,objects,sync};
}
test('开局和奠基全程不生成三栋茅屋、主政厅或其阴影，落成当帧才登记四栋建筑',()=>{
 const {game,region,objects,sync}=start();
 const pad=region.getObjectByName('河畔聚点 · 夯土地基');
 function empty(){
  assert.equal(sync(),false);
  assert.equal(objects.length,0);
  assert.deepEqual(region.children,[pad]);
  assert.equal(pad.castShadow,false);
  assert.equal(pad.visible,game.state.foundation>0);
 }
 empty();
 assert.equal(game.issue('found'),'');
 let work=false;
 for(let n=0;n<200&&!game.state.founded;n++){
  empty();
  if(pad.visible){
   work=true;
   for(const lot of pad.children)assert.deepEqual(lot.scale.toArray(),[.75,.75,.75]);
  }
  game.tick(.1);
 }
 assert.ok(work&&game.state.founded);
 assert.equal(sync(),true);
 assert.equal(pad.visible,false);
 assert.deepEqual(objects.filter(o=>!o.webOnly).map(o=>o.id),['cottage','cottage','cottage','council']);
 assert.deepEqual(objects.filter(o=>o.webOnly&&!o.cleared).map(o=>o.id),['xiawell','weaverack','dryingrack','kilnjars','fishcreel']);
 assert.equal(sync(),false);
 assert.equal(objects.length,13);
 assert.deepEqual(objects.slice(-2).map(p=>p.id),['griststone','millettray']);
 assert.ok(objects.slice(-2).every(p=>p.cleared));
});
test('高清模型逐栋接替远景，迁居后同步刷新坐标，重开时不复用旧批次',()=>{
 const {game,region,objects,sync}=start();
 assert.equal(game.issue('found'),'');game.tick(16);sync();
 const meshes=region.getObjectByName('村落 · 远景院舍').children;
 assert.equal(meshes.length,4);
 const widths=[1.25,1.54,1.25,1.94].map(width=>width*.75);
 assert.deepEqual(objects.filter(o=>!o.webOnly).map(o=>o.r),widths);
 assert.deepEqual(meshes.map(m=>m.scale.x),widths);
 for(const ready of [[1,3],[0,1,2,3],[],[0,2]]){
  objects.forEach((o,i)=>o.modelReady=ready.includes(i));
  assert.equal(sync(),false);
  assert.deepEqual(meshes.map(m=>m.visible),objects.filter(o=>!o.webOnly).map(o=>!o.modelReady));
 }
 for(let moved=1;moved<=3;moved++){
  game.state.moved=moved;
  assert.equal(sync(),true);
  objects.filter(o=>!o.webOnly).forEach((lot,i)=>{
   const p=i===3?land.hub:i<moved?land.shelters[i]:land.homes[i];
   assert.deepEqual([lot.x,lot.z],[p.x,p.z]);
   assert.deepEqual(meshes[i].position.toArray(),[p.x,lot.y,p.z]);
  });
 }
 const next=start();
 assert.equal(next.sync(),false);
 assert.equal(next.objects.length,0);
 assert.ok(!next.region.getObjectByName('村落 · 远景院舍'));
});
test('院外器物避让在建地块，布棚只在居民屋完工后开启，近景与替身互斥',()=>{
 const {game,region,objects,sync}=start();
 game.issue('found');game.tick(8);sync();
 const [well,weave,rack,stall]=objects.filter(o=>o.webOnly);
 for(const p of [well,weave,rack,stall]){
  assert.ok(land.ground(p.x,p.z)>.1&&p.y<=land.ground(p.x,p.z));
 }
 assert.ok(stall.cleared);
 game.state.houses.push({origin:0,site:{x:well.x,z:well.z},progress:.6});
 assert.equal(sync(),true);assert.ok(well.cleared&&stall.cleared);assert.ok(!weave.cleared&&!rack.cleared);
 const gate=region.getObjectByName('村巷 · 门楼与粮囷');
 const count=()=>gate.geometry.attributes.position.count;
 const plain=count();
 game.state.houses[0].progress=1;assert.equal(sync(),true);
 assert.ok(!stall.cleared&&count()>plain);
 stall.modelReady=true;sync();assert.equal(count(),plain);
 stall.modelReady=false;sync();assert.ok(count()>plain);
 game.state.houses.length=0;sync();assert.ok(!well.cleared&&stall.cleared);
 game.state.plots.push({x:rack.x,z:rack.z,w:1.1,d:.8});
 game.state.roads.push({path:[{x:weave.x,z:weave.z},{x:weave.x,z:weave.z+1}]});
 assert.equal(sync(),true);assert.ok(rack.cleared&&weave.cleared&&!well.cleared);
 game.state.plots.pop();game.state.roads.pop();
 assert.equal(sync(),true);assert.ok(!rack.cleared&&!weave.cleared);
 assert.equal(objects.length,13);
 assert.deepEqual(objects.slice(-2).map(p=>p.id),['griststone','millettray']);
 assert.ok(objects.slice(-2).every(p=>p.cleared));
});
