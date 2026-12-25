import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeland, orders, residents} from '../源码/homeland-rules.js';

const point = (x,z) => ({x,z});
const land = {
  founder: point(0,0),
  plots: [-1,-2,-3].map(x=>({x,z:2,w:.9,d:1.6,angle:0})),
  trail: [point(-.5,0),point(-2,0),point(-2,-1),point(-4,-1)],
  ditch: [point(-3,1),point(-1,1),point(1,1)],
  homes: [point(-.2,-1),point(-.6,-1),point(-1,-1)],
  shelters: [point(-4,-2),point(-4,-3),point(-5,-2)]
};
const camp={...land,hub:point(-2.48,-1.7)};

function established(){
  const game=createHomeland(camp);
  assert.equal(game.issue('found'),'');
  game.tick(game.state.job.remaining);
  assert.ok(game.state.founded);
  return game;
}

test('时间流逝不会自行开田，必须指定空地并付费',()=>{
  const {state,tick,reason,issue} = createHomeland(land);
  tick(120);
  assert.deepEqual(state.fields,[0,0,0]);
  assert.equal(reason('farm'),'');
  for (const i of [undefined,-1,.5,3,null]) assert.ok(issue('farm',i));
  assert.ok(issue('other'));
  assert.equal(state.ap,5);
  assert.equal(state.job,null);
  for (const i of [1,2,0]) {
    assert.equal(issue('farm',i),'');
    assert.equal(state.ap,2);
    tick(2);
    assert.equal(state.job.phase,'work');
    assert.equal(state.party.moving,false);
    assert.equal(state.party.x,land.plots[i].x);
    assert.ok(state.fields[i]>0 && state.fields[i]<1);
    tick(state.job.remaining);
    assert.equal(state.fields[i],1);
    assert.ok(issue('farm',i));
  }
  assert.ok(reason('farm'));
  assert.deepEqual(state.fields,[1,1,1]);
});

test('每秒回复一点，上限五点，返程中即使满点也不能派单',()=>{
  const {state,tick,issue,reason} = createHomeland(land);
  assert.equal(issue('drain'),'');
  assert.equal(state.ap,1);
  tick(.25);
  assert.equal(state.ap,1.25);
  tick(2.75);
  assert.equal(state.ap,4);
  assert.ok(state.drain>0 && state.drain<1);
  tick(state.job.remaining-.1);
  assert.equal(state.ap,5);
  assert.equal(state.drain,1);
  assert.equal(state.job.phase,'back');
  for (const kind of Object.keys(orders)) {
    assert.ok(reason(kind));
    assert.equal(issue(kind,0),reason(kind));
    assert.equal(state.ap,5);
  }
  tick(10);
  assert.equal(state.job,null);
  assert.equal(state.party,null);
  assert.ok(issue('drain'));
  assert.equal(issue('survey'),'');
  assert.equal(state.ap,3);
});

test('先勘察再逐户转移，路径连续、无涉水和瞬移',()=>{
  const original = structuredClone(land);
  const {state,tick,issue} = createHomeland(land);
  assert.match(issue('move'),/勘察/);
  for (const kind of ['survey','move','move','move','drain','farm']) {
    const initial = state.moved;
    assert.equal(issue(kind,2),'');
    const phases = new Set();
    const positions = [];
    let last = land.founder, progress = 0;
    while (state.job) {
      const {party,job} = state;
      assert.equal(party.phase,job.phase);
      phases.add(job.phase);
      assert.ok(party.x<=.65 && Number.isFinite(party.yaw));
      assert.ok(Math.hypot(party.x-last.x,party.z-last.z)<.03);
      assert.ok(job.progress>=progress && job.progress<1);
      progress = job.progress;
      last = {x:party.x,z:party.z};
      if (job.phase==='work') positions.push(last);
      tick(.01);
    }
    assert.deepEqual([...phases],['out','work','back']);
    assert.ok(Math.hypot(last.x,last.z)<.03);
    const visited = p => positions.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.03);
    if (kind==='move') {
      assert.ok([land.homes[initial],...land.trail,land.shelters[initial]].every(visited));
      assert.equal(state.moved,initial+1);
    }
    if (kind==='survey') {
      assert.ok(land.trail.every(visited));
      assert.equal(state.trail,1);
      assert.ok(issue('survey'));
    }
  }
  assert.equal(state.moved,3);
  assert.ok(issue('move'));
  assert.deepEqual(land,original);
});

test('整帧越过任务与小步推进结果一致',()=>{
  const a = createHomeland(camp), b = createHomeland(camp);
  for (const kind of Object.keys(orders)) {
    assert.equal(a.issue(kind,0),'');
    assert.equal(b.issue(kind,0),'');
    a.tick(12);
    for (let i=0;i<120;i++) b.tick(.1);
    assert.ok(Math.abs(a.state.time-b.state.time)<1e-8);
    assert.deepEqual({...b.state,time:a.state.time},a.state);
    assert.equal(a.state.job,null);
  }
});

test('建立聚点需三点和一支劳作队，竣工后即可生产，不能重复建立',()=>{
  const {state,issue,tick,produce}=createHomeland(camp);
  assert.ok(createHomeland(land).issue('found'));
  assert.ok(produce(0));
  assert.equal(state.production,null);
  assert.equal(state.ap,5);
  state.ap=2.75;
  assert.ok(issue('found'));
  assert.equal(state.building,false);
  assert.equal(state.job,null);
  tick(.25);
  assert.equal(issue('found'),'');
  assert.equal(state.ap,0);
  assert.equal(state.job.phase,'out');
  assert.ok(state.building);
  assert.equal(state.foundation,0);
  tick(2);
  assert.equal(state.job.phase,'work');
  assert.ok(state.foundation>0&&state.foundation<1);
  assert.equal(state.founded,false);
  assert.ok(issue('found'));
  assert.ok(issue('farm',0));
  assert.ok(produce(1));
  assert.equal(state.ap,2);
  tick(state.job.remaining-.2);
  assert.equal(state.job.phase,'back');
  assert.equal(state.foundation,1);
  assert.ok(state.founded&&!state.building);
  assert.ok(issue('survey'));
  assert.equal(produce(1),'');
  tick(.25);
  assert.equal(state.job,null);
  assert.ok(issue('found'));
  assert.equal(state.units.length,0);
  assert.equal(state.production.id,1);
});

test('生产和劳作共享行动点但可以并行，生产槽唯一，取消只退实付点数',()=>{
  const {state,issue,tick,produce,cancelProduction,productionReason}=established();
  for(const id of [-1,5,1.5,'0',undefined,null])assert.ok(produce(id));
  assert.equal(state.ap,5);
  assert.equal(issue('drain'),'');
  tick(.99);
  assert.ok(productionReason(1));
  assert.ok(produce(1));
  assert.equal(state.production,null);
  tick(.01);
  assert.equal(produce(1),'');
  assert.equal(state.ap,0);
  tick(3);
  assert.equal(state.production.progress,.75);
  assert.equal(state.production.remaining,1);
  assert.equal(state.job.kind,'drain');
  const before=structuredClone(state);
  assert.ok(produce(1));
  assert.ok(produce(2));
  assert.deepEqual(state,before);
  cancelProduction();
  assert.equal(state.ap,5);
  assert.equal(state.production,null);
  assert.deepEqual(state.job,before.job);
  tick(12);
  assert.equal(state.drain,1);
  assert.deepEqual(state.units,[]);
  assert.equal(produce(3),'');
  tick(residents[3].seconds);
  assert.equal(produce(1),'');
  assert.equal(state.ap,4);
  assert.equal(issue('farm',0),'');
  cancelProduction();
  cancelProduction();
  assert.equal(state.ap,2);
  tick(12);
  assert.deepEqual(state.units.map(u=>u.id),[3]);
  assert.equal(produce(4),'');
  tick(3);
  cancelProduction();
  assert.equal(state.ap,5);
});

test('五类人物分开到任，重复生产不扣点，专长影响后续费用与工期',()=>{
  const trained=established(),basic=established();
  const {state,produce,tick,has,price}=trained;
  assert.equal(residents.length,5);
  for(const id of [3,1,0,2,4]){
    const {cost,seconds}=residents[id];
    const paid=cost-(has(3)?1:0);
    assert.equal(price(id),paid);
    assert.equal(produce(id),'');
    assert.equal(state.ap,5-paid);
    tick(seconds-.01);
    assert.equal(has(id),false);
    tick(.01);
    assert.equal(state.production,null);
    assert.equal(has(id),true);
    assert.ok(produce(id));
    assert.equal(state.ap,5);
    const unit=state.units.at(-1);
    assert.equal(unit.id,id);
    assert.equal(unit.ap,5);
    assert.ok(!unit.moving&&!unit.resting&&!unit.target);
    for(const other of state.units.slice(0,-1))assert.ok(Math.hypot(unit.x-other.x,unit.z-other.z)>.51);
  }
  assert.equal(state.units.length,5);
  for(const kind of ['survey','move','farm','drain']){
    assert.equal(basic.issue(kind,0),'');
    assert.equal(trained.issue(kind,0),'');
    assert.equal(state.ap,basic.state.ap+(kind==='move'?1:0));
    assert.equal(state.job.remaining*2,basic.state.job.remaining);
    basic.tick(30);trained.tick(30);
  }
});

test('长帧与逐帧结算的生产和劳作一致，中途到任不改变已派工期',()=>{
  const a=established(),b=established();
  for(const game of [a,b]){
    assert.equal(game.produce(4),'');
    game.tick(1);
    assert.equal(game.issue('farm',0),'');
  }
  const duration=a.state.job.remaining;
  a.tick(12);
  for(let i=0;i<32;i++)b.tick(.125);
  assert.ok(b.has(4));
  assert.equal(b.state.job.remaining,duration-4);
  for(let i=0;i<64;i++)b.tick(.125);
  assert.deepEqual({...b.state,time:a.state.time},a.state);
  assert.deepEqual(a.state.fields,[1,0,0]);
  assert.deepEqual(a.state.units.map(u=>u.id),[4]);
  assert.equal(a.state.production,null);
  assert.equal(a.state.job,null);
});

test('聚点竣工安置五男五女，招纳占用生产槽，取消不迁入，人口满时不得扣点',()=>{
 const game=createHomeland(camp),{state}=game;
 assert.equal(game.count(),0);
 assert.match(game.admit(),/建立/);
 game.issue('found');game.tick(1);
 assert.equal(game.count(),0);
 game.tick(3.5);
 assert.ok(state.founded);
 assert.deepEqual(state.population,{men:5,women:5});
 assert.equal(game.capacity(),12);
 assert.equal(game.admit(),'');
 assert.equal(state.ap,3);
 assert.ok(game.produce(1));assert.ok(game.admit());
 game.tick(1);
 game.cancelProduction();
 assert.equal(state.ap,5);assert.equal(game.count(),10);
 assert.equal(game.produce(1),'');assert.ok(game.admit());
 game.tick(5);assert.equal(game.count(),10);
 assert.equal(game.admit(),'');
 game.tick(4.99);assert.equal(game.count(),10);
 game.tick(.01);assert.equal(game.count(),12);
 assert.deepEqual(state.population,{men:6,women:6});
 assert.equal(state.production,null);
 assert.match(game.admit(),/开田/);assert.equal(state.ap,5);
});

test('先开田也计入聚点上限，人口逐户增加，每增长四人提升后续劳作效率',()=>{
 const g=createHomeland(camp);
 function finish(command,i){
  assert.equal(g.issue(command,i),'');
  g.tick(60);
 }
 finish('farm',0);finish('found');
 assert.equal(g.capacity(),16);
 for(let i=0;i<2;i++){assert.equal(g.admit(),'');g.tick(5)}
 assert.equal(g.bonus(),5);
 const base=established();
 base.issue('survey');g.issue('survey');
 assert.ok(Math.abs(base.state.job.remaining/g.state.job.remaining-1.05)<1e-8);
 g.tick(30);finish('drain');
 assert.equal(g.capacity(),18);
 finish('farm',1);finish('farm',2);
 assert.equal(g.capacity(),30);
 for(let i=0;i<3;i++)finish('move');
 assert.equal(g.capacity(),36);
 while(g.count()<36){assert.equal(g.admit(),'');g.tick(5)}
 assert.equal(g.bonus(),30);
 assert.match(g.admit(),/已满/);
 assert.deepEqual(g.state.population,{men:18,women:18});
 assert.equal(g.state.units.length,0);
});
