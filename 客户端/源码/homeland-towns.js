import {worldPerUnit} from './valley-size.js';
import {campProps,edge,treeKey,treeTrunks} from './homeland-trees.js';
import {createLocalMarch} from './homeland-march.js';
import {harvest} from './homeland-irrigation.js';
import {crosses,settlementLotReason,suggestLot,villageRadius} from './homeland-lots.js';
// 角色编号与行军、肖像、模型一一对应。每个聚点独立计算人口、生产槽与已到任人物。
export const residents = [
 {file:'guard',name:'河卫',sex:'men',cost:3,seconds:6,benefit:'迁居少耗 1 点'},
 {file:'scout',name:'勘河人',sex:'men',cost:2,seconds:4,benefit:'自动探路 · 勘察新址'},
 {file:'settler',name:'开拓者',sex:'women',cost:3,seconds:6,benefit:'携民定居 · 设立聚点'},
 {file:'trader',name:'渡口行商',sex:'men',cost:3,seconds:6,benefit:'生产少耗 1 点'},
 {file:'artisan',name:'治水工匠',sex:'men',cost:3,seconds:5,benefit:'开田疏沟快一倍'},
 {file:'farmer',name:'农耕者',sex:'women',cost:2,seconds:4,benefit:'独立开田 · 不占队伍'},
 {file:'workers',name:'劳作队',sex:'men',cost:3,seconds:5,benefit:'铺路 · 建场 · 建屋'}
];
export const housing={wood:20,stone:10,seconds:6,capacity:5};
export const sexName=sex=>sex==='women'?'女':'男';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const baseCapacity=12,homeRadius=4;
export const passengerCount=u=>u.passengers?u.passengers.men+u.passengers.women:0;
export const unitKey=(id,origin)=>origin*residents.length+id;

// 分邑田垄不旋转。先给林缘留出空隙，密林里找不到三块空地时才清理压住田垄的树。
function villagePlots(land,site,state){
 const plots=[],reserve=[];
 const banks=land.scatter?campProps(land).filter(p=>p.treeKey):[];
 const features=[...(land.features||[]),...state.outposts.filter(t=>t.site.custom).map(t=>t.site)]
  .filter(q=>distance(site,q)<11);
 const existing=[...state.plots,...state.outposts.flatMap(t=>t.plots)];
 const apart=p=>plots.every(q=>distance(q,p)>=2);
 function nearbyTrees(p){
  if(!land.scatter)return [];
  const w=p.w/2+.4,d=p.d/2+.4,near=[];
  function collect(t){
   if(Math.abs(t.x-p.x)<=w&&Math.abs(t.z-p.z)<=d&&!state.felled.has(treeKey(t)))near.push(t);
  }
  for(const t of banks)collect(t);
  // 共用渲染区块的树干缓存，跨区块的四角也要检查。
  for(let x=Math.floor((p.x-w)/edge)*edge;x<=p.x+w;x+=edge){
   for(let z=Math.floor((p.z-d)/edge)*edge;z<=p.z+d;z+=edge){
    for(const t of treeTrunks(land,x,z))collect(t);
   }
  }
  return near;
 }
 // 优先沿用旧村的近田。山谷较窄时在相邻方向的中间补查，最远的田角仍在初始建设圈内。
 for(const offset of [0,.5])for(const r of [3,3.8,4.6,5.4,6.2,7.2,8]){
  for(let j=0;j<24;j++){
   const a=Math.PI/12*(offset+(j%2?-(j+1)/2:j/2)),x=site.x+Math.sin(a)*r,z=site.z+Math.cos(a)*r;
   const y=land.ground(x,z),p={x,z,w:1.52,d:1.08,angle:0};
   if(!apart(p)||existing.some(q=>distance(q,p)<2)||features.some(q=>distance(q,p)<2.1))continue;
   if(distance(p,land.hub)<6.5)continue;
   if(state.houses.some(h=>distance(h.site,p)<2)||land.shelters.some(q=>distance(q,p)<1.7))continue;
   if(crosses(x,z,land.ditch,1.1)||state.canals.some(c=>crosses(x,z,c.path,1.1)))continue;
   if(crosses(x,z,land.trail,1.1)||state.roads.some(r=>crosses(x,z,r.path,1.15)))continue;
   let flat=true;
   for(const u of [-.8,0,.8])for(const v of [-.58,0,.58]){
    if(!land.passable(x+u,z+v,false)||Math.abs(land.ground(x+u,z+v)-y)>.32)flat=false;
   }
   if(!flat)continue;
   // 避树时优先选择能从村里直达的平地，减少农耕者绕河、绕山的次数。
   let direct=true;
   for(let d=1;direct&&d<r;d+=.2)direct=land.passable(site.x+(x-site.x)*d/r,site.z+(z-site.z)*d/r,false);
   const near=nearbyTrees(p);
   if(near.length||!direct){
    const trees=near.filter(t=>Math.abs(t.x-x)<=p.w/2+.08&&Math.abs(t.z-z)<=p.d/2+.08);
    reserve.push({p,trees,direct});
   }else plots.push(p);
   if(plots.length===3)return plots;
  }
 }
 // 只有需要绕行时才查村边的小范围路径，排除被峭壁包围的孤地。
 const bounds={minX:site.x-10,maxX:site.x+10,minZ:site.z-10,maxZ:site.z+10};
 let march;
 for(const {p,trees,direct} of reserve.sort((a,b)=>a.trees.length-b.trees.length||b.direct-a.direct)){
  if(!apart(p))continue;
  if(!direct){
   march??=createLocalMarch({...land,bounds},land.ground);
   if(march.query(site,p.x,p.z,state).error)continue;
  }
  plots.push(p);
  // 只记本局已清理的树干，不结算修路伐木收益。
  for(const t of trees)state.felled.set(treeKey(t),state.time);
  if(plots.length===3)break;
 }
 return plots;
}

export function createTowns(state,land){
 Object.assign(state,{index:0,name:'苇湾',site:land.hub,plots:[...land.plots],outposts:[],children:[],births:0});
 const town=(index=0)=>index===0?state:state.outposts[index-1];
 // 建设范围只认本邑已落成的新增建筑。地图距离和显示坐标按同一比例换算。
 function buildRadius(origin=0){
  if(!state.founded||!town(origin))return 0;
  const count=(n,b)=>n+Number(b.origin===origin&&b.progress===1);
  return (6+state.houses.reduce(count,0)+state.facilities.reduce(count,0))*worldPerUnit;
 }
 function inBuildRange(site,origin=0){
  const radius=buildRadius(origin);
  return radius>0&&!!site&&distance(site,town(origin).site)<=radius+1e-9;
 }
 function rangeError(site,origin=0){
  return inBuildRange(site,origin)?'':'超出'+town(origin).name+'建设范围，请先在圈内建造';
 }
 const has=(id,origin=0)=>state.units.some(unit=>unit.origin===origin&&unit.id===id);
 const price=(id,origin=0)=>residents[id].cost-(has(3,origin)?1:0);
 const count=(origin=0)=>{
  const {men,women}=town(origin).population;
  return men+women+town(origin).children.length;
 };
 // 出队人物与随行平民仍占用原籍名额，避免旅途中出生的孩子占掉回乡床位。首队免占名额。
 const travelling=(origin=0)=>state.units.reduce((n,u)=>n+(u.origin===origin?passengerCount(u):0),0);
 const deployed=(origin=0)=>state.units.reduce((n,u)=>n+(u.origin===origin?Number(!u.initial)+passengerCount(u):0),0);
 const used=(origin=0)=>count(origin)+deployed(origin);
 const capacity=(origin=0)=>{
  if(!state.founded)return 0;
  const {fields,watered}=harvest(state,town(origin));
  const rooms=state.houses.filter(h=>h.origin===origin&&h.progress===1).length*housing.capacity;
  return baseCapacity+rooms+fields*4+watered*2+(origin?0:state.moved*2);
 };
 const bonus=(origin=0)=>Math.floor(Math.max(0,used(origin)-town(origin).children.length-10)/4)*5;
 function capacityHint(origin=0){
  if(used(origin)<capacity(origin))return '生产时居民转为在外单位，仍占人口名额';
  return '建居民屋 +'+housing.capacity+' 人，开田 +4 人，灌溉田 +6 人';
 }
 function productionReason(id,origin=0){
  const t=town(origin);
  if(!state.founded||!t)return '请先建立聚点';
  if(!Number.isInteger(id)||!residents[id])return '没有这种人物';
  if(deployed(origin)>=capacity(origin))return '在外单位已达人口上限';
  if(t.production)return '聚点正在生产';
  const {sex}=residents[id];
  if(t.population[sex]<1)return '缺少成年'+sexName(sex)+'平民，请等孩子成年';
  // 随行队伍落户前需留一对成人。平时已有同一性别的孩子可接替最后一位成人。
  if(t.population[sex]===1&&(travelling(origin)||!t.children.some(c=>c.sex===sex)))return '需留一名'+sexName(sex)+'平民成家';
  if(state.ap<price(id,origin))return '需要 '+price(id,origin)+' 点行动点';
  return '';
 }
 function produce(id,origin=0){
  const error=productionReason(id,origin);
  if(error)return error;
  const paid=price(id,origin),duration=residents[id].seconds;
  state.ap-=paid;
  town(origin).production={id,paid,duration,remaining:duration,progress:0};
  return '';
 }
 function cancelProduction(origin=0){
  const t=town(origin);
  if(!t?.production)return;
  state.ap=Math.min(5,state.ap+t.production.paid);
  t.production=null;
 }
 function spawn(t){
  const {x,z}=t.site;
  const places=t.index?[]:[0,-.89,.89,-1.78,1.65].map(dx=>({x:x+dx,z:.12}));
  const homes=land.homes.map((p,i)=>i<state.moved?land.shelters[i]:p);
  const project=p=>p.z*Math.sin(.88)-(land.ground?.(p.x,p.z)??0)*Math.cos(.88);
  const units=state.units.filter(p=>distance(t.site,p)<10);
  const spaced=p=>units.every(u=>Math.abs(u.x-p.x)>.77||Math.abs(project(u)-project(p))>.87);
  function clear(p){
   if(land.passable&&!land.passable(p.x,p.z,false))return false;
   if(!t.index&&Math.abs(p.x-x)<1.1&&Math.abs(p.z-z)<1.1)return false;
   if(homes.some(h=>distance(h,p)<.79))return false;
   if(state.houses.some(h=>distance(h.site,p)<.91))return false;
   return t.plots.every(f=>Math.abs(p.x-f.x)>f.w/2+.2||Math.abs(p.z-f.z)>f.d/2+.2);
  }
  // 先在门前列队，再沿院外依次寻找空地。按镜头俯角留出点选空间。
  for(let r=t.index?1.45:1.8;r<8;r+=.65){
   const steps=Math.ceil(r*8);
   for(let i=0;i<steps;i++){
    const a=2*i*Math.PI/steps;
    places.push({x:x+r*Math.sin(a),z:z+r*Math.cos(a)});
   }
   for(const p of places)if(clear(p)&&spaced(p))return p;
   places.length=0;
  }
  return {x,z:z+1.4};
 }
 function addUnit(id,origin,initial=false){
  const t=town(origin),base=unitKey(id,origin);
  let key=base;
  while(state.units.some(u=>u.key===key))key+=1000;
  const start=initial&&!origin?{x:t.site.x+1.02,z:.13}:spawn(t);
  const unit={id,origin,initial,sex:residents[id].sex,key,...start,yaw:.18,ap:5,moving:false,resting:false,target:null,path:[]};
  state.units.push(unit);return unit;
 }
 function train(t,dt){
  const item=t.production;
  if(!item)return;
  item.remaining=Math.max(0,item.remaining-dt);
  item.progress=1-item.remaining/item.duration;
  if(item.remaining>1e-9)return;
  t.production=null;
  const id=item.id,origin=t.index,{sex}=residents[id];
  // 同一聚点只有一个生产槽。直到人物到任前，村民仍保留在原住处。
  t.population[sex]--;
  addUnit(id,origin);
 }
 function nearestVillage(unit,position=unit){
  if(unit?.id!==2)return;
  let best;
  for(const p of land.features||[]){
   if(p.kind!=='village'||state.outposts.some(t=>t.site===p))continue;
   if(!best||distance(position,p)<distance(position,best))best=p;
  }
  return best;
 }
 const isSettler=u=>u?.id===2&&state.units.includes(u);
 const atHome=u=>isSettler(u)&&!u.target&&!u.job&&distance(u,town(u.origin).site)<=homeRadius;
 function homeGate(unit,march){
  if(!isSettler(unit))return;
  const {x,z}=town(unit.origin).site;
  // 苇湾中心禁止通行，门前如有民屋，再找附近能抵达的落脚点。
  for(let r=unit.origin?1.36:1.18;r<=homeRadius;r+=.7){
   for(let i=0;i<12;i++){
    const a=i*Math.PI/6,p={x:x+r*Math.sin(a),z:z+r*Math.cos(a)};
    if(!march?.query(unit,p.x,p.z,state).error)return p;
   }
  }
 }
 // 在训者仍算在村，分户时预先为其留位，并为原邑保留一对成年人。
 function limits(origin){
  const {population,production}=town(origin),pending=residents[production?.id]?.sex;
  const spare=sex=>Math.max(0,Math.min(baseCapacity-1,population[sex]-Number(pending===sex)-1));
  return {men:spare('men'),women:spare('women'),capacity:baseCapacity};
 }
 function movingPairs(origin){
  const {men,women}=limits(origin);
  return Math.min(2,men,women);
 }
 function settlerLimits(unit){
  return isSettler(unit)?limits(unit.origin):{men:0,women:0,capacity:baseCapacity};
 }
 function loadReason(unit,group){
  if(!isSettler(unit))return '请先选中开拓者';
  if(unit.passengers)return '已携带平民，请先送回原邑';
  if(!atHome(unit))return '请先回到所属聚点，再带上平民';
  const {men,women}=group||{},max=settlerLimits(unit);
  if(!Number.isInteger(men)||!Number.isInteger(women)||men<1||women<1)return '随行平民至少男、女各一人';
  if(men+women>max.capacity)return '新聚点最多容纳 '+max.capacity+' 人';
  if(men>max.men||women>max.women)return '请为在训者留位，并在原邑保留一对成年平民';
  return '';
 }
 function loadSettlers(unit,group){
  const error=loadReason(unit,group);
  if(error)return error;
  const {men,women}=group,{population}=town(unit.origin);
  population.men-=men;population.women-=women;
  unit.passengers={men,women};
  return '';
 }
 function unloadSettlers(unit){
  if(!isSettler(unit)||!unit.passengers)return '开拓者没有随行平民';
  if(!atHome(unit))return '请回到所属聚点再安置平民';
  const {men,women}=unit.passengers,{population}=town(unit.origin);
  population.men+=men;population.women+=women;
  unit.passengers=null;
  return '';
 }
 function settlementSite(unit,position=unit){
  if(!isSettler(unit)||!Number.isFinite(position?.x)||!Number.isFinite(position?.z))return;
  const site=nearestVillage(unit,position);
  if(site&&distance(position,site)<=2.25)return site;
  return {x:position.x,z:position.z,kind:'village',r:villageRadius,custom:true,name:'新邑 '+(state.outposts.length+1)};
 }
 function suggestSettlement(unit,known,march){
  if(isSettler(unit)&&!unit.job&&known&&march)return suggestLot(land,state,unit,known,march);
 }
 function settleReason(unit,candidate,trees){
  if(!isSettler(unit))return '请先选中开拓者';
  if(unit.job)return '开拓者正在转移住户';
  if(!candidate&&unit.target)return '请等开拓者抵达新址';
  const site=settlementSite(unit,candidate);
  if(!site)return '请先选择定居位置';
  if(site.custom){
   if(!unit.passengers)return '请从所属聚点带上平民，或前往旧村设邑';
   const error=settlementLotReason(land,state,site,trees);
   if(error)return error;
  }else if(!unit.passengers&&!movingPairs(unit.origin))return town(unit.origin).name+'需有两对成年平民，迁出后留一对';
  if(state.ap<3)return '设立聚点需要 3 点行动点';
  return '';
 }
 function settle(unit){
  const trees=[],error=settleReason(unit,undefined,trees);
  if(error)return error;
  for(const tree of trees)state.felled.set(treeKey(tree),state.time);
  const site=settlementSite(unit),plots=villagePlots(land,site,state);
  // 未携民时仅旧村可就近分户。已随行的平民在出发时就从原邑转出，不再扣除。
  let population=unit.passengers;
  if(!population){
   const pairs=movingPairs(unit.origin),source=town(unit.origin);
   source.population.men-=pairs;source.population.women-=pairs;
   population={men:pairs,women:pairs};
  }
  unit.passengers=null;
  state.ap-=3;
  state.outposts.push({index:state.outposts.length+1,name:site.name,site,plots,fields:plots.map(()=>0),
   population,children:[],births:0,production:null});
  addUnit(6,state.outposts.length,true);
  return '';
 }
 return {town,buildRadius,inBuildRange,rangeError,has,price,count,deployed,travelling,used,capacity,bonus,capacityHint,movingPairs,
   produce,productionReason,cancelProduction,train,nearestVillage,settle,addUnit,atHome,homeGate,settlerLimits,
   loadReason,loadSettlers,unloadSettlers,settlementSite,suggestSettlement,settleReason};
}
