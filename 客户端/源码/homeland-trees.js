import {roadHalfWidth} from './homeland-march.js';

export const edge=8;
export const treeKey=({x,z})=>x+','+z;
const forests=new WeakMap();
const radius=roadHalfWidth+.20;

function placeProp(props,ground,random){
 return (id,x,z,r,angle=random()*6,y=ground(x,z)-.036)=>{
  const p={id,x,z,y,r,angle,value:1};
  if(id==='willow'||id==='pine'||id==='oak')p.treeKey=treeKey(p);
  props.push(p);
 };
}

// 固定河岸和原有村舍的避让范围。迁居、加载模型和区块重建都不能改变这局的树位。
function forest(land){
 if(forests.has(land))return forests.get(land);
 const {ground,west,east,homes,shelters,hub,features}=land;
 const camp=[],random=land.scatter('渡口'),prop=placeProp(camp,ground,random);
 const landing=-.86-random()*.64;
 prop('canoe',west(landing)+.58,landing,1.32,1.28,.008);
 const near=-3.37-random();
 prop('willow',west(near)-.27,near,1.68+random()*.37);
 const opposite=.41+random()*2;
 prop('willow',east(opposite)+.32,opposite,1.70+random()*.44);
 const data={camp,focus:[...homes,...camp],reserved:[...homes,...shelters,hub,...features],trees:new Map()};
 forests.set(land,data);
 return data;
}

export function campProps(land){
 return forest(land).camp.map(p=>({...p}));
}

// 渲染和修路用同一组连续坐标。草、石、树共用本区块的独立随机序列。
export function scatterPatch(land,x0,z0){
 const {ground,west,east,fords,biome}=land;
 const {focus,reserved,trees}=forest(land);
 const key=x0+'_'+z0,occupied=new Set(),random=land.scatter(key);
 const nearby=reserved.filter(p=>Math.abs(p.x-x0-4)<6&&Math.abs(p.z-z0-4)<6);
 const plants=[],grass=[],stones=[],props=[],prop=placeProp(props,ground,random);
 const clearing=(x,z)=>nearby.some(p=>(x-p.x)**2+(z-p.z)**2<
  (p.kind==='tribe'||p.kind==='village'||p.kind==='stone'||p.kind==='wood'?1.65:p.kind?1.06:1.12)**2);
 for(let i=0;i<370;i++){
  const z=z0+random()*edge,left=random()<.5;
  const x=(left?west(z):east(z))+(random()-.3)*(left?-1:1)*.49;
  if(x<x0||x>=x0+edge||ground(x,z)<-.04||left&&Math.abs(z-1)<.33)continue;
  if(i%3===0)grass.push({x,z,r:.08+random()*.23,reed:true});
  else stones.push({x,z,r:.018+.094*random()**3});
 }
 for(let i=0;i<222;i++){
  const x=x0+random()*edge,z=z0+random()*edge,y=ground(x,z);
  if(y<.105||clearing(x,z))continue;
  const camp=x>-8.22&&x<1.22&&z>-3.58&&z<3.35;
  if(camp&&x>-5.4&&x<.4&&z>-.96&&z<2.42)continue;
  const zone=biome(x,z),marsh=zone==='marsh';
  grass.push({x,z,r:random()*.126+.073,reed:marsh&&random()<.7});
  if(camp||fords.some(f=>Math.abs(z-f.z)<.63&&Math.abs(x-f.x)<3.6))continue;
  if(zone==='mountain'||zone==='canyon'){
   if(random()<.41)stones.push({x,z,r:.07+random()**2*.46});
   if(random()<.034)prop(zone==='canyon'?'outcrop':'cliff',x,z,1.55+random()*1.6,random()*6,y-.33);
  }
  const chance=zone==='forest'?.58:zone==='hill'?.23:marsh?.065:zone==='plain'?.099:.04;
  if(random()>chance||focus.some(o=>(x-o.x)**2+(z-o.z)**2<.67)||props.some(o=>(x-o.x)**2+(z-o.z)**2<.67))continue;
  const ix=Math.floor((x-x0)*1.9),iz=Math.floor((z-z0)*1.9);
  if(occupied.has(ix+iz*256))continue;
  occupied.add(ix+iz*256);
  let r=.76+random()*(zone==='forest'?1.47:1.13);
  if(x>-6.2&&x<1&&z>3.2)r=Math.min(r,.69*(z-2.86));
  const pine=y>.74&&random()<.79;
  if(r>1.29&&random()<.12)prop(marsh?'willow':pine?'pine':'oak',x,z,r);
  else if(y>=.116)plants.push({x,z,r,pine});
 }
 // 只缓存树干位置，不保留渲染对象和模型状态。程序林与 foliage.js 采用同一水位线。
 const trunks=plants.map(({x,z})=>({x,z}));
 for(const p of props)if(p.treeKey)trunks.push({x:p.x,z:p.z});
 trees.set(key,trunks);
 if(trees.size>128)trees.delete(trees.keys().next().value);
 return {plants,grass,stones,props,random};
}

// 按区块列裁剪长斜路，只查询该列路段及路肩、路端圆角覆盖的行。
export function timberAlong(land,path){
 if(!land?.scatter||!(path?.length>=2))return [];
 const {camp,trees}=forest(land),hits=new Map();
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz;
  if(!(d2>0&&Number.isFinite(d2)))continue;
  function visit(p){
   const {x,z}=p,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/d2));
   if((x-a.x-t*dx)**2+(z-a.z-t*dz)**2>radius*radius+1e-12)return;
   const key=treeKey(p),length=a.length+t*(b.length-a.length);
   if(!hits.has(key))hits.set(key,{key,x,z,length});
  }
  for(const p of camp)if(p.treeKey)visit(p);
  const left=Math.floor((Math.min(a.x,b.x)-radius)/edge);
  const right=Math.floor((Math.max(a.x,b.x)+radius)/edge);
  for(let col=left;col<=right;col++){
   const x0=col*edge;
   const u=dx?(x0-radius-a.x)/dx:0,v=dx?(x0+edge+radius-a.x)/dx:1;
   const start=a.z+dz*Math.max(0,Math.min(u,v)),end=a.z+dz*Math.min(1,Math.max(u,v));
   const top=Math.floor((Math.min(start,end)-radius)/edge);
   const bottom=Math.floor((Math.max(start,end)+radius)/edge);
   for(let row=top;row<=bottom;row++){
    const z0=row*edge,key=x0+'_'+z0;
    if(!trees.has(key))scatterPatch(land,x0,z0);
    for(const p of trees.get(key))visit(p);
   }
  }
 }
 return [...hits.values()].sort((a,b)=>a.length-b.length);
}
