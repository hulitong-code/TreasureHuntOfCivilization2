import {cropAge,harvestCorner,maturity} from './homeland-crops.js';
import {buildingScale} from './homeland-dimensions.js';

// 已完工的宅院、工场和水田才登记近景。地块对象作为键，取消、换址、重开都不会串用模型。
export function createDetails(region,ground){
 const objects=region.userData.objects,placed=new Map(),bundles=new Set();
 let frame=0,changed=false;
 function add(key,id,offsetX,offsetZ,r,angle=0,lift=r<.5?-.004:-.012,base=key.path?.[0]??key){
  let p=placed.get(key);
  if(!p){
   const c=Math.cos(angle),s=Math.sin(angle);
   const x=base.x+offsetX*c+offsetZ*s,z=base.z+offsetZ*c-offsetX*s;
   p={x,z,y:ground(x,z)+lift,angle,r,id,value:1,webOnly:true};
   objects.push(p);placed.set(key,p);changed=true;
  }
  p.frame=frame;
 }
 function building(key,id,u,v,r,angle,lift=-.012,base){
  add(key,id,u*buildingScale,v*buildingScale,r*buildingScale,angle,lift*buildingScale,base);
 }
 function update(state){
  frame++;changed=false;
  for(const job of state.houses){
   const {site,progress}=job;
   if(progress!==1)continue;
   // 北侧主屋和侧院的柴垛独立加载。按宅址选择外墙，重载和调整施工顺序不换屋。
   const alternate=Math.sin(site.x*7.1+site.z*11.3)>.08;
   building(site,alternate?'reedhouse':'loamhome',0,-.106,.927);
   building(job,'cordwood',-.512,-.095,.238,.08,-.006,site);
  }
  for(const job of state.facilities){
   const {site,progress}=job;
   if(progress!==1)continue;
   const wood=site.kind==='wood';
   building(site,wood?'logcamp':'rockcamp',wood?-.262:-.411,-.455,wood?1.14:.93);
   // 工具靠院墙的一侧，与入口及吊索摆幅错开。
   if(wood)building(job,'plankbench',.575,.622,.419,.085,-.004,site);
   else building(job,'hempstack',-.620,.619,.225,-.053,-.003,site);
  }
  for(const canal of state.canals){
   if(canal.progress!==1)continue;
   const [a,b]=canal.path;
   if(a&&b)add(canal,'sluice',0,0,.27,Math.atan2(b.x-a.x,b.z-a.z));
  }
  // 约四畦共享一处晒谷点，避免连片田里每一行都有成捆谷物。
  bundles.clear();
  for(const town of [state,...state.outposts]){
   for(let i=0;i<town.plots.length;i++){
    const p=town.plots[i];
    if(cropAge(p,town.fields[i],state.time??0)<maturity)continue;
    const area=Math.round(p.x/2.32)*1024+Math.round(p.z/1.72);
    if(bundles.has(area))continue;
    bundles.add(area);
    const {id,x,z,width}=harvestCorner(p);
    add(p,id,x,z,width,p.angle,.007);
   }
  }
  for(const [key,p] of placed)if(p.frame!==frame){
   objects.splice(objects.indexOf(p),1);placed.delete(key);changed=true;
  }
  return changed;
 }
 return {update,placed};
}
