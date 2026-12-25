import {createStores} from './homeland-stores.js';
import {createTowns} from './homeland-towns.js';
export {residents,household} from './homeland-towns.js';

// 河畔开局只有一支劳作队。行动点与队伍占用时间分别结算。
export const orders = {
  found: {cost: 3},
  survey: {cost: 2},
  farm: {cost: 3},
  drain: {cost: 4},
  move: {cost: 3},
  road: {cost: 3}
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

export function createHomeland(land) {
  const {founder,plots,trail,ditch,homes,shelters,hub}=land;
  const state = {
    time: 0, ap: 5, roads:[], fields: plots.map(()=>0), drain: 0, trail: 0,
    moved: 0, job: null, party: null,
    foundation: 0, building: false, founded: false, production: null, units: [],
    population: {men:0,women:0}
  };
  const warehouse=createStores();
  state.stores=warehouse.stores;
  const plans=new WeakMap();
  const towns=createTowns(state,land),{has,bonus,train,town}=towns;
  const cost=kind=>orders[kind].cost-(kind==='move'&&has(0)?1:0);
  const reserved=(index,origin=0)=>!origin&&state.job?.kind==='farm'&&state.job.index===index||
    state.units.some(u=>u.origin===origin&&(u.tilling?.index===index||u.job?.kind==='farm'&&u.job.index===index));
  const available=(index,origin=0)=>town(origin).fields[index]===0&&!reserved(index,origin);
  function cultivate(unit,index,march){
    if(unit?.id!==5||!state.units.includes(unit))return '请先选中农耕者';
    if(unit.tilling)return '农耕者正在开田';
    if(!available(index,unit.origin))return '此地已有人开垦';
    if(state.ap<2)return '开田需要 2 点行动点';
    const plot=town(unit.origin).plots[index];
    const error=march.send(unit,plot.x,plot.z,state);
    if(error)return error;
    state.ap-=2;
    unit.tilling={index,progress:0};
    return '';
  }
  function workField(unit,dt){
    if(!unit.tilling||unit.target)return;
    const t=town(unit.origin),job=unit.tilling;
    job.progress=Math.min(1,job.progress+dt*(1+bonus(t.index)/100)/3);
    if(job.progress>1-1e-9)job.progress=1;
    t.fields[job.index]=job.progress;
    if(job.progress===1)unit.tilling=null;
  }
  function stopCultivation(unit){
    if(!unit.tilling)return;
    town(unit.origin).fields[unit.tilling.index]=0;
    unit.tilling=null;
  }

  function reason(kind,index,worker) {
    if (typeof kind !== 'string' || !Object.hasOwn(orders,kind)) return '没有这道指令';
    if (kind === 'found' && state.founded) return '聚点已建立';
    if (kind === 'found' && !hub) return '没有可用的聚点位置';
    if (kind==='road'&&!state.founded)return '请先建立聚点';
    if(worker&&(!state.units.includes(worker)||worker.id!==6))return '请先选中劳作队';
    if(worker?worker.job:state.job)return '劳作队尚未归来';
    if(worker?.origin&&['survey','drain','move'].includes(kind))return '由苇湾的劳作队负责';
    if(['survey','drain','move'].includes(kind)&&state.units.some(u=>u.job?.kind===kind))return '已有队伍在执行';
    const t=town(worker?.origin);
    if (kind === 'farm') {
      if (index !== undefined) {
        if (!Number.isInteger(index) || index < 0 || index >= t.plots.length) return '请选择可开垦的地块';
        if (!available(index,t.index)) return '此地已开垦';
      } else if (!t.fields.some((_,i)=>available(i,t.index))) return '河畔肥地已全部开垦';
    }
    if (kind === 'survey' && state.trail === 1) return '高地小路已打通';
    if (kind === 'drain' && state.drain === 1) return '沟渠已疏通';
    if (kind === 'move') {
      if (state.trail < 1) return '先勘察并打通高地小路';
      if (state.moved >= homes.length) return '住户已全部转移';
    }
    if (state.ap < cost(kind)) return '需要 '+cost(kind)+' 点行动点';
    return '';
  }

  function issue(kind,index,march,worker) {
    const error = reason(kind,index,worker);
    if (error) return error;
    // 菜单可先查询是否还有可选田地，真正下令必须指定一块。
    if (kind === 'farm' && index === undefined) return '请点选一块河畔肥地';
    if (kind === 'move') index = state.moved;

    const origin=worker?.origin??0;
    const base=worker?{x:worker.x,z:worker.z}:state.founded?{x:hub.x,z:hub.z+1.18}:founder;
    let work, back, labor, approach=[],road;
    if(kind==='road'){
      if(!march||!index)return '请点选道路终点';
      const helper={...base,id:6,ap:5};
      const error=march.send(helper,index.x,index.z,state);
      if(error)return error;
      work=route([base,...helper.path]);
      if(work.length<.7)return '道路太短，请选更远的位置';
      if(state.roads.some(r=>Math.hypot(r.path.at(-1).x-index.x,r.path.at(-1).z-index.z)<.36))return '此处已有道路';
      back=route([...work.path].reverse());
      labor=Math.max(2.5,work.length/1.5);
      road={...work,progress:0};
      state.roads.push(road);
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
      // 从院墙外绕行。第三户就在山路边，不用折返到东边的路口。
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
      const helper={...base,id:6,ap:5},first=work.path[0];
      const goal=kind==='move'?{x:first.x,z:first.z+.7}:first;
      const blocked=march.send(helper,goal.x,goal.z,state);
      if(blocked)return blocked;
      approach=helper.path;
      if(kind==='farm')back=route([first,...[...approach].reverse(),base]);
      if(kind==='move'||kind==='survey')back=route([...[...work.path].reverse(),...[...approach].reverse(),base]);
      if(kind==='drain')back=route([...work.path].reverse().concat([...approach].reverse(),base));
    }
    const out = route([base,...approach,work.path[0]]);
    // 以出发时的专长锁定本次工期，中途训练完成不跳过行程。
    const specialist=(kind==='survey'&&has(1))||(kind==='move'&&has(2))||
      ((kind==='farm'||kind==='drain')&&has(4,origin));
    const speed=(specialist?2:1)*(1+bonus(origin)/100);
    const start = Math.max(.55,out.length/2.25)/speed, finish = start+labor/speed;
    const duration = kind==='road'?finish:finish+Math.max(.55,back.length/2.65)/speed;
    if(worker)march?.stop(worker);
    const owner=worker||state;
    plans.set(owner,{out,work,back,start,finish,duration,elapsed:0,road});
    state.ap -= cost(kind);
    owner.job = {kind,index,phase:'out',progress:0,remaining:duration};
    if(worker)worker.phase='out';
    else state.party = {kind,phase:'out',yaw:0};
    place(worker||state.party,out,0);
    return '';
  }

  function tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    // 同一帧内若有新聚点、新田或新人物，从实际完工时刻开始按新产量入库。
    while(dt>0){
      let step=dt;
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
        if(unit.tilling&&!unit.target)until((1-unit.tilling.progress)*3/(1+bonus(unit.origin)/100));
      }
      advanceTime(step);
      dt-=step;
    }
  }
  function advanceTime(dt){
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
    if (job.kind === 'road') plan.road.progress=done;
    if (job.kind === 'survey') state.trail = done;
    if (job.kind === 'farm') town(owner.origin).fields[job.index] = done;
    if (job.kind === 'drain') state.drain = done;
    if (job.kind === 'move' && t >= finish) state.moved = job.index+1;
    if (t >= duration-1e-9) {
      if(owner===state)state.party=null;
      else{
        place(party,job.kind==='road'?plan.work:plan.back,1);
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
  return {state,issue,tick,reason,cost,available,cultivate,stopCultivation,...towns,settle};
}
