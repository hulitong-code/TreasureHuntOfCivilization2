import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeland} from '../源码/homeland-rules.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {planHouse,suggestHouse,dispatchFacility} from '../源码/homeland-dispatch.js';

// 固定平原，西侧木材、南侧石料依次在第一、第二次扩建后落到边界上。
const wood={x:-12.5,z:-2,kind:'wood'},stone={x:-2,z:10,kind:'stone'};
const village={x:16,z:-2,kind:'village',name:'白沙'},remote={x:21,z:-2,kind:'wood'};
const land={
 seed:'扩建',founder:{x:0,z:0},hub:{x:-2,z:-2},homes:[],shelters:[],ditch:[],trail:[],plots:[],
 features:[wood,stone,village,remote],bounds:{minX:-30,maxX:30,minZ:-24,maxZ:24},
 passable:()=>true,ground:()=>.2
};
const chart={explored:()=>true};
function start(){
 const known=new Set();
 const game=createHomeland(land,p=>known.has(p)),march=createLocalMarch(land,land.ground);
 const s=game.state;
 assert.equal(game.buildRadius(),0);
 assert.equal(game.inBuildRange(land.hub),false);
 assert.equal(game.issue('found'),'');
 game.tick(10);
 assert.equal(game.buildRadius(),9);
 return {game,s,march,known,crew:s.units[0]};
}

test('以所属聚点为圆心限制屋基，外出行军不改变可建范围，超界选址和派工保留原命令',()=>{
 const {game,s,march,crew}=start();
 const outside={x:5,z:5};
 assert.equal(game.inBuildRange({x:7,z:-2}),true);
 assert.equal(game.inBuildRange({x:7.001,z:-2}),false);
 assert.equal(game.inBuildRange(outside),false);
 assert.equal(march.send(crew,16,5,s),'');
 const before=structuredClone(s);
 assert.match(planHouse(game,march,chart,0,outside,crew).error,/建设范围/);
 assert.match(game.reason('house',outside,crew),/建设范围/);
 assert.match(game.issue('house',outside,march,crew),/建设范围/);
 assert.deepEqual(s,before);
 march.tick(crew,60);
 assert.equal(crew.x,16);
 const plan=suggestHouse(game,march,chart,0,crew);
 assert.ok(!plan.error,plan.error);
 assert.ok(game.inBuildRange(plan.site));
 assert.equal(plan.crew,crew);
});

test('已探明但位于圈外的木石不能直接或自动派工，居民屋和两种工场各在竣工时扩一次',()=>{
 const {game,s,march,known,crew}=start();
 for(const p of [wood,stone]){
  assert.match(game.reason('build',p,crew),/探明/);
  assert.match(game.depositHint(p.kind),/探明/);
  known.add(p);
  const before=structuredClone(s);
  assert.deepEqual(game.buildSites(p.kind),[]);
  assert.match(game.depositHint(p.kind),/建设范围/);
  assert.match(game.issue('build',p,march,crew),/建设范围/);
  assert.match(dispatchFacility(game,march,0,p.kind),/建设范围/);
  assert.deepEqual(s,before);
 }
 function finish(radius){
  game.tick(crew.job.remaining-.01);
  assert.equal(game.buildRadius(),radius);
  game.tick(.01);
  assert.equal(game.buildRadius(),radius+1.5);
 }
 assert.equal(game.issue('house',{x:-2,z:-11},march,crew),'');
 assert.equal(game.buildRadius(),9);
 finish(9);
 assert.deepEqual(game.buildSites('wood'),[wood]);
 assert.deepEqual(game.buildSites('stone'),[]);
 assert.equal(game.depositHint('wood'),'');
 assert.equal(dispatchFacility(game,march,0,'wood'),'');
 assert.deepEqual(game.buildSites('wood'),[]);
 finish(10.5);
 assert.deepEqual(game.buildSites('stone'),[stone]);
 assert.equal(game.issue('build',stone,march,crew),'');
 finish(12);
 game.tick(120);
 assert.equal(game.buildRadius(),13.5);
});

test('同一已探明产地按聚点分别筛选，只有覆盖其位置的聚点可以派工并扩建',()=>{
 const {game,s,march,known,crew}=start();
 known.add(remote);
 assert.equal(game.produce(2),'');game.tick(10);
 const settler=s.units.find(u=>u.id===2);
 assert.equal(march.send(settler,village.x,village.z,s),'');
 march.tick(settler,60);
 assert.equal(game.settle(settler),'');game.tick(5);
 assert.deepEqual(game.buildSites('wood'),[]);
 assert.deepEqual(game.buildSites('wood',1),[remote]);
 assert.match(game.depositHint('wood'),/建设范围/);
 assert.equal(game.depositHint('wood',1),'');
 assert.match(game.issue('build',remote,march,crew),/建设范围/);
 assert.equal(dispatchFacility(game,march,1,'wood'),'');
 assert.equal(s.facilities[0].origin,1);
 assert.equal(s.facilities[0].site,remote);
 game.tick(60);
 assert.equal(game.buildRadius(),9);
 assert.equal(game.buildRadius(1),10.5);
});
