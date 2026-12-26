import {villageRadius} from './homeland-dimensions.js';

// 迁出前的选择只保存在界面里。装载、返乡、定居都交给同一套人口规则核算。
const sexes=[['men','男'],['women','女']];
const write=(el,str)=>{if(el.textContent!==String(str))el.textContent=str};
const sum=p=>p.men+p.women;
const together=p=>p.men===p.women?p.men+' 对':sum(p)+' 人';
export const migrationPanel=`
 <div id="camp-migration" hidden>
  <div class="camp-origin"><strong></strong><small></small></div>
  <div id="camp-numbers">
   ${sexes.map(([k,s])=>`<div><label for="party-${k}">${s}</label>
    <button data-less="${k}" aria-label="减少随行${s}平民">−</button>
    <output id="party-${k}"></output>
    <button data-more="${k}" aria-label="增加随行${s}平民">＋</button>
   </div>`).join('')}
  </div>
  <button id="camp-load">带上平民</button>
  <button id="camp-drop">送回原邑</button>
  <button id="camp-recommend">推荐新址</button>
  <button id="camp-outpost">在此定居 · 3 点</button>
 </div>`;

export function bindMigration(root,read,refresh,inform){
 const $=id=>root.querySelector('#'+id);
 const panel=$('camp-migration'),load=$('camp-load'),drop=$('camp-drop'),found=$('camp-outpost');
 const controls=$('camp-numbers'),special=$('camp-special');
 const choices=new WeakMap(),suggest=$('camp-recommend');
 let recommendation;
 const isVillage=(game,u)=>{
  const village=game.nearestVillage(u);
  return village&&Math.hypot(village.x-u.x,village.z-u.z)<=2.25;
 };
 function choice(game,u){
  const max=game.settlerLimits(u);
  if(!choices.has(u)){
   const pairs=Math.min(2,max.men,max.women);
   choices.set(u,{men:pairs,women:pairs});
  }
  const p=choices.get(u);
  for(const [k] of sexes)p[k]=Math.min(max[k],Math.max(1,p[k]));
  return p;
 }
 function on(button,fn){
  button.onclick=()=>{
   const {game,u,march}=read();
   if(u?.id!==2||u.job||u.target)return;
   const error=fn(game,u,march);
   if(error)inform(error);
   refresh();
  };
 }
 for(const [key] of sexes)for(const [prefix,delta] of [['less',-1],['more',1]]){
  on(controls.querySelector('[data-'+prefix+'='+key+']'),(game,u)=>{choice(game,u)[key]+=delta});
 }
 on(load,(game,u)=>game.loadSettlers(u,{...choice(game,u)}));
 on(drop,(game,u,march)=>{
  if(game.atHome(u))return game.unloadSettlers(u);
  const gate=game.homeGate(u,march);
  if(!gate)return '回乡路被阻，请在聚点附近选择落脚处';
  return march.send(u,gate.x,gate.z,game.state);
 });
 function settle(game,u){
  const {openTown,chart,removeUnitTag}=read();
  const site=game.settlementSite(u);
  if(!site||!chart.explored(site))return '请先探索这片土地';
  const before=game.state.felled.size;
  const error=game.settle(u);
  if(error)return error;
  const i=game.state.outposts.length;
  const trees=game.state.felled.size-before;
  removeUnitTag(u.key);
  openTown(i);
  inform('开拓者已转为平民 · '+game.town(i).name+' 共 '+game.count(i)+' 人'+(trees?' · 伐木 '+trees+' 棵':''));
 }
 on(found,settle);
 on(suggest,(game,u,march)=>{
  if(!u.passengers)return;
  const {chart,camp}=read();
  if(recommendation?.unit===u){
   const {p}=recommendation;
   recommendation=null;
   return game.settleReason(u,p)||march.send(u,p.x,p.z,game.state);
  }
  const p=game.suggestSettlement(u,chart.explored,march);
  if(!p)return '附近没有可达的已探明新址，请让勘河人先探路';
  camp.place(p.x,p.z);
  recommendation={p,unit:u};
  inform('已标出推荐新址，点「前往新址」出发',3);
 });
 // 保留寻访村落快捷入口，就近出发时采用玩家选定的人数。行军失败则立即还原。
 function visit(game,u,march){
  const site=game.nearestVillage(u);
  if(!site)return '附近没有可入驻的村落';
  if(isVillage(game,u))return settle(game,u);
  const take=!u.passengers&&game.atHome(u)&&!game.loadReason(u,choice(game,u));
  if(take){
   const error=game.loadSettlers(u,{...choice(game,u)});
   if(error)return error;
  }
  const error=march.send(u,site.x,site.z,game.state);
  if(error&&take)game.unloadSettlers(u);
  if(!error)inform('已出发，抵达村落后可设立聚点');
  return error;
 }
 function show(game,u){
  const party=u?.passengers;
  const home=u?.id===2&&game.atHome(u);
  const picking=home&&!party;
  if(recommendation&&(recommendation.unit!==u||!party||u.target))recommendation=null;
  if(u?.id===2&&u.job)special.disabled=true;
  panel.hidden=u?.id!==2||!!u.job;
  if(panel.hidden)return;
  const source=game.town(u.origin);
  const arrived=!u.target&&isVillage(game,u);
  const title=panel.querySelector('strong'),hint=panel.querySelector('small');
  controls.hidden=load.hidden=!picking;
  drop.hidden=picking;
  drop.disabled=!!u.target;
  write(drop,home?'平民归户':'返回'+source.name);
  found.hidden=!party||arrived;
  suggest.hidden=!party||!!u.target;
  write(suggest,recommendation?'前往新址':'推荐新址');
  const error=party&&!u.target?game.settleReason(u):'';
  found.title=error;found.disabled=!!error||!!u.target;
  if(picking){
   const p=choice(game,u),max=game.settlerLimits(u),err=game.loadReason(u,p);
   for(const [k] of sexes){
    write($('party-'+k),p[k]);
    controls.querySelector('[data-less='+k+']').disabled=p[k]<=1;
    controls.querySelector('[data-more='+k+']').disabled=p[k]>=max[k]||sum(p)>=max.capacity;
   }
   write(title,'含开拓者共 '+(sum(p)+1)+' 人落户');
   write(hint,err||source.name+'留守　男 '+(source.population.men-p.men)+'　女 '+(source.population.women-p.women));
   write(load,'带上 '+sum(p)+' 人');
   load.disabled=!!err;load.title=err||'随行平民最多 '+max.capacity+' 人，连同开拓者在新聚点落户。途中口粮由原邑供应。';
  }else{
   write(title,party?'随行 '+sum(party)+' 人　男 '+party.men+'　女 '+party.women:'尚未携带平民');
   write(hint,arrived?game.settleReason(u)||'含开拓者共 '+(1+(party?sum(party):game.movingPairs(u.origin)*2))+' 人落户':!party?'回到'+source.name+'接人后可另选平地定居':u.target?'随队行军 · 口粮由原邑供应':
    error||'可在此定居 · 含开拓者共 '+(sum(party)+1)+' 人');
  }
  const pairs=game.movingPairs(u.origin);
  const group=party?together(party):pairs+' 对';
  write(special,arrived?'设立聚点 · 迁出 '+group+' · 3 点':u.target?'行军中':'寻访村落');
  special.disabled=!!u.target||!game.nearestVillage(u)||arrived&&!!game.settleReason(u);
  special.title=arrived?game.settleReason(u)||'开拓者和随行平民一起落户':picking&&!load.disabled?
   '按上方人数带上平民，自动前往最近村落':'前往最近的村落';
 }
 // 没有探明的地面不显示可居住性。实际到达后还会再次校验。
 function preview(ctx,camp,chart,game,u,pointer){
  if(!u?.passengers||u.job)return;
  if(recommendation?.unit===u){
   const at=camp.screen(recommendation.p,.04);
   ctx.save();ctx.lineWidth=2.5;ctx.strokeStyle='#ffda86';ctx.fillStyle='#f1b53744';
   ctx.beginPath();ctx.ellipse(at.x,at.y,villageRadius*at.scale,villageRadius*at.scale*camp.view.depth,0,0,Math.PI*2);
   ctx.stroke();ctx.fill();
   ctx.textAlign='center';ctx.font='bold 15px sans-serif';
   ctx.fillStyle='#162924ee';ctx.fillRect(at.x-43,at.y-14,86,28);
   ctx.fillStyle='#ffdf8d';ctx.fillText('推荐新址',at.x,at.y+5);ctx.restore();
  }
  if(!pointer||root.classList.contains('camp-drag'))return;
  if(!document.elementFromPoint(pointer.x,pointer.y)?.matches('#camp-map'))return;
  const p=camp.unproject(pointer.x,pointer.y);
  if(recommendation?.unit===u&&Math.hypot(p.x-recommendation.p.x,p.z-recommendation.p.z)<villageRadius+.05)return;
  if(!chart.explored(p))return;
  const site=game.settlementSite(u,p);
  if(!site||!chart.explored(site))return;
  const error=game.settleReason(u,p),at=camp.screen(site,.03);
  const message=error||window.campBindings.text('march')+'前往 · '+(site.custom?'适合定居':'可入驻村落');
  ctx.save();
  ctx.beginPath();ctx.ellipse(at.x,at.y,villageRadius*at.scale,villageRadius*at.scale*camp.view.depth,0,0,2*Math.PI);
  ctx.lineWidth=1.6;ctx.strokeStyle=error?'#ec9674':'#edd18d';ctx.setLineDash([7,4]);ctx.stroke();
  ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  const w=ctx.measureText(message).width+20;
  const x=Math.min(root.clientWidth-w/2-8,Math.max(w/2+8,pointer.x)),y=pointer.y-36;
  ctx.fillStyle='#162924ed';ctx.fillRect(x-w/2,y-13,w,26);
  ctx.fillStyle=error?'#ffb594':'#ffdf8d';ctx.fillText(message,x,y);
  ctx.restore();
 }
 return {show,visit,preview};
}
