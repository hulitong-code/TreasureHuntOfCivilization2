import test from 'node:test';
import assert from 'node:assert/strict';
import {generateValley} from '../源码/valley.js';
import {mountainStyle,mountainTypes,ridgeKinds} from '../源码/mountains.js';

test('山形仅改变山脊外观，不重置种子、聚落、道路、阻挡信息或行军状态',()=>{
 const valley=generateValley('河洛');
 const before=structuredClone(valley);
 const peaks=valley.cells.filter(c=>c.kind==='mountain');
 for(const key of Object.keys(mountainTypes)){
  const kinds=ridgeKinds(valley,key);
  assert.equal(kinds.size,peaks.length);
  for(const peak of peaks){
   const style=kinds.get(peak.i);
   assert.ok(Object.hasOwn(mountainTypes,style));
   assert.notEqual(style,'mixed');
   if(key!=='mixed')assert.equal(style,key);
  }
 }
 assert.deepEqual(valley,before);
});

test('混合山形可复现，邻接峰归入同一山脊，无效配置回到自然混合',()=>{
 for(const invalid of [null,undefined,'','__proto__','unknown'])assert.equal(mountainStyle(invalid),'mixed');
 for(const seed of ['河洛','夏风','苇湾','松涛']){
  const valley=generateValley(seed),kinds=ridgeKinds(valley,'mixed');
  assert.deepEqual(kinds,ridgeKinds(generateValley(seed),'mixed'));
  assert.equal(new Set(kinds.values()).size,4);
  for(const [i,style] of kinds)for(const j of valley.neighbors[i]){
   if(kinds.has(j))assert.equal(kinds.get(j),style);
  }
 }
});
