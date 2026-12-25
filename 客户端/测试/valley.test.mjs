import test from 'node:test';
import assert from 'node:assert/strict';
import {generateValley} from '../源码/valley.js';

function reachable(map, start, allow) {
  const queue = new Set([start]);
  for (const i of queue) for (const j of map.neighbors[i]) if (allow(map.cells[j])) queue.add(j);
  return queue;
}

test('同种子复现完整地图，各次生成互不干扰', () => {
  const a = generateValley('夏·初汛'), b = generateValley('夏·初汛');
  assert.deepEqual(a,b);
  a.cells[0].known = true;
  a.roads[0].pop();
  a.neighbors[0].pop();
  assert.deepEqual(b,generateValley('夏·初汛'));
  assert.notEqual(a.cells[0].known,b.cells[0].known);
  assert.throws(() => generateValley('   '), TypeError);
});

test('六边形相邻关系对称、无横向越界', () => {
  const {width,height,neighbors,cells} = generateValley('渭河');
  assert.equal(width,180);
  assert.equal(height,120);
  assert.equal(cells.length,width*height);
  for (const [i,c] of cells.entries()) {
    assert.equal(i,c.i);
    assert.equal(i,c.row*width+c.col);
    assert.equal(c.x,Math.sqrt(3)*(c.col+(c.row%2)*.5));
    assert.equal(c.z,c.row*1.5);
    assert.equal(neighbors[i].length,new Set(neighbors[i]).size);
    if (c.row>0 && c.row<height-1 && c.col>0 && c.col<width-1) assert.equal(neighbors[i].length,6);
    for (const j of neighbors[i]) {
      assert.ok(neighbors[j].includes(i));
      const n = cells[j];
      assert.ok(Math.abs(Math.hypot(c.x-n.x,c.z-n.z)-Math.sqrt(3))<1e-9);
    }
  }
});

const count = Number(process.env.VALLEY_SAMPLES || 256);
test(count+' 个种子均有连续河道、初始物资和两条独立高岸路线', () => {
  const layouts = new Set(), starts = new Set(), terrain = new Set();
  const wet = c => c.kind==='water'||c.kind==='ford';
  for (let k=0;k<count;k++) {
    const seed = '河谷测试-'+k;
    const [cols,rows] = [[120,80],[144,92],[168,108],[180,120],[193,121],[212,144],[254,161],[280,170]][k%8];
    const map = generateValley(seed,cols,rows);
    assert.equal(map.width,cols);
    assert.equal(map.height,rows);
    const {width,height,cells,sites,roads,start,neighbors}=map;
    assert.equal(seed,map.seed);
    assert.equal(cells.length,width*height);
    layouts.add(roads.join(';'));
    starts.add(start);
    terrain.add(cells.map(c=>c.kind).join(','));
    assert.equal(start,sites['苇湾']);
    assert.ok(Math.abs(cells[start].col-width/2)<=5 && Math.abs(cells[start].row-height/2)<=3,seed);
    assert.ok(neighbors[start].some(i=>cells[i].kind==='water'),seed);
    assert.equal(cells[sites['高岸']].kind,'hill');
    assert.ok(cells[sites['高岸']].elev>cells[start].elev);
    const access = reachable(map,start,c=>c.known && !c.blocked);
    for (const [place,i] of Object.entries(sites)) {
      assert.equal(cells[i].site,place);
      assert.ok(access.has(i),seed);
    }
    const resources = new Set([...access].map(i=>cells[i].resource).filter(Boolean));
    assert.deepEqual(resources,new Set(['粮食','石料','木材']),seed);
    assert.ok(cells.filter(c=>c.known && c.kind==='mountain' && c.row<cells[start].row).length>=3,seed);
    const close = new Set([start]);
    for (let step=0;step<3;step++) {
      for (const i of [...close]) for (const j of neighbors[i]) if (!cells[j].blocked) close.add(j);
    }
    for (const kind of ['field','forest']) {
      assert.ok([...close].some(j=>cells[j].kind===kind),seed);
    }
    assert.ok(cells.filter(c=>c.known).length<300,seed);
    for (const [r,route] of roads.entries()) {
      assert.equal(route[0],start);
      assert.equal(route.at(-1),r<2 ? sites['高岸'] : sites['石滩']);
      assert.equal(route.some(i=>cells[i].kind==='ford'),r<2);
      assert.ok(route.every(i=>access.has(i)),seed);
      for(let d=1;d<route.length;d++) assert.ok(neighbors[route[d-1]].includes(route[d]),seed);
    }
    assert.ok(roads[0].slice(1,-1).every(i=>!roads[1].includes(i)),seed);
    const water = cells.filter(wet);
    const flow = reachable(map,water[0].i,wet);
    assert.equal(flow.size,water.length,seed);
    assert.ok(water.some(c=>c.row===0)&&water.some(c=>c.row===height-1),seed);
    assert.ok(water.some(c=>c.col===0)&&water.some(c=>c.col===width-1),seed);
    for (const c of cells) {
      assert.ok(Number.isFinite(c.elev)&&c.elev>=0 && c.elev<=2,seed);
      if (!c.col || !c.row || c.col===width-1 || c.row===height-1) assert.match(c.blocked,/边界/);
      if (['water','mountain','marsh'].includes(c.kind)) assert.ok(c.blocked.length>0,seed);
    }
  }
  assert.equal(terrain.size,count);
  assert.ok(layouts.size>=Math.min(20,count*.5));
  assert.ok(starts.size>=Math.min(12,count*.5));
});
