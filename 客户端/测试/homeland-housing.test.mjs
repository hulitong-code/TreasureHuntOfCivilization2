import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {createLocalMarch,houseDoor} from '../源码/homeland-march.js';
import {treeTrunks,edge} from '../源码/homeland-trees.js';
import {lotReason} from '../源码/homeland-lots.js';
import {newField} from '../源码/homeland-irrigation.js';
import {suggestHouse} from '../源码/homeland-dispatch.js';

const land=generateHomeland('渭水');
const west={x:-3.58,z:3.05},east={x:-1.29,z:2.95};
function start(world=land){
 const game=createHomeland(world),march=createLocalMarch(world,world.ground);
 assert.equal(game.issue('found'),'');
 game.tick(10);
 return {game,march,state:game.state,crew:game.state.units[0]};
}
function reject(game,site,march,worker,message){
 const before=structuredClone(game.state);
 assert.match(game.issue('house',site,march,worker),message);
 assert.deepEqual(game.state,before);
}

test('无效建屋指令不占地、不扣款，保留队伍原来的行军计划',()=>{
 const {game,march,state,crew}=start();
 assert.equal(march.send(crew,0,0,state),'');
 reject(game,west,march,undefined,/劳作队/);
 reject(game,west,march,{...crew},/劳作队/);
 reject(game,undefined,march,crew,/平地/);
 reject(game,{x:NaN,z:1},march,crew,/建屋位置/);
 reject(game,land.hub,march,crew,/聚点/);
 const field=newField({x:-.4,z:1.8});
 assert.equal(game.reason('house',field,crew),'');
 state.plots.push(field);state.fields.push(0);
 reject(game,field,march,crew,/田地/);
 reject(game,land.homes[0],march,crew,/住宅/);
 const clear={...land,scatter:undefined};
 const tree=[-edge,0,-2*edge].flatMap(x=>treeTrunks(land,x,-edge))
  .find(t=>game.inBuildRange(t)&&!lotReason(clear,state,t));
 assert.ok(tree);
 // 压住院落的树可以在工地清理，但不能先拿尚未砍下的木材抵扣造价。
 state.stores.stock.wood=19;
 reject(game,tree,march,crew,/木材 1/);
 march.tick(crew,30);
 assert.deepEqual([crew.x,crew.z],[0,0]);
});

test('宅地和门口合格但工人无法抵达时，不扣木石和行动点',()=>{
 // 在渭水开局队伍周围加一圈不可通行的地带，实际调用寻路，宅地本身不变。
 const world={...land,passable(x,z,...args){
  const d=Math.hypot(x-land.hub.x-1.02,z-.13);
  return (d<1.64||d>2.1)&&land.passable(x,z,...args);
 }};
 const {game,march,state,crew}=start(world);
 assert.equal(march.send(crew,0,0,state),'');
 assert.equal(game.reason('house',west,crew),'');
 reject(game,west,march,crew,/没有可通行的路线/);
 march.tick(crew,30);
 assert.deepEqual([crew.x,crew.z],[0,0]);
});

test('建屋需要木材 20、石料 10、行动点 3，库存恰好够时一次扣清，竣工不重复扣款',()=>{
 const {game,march,state,crew}=start(),{stock}=state.stores;
 for(const [wood,stone,text] of [[19,10,/木材 1/],[20,8,/石料 2/],[13,5,/木材 7、石料 5/]]){
  Object.assign(stock,{wood,stone});
  reject(game,west,march,crew,text);
 }
 Object.assign(stock,{wood:20,stone:10});
 const control=start();
 Object.assign(control.state.stores.stock,{wood:0,stone:0});
 assert.equal(game.reason('house',west,crew),'');
 assert.equal(game.issue('house',west,march,crew),'');
 assert.equal(state.ap,2);
 assert.deepEqual(stock,control.state.stores.stock);
 assert.deepEqual(state.houses,[{site:west,origin:0,progress:0}]);
 const seconds=crew.job.remaining;
 game.tick(seconds-6);
 assert.equal(state.houses[0].progress,0);
 game.tick(3);
 assert.ok(Math.abs(state.houses[0].progress-.5)<1e-9);
 game.tick(3);
 control.game.tick(seconds);
 assert.deepEqual(stock,control.state.stores.stock);
 assert.equal(crew.job,null);
 assert.deepEqual([crew.x,crew.z],[west.x,west.z+houseDoor]);
 assert.equal(state.houses[0].progress,1);
});

test('同一宅地从派工到竣工始终排他，两支劳作队可以在不同宅地并行建屋',()=>{
 const {game,march,state,crew}=start();
 assert.equal(game.produce(6),'');
 game.tick(5);
 const other=state.units[1];
 assert.equal(game.issue('house',west,march,crew),'');
 reject(game,east,march,other,/行动点/);
 game.tick(1);
 assert.equal(state.houses[0].progress,0);
 reject(game,{...west},march,other,/住宅|工地/);
 assert.equal(game.issue('house',east,march,other),'');
 assert.equal(state.ap,0);
 game.tick(3);
 assert.equal(state.houses.length,2);
 assert.ok(state.houses.every(h=>h.progress>0&&h.progress<1));
 assert.equal(game.capacity(),12);
 game.tick(crew.job.remaining);
 assert.equal(game.capacity(),17);
 assert.ok(other.job);
 reject(game,east,march,crew,/住宅|工地/);
 game.tick(other.job.remaining);
 assert.equal(game.capacity(),22);
 assert.ok(state.houses.every(h=>h.progress===1));
 reject(game,west,march,other,/住宅|工地/);
});

test('居民屋完工只加五个名额，人口从首胎起逐个增加，最后一个名额用完后停育',()=>{
 const {game,march,state,crew}=start();
 assert.equal(game.issue('house',west,march,crew),'');
 game.tick(crew.job.remaining-.01);
 assert.equal(game.capacity(),12);
 assert.equal(game.family().pairs,0);
 game.tick(.01);
 assert.equal(game.capacity(),17);
 assert.equal(game.family().pairs,1);
 for(let n=0;n<7;n++){
  game.tick(29.99);
  assert.equal(game.used(),10+n);
  game.tick(.01);
  assert.equal(game.used(),11+n);
  assert.equal(state.births,n+1);
 }
 game.tick(120);
 assert.equal(game.used(),17);
 assert.equal(state.births,7);
 assert.equal(state.children.length,0);
 assert.equal(state.production,null);
});

test('不能借邻村范围建屋，完工只扩大本村范围和容量，同种子重开清空住宅',()=>{
 const {game,march,state,crew}=start();
 assert.equal(game.produce(2),'');
 game.tick(6);
 const settler=state.units.find(u=>u.id===2),village=game.nearestVillage(settler);
 assert.equal(march.send(settler,village.x,village.z,state),'');
 march.tick(settler,240);
 assert.equal(game.settle(settler),'');
 game.tick(3);
 const remote=state.units.find(u=>u.id===6&&u.origin===1);
 assert.deepEqual([game.buildRadius(),game.buildRadius(1)],[9,9]);
 assert.equal(game.inBuildRange(east),true);
 reject(game,east,march,remote,/建设范围/);
 const plan=suggestHouse(game,march,{explored:()=>true},1,remote);
 assert.ok(!plan.error,plan.error);
 assert.ok(game.inBuildRange(plan.site,1));
 assert.equal(game.issue('house',plan.site,march,remote),'');
 game.tick(remote.job.remaining);
 assert.deepEqual([game.buildRadius(),game.buildRadius(1)],[9,10.5]);
 assert.deepEqual([game.capacity(),game.capacity(1)],[12,17]);
 assert.equal(game.issue('house',west,march,crew),'');
 game.tick(crew.job.remaining);
 assert.deepEqual([game.capacity(),game.capacity(1)],[17,17]);
 assert.deepEqual([game.buildRadius(),game.buildRadius(1)],[10.5,10.5]);
 assert.deepEqual(state.houses.map(h=>h.origin),[1,0]);
 const fresh=start();
 assert.deepEqual(fresh.state.houses,[]);
 assert.deepEqual(fresh.state.outposts,[]);
 assert.equal(fresh.game.capacity(),12);
 assert.equal(fresh.game.buildRadius(),9);
 assert.equal(fresh.game.issue('house',east,fresh.march,fresh.crew),'');
 assert.equal(fresh.state.houses[0].progress,0);
 assert.equal(state.houses[0].progress,1);
});
