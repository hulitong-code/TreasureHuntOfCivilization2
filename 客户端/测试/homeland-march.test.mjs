import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalMarch,roadHalfWidth} from '../源码/homeland-march.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createRoads} from '../源码/homeland-roads.js';
import {homelandSpan} from '../源码/valley-size.js';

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

test('大图边远地标之间连续行军，勘河人与普通人物均绕过高峰和深水',()=>{
 const land=generateHomeland('渭水');
 const {minX,maxX,minZ,maxZ}=land.bounds;
 const {xMax,zMax}=homelandSpan();
 close(maxX-minX,xMax);close(maxZ-minZ,zMax);
 const start=land.features.reduce((a,b)=>a.x+a.z<b.x+b.z?a:b);
 const end=land.features.reduce((a,b)=>a.x+a.z>b.x+b.z?a:b);
 assert.ok(Math.hypot(end.x-start.x,end.z-start.z)>120);
 const {send,tick}=createLocalMarch(land,land.ground);
 for(const id of [0,1]){
  const state={trail:0,moved:0,founded:true},u={x:start.x,z:start.z,id};
  assert.equal(send(u,end.x,end.z,state),'');
  assert.deepEqual(u.path.at(-1),point(end.x,end.z));
  for(let i=0;i<60000&&u.target;i++){
   tick(u,.01);
   assert.ok(land.passable(u.x,u.z,false,id===1),u.x+' '+u.z);
  }
  assert.equal(u.target,null);
  assert.deepEqual(point(u.x,u.z),point(end.x,end.z));
 }
});

function road(...points){
 let length=0;
 const path=points.map(([x,z],i)=>{
  if(i)length+=Math.hypot(x-points[i-1][0],z-points[i-1][1]);
  return {x,z,length};
 });
 return {path,length,progress:1};
}
const {xMax,zMax}=homelandSpan();
const flatLand={...valley,bounds:{minX:-2-xMax/2,maxX:-2+xMax/2,minZ:-zMax/2,maxZ:zMax/2},passable:()=>true};

test('大图边界保留精确坐标，绕行后可抵达边线，越界指令保留当前路线',()=>{
 const {minX,maxX,minZ,maxZ}=flatLand.bounds;
 const passable=(x,z)=>x<=1||x>=4||Math.abs(z-8)<.48;
 const {send,tick}=createLocalMarch({...flatLand,passable},()=>.2);
 const state={moved:0,trail:0,founded:true},u={id:1,x:minX,z:minZ};
 assert.equal(send(u,maxX,maxZ,state),'');
 assert.ok(u.path.length>1);
 assert.deepEqual(u.path.at(-1),point(maxX,maxZ));
 assert.ok(u.path.every(({x,z})=>x>=minX&&x<=maxX&&z>=minZ&&z<=maxZ));
 const before=structuredClone(u);
 assert.match(send(u,maxX+.0001,maxZ,state),/边界/);
 assert.deepEqual(u,before);
 tick(u,600);
 assert.deepEqual(point(u.x,u.z),point(maxX,maxZ));
});

test('贴近高程插值线的起点和终点也要检查途中尖峰',()=>{
 // 种子 195 的回归。直线在 x=22 刚好切过极短的禁行区，固定步长会跨过它。
 const passable=(x,z)=>Math.abs(x-22)>.003||Math.abs(z-4.27)>.012;
 const {query}=createLocalMarch({...flatLand,passable},()=>.2);
 const state={moved:0,trail:0,founded:true};
 const a=point(21.981452722585487,4.25),b=point(a.x+17,a.z+18);
 for(const [start,end] of [[a,b],[b,a]]){
  const {error,path}=query(start,end.x,end.z,state);
  assert.equal(error,'');
  assert.ok(path.length>1);
  assert.deepEqual(path.at(-1),end);
  let prev=start;
  for(const p of path){
   if((prev.x-22)*(p.x-22)<0)
    assert.ok(passable(22,prev.z+(22-prev.x)*(p.z-prev.z)/(p.x-prev.x)));
   prev=p;
  }
 }
});

test('多座居民屋从开工即占地，劳作队与勘河人都要绕行且能走到门口',()=>{
 const houses=[{site:point(2,5),origin:0,progress:1},{site:point(6,5),origin:1,progress:0}];
 const state={moved:0,trail:0,founded:true,houses};
 const {send,tick}=createLocalMarch(flatLand,()=>.2);
 for(const id of [6,1]){
  const u={id,x:-1,z:5};
  assert.equal(send(u,10,5,state),'');
  const saved=structuredClone(u);
  for(const {site} of houses){
   assert.match(send(u,site.x,site.z,state),/居民屋/);
   assert.deepEqual(u,saved);
  }
  for(const end of [point(10,5),point(2,5.95),point(6,5.95)]){
   assert.equal(send(u,end.x,end.z,state),'');
   for(let i=0;i<3000&&u.target;i++){
    tick(u,.01);
    for(const {site} of houses)assert.ok(Math.hypot(u.x-site.x,u.z-site.z)>=.75-1e-8);
   }
   assert.deepEqual(point(u.x,u.z),end);
  }
 }
});

test('行军中新增居民屋会绕行，目标被占用则原地停止，已在屋内可以退出',()=>{
 const state={moved:0,trail:0,founded:true,houses:[]};
 const {send,tick}=createLocalMarch(flatLand,()=>.2);
 const u={id:6,x:0,z:5};
 assert.equal(send(u,8,5,state),'');
 tick(u,.1);
 state.houses.push({site:point(4,5),origin:1,progress:0});
 tick(u,.1);
 assert.ok(u.path.length>1);
 const before=point(u.x,u.z);
 state.houses.push({site:point(8,5),origin:1,progress:0});
 tick(u,20);
 assert.equal(u.target,null);
 assert.deepEqual(point(u.x,u.z),before);
 Object.assign(u,point(4.5,5));
 assert.equal(send(u,1,5,state),'');
 for(let i=0;i<1000&&u.target;i++){
  tick(u,.01);
  assert.ok(Math.hypot(u.x-4,u.z-5)>=.5-1e-8);
 }
 assert.deepEqual(point(u.x,u.z),point(1,5));
});

test('只有完工后才能享受道路加成，行军中竣工即时生效',()=>{
 const {send,tick}=createLocalMarch(flatLand,()=>.2);
 const line=road([-4,5],[15,5]);
 line.progress=.99;
 const state={trail:0,moved:0,founded:true,roads:[line]},u={id:0,x:-4,z:5};
 assert.equal(send(u,14,5,state),'');
 tick(u,1);
 close(u.x,-4+1.53);close(u.ap,5-1.53*.65);
 line.progress=1;tick(u,2);
 close(u.x,-4+1.53+2*1.53*1.5);
 close(u.ap,5-.65*(1.53+2*1.53*1.5*.75));
});

test('一次跨入、穿过和离开多段道路按实际里程计费，重叠部分不叠加',()=>{
 const {send,tick}=createLocalMarch(flatLand,()=>.2);
 const state={trail:0,moved:0,founded:true,roads:[
  road([-1,4],[-1,6]),road([0,5],[2,5]),road([2,5],[1,5],[0,5])
 ]};
 const u={id:0,x:-2,z:5};
 assert.equal(send(u,6,5,state),'');
 const covered=2+4*roadHalfWidth,plain=6-covered;
 tick(u,(plain+covered/1.5)/1.53);
 close(u.x,4);close(u.ap,5-.65*(plain+.75*covered));
});

test('斜向穿越土路和多次休整的结算不依赖帧率',()=>{
 const {send,tick}=createLocalMarch(flatLand,()=>.2);
 const state={trail:0,moved:0,founded:true,roads:[
  road([-1,4],[1,6]),road([4,5],[13,5],[13,6]),road([22,5],[24,5])
 ]};
 const a={id:1,x:-2,z:5},b={...a};
 for(const u of [a,b])assert.equal(send(u,40,5,state),'');
 const covered=2*Math.SQRT2*roadHalfWidth,t=(4-covered+covered/1.5)/1.95;
 tick(a,t);close(a.x,2);close(a.ap,5-.65*(4-.25*covered));
 tick(a,20-t);
 for(let i=0;i<2000;i++)tick(b,.01);
 close(a.x,b.x);close(a.ap,b.ap);assert.equal(a.resting,b.resting);
});

test('夯土路沿地表随铺路里程显现，施工只修改可见范围',()=>{
 const meshes=[],ground=(x,z)=>.2+.02*x+.04*z;
 const update=createRoads({add:mesh=>meshes.push(mesh)},{ground});
 const line=road([0,0],[3,0],[3,5]);
 line.progress=0;update([line]);
 const [mesh]=meshes,geo=mesh.geometry;
 assert.equal(mesh.visible,false);
 line.progress=.5;update([line]);
 assert.equal(geo.drawRange.count,geo.index.count/2);
 line.progress=1;update([line]);
 assert.equal(meshes.length,1);assert.equal(mesh.geometry,geo);
 assert.equal(geo.drawRange.count,geo.index.count);
 const p=geo.attributes.position;
 for(let i=0;i<p.count;i++){
  const lift=p.getY(i)-ground(p.getX(i),p.getZ(i));
  assert.ok(lift>0&&lift<.025);
 }
 geo.dispose();mesh.material.dispose();
});
