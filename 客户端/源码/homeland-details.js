import {cropAge,harvestCorner,maturity} from './homeland-crops.js';

// 已完工的宅院、工场和水田才登记近景。地块对象作为键，取消、换址、重开都不会串用模型。
export function createDetails(region,ground){
 const objects=region.userData.objects,placed=new Map(),bundles=new Set();
 let frame=0,changed=false;
 function add(key,id,offsetX,offsetZ,r,angle=0,lift=r<.5?-.004:-.012){
  let p=placed.get(key);
  if(!p){
   const base=key.path?.[0]??key;
   const c=Math.cos(angle),s=Math.sin(angle);
   const x=base.x+offsetX*c+offsetZ*s,z=base.z+offsetZ*c-offsetX*s;
   p={x,z,y:ground(x,z)+lift,angle,r,id,value:1,webOnly:true};
   objects.push(p);placed.set(key,p);changed=true;
  }
  p.frame=frame;
 }
 function update(state){
  frame++;changed=false;
  for(const {site,progress} of state.houses){
   if(progress===1)add(site,'reedhouse',0,-.106,.927);
  }
  for(const {site,progress} of state.facilities){
   if(progress!==1)continue;
   const wood=site.kind==='wood';
   add(site,wood?'logcamp':'rockcamp',wood?-.262:-.411,-.455,wood?1.14:.93);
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
