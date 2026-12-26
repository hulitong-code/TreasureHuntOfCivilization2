// 普通居民按门框折算，可操作角色按原战术模型缩放，两者独立。
export const peopleScale=.60;
export const unitScale=.60;

export function fitCompany(root,near=1.28,far=1.78){
 near*=unitScale;
 far*=unitScale;
 const detail=root.getObjectByName(root.name+' · 近景');
 const walk=root.userData.walk;
 root.userData.walk=(time,moving,span,ground,selected)=>{
  // 先以缩放后的站位采样坡地，再把高差还原到队伍局部坐标。
  const p=root.position;
  const floor=(x,z)=>p.y+(ground(p.x+(x-p.x)*near,p.z+(z-p.z)*near)-p.y)/near;
  walk(time,moving,span,ground&&floor,selected);
  root.scale.setScalar(detail?.visible?near:far);
 };
 return root;
}

// 点击范围相交时，按距人物中心的距离选择，避免已选队伍的高层级挡住其他单位。
// 同处一点的队伍可反复点击切换。点名牌则始终选中它所指的队伍。
export function nearestUnit(button,point,stack){
 const hits=[];
 for(const el of stack){
  if(!el.classList.contains('camp-resident'))continue;
  const {left,top,width,height}=el.getBoundingClientRect();
  hits.push({el,d:Math.hypot(point.x-left-width*.5,point.y-top-height*.5)});
 }
 if(hits.length<2)return button;
 hits.sort((a,b)=>a.d-b.d||Number(a.el.dataset.map)-Number(b.el.dataset.map));
 const same=hits.filter(h=>h.d-hits[0].d<1);
 const i=same.findIndex(h=>h.el.getAttribute('aria-pressed')==='true');
 return same[(i+1)%same.length].el;
}
