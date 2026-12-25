import {newField} from './homeland-irrigation.js';
import {line,pin} from './homeland-paving.js';
import {metersPerUnit,worldPerUnit} from './valley-size.js';

export const waterPanel=`
 <div id="water-actions" hidden>
  <div><strong></strong><small></small></div>
  <button id="water-reset">重选</button>
  <button id="water-confirm" disabled>确认开田</button>
 </div>`;
const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function furrows(ctx,camp,site,invalid,fixed){
 const {x,z,w,d}=newField(site);
 const at=(i,j)=>camp.screen({x:x+i*w,z:z+j*d},.03);
 ctx.save();
 const ink=invalid?'#ff9373':fixed?'#ffdc84':'#adffcc';
 ctx.strokeStyle=ink;ctx.lineJoin='round';ctx.lineWidth=2;
 ctx.shadowColor='#10251e';ctx.shadowBlur=3;
 ctx.beginPath();
 for(const p of [at(-.5,-.5),at(.5,-.5),at(.5,.5),at(-.5,.5)])ctx.lineTo(p.x,p.y);
 ctx.closePath();ctx.stroke();ctx.fillStyle=ink+'55';ctx.fill();
 ctx.lineWidth=1.25;ctx.beginPath();
 for(const i of [-.3,-.1,.1,.3]){
  const a=at(i,-.48),b=at(i,.48);
  ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
 }
 ctx.stroke();ctx.restore();
}

export function bindWater(root,camp,game,march,inform){
 const box=root.querySelector('#water-actions'),tip=root.querySelector('#camp-lot-tip');
 const name=box.querySelector('strong'),effect=box.querySelector('small');
 const confirm=box.querySelector('#water-confirm'),reset=box.querySelector('#water-reset');
 const undo=root.querySelector('#camp-undo'),commit=root.querySelector('#camp-commit');
 const state=game.state;
 let unit=null,site=null,points=[],fixed=null,hover=null,stamp='';
 const field=()=>unit?.id===5;
 const plan=path=>game.canalPlan(path,unit.origin);
 const last=p=>points.length&&distance(p,points.at(-1))<.22;
 function close(){
  if(unit&&!field())undo.hidden=commit.hidden=true;
  unit=site=fixed=hover=null;points=[];stamp='';
  box.hidden=tip.hidden=true;
 }
 function begin(person){
  close();unit=person;
  if(field()){box.hidden=false;return}
  // 刚挖到沟尾时，可以直接接着挖。右键撤回这个起点后，可改选其他水口。
  const start={x:unit.x,z:unit.z};
  const source=plan([start]);
  if(!source.error&&!unit.target){points=[start];fixed=source}
 }
 function apply(path){
  const error=game.issue('canal',path,march,unit);
  if(error)inform(error);
  else close();
 }
 function pick(point){
  const p=camp.unproject(point.x,point.y);
  if(field()){
   const reason=game.fieldReason(p,unit.origin);
   site=reason?null:p;
   if(reason)inform(reason,1.8);
   return;
  }
  if(last(p)){
   if(!point.shift&&points.length>1)apply(points);
   return;
  }
  if(points.length&&!point.shift)return apply([...points,p]);
  const next=plan([...points,p]);
  if(next.error)return inform(next.error);
  points.push(p);fixed=next;stamp='';
 }
 function back(){
  if(!points.length)return close();
  points.pop();fixed=points.length?plan(points):null;stamp='';
 }
 function issue(){
  if(!unit)return;
  if(!field()){
   if(points.length>1)apply(points);
   return;
  }
  if(!site)return;
  const error=game.cultivate(unit,site,march);
  if(error)inform(error);
  else close();
 }
 function yieldText(p){
  return game.watered(p,unit.origin)?'灌溉田 · 粮食 +18/分 · 人口上限 +6':'河畔田 · 粮食 +12/分 · 人口上限 +4';
 }
 function hint(){
  const select=window.campBindings.text('select'),back=window.campBindings.text('march');
  if(field())return select+(site?'改选田地，确认后出发':'选择河岸或通水沟旁的已探明平地')+' · '+back+'取消';
  if(!points.length)return '疏沟 · '+select+'点河岸或通水沟取水　'+back+'退出';
  return '沟渠终点 · '+select+'开工　Shift + '+select+'加沟点　'+back+'撤回';
 }
 function drawCanal(ctx,route,ink,moving){
  if(!route?.path)return;
  const path=route.path;
  if(route.inlet)line(ctx,camp,{path:[{...route.inlet,length:-distance(route.inlet,path[0])},path[0]]},ink,state.time,false);
  if(path.length>1)line(ctx,camp,route,ink,state.time,moving);
 }
 function update(ctx,pointer,selected){
  if(selected?.job?.kind==='canal'){
   const canal=game.workingCanal(selected);
   const length=canal.length*canal.progress;
   const path=canal.path.filter(p=>p.length>length);
   const from=selected.job.phase==='out'?canal.path[0]:{x:selected.x,z:selected.z,length};
   ctx.save();
   line(ctx,camp,{path:[from,...path]},'#5bbec7',state.time,true);
   pin(ctx,camp.screen(canal.path.at(-1)),9,'#ffdf87');
   ctx.restore();
  }
  if(!unit)return;
  const el=pointer&&document.elementFromPoint(pointer.x,pointer.y);
  const over=el?.closest('#camp-map,[data-map]')&&!root.classList.contains('camp-drag');
  const p=over&&camp.unproject(pointer.x,pointer.y);
  let label='',error='';
  if(field()){
   const reason=site&&game.fieldReason(site,unit.origin);
   set(name,game.town(unit.origin).name+' · 手动开田　2 点');
   set(effect,reason||(site?yieldText(site):'临河 +12 粮/分　灌溉 +18 粮/分'));
   confirm.disabled=!site||!!reason||state.ap<2;
   reset.disabled=!site;
   if(site)furrows(ctx,camp,site,!!reason,true);
   if(p&&(!site||distance(p,site)>.12)){
    error=game.fieldReason(p,unit.origin);
    furrows(ctx,camp,p,!!error,false);
    label=error||yieldText(p);
   }
  }else{
   undo.hidden=!points.length;commit.hidden=points.length<2;
   set(undo,points.length===1?'重选水口':'撤回沟点');
   commit.disabled=state.ap<game.cost('canal');
   ctx.save();
   if(p){
    // 指针和镜头静止时不重复采样整条沟。开工时仍以最新地形和视野复核。
    const key=[pointer.x,pointer.y,camp.view.revision,state.houses.length,state.roads.length,
     state.outposts.length,state.canals.length,game.town(unit.origin).plots.length,game.buildRadius(unit.origin)].join('/');
    if(stamp!==key||hover?.error&&state.time>=hover.retry){
     hover=last(p)?fixed:plan([...points,p]);
     if(hover.error)hover.retry=state.time+.25;
     stamp=key;
    }
    error=hover.error;
    if(hover!==fixed){
     if(!error)drawCanal(ctx,hover,'#48bec3',true);
     else if(points.length){
      const a=points.at(-1);
      line(ctx,camp,{path:[{...a,length:0},{...p,length:distance(a,p)}]},'#eb8872',state.time,true);
     }
     pin(ctx,camp.screen(p),10,error?'#ff9983':'#a1ffda',error?'×':'');
    }
    label=error||(!points.length?'可在此取水':!hover.length?'已选水口':
      (hover.length*metersPerUnit/worldPerUnit/1000).toFixed(2)+' 公里 · '+game.cost('canal')+' 点 · 通水后可沿沟开田');
   }else stamp='';
   drawCanal(ctx,fixed,'#ecc36f',false);
   points.forEach((q,i)=>pin(ctx,camp.screen(q),11,i?'#ffdf94':'#a1f4f5',i?String(i):'水'));
   ctx.restore();
  }
  tip.hidden=!label;
  if(!label)return;
  tip.classList.toggle('invalid',!!error);set(tip,label);
  // 让提示朝沟线的外侧展开，给水口、折点和预览线留出空间。
  const gap=field() ? .56*camp.view.scale+16:22;
  const right=pointer.x+gap,left=pointer.x-gap-tip.offsetWidth;
  const from=points.length&&camp.screen(points.at(last(p)&&points.length>1?-2:-1));
  const placeLeft=right+tip.offsetWidth>root.clientWidth-12||from&&from.x>pointer.x&&left>=10;
  tip.style.left=Math.max(10,placeLeft?left:right)+'px';
  tip.style.top=Math.max(90,pointer.y-tip.offsetHeight-18)+'px';
 }
 return {close,pick,issue,update,hint,begin,back,
  reset(){site=null},
  get count(){return points.length},
  get mode(){return unit?(field()?'field':'canal'):''}
 };
}
