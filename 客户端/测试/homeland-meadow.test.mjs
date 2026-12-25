import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {scatterPatch} from '../源码/homeland-trees.js';
import {meadow,clearMeadow} from '../源码/homeland-meadow.js';

test('三种低矮植被独立播种，重进区块形态和落点固定，不改变树林',()=>{
 const land=generateHomeland('0PX7P42'),types=new Set();
 for(const x of [-8,0])for(const z of [-8,0]){
  const sample=()=>scatterPatch(land,x,z),a=sample(),key=x+'_'+z;
  const herbs=meadow(land,key,a.grass,a.plants),b=sample();
  assert.deepEqual(a.plants,b.plants);
  assert.deepEqual(herbs,meadow(land,key,b.grass,b.plants));
  for(const p of herbs){
   types.add(p.id);
   assert.ok(p.y>0&&p.y<=land.ground(p.x,p.z));
   assert.ok(Math.hypot(p.x-land.founder.x,p.z-land.founder.z)>=.72);
   assert.equal(p.treeKey,undefined);
  }
 }
 assert.deepEqual(types,new Set(['foxtail','vitex','wildaster']));
});

test('住房、农田与已铺道路清除地表植被，未施工路段保留，载入后结果一致',()=>{
 const state={houses:[{site:{x:1,z:0}}],outposts:[{plots:[{x:3,z:0,w:1.1,d:.8}],fields:[1]}],
  roads:[{path:[{x:5,z:0,length:0},{x:15,z:0,length:10}],length:10,progress:.5}]};
 const populate=()=>[1,3,8,13,17].map(x=>({x,z:0,r:.2}));
 const tile={userData:{herbs:populate()}};
 const cleared=()=>tile.userData.herbs.filter(p=>p.cleared).map(p=>p.x);
 assert.ok(clearMeadow([tile],state));
 assert.deepEqual(cleared(),[1,3,8]);
 assert.equal(clearMeadow([tile],state),false);
 state.roads[0].progress=1;
 assert.ok(clearMeadow([tile],state));assert.deepEqual(cleared(),[1,3,8,13]);
 tile.userData={herbs:populate()};
 clearMeadow([tile],state);assert.deepEqual(cleared(),[1,3,8,13]);
});
