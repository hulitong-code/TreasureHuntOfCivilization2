import {villageRadius} from '../源码/homeland-dimensions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHomeland,residents} from '../源码/homeland-rules.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {townYield} from '../源码/homeland-stores.js';
import {edge,treeKey,treeTrunks} from '../源码/homeland-trees.js';

const at=(x,z)=>({x,z}),valley=generateHomeland('0PX7P42');
const flat={
 seed:'分邑',founder:at(0,0),hub:at(-2,-2),homes:[],shelters:[],trail:[],ditch:[],plots:[],features:[],
 bounds:{minX:-40,maxX:40,minZ:-40,maxZ:40},
 ground:(x,z)=>z>5?-.1:.2,passable:(x,z)=>z<=5,shore:(x,z)=>5-z
};
const group={men:3,women:2},pair={men:1,women:1};
function begin(land=valley){
 const game=createHomeland(land),s=game.state,march=createLocalMarch(land,land.ground);
 assert.equal(game.issue('found'),'');game.tick(8);
 function produce(index=0){
  assert.equal(game.produce(2,index),'');game.tick(8);
  const u=s.units.at(-1);
  assert.equal(u.id,2);
  assert.equal(game.atHome(u),true);
  return u;
 }
 function send(unit,site){
  assert.equal(march.send(unit,site.x,site.z,s),'');
  march.tick(unit,120);
  assert.equal(unit.target,null);
 }
 return {game,s,march,produce,send,u:produce()};
}

test('开拓者分男女选择成年平民，给原邑留一对并预留在训者，重复装载和伪造队伍均拒绝',()=>{
 const {game,s,u}=begin();
 assert.equal(residents[2].name,'开拓者');
 assert.deepEqual(game.settlerLimits(u),{men:4,women:3,capacity:11});
 assert.equal(game.produce(5),'');
 assert.equal(game.settlerLimits(u).women,2);
 for(const invalid of [undefined,{}, {men:0,women:2},{men:3,women:3},{men:5,women:1},{men:1,women:1.5},{men:'1',women:1}]){
  assert.ok(game.loadReason(u,invalid));
  assert.ok(game.loadSettlers(u,invalid));
 }
 for(const other of [s.units[0],{...u}])assert.ok(game.loadSettlers(other,pair));
 assert.deepEqual(s.population,{men:5,women:4});
 assert.equal(game.loadSettlers(u,{men:4,women:2}),'');
 assert.ok(game.loadSettlers(u,pair));
 assert.deepEqual(s.population,{men:1,women:2});
 game.tick(6);
 assert.deepEqual(s.population,pair);
 assert.equal(game.used(),10);
 assert.equal(game.unloadSettlers(u),'');
 assert.ok(game.unloadSettlers(u));
 assert.deepEqual(s.population,{men:5,women:3});
 assert.equal(game.used(),10);
});

test('两支开拓队分别携民，途中保留口粮和床位，只有回到原邑才可归户',()=>{
 const {game,s,march,u,produce,send}=begin(),second=produce();
 const before=townYield(s,s);
 assert.equal(game.loadSettlers(u,{men:2,women:1}),'');
 assert.equal(game.loadSettlers(second,pair),'');
 assert.deepEqual(s.population,{men:2,women:1});
 assert.deepEqual([game.count(),game.travelling(),game.deployed(),game.used()],[3,5,7,10]);
 assert.equal(game.family().free,2);
 assert.equal(march.send(u,-.25,8.5,s),'');
 assert.ok(game.unloadSettlers(u));
 assert.match(game.settle(u),/抵达/);
 assert.match(game.issue('move',undefined,march,u),/随行/);
 game.tick(6);
 assert.deepEqual(townYield(s,s),before);
 assert.equal(s.stores.food.adults,10);
 assert.equal(s.stores.food.consumption,20);
 assert.equal(s.stores.ledger.influence,15);
 march.tick(u,60);
 assert.ok(game.unloadSettlers(u));
 assert.equal(game.unloadSettlers(second),'');
 assert.deepEqual(u.passengers,{men:2,women:1});
 assert.equal(game.travelling(),3);
 send(u,game.homeGate(u,march));
 assert.equal(game.unloadSettlers(u),'');
 assert.deepEqual(s.population,{men:5,women:3});
 assert.equal(game.travelling(),0);
 assert.equal(game.loadSettlers(u,pair),'');
 const fresh=begin();
 assert.equal(fresh.game.travelling(),0);
 assert.deepEqual(fresh.s.population,{men:5,women:4});
});

test('新聚点最多迁入十一名随行者和一名开拓者，随行期间孩子不能替代留守的最后一对成年人',()=>{
 const {game,s,u,send}=begin(flat);
 s.houses.push({site:at(-5,-2),origin:0,progress:1});
 s.population={men:8,women:8};
 assert.match(game.loadSettlers(u,{men:6,women:6}),/11/);
 const group={men:6,women:5};
 assert.equal(game.loadSettlers(u,group),'');
 assert.equal(game.family().free,0);
 game.tick(30);
 assert.equal(s.births,0);
 assert.equal(game.unloadSettlers(u),'');
 assert.equal(game.used(),game.capacity());
 assert.equal(game.loadSettlers(u,group),'');
 send(u,at(9,3.3));
 assert.equal(game.settle(u),'');
 assert.deepEqual(game.town(1).population,{men:6,women:6});
 assert.equal(game.used(1),game.capacity(1));
 assert.equal(game.used(),5);
 assert.equal(s.stores.food.adults,17);
 assert.equal(s.units.includes(u),false);
 assert.ok(game.settle(u));
 const other=begin(flat);
 other.s.houses.push({site:at(-5,-2),origin:0,progress:1});
 other.game.tick(30);
 const id=other.s.children[0].sex==='men'?1:5;
 assert.equal(other.game.loadSettlers(other.u,{men:4,women:3}),'');
 assert.deepEqual(other.s.population,pair);
 assert.match(other.game.produce(id),/需留/);
 assert.equal(other.game.unloadSettlers(other.u),'');
 assert.equal(other.game.produce(id),'');
});

test('旧村优先接收实际随行人数，分邑可再派自己的开拓者，人口不重复扣除',()=>{
 const {game,s,u,produce,send}=begin(),site=game.nearestVillage(u);
 const selected={men:3,women:3};
 assert.equal(game.loadSettlers(u,selected),'');
 send(u,site);
 assert.equal(game.settlementSite(u),site);
 assert.equal(game.settle(u),'');
 assert.deepEqual(s.population,{men:2,women:1});
 assert.deepEqual(game.town(1).population,{men:3,women:4});
 assert.equal(s.units.includes(u),false);
 assert.equal(game.deployed(),0);
 assert.equal(game.travelling(),0);
 assert.equal(game.used()+game.used(1),10);
 game.tick(5);
 const other=produce(1);
 assert.equal(game.loadSettlers(other,{men:2,women:1}),'');
 assert.deepEqual(game.town(1).population,{men:1,women:2});
 assert.equal(game.travelling(1),3);
 send(other,game.nearestVillage(other));
 assert.equal(game.settle(other),'');
 assert.deepEqual(game.town(2).population,{men:2,women:2});
 assert.equal(s.units.includes(other),false);
 assert.deepEqual(s.population,{men:2,women:1});
 assert.equal(s.stores.food.adults,10);
 assert.deepEqual([0,1,2].map(i=>game.used(i)),[3,3,4]);
});

test('同邑再生产开拓者后，已落户的原队伍不能占用新队伍或重复转入人口',()=>{
 const {game,s,u,produce,send}=begin(flat);
 assert.equal(game.loadSettlers(u,pair),'');
 send(u,at(9,3.3));
 assert.equal(game.settle(u),'');
 game.tick(5);
 const next=produce();
 assert.ok(game.settle(u));
 assert.ok(game.loadSettlers(u,pair));
 assert.equal(s.units.includes(next),true);
 assert.equal(game.loadSettlers(next,pair),'');
 send(next,at(-12,0));
 assert.equal(game.settle(next),'');
 assert.equal(game.has(2),false);
 assert.deepEqual(s.population,{men:3,women:1});
 for(const index of [1,2])assert.deepEqual(game.town(index).population,{men:1,women:2});
 assert.equal(s.stores.food.adults,10);
 assert.equal(s.stores.food.consumption,20);
});

test('自由选址只接受随队平民，候选预览不能远程定居，落成后拥有自己的建设范围和劳作队',()=>{
 const {game,s,march,u}=begin(),site=at(-.25,8.5),count=valley.features.length;
 const before=new Map(s.felled);
 assert.match(game.settleReason(u,site),/带上平民/);
 assert.equal(game.loadSettlers(u,group),'');
 assert.equal(game.settleReason(u,site),'');
 assert.ok(game.settle(u));
 assert.equal(march.send(u,site.x,site.z,s),'');
 assert.equal(game.settleReason(u,site),'');
 assert.ok(game.settle(u));
 march.tick(u,90);
 s.ap=2;
 assert.match(game.settle(u),/行动点/);
 assert.deepEqual(u.passengers,group);
 assert.equal(s.outposts.length,0);
 assert.deepEqual(s.felled,before);
 game.tick(1);
 assert.equal(game.settle(u),'');
 const t=game.town(1);
 assert.equal(s.ap,0);
 assert.equal(t.site.custom,true);
 assert.equal(t.site.x,site.x);assert.equal(t.site.z,site.z);
 assert.deepEqual(t.fields,[]);
 assert.deepEqual(t.plots,[]);
 assert.deepEqual(t.population,{men:3,women:3});
 assert.equal(s.units.includes(u),false);
 assert.equal(game.has(2),false);
 assert.equal(game.deployed(),0);
 assert.deepEqual(s.population,{men:2,women:2});
 assert.equal(s.units.at(-1).origin,1);
 assert.equal(s.units.at(-1).id,6);
 assert.equal(game.buildRadius(1),9);
 assert.equal(game.inBuildRange(site),false);
 assert.equal(s.stores.food.adults,10);
 assert.equal(valley.features.length,count);
 assert.equal(valley.features.includes(t.site),false);
 assert.ok(game.loadSettlers(u,pair));
 game.tick(5);
 assert.ok(game.settle(u));
 assert.equal(s.outposts.length,1);
});

test('推荐只返回已探明且可达的平地，正式落户才清理新址树木并按棵计入库存',()=>{
 const {game,s,march,u,send}=begin(),all=()=>true;
 const before=new Map(s.felled);
 assert.equal(game.loadSettlers(u,group),'');
 assert.equal(game.suggestSettlement(u,()=>false,march),undefined);
 assert.equal(game.suggestSettlement(u,all,{query:()=>({error:'不通'})}),undefined);
 const site=game.suggestSettlement(u,all,march),wood=s.stores.stock.wood;
 assert.ok(site);
 assert.equal(game.settleReason(u,site),'');
 assert.equal(u.target,null);
 assert.deepEqual(s.felled,before);
 const trees=[];
 for(let x=Math.floor((site.x-1.43)/edge)*edge;x<=site.x+1.43;x+=edge){
  for(let z=Math.floor((site.z-1.43)/edge)*edge;z<=site.z+1.43;z+=edge){
   trees.push(...treeTrunks(valley,x,z).filter(p=>Math.hypot(p.x-site.x,p.z-site.z)<1.43));
  }
 }
 assert.ok(trees.length>0);
 send(u,site);
 assert.deepEqual(s.felled,before);
 assert.equal(game.settle(u),'');
 assert.ok(trees.every(p=>s.felled.has(treeKey(p))));
 assert.equal(s.stores.stock.wood,wood+s.felled.size-before.size);
});

test('自建聚点避开村寨、产地、坡地、河岸、屋舍、田地和在建沟路，反向选址同样避开新聚点',()=>{
 const land={...flat,features:[{...at(22,0),kind:'tribe'},{...at(10,-10),kind:'wood',r:1.45}],
  ground:(x,z)=>x< -10?.2+.23*Math.abs(x+18):flat.ground(x,z)};
 const {game,s,march,u,send}=begin(land);
 assert.equal(game.loadSettlers(u,group),'');
 const rejects=(p,reason)=>assert.match(game.settleReason(u,p),reason);
 rejects(at(0,0),/聚点/);rejects(at(22,-3),/部落/);
 rejects(at(10,-9),/产地/);rejects(at(-18,0),/平地/);
 rejects(at(9,4),/水面/);rejects(at(39,0),/边界/);
 const site=at(9,3.3);
 for(const [items,item,reason] of [
  [s.houses,{site},/居民屋/],[s.plots,{...site,w:1.1,d:.8},/田地/],
  [s.canals,{path:[at(6,3),at(14,3)]},/沟渠/],[s.roads,{path:[at(6,2.2),at(14,2.2)]},/道路/]
 ]){
  items.push(item);rejects(site,reason);items.pop();
 }
 assert.equal(s.ap,5);
 send(u,site);
 assert.equal(game.settle(u),'');game.tick(6);
 const worker=s.units.at(-1);
 assert.match(game.reason('house',site,worker),/聚点/);
 assert.match(game.fieldReason(at(9,3.9),1),/聚点/);
 assert.match(game.canalReason(at(9,4.6),at(9,1.5),1),/聚点/);
 const detour=game.roadPlan({...worker,...at(5,3.3)},at(13,3.3),march);
 assert.ok(detour.length>8);
 assert.ok(detour.path.every(p=>Math.hypot(p.x-site.x,p.z-site.z)>=villageRadius));
});
