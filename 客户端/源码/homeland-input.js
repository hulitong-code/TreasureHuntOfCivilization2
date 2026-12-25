// 按下时锁定本次手势，选田和地图拖动互斥。
export function bindPan(root,camp,playing,click,fieldTool){
 const pointers=new Map();
 const point=e=>({x:e.clientX,y:e.clientY,shift:e.shiftKey});
 const center=()=>{
  const [a,b]=pointers.values();
  return b?{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}:a;
 };
 function drop(e){
  pointers.get(e.pointerId)?.fields?.cancel();
  pointers.delete(e.pointerId);
  if(!pointers.size)root.classList.remove('camp-drag');
 }
 function reset(){
  for(const [id,p] of pointers){
   p.fields?.cancel();
   if(root.hasPointerCapture(id))root.releasePointerCapture(id);
  }
  pointers.clear();root.classList.remove('camp-drag');
 }
 const onMap=el=>el.closest('#camp-map,[data-map]');
 root.addEventListener('pointerdown',e=>{
  const el=onMap(e.target);
  if(!playing()||!el||pointers.size>=2)return;
  const touch=e.pointerType!=='mouse';
  const action=touch?'tap':e.shiftKey&&(root.dataset.paving==='1'||root.dataset.waterMode==='canal')?
   window.campBindings.match({button:e.button}):window.campBindings.match(e);
  if(action==='select'&&fieldTool()){
   if(pointers.size)return;
   e.preventDefault();
   const fields=fieldTool();
   root.setPointerCapture(e.pointerId);
   pointers.set(e.pointerId,{...point(e),fields,el,action,button:e.button});
   fields.start(point(e));
   return;
  }
  if([...pointers.values()].some(p=>p.fields))return;
  if(e.button!==0||e.ctrlKey){
   e.preventDefault();
   if(!pointers.size)click(action,el,point(e));
   return;
  }
  root.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{...point(e),el,touch,action,drag:false});
  if(pointers.size===2)for(const p of pointers.values())p.drag=true;
 });
 root.addEventListener('pointermove',e=>{
  const p=pointers.get(e.pointerId);
  if(!p||!playing())return;
  if(p.fields)return;
  if(!p.drag&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<(p.touch?8:5))return;
  const before={...center()};
  Object.assign(p,point(e),{drag:true});
  const after=center();
  root.classList.add('camp-drag');
  camp.pan(after.x-before.x,after.y-before.y);
  if(before.d>4&&after.d>4)camp.zoom(after.d/before.d,after.x,after.y);
 });
 root.addEventListener('pointerup',e=>{
  const p=pointers.get(e.pointerId);
  if(!p)return;
  if(p.fields){
   const el=document.elementFromPoint(e.clientX,e.clientY);
   if(playing()&&e.button===p.button&&p.fields.dragging&&el&&onMap(el))click(p.action,p.el,point(e));
   drop(e);return;
  }
  drop(e);
  if(!playing()||p.drag)return;
  if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>=(p.touch?8:5)){
   camp.pan(e.clientX-p.x,e.clientY-p.y);return;
  }
  click(p.action,p.el,{...point(e),shift:p.shift||e.shiftKey});
 });
 for(const type of ['pointercancel','lostpointercapture'])root.addEventListener(type,drop);
 window.addEventListener('blur',reset);
 root.addEventListener('wheel',e=>{
  if(!playing()||!onMap(e.target))return;
  e.preventDefault();
  if(pointers.size)return;
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?320:1);
  camp.zoom(Math.exp(-Math.max(-450,Math.min(450,delta))*.0014),e.clientX,e.clientY);
 },{passive:false});
 return reset;
}
