import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeland} from '../源码/homeland-rules.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {townYield} from '../源码/homeland-stores.js';

const at=(x,z)=>({x,z}),valley=generateHomeland('0PX7P42');
const bank=at(.41,-1.65),start=at(.46,3.38),end=at(-2.72,3.53),dry=at(-2.38,2.81),west=at(-6.09,.9);
const flat={
 seed:'渠水',founder:at(0,0),hub:at(-2,-2),homes:[],shelters:[],trail:[],ditch:[],plots:[],
 features:[{...at(16,-2),kind:'village',name:'白沙',r:1.35}],
 bounds:{minX:-18,maxX:30,minZ:-18,maxZ:18},
 ground:(x,z)=>z>5?-.1:.2,shore:(x,z)=>5-z,passable:(x,z)=>z<=5
};
function begin(world=valley){
 const game=createHomeland(world),s=game.state,march=createLocalMarch(world,world.ground);
 assert.equal(game.issue('found'),'');game.tick(10);
 assert.equal(game.produce(5),'');game.tick(8);
 const [worker,farmer]=s.units;
 function farm(site,u=farmer){
  assert.equal(game.cultivate(u,site,march),'');
  march.tick(u,200);game.tick(6);
 }
 return {game,s,march,worker,farmer,farm};
}

test('苇湾三块推荐田保留，新增河畔田普通产粮，通水后仅两种渠道附近的田增产',()=>{
 const {game,s,march,worker,farmer,farm}=begin();
 const check=(grain,cap)=>{
  assert.equal(s.stores.rates.grain,grain);
  assert.equal(townYield(s,s).grain,grain);
  assert.equal(game.capacity(),cap);
 };
 assert.notEqual(s.plots,valley.plots);
 assert.deepEqual(s.plots,valley.plots);
 assert.equal(game.cultivate(farmer,bank,march),'');
 assert.equal(s.ap,3);
 assert.deepEqual(s.plots[3],{...bank,w:1.1,d:.8,angle:0,custom:true});
 assert.match(game.fieldReason(bank),/田地/);
 game.tick(5);check(12,12);
 march.tick(farmer,60);game.tick(3);check(24,16);
 assert.match(game.fieldReason(dry),/河岸/);
 assert.match(game.fieldReason(west),/河岸/);
 assert.equal(game.canalReason(start),'');
 assert.equal(game.issue('canal',[start,end],march,worker),'');
 const canal=s.canals[0];
 assert.equal(s.ap,1);
 assert.equal(canal.origin,0);
 assert.equal(canal.progress,0);
 assert.ok(valley.shore(canal.inlet.x,canal.inlet.z)<.1);
 game.tick(.5);
 assert.equal(worker.job.phase,'out');
 assert.equal(canal.progress,0);
 game.tick(worker.job.remaining-.05);
 assert.ok(canal.progress>0&&canal.progress<1);
 assert.match(game.fieldReason(dry),/河岸/);
 assert.equal(game.watered(dry),false);
 game.tick(.05);
 assert.equal(canal.progress,1);
 assert.ok(Math.hypot(worker.x-end.x,worker.z-end.z)<1e-8);
 assert.equal(game.watered(dry),true);
 assert.equal(game.watered(bank),false);
 assert.equal(game.watered(s.plots[1]),true);
 farm(dry);check(42,22);
 assert.equal(game.issue('drain',undefined,march,worker),'');
 game.tick(30);check(42,22);
 assert.equal(game.watered(west),true);
 farm(west);check(60,28);
 farm(1);check(78,34);
 assert.equal(valley.plots.length,3);
 const next=begin().s;
 assert.equal(next.plots.length,3);
 assert.deepEqual(next.fields,[0,0,0]);
 assert.deepEqual(next.canals,[]);
});

test('放弃一块自选田不影响同邑另一位农耕者，已开垦位置不能重复占用',()=>{
 const {game,s,march,farmer}=begin(flat);
 assert.equal(game.produce(5),'');game.tick(6);
 const other=s.units.at(-1),a=at(-3,4),b=at(-1,4);
 assert.equal(game.cultivate(farmer,a,march),'');
 assert.match(game.cultivate(other,a,march),/田地/);
 assert.equal(game.cultivate(other,b,march),'');
 const retained=s.plots[1];
 march.tick(farmer,30);march.tick(other,30);game.tick(1);
 assert.ok(s.fields.every(p=>p>0&&p<1));
 game.stopCultivation(farmer);
 assert.equal(other.tilling.index,0);
 assert.equal(s.plots[0],retained);
 assert.equal(game.fieldReason(a),'');
 game.tick(2);
 assert.deepEqual(s.fields,[1]);
 assert.equal(s.stores.rates.grain,24);
 assert.match(game.reason('house',b,s.units[0]),/田地/);
 assert.match(game.canalReason(at(-1,4.6),at(-1,1)),/田地/);
 assert.match(game.roadPlan(s.units[0],b,march).error,/田地/);
});

test('未通水不得续渠，完工后可在中途接支沟，不得重挖或穿越在建沟渠',()=>{
 const {game,s,march,worker,farm}=begin(flat);
 const a=at(-4,4.6),b=at(-4,0),mid=at(-4,1.8),c=at(-.8,1.8);
 farm(at(-2.5,4));
 assert.equal(game.issue('canal',[a,b],march,worker),'');
 assert.match(game.canalReason(mid,c),/通水/);
 assert.match(game.canalReason(a,b),/沟渠/);
 assert.equal(s.stores.rates.grain,24);
 game.tick(12);
 assert.equal(s.stores.rates.grain,30);
 assert.equal(townYield(s,s).watered,1);
 assert.equal(game.capacity(),18);
 assert.match(game.canalReason(a,b),/沟渠/);
 assert.equal(game.issue('canal',[mid,c],march,worker),'');
 assert.match(game.canalReason(at(-1,4.5),at(-1,1)),/沟渠/);
 game.tick(12);
 assert.equal(s.canals.length,2);
 assert.equal(s.stores.rates.grain,30);
 assert.equal(game.watered(at(-1,1)),true);
});

test('非法、超界、无路和行动点不足的命令不扣费、不增地块，保留行军目标',()=>{
 const world={...flat,passable:(x,z)=>z<=5&&(z<1||z>2)};
 const {game,s,march,worker,farmer}=begin(world);
 const a=at(-3,4.5),b=at(-6,4.5);
 assert.equal(march.send(worker,-5,.1,s),'');
 assert.equal(march.send(farmer,-4,.2,s),'');
 const initial=structuredClone(s);
 for(const input of [undefined,[],[a],[a,at(NaN,3)],[a,a],[a,at(-10,4.5)],[a,at(18,4.5)],[b,at(-6,6)],[a,b]]){
  assert.ok(game.issue('canal',input,march,worker));
 }
 for(const input of [undefined,at(NaN,4),at(-2,4.8),at(18,4),at(0,0),at(-2,4)]){
  assert.ok(game.cultivate(farmer,input,march));
 }
 assert.deepEqual(s,initial);
 s.ap=1;
 assert.match(game.issue('canal',[a,b],march,worker),/行动点/);
 assert.match(game.cultivate(farmer,at(-2,4),march),/行动点/);
 assert.deepEqual(s,{...initial,ap:1});
});

test('分邑劳作队从本地河岸疏沟，农耕者开田只增加分邑人口上限，粮食汇入总仓',()=>{
 const {game,s,march,worker,farm}=begin(flat);
 assert.equal(game.produce(2),'');game.tick(10);
 const settler=s.units.at(-1),village=game.nearestVillage(settler);
 assert.equal(march.send(settler,village.x,village.z,s),'');
 march.tick(settler,60);
 assert.equal(game.settle(settler),'');game.tick(6);
 const local=s.units.at(-1),t=game.town(1);
 const a=at(20,4.5),b=at(20,0),p=at(21,1);
 assert.match(game.issue('canal',[a,b],march,worker),/建设范围/);
 assert.equal(game.issue('canal',[a,b],march,local),'');
 game.tick(20);
 assert.equal(game.watered(p),false);
 assert.equal(game.watered(p,1),true);
 assert.equal(game.produce(5,1),'');game.tick(6);
 farm(p,s.units.at(-1));
 assert.equal(s.plots.length,0);
 assert.equal(t.plots.at(-1).custom,true);
 assert.deepEqual([game.capacity(),game.capacity(1)],[12,18]);
 assert.equal(townYield(s,t).grain,30);
 assert.equal(s.stores.rates.grain,42);
});
