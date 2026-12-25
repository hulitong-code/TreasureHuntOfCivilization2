import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {createAutoExplore} from '../源码/homeland-explore.js';

const point=(x,z)=>({x,z});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function plain(passable=()=>true){
 return {ground:()=>.2,passable,hub:point(-10,-6),homes:[],shelters:[],
  bounds:{minX:-12,maxX:12,minZ:-8,maxZ:8}};
}
function setup(land=plain(),known=()=>false,game){
 const unit={id:1,key:1,x:0,z:0,ap:5,origin:0,target:null,path:[]};
 const state=game?.state??{time:0,founded:true,moved:0,roads:[],houses:[],units:[unit],ap:5};
 const scouts=state.units.filter(u=>u.id===1),seen=[],notices=[];
 const march=createLocalMarch(land,land.ground);
 // 在线路实际走过以后才按小地图视野揭雾，不把目的地提前写入探索记录。
 let reads=0;
 const visible=p=>known(p)||seen.some(a=>distance(p,a)<3.84*.82);
 const chart={explored(p){reads++;return visible(p)}};
 const auto=createAutoExplore(land,state,chart,march,s=>notices.push(s));
 for(const u of scouts)seen.push(point(u.x,u.z));
 function step(){
  for(const u of scouts){
   const from=point(u.x,u.z);
   march.tick(u,.1);
   if(distance(from,u)>0)seen.push(point(u.x,u.z));
  }
  if(game)game.tick(.1);else state.time+=.1;
  auto.tick();
 }
 return {auto,step,scouts,visible,march,state,notices,reads:()=>reads};
}

test('苇湾同类队伍分别出发，探索、休整后续行，停止一队不影响另一队',()=>{
 const land=generateHomeland('0PX7P42'),game=createHomeland(land);
 assert.equal(game.issue('found'),'');game.tick(10);
 for(let i=0;i<2;i++){assert.equal(game.produce(1),'');game.tick(8)}
 const {auto,step,scouts,visible,state,reads}=setup(land,()=>false,game);
 const [a,b]=scouts,crew=state.units.find(u=>u.id===6);
 assert.match(auto.start(crew),/勘河人/);
 const ap=state.ap;
 for(const u of scouts){
  assert.equal(auto.start(u),'');
  assert.ok(auto.active(u)&&u.autoExplore&&visible(u.target));
  assert.equal(u.ap,5);
 }
 assert.equal(state.ap,ap);
 assert.ok(distance(a.target,b.target)>2.7);
 const calls=reads();
 for(let i=0;i<200;i++)auto.tick();
 assert.equal(reads(),calls,'行军期间不应重查迷雾');
 const visited=new Set();
 let rested=false,resumed=false;
 for(let i=0;i<240;i++){
  step();
  if(a.resting)rested=true;
  if(rested&&a.moving)resumed=true;
  if(a.target)visited.add(a.target);
 }
 assert.ok(rested&&resumed&&visited.size>=5);
 assert.ok(scouts.every(auto.active));
 assert.ok(auto.stop(a));
 const at=point(a.x,a.z),other=point(b.x,b.z);
 for(let i=0;i<60;i++)step();
 assert.equal(distance(at,a),0);assert.equal(a.target,null);
 assert.ok(!a.autoExplore&&auto.active(b)&&distance(other,b)>1);
});

test('从已探明区域沿已知浅滩绕过河水，进入下一段迷雾，休整期间不重复寻路',()=>{
 const land=plain((x,z)=>Math.abs(x)>1||Math.abs(z-3.2)<1);
 const {auto,step,scouts:[u],reads,visible}=setup(land,p=>p.x<=4);
 u.x=-7;
 assert.equal(auto.start(u),'');
 const before=reads();
 for(let i=0;i<500;i++)auto.tick();
 assert.equal(reads(),before,'等待下次搜索时不应随帧率重复读图');
 for(let i=0;i<30&&!u.target;i++)step();
 assert.ok(u.target&&u.target.x>2&&visible(u.target));
 assert.ok(u.path.length>1);
 let crossed=false;
 for(let i=0;i<300&&u.x<=4;i++){
  const waiting=u.resting,n=reads();step();
  if(waiting&&u.resting)assert.equal(reads(),n);
  if(Math.abs(u.x)<1)crossed=true;
  assert.ok(land.passable(u.x,u.z));
 }
 assert.ok(crossed&&u.x>4&&visible({x:6,z:u.z}));
});

test('目标被新屋占用时自动换路，手动命令、勘察任务与移除队伍能接管',()=>{
 const {auto,step,scouts:[u],state,march}=setup();
 assert.equal(auto.start(u),'');
 const first=u.target;
 state.houses.push({site:first});step();
 assert.ok(auto.active(u)&&u.target&&distance(first,u.target)>.75);
 assert.ok(march.send(u,50,50,state));step();
 assert.ok(auto.active(u),'无效的手动命令不应打断探路');
 assert.equal(march.send(u,3,0,state),'');
 auto.stop(u,false);step();
 assert.ok(!auto.active(u)&&u.target.x===3);
 assert.equal(auto.start(u),'');
 assert.equal(march.send(u,4,0,state),'');step();
 assert.ok(!auto.active(u)&&u.target.x===4);
 march.stop(u);u.job={kind:'survey'};
 assert.match(auto.start(u),/任务/);
 u.job=null;assert.equal(auto.start(u),'');
 state.units=[];auto.tick();assert.ok(!auto.active(u));
});

test('封闭地块不会向水中发令，全图已知后结束探路且只通知一次',()=>{
 const island=setup(plain((x,z)=>Math.hypot(x,z)<1));
 assert.match(island.auto.start(island.scouts[0]),/无可达/);
 assert.equal(island.scouts[0].target,null);
 let complete=false;
 const {auto,step,scouts:[u],notices,reads}=setup(plain(),()=>complete);
 assert.equal(auto.start(u),'');complete=true;
 for(let i=0;i<100&&auto.active(u);i++)step();
 assert.ok(!auto.active(u)&&!u.autoExplore);
 assert.equal(notices.length,1);assert.match(notices[0],/自动探路结束/);
 const n=reads();
 for(let i=0;i<150;i++)step();
 assert.equal(reads(),n);assert.equal(notices.length,1);
});

test('读档按编号找回勘河人，保留原行军命令，不提前探明目标前方，也不抢手动命令',()=>{
 const {auto,scouts:[u],state}=setup();
 assert.equal(auto.start(u),'');
 const saved=JSON.parse(JSON.stringify(auto.snapshot()));
 const unit=structuredClone(u),newState={...state,units:[unit]};
 const march=createLocalMarch(plain(),()=>.2);
 const seen=[];
 const loaded=createAutoExplore(plain(),newState,{explored:p=>seen.push(p)},march);
 const {target,path,ap}=unit;
 loaded.restore(saved);loaded.tick();
 assert.ok(loaded.active(unit)&&unit.autoExplore&&!loaded.active(u));
 assert.equal(unit.target,target);assert.equal(unit.path,path);assert.equal(unit.ap,ap);
 assert.deepEqual(loaded.snapshot(),saved);assert.deepEqual(seen,[]);
 assert.throws(()=>loaded.restore([{...saved[0],key:9001}]),/探路记录/);
 assert.ok(loaded.active(unit));
 assert.equal(march.send(unit,4,0,newState),'');
 loaded.restore(saved);
 assert.ok(!loaded.active(unit)&&!unit.autoExplore);
 assert.equal(unit.target.x,4);
});

test('勘河人尚在找迷雾边界时可以保存，恢复后从已知区域继续寻找下一段',()=>{
 const land=plain((x,z)=>Math.abs(x)>1||Math.abs(z-3.2)<1);
 const {auto,step,scouts:[u],reads,visible}=setup(land,p=>p.x<=4);
 u.x=-7;
 assert.equal(auto.start(u),'');assert.equal(u.target,null);
 const saved=JSON.parse(JSON.stringify(auto.snapshot())),before=reads();
 auto.stop(u);auto.restore(saved);
 assert.equal(reads(),before);
 assert.ok(u.autoExplore&&auto.active(u));
 for(let i=0;i<30&&!u.target;i++)step();
 assert.ok(u.target&&u.target.x>2&&visible(u.target));
});

test('勘河人预先排除路肩擦过山脊或穿过插值尖峰的短段，不触发全图绕行',()=>{
 const cliff=generateHomeland('渭水'),ledge=point(-99.72898813278952,-38.84742415848053);
 assert.ok(cliff.passable(ledge.x+2.6*80/84,ledge.z));
 assert.ok(!cliff.passable(ledge.x+2.6*80/84,ledge.z-.032));
 // 正东是唯一尚未探明的方向。第二个样例中的山脊恰好落在两个等距采样点之间。
 for(const [land,at] of [[cliff,ledge],[plain(x=>Math.abs(x-2.25)>.001),point(0,0)]]){
  const {auto,scouts:[u],march}=setup(land,p=>p.x<at.x+3.1||Math.abs(p.z-at.z)>.3);
  Object.assign(u,at);
  const send=march.send;
  march.send=(unit,x,z,state)=>{
   assert.ok(x<at.x+2.25||Math.abs(z-at.z)>.1,'不能让行军系统穷举明显不安全的正东路线');
   return send(unit,x,z,state);
  };
  assert.equal(auto.start(u),'');
  assert.ok(u.target&&u.target.x>at.x&&u.target.x<at.x+2.25,'应改选山脊前的可达落点');
 }
});
