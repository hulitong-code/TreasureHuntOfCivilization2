import {newField} from './homeland-irrigation.js';

const cost=2;
const at=(u,p)=>Math.hypot(u.x-p.x,u.z-p.z)<1e-8;

export function createCultivation(state,{town,has,bonus},fieldReason){
 // 排队按田块引用记录，别的农耕者撤单、田册下标前移时仍认得原地块。
 const queues=new WeakMap();
 const pendingFields=u=>queues.get(u)?.plots.slice()??[];
 function release(t,plot){
  const i=t.plots.indexOf(plot);
  t.plots.splice(i,1);t.fields.splice(i,1);
  for(const u of state.units)if(u.origin===t.index&&u.tilling?.index>i)u.tilling.index--;
 }
 function stopCultivation(u){
  const queue=queues.get(u);
  if(!queue)return;
  if(u.target&&at(u.target,queue.plots[0]))queue.march.stop(u);
  const t=town(u.origin);
  for(const plot of queue.plots)release(t,plot);
  queues.delete(u);u.tilling=null;
 }
 // 土地在玩家下令后占用。每块田等到真正派工才扣点，届时重新寻路，绕开新屋。
 function dispatch(u){
  const {march,plots}=queues.get(u),t=town(u.origin);
  let blocked='';
  while(plots.length){
   const first=plots[0],waiting=state.ap<cost;
   if(!waiting){
    blocked=march.send(u,first.x,first.z,state);
    if(blocked){release(t,plots.shift());continue}
    state.ap-=cost;
   }else if(u.target)march.stop(u);
   u.tilling={index:t.plots.indexOf(first),progress:0,seconds:has(4,u.origin)?1.5:3,waiting};
   return '';
  }
  queues.delete(u);u.tilling=null;
  return blocked;
 }
 function cultivateBatch(u,sites,march){
  const count=Array.isArray(sites)?sites.length:0;
  const reject=error=>({error,added:0,skipped:count});
  if(u?.id!==5||!state.units.includes(u))return reject('请先选中农耕者');
  if(!count)return reject('请选择开田位置');
  if(!march)return reject('请先确认农耕者的路线');
  const t=town(u.origin),queue=queues.get(u)??{march,plots:[]};
  const previous=queue.plots.length;
  let error='';
  for(const site of sites){
   const last=queue.plots.at(-1);
   const from=last?{id:u.id,x:last.x,z:last.z}:u;
   const reason=fieldReason(site,u.origin)||march.query(from,site.x,site.z,state).error;
   if(reason){error||=reason;continue}
   const plot=newField(site);
   queue.plots.push(plot);t.plots.push(plot);t.fields.push(0);
  }
  if(!queue.plots.length)return reject(error);
  if(!previous){
   queues.set(u,queue);
   const blocked=dispatch(u);
   if(blocked)return reject(blocked);
  }
  const added=queue.plots.length-previous;
  return {error:added?'':error,added,skipped:count-added};
 }
 // 单块指令仍要求立即开工，不隐式追加到尚未完成的任务。
 function cultivate(u,site,march){
  if(u?.id!==5||!state.units.includes(u))return '请先选中农耕者';
  if(u.tilling)return '农耕者正在开田';
  if(state.ap<cost)return fieldReason(site,u.origin)||'开田需要 2 点行动点';
  return cultivateBatch(u,[site],march).error;
 }
 function workField(u,dt){
  const job=u.tilling;
  if(!job||u.target)return;
  if(job.waiting){
   if(state.ap>=cost)dispatch(u);
   return;
  }
  const t=town(u.origin),{plots}=queues.get(u);
  // 施工中若新建筑截断路线，行军会停在途中，不能隔空开垦。
  if(!at(u,plots[0])){
   state.ap=Math.min(5,state.ap+cost);
   release(t,plots.shift());dispatch(u);
   return;
  }
  job.progress+=dt*(1+bonus(t.index)/100)/job.seconds;
  if(job.progress>1-1e-9)job.progress=1;
  t.fields[job.index]=job.progress;
  if(job.progress===1){plots.shift();dispatch(u)}
 }
 function nextFieldEvent(u){
  const job=u.tilling;
  if(job.waiting)return cost-state.ap;
  return (1-job.progress)*job.seconds/(1+bonus(u.origin)/100);
 }
 const restoreQueue=(unit,plots,march)=>queues.set(unit,{plots,march});
 return {cultivate,cultivateBatch,pendingFields,stopCultivation,workField,nextFieldEvent,restoreQueue};
}
