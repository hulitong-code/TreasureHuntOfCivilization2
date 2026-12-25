import {worldPerUnit} from './valley-size.js';
import {campProps,edge,treeKey,treeTrunks} from './homeland-trees.js';
import {createLocalMarch} from './homeland-march.js';
// 角色编号与行军、肖像、模型一一对应。每个聚点独立计算人口、生产槽与已到任人物。
export const residents = [
 {file:'guard',name:'河卫',sex:'men',cost:3,seconds:6,benefit:'迁居少耗 1 点'},
 {file:'scout',name:'勘河人',sex:'men',cost:2,seconds:4,benefit:'自由越野 · 勘察新址'},
 {file:'settler',name:'迁居队',sex:'women',cost:3,seconds:6,benefit:'设立聚点 · 转移住户'},
 {file:'trader',name:'渡口行商',sex:'men',cost:3,seconds:6,benefit:'生产少耗 1 点'},
 {file:'artisan',name:'治水工匠',sex:'men',cost:3,seconds:5,benefit:'开田疏沟快一倍'},
 {file:'farmer',name:'农耕者',sex:'women',cost:2,seconds:4,benefit:'独立开田 · 不占队伍'},
 {file:'workers',name:'劳作队',sex:'men',cost:3,seconds:5,benefit:'铺路 · 建场 · 建屋'}
];
export const housing={wood:20,stone:10,seconds:6,capacity:5};
export const sexName=sex=>sex==='women'?'女':'男';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const unitKey=(id,origin)=>origin*residents.length+id;

// 分邑田垄不旋转。先给林缘留出空隙，密林里找不到三块空地时才清理压住田垄的树。
function villagePlots(land,site,state){
 const plots=[],reserve=[];
 const banks=land.scatter?campProps(land).filter(p=>p.treeKey):[];
 const features=land.features.filter(q=>distance(site,q)<11);
 const existing=[...land.plots,...state.outposts.flatMap(t=>t.plots)];
 const apart=p=>plots.every(q=>distance(q,p)>=2);
 function nearbyTrees(p){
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
   if(state.houses.some(h=>distance(h.site,p)<2))continue;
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
 Object.assign(state,{index:0,name:'苇湾',site:land.hub,plots:land.plots,outposts:[],children:[],births:0});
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
 // 生产是把在村居民转为在外单位，不释放人口名额。每座聚点自带的首队免占名额。
 const deployed=(origin=0)=>state.units.reduce((n,u)=>n+Number(u.origin===origin&&!u.initial),0);
 const used=(origin=0)=>count(origin)+deployed(origin);
 const capacity=(origin=0)=>{
  if(!state.founded)return 0;
  const n=town(origin).fields.filter(f=>f===1).length;
  const rooms=state.houses.filter(h=>h.origin===origin&&h.progress===1).length*housing.capacity;
  return 12+rooms+n*(!origin&&state.drain===1?6:4)+(origin?0:state.moved*2);
 };
 const bonus=(origin=0)=>Math.floor(Math.max(0,used(origin)-town(origin).children.length-10)/4)*5;
 function capacityHint(origin=0){
  if(used(origin)<capacity(origin))return '生产时居民转为在外单位，仍占人口名额';
  if(town(origin).fields.some(n=>n<1)){
   return '建居民屋 +'+housing.capacity+' 人，农耕者开田 +'+(!origin&&state.drain===1?6:4)+' 人';
  }
  if(!origin&&state.drain<1)return '疏沟后每块田多养活 2 人';
  if(!origin&&state.moved<land.homes.length)return '每迁一户可多住 2 人';
  return '本聚点人口已满，建居民屋可多住 '+housing.capacity+' 人';
 }
 function productionReason(id,origin=0){
  const t=town(origin);
  if(!state.founded||!t)return '请先建立聚点';
  if(!Number.isInteger(id)||!residents[id])return '没有这种人物';
  if(deployed(origin)>=capacity(origin))return '在外单位已达人口上限';
  if(t.production)return '聚点正在生产';
  const {sex}=residents[id];
  if(t.population[sex]<1)return '缺少成年'+sexName(sex)+'平民，请等孩子成年';
  // 没有后继者时保留最后一位，避免所有同一性别平民出队后再也无法配对。
  if(t.population[sex]===1&&!t.children.some(c=>c.sex===sex))return '需留一名'+sexName(sex)+'平民成家';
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
 function nearestVillage(unit){
  if(unit?.id!==2)return;
  let best;
  for(const p of land.features||[]){
   if(p.kind!=='village'||state.outposts.some(t=>t.site===p))continue;
   if(!best||distance(unit,p)<distance(unit,best))best=p;
  }
  return best;
 }
 // 从迁居队所属聚点分户，在训居民到任后原籍仍须保有一对成年平民。
 function movingPairs(origin){
  const {population,production}=town(origin);
  const pending=residents[production?.id]?.sex;
  const men=population.men-Number(pending==='men');
  const women=population.women-Number(pending==='women');
  return Math.max(0,Math.min(2,men-1,women-1));
 }
 function settle(unit){
  if(!state.units.includes(unit)||unit.id!==2)return '请派迁居队前往村落';
  if(unit.job)return '迁居队正在转移住户';
  const site=nearestVillage(unit);
  if(!site||distance(unit,site)>2.25||unit.target)return '请先抵达村落';
  if(state.ap<3)return '设立聚点需要 3 点行动点';
  const pairs=movingPairs(unit.origin),source=town(unit.origin);
  if(!pairs)return source.name+'需有两对成年平民，迁出后留一对';
  const plots=villagePlots(land,site,state);
  source.population.men-=pairs;
  source.population.women-=pairs;
  state.ap-=3;
  state.outposts.push({index:state.outposts.length+1,name:site.name,site,plots,fields:plots.map(()=>0),
   population:{men:pairs,women:pairs},children:[],births:0,production:null});
  addUnit(6,state.outposts.length,true);
  return '';
 }
 return {town,buildRadius,inBuildRange,rangeError,has,price,count,deployed,used,capacity,bonus,capacityHint,movingPairs,
   produce,productionReason,cancelProduction,train,nearestVillage,settle,addUnit};
}
