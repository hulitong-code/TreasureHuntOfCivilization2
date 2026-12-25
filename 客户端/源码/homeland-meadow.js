import {crosses} from './homeland-lots.js';
import {houseRadius,roadHalfWidth} from './homeland-march.js';
import {edge} from './homeland-trees.js';

const near=(p,q,r)=>(p.x-q.x)**2+(p.z-q.z)**2<r*r;

// 从草甸中挑选数个斑块作为三维近景。独立的种子序列不改变树林、矿点和道路伐木量。
export function meadow(land,key,grass,trees){
 const props=[],extra=[],rng=land.scatter('草甸/'+key);
 for(const p of grass){
  if(p.reed||rng()>.19)continue;
  const {x,z}=p,y=land.ground(x,z);
  if(y<.14||y>1.52||land.shore(x,z)<.5||land.crossing(x,z)<1)continue;
  if(near(p,land.hub,1.54)||near(p,land.founder,.72)||land.homes.some(q=>near(p,q,1.08))||
     land.plots.some(q=>near(p,q,1.32))||crosses(x,z,land.trail,.35)||crosses(x,z,land.ditch,.3))continue;
  const zone=land.biome(x,z);
  if(trees.some(t=>near(p,t,.4))||props.some(q=>near(p,q,.48)))continue;
  // 朝阳草坡散布野菊，林缘与坡脚多荆条，低地以狗尾草为主。
  const choice=rng(),woody=zone==='forest'||zone==='hill';
  const id=choice<(woody?.51:.13)?'vitex':choice<(woody?.68:.42)?'wildaster':'foxtail';
  const r=id==='vitex'?rng(.28,.53):id==='wildaster'?rng(.135,.25):rng(.14,.28);
  if(Math.abs(land.ground(x+r*.36,z)-land.ground(x-r*.36,z))>r*.44)continue;
  props.push({id,x,z,r,y:y-r*.075,angle:rng()*Math.PI*2,value:rng(.82,1.16)});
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

function onPlot(x,z,size,p){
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
 const stamp=[state.houses.length,state.outposts.length,...roads,'田',...fields.map(p=>p.x+','+p.z),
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
  const cuts=channels.filter(path=>data.x0===undefined||crosses(data.x0+edge/2,data.z0+edge/2,path,edge*.85));
  const villages=state.outposts.filter(t=>t.site?.custom&&nearby(t.site));
  const occupied=local.length||cuts.length||villages.length?(x,z,size)=>
    villages.some(t=>near(t.site,{x,z},1.21+size))||local.some(q=>onPlot(x,z,size,q))||
    cuts.some(path=>crosses(x,z,path,.14+size)):null;
  clearBlades(tile,occupied);
  for(const p of data.herbs){
   const size=p.r*.38;
   const hidden=state.houses.some(h=>near(h.site,p,houseRadius+size))||
      state.outposts.some(t=>t.plots.some(q=>!q.custom&&near(q,p,1.04+size)))||
      paths.some(path=>crosses(p.x,p.z,path,roadHalfWidth+size))||
      !!occupied?.(p.x,p.z,size);
   if(!!p.cleared!==hidden){p.cleared=hidden;changed=true}
  }
 }
 return changed;
}
