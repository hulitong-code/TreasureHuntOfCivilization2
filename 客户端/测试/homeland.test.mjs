import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeland, orders} from '../源码/homeland-rules.js';

const point = (x,z) => ({x,z});
const land = {
  founder: point(0,0),
  plots: [-1,-2,-3].map(x=>({x,z:2,w:.9,d:1.6,angle:0})),
  trail: [point(-.5,0),point(-2,0),point(-2,-1),point(-4,-1)],
  ditch: [point(-3,1),point(-1,1),point(1,1)],
  homes: [point(-.2,-1),point(-.6,-1),point(-1,-1)],
  shelters: [point(-4,-2),point(-4,-3),point(-5,-2)]
};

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
  const a = createHomeland(land), b = createHomeland(land);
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
