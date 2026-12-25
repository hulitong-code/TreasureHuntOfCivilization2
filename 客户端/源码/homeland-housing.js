import {housing} from './homeland-towns.js';
import {houseDoor,houseRadius} from './homeland-march.js';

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
   const at=camp.screen({x:site.x+x,z:site.z+z},h);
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
 let worker=null,selected=null,mist=true;
 function close(){
  worker=selected=null;box.hidden=tip.hidden=true;
 }
 function check(site){
  if(mist&&!chart.explored(site))return '请先派队伍探索此处';
  return game.reason('house',site,worker);
 }
 function pick(point){
  const site=camp.unproject(point.x,point.y);
  const error=check(site);
  selected=error?null:site;
  if(error)inform(error,1.25);
 }
 function suggest(){
  if(!worker)return;
  // 从队伍附近向外找，避开已选位置。仍由玩家确认，寻址不消耗库存。
  for(let i=0;i<350;i++){
   const a=i*2.4,r=1.12+Math.sqrt(i)*.34;
   const site={x:worker.x+r*Math.sin(a),z:worker.z+r*Math.cos(a)};
   if(selected&&Math.hypot(site.x-selected.x,site.z-selected.z)<1.55||check(site))continue;
   const world={...state,houses:[...state.houses,{site}]};
   if(march.query(worker,site.x,site.z+houseDoor,world).error)continue;
   selected=site;camp.place(site.x,site.z-.9);return;
  }
  inform('附近没有合适的空地，请先向外探索');
 }
 function build(){
  if(!worker||!selected)return;
  const error=check(selected)||game.issue('house',selected,march,worker);
  if(error)return inform(error);
  // 底栏恢复时，把工地和门前的劳作队一起留在可见区域。
  const at=camp.screen(selected);
  camp.pan(root.clientWidth*.5-at.x,root.clientHeight*.46-at.y);
  close();
 }
 function update(ctx,pointer,shrouded){
  mist=shrouded;
  for(const house of state.houses){
   const {site,progress}=house,p=camp.screen(site,1.15);
   if(progress===0)outline(ctx,camp,site,false,true);
   const hovered=pointer&&Math.hypot(pointer.x-p.x,pointer.y-p.y-.49*p.scale)<.56*p.scale;
   if(progress===1&&(!hovered||worker))continue;
   const msg=progress===1?game.town(house.origin).name+' · 居民屋 +'+housing.capacity:
    progress?'居民屋 '+Math.floor(progress*100)+'%':'居民屋 · 待建';
   ctx.save();ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
   const w=ctx.measureText(msg).width+20;
   ctx.fillStyle='#142a23f2';ctx.fillRect(p.x-w/2,p.y-12,w,24);
   ctx.fillStyle='#ffdd98';ctx.fillText(msg,p.x,p.y);ctx.fillRect(p.x-w/2,p.y+11,w*progress,2);
   ctx.restore();
  }
  if(!worker)return;
  box.hidden=false;
  const origin=worker.origin,reason=selected&&check(selected);
  label(benefit,game.town(origin).name+' · 人口上限 +'+housing.capacity+' · 可成家');
  label(details,game.cost('house')+' 点 · 抵达后施工约 '+Math.ceil(housing.seconds/(1+game.bonus(origin)/100))+' 秒');
  confirm.disabled=!selected||!!reason;
  confirm.title=reason||(!selected?'先点选平地':'确认后扣除木材、石料和行动点');
  if(selected)outline(ctx,camp,selected,!!reason,true);
  const el=pointer&&document.elementFromPoint(pointer.x,pointer.y);
  tip.hidden=!el?.closest('#camp-map,[data-map]')||root.classList.contains('camp-drag');
  if(tip.hidden)return;
  const site=camp.unproject(pointer.x,pointer.y);
  const same=selected&&Math.hypot(site.x-selected.x,site.z-selected.z)<.12;
  const error=same?reason:check(site);
  if(!same)outline(ctx,camp,site,!!error,false);
  tip.classList.toggle('invalid',!!error);
  label(tip,error||(same?'已选地块 · 确认后动工':window.campBindings.text('select')+(selected?'改选此处':'选定此处')));
  const gap=camp.view.scale*houseRadius+18;
  const left=pointer.x+gap+tip.offsetWidth>root.clientWidth-12?pointer.x-gap-tip.offsetWidth:pointer.x+gap;
  tip.style.left=Math.max(10,left)+'px';
  tip.style.top=Math.max(80,pointer.y-44)+'px';
 }
 function hint(){
  const error=selected&&check(selected);
  return error||(selected?'已选定地块，可改选或确认建造':'选择已探明的平地，避开树木、田地和道路')+' · '+window.campBindings.text('march')+'取消';
 }
 return {close,update,hint,pick,suggest,build,start(u){close();worker=u},get active(){return !!worker}};
}
