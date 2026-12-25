import {facilities} from './homeland-deposits.js';
import {houseDoor} from './homeland-march.js';

const dist=(a,b)=>(b.x-a.x)**2+(b.z-a.z)**2;
export const readyCrew=(u,index)=>u.id===6&&u.origin===index&&!u.job&&!u.target;
const idleCrews=(game,index)=>game.state.units.filter(u=>readyCrew(u,index));

// 住房预览只查路线，不派人、不占地。聚点选址时按距离寻找能到达屋门的本邑劳作队。
export function planHouse(game,march,chart,index,site,worker=null){
 const crews=worker?[worker]:idleCrews(game,index);
 if(!crews.length)return {error:'本聚点暂无空闲劳作队'};
 if(!site)return {error:'请先选择建屋位置'};
 if(!chart.explored(site))return {error:'请先派队伍探索此处'};
 const blocked=game.reason('house',site,crews[0]);
 if(blocked)return {error:blocked};
 const s=game.state,world={...s,houses:[...s.houses,{site}]};
 crews.sort((a,b)=>dist(a,site)-dist(b,site));
 for(const crew of crews){
  if(!march.query(crew,site.x,site.z+houseDoor,world).error)return {site,crew};
 }
 return {error:'劳作队无法抵达屋门，请另选空地'};
}

// 推荐位置只用于预览。聚点入口从院外开始查找，直接派工时从指定队伍身边开始。
export function suggestHouse(game,march,chart,index,worker=null,previous=null){
 const center=worker||game.town(index).site;
 const crew=worker||game.state.units.find(u=>readyCrew(u,index));
 if(!crew)return {error:'本聚点暂无空闲劳作队'};
 const error=game.reason('house',undefined,crew);
 if(error)return {error};
 for(let i=0;i<(worker?350:1450);i++){
  const a=i*2.39996323,r=worker?1.12+Math.sqrt(i)*.34:Math.sqrt(1.8**2+i*.044);
  const site={x:center.x+r*Math.sin(a),z:center.z+r*Math.cos(a)};
  if(previous&&dist(site,previous)<1.55**2||game.state.units.some(u=>dist(site,u)<1))continue;
  const plan=planHouse(game,march,chart,index,site,worker);
  if(!plan.error)return plan;
 }
 return {error:'附近没有合适的空地，请先向外探索'};
}

// 只有木石工场按已探明的产地直接派工。
export function dispatchFacility(game,march,index,kind){
 const t=game.town(index);
 if(!game.state.founded||!t)return '请先建立聚点';
 if(!Object.hasOwn(facilities,kind))return '请选择木材或石料产地';
 const crews=idleCrews(game,index);
 if(!crews.length)return '本聚点暂无空闲劳作队';
 const blocked=game.reason('build',undefined,crews[0]);
 if(blocked)return blocked;
 const sites=game.buildSites(kind);
 if(!sites.length)return game.depositHint(kind);
 sites.sort((a,b)=>dist(a,t.site)-dist(b,t.site));
 for(const site of sites){
  crews.sort((a,b)=>dist(a,site)-dist(b,site));
  for(const u of crews)if(!game.issue('build',site,march,u))return '';
 }
 return '没有可达的空闲'+facilities[kind].material+'产地';
}
