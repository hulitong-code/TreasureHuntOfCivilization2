import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHomeland,residents} from '../源码/homeland-rules.js';
import {suggestHouse} from '../源码/homeland-dispatch.js';
import {createLocalMarch} from '../源码/homeland-march.js';

// 石埠与苇湾都在水边，便于分别选择两处河岸空地。
const land=generateHomeland('84');
const banks=[{x:-.5,z:.5},{x:-2,z:-4.5}],remoteBanks=[{x:-11.5,z:-12.5},{x:-9.5,z:-12}];
const unit=(g,id,origin=0)=>g.state.units.find(u=>u.id===id&&u.origin===origin);
const crews=(g,origin)=>g.state.units.filter(u=>u.id===6&&u.origin===origin);
function train(g,id,origin=0){
 assert.equal(g.produce(id,origin),'');
 g.tick(10);
 assert.equal(g.town(origin).production,null);
 return g.state.units.findLast(u=>u.id===id&&u.origin===origin);
}
function home(){
 const g=createHomeland(land);
 const march=createLocalMarch(land,land.ground);
 assert.equal(g.issue('found'),'');
 g.tick(10);
 assert.equal(g.count(),10);
 return {g,march};
}
function twoTowns(){
 const {g,march}=home(),settler=train(g,2);
 const site=g.nearestVillage(settler);
 assert.equal(march.send(settler,site.x,site.z,g.state),'');
 march.tick(settler,240);
 assert.equal(g.settle(settler),'');
 g.tick(5);
 return {g,march};
}

function checkPopulation(g){
 const towns=[g.state,...g.state.outposts];
 const total=towns.reduce((n,t)=>n+g.used(t.index),0);
 assert.equal(total,10+towns.reduce((n,t)=>n+t.births,0));
 const {adults,children}=g.state.stores.food;
 assert.equal(adults+children,total);
}
function newHouse(g,march,origin){
 const plan=suggestHouse(g,march,{explored:()=>true},origin);
 assert.ok(!plan.error,plan.error);
 assert.equal(g.issue('house',plan.site,march,plan.crew),'');
 const builder=crews(g,origin).find(u=>u.job?.kind==='house');
 g.tick(builder.job.remaining);
 assert.equal(g.family(origin).houses.length,1);
 checkPopulation(g);
}
function fullOutpost(){
 const {g,march}=twoTowns();
 newHouse(g,march,1);
 // 补足口粮，等到全部空位都由自然出生的孩子填满并成年。
 g.state.stores.stock.grain=300;
 g.tick(12*30+90);
 assert.equal(g.town(1).births,12);
 assert.equal(g.town(1).children.length,0);
 assert.equal(g.used(1),g.capacity(1));
 checkPopulation(g);
 return {g,march};
}

test('七类人物都能重复生产，每名新人物独立行动，只转出本地一名对应性别居民',()=>{
 assert.equal(residents.length,7);
 for(const [id,{sex,seconds}] of residents.entries()){
  const {g,march}=home(),{state}=g;
  assert.equal(g.deployed(),0);
  assert.equal(g.used(),10);
  const first=train(g,id);
  assert.ok(g.has(id));
  assert.equal(g.count(),9);assert.equal(g.deployed(),1);
  assert.equal(g.produce(id),'');
  g.tick(seconds-.1);
  assert.equal(g.count(),9);assert.equal(g.deployed(),1);
  g.cancelProduction();
  assert.equal(state.ap,5);assert.equal(g.used(),10);
  const second=train(g,id);
  assert.notEqual(first.key,second.key);
  assert.deepEqual(state.units.map(u=>u.id),[6,id,id]);
  assert.equal(new Set(state.units.map(u=>u.key)).size,3);
  assert.deepEqual(state.population,sex==='men'?{men:3,women:5}:{men:5,women:3});
  assert.equal(g.count(),8);assert.equal(g.deployed(),2);assert.equal(g.used(),10);
  const before=structuredClone(second);
  const plot=banks[0];
  assert.equal(march.send(first,plot.x,plot.z,state),'');
  march.tick(first,30);
  assert.deepEqual([first.x,first.z],[plot.x,plot.z]);
  assert.deepEqual(second,before);
 }
});

test('没有招纳入口，未建居民屋时长期等待、调遣和开设分邑均不增加总人口',()=>{
 const {g}=twoTowns();
 for(const key of ['admit','incoming','householdReason'])assert.equal(key in g,false);
 for(const origin of [0,1]){
  assert.ok(g.produce('household',origin));
  assert.equal(g.town(origin).production,null);
 }
 assert.equal(g.state.ap,5);
 assert.ok(g.issue('household'));
 train(g,6,1);train(g,5);
 g.tick(3600);
 assert.deepEqual([g.used(),g.used(1)],[5,5]);
 assert.deepEqual([g.state.births,g.town(1).births],[0,0]);
 checkPopulation(g);
});

test('分邑自然满员仍能转任，外派不腾出出生名额，开田扩容后才继续生育',()=>{
 const {g,march}=fullOutpost(),remote=g.town(1);
 assert.equal(g.capacity(1),17);
 assert.equal(g.bonus(1),5);assert.equal(g.bonus(),0);
 for(const id of [1,1,0,3,6,5,5,2,2,5]){
  const previous=g.deployed(1);
  train(g,id,1);
  assert.equal(g.deployed(1),previous+1);
  assert.equal(g.count(1),17-g.deployed(1));
  assert.equal(g.used(1),g.capacity(1));
  assert.equal(remote.births,12);
  assert.equal(remote.production,null);
  assert.equal(g.state.ap,5);
  checkPopulation(g);
 }
 assert.deepEqual([g.count(),g.deployed(),g.used()],[5,0,5]);
 const farmer=unit(g,5,1);
 assert.equal(g.cultivate(farmer,remoteBanks[0],march),'');
 march.tick(farmer,60);
 g.tick(60);
 assert.equal(g.capacity(1),21);
 assert.deepEqual([g.count(1),g.deployed(1),g.used(1)],[8,10,18]);
 assert.equal(remote.births,13);
 checkPopulation(g);
});

test('开拓者抵达中立村落后才可设立聚点，同一地点不能重复设立',()=>{
 const {g,march}=home(),{state}=g;
 const settler=train(g,2),site=g.nearestVillage(settler);
 assert.equal(site.kind,'village');
 assert.ok(g.settle(settler));
 assert.equal(march.send(settler,site.x,site.z,state),'');
 assert.ok(g.settle(settler));
 assert.equal(state.outposts.length,0);
 assert.equal(state.ap,5);
 march.tick(settler,240);
 assert.equal(g.produce(0),'');
 assert.match(g.settle(settler),/行动点/);
 assert.equal(state.outposts.length,0);
 g.cancelProduction();
 assert.equal(g.settle(settler),'');
 assert.equal(state.ap,2);
 assert.equal(g.town(1).site,site);
 assert.deepEqual(g.town(1).population,{men:2,women:3});
 assert.deepEqual(state.population,{men:3,women:2});
 assert.equal(unit(g,2),undefined);
 checkPopulation(g);
 g.tick(5);
 assert.ok(g.settle(settler));
 assert.equal(state.outposts.length,1);
 assert.equal(state.ap,5);

 const successor=train(g,2,1),next=g.nearestVillage(successor);
 assert.notEqual(next,site);
 assert.equal(march.send(successor,next.x,next.z,state),'');
 march.tick(successor,240);
 assert.equal(g.settle(successor),'');
 assert.equal(g.town(2).site,next);
 assert.deepEqual(state.population,{men:3,women:2});
 assert.deepEqual(g.town(1).population,{men:1,women:1});
 assert.deepEqual(g.town(2).population,{men:1,women:2});
 assert.deepEqual([0,1,2].map(i=>g.deployed(i)),[0,0,0]);
 assert.deepEqual([0,1,2].map(i=>g.used(i)),[5,2,3]);
 g.tick(60);
 for(const origin of [0,1,2])assert.equal(crews(g,origin).length,1);
 checkPopulation(g);
});

test('分邑开拓者只从本邑迁出平民，原聚点与在外单位不受影响',()=>{
 const {g,march}=fullOutpost(),settler=train(g,2,1),site=g.nearestVillage(settler);
 const home={...g.state.population},before={...g.town(1).population};
 assert.equal(march.send(settler,site.x,site.z,g.state),'');
 march.tick(settler,240);
 assert.equal(g.settle(settler),'');
 assert.deepEqual(g.state.population,home);
 assert.deepEqual(g.town(1).population,{men:before.men-2,women:before.women-2});
 assert.equal(unit(g,2,1),undefined);
 assert.deepEqual(g.town(2).population,{men:2,women:3});
 checkPopulation(g);
});

test('迁居须为在训者留位并给原籍留一对，人数不足不扣点或打断生产',()=>{
 for(const id of [1,5])for(const spare of [1,2]){
  const {g,march}=home(),settler=train(g,2),site=g.nearestVillage(settler);
  const {sex}=residents[id];
  while(g.state.population[sex]>spare+1)train(g,id);
  assert.equal(march.send(settler,site.x,site.z,g.state),'');
  march.tick(settler,240);
  assert.equal(g.produce(id),'');
  const job=structuredClone(g.state.production),before={...g.state.population};
  assert.equal(g.state.ap,3);
  if(spare===1){
   assert.ok(g.settle(settler));
   assert.deepEqual(g.state.population,before);
   assert.equal(g.state.outposts.length,0);
   assert.equal(g.state.ap,3);
  }else{
   assert.equal(g.settle(settler),'');
   assert.deepEqual(g.town(1).population,{men:1,women:2});
   assert.equal(g.state.ap,0);
  }
  assert.deepEqual(g.state.production,job);
  g.tick(10);
  assert.equal(g.state.population[sex],1);
  assert.ok(g.settle(settler));
  assert.equal(g.state.ap,5);
  checkPopulation(g);
 }
});

test('聚点共用行动点，生产槽各自推进，按来源和性别在到任时转出居民',()=>{
 const {g}=twoTowns(),{state}=g,remote=g.town(1);
 assert.equal(g.produce(1),'');
 assert.equal(g.produce(5,1),'');
 assert.equal(state.ap,1);
 assert.equal(state.production.id,1);
 assert.equal(remote.production.id,5);
 g.tick(3.5);
 assert.ok(g.produce(0,1));
 assert.ok(g.produce(0));
 assert.deepEqual(state.population,{men:3,women:2});
 assert.deepEqual(remote.population,{men:2,women:3});
 g.tick(.5);
 assert.deepEqual(state.population,{men:2,women:2});
 assert.deepEqual(remote.population,{men:2,women:2});
 assert.equal(unit(g,1).sex,'men');
 assert.equal(unit(g,5,1).sex,'women');
 assert.equal(g.productionReason(1),'');
 assert.equal(g.productionReason(5,1),'');
 assert.deepEqual([g.deployed(),g.deployed(1)],[1,1]);
 assert.deepEqual([g.used(),g.used(1)],[5,5]);
 assert.equal(state.ap,5);
 assert.equal(g.produce(1,1),'');
 assert.equal(g.produce(5),'');
 g.tick(10);
 assert.deepEqual(state.population,{men:2,women:1});
 assert.deepEqual(remote.population,{men:1,women:2});
 checkPopulation(g);
 for(const id of [1,5])assert.notEqual(unit(g,id).key,unit(g,id,1).key);
});

test('外地行商只优惠本地生产，取消只退本次实付点数且不影响其他聚点',()=>{
 const {g}=twoTowns(),{state}=g;
 train(g,3,1);
 assert.equal(g.price(4),3);
 assert.equal(g.price(4,1),2);
 assert.equal(g.produce(4),'');
 assert.equal(g.produce(2,1),'');
 assert.equal(state.ap,0);
 const job=structuredClone(state.production);
 g.cancelProduction(1);
 g.cancelProduction(1);
 assert.equal(state.ap,2);
 assert.deepEqual(state.production,job);
 assert.equal(g.town(1).production,null);
 g.tick(10);
 assert.ok(g.has(4));
 assert.ok(!g.has(2,1));
 assert.deepEqual(state.population,{men:2,women:2});
 assert.deepEqual(g.town(1).population,{men:1,women:3});
 checkPopulation(g);
});

test('默认劳作队不占人口，增派的每队转出一名男性，身份独立，缺人时不得扣点',()=>{
 const {g}=twoTowns(),{state}=g;
 assert.equal(crews(g,0).length,1);
 assert.equal(crews(g,1).length,1);
 assert.equal(g.count(1),5);
 assert.equal(g.produce(6,1),'');
 g.tick(residents[6].seconds/2);
 g.cancelProduction(1);
 assert.equal(g.count(1),5);
 assert.equal(crews(g,1).length,1);
 train(g,6,1);
 assert.equal(crews(g,1).length,2);
 assert.deepEqual(g.town(1).population,{men:1,women:3});
 assert.match(g.produce(6,1),/男/);
 assert.match(g.produce(0,1),/男/);
 assert.equal(state.ap,5);
 assert.equal(g.town(1).production,null);
 assert.deepEqual(state.population,{men:3,women:2});
 train(g,6);train(g,6);
 train(g,5,1);train(g,5,1);train(g,5);
 assert.equal(crews(g,0).length,3);
 assert.equal(new Set(state.units.map(u=>u.key)).size,state.units.length);
 for(const origin of [0,1]){
  assert.deepEqual(g.town(origin).population,{men:1,women:1});
  assert.match(g.produce(5,origin),/女/);
  assert.match(g.produce(6,origin),/男/);
  assert.equal(g.town(origin).production,null);
 }
 assert.equal(state.ap,5);
 checkPopulation(g);
});

test('只剩一对平民时须留其生育，有同性别孩子待成年才可派出对应成人',()=>{
 const {g,march}=twoTowns(),t=g.town(1);
 train(g,6,1);train(g,5,1);train(g,5,1);
 newHouse(g,march,1);
 assert.ok(g.produce(6,1));
 assert.ok(g.produce(5,1));
 g.tick(30);
 assert.equal(t.children.length,1);
 const {sex}=t.children[0],id=sex==='men'?6:5;
 assert.ok(g.produce(id===6?5:6,1));
 train(g,id,1);
 assert.equal(t.population[sex],0);
 assert.equal(g.family(1).pairs,0);
 assert.ok(g.produce(id,1));
 g.tick(80);
 assert.equal(t.population[sex],1);
 assert.equal(g.family(1).pairs,1);
 assert.equal(t.births,1);
 checkPopulation(g);
});

test('同一聚点的两名农耕者可分别开田，停下一人不影响另一人的进度',()=>{
 const {g,march}=home(),a=train(g,5),b=train(g,5);
 assert.equal(g.cultivate(a,banks[0],march),'');
 assert.ok(g.cultivate(b,banks[0],march));
 assert.equal(g.cultivate(b,banks[1],march),'');
 march.tick(a,20);march.tick(b,20);g.tick(1);
 assert.equal(g.state.fields.length,2);
 for(const field of g.state.fields)assert.ok(field>0&&field<1);
 g.stopCultivation(a);g.tick(3);
 assert.deepEqual(g.state.fields,[1]);
 assert.equal(g.state.plots[0].x,banks[1].x);
 assert.equal(g.state.plots[0].z,banks[1].z);
 assert.deepEqual([g.count(),g.deployed(),g.used(),g.capacity()],[8,2,10,16]);
});

test('勘河人先勘察，开拓者再转移住户，劳作队误接单不扣点也不打断行军',()=>{
 const {g,march}=home(),{state}=g;
 const scout=train(g,1),settler=train(g,2),worker=unit(g,6);
 const starts=[scout,settler].map(u=>[u.x,u.z]);
 const plot=banks[0];
 assert.equal(march.send(worker,plot.x,plot.z,state),'');
 const before=structuredClone(worker);
 assert.match(g.issue('survey',undefined,march,worker),/勘河人/);
 assert.match(g.issue('survey',undefined,march,settler),/勘河人/);
 assert.ok(g.issue('farm',0,march,worker));
 assert.match(g.cultivate(worker,plot,march),/农耕者/);
 assert.match(g.issue('move',undefined,march,settler),/勘察/);
 assert.equal(g.reason('canal',undefined,worker),'');
 assert.deepEqual(worker,before);
 assert.equal(state.ap,5);
 assert.equal(g.fieldReason(banks[0]),'');
 assert.equal(g.issue('survey',undefined,march,scout),'');
 assert.equal(scout.job.kind,'survey');
 assert.equal(state.job,null);
 g.tick(60);
 assert.equal(state.trail,1);
 assert.equal(state.moved,0);
 assert.match(g.issue('move',undefined,march,worker),/开拓者/);
 assert.match(g.issue('move',undefined,march,scout),/开拓者/);
 assert.deepEqual(worker,before);
 assert.equal(state.ap,5);
 assert.equal(g.issue('move',undefined,march,settler),'');
 assert.equal(settler.job.kind,'move');
 g.tick(60);
 assert.equal(state.moved,1);
 assert.equal(g.capacity(),14);
 checkPopulation(g);
 for(const [i,u] of [scout,settler].entries()){
  assert.equal(u.job,null);
  assert.ok(Math.hypot(u.x-starts[i][0],u.z-starts[i][1])<1e-8);
 }
 march.tick(worker,60);
 assert.deepEqual([worker.x,worker.z],[plot.x,plot.z]);
});

test('多名农耕者可同时开田，田块按所属聚点分别占用，收工后留在各自田里',()=>{
 const {g,march}=fullOutpost();
 const a=train(g,5,1),b=train(g,5,1),local=train(g,5);
 assert.equal(g.cultivate(a,remoteBanks[0],march),'');
 g.tick(1);
 assert.ok(g.cultivate(b,remoteBanks[0],march));
 assert.equal(g.state.ap,4);
 assert.equal(g.cultivate(b,remoteBanks[1],march),'');
 assert.equal(g.cultivate(local,banks[0],march),'');
 assert.equal(g.state.ap,0);
 for(const u of [a,b,local]){
  assert.equal(u.tilling.progress,0);
  march.tick(u,60);
 }
 assert.equal(g.state.job,null);
 g.tick(90);
 assert.deepEqual(g.state.fields,[1]);
 assert.deepEqual(g.town(1).fields,[1,1]);
 assert.deepEqual([g.capacity(),g.capacity(1)],[16,25]);
 assert.deepEqual([g.count(),g.count(1)],[4,17]);
 checkPopulation(g);
 for(const [u,i] of [[a,0],[b,1],[local,0]]){
  const plot=g.town(u.origin).plots[i];
  assert.equal(u.tilling,null);
  assert.deepEqual([u.x,u.z],[plot.x,plot.z]);
 }
});

test('农耕者只占用本地田块，抵达后开工，停工释放田块，竣工只提高本地人口上限',()=>{
 const {g,march}=fullOutpost(),{state}=g,remote=g.town(1);
 assert.equal(g.produce(5),'');
 assert.equal(g.produce(5,1),'');
 g.tick(10);
 const local=unit(g,5),farmer=unit(g,5,1),workers=unit(g,6);
 const other=train(g,5,1);
 assert.ok(g.cultivate(workers,banks[0],march));
 assert.equal(g.cultivate(local,banks[0],march),'');
 assert.ok(g.issue('farm',0,march,workers));
 assert.equal(g.fieldReason(remoteBanks[0],1),'');
 assert.equal(g.cultivate(farmer,remoteBanks[0],march),'');
 assert.equal(state.ap,1);
 assert.equal(state.job,null);
 assert.ok(g.fieldReason(remoteBanks[0],1));
 g.tick(5);
 assert.equal(remote.fields[0],0);
 assert.equal(state.fields[0],0);
 for(const u of [local,farmer]){
  march.tick(u,180);
  const {x,z}=g.town(u.origin).plots[0];
  assert.deepEqual([u.x,u.z],[x,z]);
 }
 g.tick(1);
 assert.ok(remote.fields[0]>0&&remote.fields[0]<1);
 assert.ok(state.fields[0]>0&&state.fields[0]<1);
 g.stopCultivation(local);
 assert.deepEqual(state.fields,[]);
 assert.deepEqual(state.plots,[]);
 assert.equal(g.fieldReason(banks[0]),'');
 g.tick(3);
 assert.equal(farmer.tilling,null);
 assert.equal(remote.fields[0],1);
 assert.equal(g.capacity(1),21);
 assert.equal(g.capacity(),12);
 assert.ok(g.cultivate(farmer,remoteBanks[0],march));
 assert.ok(g.issue('farm',0,march,workers));
 assert.equal(g.fieldReason(banks[0]),'');
 assert.equal(g.cultivate(local,banks[0],march),'');
 assert.ok(g.cultivate(other,remoteBanks[0],march));
 assert.equal(g.cultivate(other,remoteBanks[1],march),'');
 assert.equal(state.ap,1);
});
