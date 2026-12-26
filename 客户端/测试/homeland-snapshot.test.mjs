import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {fieldArea} from '../源码/homeland-irrigation.js';

const valley=generateHomeland('0PX7P42'),forest=generateHomeland('15WW9EP');
const point=(x,z)=>({x,z}),json=o=>JSON.parse(JSON.stringify(o));
function fresh(land=valley){
 const game=createHomeland(land,()=>true),march=createLocalMarch(land,land.ground),s=game.state;
 function step(dt){for(const u of s.units)march.tick(u,dt);game.tick(dt)}
 function produce(id,origin=0){
  assert.equal(game.produce(id,origin),'');step(7);
  return s.units.at(-1);
 }
 return {land,game,march,s,step,produce};
}
function start(land){
 const g=fresh(land);
 assert.equal(g.game.issue('found'),'');g.step(10);
 return g;
}
function reload(g,land=g.land){
 const copy=fresh(land),data=g.game.snapshot(),input=json(data);
 const {s}=copy,stores=s.stores;
 copy.game.restore(input,copy.march);
 assert.deepEqual(input,json(data),'读取不能改动输入或保留对输入的引用');
 assert.equal(copy.game.state,s);
 assert.equal(s.stores,stores);
 assert.deepEqual(s,g.s);
 assert.deepEqual(copy.game.snapshot(),data);
 return copy;
}
function compare(a,b,...steps){
 for(const dt of steps){
  a.step(dt);b.step(dt);
  assert.deepEqual(a.game.snapshot(),b.game.snapshot());
  assert.deepEqual(a.s,b.s);
 }
}

test('开场、营建、返程和招募途中读档，仓库与仓内不足一整份的余量连续',()=>{
 const g=fresh();reload(g);
 assert.equal(g.game.issue('found'),'');
 for(const dt of [0,.5,1.7,2.5,6.9]){g.step(dt);reload(g)}
 assert.equal(g.game.produce(5),'');g.step(.43);
 const saved=g.game.snapshot(),copy=reload(g);
 assert.ok(saved.state.stores.partial.wood>0);
 const before=json(saved);
 compare(g,copy,.25,3,1.7,9,34);
 assert.deepEqual(saved,before,'手动保存后继续运行不能改变原有存档');
 assert.ok(g.game.has(5));
});

test('伐木途中读取只结算剩余的树，产地、工地和当前任务绑定到新生成的同种子地图',()=>{
 const grove=generateHomeland('渭水'),g=start(grove),u=g.s.units[0],wood=g.game.buildSites('wood')[0];
 assert.equal(g.game.issue('build',wood,g.march,u),'');
 g.step(u.job.remaining-4.93);
 assert.equal(g.s.felled.size,1);
 const b=reload(g,generateHomeland('渭水'));
 assert.notEqual(b.s.facilities[0].site,wood);
 assert.equal(b.s.units[0].job.index,b.s.facilities[0].site);
 assert.equal(b.s.facilities[0].site,b.land.features[grove.features.indexOf(wood)]);
 assert.equal(b.game.buildSites('wood').includes(b.s.facilities[0].site),false);
 compare(g,b,.21,.78,5,8);
 assert.equal(g.s.felled.size,2);assert.equal(g.s.stores.rates.wood,27);
});

test('居民屋半途、家庭生育计时、儿童所属房屋及成年后出生序号与性别不随读档改变',()=>{
 const g=start(forest),u=g.s.units[0];
 assert.equal(g.game.issue('house',point(-5.46,5.01),g.march,u),'');
 g.step(u.job.remaining-4);
 compare(g,reload(g),5,13.7);
 const paused=reload(g);
 assert.equal(paused.game.family().remaining,g.game.family().remaining);
 compare(g,paused,15.2,.2);
 assert.equal(g.s.children.length,1);
 const b=reload(g);
 assert.equal(b.s.children[0].house,b.s.houses[0]);
 compare(g,b,31,62,19.5);
 assert.ok(g.s.births>=4);
 g.s.stores.stock.grain=0;g.step(1);
 assert.ok(g.s.stores.food.shortage);
 compare(g,reload(g),1,92);
});

test('疏沟和铺路进度仍指向占地记录，读档后支持中止并保留已施工的部分',()=>{
 for(const [kind,points] of [['canal',[point(.46,3.38),point(-2.72,3.53)]],['road',[point(-6,1.2)]]]){
  const g=start(),u=g.s.units[0];
  assert.equal(g.game.issue(kind,points,g.march,u),'');
  g.step(u.job.remaining-.92);
  const b=reload(g),v=b.s.units[0],line=kind==='road'?b.game.workingRoad(v):b.game.workingCanal(v);
  assert.equal(line,(kind==='road'?b.s.roads:b.s.canals)[0]);
  assert.ok(line.progress>0&&line.progress<1);
  const c=reload(g);
  assert.equal(kind==='road'?c.game.stopRoad(c.s.units[0]):c.game.stopCanal(c.s.units[0]),true);
  assert.equal((kind==='road'?c.s.roads:c.s.canals)[0].progress,1);
  reload(c);
  compare(g,b,.6,1,15);
 }
});

test('跨行动点等待、前往田地、开垦及追加田块读档，撤单不遗留田册占位',()=>{
 const g=start(),u=g.produce(5),sites=fieldArea(point(-.48,.45),point(-.48,2.17)).sites;
 g.s.ap=.3;
 assert.equal(g.game.cultivateBatch(u,sites.slice(0,2),g.march).added,2);
 assert.ok(u.tilling.waiting);
 compare(g,reload(g),1.8);
 assert.equal(g.game.cultivateBatch(u,sites.slice(2),g.march).added,1);
 const b=reload(g),v=b.s.units[1];
 assert.equal(v.target,v.path.at(-1));
 assert.equal(b.game.pendingFields(v)[0],b.s.plots[0]);
 compare(g,b,1.2,.5);
 assert.ok(u.tilling.progress>0);
 const canceled=reload(g);
 canceled.game.stopCultivation(canceled.s.units[1]);
 assert.equal(canceled.s.plots.length,0);
 compare(g,reload(g),2.8,2.2,1.3,1.4,4);
 assert.deepEqual(g.s.fields,[1,1,1]);
});

test('开拓者携民行军、入驻旧村、自建新邑和多聚点独立生产槽可继续',()=>{
 for(const custom of [true,false]){
  const g=start(),u=g.produce(2),dest=custom?point(-.25,8.5):valley.features.find(p=>p.kind==='village');
  assert.equal(g.game.loadSettlers(u,{men:3,women:2}),'');
  assert.equal(g.march.send(u,dest.x,dest.z,g.s),'');
  g.step(.4);
  compare(g,reload(g),1,30);
  assert.equal(g.game.settle(u),'');
  g.step(5);
  assert.equal(g.game.produce(5,1),'');assert.equal(g.game.produce(1),'');g.step(1);
  const b=reload(g,generateHomeland(valley.seed));
  if(!custom)assert.equal(b.s.outposts[0].site,b.land.features[valley.features.indexOf(dest)]);
  compare(g,b,2,4,11);
  assert.ok(b.game.has(5,1)&&b.game.has(1));
 }
});

test('勘察、转移住户途中及返回途中均保留已锁定的路线',()=>{
 const g=start();
 for(const [id,kind] of [[1,'survey'],[2,'move']]){
  const u=g.produce(id);
  assert.equal(g.game.issue(kind,undefined,g.march,u),'');
  g.step(1);
  compare(g,reload(g),u.job.remaining-.1);
  assert.equal(u.job.phase,'back');
  compare(g,reload(g),1);
 }
 assert.equal(g.s.trail,1);assert.equal(g.s.moved,1);
});

test('行军中休整、自动探路标志及途中刚建房触发的重新寻路均保留',()=>{
 const flat={seed:'测试',founder:point(0,0),hub:point(-2,-2),homes:[],shelters:[],trail:[],features:[],
  bounds:{minX:-18,maxX:30,minZ:-18,maxZ:18},ground:()=>.2,passable:()=>true};
 const g=start(flat),u=g.produce(1);
 u.autoExplore=true;
 assert.equal(g.march.send(u,20,.12,g.s),'');
 assert.equal(g.game.issue('house',point(4,.12),g.march,g.s.units[0]),'');
 compare(g,reload(g),.3);
 assert.ok(u.path.length>1,'新屋阻挡原路线时应绕行');
 for(let i=0;i<80&&!u.resting;i++)g.step(.1);
 assert.ok(u.resting);
 compare(g,reload(g),.5,1.7,4,20);
 assert.equal(u.target,null);
});

test('拒绝原型污染、畸形引用、非有限坐标和超量数据，坏档校验失败时不改新局',()=>{
 const g=start(forest),worker=g.s.units[0];
 assert.equal(g.game.issue('build',g.game.buildSites('wood')[0],g.march,worker),'');g.step(1);
 const clean=g.game.snapshot(),target=fresh(forest),before=target.game.snapshot();
 for(const corrupt of [
  d=>d.seed='别的地图',d=>d.state.units[0].x=Infinity,d=>d.state.units[0].key=-1,
  d=>d.state.facilities[0].site=999999,d=>d.state.facilities[0].site=0,
  d=>d.state.units.push({...d.state.units[0]}),d=>d.plans[0].ref=9,
  d=>d.plans[0].owner=null,d=>d.plans[0].out.path=[],
  d=>d.plans[0].duration=-1,d=>d.families.push(1),
  d=>d.state.units[0].path=new Array(50000),d=>d.state.units[0].job.kind='__proto__',
  d=>d.state.houses=[JSON.parse('{"__proto__":{"bad":true}}')],
  d=>Object.setPrototypeOf(d.state.population,{men:30}),
  d=>Object.defineProperty(d,'unsafe',{enumerable:true,get(){assert.fail('不应执行存档访问器')}}),
 ]){
  const data=json(clean);corrupt(data);
  assert.throws(()=>target.game.restore(data,target.march),/存档/);
  assert.deepEqual(target.game.snapshot(),before);
 }
 target.game.restore(clean,target.march);
 assert.deepEqual(target.game.snapshot(),clean);
 assert.throws(()=>target.game.restore(clean,target.march),/存档/);
});
