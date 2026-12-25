import {campProps} from './homeland-trees.js';

const building=new Set(['found','road','house','build','canal']);
const near=(a,b,r)=>(a.x-b.x)**2+(a.z-b.z)**2<r*r;

// 泊位和本局的独木舟共用坐标。地貌随镜头，脚步和劳作随队伍。
export function createHomelandSound(land,camp,chart){
 const boat=campProps(land).find(p=>p.id==='canoe');
 const view=camp.view,felled=new WeakMap();
 let center,revision,scene,candidate,rites,grain,units;
 let next=0,step=0,work=0,paddle=0,store=0,lid=Infinity,lastFoot;
 function landscape(s,shrouded){
  if(!center||revision!==view.revision){
   center=camp.unproject(view.w*view.scale/2,view.h*view.scale*view.depth/2);
   revision=view.revision;
  }
  if(shrouded&&!chart.explored(center))return 'river';
  if(s.founded){
   for(const town of [s,...s.outposts]){
    if(near(center,town.site,1.5))return 'hearth';
    if(town.plots.some((p,i)=>town.fields[i]===1&&near(center,p,1.45)))return 'field';
   }
  }
  const {x,z}=center,type=land.biome(x,z),shore=land.shore(x,z);
  if(type==='ford'||shore<-.85)return 'rapids';
  if(type==='water'||type==='marsh'||shore<1.4)return 'river';
  return type==='plain'?'field':'forest';
 }
 function volume(p){
  const edge=Math.max(Math.abs(p.x-view.x)*2/view.w,
   Math.abs(p.z-view.z-land.ground(p.x,p.z)*view.rise/view.depth)*2/view.h);
  return edge>1?0:Math.max(.2,(1-.65*edge)*Math.min(1,16/view.w));
 }
 return function listen(s,shrouded,resume){
  const sound=window.xiaSound,t=s.time;
  if(!sound||!resume&&t<next)return;
  next=t+.15;
  const area=landscape(s,shrouded);
  // 快速拖动略过的地形不切音。恢复游戏时重新送出当前环境。
  if(resume||!scene||area!==scene&&area===candidate){
   scene=area;sound.ambience(area);
  }
  candidate=area;
  const {ledger,stock}=s.stores;
  // 首帧只记基准，读档不会重放既有聚点的落成声。
  if(ledger.rites>rites)sound.effect('chime');
  else if(s.units.length>units)sound.effect('tally',.75);
  rites=ledger.rites;units=s.units.length;
  const nearby=area==='hearth'||area==='field';
  if(stock.grain>grain&&t>=store&&nearby){
   sound.effect('grain',.55);lid=t+4;store=t+35;
  }
  grain=stock.grain;
  if(t>=lid){
   if(nearby)sound.effect('lid',.55);
   lid=Infinity;
  }
  if(t>=paddle&&boat&&area==='river'&&near(center,boat,2.1)){
   sound.effect('paddle',.45);paddle=t+18;
  }
  // 同屏多人只取近处的一组脚步和一组劳作声。计时用游戏时钟，休整、暂停不补播。
  let foot,footGain=0,task,taskGain=0;
  function actor(u,job){
   const working=job?.phase==='work'&&building.has(job.kind);
   const tilling=u.tilling?.progress>0&&!u.target&&!u.tilling.waiting;
   if(!working&&!tilling&&(!u.moving||u.resting))return;
   const gain=volume(u);
   if(!gain)return;
   if(working||tilling){
    const cut=working&&job.kind!=='found'&&job.felled>(felled.get(job)||0);
    if(cut)felled.set(job,job.felled);
    if(gain>taskGain){
     task=cut||tilling?'branch':'stake';taskGain=gain;
    }
    return;
   }
   if(gain<=footGain)return;
   const {x,z}=u,type=land.biome(x,z);
   if(boat&&near(u,boat,1.4))foot='dock';
   else if(type==='ford'||type==='marsh'&&land.shore(x,z)<.35)foot='wade';
   else if(u.autoExplore||job?.kind==='survey'&&job.phase==='work')foot='branch';
   else foot='leaves';
   footGain=gain;
  }
  if(s.party&&!s.founded)actor(s.party,s.job);
  for(const u of s.units)actor(u,u.job);
  if(task&&t>=work){
   sound.effect(task,taskGain);work=t+3.1;
  }
  // 渡口较窄，踏上栈道或涉水时不必等上一段陆地脚步播完。
  const crossing=foot==='dock'||foot==='wade';
  if(foot&&(t>=step||crossing&&foot!==lastFoot)){
   sound.effect(foot,footGain);lastFoot=foot;step=t+(foot==='wade'?3.2:2.1);
  }
 };
}
