import * as T from 'three';
import {courtyards} from './homesteads.js';
import {buildHamlets} from './hamlets.js';
import {createHamlet} from './homeland-hamlet.js';

// 奠基时只逐层夯实一块低矮的土基，不提前放置正屋、院墙和村舍。
function foundation(hub,ground){
 const shape=new T.Shape();
 shape.moveTo(-.68,-.78);
 for(const [x,z] of [[.68,-.78],[.8,-.66],[.8,.66],[.68,.78],[-.68,.78],[-.8,.66],[-.8,-.66]])shape.lineTo(x,z);
 shape.closePath();
 const geo=new T.ExtrudeGeometry(shape,{depth:.12,bevelSize:.018,bevelThickness:.01,bevelSegments:1});
 geo.rotateX(-Math.PI/2);
 const pad=new T.Mesh(geo,new T.MeshStandardMaterial({color:0xa47849,roughness:1}));
 pad.position.set(hub.x,ground(hub.x,hub.z)-.08,hub.z);
 pad.rotation.y=.045;
 pad.name='河畔聚点 · 夯土地基';
 pad.receiveShadow=true;pad.visible=false;
 return pad;
}

// 本局落成时才创建院落，并同时登记近景模型和远景替身。重开由地图整体回收。
export function createFoundingVillage(region,land){
 const {hub,ground,homes,shelters}=land;
 const pad=foundation(hub,ground);
 region.add(pad);
 let lots,buildings,annexes,details,hamlet,moved=-1;
 function complete(state){
  lots=homes.map(({x,z},i)=>({id:'cottage',variant:i===1?'farmstead':'cottage',x,z,
   y:ground(x,z)-.03,r:i===1?1.54:1.25,angle:[-.29,.16,.31][i],value:1}));
  const hall={...hub,id:'council',angle:.045,y:ground(hub.x,hub.z)+.049,r:1.94,value:1.09};
  buildings=[...lots,hall];
  region.userData.objects.push(...buildings);
  annexes=buildHamlets({seed:land.seed,sites:{},cells:[],neighbors:[]},buildings,true).annexes;
  region.add(annexes);
  details=courtyards([{...hall,r:1.55}],ground,region);
  hamlet=createHamlet(region,land,state,lots);
 }
 return {
  sync(state){
   pad.visible=!!state.building&&state.foundation>0&&!state.founded;
   if(pad.visible)pad.scale.y=.66+.34*state.foundation;
   if(!state.founded)return false;
   if(!lots)complete(state);
   const changed=moved!==state.moved;
   if(changed){
    moved=state.moved;
    lots.forEach((lot,i)=>{
     const {x,z}=i<moved?shelters[i]:homes[i];
     Object.assign(lot,{x,z,y:ground(x,z)-.03});
     annexes.children[i].position.set(x,lot.y,z);
    });
   }
   details.update(state.time);
   hamlet(state);
   return changed;
  },
  // 近景模型按镜头与加载进度分批更新。每次刷新后，再逐栋决定是否保留替身。
  updateFallbacks(){
   annexes?.children.forEach((mesh,i)=>mesh.visible=!buildings[i].modelReady);
  }
 };
}
