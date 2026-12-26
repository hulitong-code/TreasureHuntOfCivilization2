import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {constructionTrees} from '../源码/homeland-lots.js';
import {treeKey,treeTrunks} from '../源码/homeland-trees.js';
import {housing} from '../源码/homeland-towns.js';
import {facilities} from '../源码/homeland-deposits.js';

const valley=generateHomeland('15WW9EP');
const site={x:-5.46,z:5.01};
function start(land=valley){
 const game=createHomeland(land,()=>true);
 assert.equal(game.issue('found'),'');
 game.tick(10);
 return {game,s:game.state,worker:game.state.units[0],march:createLocalMarch(land,land.ground)};
}

test('苇湾按主厅与三栋附房共同清场，营建开始之前不伐树，重开复原',()=>{
 const land=generateHomeland('0PX7P42'),game=createHomeland(land),s=game.state;
 const targets=constructionTrees(land,s,'found');
 assert.ok(targets.length>0);
 assert.equal(game.issue('found'),'');
 game.tick(.2);
 assert.equal(s.job.phase,'out');
 assert.equal(s.felled.size,0);
 assert.equal(s.stores.stock.wood,60);
 game.tick(2.5);
 assert.equal(s.founded,false);
 assert.ok(s.foundation>0);
 assert.deepEqual(new Set(s.felled.keys()),new Set(targets.map(treeKey)));
 assert.equal(s.stores.stock.wood,60+targets.length);
 const fresh=createHomeland(land).state;
 assert.equal(fresh.felled.size,0);
 assert.equal(constructionTrees(land,fresh,'found').length,targets.length);
});

test('居民屋可直接选在树位上，预览及前往工地不伐树，抵达才陆续清理并入库',()=>{
 const {game,s,march,worker}=start(),control=start();
 const targets=constructionTrees(valley,s,'house',site);
 assert.equal(targets.length,3);
 assert.ok(targets.some(p=>Math.hypot(p.x-site.x,p.z-site.z)<.02),'地基内有树干');
 assert.ok(targets.some(p=>Math.hypot(p.x-site.x,p.z-site.z)>1),'近旁有树冠遮挡');
 for(let i=0;i<4;i++)assert.equal(game.houseTrees(site),3);
 const original=s.stores.stock.wood;
 assert.equal(game.issue('house',site,{send:()=>'无法抵达'},worker),'无法抵达');
 assert.equal(s.felled.size,0);
 assert.equal(s.stores.stock.wood,original);
 assert.equal(game.issue('house',site,march,worker),'');
 assert.equal(s.stores.stock.wood,original-housing.wood);
 const job=worker.job,arrival=job.remaining-housing.seconds;
 game.tick(arrival-.01);
 assert.equal(s.houses[0].progress,0);
 assert.equal(s.felled.size,0);
 game.tick(.02);
 assert.equal(s.felled.size,1);
 game.tick(1);
 assert.equal(s.houses[0].progress<1,true);
 assert.equal(job.felled,3);
 assert.deepEqual(new Set(s.felled.keys()),new Set(targets.map(treeKey)));
 assert.ok([...s.felled.values()].every(t=>t>=10+arrival-1e-8&&t<11+arrival));
 assert.equal(game.houseTrees(site),0);
 control.game.tick(arrival+1.01);
 assert.equal(s.stores.stock.wood,control.s.stores.stock.wood-housing.wood+3);
});

test('伐木场和采石厂抵达后只处理遮挡各自院场的树，完工后持续产量照旧',()=>{
 const forest=generateHomeland('渭水');
 for(const [kind,n] of [['wood',2],['stone',2]]){
  const {game,s,march,worker}=start(forest),[deposit]=game.buildSites(kind);
  const targets=constructionTrees(forest,s,'build',deposit);
  assert.equal(targets.length,n);
  const before=s.stores.rates[kind];
  assert.equal(game.issue('build',deposit,march,worker),'');
  const job=worker.job;
  game.tick(job.remaining-facilities[kind].seconds-.05);
  assert.equal(s.felled.size,0);
  game.tick(1);
  assert.equal(job.felled,n);
  assert.deepEqual(new Set(s.felled.keys()),new Set(targets.map(treeKey)));
  assert.equal(s.stores.rates[kind],before);
  game.tick(job.remaining);
  assert.equal(s.stores.rates[kind],before+facilities[kind].rate);
  assert.equal(s.felled.size,n);
 }
});

test('两队并行施工共享遮挡树只砍一次，满仓不溢出',()=>{
 const {game,s,march,worker}=start();
 assert.equal(game.produce(6),'');game.tick(10);
 const other={x:-7.6,z:3.3},crew=s.units[1];
 const hits=[site,other].flatMap(p=>constructionTrees(valley,s,'house',p).map(treeKey));
 assert.equal(hits.length,5);
 assert.equal(new Set(hits).size,4);
 assert.equal(game.issue('house',site,march,worker),'');
 game.tick(1);
 assert.equal(game.issue('house',other,march,crew),'');
 const a=worker.job,b=crew.job;
 s.stores.stock.wood=s.stores.limit-1;
 game.tick(20);
 assert.equal(a.felled+b.felled,4);
 assert.deepEqual(new Set(s.felled.keys()),new Set(hits));
 assert.equal(s.stores.stock.wood,s.stores.limit);
});

test('开拓者在密林中自建新聚点，确认失败不砍树，成功后按真实树位清理',()=>{
 const land={...valley,features:[],ground:()=>.2,passable:()=>true,
  biome:()=>'forest',shore:()=>4,crossing:()=>4};
 const {game,s}=start(land);
 assert.equal(game.produce(2),'');game.tick(10);
 const settler=s.units.find(p=>p.id===2);
 assert.equal(game.loadSettlers(settler,{men:2,women:2}),'');
 const grove=treeTrunks(land,-136,-64);
 const plot=grove.find(p=>grove.filter(q=>Math.hypot(q.x-p.x,q.z-p.z)<1.35).length>2);
 assert.ok(plot);
 Object.assign(settler,{x:plot.x,z:plot.z});
 const before=new Map(s.felled),wood=s.stores.stock.wood;
 const targets=constructionTrees(land,s,'village',plot);
 assert.ok(targets.length>2);
 s.ap=2;
 assert.match(game.settle(settler),/行动点/);
 assert.deepEqual(s.felled,before);
 s.ap=3;
 assert.equal(game.settle(settler),'');
 assert.equal(s.felled.size,before.size+targets.length);
 assert.ok(targets.every(p=>s.felled.has(treeKey(p))));
 assert.equal(s.stores.stock.wood,wood+targets.length);
});
