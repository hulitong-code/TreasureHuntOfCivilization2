import {crosses} from './homeland-lots.js';
import {houseRadius,roadHalfWidth} from './homeland-march.js';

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

// 只清理已经铺到的路面，停工时保留未到达路段的草花。
function laid({path,progress,length}){
 if(progress>=1)return path;
 if(!progress)return [];
 const end=progress*length;
 const steps=path.filter(p=>p.length<end);
 const a=steps.at(-1),b=path[steps.length];
 if(a&&b){
  const t=(end-a.length)/(b.length-a.length);
  steps.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
 }
 return steps;
}

// 灌木与野花不占用宅地或产出木材。基建占地后清除，重新载入远处区块也遵守已有布局。
export function clearMeadow(patches,state){
 const roads=state.roads.map(r=>r.progress===1?'完':Math.floor(r.progress*r.length*5));
 const stamp=[state.houses.length,state.outposts.length,...roads].join('/');
 let changed=false,paths;
 for(const tile of patches.values()){
  const data=tile.userData;
  if(!data.herbs||data.clearedFor===stamp)continue;
  data.clearedFor=stamp;
  paths??=state.roads.map(laid);
  for(const p of data.herbs){
   if(p.cleared)continue;
   const size=p.r*.38;
   if(state.houses.some(h=>near(h.site,p,houseRadius+size))||
      state.outposts.some(t=>t.plots.some(q=>near(q,p,1.04+size)))||
      paths.some(path=>crosses(p.x,p.z,path,roadHalfWidth+size))){
    p.cleared=changed=true;
   }
  }
 }
 return changed;
}
