import {buildingScale,doorstep,homeRadius,hallWidth,hallDepth,facilityRadius,featureRadius,villageRadius} from './homeland-dimensions.js';
import {houseDoor as door,houseRadius as radius,roadHalfWidth} from './homeland-march.js';
import {campProps,edge,treeTrunks,treeKey} from './homeland-trees.js';
import {worldPerUnit} from './valley-size.js';

const samples=[[0,0],[0,door],[-doorstep,door],[doorstep,door]];
for(const count of [12,24]){
 const r=radius*count/24;
 for(let i=0;i<count;i++){
  const a=i*2*Math.PI/count;
  samples.push([r*Math.cos(a),r*Math.sin(a)]);
 }
}

// 院落是圆形，入口在南侧。两座院落可以毗邻，但不能封住任一方的门。
function blocked(dx,dz,r){
 return dx*dx+dz*dz<(radius+r)**2||dx*dx+(dz+door)**2<(doorstep+r)**2;
}
function rectangle(site,p,w,d){
 const dx=site.x-p.x,dz=site.z-p.z,c=Math.cos(p.angle||0),s=Math.sin(p.angle||0);
 // 按田垄实际朝向转回局部坐标，量到最近边或角的距离。
 function touches(z,r){
  const u=Math.max(0,Math.abs(dx*c-z*s)-w),v=Math.max(0,Math.abs(dx*s+z*c)-d);
  return u*u+v*v<r*r;
 }
 return touches(dz,radius)||touches(dz+door,doorstep);
}
export function crosses(x,z,path,r){
 if(!path?.length)return false;
 let a=path[0];
 for(const b of path){
  if(x>=Math.min(a.x,b.x)-r&&x<=Math.max(a.x,b.x)+r&&
     z>=Math.min(a.z,b.z)-r&&z<=Math.max(a.z,b.z)+r){
   const u=b.x-a.x,v=b.z-a.z,d=u*u+v*v;
   const t=d?Math.min(1,Math.max(0,((x-a.x)*u+(z-a.z)*v)/d)):0;
   if((x-a.x-u*t)**2+(z-a.z-v*t)**2<r*r)return true;
  }
  a=b;
 }
 return false;
}

// 预览只缓存附近的树干。伐木记录逐次核对，砍完即可选址，无须等镜头重建。
const banks=new WeakMap();
export function touchesTrees(land,{felled},x,z,span,intersects,visit){
 if(!land.scatter)return false;
 if(!banks.has(land))banks.set(land,campProps(land).filter(p=>p.treeKey));
 const occupied=p=>intersects(p)&&!felled?.has(p.treeKey??treeKey(p))&&(!visit||visit(p));
 if(banks.get(land).some(occupied))return true;
 for(let col=Math.floor((x-span)/edge);col*edge<=x+span;col++){
  for(let row=Math.floor((z-span)/edge);row*edge<=z+span;row++){
   if(treeTrunks(land,col*edge,row*edge).some(occupied))return true;
  }
 }
 return false;
}

// 新邑覆盖与旧村同大的院落，校验整个屋基，避免中心在陆地而屋檐落在河上。
export {villageRadius};

// 只收集实际压住工地、门口或从南侧遮挡屋面的树。按树高估计树冠和固定俯视角下
// 的投影，矮树后方不必大片清林。长屋与附房共用的树位只记一次。
export function constructionTrees(land,state,kind,site){
 if(!land.scatter)return [];
 const trees=new Map();
 function court({x,z},r){
  // 最高的树为 2.23，树冠半径与南侧投影之和小于 2.6。
  touchesTrees(land,state,x,z,r+2.6,p=>{
   const dx=p.x-x,dz=p.z-z;
   const v=dz-Math.min(Math.max(dz,0),.72*p.r);
   return dx*dx+v*v<(r+.43*p.r)**2||
    (kind==='house'&&dx*dx+(dz-door)**2<(doorstep+.08)**2);
  },p=>{
   trees.set(treeKey(p),p);
   return false;
  });
 }
 if(kind==='found'){
  court(land.hub,1.2*buildingScale);
  land.homes.forEach((p,i)=>court(p,i===1?.82*buildingScale:homeRadius));
 }else if(kind==='house')court(site,radius);
 else if(kind==='build')court(site,facilityRadius);
 else if(kind==='village')court(site,villageRadius);
 else if(kind==='move')court(site,.82*buildingScale);
 return [...trees.values()];
}

const villageGap=5*worldPerUnit;
const villageSamples=[];
for(const [n,count] of [[0,1],[3,36],[1,12],[2,24]]){
 for(let i=0;i<count;i++){
  const a=Math.PI*2*i/count;
  villageSamples.push([villageRadius*n/3*Math.cos(a),villageRadius*n/3*Math.sin(a)]);
 }
}
export function settlementLotReason(land,state,site,trees,features=land.features){
 const {x,z}=site,{bounds}=land,r=villageRadius;
 const distance=p=>Math.hypot(x-p.x,z-p.z);
 if(bounds&&(x-r<bounds.minX||x+r>bounds.maxX||z-r<bounds.minZ||z+r>bounds.maxZ))return '新址超出地图边界';
 const towns=[state,...state.outposts];
 if(towns.some(t=>distance(t.site)<villageGap))return '请与已有聚点相距至少 5 个坐标单位';
 for(const p of features||[]){
  if(Math.abs(x-p.x)>villageGap||Math.abs(z-p.z)>villageGap)continue;
  if(p.kind==='tribe'||p.kind==='village'){
   if(distance(p)<villageGap)return '请与村落和部落相距至少 5 个坐标单位';
  }else if(distance(p)<r+featureRadius(p,state))return '请避开产地';
 }
 let low=Infinity,high=-Infinity;
 for(const [dx,dz] of villageSamples){
  const u=x+dx,v=z+dz,y=land.ground(u,v);
  if(!(y>=.105)||land.shore?.(u,v)<0)return '请避开水面和浅滩';
  if(y>1.56||land.passable&&!land.passable(u,v,state.trail===1))return '请避开山峰和陡坡';
  low=Math.min(low,y);high=Math.max(high,y);
  if(high-low>.22)return '地势起伏过大，请选择平地';
 }
 if(land.homes.some((p,i)=>i>=state.moved&&distance(p)<r+homeRadius)||land.shelters.some(p=>distance(p)<r+homeRadius))return '请避开屋舍和安置点';
 for(const {site:p} of state.houses){
  if(distance(p)<r+radius||distance({x:p.x,z:p.z+door})<r+doorstep)return '请避开居民屋和工地';
 }
 for(const t of towns){
  if(t.plots.some(p=>distance(p)<r+Math.hypot(p.w,p.d)/2))return '请避开田地';
 }
 if(crosses(x,z,land.trail,r+.14)||state.roads.some(p=>crosses(x,z,p.path,r+roadHalfWidth)))return '请避开道路和施工路线';
 if(state.canals.some(c=>crosses(x,z,c.path,r+.12)))return '请避开沟渠';
 if(trees)trees.push(...constructionTrees(land,state,'village',site));
 return '';
}

// 只在玩家请求推荐时扫描邻近地块。先筛去无效地形，再查迷雾像素和完整行军路径。
export function suggestLot(land,state,unit,known,march){
 const radius=15,features=(land.features||[]).filter(p=>Math.hypot(p.x-unit.x,p.z-unit.z)<radius+villageGap);
 let routes=0;
 for(let i=0;i<640;i++){
  const a=i*2.39996323,r=radius*Math.sqrt((i+1)/640);
  const site={x:unit.x+Math.cos(a)*r,z:unit.z+Math.sin(a)*r};
  if(settlementLotReason(land,state,site,undefined,features)||!known(site))continue;
  if(!march.query(unit,site.x,site.z,state).error)return site;
  if(++routes===4)break;
 }
}

export function lotReason(land,state,site){
 if(!Number.isFinite(site?.x)||!Number.isFinite(site?.z))return '请选择建屋位置';
 const {x,z}=site,{bounds,hub}=land;
 if(bounds&&(x-radius<bounds.minX||x+radius>bounds.maxX||z-radius<bounds.minZ||z+door>bounds.maxZ))
  return '院落或门口超出地图';
 const surveyed=state.trail>=1;
 let lo=Infinity,hi=-Infinity;
 for(const [u,v] of samples){
  const px=x+u,pz=z+v,y=land.ground(px,pz);
  if(!(y>=.105))return '请避开水面和浅滩';
  if(y>1.56)return '请避开山峰';
  if(land.passable&&!land.passable(px,pz,surveyed)){
   if(!surveyed&&land.passable(px,pz,true))return '请先勘察该地';
   return '请选可通行的平地';
  }
  lo=Math.min(lo,y);hi=Math.max(hi,y);
  if(hi-lo>.16)return '地势起伏过大，请选平地';
 }
 if(hub&&rectangle(site,hub,hallWidth,hallDepth))return '请避开聚点';
 for(const town of state.outposts||[]){
  if(blocked(x-town.site.x,z-town.site.z,villageRadius))return '请避开聚点';
  for(const p of town.plots||[])if(rectangle(site,p,p.w/2,p.d/2))return '请避开田地';
 }
 for(const p of state.plots||[])if(rectangle(site,p,p.w/2,p.d/2))return '请避开田地';
 for(const [i,p] of (land.homes||[]).entries()){
  if(i>=(state.moved??0)&&blocked(x-p.x,z-p.z,homeRadius))return '请避开已有住宅';
 }
 for(const p of land.shelters||[])if(blocked(x-p.x,z-p.z,homeRadius))return '请避开住户安置点';
 for(const {site:p} of state.houses||[]){
  const dx=x-p.x,dz=z-p.z;
  if(blocked(dx,dz,radius)||blocked(-dx,-dz,radius))return '此处已有住宅或工地';
 }
 for(const p of land.features||[]){
  // 部族半径表示势力范围，仅寨子本身占地。
  const r=featureRadius(p,state);
  if(blocked(x-p.x,z-p.z,r))return '请避开产地和村寨';
 }
 for(const canal of state.canals||[]){
  if(crosses(x,z,canal.path,radius+.12)||crosses(x,z+door,canal.path,doorstep+.12))return '请避开沟渠';
 }
 if(crosses(x,z,land.trail,radius+.14))return '请避开迁居小路';
 for(const road of state.roads||[]){
  if(crosses(x,z,road.path,radius+roadHalfWidth))return '请避开道路及施工路线';
 }
 return '';
}
