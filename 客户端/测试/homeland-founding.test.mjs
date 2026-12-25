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
  if(pad.visible)work=true;
  game.tick(.1);
 }
 assert.ok(work&&game.state.founded);
 assert.equal(sync(),true);
 assert.equal(pad.visible,false);
 assert.deepEqual(objects.map(o=>o.id),['cottage','cottage','cottage','council']);
 assert.equal(sync(),false);
 assert.equal(objects.length,4);
});
test('高清模型逐栋接替远景，迁居后同步刷新坐标，重开时不复用旧批次',()=>{
 const {game,region,objects,sync}=start();
 assert.equal(game.issue('found'),'');game.tick(16);sync();
 const meshes=region.getObjectByName('村落 · 远景院舍').children;
 assert.equal(meshes.length,4);
 for(const ready of [[1,3],[0,1,2,3],[],[0,2]]){
  objects.forEach((o,i)=>o.modelReady=ready.includes(i));
  assert.equal(sync(),false);
  assert.deepEqual(meshes.map(m=>m.visible),objects.map(o=>!o.modelReady));
 }
 for(let moved=1;moved<=3;moved++){
  game.state.moved=moved;
  assert.equal(sync(),true);
  objects.forEach((lot,i)=>{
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
