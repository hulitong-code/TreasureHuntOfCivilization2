// 河畔的队伍按连续坐标行走。仅在直路被挡时，临时采样附近的可行路径。
const speed=[1.53,1.95,1.18,1.68,1.36];
const cost=.65,epsilon=1e-9;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function route(start,goal,free){
 function clear(a,b){
  const steps=Math.ceil(distance(a,b)/.05);
  for(let i=1;i<steps;i++){
   if(!free(a.x+(b.x-a.x)*i/steps,a.z+(b.z-a.z)*i/steps))return false;
  }
  return true;
 }
 if(clear(start,goal))return [goal];
 const origin={x:start.x,z:start.z,i:0,j:0},queue=[origin],seen=new Set(['0,0']);
 for(const p of queue){
  if(distance(p,goal)<.31&&clear(p,goal)){
   // 从终点回看，跳过能直达的中间点，保留玩家点击的精确位置。
   const path=[goal];
   for(let q=p;q.parent;q=q.parent){
    if(!clear(q.parent,path[0]))path.unshift({x:q.x,z:q.z});
   }
   return path;
  }
  for(let i=p.i-1;i<=p.i+1;i++)for(let j=p.j-1;j<=p.j+1;j++){
   const key=i+','+j;
   if(seen.has(key))continue;
   const x=start.x+i*.18,z=start.z+j*.18;
   if(!free(x,z)){seen.add(key);continue}
   if(!clear(p,{x,z}))continue;
   seen.add(key);queue.push({x,z,i,j,parent:p});
  }
 }
}

export function createLocalMarch({hub,homes,shelters,founder,trail},ground){
 const plans=new WeakMap();
 function stop(unit){
  unit.moving=unit.resting=false;unit.target=null;unit.path=[];
  plans.delete(unit);
 }
 function send(unit,x,z,state){
  const goal={x,z};
  const inside=(x,z)=>x>=-7.85&&x<=.46&&z>=-2.9&&z<=2.48;
  if(!Number.isFinite(x)||!Number.isFinite(z)||!inside(x,z))return '请在西岸聚点附近选择目的地';
  if(!(ground(x,z)>.06))return '河水太深，请选择岸上的目的地';
  if(x< -5.05&&state.trail<1)return '请先派劳作队勘察高地小路';
  const yard=(x,z)=>Math.abs(x-hub.x)<.92&&Math.abs(z-hub.z)<.86;
  const obstacles=[[founder,.36],...homes.map((p,i)=>[i<state.moved?shelters[i]:p,.56])];
  if(yard(x,z)||obstacles.some(([p,r])=>distance(goal,p)<r))return '请选择屋舍和奠基者旁的空地';
  // 民居可能刚移到脚下，允许队伍走出新院落。
  const walls=obstacles.filter(([p,r])=>distance(unit,p)>=r);
  function free(x,z){
   if(!inside(x,z)||yard(x,z)||!(ground(x,z)>.06))return false;
   if(x< -5.05){
    if(state.trail<1)return false;
    if(x> -6.43){
     const i=trail.findIndex(p=>p.x<=x);
     if(i<1)return false;
     const a=trail[i-1],b=trail[i];
     if(Math.abs(z-a.z-(b.z-a.z)*(x-a.x)/(b.x-a.x))>.245)return false;
    }
   }
   return !walls.some(([p,r])=>(x-p.x)**2+(z-p.z)**2<r*r);
  }
  if(!free(x,z))return '山坡陡峭，请沿小路行军';
  const path=route(unit,goal,free);
  if(!path)return '此地没有可通行的路线';
  unit.ap??=5;
  if(distance(unit,goal)<epsilon){stop(unit);return ''}
  unit.target=goal;unit.path=path;
  unit.resting=unit.ap<=epsilon||!!unit.resting&&unit.ap<2;
  unit.moving=!unit.resting;
  plans.set(unit,{state,moved:state.moved});
  return '';
 }
 function tick(unit,dt){
  if(!Number.isFinite(dt)||dt<=0)return;
  unit.ap??=5;unit.resting??=false;
  const plan=plans.get(unit);
  if(plan&&plan.state.moved!==plan.moved){
   const {x,z}=unit.target;
   if(send(unit,x,z,plan.state))stop(unit);
  }
  // 单帧可跨过折点、休整、到达多个阶段，剩下的时间按待命结算。
  const rate=speed[unit.id]??1.5;
  while(dt>0&&unit.target){
   if(unit.resting){
    const wait=Math.min(dt,2-unit.ap);
    unit.ap+=wait;dt-=wait;
    if(unit.ap<2-epsilon)return;
    unit.ap=2;unit.resting=false;unit.moving=true;
   }
   const p=unit.path[0],d=distance(unit,p);
   const step=Math.min(d,rate*dt,unit.ap/cost);
   if(d>0)unit.yaw=Math.atan2(p.x-unit.x,p.z-unit.z);
   dt=Math.max(0,dt-step/rate);
   unit.ap=Math.max(0,unit.ap-step*cost);
   if(step>=d-epsilon){
    unit.x=p.x;unit.z=p.z;unit.path.shift();
    if(!unit.path.length){stop(unit);break}
   }else{
    unit.x+=(p.x-unit.x)*step/d;unit.z+=(p.z-unit.z)*step/d;
   }
   if(unit.ap<=epsilon){unit.ap=0;unit.resting=true;unit.moving=false}
  }
  unit.ap=Math.min(5,unit.ap+dt);
 }
 return {send,tick,stop};
}
