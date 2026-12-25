import {valleySize} from './valley-size.js';

// 尖顶六边形，奇数行向右偏半格。所有随机值均来自这张地图的种子。
const SQRT3 = Math.sqrt(3);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const clamp = x => Math.max(0, Math.min(1, x));

function makeRandom(seed) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 插值保持同一山脊、林带或滩涂连片。独立通道避免地貌与植被完全重合。
function noise(random, scaleX, scaleZ, W, H) {
  const stride = Math.ceil(W / scaleX) + 2;
  const samples = Array.from({length: stride * (2 + Math.ceil(H / scaleZ))}, random);
  return (x, z) => {
    x /= scaleX;
    z /= scaleZ;
    const col = Math.floor(x), row = Math.floor(z);
    const i = col + row * stride, dx = ease(x - col), dz = ease(z - row);
    return lerp(lerp(samples[i], samples[i + 1], dx),
      lerp(samples[i + stride], samples[i + stride + 1], dx), dz);
  };
}

function adjacent(i, W, H) {
  const row = Math.floor(i / W), col = i % W, offset = row & 1, result = [];
  if (col > 0) result.push(i - 1);
  if (col < W - 1) result.push(i + 1);
  for (const r of [row - 1, row + 1]) {
    if (r < 0 || r >= H) continue;
    if (col + offset > 0) result.push(r * W + col + offset - 1);
    if (col + offset < W) result.push(r * W + col + offset);
  }
  return result;
}

function distance(a, b) {
  const dx = Math.abs(a.x - b.x) / SQRT3, dz = Math.abs(a.row - b.row);
  return Math.round(Math.max(dz, dx + dz / 2));
}

function path(neighbors, start, end, allow) {
  const prev = new Int32Array(neighbors.length).fill(-1), queue = [start];
  prev[start] = start;
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n];
    if (i === end) {
      const out = [end];
      while (out.at(-1) !== start) out.push(prev[out.at(-1)]);
      return out.reverse();
    }
    for (const j of neighbors[i]) if (prev[j] < 0 && (j === end || allow(j))) {
      prev[j] = i;
      queue.push(j);
    }
  }
  return null;
}

const obstacles = {
  water: '深水急流，步行无法渡河。沿岸寻找浅滩。',
  marsh: '低地积水，步道被淹。可改走高处。',
  mountain: '峭壁阻路，沿山脚寻找山口。',
  gate: '邻地关口未开放，需先取得通行许可。',
  limit: '已到本阶段探索边界，后续时代再向外勘察。'
};
const products = {forest:'木材', stone:'石料', field:'粮食'};
function paint(cell, kind, elev) {
  cell.kind = kind;
  cell.elev = Math.round(elev * 1000) / 1000;
  cell.resource = products[kind] || '';
  cell.blocked = obstacles[kind] || '';
}

export function generateValley(seed, width = valleySize.width, height = valleySize.height) {
  if (typeof seed !== 'string' || !seed.trim()) throw new TypeError('请填写地图种子');
  if (![width,height].every(Number.isInteger) || width<84 || height<54 || width>280 || height>170) {
    throw new RangeError('地图尺寸应在 84 × 54 和 280 × 170 之间');
  }
  const random = makeRandom(seed);
  const neighbors = Array.from({length:width*height}, (_, i) => adjacent(i,width,height));
  // 固定的随机序列产生替补布局，同一种子在重选后仍可复现。
  for (let attempt = 0; attempt < 24; attempt++) {
    const map = build(seed, random, neighbors, width, height);
    if (map) return map;
  }
  throw new Error('河谷地形无法连通，请更换地图种子');
}

function build(seed, random, neighbors, W, H) {
  const at = (col, row) => col + W * row;
  const pick = a => a[Math.floor(random() * a.length)];
  const mid = Math.floor(W/2)-2 + Math.floor(random()*5), row0 = Math.floor(H/2)-2 + Math.floor(random()*5);
  const side = pick([-1, 1]), stoneSide = pick([-1, 1]);
  const center = mid + (row0 & 1) * .5;
  const village = at(mid - 2 * side, row0);
  const high = at(mid + 3 * side, row0);
  const stone = at(mid - 4 * side, row0 + pick([3,4]) * stoneSide);
  const sites = {'石滩':stone, '苇湾':village, '高岸':high};
  const crossings = [-pick([2,3]), pick([2,3])].map(d => row0 + d);
  const outerFords = new Set(crossings);
  for (const dir of [-1,1]) {
    for (let r=row0+dir*pick([15,17,19]); r>3 && r<H-4; r+=dir*pick([16,19,22])) {
      outerFords.add(r);
    }
  }

  // 从河谷中央向南北各延伸一段曲流，约束相邻河段的偏移，保证水道连续。
  const channel = [], halfWidth = [];
  for (const sign of [-1, 1]) {
    let x = center;
    const sweep = .68 + random() * .75;
    for (let r = row0; r >= 0 && r < H; r += sign) {
      const delta = Math.abs(r - row0);
      if (delta > 4) {
        if (delta === 5 || (delta - 5) % 7 === 0) {
          const bend = Math.max(W*.22 - x, Math.min(W*.78 - x, (random() * 2 - 1) * 6));
          for (let d = 1; d <= 7; d++) {
            const row = r + (d - 1) * sign;
            if (row >= 0 && row < H) channel[row] = x + ease(d / 7) * bend;
          }
          x += bend;
        }
        halfWidth[r] = 1.08 + random() * .62 + clamp((delta-8)/14)*clamp((W-84)/200)*.72;
      } else {
        if (delta) x = center + side * sweep * ease(delta/4) + (random() - .5) * .36;
        channel[r] = x;
        halfWidth[r] = 1.12 + random() * .2;
      }
    }
  }
  // 沿主河两岸交替引入支流。越宽广的地图包含越多支流及沿河浅滩。
  const upstream = pick([-1, 1]), branches = [];
  const tributaryCount = Math.max(1,Math.round((H-16)/36));
  for (const dir of [-1,1]) for (let k=0; k<tributaryCount; k++) {
    const sideOfRiver = upstream * dir * (k%2 ? -1 : 1);
    const interval = (H/2 - 7) / tributaryCount;
    const offset = Math.round(7 + (k+.36+random()*.27)*interval);
    const confluence = row0 + dir * offset;
    const mouth = channel[confluence], centerline = [confluence];
    const lower = Math.max(3,confluence-interval*.82,dir>0 ? row0+8 : 0);
    const upper = Math.min(H-4,confluence+interval*.82,dir<0 ? row0-8 : H);
    let y = confluence;
    while (centerline.length <= W+1) {
      const next = Math.max(lower, Math.min(upper, y + (random() - .5) * 7));
      for (let j = 1; j <= 7; j++) centerline.push(lerp(y, next, ease(j / 7)));
      y = next;
    }
    const fords = new Set();
    for (let d=pick([12,15,18]);d<W;d+=pick([18,23,27])) {
      fords.add(Math.round(mouth+sideOfRiver*d));
    }
    branches.push({mouth,sideOfRiver,centerline,lower,upper,fords,half:.93+random()*.32});
  }
  const field = (sx,sz)=>noise(random,sx,sz,W,H);
  const ridge = field(10,7), slope = field(4.5,4);
  const wood = field(4,3), crop = field(3.8,2.7), rock = field(5.2,4);
  const cells = Array.from({length:W*H}, (_,i) => {
    const col = i % W, row = Math.floor(i / W), x = col + (row & 1) * .5;
    const cell = {i, col, row, x:x*SQRT3, z:row*1.5, site:'', known:false};
    const dx = Math.abs(x - channel[row]), river = dx - halfWidth[row];
    let bank = river, shallow = river<=0 && outerFords.has(row);
    for (const branch of branches) {
      if (row<branch.lower-5 || row>branch.upper+5) continue;
      const d = (x-branch.mouth)*branch.sideOfRiver;
      if (d<0) continue;
      const j = Math.floor(d);
      const dist = Math.abs(row-lerp(branch.centerline[j],branch.centerline[j+1],d-j))-branch.half;
      bank = Math.min(bank,dist);
      if (dist<=0 && branch.fords.has(col)) shallow = true;
    }
    const outside = Math.min(col, W - 1 - col, row, H - 1 - row);
    const basin = Math.hypot((x-center)/8, (row-row0)/6);
    const terrain = ridge(x,row)*.64 + slope(x,row)*.34 + random()*.08;
    const altitude = terrain * (.53 + .47*clamp((basin-.58)*1.26)) +
      clamp((4-outside)/4)*.25 - clamp((3-bank)/3)*.18;
    const local = wood(x,row)*.86 + random()*.14;
    if (bank <= 0) {
      if (shallow) paint(cell,'ford',.03);
      else paint(cell,'water',0);
    } else if (altitude > .725) paint(cell,'mountain',.95 + clamp((altitude-.725)*3.1)*1.05);
    else if (altitude > .59) {
      if (rock(x,row) > .64) paint(cell,'stone',.41+random()*.24);
      else paint(cell,'hill',.4+(altitude-.59)*3.1);
    } else if (bank < 1.45 && local > .68) paint(cell,'marsh',.075+random()*.035);
    else if (bank < .65 && crop(x,row)<.39) paint(cell,'sand',.1+random()*.055);
    else if (local > .59) paint(cell,'forest',.19+clamp(altitude)*.27);
    else if (crop(x,row) > .57 && (bank < 4 || basin < 1.18)) paint(cell,'field',.155+random()*.07);
    else paint(cell,'plain',.145+clamp(altitude)*.34);
    if (!outside) cell.blocked = obstacles.limit;
    else if (outside===1 && (i%17===0 || i%29===0) && !cell.blocked) cell.blocked = obstacles.gate;
    return cell;
  });

  for (const [name, i] of Object.entries(sites)) {
    const cell = cells[i];
    if (cell.kind==='water' || cell.kind==='ford') return null;
    paint(cell, i === high ? 'hill' : 'plain', i === high ? .58 : i === stone ? .33 : .17);
    cell.site = name;
  }

  // 两条通往高岸的路径使用不同浅滩，除首尾外不共享任何地块。
  // 起始谷地可修通山腰、加固泥滩，但绝不把积水河道直接改成旱地。
  const dry = j => cells[j].kind!=='water' && cells[j].kind!=='ford';
  const roads = [];
  for (const row of crossings) {
    const route = path(neighbors, village, high, j => {
      const c = cells[j];
      return c.i!==stone && (c.row-row0)*(row-row0)>0 &&
        Math.abs(c.row-row0)<=Math.abs(row-row0) && Math.abs(c.col-mid)<5 &&
        (dry(j) || (c.row===row && c.kind==='ford'));
    });
    if (!route || !route.some(j => cells[j].kind==='ford')) return null;
    roads.push(route);
  }
  const supply = path(neighbors, village, stone, j => dry(j) && Math.abs(cells[j].col-mid)<8);
  if (!supply || supply.length > 8) return null;
  roads.push(supply);
  const reserved = new Set(roads.flat());
  for (const i of reserved) {
    const c=cells[i];
    if (!c.site && c.kind!=='ford') paint(c,'plain',.18+random()*.1);
  }

  // 为三村各保留本地物资和落脚点。只从非道路、非河道的邻格选取。
  function place(from, kind, level) {
    const choices=neighbors[from].filter(i=>!reserved.has(i) && dry(i));
    if (!choices.length) return false;
    const i=pick(choices);
    paint(cells[i],kind,level);
    reserved.add(i);
    return true;
  }
  if (!place(stone,'stone',.47) || !place(stone,'forest',.31) ||
      !place(village,'field',.16) || !place(high,'field',.3) || !place(high,'plain',.35)) return null;
  if (!neighbors[village].some(j => cells[j].kind==='water')) return null;
  // 苇湾近郊的小林供修渡取材。沿现有通路两侧选择相连的林地。
  const near = new Set(neighbors[village].flatMap(i=>cells[i].blocked ? [] : neighbors[i]));
  const groves = [...near].filter(i=>!reserved.has(i) && dry(i)).map(i=>[i,
    neighbors[i].filter(j=>dry(j) && !reserved.has(j))]).filter(([,adj])=>adj.length);
  if (!groves.length) return null;
  const [woodland, grove] = pick(groves);
  for (const i of [woodland,pick(grove)]) {
    paint(cells[i],'forest',.22+random()*.09);
    reserved.add(i);
  }
  for (const c of cells) {
    c.known = distance(c,cells[village])<=5 || distance(c,cells[high])<=4 ||
      distance(c,cells[stone])<=4 || reserved.has(c.i);
  }

  // 从北麓延伸一条短山脊，作为勘路时的地标。保留山脚的通道和农田。
  const anchors = cells.filter(c => c.known && c.row < row0 - 1 &&
    Math.abs(c.col - mid) >= 5 && dry(c.i) && c.kind!=='marsh' && !reserved.has(c.i) &&
    Math.min(...Object.values(sites).map(i => distance(c,cells[i]))) >= 3);
  if (anchors.length) {
    const peak = pick(anchors), tilt = (random() - .5) * 1.5;
    const summit = 1.46 + .37 * random();
    const peaks = [];
    for (const c of cells) {
      if (Math.abs(c.col - peak.col)>5 || Math.abs(c.row-peak.row)>6 ||
          reserved.has(c.i) || !dry(c.i) || c.kind==='marsh') continue;
      if (Object.values(sites).some(i=>distance(c,cells[i])<2)) continue;
      const dx = (c.x-peak.x)/SQRT3, dz = c.row-peak.row;
      const slopeHeight = summit - Math.hypot(dx + dz * tilt, dz * .77) * .67 + random() * .12;
      if (slopeHeight < .45) continue;
      if (c.known) peaks.push({c,slopeHeight});
      if (slopeHeight > c.elev) {
        if (!c.known && slopeHeight >= .9) paint(c,'mountain',slopeHeight);
        else paint(c,'hill',Math.min(.85,slopeHeight));
      }
    }
    peaks.sort((a,b)=>b.slopeHeight-a.slopeHeight);
    for (const {c,slopeHeight} of peaks.slice(0,pick([3,4,5]))) {
      paint(c,'mountain',Math.max(.96,c.elev,slopeHeight));
    }
  }
  if (cells.filter(c=>c.known && c.kind==='mountain' && c.row<row0).length<3) return null;
  // 绘制水流时沿生成用的主河道和支流取切线，不从陆地边缘猜测流向。
  return {seed,width:W,height:H,cells,sites,roads,start:village,neighbors,
    hydrology:{channel,halfWidth,branches:branches.map(({sideOfRiver,mouth,centerline,lower,upper,half})=>
      ({sideOfRiver,mouth,centerline,lower,upper,half}))}};
}
