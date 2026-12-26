import {hallDoor,villageDoor,houseDoor,houseRadius,roadHalfWidth} from '../源码/homeland-dimensions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalMarch} from '../源码/homeland-march.js';
import {planRoad} from '../源码/homeland-road-plan.js';
import {generateHomeland} from '../源码/homeland-terrain.js';

const point=(x,z)=>({x,z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function fixture(passable=()=>true){
 const land={hub:point(-5,-4),homes:[],shelters:[],passable,
  bounds:{minX:-20,maxX:20,minZ:-12,maxZ:12}};
 const march=createLocalMarch(land,(x,z)=>!passable(x,z)&&x<5?-.2:.4);
 const worker={id:6,x:-2,z:1};
 const state={ap:0,founded:true,site:land.hub,outposts:[{site:point(13,-6)}],
  roads:[],trail:0,moved:0,units:[worker]};
 const plan=(start,goal,options)=>planRoad(start,goal,march,state,options);
 return {plan,worker,state,march};
}

test('预览成功或失败都不消耗行动点、不修改任务，也不替换行军目标和路线',()=>{
 const {plan,worker,state,march}=fixture();
 const old=point(8,2);
 assert.equal(march.send(worker,old.x,old.z,state),'');
 worker.job={kind:'survey'};
 const before=structuredClone(state),{target,path}=worker;
 const goal=point(7.1,-2.8),preview=plan(worker,goal);
 assert.equal(preview.error,'');
 assert.equal(preview.snapped,false);
 assert.deepEqual(preview,plan(worker,goal));
 assert.deepEqual(preview.goal,goal);
 assert.deepEqual(preview.path,[{x:-2,z:1,length:0},{...goal,length:distance(worker,goal)}]);
 assert.match(plan(worker,point(21,0)).error,/边界/);
 preview.path[0].x=30;preview.goal.x=50;
 assert.equal(goal.x,7.1);
 assert.deepEqual(state,before);
 assert.equal(worker.target,target);
 assert.equal(worker.path,path);
 march.tick(worker,30);
 assert.deepEqual(point(worker.x,worker.z),old);
});

test('允许恰好 0.45 里的短路，无效点、水域、峭壁、孤岛分别提示原因',()=>{
 const {plan,worker}=fixture(x=>x<1||x>=3&&x<5);
 for(const goal of [undefined,point(NaN,0),point(0,Infinity)])
  assert.match(plan(worker,goal).error,/终点/);
 assert.match(plan(worker,point(-1.551,1)).error,/太短/);
 assert.equal(plan(worker,point(-1.55,1)).error,'');
 assert.match(plan(worker,point(2,1)).error,/水深/);
 assert.match(plan(worker,point(6,1)).error,/山坡/);
 assert.match(plan(worker,point(4,1)).error,/没有可通行/);
});

test('路线自动寻找浅滩，折点累计里程严格递增，反向绕行也不重复施工',()=>{
 const passable=(x,z)=>x<=1||x>=3||Math.abs(z-4)<.42;
 const {plan,worker,state}=fixture(passable);
 const goal=point(7.26,-.14),road=plan(worker,goal);
 assert.equal(road.error,'');
 assert.ok(road.length>distance(worker,goal));
 assert.ok(road.path.length>2);
 let total=0;
 for(let i=1;i<road.path.length;i++){
  const a=road.path[i-1],b=road.path[i],d=distance(a,b);
  assert.ok(d>0);
  total+=d;assert.equal(b.length,total);
  const n=Math.ceil(d/.01);
  for(let j=0;j<=n;j++)assert.ok(passable(a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n));
 }
 assert.equal(road.length,total);
 assert.deepEqual(road.path.at(-1),{...goal,length:total});
 state.roads.push({...road,progress:1});
 assert.match(plan(goal,worker).error,/已有道路/);
});

test('点聚点院内和门前都落到入口，资源入口仅在近处吸附',()=>{
 const {plan,state,worker}=fixture();
 const entrance=point(state.site.x,state.site.z+hallDoor),village=state.outposts[0].site;
 const site=point(5,4),sites=[site,point(5.36,4)];
 for(const [target,end] of [[state.site,entrance],[point(-5.1,-4+hallDoor+.1),entrance],
  [village,point(village.x,village.z+villageDoor)],[point(5.16,4),site]]){
  const preview=plan(worker,target,{sites});
  assert.equal(preview.error,'');
  assert.equal(preview.snapped,true);
  assert.deepEqual(preview.goal,end);
 }
 const raw=point(5,4.7),plain=plan(worker,raw,{sites});
 assert.equal(plain.snapped,false);
 assert.deepEqual(plain.goal,raw);
});

test('道路路肩避开居民屋，点屋面和门前都能接路，屋内不能起铺',()=>{
 const {plan,state,worker}=fixture();
 state.houses=[{site:point(0,1),origin:1,progress:1},{site:point(4,1),origin:0,progress:.3}];
 for(const dest of [point(7,1),point(4,1),point(4.2,2),point(0,1)]){
  const road=plan(worker,dest);
  assert.equal(road.error,'');
  if(dest.x!==7){
   assert.equal(road.snapped,true);
   assert.deepEqual(road.goal,point(Math.round(dest.x),1+houseDoor));
  }
  for(let i=1;i<road.path.length;i++){
   const a=road.path[i-1],b=road.path[i],dx=b.x-a.x,dz=b.z-a.z;
   for(const {site} of state.houses){
    const t=Math.max(0,Math.min(1,((site.x-a.x)*dx+(site.z-a.z)*dz)/(dx*dx+dz*dz)));
    assert.ok(distance(site,point(a.x+dx*t,a.z+dz*t))>=houseRadius+roadHalfWidth-1e-8);
   }
  }
 }
 assert.match(plan(point(0,1),point(9,1)).error,/屋外/);
 assert.equal(plan(point(0,1+houseDoor),point(9,1)).error,'');
});

test('施工中和完工的路都能汇合、交叉、延伸，不能正向、反向或跨多段重铺',()=>{
 const {plan,state}=fixture();
 const a=point(0,3),b=point(4,3),c=point(8,3);
 state.roads.push({...plan(a,b),progress:1},{...plan(b,c),progress:.2});
 const before=structuredClone(state);
 for(const [start,end] of [[a,b],[b,a],[b,c],[c,b],[a,c],[point(1,3),point(7,3)]])
  assert.match(plan(start,end).error,/已有道路/);
 for(const end of [a,b,c]){
  const joining=plan(point(3,7),point(end.x+.15,end.z-.1));
  assert.equal(joining.error,'');
  assert.equal(joining.snapped,true);
  assert.deepEqual(joining.goal,end);
 }
 assert.equal(plan(point(2,1),point(2,6)).error,'');
 assert.equal(plan(point(2,1),point(2,3)).error,'');
 assert.equal(plan(b,point(10,3)).error,'');
 assert.deepEqual(state,before);
});

test('连铺只读待定折点，回头重走会报错，规划新支路仍能吸附',()=>{
 const {plan,state}=fixture();
 const a=point(0,3),b=point(6,3),c=point(8,6);
 const pending=[plan(a,b)];
 assert.match(plan(b,a,{pending}).error,/已有道路/);
 const next=plan(b,c,{pending});
 assert.equal(next.error,'');
 pending.push(next);
 const joining=plan(c,point(.06,2.91),{pending});
 assert.equal(joining.error,'');
 assert.deepEqual(joining.goal,a);
 assert.equal(joining.snapped,true);
 assert.deepEqual(state.roads,[]);
});

test('两端相同但中途经过指定路点的旧路，不妨碍再铺一条直达的捷径',()=>{
 const {plan,state}=fixture();
 const a=point(0,3),b=point(6,3),c=point(6,7);
 state.roads.push({progress:1,path:[a,b,c]});
 for(const [start,end] of [[a,c],[c,a]]){
  const shortcut=plan(start,end);
  assert.equal(shortcut.error,'');
  assert.equal(shortcut.length,distance(a,c));
 }
});

test('苇湾西侧勘察前即可铺路，远处路点按路肩宽度避让建筑',()=>{
 const land=generateHomeland('大河向东流'),march=createLocalMarch(land,land.ground);
 const state={trail:0,moved:0,founded:true,site:land.hub,roads:[]};
 const worker={x:land.hub.x+1.02,z:.13,id:6},west=point(-8.5,1.05);
 const reserved=land.shelters[1];
 assert.equal(march.query(worker,reserved.x,reserved.z,state).error,'');
 assert.match(planRoad(worker,reserved,march,state).error,/屋基/);
 const across=planRoad(worker,west,march,state);
 assert.equal(across.error,'');
 assert.equal(across.length,distance(worker,west));
 assert.deepEqual(across,planRoad(worker,west,march,{...state,trail:1}));
 const goal=land.features.reduce((a,b)=>a.x>b.x?a:b);
 const road=planRoad(worker,goal,march,state);
 assert.equal(road.error,'');
 assert.ok(road.length>120);
 assert.equal(march.send(worker,goal.x,goal.z,state),'');
 assert.deepEqual(worker.path.at(-1),road.goal);
 assert.deepEqual(march.query(worker,goal.x,goal.z,state,roadHalfWidth).path,road.path.slice(1).map(({x,z})=>point(x,z)));
});
