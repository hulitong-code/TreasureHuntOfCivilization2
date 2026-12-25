import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHomeland,household,residents} from '../源码/homeland-rules.js';
import {createLocalMarch} from '../源码/homeland-march.js';

const land=generateHomeland('渭水');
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
  const plot=land.plots[0];
  assert.equal(march.send(first,plot.x,plot.z,state),'');
  march.tick(first,30);
  assert.deepEqual([first.x,first.z],[plot.x,plot.z]);
  assert.deepEqual(second,before);
 }
});

test('满员仍能转任，派出人物继续占本地名额，无法靠连续转任绕过招纳上限',()=>{
 const {g,march}=twoTowns(),remote=g.town(1);
 assert.equal(g.admit(1),'');
 g.tick(household.seconds);
 assert.equal(g.used(1),12);assert.equal(g.capacity(1),12);
 for(const id of [1,1,0,3,6,4,5,5,2,2,5,2]){
  const previous=g.deployed(1);
  train(g,id,1);
  assert.equal(g.deployed(1),previous+1);
  assert.equal(g.count(1),12-g.deployed(1));
  assert.equal(g.used(1),g.capacity(1));
  assert.ok(g.admit(1));
  assert.equal(remote.production,null);
  assert.equal(g.state.ap,5);
 }
 assert.deepEqual(remote.population,{men:0,women:0});
 assert.match(g.produce(6,1),/上限/);assert.match(g.produce(5,1),/上限/);
 assert.equal(g.state.ap,5);
 assert.deepEqual([g.count(),g.deployed(),g.used()],[9,1,10]);
 const farmer=unit(g,5,1);
 assert.equal(g.cultivate(farmer,0,march),'');
 march.tick(farmer,60);
 g.tick(60);
 assert.equal(g.capacity(1),16);
 assert.equal(g.admit(1),'');g.tick(household.seconds);
 assert.deepEqual([g.count(1),g.deployed(1),g.used(1)],[2,12,14]);
 assert.equal(g.bonus(1),5);
 train(g,5,1);
 assert.deepEqual([g.count(1),g.deployed(1),g.used(1)],[1,13,14]);
 assert.equal(g.bonus(1),5);assert.equal(g.bonus(),0);
});

test('迁居队抵达中立村落后才可设立聚点，同一地点不能重复设立',()=>{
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
 assert.deepEqual(g.town(1).population,{men:5,women:5});
 assert.deepEqual(state.population,{men:5,women:4});
 g.tick(5);
 assert.ok(g.settle(settler));
 assert.equal(state.outposts.length,1);
 assert.equal(state.ap,5);

 const second=train(g,2,1),next=g.nearestVillage(second);
 assert.notEqual(next,site);
 assert.equal(march.send(second,next.x,next.z,state),'');
 march.tick(second,240);
 assert.equal(g.settle(second),'');
 assert.equal(g.town(2).site,next);
 assert.deepEqual([g.count(),g.count(1),g.count(2)],[9,9,10]);
 assert.deepEqual([0,1,2].map(i=>g.deployed(i)),[1,1,0]);
 assert.deepEqual([0,1,2].map(i=>g.used(i)),[10,10,10]);
 g.tick(60);
 for(const origin of [0,1,2])assert.equal(crews(g,origin).length,1);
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
 assert.ok(g.admit());
 assert.deepEqual(state.population,{men:5,women:4});
 assert.deepEqual(remote.population,{men:5,women:5});
 g.tick(.5);
 assert.deepEqual(state.population,{men:4,women:4});
 assert.deepEqual(remote.population,{men:5,women:4});
 assert.equal(unit(g,1).sex,'men');
 assert.equal(unit(g,5,1).sex,'women');
 assert.equal(g.productionReason(1),'');
 assert.equal(g.productionReason(5,1),'');
 assert.deepEqual([g.deployed(),g.deployed(1)],[2,1]);
 assert.deepEqual([g.used(),g.used(1)],[10,10]);
 assert.equal(state.ap,5);
 assert.equal(g.produce(1,1),'');
 assert.equal(g.produce(5),'');
 g.tick(10);
 assert.deepEqual(state.population,{men:4,women:3});
 assert.deepEqual(remote.population,{men:4,women:4});
 for(const id of [1,5])assert.notEqual(unit(g,id).key,unit(g,id,1).key);
});

test('外地行商只优惠本地生产，取消只退本次实付点数且不影响其他聚点',()=>{
 const {g}=twoTowns(),{state}=g;
 train(g,3,1);
 assert.equal(g.price(4),3);
 assert.equal(g.price(4,1),2);
 assert.equal(g.produce(4),'');
 assert.equal(g.produce(4,1),'');
 assert.equal(state.ap,0);
 const job=structuredClone(state.production);
 g.cancelProduction(1);
 g.cancelProduction(1);
 assert.equal(state.ap,2);
 assert.deepEqual(state.production,job);
 assert.equal(g.town(1).production,null);
 g.tick(10);
 assert.ok(g.has(4));
 assert.ok(!g.has(4,1));
 assert.deepEqual(state.population,{men:4,women:4});
 assert.deepEqual(g.town(1).population,{men:4,women:5});
});

test('默认劳作队不占人口，增派的每队转出一名男性，身份独立，缺人时不得扣点',()=>{
 const {g}=twoTowns(),{state}=g;
 assert.equal(crews(g,0).length,1);
 assert.equal(crews(g,1).length,1);
 assert.equal(g.count(1),10);
 assert.equal(g.produce(6,1),'');
 g.tick(residents[6].seconds/2);
 g.cancelProduction(1);
 assert.equal(g.count(1),10);
 assert.equal(crews(g,1).length,1);
 for(let n=1;n<=5;n++){
  train(g,6,1);
  assert.equal(crews(g,1).length,n+1);
  assert.deepEqual(g.town(1).population,{men:5-n,women:5});
 }
 assert.match(g.produce(6,1),/男/);
 assert.match(g.produce(0,1),/男/);
 assert.equal(state.ap,5);
 assert.equal(g.town(1).production,null);
 assert.deepEqual(state.population,{men:5,women:4});
 train(g,6);
 train(g,5,1);
 assert.deepEqual(state.population,{men:4,women:4});
 assert.deepEqual(g.town(1).population,{men:0,women:4});
 assert.equal(new Set(state.units.map(u=>u.key)).size,state.units.length);
 for(let n=0;n<4;n++)train(g,5);
 assert.equal(state.population.women,0);
 assert.match(g.produce(5),/女/);
 assert.equal(state.ap,5);
 assert.equal(state.production,null);
});

test('外派后仅余一个名额时按在村男女比例招纳一人，取消及满员均不额外迁入',()=>{
 for(const [id,expected] of [[1,{men:1,women:0}],[5,{men:0,women:1}]]){
  const {g}=twoTowns(),remote=g.town(1);
  assert.equal(g.admit(1),'');
  g.tick(household.seconds);
  assert.deepEqual(remote.population,{men:6,women:6});
  // 常规招纳每次迁入两人，构造 10 人在村、1 人在外、仅余一席的聚点。
  train(g,id,1);
  const {sex}=residents[id];
  remote.population[sex]--;
  assert.equal(g.capacity(1)-g.used(1),1);
  assert.equal(g.admit(1),'');
  assert.deepEqual(remote.production.people,expected);
  g.tick(household.seconds-.25);
  g.cancelProduction(1);
  assert.deepEqual([g.count(1),g.deployed(1),g.used(1)],[10,1,11]);
  assert.equal(g.admit(1),'');
  g.tick(household.seconds);
  assert.deepEqual([g.count(1),g.deployed(1),g.used(1)],[11,1,12]);
  assert.equal(remote.population[sex],5);
  assert.ok(g.admit(1));
  assert.equal(g.state.ap,5);
  assert.deepEqual(g.state.population,{men:5,women:4});
 }
});

test('同一聚点的两名农耕者可分别开田，停下一人不影响另一人的进度',()=>{
 const {g,march}=home(),a=train(g,5),b=train(g,5);
 assert.equal(g.cultivate(a,0,march),'');
 assert.ok(g.cultivate(b,0,march));
 assert.equal(g.cultivate(b,1,march),'');
 march.tick(a,20);march.tick(b,20);g.tick(1);
 for(const field of g.state.fields.slice(0,2))assert.ok(field>0&&field<1);
 g.stopCultivation(a);g.tick(3);
 assert.deepEqual(g.state.fields,[0,1,0]);
 assert.deepEqual([g.count(),g.deployed(),g.used(),g.capacity()],[8,2,10,16]);
});

test('勘河人先勘察，迁居队再转移住户，劳作队误接单不扣点也不打断行军',()=>{
 const {g,march}=home(),{state}=g;
 const scout=train(g,1),settler=train(g,2),worker=unit(g,6);
 const starts=[scout,settler].map(u=>[u.x,u.z]);
 const plot=land.plots[0];
 assert.equal(march.send(worker,plot.x,plot.z,state),'');
 const before=structuredClone(worker);
 assert.match(g.issue('survey',undefined,march,worker),/勘河人/);
 assert.match(g.issue('survey',undefined,march,settler),/勘河人/);
 assert.match(g.issue('farm',0,march,worker),/农耕者/);
 assert.match(g.cultivate(worker,0,march),/农耕者/);
 assert.match(g.issue('move',undefined,march,settler),/勘察/);
 assert.equal(g.reason('drain',undefined,worker),'');
 assert.deepEqual(worker,before);
 assert.equal(state.ap,5);
 assert.ok(g.available(0));
 assert.equal(g.issue('survey',undefined,march,scout),'');
 assert.equal(scout.job.kind,'survey');
 assert.equal(state.job,null);
 g.tick(60);
 assert.equal(state.trail,1);
 assert.equal(state.moved,0);
 assert.match(g.issue('move',undefined,march,worker),/迁居队/);
 assert.match(g.issue('move',undefined,march,scout),/迁居队/);
 assert.deepEqual(worker,before);
 assert.equal(state.ap,5);
 assert.equal(g.issue('move',undefined,march,settler),'');
 assert.equal(settler.job.kind,'move');
 g.tick(60);
 assert.equal(state.moved,1);
 assert.equal(g.capacity(),14);
 for(const [i,u] of [scout,settler].entries()){
  assert.equal(u.job,null);
  assert.ok(Math.hypot(u.x-starts[i][0],u.z-starts[i][1])<1e-8);
 }
 march.tick(worker,60);
 assert.deepEqual([worker.x,worker.z],[plot.x,plot.z]);
});

test('多名农耕者可同时开田，田块按所属聚点分别占用，收工后留在各自田里',()=>{
 const {g,march}=twoTowns();
 const a=train(g,5,1),b=train(g,5,1),local=train(g,5);
 assert.equal(g.cultivate(a,0,march),'');
 g.tick(1);
 assert.ok(g.cultivate(b,0,march));
 assert.equal(g.state.ap,4);
 assert.equal(g.cultivate(b,1,march),'');
 assert.equal(g.cultivate(local,0,march),'');
 assert.equal(g.state.ap,0);
 for(const u of [a,b,local]){
  assert.equal(u.tilling.progress,0);
  march.tick(u,60);
 }
 assert.equal(g.state.job,null);
 g.tick(90);
 assert.deepEqual(g.state.fields,[1,0,0]);
 assert.deepEqual(g.town(1).fields,[1,1,0]);
 assert.deepEqual([g.capacity(),g.capacity(1)],[16,20]);
 assert.deepEqual([g.count(),g.count(1)],[8,8]);
 for(const [u,i] of [[a,0],[b,1],[local,0]]){
  const plot=g.town(u.origin).plots[i];
  assert.equal(u.tilling,null);
  assert.deepEqual([u.x,u.z],[plot.x,plot.z]);
 }
});

test('农耕者只占用本地田块，抵达后开工，停工释放田块，竣工只提高本地人口上限',()=>{
 const {g,march}=twoTowns(),{state}=g,remote=g.town(1);
 assert.equal(g.produce(5),'');
 assert.equal(g.produce(5,1),'');
 g.tick(10);
 const local=unit(g,5),farmer=unit(g,5,1),workers=unit(g,6);
 const other=train(g,5);
 assert.ok(g.cultivate(unit(g,2),0,march));
 assert.equal(g.cultivate(local,0,march),'');
 assert.ok(g.issue('farm',0,march,workers));
 assert.ok(g.available(0,1));
 assert.equal(g.cultivate(farmer,0,march),'');
 assert.equal(state.ap,1);
 assert.equal(state.job,null);
 assert.ok(!g.available(0,1));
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
 assert.equal(state.fields[0],0);
 assert.ok(g.available(0));
 g.tick(3);
 assert.equal(farmer.tilling,null);
 assert.equal(remote.fields[0],1);
 assert.equal(g.capacity(1),16);
 assert.equal(g.capacity(),12);
 assert.ok(g.cultivate(farmer,0,march));
 assert.ok(g.issue('farm',0,march,workers));
 assert.ok(g.available(0));
 assert.equal(g.cultivate(local,0,march),'');
 assert.ok(g.cultivate(other,0,march));
 assert.equal(g.cultivate(other,1,march),'');
 assert.equal(state.ap,1);
});
