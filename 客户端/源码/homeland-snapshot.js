import {birthSeconds} from './homeland-family.js';
import {newField} from './homeland-irrigation.js';
import {villageRadius} from './homeland-lots.js';
import {marchSnapshot} from './homeland-march.js';
import {residents,unitKey} from './homeland-towns.js';
import {treeKey} from './homeland-trees.js';

const pos=({x,z})=>({x,z});
const owners=s=>[s,...s.units];
const towns=s=>[s,...s.outposts];
const building={road:'roads',canal:'canals',house:'houses',build:'facilities'};
const same=(a,b)=>Math.abs(a-b)<1e-7;
const samePoint=(a,b)=>same(a.x,b.x)&&same(a.z,b.z);
function check(ok){
 if(!ok)throw new Error('存档数据无效或与当前地图不匹配');
}
function number(n,max=1e9,min=0){
 check(Number.isFinite(n)&&n>=min&&n<=max);
 return n;
}
function integer(n,max=1e9){
 check(Number.isInteger(n));return number(n,max);
}
function array(a,max,min=0){
 check(Array.isArray(a)&&a.length>=min&&a.length<=max);
 return a;
}
function shape(o,keys){
 check(o&&typeof o==='object'&&!Array.isArray(o));
 const allowed=keys.split(' ');
 check(Object.keys(o).every(key=>allowed.includes(key)));
}
function unique(set,item){
 check(!set.has(item));set.add(item);
}
function ref(list,index){
 return list[integer(index,list.length-1)];
}

// 只接收有界 JSON 树，不执行属性访问器。分离云端输入和游戏持有的对象后再绑定引用。
function copyData(data){
 let budget=200000,chars=2000000;
 function copy(value,depth){
  check(depth<=12&&--budget>=0);
  if(value===null||typeof value==='boolean')return value;
  if(typeof value==='number'){check(Number.isFinite(value));return value}
  if(typeof value==='string'){
   check(value.length<=128&&(chars-=value.length)>=0);return value;
  }
  check(value&&typeof value==='object');
  const list=Array.isArray(value),out=list?[]:{};
  check(Object.getPrototypeOf(value)===(list?Array.prototype:Object.prototype));
  if(list)check(value.length<=40000);
  const keys=Object.keys(value);
  check(keys.length<=budget&&(!list||keys.length===value.length));
  for(const key of keys){
   check(key.length<=32&&!(key in Object.prototype)&&(!list||key===String(out.length)));
   const prop=Object.getOwnPropertyDescriptor(value,key);
   check(Object.hasOwn(prop,'value'));
   out[key]=copy(prop.value,depth+1);
  }
  return out;
 }
 return copy(data,0);
}

// 仅存稳定编号、坐标与数值。地标、工地、田块和出生家庭在新地图里重新关联，
// 不复制 DOM、行军器、仓库 getter 或其他闭包。游戏时间只在 tick 时推进。
export function createSnapshot(land,state,orders,plans,warehouse,families,cultivation){
 const seed=String(land.seed??''),features=land.features||[];
 function snapshot(){
  const tasks=[],queues=[],marches=[];
  const {stock,ledger}=warehouse.stores;
  const {time,ap,roads,canals,houses,facilities,trail,moved,party,foundation,building,founded}=state;
  function settlement(t){
   const {index,plots,fields,population,births,production}=t;
   const site=!index?null:t.site.custom?pos(t.site):features.indexOf(t.site);
   const children=t.children.map(c=>({...c,house:houses.indexOf(c.house)}));
   return {index,site,population,births,production,plots:plots.map(pos),fields,children};
  }
  function task(owner){
   const job=owner.job;
   if(!job)return null;
   const {out,work,back,start,finish,duration,elapsed,road,facility,canal,trees,nextTree}=plans.get(owner);
   const saved={owner:owner===state?null:owner.key,out,start,finish,duration,elapsed,nextTree};
   if(back)saved.back=back;
   if(road)saved.ref=roads.indexOf(road);
   else if(canal)saved.ref=canals.indexOf(canal);
   else{
    saved.work=work;
    if(facility)saved.ref=(job.kind==='build'?facilities:houses).indexOf(facility);
   }
   if(trees)saved.trees=trees.map(p=>road?{...pos(p),length:p.length}:pos(p));
   tasks.push(saved);
   const {index,...record}=job;
   if(job.kind==='move')record.index=index;
   if(road||canal)record.index=Array.isArray(index)?index.map(pos):pos(index);
   return record;
  }
  const saved={...settlement(state),time,ap,trail,moved,party,foundation,building,founded,
   stores:{stock,shell:ledger.shell,partial:warehouse.partial},roads,canals,houses,
   facilities:facilities.map(f=>({...f,site:features.indexOf(f.site)})),
   outposts:state.outposts.map(settlement),felled:[...state.felled],job:task(state)};
  saved.units=state.units.map(unit=>{
   if(unit.tilling){
    const plots=towns(state)[unit.origin].plots;
    queues.push({owner:unit.key,plots:cultivation.pendingFields(unit).map(p=>plots.indexOf(p))});
   }
   if(unit.target)marches.push({owner:unit.key,...marchSnapshot(unit)});
   const u={...unit};
   if(unit.job)u.job=task(unit);
   return u;
  });
  return structuredClone({seed,state:saved,plans:tasks,queues,marches,families:houses.map(families.progress)});
 }

 function restore(data,march){
  check(!state.time&&!state.founded&&!state.job&&!state.units.length);
  const save=copyData(data);
  shape(save,'seed state plans queues marches families');
  check(save.seed===seed);
  const s=save.state;
  const common='index site population births production plots fields children';
  shape(s,common+' time ap trail moved party foundation building founded stores roads canals houses facilities outposts felled job units');
  const bounds=land.bounds??{minX:-512,maxX:512,minZ:-512,maxZ:512};
  function point(p,pad=0){
   number(p.x,bounds.maxX+pad,bounds.minX-pad);
   number(p.z,bounds.maxZ+pad,bounds.minZ-pad);
  }
  function location(p){shape(p,'x z');point(p)}
  function population(p){
   shape(p,'men women');integer(p.men,20000);integer(p.women,20000);
  }
  number(s.time);number(s.ap,5);number(s.trail,1);number(s.foundation,1);
  integer(s.moved,land.homes?.length??0);
  check(s.founded===(s.foundation===1)&&s.building===(!s.founded&&s.job?.kind==='found'));
  const sites=new Set(),reserved=new Set(),active=new Set(),keys=new Map([[null,s]]);
  array(s.outposts,256);array(s.units,2048);
  const all=towns(s),origin=i=>ref(all,i);
  function feature(id,kinds){
   const site=ref(features,id);
   check(kinds.includes(site.kind));unique(sites,site);
   return site;
  }
  for(const list of [array(s.houses,2048),array(s.facilities,2048)]){
   for(const f of list){
    shape(f,'origin site progress');origin(f.origin);number(f.progress,1);
    if(list===s.houses)location(f.site);
    else f.site=feature(f.site,['wood','stone']);
    if(f.progress<1)active.add(f);
   }
  }
  check(array(save.families,2048).length===s.houses.length);
  save.families.forEach((seconds,i)=>{
   number(seconds,birthSeconds);check(!seconds||s.houses[i].progress===1);
  });
  let plots=0,children=0;
  for(const [i,t] of all.entries()){
   if(i)shape(t,common);
   check(t.index===i);
   if(!i){check(t.site===null);t.site=land.hub;t.name=state.name}
   else{
    if(typeof t.site==='number')t.site=feature(t.site,['village']);
    else{
     location(t.site);
     t.site={...t.site,kind:'village',r:villageRadius,custom:true,name:'新邑 '+i};
    }
    t.name=t.site.name;
   }
   population(t.population);integer(t.births);
   if(t.production!==null){
    const p=t.production;
    shape(p,'id paid duration remaining progress');
    const role=ref(residents,p.id);
    check(t.population[role.sex]>0&&p.duration===role.seconds);
    check(p.paid===role.cost||p.paid===role.cost-1);
    check(number(p.remaining,p.duration)>0&&same(number(p.progress,1),1-p.remaining/p.duration));
   }
   check((plots+=array(t.plots,4096).length)<=4096);
   check(array(t.fields,4096).length===t.plots.length);
   t.plots=t.plots.map((p,k)=>{
    location(p);const plot=newField(p);
    if(number(t.fields[k],1)<1)reserved.add(plot);
    return plot;
   });
   check((children+=array(t.children,4096).length)<=4096);
   let born=0,id=t.births-t.children.length;
   check(id>=0);
   for(const c of t.children){
    shape(c,'id sex house born');
    check(c.id===++id&&(c.sex==='men'||c.sex==='women'));
    born=number(c.born,s.time,born);
    c.house=ref(s.houses,c.house);
    check(c.house.origin===i&&c.house.progress===1);
   }
  }
  const {stock,partial,shell}=s.stores;
  shape(s.stores,'stock partial shell');shape(stock,'wood stone grain');shape(partial,'wood stone grain');
  integer(shell,Number.MAX_SAFE_INTEGER);
  for(const key of ['wood','stone','grain']){
   integer(stock[key],300*(s.founded?all.length+1:1));check(number(partial[key],1)<1);
  }
  delete s.stores;
  let lengthBudget=32000;
  function route(r,line=false){
   if(!line)shape(r,'path length');
   const points=array(r.path,4096,line?2:1);
   let previous,distance=0;
   for(const p of points){
    shape(p,'x z length');point(p);
    if(previous){
     const segment=Math.hypot(p.x-previous.x,p.z-previous.z);
     check(segment>0&&p.length>previous.length);
     distance+=segment;
    }
    check(same(number(p.length,32000),distance));previous=p;
   }
   check(same(number(r.length,32000),distance)&&(lengthBudget-=distance)>=0);
  }
  for(const list of [array(s.roads,2048),array(s.canals,512)]){
   for(const line of list){
    shape(line,list===s.roads?'path length progress':'path length progress origin inlet');
    route(line,true);
    if(list===s.canals){
     origin(line.origin);check(line.length<=12+1e-8);shape(line.inlet,'x z');point(line.inlet,2);
    }
    if(number(line.progress,1)<1)active.add(line);
   }
  }
  const felled=new Map();
  for(const entry of array(s.felled,40000)){
   const [key,when]=array(entry,2,2);
   check(typeof key==='string'&&!felled.has(key));
   const [x,z]=key.split(',').map(Number);
   point({x,z},4);
   check(treeKey({x,z})===key);
   felled.set(key,number(when,s.time+1e-8,-1e-8));
  }
  s.felled=felled;
  for(const u of s.units){
   shape(u,'key origin id sex initial x z yaw ap moving resting target path autoExplore phase job passengers tilling');
   const role=ref(residents,u.id);
   origin(u.origin);integer(u.key);
   check(!keys.has(u.key)&&u.key>=unitKey(u.id,u.origin)&&(u.key-unitKey(u.id,u.origin))%1000===0);
   keys.set(u.key,u);
   check(u.sex===role.sex&&typeof u.initial==='boolean'&&(!u.initial||u.id===6));
   point(u);number(u.yaw,8,-8);number(u.ap,5);
   check(typeof u.moving==='boolean'&&typeof u.resting==='boolean');
   if(u.autoExplore!==undefined)check(typeof u.autoExplore==='boolean'&&(!u.autoExplore||u.id===1));
   if(u.passengers!=null){
    population(u.passengers);
    const {men,women}=u.passengers;
    check(u.id===2&&men>0&&women>0&&men+women<=11);
   }
   for(const p of array(u.path,4096))location(p);
   if(u.target!==null){
    location(u.target);
    check(u.path.length&&samePoint(u.target,u.path.at(-1))&&!u.job&&u.moving!==u.resting);
    u.target=u.path.at(-1);
   }else check(!u.path.length&&!u.resting);
   check(!u.job||!u.tilling);
   if(u.phase!=null)check(u.phase===u.job?.phase);
  }
  const marches=new Map(),queues=new Map(),jobs=new Map();
  for(const m of array(save.marches,s.units.length)){
   shape(m,'owner moved houseCount');
   const u=keys.get(m.owner);
   check(u?.target&&!marches.has(u)&&typeof march?.resume==='function');
   integer(m.moved,s.moved);integer(m.houseCount,s.houses.length);
   marches.set(u,m);
  }
  for(const q of array(save.queues,s.units.length)){
   shape(q,'owner plots');
   const u=keys.get(q.owner);
   check(u?.id===5&&u.tilling&&!queues.has(u)&&typeof march?.send==='function');
   const job=u.tilling,t=origin(u.origin);
   shape(job,'index progress seconds waiting');
   const plots=array(q.plots,4096,1).map(i=>{
    const plot=ref(t.plots,i);
    check(reserved.delete(plot));
    return plot;
   });
   check(job.index===q.plots[0]&&job.progress===t.fields[job.index]);
   check((job.seconds===3||job.seconds===1.5)&&typeof job.waiting==='boolean');
   check(!u.target||(!job.waiting&&samePoint(plots[0],u.target)));
   queues.set(u,plots);
  }
  check(reserved.size===0);
  if(s.party!==null){
   shape(s.party,'kind phase x z yaw moving');
   point(s.party);number(s.party.yaw,8,-8);
   check(s.party.kind===s.job?.kind&&s.party.phase===s.job.phase&&typeof s.party.moving==='boolean');
  }
  check(!!s.party===!!s.job);
  for(const p of array(save.plans,s.units.length+1)){
   shape(p,'owner ref out work back start finish duration elapsed trees nextTree');
   const owner=keys.get(p.owner),job=owner?.job;
   check(job&&!jobs.has(owner));
   shape(job,'kind phase index progress remaining felled');
   const kind=job.kind;
   check(typeof kind==='string'&&Object.hasOwn(orders,kind));
   check(owner===s?['found','move','survey'].includes(kind):orders[kind].role===owner.id);
   const {start,finish,duration,elapsed}=p;
   check(number(start)>0&&number(finish)>start&&number(duration)>=finish&&number(elapsed)<duration);
   check(same(number(job.remaining),duration-elapsed)&&same(number(job.progress,1),elapsed/duration));
   const phase=elapsed<start?'out':elapsed<finish?'work':'back';
   check(job.phase===phase);
   route(p.out);
   if(duration>finish)route(p.back);
   else check(p.back===undefined);
   const group=building[kind];
   if(group){
    const item=ref(s[group],p.ref);
    check(active.delete(item)&&same(item.progress,Math.max(0,(elapsed-start)/(finish-start))));
    if(kind!=='road')check(item.origin===owner.origin);
    if(kind==='road'||kind==='canal'){
     check(p.work===undefined);
     p[kind]=item;p.work={path:item.path,length:item.length};
     if(Array.isArray(job.index))array(job.index,4096,1).forEach(location);
     else location(job.index);
    }else{
     p.facility=item;job.index=item.site;
     route(p.work);
    }
   }else{
    check(p.ref===undefined);
    if(kind==='move')integer(job.index,land.homes.length-1);
    else job.index=undefined;
    route(p.work);
   }
   if(p.trees!==undefined){
    let distance=0;
    for(const tree of array(p.trees,40000)){
     shape(tree,kind==='road'?'x z length':'x z');point(tree,4);
     if(kind==='road')distance=number(tree.length,p.road.length+1e-8,distance);
    }
   }
   integer(p.nextTree,p.trees?.length??0);
   if(job.felled!==undefined)integer(job.felled,p.nextTree);
   jobs.set(owner,p);
  }
  check(!active.size);
  for(const u of owners(s)){
   check(!!u.job===jobs.has(u)&&!!u.target===marches.has(u)&&!!u.tilling===queues.has(u));
  }
  if(!s.founded)check(!s.units.length&&!s.outposts.length&&!s.houses.length&&!s.facilities.length&&!s.roads.length&&!s.canals.length);
  // 全部校验通过后才写入新局。保留原 state、仓库、食物 getter 和内部闭包的身份。
  Object.assign(state,s);
  Object.assign(warehouse.stores.stock,stock);
  Object.assign(warehouse.partial,partial);
  warehouse.stores.ledger.shell=shell;
  warehouse.update(state);
  for(const [owner,plan] of jobs)plans.set(owner===s?state:owner,plan);
  for(const [u,m] of marches)march.resume(u,state,m);
  for(const [u,plots] of queues)cultivation.restoreQueue(u,plots,march);
  state.houses.forEach((house,i)=>families.restoreProgress(house,save.families[i]));
 }
 return {snapshot,restore};
}
