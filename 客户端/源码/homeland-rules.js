import {timberAlong} from './homeland-trees.js';
import {planRoad} from './homeland-road-plan.js';
import {facilities,entrance} from './homeland-deposits.js';
import {createStores} from './homeland-stores.js';
import {createTowns,housing,residents} from './homeland-towns.js';
import {houseRadius,houseDoor} from './homeland-march.js';
import {crosses,lotReason} from './homeland-lots.js';
import {createFamilies} from './homeland-family.js';
import {createIrrigation,newField,roadConflict} from './homeland-irrigation.js';
export {residents} from './homeland-towns.js';

// 奠基者只负责建立聚点，建成后再由各队派工。行动点与队伍占用时间分别结算。
export const orders = {
  found: {cost: 3},
  survey: {cost: 2,role:1},
  farm: {cost: 3},
  drain: {cost: 4,role:6},
  move: {cost: 3,role:2},
  road: {cost: 3,role:6},
  build: {cost: 3,role:6},
  house: {cost: 3,role:6},
  canal: {cost: 4,role:6}
};

// 以沿线距离分配行程。疏沟的末端可伸进水里，工人留在岸上。
function route(points,limit=Infinity) {
  const path = [];
  let length = 0;
  for (const point of points) {
    const x = Math.min(limit, point.x), z = point.z;
    const prev = path.at(-1);
    if (prev) {
      const d = Math.hypot(x-prev.x, z-prev.z);
      if (d < 1e-8) continue;
      length += d;
    }
    path.push({x,z,length});
  }
  return {path,length};
}

function place(party, route, fraction) {
  const {path,length} = route;
  party.moving = length > 0;
  if (!party.moving) {
    party.x = path[0].x;
    party.z = path[0].z;
    return;
  }
  const d = length*fraction;
  let i = 1;
  while (i < path.length-1 && path[i].length < d) i++;
  const a = path[i-1], b = path[i];
  const u = (d-a.length)/(b.length-a.length);
  party.x = a.x+(b.x-a.x)*u;
  party.z = a.z+(b.z-a.z)*u;
  party.yaw = Math.atan2(b.x-a.x,b.z-a.z);
}

export function createHomeland(land,known=()=>false) {
  const {founder,plots,trail,ditch,homes,shelters,hub}=land;
  const state = {
    time: 0, ap: 5, roads:[], felled:new Map(), facilities:[], houses:[], fields: plots.map(()=>0), drain: 0, trail: 0,
    moved: 0, job: null, party: null, canals:[],ditch:ditch||[],
    foundation: 0, building: false, founded: false, production: null, units: [],
    population: {men:0,women:0}
  };
  const warehouse=createStores();
  state.stores=warehouse.stores;
  const plans=new WeakMap();
  const towns=createTowns(state,land),{has,bonus,train,town,inBuildRange}=towns;
  const {fieldReason,watered,planCanal:canalPlan,canalReason}=createIrrigation(land,state,towns);
  const families=createFamilies(state,towns,land.seed);
  const cost=kind=>orders[kind].cost-(kind==='move'&&has(0)?1:0);
  const reserved=(index,origin=0)=>!origin&&state.job?.kind==='farm'&&state.job.index===index||
    state.units.some(u=>u.origin===origin&&(u.tilling?.index===index||u.job?.kind==='farm'&&u.job.index===index));
  const available=(index,origin=0)=>town(origin).fields[index]===0&&!reserved(index,origin);
  function cultivate(unit,index,march){
    if(unit?.id!==5||!state.units.includes(unit))return '请先选中农耕者';
    if(unit.tilling)return '农耕者正在开田';
    const t=town(unit.origin),custom=index&&typeof index==='object';
    if(custom){
      const blocked=fieldReason(index,unit.origin);
      if(blocked)return blocked;
    }else if(!Number.isInteger(index)||!available(index,unit.origin))return '此地已有人开垦';
    if(state.ap<2)return '开田需要 2 点行动点';
    const plot=custom?newField(index):t.plots[index];
    if(!march)return '请先确认农耕者的路线';
    const error=march.send(unit,plot.x,plot.z,state);
    if(error)return error;
    if(custom){index=t.plots.length;t.plots.push(plot);t.fields.push(0)}
    state.ap-=2;
    unit.tilling={index,progress:0,seconds:has(4,unit.origin)?1.5:3};
    return '';
  }
  function workField(unit,dt){
    if(!unit.tilling||unit.target)return;
    const t=town(unit.origin),job=unit.tilling;
    job.progress=Math.min(1,job.progress+dt*(1+bonus(t.index)/100)/job.seconds);
    if(job.progress>1-1e-9)job.progress=1;
    t.fields[job.index]=job.progress;
    if(job.progress===1)unit.tilling=null;
  }
  function stopCultivation(unit){
    if(!unit.tilling)return;
    const t=town(unit.origin),{index}=unit.tilling;
    if(t.plots[index].custom){
      t.plots.splice(index,1);t.fields.splice(index,1);
      for(const u of state.units)if(u.origin===t.index&&u.tilling?.index>index)u.tilling.index--;
    }else t.fields[index]=0;
    unit.tilling=null;
  }

  // 关雾和舆图只供预览。两种建场入口与最终派工都读取实际探索记录。
  const deposits=(land.features||[]).filter(p=>Object.hasOwn(facilities,p.kind));
  const vacant=kind=>deposits.filter(p=>p.kind===kind&&known(p)&&!state.facilities.some(f=>f.site===p));
  const buildSites=(kind,origin=0)=>vacant(kind).filter(p=>inBuildRange(p,origin));
  function depositHint(kind,origin=0){
    const sites=vacant(kind);
    if(sites.some(p=>inBuildRange(p,origin)))return '';
    if(sites.length)return '产地在建设范围外，先扩建';
    const material=facilities[kind].material;
    return state.facilities.some(f=>f.origin===origin&&f.site.kind===kind)?'请探明更多'+material+'产地':'请先探明'+material+'产地';
  }

  function reason(kind,index,worker) {
    if (typeof kind !== 'string' || !Object.hasOwn(orders,kind)) return '没有这道指令';
    if (hub && !state.founded && kind !== 'found') return '请先建立聚点';
    if (kind === 'found' && state.founded) return '聚点已建立';
    if (kind === 'found' && !hub) return '没有可用的聚点位置';
    if(kind==='road'||kind==='build'||kind==='house'||kind==='canal'){
      if(!state.founded)return '请先建立聚点';
      if(!worker)return '请先选中劳作队';
    }
    if(kind==='build'&&index!==undefined){
      if(!land.features?.includes(index)||!Object.hasOwn(facilities,index.kind))return '请选择木材或石料产地';
      if(!known(index))return '请先探明这处'+facilities[index.kind].material+'产地';
      if(state.facilities.some(f=>f.site===index))return '这里已建场或正在施工';
    }
    if(worker){
      if(kind==='farm')return '请选中农耕者开田';
      if(kind==='found')return '请先选中奠基者';
      const role=orders[kind].role;
      if(!state.units.includes(worker)||worker.id!==role)return '请先选中'+residents[role].name;
      if(worker.job)return residents[role].name+'正在执行任务';
    }else if(state.job)return '队伍尚未归来';
    if(kind==='canal'&&index!==undefined){
      if(!Array.isArray(index)||index.length!==2||!index[1])return '请选择沟渠起点和终点';
      const error=canalReason(index[0],index[1],worker.origin);
      if(error)return error;
    }
    if(kind==='house'&&index!==undefined&&(!Number.isFinite(index?.x)||!Number.isFinite(index?.z)))return '请选择建屋位置';
    if((kind==='house'||kind==='build')&&index){
      const error=towns.rangeError(index,worker.origin);
      if(error)return error;
    }
    if(kind==='house'){
      const {wood,stone}=state.stores.stock;
      const missing=[];
      if(wood<housing.wood)missing.push('木材 '+(housing.wood-wood));
      if(stone<housing.stone)missing.push('石料 '+(housing.stone-stone));
      if(missing.length)return '还缺'+missing.join('、');
      if(index!==undefined){
        const blocked=lotReason(land,state,index);
        if(blocked)return blocked;
        // 派工时已锁定往返路线，新建宅院须避让其他队伍的去路与归途。
        for(const unit of state.units){
          const plan=plans.get(unit);
          if(!plan||plan.road)continue;
          for(const part of [plan.out,plan.work,plan.back]){
            if(crosses(index.x,index.z,part?.path,houseRadius))return '请避开劳作队的施工路线';
          }
        }
      }
    }
    if(worker?.origin&&['survey','drain','move'].includes(kind))return '由苇湾的'+residents[worker.id].name+'负责';
    if(['survey','drain','move'].includes(kind)&&state.units.some(u=>u.job?.kind===kind))return '已有队伍在执行';
    const t=town(worker?.origin);
    if (kind === 'farm') {
      if (index !== undefined) {
        if (!Number.isInteger(index) || index < 0 || index >= t.plots.length) return '请选择可开垦的地块';
        if (!available(index,t.index)) return '此地已开垦';
      } else if (!t.fields.some((_,i)=>available(i,t.index))) return '河畔肥地已全部开垦';
    }
    if (kind === 'survey' && state.trail === 1) return '迁居新址已勘察';
    if (kind === 'drain' && state.drain === 1) return '沟渠已疏通';
    if (kind === 'move') {
      if(worker?.passengers)return '请先安置随行平民，再转移住户';
      if (state.trail < 1) return '请先派勘河人勘察迁居新址';
      if (state.moved >= homes.length) return '住户已全部转移';
    }
    if (state.ap < cost(kind)) return '需要 '+cost(kind)+' 点行动点';
    return '';
  }

  // 预览和落实施工走同一条路径，途中不改变真实单位的位置或已有行军计划。
  function roadPlan(worker,targets,march,sites=[]){
    const goals=Array.isArray(targets)?targets:[targets];
    if(!worker||!march||!goals.length||!goals.at(-1))return {error:'请点选道路终点'};
    const pending=[],points=[worker];
    let start=worker;
    for(const end of goals){
      const leg=planRoad(start,end,march,state,{sites,pending});
      if(leg.error)return leg;
      pending.push(leg);
      points.push(...leg.path.slice(1));
      start={id:6,...leg.goal};
    }
    const work=route(points);
    const conflict=roadConflict(state,work.path);
    if(conflict)return {error:conflict};
    const labor=Math.max(2.5,work.length/1.5);
    const trees=timberAlong(land,work.path).filter(p=>!state.felled.has(p.key));
    return {...work,trees,goal:pending.at(-1).goal,snapped:pending.at(-1).snapped,
      labor,seconds:(.55+labor)/(1+bonus(worker.origin)/100)};
  }
  function stopRoad(worker){
    const plan=plans.get(worker);
    if(!plan?.road)return false;
    const built=plan.road.length*plan.road.progress;
    const i=state.roads.indexOf(plan.road);
    if(built<1e-6)state.roads.splice(i,1);
    else{
      const points=plan.road.path.filter(p=>p.length<built);
      state.roads[i]={...route([...points,worker]),progress:1};
    }
    plans.delete(worker);worker.job=null;worker.phase=null;worker.moving=false;
    warehouse.update(state);
    return true;
  }

  function issue(kind,index,march,worker,sites=[]) {
    const error = reason(kind,index,worker);
    if (error) return error;
    // 菜单可先查询是否还有可选田地，真正下令必须指定一块。
    if (kind === 'farm' && index === undefined) return '请点选一块河畔肥地';
    if (kind === 'move') index = state.moved;

    const origin=worker?.origin??0;
    const base=worker?{x:worker.x,z:worker.z}:state.founded?{x:hub.x,z:hub.z+1.18}:founder;
    let work, back, labor, approach=[],road,facility,trees,canal;
    if(kind==='road'){
      const plan=roadPlan(worker,index,march,sites);
      if(plan.error)return plan.error;
      work={path:plan.path,length:plan.length};labor=plan.labor;
      trees=plan.trees;road={...work,progress:0};
      state.roads.push(road);
    }else if(kind==='canal'){
      if(!index||!march)return '请选择沟渠起点和终点';
      work=canalPlan(index[0],index[1],origin);
      canal={origin,path:work.path,inlet:work.inlet,progress:0};
      labor=Math.max(3,work.length/1.25);
    }else if(kind==='house'){
      if(!index||!march)return '请点选一处平地';
      const site={x:index.x,z:index.z};
      work=route([{x:site.x,z:site.z+houseDoor}]);
      labor=housing.seconds;
      facility={site,progress:0,origin};
    }else if(kind==='build'){
      if(!index||!march)return '请点选木材或石料产地';
      work=route([entrance(index)]);
      labor=facilities[index.kind].seconds;
      facility={site:index,progress:0,origin};
    }else if (kind === 'found') {
      state.building=true;
      const gate={x:hub.x,z:hub.z+1.05};
      work=route([gate]);
      back=route([gate,founder]);
      labor=3;
    } else if (kind === 'survey') {
      work = route(trail);
      back = route([...trail].reverse().concat(base));
      labor = Math.max(3.2,work.length/1.32);
    } else if (kind === 'move') {
      // 从院墙外绕行。第三户就在小路边，不用折返到东边的路口。
      let path=trail;
      if(hub&&index===1)approach=[{x:.18,z:-.74},{x:.18,z:homes[1].z}];
      if(hub&&index===2){
        path=trail.slice(0,4);
        approach=path;
        path=trail.slice(3);
      }
      work = route([homes[index],...(index===1?[...approach].reverse():[]),...path,shelters[index]]);
      back = route([shelters[index],...[...trail].reverse(),base]);
      labor = Math.max(2.8,work.length/1.84);
    } else if (kind === 'drain') {
      work = route(ditch,.65);
      back = route([work.path.at(-1),base]);
      labor = Math.max(3.8,work.length/1.25);
    } else {
      work = route([town(origin).plots[index]]);
      back = route([work.path[0],base]);
      labor = 3.8;
    }

    if(worker&&march&&kind!=='road'){
      const helper={...base,id:worker.id,ap:5},first=work.path[0];
      const goal=kind==='move'?{x:first.x,z:first.z+.7}:first;
      const world=kind==='house'?{...state,houses:[...state.houses,facility]}:state;
      const blocked=march.send(helper,goal.x,goal.z,world);
      if(blocked)return blocked;
      approach=helper.path;
      if(kind==='move'||kind==='survey')back=route([...[...work.path].reverse(),...[...approach].reverse(),base]);
      if(kind==='drain')back=route([...work.path].reverse().concat([...approach].reverse(),base));
    }
    // 已确认可达才占地扣款。选址、改选、路径失败均保留原有指令和库存。
    if(kind==='house'){
      state.stores.stock.wood-=housing.wood;
      state.stores.stock.stone-=housing.stone;
      state.houses.push(facility);
    }else if(facility)state.facilities.push(facility);
    else if(canal)state.canals.push(canal);
    const out = route([base,...approach,work.path[0]]);
    // 以出发时的专长锁定本次工期，中途训练完成不跳过行程。
    const specialist=(kind==='survey'&&has(1))||(kind==='move'&&has(2))||
      ((kind==='farm'||kind==='drain'||kind==='canal')&&has(4,origin));
    const speed=(specialist?2:1)*(1+bonus(origin)/100);
    const start = Math.max(.55,out.length/2.25)/speed, finish = start+labor/speed;
    const duration = road||facility||canal?finish:finish+Math.max(.55,back.length/2.65)/speed;
    if(worker)march?.stop(worker);
    const owner=worker||state;
    plans.set(owner,{out,work,back,start,finish,duration,elapsed:0,road,facility,trees,canal,nextTree:0});
    state.ap -= cost(kind);
    owner.job = {kind,index,phase:'out',progress:0,remaining:duration};
    if(worker)worker.phase='out';
    else state.party = {kind,phase:'out',yaw:0};
    place(worker||state.party,out,0);
    return '';
  }

  function tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // 粮仓耗尽、开田、出生和成年都会改变本段收支或生育进度。
    while(dt>0){
      let step=Math.min(dt,warehouse.depletion());
      function until(seconds){
        if(seconds>1e-9&&seconds<step)step=seconds;
      }
      if(state.production)until(state.production.remaining);
      for(const t of state.outposts)if(t.production)until(t.production.remaining);
      function working(owner){
        const plan=plans.get(owner);
        if(plan)until(plan.finish-plan.elapsed);
      }
      working(state);
      for(const unit of state.units){
        working(unit);
        if(unit.tilling&&!unit.target)until((1-unit.tilling.progress)*unit.tilling.seconds/(1+bonus(unit.origin)/100));
      }
      // 恢复供粮时可能有恰好等到出生的家庭，先结算该时刻，再继续推进。
      const events=families.events(seconds=>{step=Math.min(step,Math.max(0,seconds))});
      advanceTime(step,events);
      dt-=step;
    }
  }
  function advanceTime(dt,events){
    warehouse.collect(dt);
    state.time += dt;
    const points = Math.min(5,state.ap+dt);
    state.ap = Math.abs(points-Math.round(points)) < 1e-10 ? Math.round(points) : points;
    train(state,dt);
    for(const t of state.outposts)train(t,dt);
    for(const u of state.units){
      workField(u,dt);
      if(u.job)advance(u,u,dt);
    }
    if(state.job)advance(state,state.party,dt);
    families.advance(events,dt);
    warehouse.update(state);
  }
  function advance(owner,party,dt){
    const job=owner.job,plan=plans.get(owner);
    if (!job) return;
    // 以同一条时间轴取样，即使一帧越过多个阶段也会落实工作成果。
    const {start,finish,duration} = plan;
    const t = plan.elapsed += dt;
    const done = t>=finish-1e-9?1:Math.max(0,(t-start)/(finish-start));
    if (job.kind === 'found'){
      state.foundation=done;
      if(done===1&&!state.founded){
        state.population={men:5,women:5};
        towns.addUnit(6,0,true);
      }
      state.founded=done===1;
      state.building=!state.founded;
    }
    if (job.kind === 'road'){
      const road=plan.road;
      road.progress=done;
      // 同一树干可能被两支队伍经过。按实际完成里程伐树，只在首次清除时收木材。
      while(done>0&&plan.nextTree<plan.trees.length&&plan.trees[plan.nextTree].length<=road.length*done+1e-9){
        const tree=plan.trees[plan.nextTree++];
        if(state.felled.has(tree.key))continue;
        const crossing=start+tree.length/road.length*(finish-start);
        state.felled.set(tree.key,state.time-(t-crossing));
        job.felled=(job.felled||0)+1;
        state.stores.stock.wood=Math.min(state.stores.limit,state.stores.stock.wood+1);
      }
    }
    if (plan.facility) plan.facility.progress=done;
    if (plan.canal) plan.canal.progress=done;
    if (job.kind === 'survey') state.trail = done;
    if (job.kind === 'farm') town(owner.origin).fields[job.index] = done;
    if (job.kind === 'drain') state.drain = done;
    if (job.kind === 'move' && t >= finish) state.moved = job.index+1;
    if (t >= duration-1e-9) {
      if(owner===state)state.party=null;
      else{
        place(party,plan.road||plan.facility||plan.canal?plan.work:plan.back,1);
        party.moving=false;party.phase=null;
      }
      plans.delete(owner);owner.job=null;
      return;
    }
    job.progress = t/duration;
    job.remaining = duration-t;
    job.phase = party.phase = t < start ? 'out' : t < finish ? 'work' : 'back';
    const fraction = job.phase === 'out' ? t/start : job.phase === 'work' ? done : (t-finish)/(duration-finish);
    place(party,plan[job.phase],fraction);
  }
  function settle(unit){
    const error=towns.settle(unit);
    if(!error)warehouse.update(state);
    return error;
  }
  return {state,issue,tick,reason,cost,buildSites,depositHint,roadPlan,stopRoad,workingRoad:u=>plans.get(u)?.road,
    fieldReason,watered,canalPlan,canalReason,available,cultivate,stopCultivation,...towns,settle,family:families.family};
}
