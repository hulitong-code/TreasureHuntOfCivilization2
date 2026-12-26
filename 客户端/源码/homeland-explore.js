import {buildingScale,hallWidth,hallDepth,villageRadius} from './homeland-dimensions.js';
import {houseRadius} from './homeland-march.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const key=p=>Math.round(p.x*2)+','+Math.round(p.z*2);
const circle=Array.from({length:16},(_,i)=>({x:Math.cos(i*Math.PI/8),z:Math.sin(i*Math.PI/8)}));
const near=(a,b,r)=>(a.x-b.x)**2+(a.z-b.z)**2<r*r;
const finished='附近已无可达的迷雾边缘，自动探路结束';

// 勘河人的实际揭雾半径约为 3.15。落点留在已知区域，前方未探索的点仅用于判断收益。
// 探索记录仍只由 exploration.js 在行军时更新。个人行动力、休整、道路与避障沿用行军系统。
export function createAutoExplore(land,state,chart,march,inform=()=>{}){
 const plans=new Map();
 const active=unit=>plans.has(unit);
 const inside=p=>march.inside(p.x,p.z);
 function stop(unit,halt=true){
  if(!plans.delete(unit))return false;
  unit.autoExplore=false;
  if(halt)march.stop(unit);
  return true;
 }

 // 自动探路只挑可安全通过的短段。按行军系统的步长和两侧余量检查坡面，
 // 否则中心线虽通，路肩擦过山脊也会导致一次昂贵的全图绕行搜索。
 function clear(a,b){
  const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
  const hits=(p,r)=>{
   const t=Math.min(1,Math.max(0,((p.x-a.x)*dx+(p.z-a.z)*dz)/(len*len)));
   return (a.x+t*dx-p.x)**2+(a.z+t*dz-p.z)**2<r*r;
  };
  if(state.houses.some(h=>hits(h.site,houseRadius)))return false;
  if(land.homes.some((h,j)=>hits(j<state.moved?land.shelters[j]:h,.6*buildingScale)))return false;
  if(state.outposts?.some(t=>hits(t.site,villageRadius))||state.facilities?.some(f=>hits(f.site,.6*buildingScale)))return false;
  const free=(x,z)=>land.passable(x,z,state.trail===1,true)&&
   !(Math.abs(x-land.hub.x)<hallWidth&&Math.abs(z-land.hub.z)<hallDepth);
  const steps=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))*32),px=.032*dz/len,pz=-.032*dx/len;
  for(let i=1;i<=steps;i++){
   const x=a.x+dx*i/steps,z=a.z+dz*i/steps;
   if(!free(x,z)||!free(x+px,z+pz)||!free(x-px,z-pz))return false;
  }
  // 等步长采样可能正好漏过高度插值线上的尖峰。
  for(let x=(Math.floor(Math.min(a.x,b.x)*4)+1)/4;x<Math.max(a.x,b.x);x+=.25)
   if(!free(x,a.z+(x-a.x)*dz/dx))return false;
  for(let z=(Math.floor(Math.min(a.z,b.z)*4)+1)/4;z<Math.max(a.z,b.z);z+=.25)
   if(!free(a.x+(z-a.z)*dx/dz,z))return false;
  return true;
 }
 function reserved(unit,p){
  for(const other of plans.keys()){
   if(other!==unit&&near(other.target||other,p,2.7))return true;
  }
  return false;
 }

 // 优先探明出发地周边的一片雾区。兼顾前进方向，避免一路直奔地图边界或来回折返。
 function nearby(unit,plan){
  const tips=circle.map(d=>{
   const p={x:unit.x+4.8*d.x,z:unit.z+4.8*d.z};
   return inside(p)&&!chart.explored(p)?p:null;
  });
  const choices=[];
  for(let i=0;i<circle.length;i++){
   if(!tips[i])continue;
   const d=circle[i],p={x:unit.x+2.6*d.x,z:unit.z+2.6*d.z};
   if(plan.visited.has(key(p))||!chart.explored(p))continue;
   const width=Number(!!tips[(i+1)%16])+Number(!!tips[(i+15)%16]);
   const score=width*1.25+d.x*plan.heading.x+d.z*plan.heading.z
    -.54*distance(p,plan.from)-(reserved(unit,p)?8:0);
   choices.push({p,score,tip:tips[i]});
  }
  return choices.sort((a,b)=>b.score-a.score);
 }

 // 周边已经探明时才沿已知通路向外搜索。每批限制读雾次数，保留队列以便跨帧继续。
 // 相邻采样点的斜距小于视野半径，抵达边缘就能揭开下一段。采样点不约束实际行军路径。
 function* frontier(unit,plan){
  const step=1.6,queue=[{x:unit.x,z:unit.z,i:0,j:0}],seen=new Set(['0,0']);
  let reads=0;
  for(let n=0;n<queue.length;n++){
   const a=queue[n];
   for(let i=a.i-1;i<=a.i+1;i++)for(let j=a.j-1;j<=a.j+1;j++){
    const id=i+','+j;
    if(seen.has(id))continue;
    const b={x:unit.x+i*step,z:unit.z+j*step,i,j};
    if(!inside(b))continue;
    if(++reads>80){reads=1;yield null}
    if(!chart.explored(b)){
     // 同一片雾可能沿不同岸线接近，不把未知点本身当成已走过的地面。
     if(n&&!plan.visited.has(key(a))&&!reserved(unit,a))yield {p:a,tip:b};
    }else if(clear(a,b)){
     seen.add(id);queue.push(b);
    }
   }
  }
 }
 function headFor(unit,plan,{p,tip}){
  plan.visited.add(key(p));
  const error=march.send(unit,p.x,p.z,state);
  if(error||!unit.target)return false;
  const d=distance(unit,p);
  plan.heading={x:(p.x-unit.x)/d,z:(p.z-unit.z)/d};
  plan.goal=p;plan.tip=tip;plan.search=null;
  return true;
 }
 function next(unit,plan){
  if(!plan.search){
   for(const point of nearby(unit,plan))if(clear(unit,point.p)&&headFor(unit,plan,point))return '';
   plan.search=frontier(unit,plan);
  }
  for(let i=0;i<2;i++){
   const {value,done}=plan.search.next();
   if(done)return finished;
   if(!value)break;
   if(headFor(unit,plan,value))return '';
  }
  plan.retryAt=state.time+.08;
  return '';
 }
 function start(unit){
  if(!unit||unit.id!==1||!state.units.includes(unit))return '请先选中勘河人';
  if(unit.job)return '请等勘河人完成当前任务';
  if(active(unit))return '';
  const angle=(1+Math.floor((unit.key??1)/1000)+2*(unit.origin??0))*2.4;
  const plan={from:{x:unit.x,z:unit.z},heading:{x:Math.cos(angle),z:Math.sin(angle)},
   visited:new Set([key(unit)]),misses:0};
  const error=next(unit,plan);
  if(error)return error;
  if(!plan.goal&&unit.target)march.stop(unit);
  plans.set(unit,plan);unit.autoExplore=true;
  return '';
 }
 function tick(){
  for(const [unit,plan] of plans){
   if(!state.units.includes(unit)||unit.job){
    stop(unit,false);continue;
   }
   if(unit.target){
    // 行军系统可能因新宅院重算同一终点。不同的终点则是手动接管，保留新命令。
    if(!plan.goal||distance(unit.target,plan.goal)>.001)stop(unit,false);
    continue;
   }
   if(state.time<plan.retryAt)continue;
   if(plan.goal){
    plan.misses=chart.explored(plan.tip)?0:plan.misses+1;
    plan.goal=null;
   }
   const error=plan.misses>=4?finished:next(unit,plan);
   if(error){stop(unit);inform('勘河人 · '+error,3)}
  }
 }
 const point=p=>p?{x:p.x,z:p.z}:null;
 function snapshot(){
  return Array.from(plans,([unit,plan])=>({
   key:unit.key,from:point(plan.from),heading:point(plan.heading),
   visited:[...plan.visited],misses:plan.misses,retryAt:plan.retryAt??0,
   goal:point(plan.goal),tip:plan.goal?point(plan.tip):null
  }));
 }
 function restore(data){
  if(!Array.isArray(data)||data.length>state.units.length)throw Error('自动探路记录无效');
  const scouts=new Map(state.units.filter(u=>u.id===1).map(u=>[u.key,u]));
  const pending=new Map();
  const valid=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
  for(const row of data){
   const u=scouts.get(row?.key);
   if(!u||pending.has(u)||!valid(row.from)||!inside(row.from)||!valid(row.heading)||
      !Number.isInteger(row.misses)||row.misses<0||row.misses>=4||!Number.isFinite(row.retryAt)||
      !Array.isArray(row.visited)||row.visited.some(k=>typeof k!=='string'||!/^[-]?\d+,[-]?\d+$/.test(k))||
      row.goal!==null&&(!valid(row.goal)||!inside(row.goal)||!valid(row.tip)||!inside(row.tip)))
    throw Error('自动探路记录无效');
   // 有手动命令时由行军系统接管，恢复探路本身不重发指令、不揭开目标处的雾。
   if(u.job||u.target&&(!row.goal||distance(row.goal,u.target)>.001))continue;
   const plan={from:point(row.from),heading:point(row.heading),goal:point(row.goal),tip:point(row.tip),
    visited:new Set(row.visited),misses:row.misses,retryAt:row.retryAt};
   // 尚在分帧搜索时，从已知区域重建迭代器。已经尝试的落点仍在 visited 中。
   if(!plan.goal)plan.search=frontier(u,plan);
   pending.set(u,plan);
  }
  plans.clear();
  for(const unit of scouts.values())unit.autoExplore=pending.has(unit);
  for(const [u,plan] of pending)plans.set(u,plan);
 }
 return {start,stop,active,tick,snapshot,restore};
}
