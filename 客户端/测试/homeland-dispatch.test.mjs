import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {planHouse,suggestHouse,dispatchFacility} from '../源码/homeland-dispatch.js';
import {townYield} from '../源码/homeland-stores.js';

const land=generateHomeland('0DTX3DR');
const near=generateHomeland('0PX7P42');
function start(world=land){
 const known=new Set();
 const game=createHomeland(world,p=>known.has(p)),march=createLocalMarch(world,world.ground);
 const s=game.state,chart={known:p=>known.has(p),explored:()=>true};
 assert.equal(game.issue('found'),'');game.tick(16);
 const build=(kind,index=0)=>dispatchFacility(game,march,index,kind);
 return {game,s,chart,march,build,known};
}

test('聚点推荐空地遇到资源、行动点或用地不足时不扣费、不占地',()=>{
 const {game,march,chart,s,build}=start();
 const suggest=()=>suggestHouse(game,march,chart,0).error;
 const stock=s.stores.stock;
 stock.wood=19;
 assert.match(suggest(),/木材/);
 stock.wood=20;s.ap=2;
 assert.match(suggest(),/行动点/);
 assert.match(build('stone'),/行动点/);
 s.ap=5;chart.explored=()=>false;
 const before={...stock};
 assert.match(suggest(),/空地/);
 assert.deepEqual(stock,before);
 assert.equal(s.ap,5);assert.equal(s.houses.length+s.facilities.length,0);
 assert.ok(!s.units[0].job);
});

test('聚点建屋选址只预览，确认按最后一次点选的坐标扣款派工',()=>{
 const {game,s,march,chart,build}=start();
 const before=structuredClone(s);
 assert.match(build('house'),/产地/);
 assert.match(planHouse(game,march,chart,0,null).error,/选择/);
 const first=suggestHouse(game,march,chart,0);
 assert.ok(!first.error,first.error);
 const second=suggestHouse(game,march,chart,0,null,first.site);
 assert.ok(!second.error,second.error);
 assert.notDeepEqual(first.site,second.site);
 assert.match(planHouse(game,march,{explored:()=>false},0,second.site).error,/探索/);
 assert.ok(planHouse(game,march,chart,0,land.hub).error);
 const plan=planHouse(game,march,chart,0,second.site);
 assert.equal(plan.crew,s.units[0]);
 assert.deepEqual(s,before);
 assert.equal(game.issue('house',plan.site,march,plan.crew),'');
 assert.deepEqual(s.houses[0].site,second.site);
 assert.equal(s.ap,2);
 const {wood,stone}=before.stores.stock;
 assert.equal(s.stores.stock.wood,wood-20);
 assert.equal(s.stores.stock.stone,stone-10);
 game.tick(60);
 assert.ok(planHouse(game,march,chart,0,second.site).error);
 assert.equal(s.houses.length,1);
});

test('派工按本邑队伍离地块的距离排序，跳过不可到达的队伍，指定劳作队时不换人',()=>{
 const {game,s,march,chart}=start();
 assert.equal(game.produce(6),'');game.tick(5);
 const {site}=suggestHouse(game,march,chart,0);
 const [far,near]=s.units;
 far.x=site.x+5;near.x=site.x+2;near.z=far.z=site.z;
 const order=[];
 const routes={query(u){order.push(u);return {error:u===near?'不可达':''}}};
 const before=structuredClone(s);
 assert.equal(planHouse(game,march,chart,0,site).crew,near);
 assert.equal(planHouse(game,routes,chart,0,site).crew,far);
 assert.deepEqual(order,[near,far]);
 assert.match(planHouse(game,routes,chart,0,site,near).error,/无法抵达/);
 assert.deepEqual(s,before);
});

test('一键派工保留行军命令，不能从其他聚点抽调待命劳作队',()=>{
 const {game,s,march,chart,build}=start();
 const crew=s.units[0];
 assert.equal(march.send(crew,0,0,s),'');
 const before=structuredClone(crew);
 assert.match(suggestHouse(game,march,chart,0).error,/空闲/);
 assert.deepEqual(crew,before);
 assert.equal(game.produce(6),'');game.tick(5);
 s.units[1].origin=1;
 assert.match(build('wood'),/空闲/);
 assert.equal(s.ap,5);assert.equal(s.facilities.length,0);
});

test('两支队伍并行施工时各占一处产地，竣工后详情与总账同步增产',()=>{
 // 将近村石场也设为木材产地，在初始范围内验证同类工地互斥和叠加。
 const sites=near.features.map(p=>p.kind==='stone'?{...p,kind:'wood'}:p);
 const {game,s,build,known}=start({...near,features:sites});
 for(const p of sites)known.add(p);
 assert.equal(game.produce(6),'');game.tick(5);
 const baseline=townYield(s,s).wood;
 assert.equal(build('wood'),'');game.tick(1);
 assert.equal(build('wood'),'');
 assert.equal(s.ap,0);
 assert.equal(s.facilities.length,2);
 assert.notEqual(s.facilities[0].site,s.facilities[1].site);
 assert.equal(townYield(s,s).wood,baseline);
 assert.equal(game.buildRadius(),9);
 game.tick(180);
 assert.equal(game.buildRadius(),12);
 assert.equal(townYield(s,s).wood,baseline+36);
 assert.equal(s.stores.rates.wood,baseline+36);
 assert.equal(s.stores.ledger.shell,10);
});

test('未探明产地时两种入口都不能派工，探明一种资源不解锁另一种',()=>{
 for(const kind of ['wood','stone']){
  const {game,s,march,known,build}=start(near),crew=s.units[0];
  const sites=near.features.filter(p=>p.kind===kind);
  const other=kind==='wood'?'stone':'wood';
  const before=structuredClone(s);
  assert.match(build(kind),/探明/);
  assert.match(game.issue('build',sites[0],march,crew),/探明/);
  assert.deepEqual(s,before);
  known.add(sites[0]);
  assert.match(build(other),/探明/);
  assert.equal(build(kind),'');
  assert.equal(s.facilities[0].site,sites[0]);
  assert.equal(s.ap,2);
  game.tick(60);
  assert.match(build(kind),/探明/);
  assert.equal(s.facilities.length,1);
  assert.equal(s.ap,5);
  assert.ok(!crew.target&&!crew.job);
 }
});
