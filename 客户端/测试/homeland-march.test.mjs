import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalMarch} from '../源码/homeland-march.js';
import {generateHomeland} from '../源码/homeland-terrain.js';

const point=(x,z)=>({x,z});
const valley={
 founder:point(0,0),hub:point(-2.48,-1.7),
 homes:[point(-.75,-1.86),point(-1.56,-3.34),point(-4.29,-1.87)],
 shelters:[point(-6.82,-2.27),point(-7.26,-.56),point(-6.78,1.12)],
 trail:[point(-4.58,-.63),point(-5.22,-.48),point(-5.93,-.22),point(-6.51,-.48)]
};
const ground=(x,z)=>Math.hypot(x+2,z-1)<.5?-.12:.2;
const unit=()=>({id:0,x:-.9,z:1,yaw:0,moving:false});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7);

test('河畔行军绕开深水和屋舍，拒绝非法目的地时保留原路线',()=>{
 const {send,tick,stop}=createLocalMarch(valley,ground);
 const state={trail:0,moved:0},u=unit();
 assert.equal(send(u,-4.31,1.02,state),'');
 assert.ok(u.path.length>1);
 const saved=structuredClone(u);
 for(const [x,z] of [[-2,1],[-2.48,-1.7],[0,0],[-.75,-1.86],[-7,1],[1,1],[NaN,2]]){
  assert.ok(send(u,x,z,state));
  assert.deepEqual(u,saved);
 }
 for(let i=0;i<500&&u.target;i++){
  tick(u,.01);
  assert.ok(ground(u.x,u.z)>0);
 }
 assert.equal(u.x,-4.31);assert.equal(u.z,1.02);
 assert.equal(u.target,null);
 assert.equal(send(u,-2.76,-2.81,state),'');
 for(let i=0;i<500&&u.target;i++){
  tick(u,.01);
  assert.ok(Math.abs(u.x-valley.hub.x)>=.91||Math.abs(u.z-valley.hub.z)>=.85);
 }
 assert.equal(u.x,-2.76);assert.equal(u.z,-2.81);
 assert.equal(send(u,-3.2,1.8,state),'');
 tick(u,.3);stop(u);
 const position=point(u.x,u.z);
 tick(u,5);
 assert.deepEqual(point(u.x,u.z),position);
 assert.equal(u.target,null);assert.equal(u.ap,5);
});

test('打通小路后从山口上高地，房屋迁移后重新检查目标',()=>{
 const {send,tick}=createLocalMarch(valley,ground);
 const state={trail:.9,moved:0},u=unit();
 assert.match(send(u,-7.45,2,state),/勘察/);
 state.trail=1;
 assert.ok(send(u,-5.6,1.6,state));
 assert.equal(send(u,-6.82,-2.27,state),'');
 tick(u,.1);state.moved=1;tick(u,.1);
 assert.equal(u.target,null);
 state.moved=3;
 assert.equal(send(u,-7.45,2,state),'');
 let crossed=false;
 for(let i=0;i<1400&&u.target;i++){
  tick(u,.01);
  if(u.x< -5.08&&u.x> -6.4){
   crossed=true;
   assert.ok(u.z>-.82&&u.z<.04);
  }
 }
 assert.ok(crossed);
 assert.equal(u.x,-7.45);assert.equal(u.z,2);
});

test('个人行动力按里程消耗，休整到两点续行，长帧与逐帧结果相同',()=>{
 const {send,tick}=createLocalMarch(valley,ground);
 const state={trail:1,moved:0},a=unit(),b=unit(),c=unit();
 a.ap=b.ap=.65;
 for(const u of [a,b]) assert.equal(send(u,-7.4,2,state),'');
 tick(a,1/1.53);
 assert.equal(a.ap,0);assert.equal(a.resting,true);assert.equal(a.moving,false);
 const at=point(a.x,a.z);
 tick(a,1.25);
 assert.deepEqual(point(a.x,a.z),at);close(a.ap,1.25);
 tick(a,.75);assert.equal(a.resting,false);assert.equal(a.moving,true);
 for(let i=0;i<320;i++)tick(a,.01);
 tick(b,1/1.53+5.2);
 close(a.x,b.x);close(a.z,b.z);close(a.ap,b.ap);
 tick(c,1);assert.equal(c.ap,5);
 tick(a,30);assert.equal(a.ap,5);assert.equal(a.target,null);
});

test('远行绕到浅滩渡河，自动休整后到达点击的精确位置',()=>{
 const bounds={minX:-28,maxX:24,minZ:-21,maxZ:21};
 const passable=(x,z)=>x<=1||x>=4||Math.abs(z-7.1)<.31;
 const {send,tick}=createLocalMarch({...valley,bounds,passable},(x,z)=>passable(x,z) ? .2 : -.2);
 const state={trail:0,moved:0},u=unit(),goal=point(23.933,-1.027);
 assert.equal(send(u,goal.x,goal.z,state),'');
 assert.deepEqual(u.path.at(-1),goal);
 const saved=structuredClone(u);
 assert.match(send(u,2,0,state),/水深/);
 assert.match(send(u,24.01,0,state),/边界/);
 assert.deepEqual(u,saved);
 let crossed=false,rested=false;
 for(let i=0;i<4000&&u.target;i++){
  tick(u,.02);
  assert.ok(passable(u.x,u.z));
  crossed||=u.x>1&&u.x<4;
  rested||=u.resting;
 }
 assert.ok(crossed&&rested);
 assert.equal(u.target,null);
 assert.deepEqual(point(u.x,u.z),goal);
});

test('目标与起点被深水隔断时返回提示，不打断原行军路线',()=>{
 const bounds={minX:-5,maxX:5,minZ:-4,maxZ:4};
 const passable=x=>x<=1||x>=2;
 const {send}=createLocalMarch({...valley,bounds,passable},()=>.2);
 const state={trail:1,moved:0},u=unit();
 assert.equal(send(u,-4.5,3.123,state),'');
 const saved=structuredClone(u);
 assert.match(send(u,3,2,state),/没有可通行/);
 assert.deepEqual(u,saved);
});

test('聚点落成后奠基者离场，队伍能走到他原来站立的河岸',()=>{
 const land=generateHomeland('苇湾');
 const {send,tick}=createLocalMarch(land,land.ground);
 const state={trail:0,moved:0,founded:false},u={x:land.hub.x,z:.12,id:0};
 const {x,z}=land.founder;
 assert.match(send(u,x,z,state),/奠基者/);
 state.founded=true;
 assert.equal(send(u,x,z,state),'');
 tick(u,10);
 assert.deepEqual(point(u.x,u.z),land.founder);
 assert.equal(u.target,null);
});

test('随机河谷从聚点经渡口到远处地标，再返回高地，沿途不踏入深水或峭壁',()=>{
 for(const seed of ['195','218','245','河洛']){
  const land=generateHomeland(seed);
  const {send,tick}=createLocalMarch(land,land.ground);
  const u={x:land.hub.x,z:.12,id:0},state={trail:0,moved:0};
  const high=land.shelters[2],east=land.features.reduce((a,b)=>a.x>b.x?a:b);
  assert.match(send(u,high.x,high.z,state),/勘察/);
  for(const dest of [land.fords[0],east,high]){
   if(dest===high)state.trail=1;
   assert.equal(send(u,dest.x,dest.z,state),'',seed);
   for(let i=0;i<30000&&u.target;i++){
    tick(u,.01);
    assert.ok(land.passable(u.x,u.z,!!state.trail),seed+' '+u.x+' '+u.z);
   }
   assert.equal(u.target,null);
   assert.deepEqual(point(u.x,u.z),point(dest.x,dest.z));
  }
 }
});

test('勘河人可以先行翻上高地且不解锁山路，仍需避开深水和高峰',()=>{
 for(const seed of ['河洛','西岭','上游','245']){
  const land=generateHomeland(seed),{send,tick}=createLocalMarch(land,land.ground);
  const state={trail:0,moved:0,founded:true};
  const u={x:land.hub.x,z:.12,id:1},goal={x:-7.1,z:1.25};
  for(const id of [0,2,3,4])assert.match(send({...u,id},goal.x,goal.z,state),/勘察/);
  assert.equal(send(u,goal.x,goal.z,state),'');
  assert.equal(u.path.length,1);
  let crossed=false;
  while(u.target){
   tick(u,.025);
   if(u.x< -5.65&&u.x> -6.15){
    assert.ok(u.z>.57);
    assert.equal(land.passable(u.x,u.z,true),false);
    crossed=true;
   }
  }
  assert.ok(crossed);
  assert.equal(state.trail,0);
  assert.match(send(u,(land.east(0)+land.west(0))*.5,0,state),/水深/);
  let checked=false;
  for(let x=-24;x<=23&&!checked;x++)for(let z=-20;z<=20;z++){
   if(land.ground(x,z)>1.56){
    assert.match(send(u,x,z,state),/高峰/);checked=true;break;
   }
  }
  assert.ok(checked);
 }
});
