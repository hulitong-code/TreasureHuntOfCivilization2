import {mountains,waterways} from './homeland-yiluo.js';
import {homelandSpan} from './valley-size.js';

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
const {xMax,zMax}=homelandSpan();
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

// 盆地向山地渐高，沿河两岸保留可通行的低地。坡口和河道由同一份水系决定。
function relief(rng,channel,shelfHeight){
 const broad=field(rng,4.7),fold=field(rng,2.15),detail=field(rng,.92),climate=field(rng,13.8);
 const offset=rng(.92,1.18),phase=rng(0,6.28);
 return (x,z,kind=false)=>{
  const a=broad(x,z),b=fold(x,z),c=detail(x,z),weather=climate(x,z);
  const shore=channel.shore(x,z);
  const flat=.193+.011*sin(3.1*x+z+phase)*cos(z*2.6)+.009*sin(7*x-5*z)+.026*c;
  const shelf=shelfHeight(x,z);
  const outer=smooth(max(abs(z)-3.86,-x-9.55,x-1.4)*.46);
  const land=outer*smooth((shore-.39)*.45)*(1-shelf);
  let y=flat+offset*shelf,rock=0;
  if(land>0){
   rock=mountains(x,z,a,b,c);
   const edge=smooth(max((abs(x)-67)/58,(z-39)/40,(-z-61)/44));
   const basin=mix(.48,1,edge);
   const hills=(.78*smooth(a*.77+.36*b+.13*c+.26)+.27*smooth(.22-weather))*basin;
   y+=land*(hills+max(0,rock)+.08*b+.06*c);
  }
  if(shore<.47)y=mix(-.34,y,smooth((shore+.68)/1.15));
  // 在渡口中心线留出连续浅滩，岸边的摩擦带略宽于半里采样网格。
  const ford=shore<.78?channel.crossing(x,z):Infinity;
  if(ford<1.05)y=max(y,.09+.009*c-.42*smooth((ford-.65)*3.2));
  if(!kind)return min(3.95,y);
  if(y<.056)return 'water';
  if(shore<.28&&ford<.71)return 'ford';
  if(y>1.56)return 'mountain';
  if(rock<0)return 'canyon';
  if(shore<2.68&&a+.36*b<-.14&&y<.53)return 'marsh';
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
   // 产地核心已通过河岸距离检查，外围过渡区保留水面与浅滩。
   if(d<.92||map[k]>.11)map[k]=mix(y,map[k],smooth((d-.92)*1.86));
  }
 }
 return {ground,level};
}

const labels={grain:'耕地',wood:'木材',stone:'石料',clay:'黏土',copper:'铜矿',jade:'玉石'};
const villageNames=['槐里','泉邑','桐村','白沙','栗乡','青丘','石埠','南塬','汀兰','桑野','白榆','蒲泽','云溪','竹坞','陶河','崖柏',
 '赤岗','北滩','枣林','芦湾','松涧','东谷','玉台','麦坡','百泉','杏野','风陵','桐泽'];
const tribeNames=['高岸','石滩','赤岭','赤羽','玄鸟','白麓','涂山','青竹','石熊','鹿鸣','长风','桑林','河狼','云泽','玉泉','古柏',
 '青兕','长弓','桐鱼','白鹭','鸣鸢','野牛','泉石','飞雁','苍松','林虎','赤陶','连山'];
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
   if(x*x+z*z<400&&p.x<min(0,west(p.z)-1.4)&&p.z<7.6)near.push(p);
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
function landmarks(rng,{passable,ground,biome,level,fords,west,shore}){
 const {districts,near,all}=reachableSites(rng,ground,passable,west);
 const features=[],villages=[...villageNames],tribes=[...tribeNames],factions=[];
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
   if(dist<low*low||dist>high*high)return;
   // 留出河岸与高度插值所需的距离，整平场院时不填河。
   const bank=shore(x,z);
   if(bank<radius+.68)return;
   if(fords.some(f=>(f.z-z)**2+(f.x-x)**2<((f.width??3)*.5+radius+.6)**2))return;
   let nearest=256;
   for(const f of features){
    const d=(f.x-x)**2+(f.z-z)**2;
    const gap=relax?3.9:local?4.45:town&&(f.kind==='village'||f.kind==='tribe')?14.5:6.1;
    if(d<gap*gap)return;
    // 两个场院的过渡坡不能侵入对方的施工平面。
    if(yard&&(f.kind==='wood'||f.kind==='stone')&&d<4.7**2)return;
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
   // 河岸低地适合黏土，铜矿、玉石多在山脚，不把矿点放到无法行军的山脊上。
   if(kind==='clay')merit+=1.9/(1+bank*.32)-y;
   if(kind==='copper')merit+=1.36*y+(soil==='canyon'?.75:0);
   if(kind==='jade')merit+=y+(soil==='hill'?.5:0)+(z>0?.4:0);
   if(local){
    // 近村尽量沿高地外缘布置，北岸狭长的台地要留给木石两场。
    if(town)merit+=x< -12?2.5:0;
    if(yard)merit+=.22*abs(x+4.8);
    merit-=.09*abs(Math.sqrt(dist)-(low+high)*.5);
   }
   if(merit>score){score=merit;best=p}
  }
  // 偶有被水域、峭壁阻断的地区，可放宽间距，从其他可达位置补足。
  if(sites.length)for(let i=0;i<112;i++)rate(sites[floor(rng(0,sites.length))],false);
  if(!best)for(const p of sites)rate(p,false);
  if(!best)for(const p of sites)rate(p,true);
  if(!best)for(let i=0;i<256;i++)rate(all[floor(rng(0,all.length))],true);
  if(!best)for(const p of all){rate(p,true);if(best)break}
  if(!best)throw new Error('未找到可达的地标位置');
  const name=kind==='tribe'?take(tribes)+'部落':town?take(villages):labels[kind];
  const site={...best,kind,name,r:kind==='tribe'?rng(3.5,5.2):radius};
  if(kind==='tribe')site.faction=take(factions);
  if(kind==='village')site.faction='neutral';
  features.push(site);
  // 木场、石场沿外围放置工棚，含高程插值余量留足半径 1.45 的施工平地。
  level(best,town?1.64:yard?1.98:radius);
  return best;
 }
 const first=place('village',near,9,15);
 place('wood',near,6,12);place('stone',near,6,12);place('grain',near,5.7,12);
 // 三个常见部落保留名字，各局另选其余名称。部落位置、阵营分别抽签。
 while(tribes.length>districts.length)tribes.splice(floor(rng(3,tribes.length)),1);
 const hostile=floor(rng(8,15));
 for(let i=0;i<districts.length;i++)factions.push(i<hostile?'hostile':'neutral');
 for(const [i,sites] of districts.entries()){
  if(i!==district(first))place('village',sites,15);
  place('tribe',sites,16);
 }
 for(const sites of districts){
  for(const kind of ['grain','wood','stone']){
   place(kind,sites,14);
   place(kind,sites,14);
   if(rng()<.84)place(kind,sites,14);
  }
 }
 // 稀有产地不铺满全图，同类每区最多抽一次，给远行保留发现空间。
 for(const [kind,low,high] of [['clay',14,18],['copper',8,12],['jade',4,6]]){
  const regions=[...districts],count=floor(rng(low,high+1));
  for(let i=0;i<count;i++)place(kind,take(regions),17);
 }
 return features;
}

export function generateHomeland(input){
 const seed=String(input??'').trim();
 if(!seed)throw new TypeError('请填写地图种子');
 const channel=waterways(sequence(seed+'/河道'));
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
 const features=landmarks(sequence(seed+'/地标'),{passable,ground,biome,level,fords:channel.fords,west:channel.west,shore:channel.shore});
 return {seed,...start,...channel,features,biome,passable,ground,bounds:{...area},random:sequence(seed+'/林木'),
  scatter:salt=>sequence(seed+'/区块/'+salt)};
}
