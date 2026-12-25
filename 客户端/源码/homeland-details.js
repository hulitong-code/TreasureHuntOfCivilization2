// 已完工的宅院、工场和水田才登记近景。地块对象作为键，取消、换址、重开都不会串用模型。
export function createDetails(region,ground){
 const objects=region.userData.objects,placed=new Map();
 let frame=0,changed=false;
 function add(key,id,offsetX,offsetZ,r,angle=0){
  let p=placed.get(key);
  if(!p){
   const base=key.path?.[0]??key;
   const c=Math.cos(angle),s=Math.sin(angle);
   const x=base.x+offsetX*c+offsetZ*s,z=base.z+offsetZ*c-offsetX*s;
   p={x,z,y:ground(x,z)-(r<.5?.004:.012),angle,r,id,value:1,webOnly:true};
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
  for(const town of [state,...state.outposts]){
   for(let i=0;i<town.plots.length;i++){
    if(town.fields[i]!==1)continue;
    const p=town.plots[i];
    add(p,'milletsheaf',-.37*p.w,.36*p.d,.15,p.angle);
   }
  }
  for(const [key,p] of placed)if(p.frame!==frame){
   objects.splice(objects.indexOf(p),1);placed.delete(key);changed=true;
  }
  return changed;
 }
 return {update,placed};
}
