export const birthSeconds=30,ageSeconds=5,adultAge=18;
const maturity=ageSeconds*adultAge,epsilon=1e-8;
export const childAge=(child,time)=>Math.max(0,Math.floor((time-child.born+epsilon)/ageSeconds));

// 以种子、聚点、出生序号决定本次独立抽样，和帧率、其他村庄及地貌随机序列无关。
function childSex(seed,origin,id){
 let h=2166136261;
 for(const c of seed+'/子女/'+origin+'/'+id)h=Math.imul(h^c.codePointAt(0),16777619);
 h=Math.imul(h^(h>>>16),0x7feb352d);
 h=Math.imul(h^(h>>>15),0x846ca68b);
 h^=h>>>16;
 return h<0?'men':'women';
}

export function createFamilies(state,towns,seed){
 const elapsed=new WeakMap();
 const progress=house=>elapsed.get(house)||0;
 function family(origin=0){
  const t=towns.town(origin),p=t.production?.people;
  const houses=state.houses.filter(h=>h.origin===origin&&h.progress===1);
  const pairs=Math.min(houses.length,t.population.men,t.population.women);
  const reserved=p?p.men+p.women:0;
  const free=Math.max(0,towns.capacity(origin)-towns.used(origin)-reserved);
  const active=houses.slice(0,pairs);
  // 仅剩少量名额时，优先保留已接近出生的家庭，避免同一名额被多栋民屋占用。
  if(active.length>free){
   active.sort((a,b)=>progress(b)-progress(a));
   active.length=free;
  }
  let remaining=Infinity;
  for(const house of active)remaining=Math.min(remaining,birthSeconds-progress(house));
  return {houses,pairs,active,free,reserved,remaining};
 }
 // 使用本时段起点的配对和空位。新房、招纳和成年从精确完成时刻起才参与下一段。
 function events(until){
  if(!state.houses.length)return;
  const plans=[];
  for(const t of [state,...state.outposts]){
   // 缺粮只暂停生育，已经出生的孩子仍按原来的时间成年。
   if(t.children.length)until(t.children[0].born+maturity-state.time);
   if(state.stores.food.shortage){
    if(t.children.length)plans.push({t,active:[]});
    continue;
   }
   const f=family(t.index);
   if(f.remaining<Infinity)until(f.remaining);
   if(t.children.length||f.active.length)plans.push({t,active:f.active});
  }
  return plans;
 }
 function advance(plans,dt){
  if(!plans)return;
  for(const plan of plans){
   const {t,active}=plan;
   while(t.children.length&&t.children[0].born+maturity<=state.time+epsilon){
    const grown=t.children.shift();
    t.population[grown.sex]++;
   }
   for(const house of active){
    const seconds=progress(house)+dt;
    // 若耗尽和出生恰在同一瞬间，保留已满的进度，补粮后立即恢复。
    if(seconds+epsilon<birthSeconds||state.stores.food.shortage){
     elapsed.set(house,Math.min(seconds,birthSeconds));
     continue;
    }
    const id=++t.births,sex=childSex(seed,t.index,id);
    t.children.push({id,sex,house,born:state.time});
    elapsed.set(house,0);
   }
  }
 }
 return {family,events,advance};
}
