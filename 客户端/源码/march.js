// 每队持有自己的路线、计时和行动力。实际距离和沿途地表共同决定消耗。
const squads = [
  // 名称，行动力上限，基础秒数，出发地
  ['河卫', 8, 1.03, '苇湾'],
  ['勘河人', 10, .86, '石滩'],
  ['迁居队', 6, 1.24, '高岸'],
  ['渡口行商', 9, .97, '苇湾'],
  ['治水工匠', 7, 1.13, '石滩']
];
const terrain = {plain:10, field:10, sand:12, forest:15, stone:14, hill:17, ford:16};
const EPS = 1e-8;
const recovery = 1.25; // 每秒恢复行动力

function push(heap, item) {
  let i = heap.length;
  while (i > 0) {
    const p = (i-1) >> 1;
    if (heap[p].score <= item.score) break;
    heap[i] = heap[p];
    i = p;
  }
  heap[i] = item;
}
function pop(heap) {
  const min = heap[0], last = heap.pop();
  if (heap.length) {
    let i = 0;
    while (i*2+1 < heap.length) {
      let j = i*2+1;
      if (j+1 < heap.length && heap[j+1].score < heap[j].score) j++;
      if (heap[j].score >= last.score) break;
      heap[i] = heap[j];
      i = j;
    }
    heap[i] = last;
  }
  return min;
}

export function createMarch(data) {
  const {cells, neighbors, sites, roads} = data;
  const seen = new Set();
  const road = new Set(roads.flat());
  const occupied = new Set();
  function spawn(name) {
    const queue = new Set([sites[name]]), choices = [];
    for (const i of queue) {
      const c = cells[i];
      if (!c.site && !occupied.has(i) && c.kind!=='ford') {
        choices.push(i);
      }
      if (choices.length >= 8) break;
      for (const j of neighbors[i]) if (cells[j].known && !cells[j].blocked) queue.add(j);
    }
    // 北侧高屋会遮住旗手。优先站在聚落前方或两侧的开阔地和旧路上。
    const origin=cells[sites[name]];
    function rank(i){
      const c=cells[i],dx=c.x-origin.x,dz=c.z-origin.z;
      const roof=dz<0&&Math.abs(dx)<1.5&&name!=='苇湾';
      return Math.hypot(dx,dz)+(roof?3:0)+(road.has(i)?-.55:0)+(c.kind==='plain'?0:1.1);
    }
    choices.sort((a,b)=>rank(a)-rank(b));
    const pos=choices[0] ?? sites[name];
    occupied.add(pos);
    return pos;
  }
  const units = squads.map(([name,max,seconds,site],id)=>{
    const cell = spawn(site), c = cells[cell];
    return {id,name,ap:max,max,cell,x:c.x,y:c.elev,z:c.z,path:[],goal:null,waypoints:[],destPoint:null,legs:[],
      resting:false,stopping:false,moving:false,seconds,leg:null};
  });

  function stepCost(u, j) {
    const kind = cells[j].kind;
    if (kind==='ford') return u.id===3 ? 10 : 16;
    if (road.has(j)) return 8;
    if (u.id===1 && (kind==='hill' || kind==='forest')) return 10;
    if (u.id===4 && kind==='stone') return 10;
    return terrain[kind] || 10;
  }

  const pitch=Math.sqrt(3), {width,height}=data;
  const vectors=[[pitch,0],[-pitch,0],[pitch/2,1.5],[-pitch/2,1.5],[pitch/2,-1.5],[-pitch/2,-1.5]];
  const point=p=>({x:p.x,z:p.z});
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
  // 先找实际最近的地形样本，再判越界。边缘不能错误吸附到最近的地图点。
  function pick(x,z) {
    if (!Number.isFinite(x)||!Number.isFinite(z)||x< -1||z< -1||x>pitch*width+1||z>1.5*height+1) return -1;
    let best=Infinity, index=-1;
    const base=Math.floor(z/1.5);
    for(let row=base;row<=base+1;row++){
      const offset=(row&1)*.5, col=Math.round(x/pitch-offset+1e-11);
      const d=(x-(col+offset)*pitch)**2+(z-1.5*row)**2;
      if (d<best-1e-10) {
        best=d;
        index=row>=0&&row<height&&col>=0&&col<width ? row*width+col : -1;
      }
    }
    return index;
  }

  // 沿世界直线逐个求地表交界。实际穿越距离计费，不能抄近道穿过河水或峭壁。
  function trace(u,a,b) {
    const dx=b.x-a.x, dz=b.z-a.z, len=Math.hypot(dx,dz);
    if (len<EPS) return {parts:[],cost:0};
    let t=0,cost=0;
    const parts=[];
    while (t<1-EPS) {
      const i=pick(a.x+(t+1e-9)*dx,a.z+(t+1e-9)*dz);
      if (i===-1 || cells[i].blocked) return null;
      const c=cells[i];
      let end=1;
      for(const [vx,vz] of vectors){
        const dot=dx*vx+dz*vz;
        if (dot<EPS) continue;
        const d=(1.5-(a.x-c.x)*vx-(a.z-c.z)*vz)/dot;
        if(d>t+1e-10) end=Math.min(end,d);
      }
      const value=(end-t)*len/pitch*stepCost(u,i)/10;
      if (end<1-EPS) {
        const boundary=pick(a.x+end*dx,a.z+end*dz);
        if (boundary<0||cells[boundary].blocked) return null;
      }
      parts.push({i,from:t,to:end,cost:value});
      cost+=value;
      t=end;
    }
    return {parts,cost};
  }

  const dist=new Float64Array(cells.length), parent=new Int32Array(cells.length);
  // 从当前位置（可以在任意坡面）接入采样网络。短途扩展与远程寻路共享代价。
  function search(u,dest) {
    const goal=cells[dest], current=u.cell;
    const area=new Map(), heap=[];
    const limit=goal ? Infinity : u.ap+EPS;
    dist.fill(Infinity);
    function offer(i,cost,prev) {
      if (cost>limit||cost>=dist[i]-EPS) return;
      parent[i]=prev;dist[i]=cost;
      push(heap,{i,cost,score:cost+(goal ? .8*distance(goal,cells[i])/pitch : 0)});
    }
    offer(current,distance(u,cells[current])/pitch*stepCost(u,current)/10,-1);
    for (const j of neighbors[current]) if (!cells[j].blocked) {
      const segment=trace(u,u,cells[j]);
      if(segment) offer(j,segment.cost,-1);
    }
    while (heap.length) {
      const {i,cost}=pop(heap);
      if(cost!==dist[i]) continue;
      if (!goal) area.set(i,cost);
      if (i===dest) {
        const path=[];
        for(let j=i;j!==-1;j=parent[j]) path.push(cells[j]);
        return path.reverse();
      }
      for(const j of neighbors[i]) if(!cells[j].blocked) {
        offer(j,cost+(stepCost(u,i)+stepCost(u,j))/20,i);
      }
    }
    return goal ? null : area;
  }

  function range(u) {return search(u)}
  const failure=reason=>({ok:false,reason,path:[],cost:0,waypoints:[],destPoint:null});
  function route(u,dest) {
    const index=Number.isInteger(dest)?dest:pick(dest?.x,dest?.z);
    if(!cells[index]) return failure('目标不在河谷内。');
    if(cells[index].blocked) return failure(cells[index].blocked);
    const target=point(Number.isInteger(dest)?cells[index]:dest);
    const chain=index===u.cell ? [] : search(u,index);
    if(!chain) return failure('沿途均受阻，先查看周围的浅滩和山口。');
    const anchors=[point(u), ...chain];
    const prefix=[0,...chain.map(c=>dist[c.i])];
    const last=anchors.at(-1);
    if(distance(last,target)>EPS) {
      anchors.push(target);
      prefix.push(prefix.at(-1)+distance(last,target)/pitch*stepCost(u,index)/10);
    }

    const legs=[];
    let cost=0;
    // 将连续可通行的折线拉直，只在不增加沿途代价时取捷径。
    for(let k=0;k<anchors.length-1;){
      const a=anchors[k];
      let j=Math.min(k+10,anchors.length-1), segment;
      for(;j>k;j--){
        segment=trace(u,a,anchors[j]);
        if(segment && (segment.cost<=prefix[j]-prefix[k]+EPS || j===k+1)) break;
      }
      if(j===k) return failure('行进路线已被阻断。');
      const b=anchors[j];
      let from=point(a);
      function append(to) {
        const len=distance(from,to);
        if(len<EPS) return true;
        const step=trace(u,from,to);
        const i=pick(to.x,to.z);
        if(!step||i<0||cells[i].blocked) return false;
        const duration=u.seconds*(.8*len/pitch+.2*step.cost);
        legs.push({from,to,cost:step.cost,duration,i});
        cost+=step.cost;
        from=to;
        return true;
      }
      // 小段只用于补给、抵达和揭图，坐标始终在原来的直线上。
      for(let n=1;n<segment.parts.length-1;n++) {
        const part=segment.parts[n], t=(part.from+part.to)/2;
        if(!append({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t})) return failure('前方道路不通。');
      }
      if(!append(point(b)))return failure('前方道路不通。');
      k=j;
    }
    return {ok:true,reason:'',path:legs.map(l=>l.i),cost,waypoints:legs.map(l=>l.to),destPoint:target,legs};
  }
  function go(u,dest) {
    const plan=route(u,dest);
    if(!plan.ok) return plan;
    u.path=[...plan.path];
    u.waypoints=plan.waypoints.map(point);
    u.legs=[...plan.legs];
    u.goal=u.path.at(-1)??null;
    u.destPoint=u.goal===null?null:point(plan.destPoint);
    u.leg=null;
    u.resting=!!u.legs.length && u.ap+EPS<u.legs[0].cost;
    u.moving=!!u.legs.length&&!u.resting;
    return plan;
  }
  function stop(u) {
    u.path=[];u.waypoints=[];u.legs=[];u.leg=null;
    u.goal=null;u.destPoint=null;
    u.moving=false;u.resting=false;
  }
  function reveal(u) {
    let frontier=new Set([u.cell]);
    const radius=u.id===1?3:1;
    seen.add(u.cell);
    for(let r=0;r<radius;r++) {
      const next=new Set();
      for(const i of frontier) for(const j of neighbors[i]) {
        next.add(j);seen.add(j);
      }
      frontier=next;
    }
  }
  function advance(u,remaining){
    while(remaining>EPS){
      if (!u.legs.length) {
        u.ap=Math.min(u.max,u.ap+remaining*recovery);
        return;
      }
      if (!u.leg) {
        const next=u.legs[0];
        if(cells[next.i].blocked){stop(u);return}
        if(u.ap+EPS<next.cost)u.resting=true;
        if(u.resting){
          // 长途等一段补给后继续，避免不断走走停停。
          const threshold=Math.max(next.cost,u.max/2);
          const wait=Math.min(remaining,Math.max(0,(threshold-u.ap)/recovery));
          remaining-=wait;u.moving=false;
          u.ap=Math.min(u.max,u.ap+wait*recovery);
          if(u.ap+EPS<threshold) return;
          u.resting=false;
          if(remaining<=EPS)return;
        }
        u.moving=true;
        u.leg={...next,ap:u.ap,elapsed:0,y:u.y};
      }
      const leg=u.leg;
      const delta=Math.min(remaining,leg.duration-leg.elapsed);
      remaining-=delta;leg.elapsed+=delta;
      const f=leg.elapsed/leg.duration;
      u.ap=Math.max(0,leg.ap-leg.cost*f);
      u.x=leg.from.x+(leg.to.x-leg.from.x)*f;
      u.z=leg.from.z+(leg.to.z-leg.from.z)*f;
      u.y=leg.y+(cells[leg.i].elev-leg.y)*f;
      if(leg.elapsed+EPS>=leg.duration) {
        u.x=leg.to.x;u.z=leg.to.z;
        u.y=cells[leg.i].elev;
        u.ap=Math.max(0,leg.ap-leg.cost);
        u.leg=null;u.path.shift();u.waypoints.shift();u.legs.shift();
        if(!u.path.length)stop(u);
        else if(u.ap+EPS<u.legs[0].cost){u.resting=true;u.moving=false}
      }
      u.cell=pick(u.x,u.z);
      if(!u.leg)reveal(u);
    }
  }
  function tick(dt){
    if(!Number.isFinite(dt)||dt<=0)return;
    for(const u of units) advance(u,dt);
  }
  // 地图生成器预留的开局区域用于挑选出生点。玩家只看见聚落和实际队伍的视野。
  for(const cell of Object.values(sites))reveal({cell});
  for(const unit of units)reveal(unit);
  return {units,range,route,go,stop,tick,seen,pick};
}
