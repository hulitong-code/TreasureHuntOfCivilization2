// 河畔开局只有一支劳作队。行动点与队伍占用时间分别结算。
export const orders = {
  found: {cost: 3},
  survey: {cost: 2},
  farm: {cost: 3},
  drain: {cost: 4},
  move: {cost: 3}
};

// id 与河谷行军的五类人物、队旗、模型保持一致。每个聚点每类人物训练一名。
export const residents = [
  {file:'guard',name:'河卫',cost:3,seconds:6,benefit:'迁居少耗 1 点'},
  {file:'scout',name:'勘河人',cost:2,seconds:4,benefit:'可越野 · 勘察快一倍'},
  {file:'settler',name:'迁居队',cost:3,seconds:6,benefit:'迁居用时减半'},
  {file:'trader',name:'渡口行商',cost:3,seconds:6,benefit:'生产少耗 1 点'},
  {file:'artisan',name:'治水工匠',cost:3,seconds:5,benefit:'开田疏沟快一倍'}
];

export const household={id:'household',name:'招纳住户',cost:2,seconds:5};

// 以沿线距离分配行程。疏沟的末端可伸进水里，工人留在岸上。
function route(points) {
  const path = [];
  let length = 0;
  for (const point of points) {
    const x = Math.min(.65, point.x), z = point.z;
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

export function createHomeland({founder,plots,trail,ditch,homes,shelters,hub}) {
  const state = {
    time: 0, ap: 5, fields: plots.map(()=>0), drain: 0, trail: 0,
    moved: 0, job: null, party: null,
    foundation: 0, building: false, founded: false, production: null, units: [],
    population: {men:0,women:0}
  };
  let plan;
  const has=id=>state.units.some(unit=>unit.id===id);
  const cost=kind=>orders[kind].cost-(kind==='move'&&has(0)?1:0);
  const price=id=>residents[id].cost-(has(3)?1:0);
  const count=()=>state.population.men+state.population.women;
  const capacity=()=>state.founded?12+state.fields.filter(n=>n===1).length*(state.drain===1?6:4)+state.moved*2:0;
  const bonus=()=>Math.max(0,Math.floor((count()-10)/4))*5;
  function capacityHint(){
    if(count()<capacity())return '每户一男一女 · 开田、疏沟、迁居可增上限';
    if(state.fields.some(n=>n<1))return '点禹的头像开田，每块田多养活 '+(state.drain===1?6:4)+' 人';
    if(state.drain<1)return '疏沟后每块田多养活 2 人';
    if(state.moved<homes.length)return '迁一户上高地可多住 2 人';
    return '本阶段人口已满';
  }
  function householdReason(){
    if(!state.founded)return '请先建立聚点';
    if(state.production)return '聚点正在生产';
    if(count()+2>capacity())return capacityHint();
    return state.ap<household.cost?'需要 2 点行动点':'';
  }
  function admit(){
    const error=householdReason();
    if(error)return error;
    const {id,cost:paid,seconds:duration}=household;
    state.ap-=paid;
    state.production={id,paid,duration,remaining:duration,progress:0};
    return '';
  }
  function productionReason(id) {
    if(!state.founded)return '请先建立聚点';
    if(!Number.isInteger(id)||!residents[id])return '没有这种人物';
    if(has(id))return '此人已到任';
    if(state.production)return '聚点正在生产';
    if(state.ap<price(id))return '需要 '+price(id)+' 点行动点';
    return '';
  }
  function produce(id) {
    const error=productionReason(id);
    if(error)return error;
    const paid=price(id),duration=residents[id].seconds;
    state.ap-=paid;
    state.production={id,paid,duration,remaining:duration,progress:0};
    return '';
  }
  function cancelProduction() {
    if(!state.production)return;
    state.ap=Math.min(5,state.ap+state.production.paid);
    state.production=null;
  }
  function train(dt) {
    const item=state.production;
    if(!item)return;
    item.remaining=Math.max(0,item.remaining-dt);
    item.progress=1-item.remaining/item.duration;
    if(item.remaining>1e-9)return;
    if(item.id===household.id){
      state.population.men++;state.population.women++;
      state.production=null;
      return;
    }
    // 优先出现在院门前，再向两侧散开，避开仍留在门口的人物。
    const places=[0,-.89,.89,-1.78,1.65].map(dx=>({x:hub.x+dx,z:.12}));
    const at=places.find(p=>state.units.every(u=>Math.hypot(u.x-p.x,u.z-p.z)>.51))||places[0];
    state.units.push({id:item.id,...at,yaw:.18,ap:5,moving:false,resting:false,target:null,path:[]});
    state.production=null;
  }

  function reason(kind,index) {
    if (typeof kind !== 'string' || !Object.hasOwn(orders,kind)) return '没有这道指令';
    if (kind === 'found' && state.founded) return '聚点已建立';
    if (kind === 'found' && !hub) return '没有可用的聚点位置';
    if (state.job) return '劳作队尚未归来';
    if (kind === 'farm') {
      if (index !== undefined) {
        if (!Number.isInteger(index) || index < 0 || index >= plots.length) return '请选择可开垦的地块';
        if (state.fields[index] > 0) return '此地已开垦';
      } else if (!state.fields.includes(0)) return '河畔肥地已全部开垦';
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

  function issue(kind,index) {
    const error = reason(kind,index);
    if (error) return error;
    // 菜单可先查询是否还有可选田地，真正下令必须指定一块。
    if (kind === 'farm' && index === undefined) return '请点选一块河畔肥地';
    if (kind === 'move') index = state.moved;

    const base=state.founded?{x:hub.x,z:hub.z+1.18}:founder;
    let work, back, labor, approach=[];
    if (kind === 'found') {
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
      work = route(ditch);
      back = route([ditch.at(-1),base]);
      labor = Math.max(3.8,work.length/1.25);
    } else {
      work = route([plots[index]]);
      back = route([plots[index],base]);
      labor = 3.8;
    }

    const out = route([base,...approach,work.path[0]]);
    // 以出发时的专长锁定本次工期，中途训练完成不跳过行程。
    const specialist=(kind==='survey'&&has(1))||(kind==='move'&&has(2))||
      ((kind==='farm'||kind==='drain')&&has(4));
    const speed=(specialist?2:1)*(1+bonus()/100);
    const start = Math.max(.55,out.length/2.25)/speed, finish = start+labor/speed;
    const duration = finish+Math.max(.55,back.length/2.65)/speed;
    plan = {out,work,back,start,finish,duration,elapsed:0};
    state.ap -= cost(kind);
    state.job = {kind,index,phase:'out',progress:0,remaining:duration};
    state.party = {kind,phase:'out',yaw:0};
    place(state.party,out,0);
    return '';
  }

  function tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    state.time += dt;
    const points = Math.min(5,state.ap+dt);
    state.ap = Math.abs(points-Math.round(points)) < 1e-10 ? Math.round(points) : points;
    train(dt);
    const {job,party} = state;
    if (!job) return;
    // 以同一条时间轴取样，即使一帧越过多个阶段也会落实工作成果。
    const {start,finish,duration} = plan;
    const t = plan.elapsed += dt;
    const done = t>=finish?1:Math.max(0,(t-start)/(finish-start));
    if (job.kind === 'found'){
      state.foundation=done;
      if(done===1&&!state.founded)state.population={men:5,women:5};
      state.founded=done===1;
      state.building=!state.founded;
    }
    if (job.kind === 'survey') state.trail = done;
    if (job.kind === 'farm') state.fields[job.index] = done;
    if (job.kind === 'drain') state.drain = done;
    if (job.kind === 'move' && t >= finish) state.moved = job.index+1;
    if (t >= duration-1e-9) {
      plan = state.job = state.party = null;
      return;
    }
    job.progress = t/duration;
    job.remaining = duration-t;
    job.phase = party.phase = t < start ? 'out' : t < finish ? 'work' : 'back';
    const fraction = job.phase === 'out' ? t/start : job.phase === 'work' ? done : (t-finish)/(duration-finish);
    place(party,plan[job.phase],fraction);
  }
  return {state,issue,tick,reason,cost,has,price,produce,productionReason,cancelProduction,
    count,capacity,bonus,admit,householdReason,capacityHint};
}
