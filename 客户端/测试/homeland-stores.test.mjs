import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeland} from '../源码/homeland-rules.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {suggestHouse} from '../源码/homeland-dispatch.js';

const land=generateHomeland('大河向东流');
function established(){
 const game=createHomeland(land);
 assert.equal(game.issue('found'),'');
 game.tick(game.state.job.remaining);
 return game;
}

test('聚点建成后才生产，名声计算入籍人数，转任不重复计入',()=>{
 const g=createHomeland(land),s=g.state;
 const {stock,rates,ledger,food}=s.stores;
 g.tick(120);
 assert.deepEqual(stock,{wood:60,stone:40,grain:80});
 assert.equal(ledger.influence,0);
 assert.deepEqual([food.consumption,food.net,food.shortage],[0,0,false]);
 g.issue('found');g.tick(s.job.remaining);
 assert.deepEqual(ledger,{shell:10,craft:0,rites:1,influence:15});
 assert.equal(s.stores.limit,600);
 assert.deepEqual(rates,{wood:9,stone:6,grain:12});
 assert.deepEqual([food.adults,food.children,food.consumption,food.net],[10,0,20,-8]);
 const before={...stock};
 g.tick(60);
 for(const key in rates)assert.equal(stock[key]-before[key],key==='grain'?food.net:rates[key]);
 assert.equal(g.produce(6),'');g.tick(5);
 assert.equal(ledger.influence,15);
 assert.equal(rates.wood,12);
 assert.equal(food.consumption,20);
 const march=createLocalMarch(land,land.ground);
 const plan=suggestHouse(g,march,{explored:()=>true},0);
 assert.ok(!plan.error,plan.error);
 assert.equal(g.issue('house',plan.site,march,plan.crew),'');
 g.tick(s.units.find(u=>u.job).job.remaining);
 assert.equal(ledger.influence,15);
 g.tick(60);
 assert.equal(s.births,2);
 assert.equal(ledger.influence,17);
 assert.equal(food.consumption,22);
 g.tick(50000);
 assert.deepEqual(Object.values(stock),[600,600,0]);
 assert.equal(food.shortage,true);
});

test('开田、疏沟提高产量，分段和长帧计入相同份额',()=>{
 const a=established(),b=established();
 for(const g of [a,b]){
  const crew=g.state.units[0],march=createLocalMarch(land,land.ground);
  assert.equal(g.produce(5),'');
  g.tick(5);
  const farmer=g.state.units.at(-1);
  for(const expected of [24,30]){
   if(expected===24){
    assert.equal(g.cultivate(farmer,{x:-.5,z:.5},march),'');
    march.tick(farmer,30);
   }else assert.equal(g.issue('canal',[{x:.5,z:1.5},{x:-2.5,z:1.5}],march,crew),'');
   if(g===a)g.tick(60);
   else for(let i=0;i<1200;i++)g.tick(.05);
   assert.equal(g.state.stores.rates.grain,expected);
   assert.equal(g.state.stores.food.net,expected-20);
  }
 }
 assert.deepEqual(a.state.stores,b.state.stores);
 assert.equal(a.state.stores.ledger.craft,2);
});

test('新聚点迁入原有平民，增加仓容与产量，人口和总口粮不变',()=>{
 const g=established(),{stores,units}=g.state;
 assert.equal(g.produce(2),'');g.tick(6);
 const unit=units.at(-1),{x,z}=g.nearestVillage(unit);
 Object.assign(unit,{x,z});
 const before={...stores.stock};
 assert.equal(g.settle(unit),'');
 assert.equal(stores.limit,900);
 assert.equal(stores.ledger.influence,20);
 assert.deepEqual([g.used(),g.used(1)],[5,5]);
 assert.deepEqual(stores.stock,before);
 assert.deepEqual(stores.rates,{wood:18,stone:12,grain:24});
 assert.deepEqual([stores.food.adults,stores.food.consumption,stores.food.net],[10,20,4]);
 g.tick(60);
 assert.equal(stores.stock.grain,before.grain+4);
});

test('海贝初始 10 枚，建聚点和经过时间不增加海贝，仓容不限制持有量',()=>{
 const g=createHomeland(land);
 const {ledger,stock}=g.state.stores;
 assert.equal(ledger.shell,10);
 g.tick(3600);
 assert.equal(ledger.shell,10);
 assert.equal(g.issue('found'),'');
 g.tick(3600);
 assert.equal(ledger.shell,10);
 ledger.shell=1000000;
 g.tick(3600);
 assert.equal(stock.wood,g.state.stores.limit);
 assert.equal(ledger.shell,1000000);
 assert.equal(createHomeland(land).state.stores.ledger.shell,10);
});
