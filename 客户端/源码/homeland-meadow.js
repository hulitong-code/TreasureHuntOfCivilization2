import {buildingScale,facilityRadius} from './homeland-dimensions.js';
import {crosses} from './homeland-lots.js';
import {houseRadius,roadHalfWidth} from './homeland-march.js';
import {edge} from './homeland-trees.js';

const near=(p,q,r)=>(p.x-q.x)**2+(p.z-q.z)**2<r*r;

// 在原先的碎石、苇草落点间挑选近景。湿石贴着水线，芦苇靠水，矮苔草在稍高的土岸。
// 接入与野花相同的清场流程，修路、疏沟和开田不受这些小景阻挡。
export function riverbank(land,key,grass,stones){
 const rng=land.scatter('河滩/'+key),props=[];
 const {ground,shore,crossing,founder,west}=land;
 function place({x,z},variant){
  const rock=variant==='rivershingle',tall=variant==='reedbed';
  const r=rock?rng(.26,.59):tall?rng(.34,.56):rng(.145,.255);
  const p={id:rock?'bank':'reed',variant,x,z,r,value:rng(.86,1.08)};
  if(near(p,founder,.76)||crossing(x,z)<.94)return;
  if(props.some(q=>near(p,q,.12+.37*(r+q.r))))return;
  const y=ground(x,z);
  if(rock){
   // 岸距梯度垂直于河道。沿切线旋转石滩，在两端与中心三点取最低高程，避免悬空。
   const dx=shore(x+.09,z)-shore(x-.09,z),dz=shore(x,z+.09)-shore(x,z-.09);
   p.angle=Math.atan2(dx,dz)+rng(-.2,.2)+(rng()<.5?Math.PI:0);
   const u=.37*r*Math.cos(p.angle),v=-.37*r*Math.sin(p.angle);
   const foot=Math.min(y,ground(x-u,z-v),ground(x+u,z+v));
   if(foot<-.012||y-foot>.075)return;
   // 卵石原模高宽比 .62，压低至扁平浅滩，将靠近水面的碎石底缘浸入水下。
   p.stretch=.41;
   p.y=Math.min(.002,foot-.06*r);
   // 石滩远离泊位时，局部换成搁浅树根或层岩。仍占用原来同一处落点并随施工清场。
   if(Math.hypot(x,z)>2.8&&r>.384){
    const band=Math.sin(3.47*x+1.11*z)+Math.cos(4.72*z-.64*x);
    if(band>1.17){p.variant='driftroot';p.stretch=.69}
    else if(band<-.31){p.variant='stoneledge';p.stretch=.63}
   }
  }else{
   p.angle=rng()*2*Math.PI;
   // 苔草有一根叶尖低于根丛，根丛主体约在模型底部以上 18% 处。
   p.y=y-r*(tall?.085:.21);
  }
  // 以岸段成丛换种，不增加采样点。靠近泊舟处留出原有苇草和湿石。
  if(!rock&&Math.hypot(x,z)>2.8){
   const wet=Math.sin(.72*x-.65*z)+.54*Math.sin(1.7*z+.36*x);
   if(tall&&wet<-.12){p.variant='goldrush';p.r*=.8;p.y=y-.065*p.r}
   if(!tall&&wet>.54){p.variant='riveriris';p.r*=1.08;p.y=y-.07*p.r}
  }
  props.push(p);
 }
 // 泊舟两侧各有一段稀疏岸景，给正对奠基者的岸口留出空地。始终跟着本局实际河湾走向。
 if(key==='0_0'||key==='0_-8'){
  const side=key==='0_0'?1:-1;
  const shorePoint=(z,d)=>({x:west(z)-d,z});
  const a=side*rng(.82,1.19),b=a+side*rng(.47,.72),c=b+side*rng(.46,.62);
  place(shorePoint(side>0?c:a,.087),'reedbed');
  place(shorePoint(b,.246),'riversedge');
  place(shorePoint(side>0?a:c,.09),'rivershingle');
 }
 for(const p of stones){
  const y=ground(p.x,p.z);
  if(y>.008&&y<.088&&shore(p.x,p.z)<.19&&rng()<.33)place(p,'rivershingle');
 }
 for(const p of grass){
  if(!p.reed)continue;
  const y=ground(p.x,p.z);
  if(y<.015||y>.166||shore(p.x,p.z)>.38)continue;
  place(p,y<.102?'reedbed':'riversedge');
 }
 return props;
}

// 从草甸中挑选数个斑块作为三维近景。独立的种子序列不改变树林、矿点和道路伐木量。
export function meadow(land,key,grass,trees){
 const props=[],extra=[],rng=land.scatter('草甸/'+key);
 for(const p of grass){
  if(p.reed||rng()>.19)continue;
  const {x,z}=p,y=land.ground(x,z);
  if(y<.14||y>1.52||land.shore(x,z)<.5||land.crossing(x,z)<1)continue;
  if(near(p,land.hub,1.54*buildingScale)||near(p,land.founder,.72)||land.homes.some(q=>near(p,q,1.08*buildingScale))||
     crosses(x,z,land.trail,.35))continue;
  const zone=land.biome(x,z);
  if(trees.some(t=>near(p,t,.4))||props.some(q=>near(p,q,.48)))continue;
  // 朝阳草坡散布野菊，林缘与坡脚多荆条，低地以狗尾草为主。
  const choice=rng(),woody=zone==='forest'||zone==='hill';
  const id=choice<(woody?.51:.13)?'vitex':choice<(woody?.68:.42)?'wildaster':'foxtail';
  const r=id==='vitex'?rng(.28,.53):id==='wildaster'?rng(.135,.25):rng(.14,.28);
  if(Math.abs(land.ground(x+r*.36,z)-land.ground(x-r*.36,z))>r*.44)continue;
  const plant={id,x,z,r,y:y-r*.075,angle:rng()*Math.PI*2,value:rng(.82,1.16)};
  if(woody&&choice<.29){
   plant.variant='shadefern';plant.r=r*.53;plant.y=y-plant.r*.06;
  }
  props.push(plant);
  for(let i=0;i<3;i++){
   const a=rng()*Math.PI*2,d=rng(.12,.35);
   extra.push({x:x+d*Math.cos(a),z:z+d*Math.sin(a),r:rng(.075,.145)});
  }
 }
 grass.push(...extra);
 return props;
}

// 道路与水渠只清理已经施工的里程，沟首额外接到实际水源。
function laid({path,progress,length,inlet}){
 if(!progress)return [];
 if(progress>=1)return inlet?[inlet,...path]:path;
 const steps=inlet?[inlet,path[0]]:[path[0]];
 const end=progress*(length??path.at(-1).length);
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i];
  if(b.length<=end){steps.push(b);continue}
  const t=(end-a.length)/(b.length-a.length);
  steps.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});break;
 }
 return steps;
}

// botany 在正式地图上把草和芦苇画成四顶点叶片。只压缩当前区块的可见索引，
// 取消开田后从原始索引恢复，树木、地形顶点和其他区块均不重建。
const grassIndex=new WeakMap();
function clearBlades(tile,occupied){
 const geo=tile.children?.find(mesh=>mesh.name==='林木与粟田')?.geometry;
 if(!geo)return;
 const index=geo.index,pos=geo.attributes.position;
 let original=grassIndex.get(geo);
 if(!occupied&&!original)return;
 if(!original)original=index.array.slice();
 let n=0;
 for(let i=0;i<original.length;i+=6){
  const j=original[i],x=(pos.getX(j)+pos.getX(j+1))*.5,z=(pos.getZ(j)+pos.getZ(j+1))*.5;
  if(occupied?.(x,z,.1))continue;
  for(let k=0;k<6;k++)index.array[n++]=original[i+k];
 }
 if(n===original.length)grassIndex.delete(geo);
 else grassIndex.set(geo,original);
 index.needsUpdate=true;
 geo.setDrawRange(0,n);
}

export function onPlot(x,z,size,p){
 const u=x-p.x,v=z-p.z,c=Math.cos(p.angle||0),s=Math.sin(p.angle||0);
 return Math.abs(u*c-v*s)<=p.w/2+size&&Math.abs(u*s+v*c)<=p.d/2+size;
}

// 灌木与野花不占用宅地或产出木材。基建占地后清除，重新载入远处区块也遵守已有布局。
export function clearMeadow(patches,state){
 const roads=state.roads.map(r=>r.progress===1?'完':Math.floor(r.progress*r.length*5));
 const canals=state.canals??[],fields=[];
 for(const t of [state,...state.outposts]){
  t.plots?.forEach((p,i)=>{if(t.fields?.[i]>0)fields.push(p)});
 }
 const stamp=[state.houses.length,state.outposts.length,state.facilities?.length,...roads,'田',...fields.map(p=>p.x+','+p.z),
  '沟',...canals.map(c=>c.progress===1?'通':Math.ceil(c.progress*c.path.at(-1).length*12))].join('/');
 let changed=false,paths,channels;
 for(const tile of patches.values()){
  const data=tile.userData;
  if(!data.herbs||data.clearedFor===stamp)continue;
  data.clearedFor=stamp;
  paths??=state.roads.map(laid);
  channels??=canals.map(laid);
  const nearby=p=>data.x0===undefined||p.x>=data.x0-1.6&&p.x<=data.x0+edge+1.6&&
    p.z>=data.z0-1.6&&p.z<=data.z0+edge+1.6;
  const local=fields.filter(nearby);
  const nearbyPath=path=>data.x0===undefined||crosses(data.x0+edge/2,data.z0+edge/2,path,edge*.85);
  const cuts=channels.filter(nearbyPath),routes=paths.filter(nearbyPath);
  const homes=state.houses.filter(h=>nearby(h.site));
  const villages=state.outposts.filter(t=>t.site?.custom&&nearby(t.site));
  const yards=(state.facilities||[]).filter(f=>nearby(f.site));
  const occupied=local.length||cuts.length||villages.length||yards.length||homes.length||routes.length?(x,z,size)=>
    homes.some(h=>near(h.site,{x,z},houseRadius+size))||routes.some(path=>crosses(x,z,path,roadHalfWidth+size))||
    yards.some(f=>near(f.site,{x,z},facilityRadius+size))||villages.some(t=>near(t.site,{x,z},1.21*buildingScale+size))||local.some(q=>onPlot(x,z,size,q))||
    cuts.some(path=>crosses(x,z,path,.14+size)):null;
  clearBlades(tile,occupied);
  for(const p of data.herbs){
   const size=p.r*.38;
   const hidden=!!occupied?.(p.x,p.z,size);
   if(!!p.cleared!==hidden){p.cleared=hidden;changed=true}
  }
 }
 return changed;
}
