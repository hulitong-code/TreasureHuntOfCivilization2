import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {campProps,edge,scatterPatch} from '../源码/homeland-trees.js';

function settle(land,site){
 const g=createHomeland(land);
 assert.equal(g.issue('found'),'');g.tick(10);
 assert.deepEqual(g.state.plots,[]);
 assert.deepEqual(g.state.fields,[]);
 assert.equal(g.produce(2),'');g.tick(10);
 const u=g.state.units.find(u=>u.id===2);
 u.x=site.x;u.z=site.z;
 const wood=g.state.stores.stock.wood,before=new Map(g.state.felled);
 assert.equal(g.settle(u),'');
 assert.equal(g.state.stores.stock.wood,wood,'入驻旧村不额外获得木材');
 assert.equal(g.town(1).site,site);
 assert.deepEqual(g.town(1).fields,[]);
 assert.deepEqual(g.town(1).plots,[]);
 assert.deepEqual(g.state.felled,before);
 return g;
}

test('迁居至近村、远村均不预留田地，不为开田砍树，直接提供劳作队',()=>{
 // 种子 2 包括密林，25 的东谷有狭窄山坳，84 的玉台附近有被山脊围住的孤地。
 for(const seed of ['0PX7P42','2','25','84']){
  const land=generateHomeland(seed);
  for(const site of land.features.filter(p=>p.kind==='village')){
   const g=settle(land,site);
   assert.ok(g.state.units.some(u=>u.origin===1&&u.id===6));
   assert.ok(!g.state.units.some(u=>u.id===2));
  }
 }
});

test('密林分邑不再搜索候选田地，重开不继承伐木记录',()=>{
 const base=generateHomeland('0PX7P42'),calls=new Set();
 const site={kind:'village',name:'林谷',x:-112,z:-56};
 const land={...base,features:[site],rivers:[],ground:()=>.2,passable:()=>true,
  biome:()=>'forest',shore:()=>4,crossing:()=>4,scatter:key=>{
   if(key==='林带')return ()=>.98;
   if(key.includes('_'))calls.add(key);
   return base.scatter(key);
  }};
 const g=settle(land,site);
 g.state.felled.set('林谷旧树',1);
 const other=settle(land,site);
 assert.deepEqual(other.town(1).plots,g.town(1).plots);
 assert.equal(other.state.felled.has('林谷旧树'),false);
 // 仅苇湾营建需要查询林地，不应触发远处旧村的地块生成。
 assert.ok(calls.size>0);
 assert.ok([...calls].every(k=>k.split('_').every(n=>Math.abs(+n)<=16)));
});

test('分邑只在玩家指定的河岸空地开田，跨区块田角不压树，不为开田清场',()=>{
 const land=generateHomeland('84'),march=createLocalMarch(land,land.ground);
 const site=land.features.find(p=>p.kind==='village'&&p.name==='石埠');
 const g=settle(land,site),t=g.town(1);
 g.tick(5);
 assert.equal(g.produce(5,1),'');g.tick(10);
 const farmer=g.state.units.at(-1);
 assert.deepEqual(t.plots,[]);
 const bank={x:-8,z:-12};
 assert.equal(g.cultivate(farmer,bank,march),'');
 assert.equal(t.plots.length,1);
 const [p]=t.plots;
 assert.deepEqual([p.x,p.z],[bank.x,bank.z]);
 // 独立读取渲染使用的程序树和模型树，核实田角所在区块。
 const trees=campProps(land).filter(p=>p.treeKey);
 const seen=new Set();
 for(const dx of [-1,1])for(const dz of [-1,1]){
  const x=p.x+dx*p.w/2,z=p.z+dz*p.d/2;
  assert.ok(g.inBuildRange({x,z},1)&&land.passable(x,z));
  const u=Math.floor((x+dx*.08)/edge)*edge,v=Math.floor((z+dz*.08)/edge)*edge;
  if(seen.has(u+'_'+v))continue;
  seen.add(u+'_'+v);
  const {plants,props}=scatterPatch(land,u,v);
  trees.push(...plants,...props.filter(t=>t.treeKey));
 }
 assert.ok(seen.size>1);
 const hits=trees.filter(t=>Math.abs(t.x-p.x)<=p.w/2+.08&&Math.abs(t.z-p.z)<=p.d/2+.08);
 assert.deepEqual(hits,[]);
 march.tick(farmer,60);g.tick(10);
 assert.deepEqual(t.fields,[1]);
 assert.equal(g.state.felled.size,0);
});
