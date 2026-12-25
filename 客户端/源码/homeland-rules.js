// 河畔开局只有一支劳作队。行动点与队伍占用时间分别结算。
export const orders = {
  survey: {cost: 2},
  farm: {cost: 3},
  drain: {cost: 4},
  move: {cost: 3}
};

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

export function createHomeland({founder,plots,trail,ditch,homes,shelters}) {
  const state = {
    time: 0, ap: 5, fields: plots.map(()=>0), drain: 0, trail: 0,
    moved: 0, job: null, party: null
  };
  let plan;

  function reason(kind,index) {
    if (typeof kind !== 'string' || !Object.hasOwn(orders,kind)) return '没有这道指令';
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
    const cost = orders[kind].cost;
    if (state.ap < cost) return '需要 '+cost+' 点行动点';
    return '';
  }

  function issue(kind,index) {
    const error = reason(kind,index);
    if (error) return error;
    // 菜单可先查询是否还有可选田地，真正下令必须指定一块。
    if (kind === 'farm' && index === undefined) return '请点选一块河畔肥地';
    if (kind === 'move') index = state.moved;

    let work, back, labor;
    if (kind === 'survey') {
      work = route(trail);
      back = route([...trail].reverse().concat(founder));
      labor = Math.max(3.2,work.length/1.32);
    } else if (kind === 'move') {
      work = route([homes[index],...trail,shelters[index]]);
      back = route([shelters[index],...[...trail].reverse(),founder]);
      labor = Math.max(2.8,work.length/1.84);
    } else if (kind === 'drain') {
      work = route(ditch);
      back = route([ditch.at(-1),founder]);
      labor = Math.max(3.8,work.length/1.25);
    } else {
      work = route([plots[index]]);
      back = route([plots[index],founder]);
      labor = 3.8;
    }

    const out = route([founder,work.path[0]]);
    const start = Math.max(.55,out.length/2.25), finish = start+labor;
    const duration = finish+Math.max(.55,back.length/2.65);
    plan = {out,work,back,start,finish,duration,elapsed:0};
    state.ap -= orders[kind].cost;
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
    const {job,party} = state;
    if (!job) return;
    // 以同一条时间轴取样，即使一帧越过多个阶段也会落实工作成果。
    const {start,finish,duration} = plan;
    const t = plan.elapsed += dt;
    const done = Math.min(1,Math.max(0,(t-start)/(finish-start)));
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
  return {state,issue,tick,reason};
}
