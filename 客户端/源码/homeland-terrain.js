import {valleySpan} from './valley-size.js';

// 所有位置以连续世界坐标表示。地貌、开局、地标和植被各用独立的种子序列。
function sequence(seed) {
 let h=2166136261;
 for(const c of seed)h=Math.imul(h^c.codePointAt(0),16777619);
 return (min=0,max=1)=>{
  h=(h+0x6d2b79f5)|0;
  let v=Math.imul(h^h>>>15,1|h);
  v^=v+Math.imul(v^v>>>7,61|v);
  return min+(max-min)*(((v^v>>>14)>>>0)/4294967296);
 };
}
const {sin,cos,abs,min,max,floor}=Math;
const point=(x,z)=>({x,z});
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const {xMax,zMax}=valleySpan();
const area={minX:-2-xMax/2,maxX:-2+xMax/2,minZ:-zMax/2,maxZ:zMax/2};
// 高程缓存和连通性队列用整数索引，镜头和行动边界始终保留实际小数范围。
const xMin=floor(area.minX),zMin=floor(area.minZ);
const sampleWidth=Math.ceil(area.maxX)-xMin,sampleHeight=Math.ceil(area.maxZ)-zMin;

function field(rng,scale){
 const samples=Float32Array.from({length:128*128},()=>rng(-1,1));
 return (x,z)=>{
  x/=scale;z/=scale;
  const i=floor(x),j=floor(z),u=smooth(x-i),v=smooth(z-j);
  const a=i&127,b=(i+1)&127,c=(j&127)*128,d=((j+1)&127)*128;
  return mix(mix(samples[c+a],samples[c+b],u),mix(samples[d+a],samples[d+b],u),v);
 };
}

function river(rng){
 const p=rng(0,6.28),q=rng(0,6.28),r=rng(0,6.28);
 const bend=rng(2.8,5.4),freq=rng(.19,.31),w=rng(2.2,2.95);
 const outer=rng(4.7,7.6),flow=rng(.063,.104);
 function west(z){
  const ripples=.17*sin(z*1.55+p)+.11*cos(z*.92+q)+.06*sin(z*3+r);
  return 1.13+ripples+smooth((abs(z)-2.8)/7.6)*(bend*sin(freq*z+p)+1.34*sin(.56*z+q))+
   smooth((abs(z)-13)/16)*outer*sin(flow*z+r);
 }
 function east(z){
  return west(z)+w+.29*cos(.6*z+p)+.17*sin(1.36*z+q)+.08*cos(2.75*z+r)+
   smooth((abs(z)-12)/16)*(.75+.95*sin(.23*z+p));
 }
 const fords=[];
 for(const [low,high] of [[6.2,9.7],[15,19.3],[26,32],[39,45],[52,58],[65,72],[79,area.maxZ-1.5]]){
  for(const z of [rng(-high,-low),rng(low,high)])fords.push(point((west(z)+east(z))*.5,z));
 }
 return {west,east,fords};
}

// 开局至少保留一个河畔院落、三块肥地和连接高地的小路。由院落反推屋舍、由沟渠反推田界。
function birthplace(rng,west){
 const founder=point(0,0),hub=point(rng(-2.87,-2.1),rng(-2.05,-1.59));
 const homes=[
  point(hub.x+rng(1.69,1.86),hub.z+rng(-.29,.07)),
  point(hub.x+rng(.36,1.24)*(rng()<.5?1:-1),hub.z-rng(1.74,1.89)),
  point(hub.x-rng(1.68,1.92),hub.z+rng(-.46,.04))
 ];
 const shelters=[point(rng(-7.87,-7.06),rng(-2.78,-2.26)),
  point(rng(-7.96,-7.1),rng(-.57,-.2)),point(rng(-7.82,-7.05),rng(1.36,2.08))];
 const pass=rng(-.94,-.07);
 const trail=[point(rng(-.64,-.41),rng(-.33,-.1)),point(rng(-1.68,-1.25),rng(-.46,-.12)),
  point(hub.x,hub.z+rng(1.24,1.48)),point(homes[2].x,rng(-.65,-.2)),
  point(-5.21,pass),point(-5.84,pass+rng(-.21,.21)),point(-6.62,pass+rng(-.22,.22))];
 const ditch=[point(-5.14,rng(.5,.8))],plots=[];
 let x=rng(-5.08,-4.98);
 for(let i=0;i<3;i++){
  const w=rng(1.4,1.63),d=rng(1.02,1.24),cx=x+w*.5;
  const z=rng(.52,.8);
  ditch.push(point(cx,z));
  plots.push({x:cx,z:z+.5*d+rng(.31,.43),w,d,angle:rng(-.12,.12)});
  x+=w+rng(.2,.28);
 }
 const mouth=rng(.66,1.16);
 ditch.push(point(.35,rng(.53,.82)),point(.66,mouth),point(west(mouth)+.45,mouth));
 return {founder,hub,homes,shelters,plots,trail,ditch};
}

// 近村的高岸有一道可勘察的坡口，其余坡面围成断崖，无法从背面绕过。
function highland(rng){
 const edge=rng(5.26,5.37),slope=rng(.96,1.1),phase=rng(0,6.28);
 const west=rng(9.83,10.86),north=rng(4.48,5.24),south=rng(3.94,4.83);
 return (x,z)=>{
  if(x> -5.16||x< -11.3||z>5.2||z< -5.6)return 0;
  const side=sin(2*z+phase),end=cos(2*x+phase);
  return smooth(min((-x-edge+.09*side)/slope,(x+west+.3*side)/1.25,
   (north+z+.26*end)/1.24,(south-z-.26*end)/1.31));
 };
}
function onPath(x,z,trail){
 if(x< -6.62||x> -5.12)return false;
 let i=4;
 while(i<6&&x<trail[i].x)i++;
 const a=trail[i-1],b=trail[i];
 return abs(z-mix(a.z,b.z,(x-a.x)/(b.x-a.x)))<.38;
}

// 分段的山口横切山脊，湖盆沿独立的低地带散布。
function ranges(rng,side){
 const ridges=[],lakes=[];
 const extent=floor((area.maxZ-8)/25)*25;
 for(let x=17;x<xMax/2;x+=24){
  const passes=[];
  for(let z=-extent;z<=extent;z+=25){
   passes.push({z:z+rng(-6,6),slope:rng(-.47,.47),width:rng(.82,1.36)});
  }
  ridges.push({
   x:side*(x+rng(-1.86,1.86)),phase:rng(0,6.28),freq:rng(.095,.244),
   width:rng(4.4,7.3),peak:rng(2.24,3.28),passes
  });
 }
 for(let x=29;x<xMax/2-7;x+=25)for(let z=-extent;z<=extent;z+=25){
  lakes.push({x:side*(x+rng(-5.5,5.5)),z:z+rng(-6,6),tilt:rng(-.64,.64),
   rx:rng(2.6,5.8),rz:rng(2.55,5.8)});
 }
 lakes.push({x:side*rng(12,18.3),z:rng(11.6,16.3)*(rng()<.5?1:-1),
  tilt:rng(-.48,.48),rx:rng(2,3.52),rz:rng(1.8,3.43)});
 return {ridges,lakes,nearby:[]};
}

function relief(rng,{west,east,fords},shelfHeight){
 const broad=field(rng,4.7),fold=field(rng,2.15),detail=field(rng,.92),climate=field(rng,13.8);
 const offset=rng(.92,1.18),phase=rng(0,6.28);
 const sides=[ranges(rng,-1),ranges(rng,1)];
 // 逐行采样时复用河岸、山脊和浅滩的横截面。
 let lastZ,left,right,ford;
 function crossSection(z){
  lastZ=z;left=west(z);right=east(z);
  ford=Infinity;
  for(const f of fords)ford=min(ford,abs(f.z-z));
  for(const side of sides){
   for(const r of side.ridges){
    r.axis=r.x+4.3*sin(r.freq*z+r.phase)+1.78*cos(.42*z+phase)+1.28*sin(.063*z+r.phase);
    r.amplitude=r.peak*(.85+.24*sin(.16*z+2*r.phase)+.18*cos(.39*z+r.phase));
   }
   side.nearby.length=0;
   for(const l of side.lakes)if(abs(z-l.z)<l.rz*1.65)side.nearby.push(l);
  }
 }
 return (x,z,kind=false)=>{
  if(z!==lastZ)crossSection(z);
  const a=broad(x,z),b=fold(x,z),c=detail(x,z),weather=climate(x,z);
  const shore=max(left-x,x-right);
  const grit=.011*sin(3.1*x+z+phase)*cos(z*2.6)+.009*sin(7*x-5*z)+.026*c;
  const flat=.193+grit;
  const shelf=shelfHeight(x,z);
  // 在河滩及新手劳作范围内压平大尺度起伏，不抹去细小地表变化。
  const outer=smooth(max(abs(z)-3.86,-x-9.55,x-1.4)*.46);
  const land=outer*smooth((shore-.39)*.45)*(1-shelf);
  let y=flat+offset*shelf;
  let canyon=false,marsh=false;
  if(land>0){
   const side=x<0?sides[0]:sides[1];
   const hills=.78*smooth(a*.77+.36*b+.13*c+.26)+.27*smooth(.22-weather);
   let rock=0;
   for(const r of side.ridges){
    const distance=abs(x-r.axis+.78*b+.38*c);
    if(distance>=r.width)continue;
    const crest=smooth(1-distance/r.width);
    let cut=Infinity;
    for(const p of r.passes)cut=min(cut,abs(z-p.z-p.slope*(x-r.x)+.52*b+.17*c)-p.width);
    canyon||=crest>.16&&cut<.66;
    rock=max(rock,crest*(r.amplitude+.6*a+.36*b+.32*c)*(.04+.96*smooth(cut*.69)));
   }
   y+=land*(hills+rock+.08*b+.06*c);
   // 只在相交的湖盆采样。浅草滩与自然坡面连成一片，河道过水处不被湖岸截断。
   marsh=shore<2.68&&a+.36*b<-.14;
   for(const l of side.nearby){
    const dx=(x-l.x+(z-l.z)*l.tilt)/l.rx,dz=(z-l.z)/l.rz;
    const rim=dx*dx+dz*dz-1+.19*b+.13*c;
    marsh||=rim<.81;
    if(rim<1.15)y=mix(y,mix(-.34,mix(flat*.73,y,smooth(rim*.9)),smooth((rim+.44)*1.28)),land);
   }
  }
  if(shore<.47)y=mix(-.34,y,smooth((shore+.68)/1.15));
  // 过河处保留连续的石滩，两侧过渡到深水，不生成隐形水上通路。
  const fordWidth=.48+.07*cos(2*x+phase);
  if(ford<.8&&shore<.68)y=max(y,.086+.009*c-.42*smooth((ford-fordWidth)*3.2));
  if(!kind)return min(3.95,y);
  if(y<.056)return 'water';
  if(shore<.28&&ford<fordWidth+.05)return 'ford';
  if(y>1.56)return 'mountain';
  if(canyon)return 'canyon';
  if(marsh&&y<.53)return 'marsh';
  if((b-.49*a+.3*c+.71*weather>.2&&y<1.42)||(z< -3.77&&z> -5.32&&x< -3&&x> -5.75))return 'forest';
  return y>.57?'hill':'plain';
 };
}

// 在寻路和渲染之间共享一张高程采样面。插值查询连续，不对人物位置或指令吸附。
function elevation(height){
 const n=4,x0=xMin-2,z0=zMin-2;
 const w=(sampleWidth+4)*n+1,h=(sampleHeight+4)*n+1;
 const map=new Float32Array(w*h);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++)map[j*w+i]=height(i/n+x0,j/n+z0);
 function ground(x,z){
  const u=(x-x0)*n,v=(z-z0)*n;
  if(u<0||v<0||u>=w-1||v>=h-1)return height(x,z);
  const i=floor(u),j=floor(v),k=j*w+i;
  return mix(mix(map[k],map[k+1],u-i),mix(map[k+w],map[k+w+1],u-i),v-j);
 }
 function level({x,z},r){
  const y=ground(x,z),half=Math.ceil(n*r*1.62);
  const cx=Math.round((x-x0)*n),cz=Math.round((z-z0)*n);
  for(let j=cz-half;j<=cz+half;j++)for(let i=cx-half;i<=cx+half;i++){
   const d=Math.hypot(i/n+x0-x,j/n+z0-z)/r,k=j*w+i;
   map[k]=mix(y,map[k],smooth((d-.92)*1.86));
  }
 }
 return {ground,level};
}

const labels={grain:'粮食',wood:'木材',stone:'石料'};
const villageNames=['槐里','泉邑','桐村','白沙','栗乡','青丘','石埠','南塬','汀兰','桑野','白榆','蒲泽','云溪','竹坞','陶河','崖柏',
 '赤岗','北滩','枣林','芦湾','松涧','东谷','玉台','麦坡','百泉','杏野','风陵','桐泽'];
const tribeNames=['赤羽部','玄鸟部','白麓部','涂山部','青竹部','石熊部','鹿鸣部','长风部','朱雀部','桑林部','河狼部','飞廉部','云泽部','苍梧部','玉泉部','古柏部',
 '青兕部','长弓部','桐鱼部','白鹭部','鸣鸢部','野牛部','泉石部','飞雁部','苍松部','林虎部','赤陶部','连山部'];
const columns=8,rows=3;

// 用半步采样筛出与河畔连通的候选地。队列存放行列索引，不按地图面积分配临时坐标对象。
function reachableSites(rng,ground,passable,west){
 const stride=2*sampleWidth+1;
 const queue=new Uint32Array(stride*(2*sampleHeight+1)),visited=new Uint8Array(queue.length);
 const start=-2*(xMin+zMin*stride);
 const districts=Array.from({length:columns*rows},()=>[]),near=[],all=[];
 function clear(x,z){
  const y=ground(x,z);
  return y>.07&&y<1.44&&passable(x,z,false);
 }
 queue[0]=start;visited[start]=1;
 let count=1;
 const directions=[-1,1,-stride,stride];
 for(let i=0;i<count;i++){
  const index=queue[i];
  const x=xMin+(index%stride)*.5,z=zMin+floor(index/stride)*.5;
  if(x>area.minX+2&&x<area.maxX-2&&abs(z)<area.maxZ-2&&(abs(z)>5.7||x< -11.4||x>5.5)){
   const p=point(x+rng(-.19,.19),z+rng(-.19,.19));
   all.push(p);
   districts[district(p)].push(p);
   if(x*x+z*z<400&&p.x<west(p.z)-1.4)near.push(p);
  }
  for(const d of directions){
   const next=index+d;
   if(visited[next])continue;
   const u=xMin+(next%stride)*.5,v=zMin+floor(next/stride)*.5;
   if(u<=area.minX||u>=area.maxX||v<=area.minZ||v>=area.maxZ){visited[next]=1;continue}
   // 双线性高程在两点间单调；检查每个采样点，不跨越山脊和水面。
   if(!clear((x+u)*.5,(z+v)*.5))continue;
   visited[next]=1;
   if(clear(u,v))queue[count++]=next;
  }
 }
 return {districts,near,all};
}

function district({x,z}){
 return floor((x-area.minX)*columns/xMax)+columns*floor((z-area.minZ)*rows/zMax);
}

// 在每个大区分配不同用途的地标，候选点依坡度、植被和间距评分。划区不限制行军。
function landmarks(rng,{passable,ground,biome,level,fords,west}){
 const {districts,near,all}=reachableSites(rng,ground,passable,west);
 const features=[],villages=[...villageNames],tribes=[...tribeNames];
 const take=list=>list.splice(floor(rng(0,list.length)),1)[0];
 function place(kind,sites,low=0,high=Infinity){
  const town=kind==='village'||kind==='tribe',yard=kind==='wood'||kind==='stone';
  const radius=town?1.35:yard?1.45:.75;
  const local=sites===near;
  let best,score=-Infinity;
  function rate(p,relax){
   const {x,z}=p,y=ground(x,z);
   if(y<.12||y>1.42||!passable(x,z,false))return;
   // 整个场院都避开近村高岸。只检测圆周上的离散点可能漏过陡坡的尖角。
   if((town||yard)&&max(0,-11.3-x,x+5.16)**2+max(0,-5.6-z,z-5.2)**2<radius**2)return;
   const dist=x*x+z*z;
   if((local||!relax)&&(dist<low*low||dist>high*high))return;
   if(fords.some(f=>abs(f.z-z)<2&&abs(f.x-x)<(relax?3:4)))return;
   let nearest=256;
   for(const f of features){
    const d=(f.x-x)**2+(f.z-z)**2;
    const gap=relax?3.9:local?4.45:town&&(f.kind==='village'||f.kind==='tribe')?14.5:6.1;
    if(d<gap*gap)return;
    nearest=min(nearest,d);
   }
   let spread=0;
   const samples=yard?16:8;
   for(let j=0;j<samples;j++){
    const a=2*j*Math.PI/samples,u=x+radius*cos(a),v=z+radius*sin(a);
    if(!passable(u,v,false))return;
    spread=max(spread,abs(y-ground(u,v)));
   }
   if(spread>(relax?.89:.48))return;
   const soil=biome(x,z);
   let merit=rng(0,1)-spread*1.24+nearest*.003;
   if(kind==='wood')merit+=soil==='forest'?1.7:0;
   if(kind==='grain')merit+=soil==='plain'?1.6:0;
   if(kind==='stone')merit+=y*1.26;
   if(local)merit-=.09*abs(Math.sqrt(dist)-(low+high)*.5);
   if(merit>score){score=merit;best=p}
  }
  // 偶有被水域、峭壁阻断的地区，可放宽间距，从其他可达位置补足。
  if(sites.length)for(let i=0;i<112;i++)rate(sites[floor(rng(0,sites.length))],false);
  if(!best)for(const p of sites)rate(p,false);
  if(!best)for(const p of sites)rate(p,true);
  if(!best)for(const p of all)rate(p,true);
  if(!best)throw new Error('未找到可达的地标位置');
  const name=town?take(kind==='tribe'?tribes:villages):labels[kind];
  features.push({...best,kind,name,r:kind==='tribe'?rng(3.5,5.2):radius});
  // 木场、石场沿外围放置工棚，含高程插值余量留足半径 1.45 的施工平地。
  level(best,town?1.64:yard?1.98:radius);
  return best;
 }
 const first=place('village',near,9,15);
 place('wood',near,6,12);place('stone',near,6,12);place('grain',near,5.7,12);
 for(const [i,sites] of districts.entries()){
  if(i!==district(first))place('village',sites,15);
  place('tribe',sites,16);
 }
 for(const sites of districts){
  for(const kind of Object.keys(labels)){
   place(kind,sites,14);
   place(kind,sites,14);
   if(rng()<.84)place(kind,sites,14);
  }
 }
 return features;
}

export function generateHomeland(input){
 const seed=String(input??'').trim();
 if(!seed)throw new TypeError('请填写地图种子');
 const channel=river(sequence(seed+'/河道'));
 const start=birthplace(sequence(seed+'/河畔'),channel.west);
 const shelfHeight=highland(sequence(seed+'/高地'));
 const height=relief(sequence(seed+'/地势'),channel,shelfHeight);
 const {ground,level}=elevation(height);
 function biome(x,z){
  const y=ground(x,z);
  if(y<.056)return 'water';
  if(y>1.56)return 'mountain';
  const type=height(x,z,true);
  return type==='water'?'marsh':type==='mountain'?'hill':type;
 }
 function passable(x,z,surveyed=false,scout=false){
  if(!(x>=area.minX&&x<=area.maxX&&z>=area.minZ&&z<=area.maxZ))return false;
  const y=ground(x,z);
  if(y<.056||y>1.56)return false;
  if(scout)return true;
  const shelf=shelfHeight(x,z);
  if(shelf>0)return surveyed&&(shelf===1||onPath(x,z,start.trail));
  return true;
 }
 const features=landmarks(sequence(seed+'/地标'),{passable,ground,biome,level,fords:channel.fords,west:channel.west});
 return {seed,...start,...channel,features,biome,passable,ground,bounds:{...area},random:sequence(seed+'/林木'),
  scatter:salt=>sequence(seed+'/区块/'+salt)};
}
