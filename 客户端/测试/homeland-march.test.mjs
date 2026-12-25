import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalMarch} from '../源码/homeland-march.js';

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
