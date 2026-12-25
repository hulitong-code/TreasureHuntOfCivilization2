import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {entrance} from '../源码/homeland-deposits.js';
import {createRoads} from '../源码/homeland-roads.js';
import {createRequire} from 'node:module';
const {Group}=createRequire(new URL('../源码/package.json',import.meta.url))('three');

const land=generateHomeland('渭水');
const [wood,stone,...other]=['wood','stone','grain','clay','copper','jade'].map(k=>land.features.find(p=>p.kind===k));
function start(){
 const game=createHomeland(land,()=>true),march=createLocalMarch(land,land.ground);
 assert.equal(game.issue('found'),'');game.tick(10);
 return {game,march,state:game.state,worker:game.state.units[0]};
}
test('只能在真实木石产地营建，不能抢占工地、重复开场或吞掉原有行军计划',()=>{
 const {game,march,state,worker}=start();
 assert.equal(game.produce(6),'');game.tick(5);
 const b=state.units[1];
 assert.equal(march.send(b,0,0,state),'');
 const prev=structuredClone(b);
 for(const bad of [...other,land.hub,undefined,{...wood}]){
  assert.ok(game.issue('build',bad,march,b));
 }
 assert.equal(state.ap,5);assert.deepEqual(prev,b);
 assert.equal(state.facilities.length,0);
 assert.equal(game.issue('build',wood,march,worker),'');
 assert.equal(state.ap,2);
 game.tick(1);
 assert.match(game.issue('build',wood,march,b),/施工/);
 assert.deepEqual(prev,b);
 assert.equal(game.issue('build',stone,march,b),'');
 assert.equal(b.target,null);
 assert.equal(state.ap,0);
 assert.equal(state.facilities.length,2);
 game.tick(60);
 assert.equal(game.issue('build',stone,march,worker),'这里已建场或正在施工');
 assert.equal(state.ap,5);
 assert.deepEqual(state.stores.rates,{wood:30,stone:18,grain:12});
 assert.equal(state.stores.ledger.shell,10);
 assert.equal(worker.x,entrance(wood).x);
 assert.equal(worker.z,entrance(wood).z);
});

test('产出从完工时刻计算，含行程的时间轴与逐帧结算一致',()=>{
 const a=start(),b=start();
 for(const {game,march,worker,state} of [a,b]){
  assert.equal(game.issue('build',wood,march,worker),'');
  const duration=worker.job.remaining;
  game.tick(duration-1);
  assert.ok(state.facilities[0].progress>0&&state.facilities[0].progress<1);
  assert.equal(state.stores.rates.wood,9);
  if(game===a.game)game.tick(61);
  else for(let i=0;i<610;i++)game.tick(.1);
  assert.equal(state.stores.rates.wood,27);
  assert.equal(state.facilities[0].progress,1);
 }
 assert.deepEqual(a.state.stores,b.state.stores);
});

test('路线规划与取消不砍树，施工到达树干才入库，停止铺路保留已完成路段',()=>{
 const {game,state,march,worker}=start();
 const site=land.features.find(p=>p.kind==='wood'&&Math.hypot(p.x,p.z)>26);
 const goals=[entrance(stone),entrance(wood),entrance(site)];
 const planned=game.roadPlan(worker,goals,march);
 assert.ok(planned.trees.length>3);
 assert.equal(state.felled.size,0);assert.equal(state.ap,5);
 assert.equal(game.issue('road',goals,march,worker),'');
 assert.equal(worker.job.remaining,planned.seconds);
 assert.equal(game.stopRoad(worker),true);
 assert.equal(state.roads.length,0);
 assert.equal(state.felled.size,0);
 game.tick(4);
 assert.equal(game.issue('road',goals,march,worker),'');
 const trees=planned.trees;
 const middle=(trees[1].length+trees[2].length)/2;
 const part=.55+planned.labor*middle/planned.length;
 const control=start();
 control.game.tick(4+part);
 game.tick(part);
 assert.deepEqual([...state.felled.keys()],trees.slice(0,2).map(t=>t.key));
 assert.equal(state.stores.stock.wood,control.state.stores.stock.wood+2);
 const scene=new Group(),draw=createRoads(scene,land);
 draw(state.roads);
 const old=scene.children[0].geometry;
 assert.equal(game.stopRoad(worker),true);
 draw(state.roads);
 assert.equal(scene.children.length,1);
 assert.notEqual(scene.children[0].geometry,old);
 assert.equal(worker.job,null);
 assert.equal(state.roads[0].progress,1);
 assert.ok(Math.abs(state.roads[0].length-middle)<1e-7);
 game.tick(300);
 assert.equal(state.felled.size,2);
 assert.equal(game.stopRoad(worker),false);
});
test('同一棵树只结算一次，满仓时砍树不超仓，重开复原',()=>{
 const {game,state,march,worker}=start();
 const b=entrance(stone);
 Object.assign(worker,b);
 // 近村木石场之间有时全是空地，依次检查近处真实产地，选取一条穿林路线。
 const distance=p=>Math.hypot(p.x-b.x,p.z-b.z);
 const sites=land.features.filter(p=>p!==stone&&['wood','stone'].includes(p.kind))
  .map(entrance).sort((a,c)=>distance(a)-distance(c));
 const a=sites.find(site=>game.roadPlan(worker,site,march).trees?.length);
 assert.ok(a,'应能找到一条穿过树林的产地道路');
 const first=game.roadPlan(worker,a,march);
 state.stores.stock.wood=state.stores.limit;
 assert.equal(game.issue('road',a,march,worker),'');
 game.tick(worker.job.remaining);
 assert.equal(state.felled.size,first.trees.length);
 assert.equal(state.stores.stock.wood,state.stores.limit);
 const c={x:b.x+1,z:b.z};
 const second=game.roadPlan(worker,c,march);
 assert.ok(second.path);
 assert.ok(second.trees.every(p=>!state.felled.has(p.key)));
 assert.equal(createHomeland(land).state.felled.size,0);
});
