import {facilities} from './homeland-deposits.js';

const dist=(a,b)=>(b.x-a.x)**2+(b.z-a.z)**2;
export const readyCrew=(u,index)=>u.id===6&&u.origin===index&&!u.job&&!u.target;

// 以本邑为中心逐环选址。派工仍走手动建造的校验和扣款流程，只有可达的工地才能开工。
export function dispatchBuilding(game,land,march,chart,index,kind){
 const s=game.state,t=game.town(index),house=kind==='house';
 if(!s.founded||!t)return '请先建立聚点';
 if(!house&&!Object.hasOwn(facilities,kind))return '请选择建筑';
 const crews=s.units.filter(u=>readyCrew(u,index));
 if(!crews.length)return '本聚点暂无空闲劳作队';
 const order=house?'house':'build',blocked=game.reason(order,undefined,crews[0]);
 if(blocked)return blocked;
 function start(site){
  if(game.reason(order,site,crews[0]))return false;
  crews.sort((a,b)=>dist(a,site)-dist(b,site));
  for(const u of crews)if(!game.issue(order,site,march,u))return true;
  return false;
 }
 if(house){
  for(let i=0;i<1450;i++){
   const a=i*2.39996323,r=Math.sqrt(1.8**2+i*.044);
   const site={x:t.site.x+r*Math.sin(a),z:t.site.z+r*Math.cos(a)};
   if(s.units.some(u=>dist(site,u)<1)||!chart.explored(site))continue;
   if(start(site))return '';
  }
  return '附近没有可用宅地，请继续探索或派劳作队手动选址';
 }
 // 优先本邑附近已探明的产地。尚未探明时，队伍直接前往最近的可用产地，沿途正常揭雾。
 const sites=land.features.filter(p=>p.kind===kind&&!s.facilities.some(f=>f.site===p));
 const score=p=>Math.sqrt(dist(p,t.site))+(chart.known(p)?0:3);
 sites.sort((a,b)=>score(a)-score(b));
 for(const p of sites)if(start(p))return '';
 return '没有可达的空闲'+facilities[kind].material+'产地';
}
