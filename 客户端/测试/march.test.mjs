import {generateValley} from '../源码/valley.js';
import {createMarch} from '../源码/march.js';
import test from 'node:test';
import assert from 'node:assert/strict';

const epsilon=1e-7;
function close(a,b) {assert.ok(Math.abs(a-b)<epsilon,`${a} 与 ${b} 不符`)}
function pos(u){return {x:u.x,z:u.z}}

test('五支队伍在不同的可通行地点集结，行动力各自独立',()=>{
  const data=generateValley('大河之畔'), m=createMarch(data);
  assert.deepEqual(m.units.map(u=>u.name),['河卫','勘河人','迁居队','渡口行商','治水工匠']);
  assert.equal(new Set(m.units.map(u=>u.cell)).size,5);
  assert.equal(new Set(m.units.map(u=>u.max)).size,5);
  assert.ok(m.seen.size<data.cells.filter(c=>c.known).length);
  for(const i of Object.values(data.sites))assert.ok(m.seen.has(i));
  for (const u of m.units) {
    const c=data.cells[u.cell];
    assert.ok(c.known&&!c.site&&!c.blocked);
    assert.ok(m.seen.has(c.i)&&data.neighbors[c.i].every(i=>m.seen.has(i)));
    assert.equal(u.ap,u.max);
    assert.equal(m.pick(u.x,u.z),u.cell);
    assert.equal(m.range(u).get(u.cell),0);
    for (const [i,cost] of m.range(u)){
      assert.ok(cost<=u.ap+epsilon&&!data.cells[i].blocked);
      const plan=m.route(u,i);
      assert.ok(plan.ok&&plan.cost<=cost+epsilon);
    }
  }
  const active=m.units[0], preview=structuredClone(active);
  assert.ok(m.route(active,data.start).ok);
  assert.deepEqual(active,preview);
  assert.ok(m.go(active,data.start).ok);
  m.tick(.25);
  assert.ok(active.ap<active.max);
  assert.ok(m.units.slice(1).every(u=>u.max===u.ap&&!u.path.length));
});

test('目标是任意坐标，可在极近处起停，距离加倍且地表相同时费用加倍',()=>{
  const m=createMarch(generateValley('近路'));
  const u=m.units[0];
  const a={x:u.x+.125,z:u.z+.083}, b={x:u.x+.25,z:u.z+.166};
  const pa=m.route(u,a),pb=m.route(u,b);
  assert.ok(pa.ok&&pb.ok);
  assert.equal(pa.path[0],u.cell);
  assert.deepEqual(pa.waypoints,[a]);
  close(pb.cost,2*pa.cost);
  m.go(u,b);
  m.tick(pb.legs[0].duration/2);
  close(u.x,a.x);close(u.z,a.z);close(u.ap,u.max-pa.cost);
  m.tick(pb.legs[0].duration/2);
  assert.deepEqual(pos(u),b);
  assert.deepEqual(u.waypoints,[]);
  assert.equal(u.destPoint,null);
  close(u.ap,u.max-pb.cost);
});

test('途中停止和改令保持实际位置，无效命令不取消已有行程',()=>{
  const data=generateValley('水路'), m=createMarch(data);
  const u=m.units[1];
  m.go(u,data.sites['高岸']);
  m.tick(.28);
  const partial=pos(u), before=u.ap;
  assert.notDeepEqual(partial,pos(data.cells[u.cell]));
  const prior=structuredClone(u);
  for(const target of [data.cells.find(c=>c.kind==='water').i,-1,NaN,{},null,{x:-50,z:10}]){
    const r=m.go(u,target);
    assert.ok(!r.ok&&r.reason);
    assert.deepEqual(u,prior);
  }
  m.go(u,data.sites['石滩']);
  assert.deepEqual(pos(u),partial);
  m.stop(u);assert.deepEqual(pos(u),partial);
  m.tick(.1);assert.deepEqual(pos(u),partial);
  assert.ok(u.ap>before);
  const end={x:partial.x+.1,z:partial.z+.03};
  assert.ok(m.go(u,end).ok);
  m.tick(1);
  assert.deepEqual(pos(u),end);
});

test('长途路线途中等待补给后自动恢复，揭开迷雾，快速推进与逐帧前进一致',()=>{
  const data=generateValley('河洛',280,170);
  const a=createMarch(data), b=createMarch(data);
  const explorer=a.units[1], walker=b.units[1];
  const options=data.cells.filter(c=>!c.known&&!c.blocked&&Math.hypot(c.x-explorer.x,c.z-explorer.z)>55);
  const target=options.find(c=>a.route(explorer,c.i).ok);
  assert.ok(target);
  const end={x:target.x+.27,z:target.z-.16};
  const initial=a.seen.size;
  for (const m of [a,b]) {
    const plan=m.go(m.units[1],end);
    assert.ok(plan.ok&&plan.cost>m.units[1].max);
    assert.deepEqual(plan.waypoints.at(-1),end);
    assert.deepEqual(m.units[1].destPoint,end);
    assert.ok(m.go(m.units[4],data.start).ok);
  }
  let time=0,rested=false;
  while(explorer.goal!==null&&time<600) {
    const old=pos(explorer);
    a.tick(.1);time+=.1;
    if(explorer.resting)rested=true;
    assert.ok(explorer.ap>=0&&explorer.ap<=explorer.max);
    assert.ok(Math.hypot(explorer.x-old.x, explorer.z-old.z)<.25);
    assert.ok(!data.cells[a.pick(explorer.x,explorer.z)].blocked);
  }
  assert.ok(rested&&a.seen.size>initial);
  assert.equal(explorer.goal,null);
  assert.deepEqual(pos(explorer),end);
  assert.equal(a.units[4].cell,data.start);
  b.tick(time);
  close(explorer.ap,walker.ap);
  assert.deepEqual(pos(walker),end);
  assert.deepEqual(a.seen,b.seen);
  a.tick(20);assert.equal(explorer.ap,explorer.max);
});

test('不同尺寸地图中无线性穿山、越界，远近目标均可精确到达',()=>{
  for (let k=0;k<25;k++) {
    const map=generateValley('行军'+k,...[[120,80],[144,92],[168,108],[212,140],[280,170]][k%5]);
    const m=createMarch(map);
    assert.equal(m.pick(-64,0),-1);
    assert.equal(m.pick(0,map.height*1.5),-1);
    assert.equal(new Set(m.units.map(u=>u.cell)).size,5);
    for (const [j,u] of m.units.entries()){
      const target=map.cells[Object.values(map.sites)[j%3]];
      const plan=m.go(u,{x:target.x+.25,z:target.z-.16});
      assert.ok(plan.ok);
      assert.equal(plan.waypoints.length,plan.path.length);
      assert.deepEqual(plan.waypoints,u.waypoints);
      for(const [i,leg] of plan.legs.entries()) {
        assert.equal(m.pick(leg.to.x,leg.to.z),plan.path[i]);
        for(let t=0;t<=1;t+=.025){
          const h=m.pick(leg.from.x+(leg.to.x-leg.from.x)*t,leg.from.z+(leg.to.z-leg.from.z)*t);
          assert.ok(!map.cells[h].blocked,`${k} ${u.name} ${h}`);
        }
      }
    }
    const expected=m.units.map(u=>u.destPoint);
    m.tick(100);
    assert.deepEqual(m.units.map(pos),expected);
  }
});
