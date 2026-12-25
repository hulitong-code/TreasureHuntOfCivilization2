import test from 'node:test';
import assert from 'node:assert/strict';
import {generateValley} from '../源码/valley.js';
import {createFlow} from '../源码/watercourse.js';

const dx = Math.sqrt(3), dz = 1.5;
function sample(flow, x, z, depth = .25) {
  const buffer = new Float32Array(4);
  flow(x, z, depth, buffer, 2);
  return buffer.slice(2);
}

test('主河顺河道向下游，两岸支流均流向河口', () => {
  for (const seed of ['河洛', '初汛']) {
    const {width, hydrology} = generateValley(seed);
    const {channel, branches} = hydrology, flow = createFlow(hydrology);
    for (let i = 1; i < channel.length-1; i++) {
      const [u,v] = sample(flow, channel[i]*dx, i*dz);
      const turn = (channel[i+1] - channel[i-1])*dx;
      assert.ok(v > 0 && u*turn + v*2*dz > 0, seed+' 主河第 '+i+' 行');
    }
    assert.deepEqual(new Set(branches.map(b=>b.sideOfRiver)), new Set([-1, 1]));
    for (const {mouth, sideOfRiver:side, centerline} of branches) {
      // 取河口至地图边缘的中点，避开与干流混合的水域。
      const i = Math.floor((side < 0 ? mouth : width-1-mouth)/2);
      const [u,v] = sample(flow, (mouth+side*i)*dx, centerline[i]*dz);
      const bend = (centerline[i-1] - centerline[i+1])*dz;
      assert.ok(u*side < 0 && -u*side*2*dx + v*bend > 0, seed+' 支流 '+mouth);
    }
  }
});

test('同种子水流复现，浅滩流速高于同一位置的深水', () => {
  const {cells, hydrology} = generateValley('河洛');
  const flow = createFlow(hydrology), replay = createFlow(generateValley('河洛').hydrology);
  const fords = cells.filter(c=>c.kind==='ford');
  assert.ok(fords.length > 0);
  for (const {x,z} of fords) {
    const shallow = sample(flow, x, z, .007);
    assert.deepEqual(shallow, sample(replay, x, z, .007));
    assert.ok(Math.hypot(...shallow) > Math.hypot(...sample(flow, x, z)));
  }
});
