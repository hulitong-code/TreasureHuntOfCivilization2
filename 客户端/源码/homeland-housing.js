import {planHouse,suggestHouse,readyCrew} from './homeland-dispatch.js';
import {housing} from './homeland-towns.js';
import {houseDoor,houseRadius} from './homeland-march.js';
import {buildingScale} from './homeland-dimensions.js';
import {worldPerUnit} from './valley-size.js';

export const housingPanel=`
 <div id="camp-housing" hidden>
  <div><strong>居民屋</strong><span></span></div>
  <div><b>木材 ${housing.wood}　石料 ${housing.stone}</b><small></small></div>
  <button id="camp-suggest">推荐空地</button>
  <button id="camp-construct" disabled>确认建造</button>
 </div>`;

function label(el,str){if(el.textContent!==str)el.textContent=str}

// 地基、门口和屋脊都按实际地形投影。固定的位置在镜头移动时不会跟随光标漂移。
function outline(ctx,camp,site,blocked,fixed){
 const p=camp.screen(site,.02),r=p.scale*houseRadius;
 const ink=blocked?'#ff9b76':fixed?'#ffdf8b':'#b7ffbf';
 ctx.save();
 ctx.lineWidth=2;ctx.strokeStyle=ink;
 ctx.fillStyle=blocked?'#b5362659':fixed?'#e9ae415e':'#4fcb7854';
 ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*camp.view.depth,0,0,Math.PI*2);
 ctx.fill();ctx.stroke();
 const path=(...points)=>{
  ctx.beginPath();
  for(const [x,z,h] of points){
   const at=camp.screen({x:site.x+x*buildingScale,z:site.z+z*buildingScale},h*buildingScale);
   ctx.lineTo(at.x,at.y);
  }
  ctx.stroke();
 };
 ctx.shadowColor='#14251f';ctx.shadowBlur=3;
 const door=camp.screen({x:site.x,z:site.z+houseDoor});
 ctx.beginPath();ctx.arc(door.x,door.y,4,0,Math.PI*2);
 ctx.fillStyle=ink;ctx.fill();
 if(!blocked){
  const a=[-.49,.33,.48],b=[.49,.33,.48],c=[.49,-.36,.48],d=[-.49,-.36,.48];
  const l=[-.49,0,.84],m=[.49,0,.84];
  ctx.lineWidth=1.6;
  path(d,l,m,b,a,l);path(d,c,m);
  for(const sign of [-1,1]){
   const x=.4*sign;
   path([x,.27,.48],[x,.27,.02],[0,.27,.02]);
  }
  path([-.09,.27,.02],[-.09,.27,.3],[.09,.27,.3],[.09,.27,.02]);
 }else{
  path([-.3,-.3,.04],[.3,.3,.04]);path([-.3,.3,.04],[.3,-.3,.04]);
 }
 ctx.restore();
}

export function bindHousing(root,camp,game,chart,march,inform){
 const state=game.state,box=root.querySelector('#camp-housing'),tip=root.querySelector('#camp-lot-tip');
 const confirm=box.querySelector('#camp-construct'),details=box.querySelector('small'),benefit=box.querySelector('span');
 let origin=null,worker=null,selected=null;
 function close(){
  origin=worker=selected=null;box.hidden=tip.hidden=true;
 }
 function check(site){
  const outside=game.rangeError(site,origin);
  if(outside)return outside;
  if(!chart.explored(site))return '请先派队伍探索此处';
  const crew=worker||state.units.find(u=>readyCrew(u,origin));
  return crew?game.reason('house',site,crew):'本聚点暂无空闲劳作队';
 }
 function pick(point){
  const site=camp.unproject(point.x,point.y);
  const plan=planHouse(game,march,chart,origin,site,worker);
  selected=plan.site||null;
  if(plan.error)inform(plan.error,1.5);
 }
 function suggest(){
  if(origin===null)return;
  const plan=suggestHouse(game,march,chart,origin,worker,selected);
  if(plan.error)return inform(plan.error);
  selected=plan.site;
  camp.place(selected.x,selected.z-.9);
 }
 function build(){
  if(origin===null||!selected)return;
  // 确认时按当前路况和可用队伍复查，始终使用玩家最后选中的位置。
  const plan=planHouse(game,march,chart,origin,selected,worker);
  const error=plan.error||game.issue('house',selected,march,plan.crew);
  if(error)return inform(error);
  const at=camp.screen(selected);
  camp.pan(root.clientWidth*(worker ? .5 : .57)-at.x,root.clientHeight*.46-at.y);
  if(!worker)inform(game.town(origin).name+' · 劳作队已出发建造居民屋');
  close();
 }
 function update(ctx,pointer){
  for(const house of state.houses){
   const {site,progress}=house,p=camp.screen(site,1.15*buildingScale);
   if(progress===0)outline(ctx,camp,site,false,true);
   const hovered=pointer&&Math.hypot(pointer.x-p.x,pointer.y-p.y-.49*buildingScale*p.scale)<Math.max(16,.56*buildingScale*p.scale);
   if(progress===1&&(!hovered||origin!==null))continue;
   const msg=progress===1?game.town(house.origin).name+' · 居民屋 +'+housing.capacity:
    progress?'居民屋 '+Math.floor(progress*100)+'%':'居民屋 · 待建';
   ctx.save();ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
   const w=ctx.measureText(msg).width+20;
   ctx.fillStyle='#142a23f2';ctx.fillRect(p.x-w/2,p.y-12,w,24);
   ctx.fillStyle='#ffdd98';ctx.fillText(msg,p.x,p.y);ctx.fillRect(p.x-w/2,p.y+11,w*progress,2);
   ctx.restore();
  }
  if(origin===null)return;
  box.hidden=false;
  const reason=selected&&check(selected);
  label(benefit,game.town(origin).name+' · 人口上限 +'+housing.capacity+' · 半径 +1');
  label(details,game.cost('house')+' 点 · 抵达后施工约 '+Math.ceil(housing.seconds/(1+game.bonus(origin)/100))+' 秒');
  confirm.disabled=!selected||!!reason;
  confirm.title=reason||(!selected?'先点选平地':'确认后扣除木材、石料和行动点');
  if(selected)outline(ctx,camp,selected,!!reason,true);
  const el=pointer&&document.elementFromPoint(pointer.x,pointer.y);
  tip.hidden=!el?.closest('#camp-map,[data-map]')||root.classList.contains('camp-drag');
  if(tip.hidden)return;
  const site=camp.unproject(pointer.x,pointer.y);
  // 两个像素范围内合并预览。放大后仍可微调地基，不吸附到旧位置。
  const same=selected&&Math.hypot(site.x-selected.x,site.z-selected.z)*camp.view.scale<2;
  const error=same?reason:check(site);
  if(!same)outline(ctx,camp,site,!!error,false);
  tip.classList.toggle('invalid',!!error);
  const trees=error?0:game.houseTrees(same?selected:site);
  const prompt=same?'已选地块 · 确认后动工':window.campBindings.text('select')+(selected?'改选此处':'选定此处');
  const center=game.town(origin).site,lot=same?selected:site;
  const distance=Math.hypot(lot.x-center.x,lot.z-center.z)/worldPerUnit;
  label(tip,error||prompt+' · 距聚点 '+distance.toFixed(1)+' 格'+(trees?' · 将伐 '+trees+' 棵':''));
  const gap=camp.view.scale*houseRadius+18;
  const left=pointer.x+gap+tip.offsetWidth>root.clientWidth-12?pointer.x-gap-tip.offsetWidth:pointer.x+gap;
  tip.style.left=Math.max(10,left)+'px';
  tip.style.top=Math.max(80,pointer.y-44)+'px';
 }
 function hint(){
  const error=selected&&check(selected);
  const key=window.campBindings.text('select');
  const trees=selected&&!error?game.houseTrees(selected):0;
  return error||key+(selected?'改选位置，确认建造后派工':'在已探明的平地自由选址')+
   (trees?' · 将伐 '+trees+' 棵':'')+' · '+window.campBindings.text('march')+'取消';
 }
 return {close,update,hint,pick,suggest,build,
  start(index,unit=null){close();origin=index;worker=unit},
  get active(){return origin!==null}
 };
}
