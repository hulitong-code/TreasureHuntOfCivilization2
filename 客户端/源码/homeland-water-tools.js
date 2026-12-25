import {newField} from './homeland-irrigation.js';

export const waterPanel=`
 <div id="water-actions" hidden>
  <div><strong></strong><small></small></div>
  <button id="water-suggest"></button>
  <button id="water-reset">重选</button>
  <button id="water-confirm" disabled></button>
 </div>`;
const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const unresolved='请先派队伍探索此处';

// 按田埂或沟线投影，金色是已选位置，预览不会改动实际农田和水系。
function preview(ctx,camp,field,points,invalid,fixed){
 const ink=invalid?'#ff9373':fixed?'#ffdc84':'#adffcc';
 ctx.save();
 ctx.strokeStyle=ink;ctx.lineJoin=ctx.lineCap='round';ctx.lineWidth=2;
 ctx.shadowColor='#10251e';ctx.shadowBlur=3;
 const line=path=>{
  ctx.beginPath();
  for(const site of path){
   const p=camp.screen(site,.03);
   ctx.lineTo(p.x,p.y);
  }
  ctx.stroke();
 };
 if(field){
  const {x,z,w,d}=newField(points[0]);
  const at=(i,j)=>({x:x+i*w,z:z+j*d});
  line([at(-.5,-.5),at(.5,-.5),at(.5,.5),at(-.5,.5),at(-.5,-.5)]);
  ctx.fillStyle=ink+'55';ctx.fill();
  ctx.lineWidth=1.25;
  for(const i of [-.3,-.1,.1,.3])line([at(i,-.48),at(i,.48)]);
 }else{
  if(points.length>1){
   ctx.lineWidth=Math.max(5,camp.view.scale*.2);
   line(points);
   ctx.strokeStyle=invalid?'#903c29':'#157884';ctx.lineWidth*=.68;
   line(points);
   ctx.strokeStyle='#e1faff';ctx.setLineDash([6,7]);ctx.lineWidth=1.5;
   line(points);ctx.setLineDash([]);
  }
  const ends=points.length>1?[points[0],points.at(-1)]:points;
  for(const q of ends){
   const p=camp.screen(q,.03);
   ctx.beginPath();ctx.arc(p.x,p.y,6,0,Math.PI*2);
   ctx.fillStyle=ink;ctx.fill();
   ctx.strokeStyle='#103539';ctx.lineWidth=2;ctx.stroke();
  }
 }
 ctx.restore();
}

export function bindWater(root,camp,game,chart,march,inform){
 const box=root.querySelector('#water-actions'),tip=root.querySelector('#camp-lot-tip');
 const name=box.querySelector('strong'),effect=box.querySelector('small');
 const confirm=box.querySelector('#water-confirm'),suggest=box.querySelector('#water-suggest');
 const reset=box.querySelector('#water-reset');
 let unit=null,start=null,site=null;
 const field=()=>unit?.id===5;
 function close(){
  unit=start=site=null;box.hidden=tip.hidden=true;
 }
 function inspect(p){
  const i=unit.origin;
  const error=game.rangeError(p,i)||(!chart.explored(p)&&unresolved);
  if(error)return {error};
  if(field())return {error:game.fieldReason(p,i)};
  if(!start)return game.canalPlan(p,null,i);
  // 先检查勘探记录，不能借预览窥探迷雾里的地形和资源。
  const n=Math.ceil(distance(start,p)/.12);
  for(let j=0;j<n;j++){
   if(!chart.explored({x:start.x+(p.x-start.x)*j/n,z:start.z+(p.z-start.z)*j/n}))return {error:unresolved};
  }
  return game.canalPlan(start,p,i);
 }
 function pick(point){
  const p=camp.unproject(point.x,point.y),plan=inspect(p);
  if(plan.error){site=null;inform(plan.error,1.8);return}
  if(!field()&&!start)start=p;
  else site=p;
 }
 // 在本邑近处由内向外找空地，优先灌溉田。仅按下推荐按钮时搜索。
 function recommend(){
  const town=game.town(unit.origin),isEnd=!field()&&start;
  const center=isEnd?start:town.site;
  const limit=isEnd?6:Math.min(game.buildRadius(unit.origin),12);
  let fallback=null;
  for(let r=isEnd?3:.6;r<=limit;r+=.38){
   const n=Math.ceil(2*Math.PI*r/.38);
   for(let k=0;k<n;k++){
    const a=k*Math.PI*2/n;
    const p={x:center.x+Math.cos(a)*r,z:center.z+Math.sin(a)*r};
    if(site&&distance(site,p)<.65||inspect(p).error)continue;
    if(field()&&!game.watered(p,unit.origin)){fallback??=p;continue}
    return p;
   }
  }
  return fallback;
 }
 function find(){
  if(!unit)return;
  const choice=recommend();
  if(!choice)return inform(start?'附近没有合适的终点，请手选或重选取水口':'附近没有合适空地，请沿河探索',2.5);
  if(field()||start)site=choice;else start=choice;
  const a=start||choice;
  camp.place((a.x+choice.x)/2,(a.z+choice.z)/2);
 }
 function issue(){
  if(!unit||!site)return;
  const error=inspect(site).error||(field()?game.cultivate(unit,site,march):game.issue('canal',[start,site],march,unit));
  if(error)return inform(error);
  close();
 }
 function yieldText(p){
  return game.watered(p,unit.origin)?'灌溉田 · 粮食 +18/分 · 人口上限 +6':'河畔田 · 粮食 +12/分 · 人口上限 +4';
 }
 function hint(){
  const select=window.campBindings.text('select'),cancel=' · '+window.campBindings.text('march')+'取消';
  if(site)return select+(field()?'改选田地':'改选终点')+'，确认后出发'+cancel;
  if(field())return select+'选择河岸或通水沟旁的平地，点田名直接开垦'+cancel;
  return select+(start?'选择沟渠终点':'选择河岸或已通水的沟渠取水')+cancel;
 }
 function update(ctx,pointer){
  if(!unit)return;
  const fixed=site&&inspect(site),isField=field();
  const cost=isField?2:game.cost('canal');
  const label=isField?'开田':'开沟';
  const step=isField?'选田':start?'选终点':'选取水口';
  set(name,game.town(unit.origin).name+' · '+(site?label:step)+'　'+cost+' 点');
  set(effect,fixed?.error||(isField?(site?yieldText(site):'临河 +12 粮/分　灌溉 +18 粮/分'):
   site?'沟长 '+fixed.length.toFixed(1)+' · 通水后两侧可开田':start?'沿平地直挖 1–6，避开已有田地':'从岸边引水，或接出一条支沟'));
  set(suggest,isField?'推荐田地':start?'推荐终点':'推荐水口');
  set(confirm,'确认'+label);
  confirm.disabled=!site||!!fixed.error||game.state.ap<cost;
  reset.disabled=!site&&!start;
  const draw=(p,plan,locked)=>{
   const path=isField?[p]:plan.path?[plan.inlet,...plan.path]:start?[start,p]:[p];
   preview(ctx,camp,isField,path,!!plan.error,locked);
  };
  if(site)draw(site,fixed,true);
  else if(start)preview(ctx,camp,false,[start],false,true);
  const el=pointer&&document.elementFromPoint(pointer.x,pointer.y);
  tip.hidden=!el?.closest('#camp-map,[data-map]')||root.classList.contains('camp-drag');
  if(tip.hidden)return;
  const p=camp.unproject(pointer.x,pointer.y);
  if(site&&distance(p,site)<.12||start&&distance(p,start)<.12){tip.hidden=true;return}
  const plan=inspect(p);
  draw(p,plan,false);
  tip.classList.toggle('invalid',!!plan.error);
  set(tip,plan.error||(isField?yieldText(p):start?'沟长 '+plan.length.toFixed(1)+' · 点击选定终点':'此处可取水'));
  const gap=(isField ? .56*camp.view.scale : 0)+16;
  const left=pointer.x+gap+tip.offsetWidth>root.clientWidth-12?pointer.x-gap-tip.offsetWidth:pointer.x+gap;
  tip.style.left=Math.max(10,left)+'px';tip.style.top=Math.max(80,pointer.y-45)+'px';
 }
 return {close,pick,issue,find,update,hint,
  begin(person){close();unit=person;box.hidden=false},
  reset(){start=site=null},
  get mode(){return unit?(field()?'field':'canal'):''}
 };
}
