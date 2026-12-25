import {homelandSpan} from './valley-size.js';

// 从伊洛河谷示意图的原稿坐标映射到游戏世界。非古水文测绘数据。
const {xMax,zMax}=homelandSpan();
const scaleX=xMax/310,scaleZ=zMax/178.5;
// 世界坐标向东、向南递增，顺流排列。第三项用于指定浅滩，支流与干流共用汇合点。
const junction=[42,9],mouth=[97,-41],bank=[2.55,9.15];
const luo=[
 [-164,58],[-151,56],[-140,55],[-134,52,1],[-121,51],[-114,48],[-103,47],
 [-98,46],[-88,39,1],[-84,37],[-74,30],[-66,23],[-59,20],[-53,16],[-44,16,1],
 [-36,15],[-27,14],[-22,10],[-13,9,1],[-7,9.5],bank,[11,10],[18,9,1],[23,7],[31,7],junction
];
const yi=[
 [-68,96],[-59,86],[-53,78,1],[-44,66],[-41,55],[-40,46],[-42,42],[-38,33,1],
 [-32,27],[-29,22],[-21,19],[-16,16],[-8,16,1],[0,17],[8,19],[13,17],[20,16,1],[27,15],[34,12],[37,13],junction
];
const lower=[
 junction,[51,7],[56,5],[64,7,1],[71,2],[73,-5],[75,-16],[82,-19,1],
 [89,-22],[92,-26],[97,-29],[96,-36],mouth
];
const yellow=[
 [-131,-96],[-128,-85],[-121,-82],[-109,-75,1],[-104,-76],[-100,-80],[-94,-75],
 [-84,-73],[-76,-70],[-69,-67,1],[-55,-68],[-49,-66],[-42,-65],[-33,-58],
 [-25,-55],[-19,-48,1],[-11,-49],[1,-48],[8,-46],[17,-41],[24,-39,1],
 [36,-44],[48,-39],[57,-48],[61,-49],[70,-45,1],[77,-45],[84,-50],[91,-45],
 mouth,[108,-44],[120,-43,1],[131,-48],[137,-53],[140,-64],[146,-68],[150,-74],[160,-80]
];
const streams=[
 ['洛河',2.05,luo],['伊河',1.67,yi],['伊洛河',2.78,lower],['黄河',4.16,yellow],
 ['济河',.97,[[24,-96],[25,-86],[29,-78],[28,-70,1],[26,-67],[31,-58],[35,-56],[48,-58],
   [59,-57,1],[71,-58],[84,-56],[110,-62],[124,-67,1],[134,-70],[146,-68]]],
 ['涧河',1.23,[[-164,-2],[-152,-1],[-144,0],[-137,3],[-132,-1,1],[-124,2],[-117,1],
   [-110,6],[-101,9],[-97,6,1],[-90,9],[-83,9],[-78,11],[-72,9,1],[-67,13],[-66,23]]],
 ['瀍河',1.22,[[-78,-53],[-67,-47],[-60,-48],[-55,-44,1],[-53,-36],[-47,-32],
   [-42,-27],[-38,-29],[-33,-24,1],[-29,-18],[-16,-14],[-9,-12],[-2,-10],[2.55,-7,1],
   [2.55,-4],[2.55,0],[2.55,4],[2.55,6.25,1],bank]]
];

export const ranges=[
 {name:'邙山',x:24,z:-17,angle:.09},
 {name:'万安山',x:12,z:54,angle:.12},
 {name:'嵩山',x:90,z:43,angle:-.34},
 {name:'洛阳盆地',x:18,z:31,angle:.04},
 {name:'峻极峰',x:96,z:53,angle:0,peak:true},
 {name:'连天峰',x:68,z:62,angle:0,peak:true}
].map(p=>({...p,x:p.x*scaleX,z:p.z*scaleZ}));

// 沿山脊叠加不同宽度的褶皱。每条跨岭山口两侧连续下降，可从盆地走到地图边缘。
const ridges=[
 [1.79,9,[[-48,-29],[-20,-21],[2,-18],[24,-17],[53,-18],[73,-28],[92,-31]]],
 [2.62,13,[[-60,69],[-39,65],[-18,61],[12,54],[37,55],[67,46],[91,34],[127,28],[155,23]]],
 [2.8,17,[[-8,80],[26,73],[47,73],[68,62],[96,53],[110,40],[122,8],[139,-9]]],
 [2.96,10,[[89,83],[100,70],[105,50],[119,43],[140,36],[155,36]]],
 [1.78,8,[[134,82],[145,55],[155,48]]],
 [2.17,14,[[-166,95],[-147,66],[-123,63],[-100,73],[-89,88]]],
 [2.34,12,[[-174,38],[-151,32],[-130,25],[-124,1],[-111,-17],[-89,-35],[-48,-42]]],
 [2.63,17,[[-163,-8],[-148,-19],[-131,-34],[-109,-49],[-101,-59],[-76,-62],[-45,-77],[-29,-96]]],
 [2.6,14,[[-172,-36],[-147,-54],[-112,-71],[-98,-87],[-93,-96]]],
 [2.1,10,[[-163,-82],[-137,-76],[-111,-69],[-80,-85],[-65,-94]]],
 [1.68,8,[[147,22],[143,1],[144,-21],[163,-40]]]
];

const {floor,min,max,abs,sin,cos}=Math;
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const key=(x,z)=>floor(x/6)+128*floor(z/6);
// 空间索引仅用于查找候选线段，河岸和山脊的距离均由连续坐标投影得到。
function index(table,seg,pad){
 const {x,z,u,v}=seg;
 for(let j=floor((min(z,z+v)-pad)/6);j<=floor((max(z,z+v)+pad)/6);j++)
  for(let i=floor((min(x,x+u)-pad)/6);i<=floor((max(x,x+u)+pad)/6);i++){
   const cell=i+j*128;
   if(!table.has(cell))table.set(cell,[]);
   table.get(cell).push(seg);
  }
}
function segment(x,z,endX,endZ){
 const u=endX-x,v=endZ-z,d=Math.hypot(u,v);
 return {x,z,u,v,d,tx:u/d,tz:v/d};
}
const relief=new Map();
for(const [peak,width,path] of ridges){
 let run=0;
 for(let i=1;i<path.length;i++){
  const seg=segment(...path[i-1],...path[i]);
  Object.assign(seg,{peak,width,run});
  index(relief,seg,width);
  run+=seg.d;
 }
}
export function mountains(x,z,a,b,c){
 x/=scaleX;z/=scaleZ;
 const X=x+2.7*a+1.4*b+.34*c,Z=z+2.6*b+1.24*a+.51*c;
 const candidates=relief.get(key(X,Z));
 let rock=0;
 if(!candidates)return 0;
 for(const s of candidates){
  const u=X-s.x,v=Z-s.z;
  const t=max(0,min(s.d,u*s.tx+v*s.tz)),dx=u-t*s.tx,dz=v-t*s.tz;
  const r2=(dx*dx+dz*dz)/(s.width*s.width);
  if(r2>=1)continue;
  const span=s.run+t,pass=abs(sin(.123*span+.86))+.16*b;
  const crest=ease(1-Math.sqrt(r2))*(.85+.32*a+.24*b+.21*c+.17*sin(span*.64));
  const y=s.peak*crest;
  // 裂谷以负号记录，地表仍是可通行的低地。
  const height=pass<.17&&y>.42?-.15:y*(.08+.92*ease((pass-.14)*3));
  if(height<0){if(!rock)rock=height}
  else if(height>.15||rock>=0)rock=max(rock,height);
 }
 // 嵩山东麓有数条山脊交叠，共用一条南北向的谷道贯通盆地和东南山村。
 if(rock>0&&x>100&&z>-16){
  const cut=abs(x-123-.21*z-3.8*sin(z*.16)-1.3*sin(z*.41));
  if(cut<1.48)return -.15;
  rock*=ease((cut-1.48)/3.62);
 }
 return rock;
}

function curve(a,b,c,d,t){
 return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
}
export function waterways(rng){
 const segments=new Map(),crossings=new Map(),fords=[],rivers=[];
 const phase=rng(0,6.28),q=rng(0,6.28),r=rng(0,6.28);
 const bend=rng(2.8,5.4),freq=rng(.19,.31),w=rng(2.2,2.95);
 // 只有苇湾面前的短河段以左右岸布置独木舟、两株柳树和沟渠出口。
 function west(z){
  const ripples=.17*sin(z*1.55+phase)+.11*cos(z*.92+q)+.06*sin(z*3+r);
  return 1.13+ripples+ease((abs(z)-2.8)/7.6)*(bend*sin(freq*z+phase)+1.34*sin(.56*z+q));
 }
 function east(z){
  return west(z)+w+.29*cos(.6*z+phase)+.17*sin(1.36*z+q)+.08*cos(2.75*z+r);
 }
 for(const [name,original,path] of streams){
  const width=original*(scaleX+scaleZ)/2;
  const points=[],marks=[];
  let distance=0;
  for(let i=0;i<path.length-1;i++){
   const a=path[max(0,i-1)],b=path[i],c=path[i+1],d=path[min(path.length-1,i+2)];
   const count=Math.ceil(Math.hypot(b[0]-c[0],b[1]-c[1])/1.36);
   if(b[2])marks.push(points.length);
   for(let j=0;j<count;j++){
    const t=j/count;
    let x=curve(a[0],b[0],c[0],d[0],t),z=curve(a[1],b[1],c[1],d[1],t);
    const local=name==='瀍河'&&z>=-7;
    if(j&&!local){
     x+=sin(t*Math.PI)*(.28*sin(z*.72)+.086*cos(x*2.42));
     z+=sin(t*Math.PI)*(.27*cos(x*.85)+.07*sin(z*1.73));
    }
    // 避免将苇湾的短岸线也按整幅图放大，岸边的沟渠、独木舟和柳树保留原尺寸。
    const spacing=local?ease((abs(z)-6.25)/2.9):1;
    x*=1+(scaleX-1)*spacing;
    z*=1+(scaleZ-1)*spacing;
    const f=local?ease((7-abs(z))*.5):0;
    if(f>0)x+=(.5*(west(z)+east(z))-x)*f;
    const radius=.5*width*(1+.07*sin(distance*.7)+.04*sin(distance*1.78)+.025*cos(distance*2.67));
    points.push({x,z,radius:local?radius+(w*.5-radius)*ease((9-abs(z))*.4):radius});
    distance+=1;
   }
  }
  points.push({x:path.at(-1)[0]*scaleX,z:path.at(-1)[1]*scaleZ,radius:width/2});
  rivers.push({name,width,points});
  for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],seg=segment(a.x,a.z,b.x,b.z);
   seg.radius=a.radius;seg.delta=(b.radius-a.radius)/seg.d;
   index(segments,seg,3+max(a.radius,b.radius));
  }
  for(const i of marks){
   const p=points[i],a=points[i-1],b=points[i+1];
   const angle=Math.atan2(a.x-b.x,b.z-a.z);
   const f={x:p.x,z:p.z,width:p.radius*2,angle,river:name};
   fords.push(f);
   index(crossings,{...f,tx:cos(angle),tz:sin(angle),u:0,v:0},p.radius+1.2);
  }
 }
 function shore(x,z,current){
  const list=segments.get(key(x,z));
  if(!list)return Infinity;
  let best=Infinity;
  for(const seg of list){
   const u=x-seg.x,v=z-seg.z;
   const t=max(0,min(seg.d,u*seg.tx+v*seg.tz));
   const dx=u-t*seg.tx,dz=v-t*seg.tz;
   const dist=Math.sqrt(dx*dx+dz*dz)-seg.radius-t*seg.delta;
   if(dist>=best)continue;
   best=dist;
   if(current){current.x=seg.tx;current.z=seg.tz}
  }
  if(abs(z)<5.8&&x>-2&&x<7){
   const edge=max(west(z)-x,x-east(z)),amount=ease((5.8-abs(z))*1.23);
   best+=(edge-best)*amount;
  }
  return best;
 }
 function crossing(x,z){
  const list=crossings.get(key(x,z));
  if(!list)return Infinity;
  for(const f of list){
   const u=x-f.x,v=z-f.z;
   if(abs(u*f.tx+v*f.tz)<f.width/2+1.17)return abs(u*f.tz-v*f.tx);
  }
  return Infinity;
 }
 fords.sort((a,b)=>a.x*a.x+a.z*a.z-b.x*b.x-b.z*b.z);
 return {west,east,rivers,ranges,fords,shore,crossing};
}
