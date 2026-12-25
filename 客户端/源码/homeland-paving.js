import {metersPerUnit,worldPerUnit} from './valley-size.js';
import {entrance} from './homeland-deposits.js';

export const pavingPanel=`
 <output id="camp-road-tip" hidden></output>`;
export const pavingButtons=`
 <button id="camp-undo" hidden>撤回路点</button>
 <button id="camp-commit" hidden>开工</button>`;

// 细分每段线，把预览投影到起伏的地面上。保留已选折点，规划阶段不修改行动点。
export function line(ctx,camp,plan,ink,time,dashed){
 ctx.beginPath();
 const step=Math.max(.1,12/camp.view.scale);
 for(let i=1;i<plan.path.length;i++){
  const a=plan.path[i-1],b=plan.path[i];
  const n=Math.ceil((b.length-a.length)/step);
  for(let j=i>1?1:0;j<=n;j++){
   const t=j/n;
   const p=camp.screen({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},.045);
   ctx.lineTo(p.x,p.y);
  }
 }
 ctx.lineCap='round';ctx.lineJoin='round';
 ctx.lineWidth=8;ctx.strokeStyle='#13221ace';ctx.stroke();
 ctx.lineWidth=5;ctx.strokeStyle=ink;ctx.stroke();
 if(dashed){
  ctx.setLineDash([6,10]);ctx.lineDashOffset=-time*18;
  ctx.lineWidth=2;ctx.strokeStyle='#fff5ce';ctx.stroke();ctx.setLineDash([]);
 }
}
export function pin(ctx,p,r,color,label=''){
 ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);
 ctx.fillStyle='#162820f5';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle=color;ctx.stroke();
 if(label){
  ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold 12px sans-serif';ctx.fillText(label,p.x,p.y);
 }else{
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(p.x,p.y,3,0,Math.PI*2);ctx.fill();
 }
}

export function createPaving(root,camp,game,march,deposits,inform){
 const tip=root.querySelector('#camp-road-tip'),undo=root.querySelector('#camp-undo');
 const commit=root.querySelector('#camp-commit');
 let crew=null,points=[],fixed=null,preview=null,stamp='';
 const state=game.state;
 function start(u){
  close();crew=u;undo.textContent='撤回路点';
 }
 function close(){
  crew=preview=fixed=null;stamp='';points=[];
  tip.hidden=undo.hidden=commit.hidden=true;
 }
 function goalAt(point,el){
  const target=camp.unproject(point.x,point.y);
  const site=deposits.at(el,target);
  if(site)return entrance(site);
  const key=el?.closest?.('[data-map]')?.dataset.map;
  if(key==='hub')return state.site;
  if(key?.startsWith('town-'))return game.town(Number(key.slice(5))).site;
  return target;
 }
 const atLast=goal=>points.length&&Math.hypot(goal.x-points.at(-1).x,goal.z-points.at(-1).z)<.25;
 const plan=goals=>game.roadPlan(crew,goals,march,deposits.gates);
 function apply(goals){
  const error=game.issue('road',goals,march,crew,deposits.gates);
  if(error)inform(error);
  else close();
 }
 function click(point,el){
  const goal=goalAt(point,el);
  if(atLast(goal)){if(!point.shift)apply(points);return}
  if(!point.shift)return apply([...points,goal]);
  const next=plan([...points,goal]);
  if(next.error)return inform(next.error);
  points.push(next.goal);fixed=next;stamp='';
 }
 function back(){
  if(!points.length)return close();
  points.pop();stamp='';
  fixed=points.length?plan(points):null;
 }
 function update(ctx,pointer,unit){
  const road=unit?.job?.kind==='road'?game.workingRoad(unit):null;
  if(road){
   const length=road.progress*road.length;
   const remaining=[{x:unit.x,z:unit.z,length},...road.path.filter(p=>p.length>length)];
   ctx.save();line(ctx,camp,{path:remaining},'#ad834999',state.time,true);
   pin(ctx,camp.screen(road.path.at(-1)),9,'#ffdd97');ctx.restore();
  }
  if(!crew)return;
  undo.hidden=commit.hidden=!points.length;
  commit.disabled=state.ap<game.cost('road');
  const el=pointer&&document.elementFromPoint(pointer.x,pointer.y);
  const hover=el?.closest('#camp-map,[data-map]')&&!root.classList.contains('camp-drag');
  tip.hidden=!hover;
  if(hover){
   const key=[pointer.x,pointer.y,el.closest('[data-map]')?.dataset.map,camp.view.revision,crew.x,crew.z,state.moved,state.trail===1,state.roads.length,state.houses.length,state.felled.size].join(',');
   if(key!==stamp){
    const goal=goalAt(pointer,el);
    preview=atLast(goal)?fixed:plan([...points,goal]);
    if(preview.error)preview.goal=goal;
    stamp=key;
   }
  }else{preview=null;stamp=''}
  ctx.save();
  if(preview?.path&&preview!==fixed)line(ctx,camp,preview,'#ad8048',state.time,true);
  if(fixed?.path)line(ctx,camp,fixed,'#e7b363',state.time,false);
  for(const [i,p] of points.entries())pin(ctx,camp.screen(p),10,'#ffdf94',String(i+1));
  if(preview){
   const {goal,error,seconds,length,snapped}=preview;
   const pos=camp.screen(goal);
   // 临近的树干在路线图上以斧口标记提示，预览不动地表。
   if(!error&&root.dataset.mist==='0'){
    for(const tree of preview.trees){
     const at=camp.screen(tree,.12);
     if(at.x<0||at.y<0||at.x>root.clientWidth||at.y>root.clientHeight)continue;
     pin(ctx,at,6,'#ffac77','×');
    }
   }
   if(preview!==fixed)pin(ctx,pos,10,error?'#ff9983':snapped?'#b1ffcf':'#ffdb82',error?'×':'');
   const label=error||((snapped?'已吸附 · ':'')+(length*metersPerUnit/worldPerUnit/1000).toFixed(1)+' 公里 · '+Math.ceil(seconds)+' 秒 · '+game.cost('road')+' 点'+(preview.trees.length?' · 伐木 '+preview.trees.length+' 棵':''));
   tip.classList.toggle('invalid',!!error);
   if(tip.textContent!==label)tip.textContent=label;
   tip.style.left=Math.max(10,Math.min(root.clientWidth-342,pointer.x+18))+'px';
   tip.style.top=Math.max(80,pointer.y-53)+'px';
  }
  ctx.restore();
 }
 function hint(){
  const select=window.campBindings.text('select'),back=window.campBindings.text('march');
  return '道路终点 · '+select+'开工　Shift + '+select+'加路点　'+back+(points.length?'撤回':'退出');
 }
 return {start,close,click,back,update,hint,finish(){if(crew&&points.length)apply(points)},
  get active(){return !!crew},get count(){return points.length}};
}
