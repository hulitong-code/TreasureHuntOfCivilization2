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
function begin(world=valley,explored){
 const game=createHomeland(world,undefined,explored),s=game.state,march=createLocalMarch(world,world.ground);
 assert.equal(game.issue('found'),'');game.tick(10);
 assert.equal(game.produce(5),'');game.tick(8);
 const [worker,farmer]=s.units;
 function farm(site,u=farmer){
  assert.equal(game.cultivate(u,site,march),'');
  march.tick(u,200);game.tick(6);
 }
 return {game,s,march,worker,farmer,farm};
}

test('开局没有预留农田，自选河畔田普通产粮，完工后仅渠道附近的田增产',()=>{
 const {game,s,march,worker,farmer,farm}=begin();
 const check=(grain,cap)=>{
  assert.equal(s.stores.rates.grain,grain);
  assert.equal(townYield(s,s).grain,grain);
  assert.equal(game.capacity(),cap);
 };
 assert.deepEqual(s.plots,[]);
 assert.deepEqual(s.fields,[]);
 assert.ok(game.cultivate(farmer,0,march));
 assert.ok(game.issue('farm',0,march,worker));
 assert.ok(game.issue('drain',undefined,march,worker));
 assert.equal(game.cultivate(farmer,bank,march),'');
 assert.equal(s.ap,3);
 assert.deepEqual(s.plots[0],{...bank,w:1.1,d:.8,angle:0,custom:true});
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
 farm(dry);check(42,22);
 assert.deepEqual(s.fields,[1,1]);
 assert.equal(game.watered(s.plots[1]),true);
 assert.equal(game.watered(west),false);
 const next=begin().s;
 assert.deepEqual(next.plots,[]);
 assert.deepEqual(next.fields,[]);
 assert.deepEqual(next.canals,[]);
});

test('旧地图预留的田与渠不再占地、供水或限制玩家自由选址',()=>{
 const a=at(-4,4.6),b=at(-4,0),site=at(-4,4);
 const legacy={...flat,plots:[{...site,w:1,d:.8}],ditch:[a,b]};
 const {game,s,worker}=begin(legacy);
 assert.deepEqual(s.plots,[]);
 assert.equal(game.fieldReason(site),'');
 assert.equal(game.canalReason([a,b]),'');
 assert.equal(game.reason('house',at(-4,3),worker),'');
 assert.equal(game.watered(b),false);
 assert.match(game.fieldReason(b),/河岸/);
});

test('折线疏沟逐段预览，途中停工仅保留已挖的部分，原队从脚下继续疏沟',()=>{
 const {game,s,march,worker}=begin(flat);
 const a=at(-4,4.6),b=at(-4,1.8),c=at(-.8,1.8),d=at(-.8,.2);
 const points=[a,b,c,d],plan=game.canalPlan(points);
 assert.equal(game.canalPlan([a]).error,'');
 assert.equal(game.canalPlan([a,at(-4,4.2)]).error,'');
 assert.equal(plan.error,'');
 assert.ok(Math.abs(plan.length-7.6)<1e-8);
 assert.ok(plan.path.some(p=>Math.hypot(p.x-b.x,p.z-b.z)<1e-8));
 assert.deepEqual(s.canals,[]);
 assert.equal(game.issue('canal',points,march,worker),'');
 game.tick(.1);
 assert.equal(game.stopCanal(worker),true);
 assert.deepEqual(s.canals,[]);
 assert.equal(worker.job,null);
 game.tick(5);
 assert.equal(game.issue('canal',points,march,worker),'');
 const canal=game.workingCanal(worker);
 assert.deepEqual(canal.path,plan.path);
 assert.deepEqual(canal.inlet,plan.inlet);
 game.tick(worker.job.remaining-canal.length/1.25/2);
 assert.ok(Math.abs(canal.progress-.5)<1e-8);
 assert.ok(Math.hypot(worker.x+3,worker.z-1.8)<1e-8);
 assert.equal(game.watered(b),false);
 assert.equal(game.stopRoad(worker),false);
 assert.equal(game.stopCanal(worker),true);
 assert.equal(game.stopCanal(worker),false);
 assert.equal(game.workingCanal(worker),undefined);
 assert.notEqual(s.canals[0],canal);
 assert.ok(Math.abs(s.canals[0].length-3.8)<1e-8);
 assert.equal(game.watered(b),true);
 assert.equal(game.watered(d),false);
 game.tick(5);
 assert.equal(game.issue('canal',[at(worker.x,worker.z),c,d],march,worker),'');
 game.tick(12);
 assert.equal(game.watered(d),true);
 assert.equal(s.canals.length,2);
 assert.equal(worker.job,null);
});

test('疏沟逐段检查沿线探索、越界、折返、交叉和总长，拒绝时不占地不扣点',()=>{
 const {game,s,march,worker,farmer}=begin(flat,p=>!(p.x===-4&&p.z>2&&p.z<4.2));
 const a=at(-4,4.6),b=at(-3,4.6),c=at(-3,1),d=at(0,1);
 assert.match(game.issue('canal',[a,at(-4,1)],march,worker),/探索/);
 assert.match(game.cultivate(farmer,at(-4,4),march),/探索/);
 assert.match(game.canalReason([a,b,at(25,1)]),/范围/);
 assert.match(game.canalReason([b,c,b]),/折返/);
 assert.match(game.canalReason([b,c,d,at(0,3),at(-3.3,3)]),/交叉/);
 assert.match(game.canalReason([b,c,d,at(6,1)]),/最长/);
 assert.match(game.canalReason([b,at(-3,4.3)]),/0.4/);
 assert.deepEqual(s.canals,[]);
 assert.deepEqual(s.plots,[]);
 assert.equal(s.ap,5);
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
