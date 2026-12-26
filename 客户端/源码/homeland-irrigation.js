import {homeRadius,hallWidth,hallDepth,doorstep,featureRadius} from './homeland-dimensions.js';
import {crosses,touchesTrees,villageRadius} from './homeland-lots.js';
import {houseDoor,houseRadius,roadHalfWidth} from './homeland-march.js';

const valid=p=>Number.isFinite(p?.x)&&Number.isFinite(p?.z);
const width=1.1,depth=.8,reach=2,lip=.12;
export const newField=({x,z})=>({x,z,w:width,d:depth,angle:0,custom:true});

// 仅以按下处为第一块田的中心，地图本身不吸附。田间留 .06，略宽于占地检查的 .04。
const strideX=width+.06,strideZ=depth+.06,maxSide=12;
export function fieldArea(start,end=start){
 if(!valid(start)||!valid(end))return {cols:0,rows:0,sites:[],clipped:false};
 const dx=end.x-start.x,dz=end.z-start.z;
 const count=(delta,stride)=>1+Math.round(Math.abs(delta)/stride+1e-9);
 const across=count(dx,strideX),down=count(dz,strideZ);
 const cols=Math.min(across,maxSide),rows=Math.min(down,maxSide);
 const horizontal=cols>=rows,run=horizontal?cols:rows,sites=[];
 // 沿长边往返，换行时从相邻田块继续，避免每行都走回起点。
 for(let i=0;i<cols*rows;i++){
  const lane=Math.floor(i/run),step=i%run;
  const offset=lane%2?run-1-step:step;
  const col=horizontal?offset:lane,row=horizontal?lane:offset;
  sites.push({x:start.x+Math.sign(dx)*col*strideX,z:start.z+Math.sign(dz)*row*strideZ});
 }
 return {cols,rows,sites,clipped:across>cols||down>rows};
}

// 各邑逐块判断到已通水沟渠的距离，邻接多条沟只计一次。
export function irrigated(state,town,plot){
 const near=path=>crosses(plot.x,plot.z,path,reach+1e-9);
 return state.canals.some(c=>c.origin===town.index&&c.progress===1&&near(c.path));
}
export function harvest(state,town){
 let fields=0,watered=0;
 for(let i=0;i<town.fields.length;i++)if(town.fields[i]===1){
  fields++;
  if(irrigated(state,town,town.plots[i]))watered++;
 }
 return {fields,watered};
}

// 将水头吸附在既有渠线上。取水口可以接在直沟中段，不要求点中端点。
function nearest(start,path){
 let best=.36**2,point;
 for(let i=1;i<path.length;i++){
  const a=path[i-1],dx=path[i].x-a.x,dz=path[i].z-a.z;
  const t=Math.max(0,Math.min(1,((start.x-a.x)*dx+(start.z-a.z)*dz)/(dx*dx+dz*dz||1)));
  const x=a.x+dx*t,z=a.z+dz*t,d=(start.x-x)**2+(start.z-z)**2;
  if(d<=best){best=d;point={x,z}}
 }
 return point;
}

// 田垄为不旋转的矩形。沿边和中心检查，避免用外接圆误挡紧邻渠道的田地。
function nearPlot(p,path,r){
 for(const x of [p.x-p.w/2,p.x,p.x+p.w/2])for(const z of [p.z-p.d/2,p.z,p.z+p.d/2]){
  if(crosses(x,z,path,r+.05))return true;
 }
 return false;
}
export function roadConflict(state,path){
 if(state.outposts.some(t=>t.site.custom&&crosses(t.site.x,t.site.z,path,villageRadius)))return '请避开聚点院落';
 for(const t of [state,...state.outposts]){
  for(const p of t.plots)if(nearPlot(p,path,roadHalfWidth))return '请避开已选田地';
 }
 for(const c of state.canals){
  if(c.path.some(p=>crosses(p.x,p.z,path,roadHalfWidth+lip)))return '请避开沟渠';
 }
 return '';
}

export function createIrrigation(land,state,towns,explored=()=>true){
 const {town,rangeError}=towns;
 const watered=(p,origin=0)=>!!(valid(p)&&town(origin)&&irrigated(state,town(origin),p));
 function source(start,origin){
  for(const c of state.canals){
   if(c.origin!==origin||c.progress!==1)continue;
   const inlet=nearest(start,c.path);
   if(inlet)return {inlet,channel:c};
  }
  const {x,z}=start,d=land.shore?.(x,z);
  if(!(d>=0&&d<=.82))return;
  // 按岸距的梯度将渠首延伸到浅水边，劳作队仍从选定的陆地起点开挖。
  const dx=land.shore(x-.05,z)-land.shore(x+.05,z),dz=land.shore(x,z-.05)-land.shore(x,z+.05);
  const k=(d+.1)/(Math.hypot(dx,dz)||1);
  return {inlet:{x:x+dx*k,z:z+dz*k}};
 }
 function terrain(x,z){
  const y=land.ground(x,z);
  if(!(y>=.105)||land.shore?.(x,z)<0)return '请避开水面和浅滩';
  if(y>1.56||land.passable&&!land.passable(x,z,state.trail===1))return '请避开山峰和陡坡';
  return '';
 }
 function occupied(p,features){
  const {x,z}=p,w=p.w/2,d=p.d/2;
  const hits=(q,r)=>Math.max(0,Math.abs(q.x-x)-w)**2+Math.max(0,Math.abs(q.z-z)-d)**2<r*r;
  if(Math.abs(x-land.hub.x)<hallWidth+w&&Math.abs(z-land.hub.z)<hallDepth+d)return '请避开聚点';
  if(state.outposts.some(t=>t.site.custom&&hits(t.site,villageRadius)))return '请避开聚点';
  if(land.homes.some((q,i)=>i>=state.moved&&hits(q,homeRadius))||land.shelters.some(q=>hits(q,homeRadius)))return '请避开屋舍';
  for(const {site} of state.houses){
   if(hits(site,houseRadius)||hits({x:site.x,z:site.z+houseDoor},doorstep))return '请避开居民屋和工地';
  }
  for(const t of [state,...state.outposts])for(const q of t.plots){
   const c=Math.abs(Math.cos(q.angle||0)),s=Math.abs(Math.sin(q.angle||0));
   if(Math.abs(x-q.x)<w+(q.w*c+q.d*s)/2+.04&&Math.abs(z-q.z)<d+(q.w*s+q.d*c)/2+.04)return '请避开已有田地';
  }
  if(features.some(q=>hits(q,featureRadius(q,state))))return '请避开产地和村寨';
  if(nearPlot(p,land.trail,.14)||state.roads.some(r=>nearPlot(p,r.path,roadHalfWidth)))return '请避开道路和施工路线';
  if(touchesTrees(land,state,x,z,w+.09,q=>hits(q,.08)))return '此处有树，请另选空地';
  return '';
 }
 function fieldReason(site,origin=0){
  if(!state.founded||!town(origin))return '请先建立聚点';
  if(!valid(site))return '请选择开田位置';
  const error=rangeError(site,origin);
  if(error)return error;
  if(!explored(site))return '请先派队伍探索此处';
  const p=newField(site);
  let low=Infinity,high=-Infinity;
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   const x=p.x+i*width/4,z=p.z+j*depth/4;
   const blocked=terrain(x,z);
   if(blocked)return blocked;
   const y=land.ground(x,z);
   low=Math.min(low,y);high=Math.max(high,y);
  }
  if(high-low>.16)return '地势起伏过大，请选平地';
  if(!(land.shore?.(p.x,p.z)<=reach)&&!watered(p,origin))return '请在河岸或已通水的沟渠旁开田';
  if(state.canals.some(c=>nearPlot(p,c.path,lip)))return '请避开沟渠';
  return occupied(p,land.features||[]);
 }
 // 同一路线用于鼠标预览、占地和施工。每段独立采样，折点及累计里程准确保留。
 function planCanal(first,second,origin=0){
  const list=Array.isArray(first);
  const points=list?first:second==null?[first]:[first,second];
  if(list)origin=second??0;
  if(!state.founded||!town(origin))return {error:'请先建立聚点'};
  if(!points.length)return {error:'请先选择沟渠取水口'};
  const path=[];
  let length=0;
  for(const p of points){
   if(!valid(p))return {error:'请选择有效沟渠位置'};
   const error=rangeError(p,origin);
   if(error)return {error};
   const a=path.at(-1);
   if(!a){path.push({x:p.x,z:p.z,length});continue}
   const dx=p.x-a.x,dz=p.z-a.z,d=Math.hypot(dx,dz);
   if(d<.4-1e-9)return {error:'相邻沟点至少相距 0.4'};
   if(length+d>12+1e-9)return {error:'单次疏沟最长 12，通水后可继续延伸'};
   const steps=Math.ceil(d/.12);
   for(let j=1;j<=steps;j++){
    const t=j/steps;
    path.push({x:a.x+t*dx,z:a.z+t*dz,length:length+t*d});
   }
   length+=d;
  }
  if(!path.every(p=>explored(p)))return {error:'请先派队伍探索沟渠沿线'};
  const start=path[0],goal=path.at(-1),inland=terrain(start.x,start.z);
  if(inland)return {error:inland};
  const water=source(start,origin);
  if(!water)return {error:'请从河岸或已通水的沟渠引水'};
  const near=length+2,base=land.ground(start.x,start.z);
  const features=(land.features||[]).filter(q=>Math.abs(q.x-start.x)<near&&Math.abs(q.z-start.z)<near);
  for(let i=0;i<path.length;i++){
   const p=path[i],{x,z}=p;
   const blocked=terrain(x,z)||occupied({x,z,w:lip*2,d:lip*2},features);
   if(blocked)return {error:blocked};
   if(Math.abs(land.ground(x,z)-base)>.28)return {error:'沿线高差过大，请另选平缓地势'};
   for(const c of state.canals){
    // 接支沟时允许渠首短暂相连，末端仍须离开原沟。
    if(c===water.channel&&p.length<.55&&(!length||p!==goal))continue;
    if(crosses(x,z,c.path,2*lip))return {error:'请避开已有沟渠和在建工程'};
   }
   // 毗邻的断面本应相连，排除后再查回折重挖和交叉。
   for(let j=0;j<i&&path[j].length<p.length-.36;j++){
    if((x-path[j].x)**2+(z-path[j].z)**2<.25**2)return {error:'请避免沟渠交叉或折返重挖'};
   }
  }
  return {error:'',path,length,inlet:water.inlet,goal};
 }
 return {fieldReason,watered,planCanal,canalReason:(...args)=>planCanal(...args).error};
}
