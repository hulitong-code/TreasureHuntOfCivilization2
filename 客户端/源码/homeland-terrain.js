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
const area={minX:-28,maxX:24,minZ:-21,maxZ:21};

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
 function west(z){
  const ripples=.17*sin(z*1.55+p)+.11*cos(z*.92+q)+.06*sin(z*3+r);
  return 1.13+ripples+smooth((abs(z)-2.8)/7.6)*(bend*sin(freq*z+p)+1.34*sin(.56*z+q));
 }
 function east(z){
  return west(z)+w+.29*cos(.6*z+p)+.17*sin(1.36*z+q)+.08*cos(2.75*z+r);
 }
 const fords=[rng(-9.7,-6.2),rng(6.2,9.7),rng(15,18.4)*(rng()<.5?1:-1)]
  .map(z=>point((west(z)+east(z))*.5,z));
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

function relief(rng,{west,east,fords},shelfHeight){
 const broad=field(rng,4.7),fold=field(rng,2.15),detail=field(rng,.92);
 const offset=rng(.92,1.18),phase=rng(0,6.28);
 const sides=[-1,1].map(side=>({
  x:side*rng(13.8,18.9),phase:rng(0,6.28),freq:rng(.16,.32),peak:rng(2.3,3.06),
  cut:rng(-11,11),slope:rng(-.54,.54),width:rng(3.55,5.35),
  lakeX:side*rng(9.5,18.3),lakeZ:rng(10.7,16.3)*(rng()<.5?1:-1),
  rx:rng(2,3.52),rz:rng(1.8,3.43)
 }));
 // 逐行采样时复用河岸、山脊和浅滩的横截面。
 let lastZ,left,right,ford,westPeak,eastPeak;
 function ridge(s,z){
  return s.x+3.2*sin(s.freq*z+s.phase)+1.12*cos(.66*z+phase);
 }
 return (x,z,kind=false)=>{
  if(z!==lastZ){
   lastZ=z;left=west(z);right=east(z);
   ford=min(abs(fords[0].z-z),abs(fords[1].z-z),abs(fords[2].z-z));
   westPeak=ridge(sides[0],z);eastPeak=ridge(sides[1],z);
  }
  const a=broad(x,z),b=fold(x,z),c=detail(x,z);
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
   const axis=x<0?westPeak:eastPeak;
   const distance=abs(x-axis+.78*b+.38*c);
   const crest=smooth(1-distance/side.width);
   const cut=abs(z-side.cut-side.slope*(x-side.x)+.52*b+.17*c);
   const wall=smooth((cut-.47)*.74);
   canyon=crest>.16&&cut<1.25;
   const hills=.78*smooth(a*.77+.36*b+.13*c+.26);
   const rock=crest*(side.peak+.6*a+.36*b+.32*c)*(.04+.96*wall);
   y+=land*(hills+rock+.08*b+.06*c);
   // 湖盆独立于主河。岸边的浅草滩接到周围的自然坡面。
   const dx=(x-side.lakeX)/side.rx,dz=(z-side.lakeZ)/side.rz;
   const rim=dx*dx+dz*dz-1+.19*b+.13*c;
   marsh=rim<.81||(shore<2.68&&a+.36*b<-.14);
   if(rim<1.15)y=mix(-.34,mix(flat*.73,y,smooth(rim*.9)),smooth((rim+.44)*1.28));
  }
  if(shore<.47)y=mix(-.34,y,smooth((shore+.68)/1.15));
  // 过河处保留连续的石滩，两侧过渡到深水，不生成隐形水上通路。
  const fordWidth=.42+.07*cos(2*x+phase);
  if(ford<.76&&shore<.68)y=max(y,.086+.009*c-.42*smooth((ford-fordWidth)*3.2));
  if(!kind)return min(3.95,y);
  if(y<.056)return 'water';
  if(shore<.28&&ford<fordWidth+.05)return 'ford';
  if(y>1.56)return 'mountain';
  if(canyon)return 'canyon';
  if(marsh&&y<.53)return 'marsh';
  if((b-.49*a+.3*c>.2&&y<1.42)||(z< -3.77&&z> -5.32&&x< -3&&x> -5.75))return 'forest';
  return y>.57?'hill':'plain';
 };
}

// 在寻路和渲染之间共享一张高程采样面。插值查询连续，不对人物位置或指令吸附。
function elevation(height){
 const n=8,w=56*n+1,h=46*n+1;
 const map=new Float32Array(w*h);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++)map[j*w+i]=height(i/n-30,j/n-23);
 function ground(x,z){
  const u=(x+30)*n,v=(z+23)*n;
  if(u<0||v<0||u>=w-1||v>=h-1)return height(x,z);
  const i=floor(u),j=floor(v),k=j*w+i;
  return mix(mix(map[k],map[k+1],u-i),mix(map[k+w],map[k+w+1],u-i),v-j);
 }
 function level({x,z},r){
  const y=ground(x,z),half=Math.ceil(n*r*1.62);
  const cx=Math.round((x+30)*n),cz=Math.round((z+23)*n);
  for(let j=cz-half;j<=cz+half;j++)for(let i=cx-half;i<=cx+half;i++){
   const d=Math.hypot(i/n-30-x,j/n-23-z)/r,k=j*w+i;
   map[k]=mix(y,map[k],smooth((d-.92)*1.86));
  }
 }
 return {ground,level};
}

const labels={grain:'粮食',wood:'木材',stone:'石料',iron:'铁矿'};
const villageNames=['槐里','泉邑','桐村','白沙','栗乡','青丘','石埠','南塬'];
const tribeNames=['赤羽部','玄鸟部','白麓部','涂山部','青竹部','石熊部','鹿鸣部'];

// 先找出从河畔能步行抵达的区域，再依水土和地势择址。采样仅用于选址。
function landmarks(rng,{passable,ground,biome,level,fords}){
 const features=[],sites=[];
 const queue=[point(0,0)],visited=new Set([0]);
 function clear(x,z){
  if(x<=area.minX||x>=area.maxX||z<=area.minZ||z>=area.maxZ)return false;
  const y=ground(x,z);
  return y>.07&&y<1.51&&passable(x,z,false);
 }
 for(const p of queue){
  const x=p.x,z=p.z;
  if(x> -26&&x<22&&abs(z)<19&&(abs(z)>5.7||x< -11.4||x>5.5)){
   sites.push({x:x+rng(-.19,.19),z:z+rng(-.19,.19)});
  }
  for(const q of [point(x-.5,z),point(x+.5,z),point(x,z-.5),point(x,z+.5)]){
   const key=q.x*2+q.z*256;
   if(visited.has(key))continue;
   // 不跳过任何一个高程采样点，排除仅在两点之间露出水面的狭缝。
   if(!clear(mix(x,q.x,.25),mix(z,q.z,.25))||!clear(mix(x,q.x,.5),mix(z,q.z,.5))||
      !clear(mix(x,q.x,.75),mix(z,q.z,.75)))continue;
   visited.add(key);
   if(clear(q.x,q.z))queue.push(q);
  }
 }
 const villages=[...villageNames],tribes=[...tribeNames];
 const take=list=>list.splice(floor(rng(0,list.length)),1)[0];
 function place(kind,near=false){
  const town=kind==='village'||kind==='tribe',radius=town?1.35:.75;
  let best,score=-Infinity;
  // 通常随机比较 360 处。若局部过于拥挤，再逐一查看其余可达位置。
  for(let i=0;i<360+sites.length;i++){
   if(i===360&&best)break;
   const p=i<360?sites[floor(rng(0,sites.length))]:sites[i-360],{x,z}=p;
   if(near&&i<360&&(x>-.5||x*x+z*z>78))continue;
   const y=ground(x,z);
   if(y<.12||y>1.45||!passable(x,z,false))continue;
   if(fords.some(f=>abs(f.z-z)<2&&abs(f.x-x)<3.6))continue;
   if(features.some(f=>Math.hypot(f.x-x,f.z-z)<radius+min(f.r,1.35)+(town?4.4:1.15)))continue;
   let spread=0;
   for(let j=0;j<8;j++){
    const a=j*Math.PI/4,u=x+radius*cos(a),v=z+radius*sin(a);
    if(!passable(u,v,false)){spread=Infinity;break}
    spread=max(spread,abs(y-ground(u,v)));
   }
   if(spread>.48)continue;
   const soil=biome(x,z),dist=Math.hypot(x+2.4,z);
   let merit=rng(0,1)-spread*1.24;
   if(kind==='wood')merit+=soil==='forest'?1.7:0;
   if(kind==='grain')merit+=soil==='plain'?1.6:0;
   if(kind==='stone'||kind==='iron')merit+=y*1.26;
   if(near)merit-=dist*.58+max(0,x);
   if(merit>score){score=merit;best=p}
  }
  if(!best)throw new Error('未找到可达的地标位置');
  const name=town?take(kind==='tribe'?tribes:villages):labels[kind];
  features.push({...best,kind,name,r:kind==='tribe'?rng(3.5,5.2):radius});
  level(best,radius);
 }
 place('wood',true);place('grain',true);
 for(let i=0;i<3;i++){place('tribe');place('village')}
 for(const kind of Object.keys(labels)){
  const n=floor(rng(4,7))-(kind==='wood'||kind==='grain'?1:0);
  for(let i=0;i<n;i++)place(kind);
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
 const features=landmarks(sequence(seed+'/地标'),{passable,ground,biome,level,fords:channel.fords});
 return {seed,...start,...channel,features,biome,passable,ground,bounds:{...area},random:sequence(seed+'/林木')};
}
