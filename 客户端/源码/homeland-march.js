// 河畔的队伍按连续坐标行走。仅在直路被挡时，临时采样附近的可行路径。
const speed=[1.53,1.95,1.18,1.68,1.36];
const cost=.65,epsilon=1e-9;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const roadHalfWidth=.19;

// 以当前行军线为横轴。每段土路占据一条矩形带和两个圆头。
// 求出它们与行军线的交段，合并重叠道路，避免交叉路口重复加成。
function roadSpans(start,end,d,roads){
 const spans=[],r=roadHalfWidth,tx=(end.x-start.x)/d,tz=(end.z-start.z)/d;
 function add(lo,hi){
  lo=Math.max(0,lo);hi=Math.min(d,hi);
  if(hi>lo+epsilon)spans.push({enter:d-lo,exit:d-hi});
 }
 for(const road of roads){
  if(!(road.progress>=1))continue;
  let a;
  for(const p of road.path){
   const x=(p.x-start.x)*tx+(p.z-start.z)*tz,z=(p.z-start.z)*tx-(p.x-start.x)*tz;
   if(Math.abs(z)<r){
    const half=Math.sqrt(r*r-z*z);
    add(x-half,x+half);
   }
   if(a&&Math.min(z,a.z)<=r&&Math.max(z,a.z)>=-r){
    const dx=x-a.x,dz=z-a.z,len=Math.hypot(dx,dz);
    // 分别将路段的纵向与横向边界投影到行军线上。
    let lo=0,hi=d;
    function clip(axis,near,far){
     if(Math.abs(axis)<epsilon)return near<=0&&far>=0;
     const u=near/axis,v=far/axis;
     lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
     return lo<hi;
    }
    const dot=a.x*dx+a.z*dz,cross=a.x*dz-a.z*dx;
    if(len>epsilon&&clip(dx,dot,dot+len*len)&&clip(dz,cross-r*len,cross+r*len))add(lo,hi);
   }
   a={x,z};
  }
 }
 // 用到下个折点的剩余距离表示，逐帧推进时只需从数组末尾取下一处边界。
 const merged=[];
 for(const s of spans.sort((a,b)=>a.exit-b.exit)){
  const prev=merged.at(-1);
  if(prev&&s.exit<=prev.enter+epsilon)prev.enter=Math.max(prev.enter,s.enter);
  else merged.push(s);
 }
 return merged;
}

// 直路受阻才用 A* 找绕路点。大图与地标可达性检查共用 0.5 间距，
// 旧河畔关卡的山口更窄。起终点、消耗和行军位置始终使用连续坐标。
function createRoute({minX,maxX,minZ,maxZ},step){
 const r=.032,cols=Math.ceil((maxX-minX)/step)+1,rows=Math.ceil((maxZ-minZ)/step)+1;
 const dist=new Float64Array(cols*rows),parent=new Int32Array(dist.length);
 const visited=new Uint8Array(dist.length);
 const point=i=>({x:minX+(i%cols)*step,z:minZ+Math.floor(i/cols)*step});
 return function route(start,goal,free,strict=false){
  // 每个转折点和路线两侧都留余量，避免切入水岸、院墙或山口。
  // 允许沿边界走，只夹紧两侧探测点；真实目标始终独立检查越界。
  const side=(x,z)=>free(Math.min(maxX,Math.max(minX,x)),Math.min(maxZ,Math.max(minZ,z)));
  const room=({x,z})=>free(x,z)&&side(x-r,z)&&side(x+r,z)&&side(x,z-r)&&side(x,z+r);
  function clear(a,b,density=32){
   const dx=b.x-a.x,dz=b.z-a.z;
   const steps=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz))*density);
   if(steps<=1)return true;
   const d=Math.hypot(dx,dz),px=r*dz/d,pz=-r*dx/d;
   for(let i=1;i<steps;i++){
    const x=a.x+dx*i/steps,z=a.z+dz*i/steps;
    if(!free(x,z)||!side(x+px,z+pz)||!side(x-px,z-pz))return false;
   }
   return true;
  }
  if(clear(start,goal))return [goal];
  // 只保留必要的转折。倍增试探直达段，避免远行时逐点重复检查整段路。
  function shorten(i){
   const chain=[goal],path=[start];
   for(;i!==-1;i=parent[i])chain.push(point(i));
   chain.push(start);
   for(let a=chain.length-1;a>0;){
    let b=a-1;
    for(let span=2;b>0;span*=2){
     const j=Math.max(0,a-span);
     if(!clear(chain[a],chain[j]))break;
     b=j;
    }
    // 捷径已经精查。保留的相邻边也必须复查，若碰到细窄障碍，重新精查寻路。
    if(!strict&&b===a-1&&!clear(chain[a],chain[b]))return route(start,goal,free,true);
    if(path.length>1&&clear(path.at(-2),chain[b]))path.pop();
    path.push(chain[b]);a=b;
   }
   return path.slice(1);
  }
  const heap=[];
  dist.fill(Infinity);visited.fill(0);
  function offer(col,row,prev,from,length){
   if(col<0||row<0||col>=cols||row>=rows)return;
   const i=row*cols+col;
   if(visited[i]||dist[i]<=length+epsilon)return;
   const p=point(i);
   if(dist[i]===Infinity&&!room(p)){visited[i]=1;return}
   if(!clear(from,p,strict?32:8))return;
   dist[i]=length;parent[i]=prev;
   // 稍偏向目标，减少沿河搜索时向远离目标一侧的扩展。
   const item={i,score:length+1.12*distance(p,goal)};
   let j=heap.length;
   while(j>0){
    const k=(j-1)>>1;
    if(heap[k].score<=item.score)break;
    heap[j]=heap[k];j=k;
   }
   heap[j]=item;
  }
  const col=Math.round((start.x-minX)/step),row=Math.round((start.z-minZ)/step);
  for(let j=row-1;j<=row+1;j++)for(let i=col-1;i<=col+1;i++){
   offer(i,j,-1,start,Math.hypot(minX+i*step-start.x,minZ+j*step-start.z));
  }
  while(heap.length){
   const {i}=heap[0],last=heap.pop();
   if(heap.length){
    let j=0;
    while(2*j+1<heap.length){
     let k=2*j+1;
     if(k+1<heap.length&&heap[k+1].score<heap[k].score)k++;
     if(last.score<=heap[k].score)break;
     heap[j]=heap[k];j=k;
    }
    heap[j]=last;
   }
   if(visited[i])continue;
   visited[i]=1;
   const p=point(i);
   if(distance(p,goal)<step*1.8&&clear(p,goal))return shorten(i);
   for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){
    offer(i%cols+di,Math.floor(i/cols)+dj,i,p,dist[i]+step*(di&&dj?Math.SQRT2:1));
   }
  }
 };
}

export function createLocalMarch({hub,homes,shelters,founder,trail,bounds,passable},ground){
 const plans=new WeakMap();
 const limits=bounds??{minX:-7.85,maxX:.46,minZ:-2.9,maxZ:2.48};
 const route=createRoute(limits,bounds ? .5 : .25);
 const inside=(x,z)=>x>=limits.minX&&x<=limits.maxX&&z>=limits.minZ&&z<=limits.maxZ;
 const yard=(x,z)=>Math.abs(x-hub.x)<.92&&Math.abs(z-hub.z)<.86;
 // 固定河畔关卡沿用原山路；随机大地图提供自己的水岸、浅滩与山口判定。
 const terrain=passable??((x,z,surveyed,scout)=>{
  if(!(ground(x,z)>.06))return false;
  if(scout||x>=-5.05)return true;
  if(!surveyed)return false;
  if(x<=-6.43)return true;
  const i=trail.findIndex(p=>p.x<=x);
  if(i<1)return false;
  const a=trail[i-1],b=trail[i];
  return Math.abs(z-a.z-(b.z-a.z)*(x-a.x)/(b.x-a.x))<=.245;
 });
 function stop(unit){
  unit.moving=unit.resting=false;unit.target=null;unit.path=[];
  plans.delete(unit);
 }
 function send(unit,x,z,state){
  const goal={x,z},surveyed=state.trail>=1,scout=unit.id===1;
  if(!Number.isFinite(x)||!Number.isFinite(z)||!inside(x,z))return '已到地图边界，请在界内行军';
  if(!terrain(x,z,surveyed,scout)){
   if(!surveyed&&terrain(x,z,true))return '请先派劳作队勘察高地小路';
   if(!(ground(x,z)>.06))return '此处水深，请从浅滩渡河';
   return scout?'高峰无法攀登，请绕行':'山坡陡峭，请沿山口或小路行军';
  }
  const obstacles=homes.map((p,i)=>[i<state.moved?shelters[i]:p,.56]);
  if(!state.founded)obstacles.push([founder,.36]);
  if(yard(x,z)||obstacles.some(([p,r])=>distance(goal,p)<r)){
   return state.founded?'请选择屋舍或聚点旁的空地':'请选择屋舍和奠基者旁的空地';
  }
  // 民居可能刚移到脚下，允许队伍走出新院落。
  const walls=obstacles.filter(([p,r])=>distance(unit,p)>=r);
  function free(x,z){
   if(!inside(x,z)||yard(x,z)||!terrain(x,z,surveyed,scout))return false;
   for(const [p,r] of walls)if((x-p.x)**2+(z-p.z)**2<r*r)return false;
   return true;
  }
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
  let plan=plans.get(unit);
  if(plan&&plan.state.moved!==plan.moved){
   const {x,z}=unit.target;
   if(send(unit,x,z,plan.state))stop(unit);
   plan=plans.get(unit);
  }
  // 单帧可跨过折点、休整、到达多个阶段，剩下的时间按待命结算。
  const roads=plan?.state.roads;
  let completed=0;
  if(roads)for(const road of roads)if(road.progress>=1)completed++;
  while(dt>0&&unit.target){
   if(unit.resting){
    const wait=Math.min(dt,2-unit.ap);
    unit.ap+=wait;dt-=wait;
    if(unit.ap<2-epsilon)return;
    unit.ap=2;unit.resting=false;unit.moving=true;
   }
   const p=unit.path[0],d=distance(unit,p);
   let limit=d,onRoad=false;
   if(completed&&d>epsilon){
    // 只有换到下一段或新路竣工时，才重算这一段的进出位置。
    if(plan.leg!==p||plan.completed!==completed){
     plan.leg=p;plan.completed=completed;
     plan.spans=roadSpans(unit,p,d,roads);
    }
    while(plan.spans.length&&d<=plan.spans.at(-1).exit+epsilon)plan.spans.pop();
    const span=plan.spans.at(-1);
    if(span){
     onRoad=d<=span.enter+epsilon;
     limit=d-(onRoad?span.exit:span.enter);
    }
   }
   const rate=(speed[unit.id]??1.5)*(onRoad ? 1.5 : 1),price=cost*(onRoad ? .75 : 1);
   const step=Math.min(limit,rate*dt,unit.ap/price);
   if(d>0)unit.yaw=Math.atan2(p.x-unit.x,p.z-unit.z);
   dt=Math.max(0,dt-step/rate);
   unit.ap=Math.max(0,unit.ap-step*price);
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
