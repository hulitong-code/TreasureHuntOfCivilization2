import {hallWidth,hallDepth,hallDoor,villageDoor,villageRadius} from './homeland-dimensions.js';
import {houseDoor,houseRadius,roadHalfWidth,roadSpans} from './homeland-march.js';

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
const minLength=.45,epsilon=1e-8;

// 已经选下的折点、施工中和已完工的道路都能接路。点击聚点内侧时把终点放在门前。
function snap(start,goal,state,roads,sites){
 let closest=Infinity,anchor;
 function consider(p,radius){
  if(!valid(p))return;
  const d=distance(goal,p);
  if(d>radius||d>=closest)return;
  if(distance(start,p)<minLength-epsilon&&distance(start,goal)>=minLength)return;
  closest=d;anchor=p;
 }
 for(const town of [state,...(state.outposts||[])]){
  const p=town.site;
  if(!p||town===state&&!state.founded)continue;
  const gate={x:p.x,z:p.z+(town===state?hallDoor:villageDoor)};
  if(town===state?Math.abs(goal.x-p.x)<hallWidth&&Math.abs(goal.z-p.z)<hallDepth:distance(goal,p)<villageRadius)return gate;
  consider(gate,.45);
 }
 for(const {site} of state.houses||[]){
  const gate={x:site.x,z:site.z+houseDoor};
  if(distance(goal,site)<houseRadius)return gate;
  consider(gate,.45);
 }
 for(const road of roads){
  consider(road.path[0],.36);
  consider(road.path.at(-1),.36);
 }
 for(const site of sites)consider(site,.45);
 return anchor;
}

function covered(path,roads){
 // 分段检查整条新路线。只重合一部分时允许接路，完整落在已有路带内时才拦截。
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],d=distance(a,b);
  if(d<epsilon)continue;
  const spans=roadSpans(a,b,d,roads,true);
  if(spans.length!==1||spans[0].exit>epsilon||spans[0].enter<d-epsilon)return false;
 }
 return true;
}

// 规划只读世界状态。每一段都从精确的当前位置出发，保持单位原有任务、行动点和行军目标。
export function planRoad(worker,goal,march,state,options={}){
 if(!valid(worker)||!valid(goal)||!march)return {error:'请点选道路终点'};
 if(!march.inside(goal.x,goal.z))return {error:'已到地图边界，请在界内选终点'};
 const existing=state.roads||[];
 const roads=options.pending?.length?[...existing,...options.pending]:existing;
 const anchor=snap(worker,goal,state,roads,options.sites||[]);
 const {x,z}=anchor||goal;
 const start={x:worker.x,z:worker.z,length:0},end={x,z};
 const duplicate={error:'此处已有道路，请选新的路段'};
 const result=march.query(start,x,z,state,roadHalfWidth);
 if(result.error)return {error:result.error};
 const path=[start];
 let length=0;
 for(const p of result.path){
  const d=distance(path.at(-1),p);
  if(d<epsilon)continue;
  length+=d;
  path.push({x:p.x,z:p.z,length});
 }
 if(length<minLength-epsilon)return {error:'道路太短，请选更远的位置'};
 if(roads.length&&covered(path,roads))return duplicate;
 // 反向绕障可能选到不同的折点。只在端点对调时复查原方向，避免误拦绕路后的新捷径。
 if(roads.some(road=>distance(road.path[0],end)<=roadHalfWidth&&distance(road.path.at(-1),start)<=roadHalfWidth)){
  const reverse=march.query(end,start.x,start.z,state,roadHalfWidth);
  if(!reverse.error&&covered([end,...reverse.path],roads))return duplicate;
 }
 return {error:'',path,length,goal:end,snapped:!!anchor};
}
