import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {campProps,edge,scatterPatch,treeKey} from '../源码/homeland-trees.js';

function settle(land,site){
 const g=createHomeland(land);
 assert.equal(g.issue('found'),'');g.tick(10);
 assert.equal(g.produce(2),'');g.tick(10);
 const u=g.state.units.find(u=>u.id===2);
 u.x=site.x;u.z=site.z;
 const wood=g.state.stores.stock.wood;
 assert.equal(g.settle(u),'');
 assert.equal(g.state.stores.stock.wood,wood,'分邑整田不额外获得木材');
 assert.equal(g.town(1).site,site);
 assert.deepEqual(g.town(1).fields,[0,0,0]);
 return g;
}

// 独立取渲染用的程序树和模型树，核实跨区块的田角，不能靠更换树位来清场。
function verify(land,g){
 const {plots}=g.town(1),trees=campProps(land).filter(p=>p.treeKey);
 const seen=new Set();
 for(const p of plots){
  for(const dx of [-1,1])for(const dz of [-1,1]){
   const x=p.x+dx*p.w/2,z=p.z+dz*p.d/2;
   assert.ok(g.inBuildRange({x,z},1)&&land.passable(x,z));
   const u=Math.floor((x+dx*.08)/edge)*edge,v=Math.floor((z+dz*.08)/edge)*edge;
   if(seen.has(u+'_'+v))continue;
   seen.add(u+'_'+v);
   const {plants,props}=scatterPatch(land,u,v);
   trees.push(...plants,...props.filter(t=>t.treeKey));
  }
 }
 const hits=trees.filter(t=>plots.some(p=>Math.abs(t.x-p.x)<=p.w/2+.08&&Math.abs(t.z-p.z)<=p.d/2+.08));
 assert.deepEqual(new Set(g.state.felled.keys()),new Set(hits.map(treeKey)),'只可清理压住田垄的树');
}

test('迁居至近村、远村都能分到三块可达的无树田地，劳作队不占田',()=>{
 // 种子 2 包括密林，25 的东谷有狭窄山坳，84 的玉台附近有被山脊围住的孤地。
 for(const seed of ['0PX7P42','2','25','84']){
  const land=generateHomeland(seed),march=createLocalMarch(land,land.ground);
  for(const site of land.features.filter(p=>p.kind==='village')){
   const g=settle(land,site),crew=g.state.units.find(u=>u.origin===1&&u.id===6);
   verify(land,g);
   for(const p of g.town(1).plots){
    assert.ok(Math.abs(crew.x-p.x)>p.w/2||Math.abs(crew.z-p.z)>p.d/2);
    assert.ok(!march.query(crew,p.x,p.z,g.state).error,site.name+' 的农田应能抵达');
   }
  }
 }
});

test('密林分邑只清理必要树木，候选田共用区块缓存，同种子重开不继承伐木记录',()=>{
 const base=generateHomeland('0PX7P42'),calls=new Set();
 const site={kind:'village',name:'林谷',x:-112,z:-56};
 const land={...base,features:[site],rivers:[],ground:()=>.2,passable:()=>true,
  biome:()=>'forest',shore:()=>4,crossing:()=>4,scatter:key=>{
   if(key==='林带')return ()=>.98;
   if(key.includes('_')){
    assert.ok(!calls.has(key),'不应为每块候选田重复生成区块 '+key);
    calls.add(key);
   }
   return base.scatter(key);
  }};
 const g=settle(land,site);
 assert.ok(g.state.felled.size>0);
 assert.ok(calls.size>0&&calls.size<=16);
 assert.equal(createHomeland(land).state.felled.size,0);
 const other=settle(land,site);
 assert.deepEqual(other.town(1).plots,g.town(1).plots);
 assert.deepEqual(other.state.felled,g.state.felled);
 verify({...land,scatter:key=>key==='林带'?()=>.98:base.scatter(key)},g);
});
