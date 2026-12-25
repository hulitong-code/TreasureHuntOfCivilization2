import {roadHalfWidth} from './homeland-march.js';
import {createGroves} from './homeland-groves.js';

export const edge=8;
export const treeKey=({x,z})=>x+','+z;
const forests=new WeakMap();
const radius=roadHalfWidth+.20;

// 铺路、营建与开拓者落户共用一份伐木记录。同一树干只倒一次，满仓时仍能整地。
export function fellTree(state,key,time){
 if(state.felled.has(key))return false;
 state.felled.set(key,time);
 const {stock,limit}=state.stores;
 stock.wood=Math.min(limit,stock.wood+1);
 return true;
}

function placeProp(props,ground,random){
 return (id,x,z,r,angle=random()*6,y=ground(x,z)-.036)=>{
  const p={id,x,z,y,r,angle,value:1};
  if(id==='willow'||id==='pine'||id==='oak')p.treeKey=treeKey(p);
  // 复用已有朝向样本选择树种和山岩，不插入随机调用，不增减树位或改变伐木判定。
  const variety=(angle*7.19)%1;
  if(id==='oak'&&variety<.68)p.variant=variety<.18?'wildpear':'hackberry';
  if(id==='willow'&&variety<.45)p.variant='willowbank';
  if(id==='pine'&&variety<.57)p.variant='mountainpine';
  if(id==='cliff'&&variety<.61)p.variant='limestone';
  if(id==='outcrop'&&variety<.67)p.variant='sandbank';
  if(p.variant==='limestone'||p.variant==='sandbank'){
   // 沿模型长短轴检查坡脚，把崖壁的背阴面埋入坡体，同时保留部分露出地面的峰脊高度。
   const u=.34*r*Math.cos(angle),v=.34*r*Math.sin(angle);
   const foot=Math.min(ground(x+u,z-v),ground(x-u,z+v),ground(x+v,z+u),ground(x-v,z-u));
   const sink=Math.min(.5*r,Math.max(0,y-foot+.06));
   p.y-=sink;p.stretch=1+.7*sink/r;
  }
  if(id==='canoe')p.variant='logboat';
  props.push(p);
 };
}

// 固定河岸和原有村舍的避让范围。迁居、加载模型和区块重建都不能改变这局的树位。
function forest(land){
 if(forests.has(land))return forests.get(land);
 const {ground,west,east,homes,shelters,hub,features}=land;
 const camp=[],random=land.scatter('渡口'),prop=placeProp(camp,ground,random);
 const landing=-.86-random()*.64;
 // 舟身平行于泊位两端的连线。水面标高 .016，吃水 .018，起伏 ±.004 时不穿过舱底。
 const heading=Math.atan2(1.32,west(landing-.66)-west(landing+.66));
 prop('canoe',west(landing)+.58,landing,1.32,heading,-.002);
 const near=-3.37-random();
 prop('willow',west(near)-.27,near,1.68+random()*.37);
 const opposite=.41+random()*2;
 prop('willow',east(opposite)+.32,opposite,1.70+random()*.44);
 const data={camp,focus:[...homes,...camp],reserved:[...homes,...shelters,hub,...features],
  chance:createGroves(land),trees:new Map()};
 forests.set(land,data);
 return data;
}

export function campProps(land){
 return forest(land).camp.map(p=>({...p}));
}

// 渲染和修路用同一组连续坐标。草、石、树共用本区块的独立随机序列。
export function scatterPatch(land,x0,z0){
 const {ground,shore,crossing,biome,hub}=land;
 const {focus,reserved,trees,chance}=forest(land);
 const key=x0+'_'+z0,occupied=new Set(),random=land.scatter(key);
 const nearby=reserved.filter(p=>Math.abs(p.x-x0-4)<6&&Math.abs(p.z-z0-4)<6);
 const plants=[],grass=[],stones=[],props=[],prop=placeProp(props,ground,random);
 const clearing=(x,z)=>nearby.some(p=>(x-p.x)**2+(z-p.z)**2<
  (p.kind==='tribe'||p.kind==='village'||p.kind==='stone'||p.kind==='wood'?1.65:
   p.kind==='grain'?1.35:p.kind?1.06:1.12)**2);
 // 在各河段的实际岸线上散布碎石与芦苇，给渡口留出通道。
 for(let i=0;i<1060;i++){
  const x=x0+random()*edge,z=z0+random()*edge;
  if(shore(x,z)>.41||ground(x,z)<-.04||crossing(x,z)<.62)continue;
  if(i%3===0)grass.push({x,z,r:.08+random()*.23,reed:true});
  else stones.push({x,z,r:.018+.094*random()**3});
 }
 for(let i=0;i<222;i++){
  const x=x0+random()*edge,z=z0+random()*edge,y=ground(x,z);
  if(y<.105||clearing(x,z))continue;
  const camp=x>-8.22&&x<1.22&&z>-3.58&&z<3.35;
  const zone=biome(x,z),marsh=zone==='marsh';
  grass.push({x,z,r:random()*.126+.073,reed:marsh&&random()<.7});
  if(camp||crossing(x,z)<.82)continue;
  if(zone==='mountain'||zone==='canyon'){
   if(random()<.41)stones.push({x,z,r:.07+random()**2*.46});
   if(random()<.034)prop(zone==='canyon'?'outcrop':'cliff',x,z,1.55+random()*1.6,random()*6,y-.33);
  }
  if(random()>=chance(x,z,zone))continue;
  const bank=shore(x,z);
  if(bank<=.41||focus.some(o=>(x-o.x)**2+(z-o.z)**2<.67)||props.some(o=>(x-o.x)**2+(z-o.z)**2<.67))continue;
  const ix=Math.floor((x-x0)*1.9),iz=Math.floor((z-z0)*1.9);
  if(occupied.has(ix+iz*256))continue;
  occupied.add(ix+iz*256);
  let r=.76+random()*(zone==='forest'?1.47:1.13);
  // 村后留下零散大树，南侧树冠压低，避免遮住开田和建屋的视线。
  if(z<hub.z&&(x-hub.x)**2+(z-hub.z)**2<36)r=Math.max(r,1.38);
  if(x>-6.2&&x<1&&z>3.2)r=Math.min(r,.69*(z-2.86));
  const pine=y>.74&&random()<.79;
  const willow=marsh||bank<1.35;
  if(r>1.29&&random()<(willow?.35:.12))prop(willow?'willow':pine?'pine':'oak',x,z,r);
  else if(y>=.116)plants.push({x,z,r,pine});
 }
 // 仅缓存树位和树高，供路肩、屋檐和树冠相交判定。程序林与 foliage.js 采用同一水位线。
 const trunks=plants.map(({x,z,r})=>({x,z,r}));
 for(const p of props)if(p.treeKey)trunks.push({x:p.x,z:p.z,r:p.r});
 trees.set(key,trunks);
 if(trees.size>128)trees.delete(trees.keys().next().value);
 return {plants,grass,stones,props,random};
}

// 农田避让、铺路和渲染共用树干坐标。返回只读缓存，砍伐结果由各局单独记录。
export function treeTrunks(land,x0,z0){
 if(!land.scatter)return [];
 const {trees}=forest(land),key=x0+'_'+z0;
 if(!trees.has(key))scatterPatch(land,x0,z0);
 return trees.get(key);
}

// 按区块列裁剪长斜路，只查询该列路段及路肩、路端圆角覆盖的行。
export function timberAlong(land,path){
 if(!land?.scatter||!(path?.length>=2))return [];
 const {camp}=forest(land),hits=new Map();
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
    for(const p of treeTrunks(land,x0,row*edge))visit(p);
   }
  }
 }
 return [...hits.values()].sort((a,b)=>a.length-b.length);
}
