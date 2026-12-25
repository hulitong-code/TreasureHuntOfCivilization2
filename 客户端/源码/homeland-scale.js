// 正式游戏居民屋门框高 .294。成年人的基准身高为 .27，近景蒙皮、远景简模
// 与院内实例都按同一把尺子换算。缩到全局行军视野时稍微放大可操作人物。
export const peopleScale=.60;
export const adultHeight=.45*peopleScale;
export function unitVisibility(span){
 const t=Math.max(0,Math.min(1,(span-18)/27));
 return 1+.32*t*t*(3-2*t);
}

// 仅对正式游戏的队伍生效。旗杆随旗手一起缩放，保留从正面读出队色的高度。
export function fitCompany(root,height=adultHeight){
 const detail=root.getObjectByName(root.name+' · 近景');
 const flag=root.getObjectByName(root.name+' · 队旗');
 const walk=root.userData.walk;
 root.userData.walk=(time,moving,span,ground,selected)=>{
  const h=height*unitVisibility(span),near=h/.625;
  // 队伍模型以领队为原点传入未缩放的队形偏移，按缩小后的真实脚下位置采样。
  const p=root.position;
  const floor=(x,z)=>p.y+(ground(p.x+(x-p.x)*near,p.z+(z-p.z)*near)-p.y)/near;
  walk(time,moving,span,ground&&floor,selected);
  root.scale.setScalar(detail?.visible?near:h/.438);
  if(flag)flag.scale.y=detail?.visible?1.18:.94;
 };
 return root;
}
