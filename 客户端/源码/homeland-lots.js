import {houseDoor as door,houseRadius as radius,roadHalfWidth} from './homeland-march.js';
import {campProps,edge,scatterPatch,treeKey} from './homeland-trees.js';

const doorstep=.14,trunk=.08;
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
const groves=new WeakMap();
function wooded(land,{felled},x,z){
 if(!land.scatter)return false;
 let data=groves.get(land);
 if(!data){
  data={banks:campProps(land).filter(p=>p.treeKey),patches:new Map()};
  groves.set(land,data);
 }
 const occupied=p=>blocked(x-p.x,z-p.z,trunk)&&!felled?.has(p.treeKey??treeKey(p));
 if(data.banks.some(occupied))return true;
 const {patches}=data,span=radius+trunk;
 for(let col=Math.floor((x-span)/edge);col*edge<=x+span;col++){
  for(let row=Math.floor((z-span)/edge);row*edge<=z+door+doorstep+trunk;row++){
   const key=col+'_'+row;
   let trees=patches.get(key);
   if(!trees){
    const {plants,props}=scatterPatch(land,col*edge,row*edge);
    trees=plants.concat(props.filter(p=>p.treeKey));
    patches.set(key,trees);
    if(patches.size>16)patches.delete(patches.keys().next().value);
   }
   if(trees.some(occupied))return true;
  }
 }
 return false;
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
   if(!surveyed&&land.passable(px,pz,true))return '请先勘察高地小路';
   return '请选可通行的平地';
  }
  lo=Math.min(lo,y);hi=Math.max(hi,y);
  if(hi-lo>.16)return '地势起伏过大，请选平地';
 }
 if(hub&&rectangle(site,hub,.92,.86))return '请避开聚点';
 for(const town of state.outposts||[]){
  if(blocked(x-town.site.x,z-town.site.z,1.35))return '请避开聚点';
  for(const p of town.plots||[])if(rectangle(site,p,p.w/2,p.d/2))return '请避开田地';
 }
 for(const p of land.plots||[])if(rectangle(site,p,p.w/2,p.d/2))return '请避开田地';
 for(const [i,p] of (land.homes||[]).entries()){
  if(i>=(state.moved??0)&&blocked(x-p.x,z-p.z,.71))return '请避开已有住宅';
 }
 for(const p of land.shelters||[])if(blocked(x-p.x,z-p.z,.71))return '请避开高地安置点';
 for(const {site:p} of state.houses||[]){
  const dx=x-p.x,dz=z-p.z;
  if(blocked(dx,dz,radius)||blocked(-dx,-dz,radius))return '此处已有住宅或工地';
 }
 for(const p of land.features||[]){
  // 部族半径表示势力范围，仅寨子本身占地。
  const r=p.kind==='tribe'?1.35:p.r??1.45;
  if(blocked(x-p.x,z-p.z,r))return '请避开产地和村寨';
 }
 if(crosses(x,z,land.ditch,radius+.12)||crosses(x,z+door,land.ditch,doorstep+.12))return '请避开沟渠';
 if(crosses(x,z,land.trail,radius+.14))return '请避开高地小路';
 for(const road of state.roads||[]){
  if(crosses(x,z,road.path,radius+roadHalfWidth))return '请避开道路及施工路线';
 }
 if(wooded(land,state,x,z))return '此处有树，请另选空地';
 return '';
}
