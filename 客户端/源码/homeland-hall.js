import {courtyards} from './homesteads.js';
import {buildHamlets} from './hamlets.js';
import {createHamlet} from './homeland-hamlet.js';
import {buildingScale} from './homeland-dimensions.js';

import {createConstruction} from './homeland-construction.js';

// 本局落成时才创建院落，并同时登记近景模型和远景替身。重开由地图整体回收。
export function createFoundingVillage(region,land){
 const {hub,ground,homes,shelters}=land;
 const works=createConstruction(region,land);
 let lots,buildings,annexes,details,hamlet,moved=-1;
 function complete(state){
  lots=homes.map(({x,z},i)=>({id:'cottage',variant:['reedhouse','farmstead','lodge'][i],x,z,
   y:ground(x,z)-.03*buildingScale,r:(i===1?1.54:1.25)*buildingScale,angle:[-.29,.16,.31][i],value:1}));
  const hall={...hub,id:'council',angle:.045,y:ground(hub.x,hub.z)+.049*buildingScale,r:1.94*buildingScale,value:1.09};
  buildings=[...lots,hall];
  region.userData.objects.push(...buildings);
  annexes=buildHamlets({seed:land.seed,sites:{},cells:[],neighbors:[]},buildings,true).annexes;
  region.add(annexes);
  details=courtyards([{...hall,r:1.55}],ground,region,[],buildingScale);
  hamlet=createHamlet(region,land,state,lots);
 }
 return {
  dispose:works.dispose,
  sync(state){
   works.update(state);
   if(!state.founded)return false;
   if(!lots)complete(state);
   const changed=moved!==state.moved;
   if(changed){
    moved=state.moved;
    lots.forEach((lot,i)=>{
     const {x,z}=i<moved?shelters[i]:homes[i];
     Object.assign(lot,{x,z,y:ground(x,z)-.03*buildingScale});
     annexes.children[i].position.set(x,lot.y,z);
    });
   }
   details.update(state.time);
   return hamlet(state)||changed;
  },
  // 近景模型按镜头与加载进度分批更新。每次刷新后，再逐栋决定是否保留替身。
  updateFallbacks(){
   hamlet?.updateFallbacks();
   annexes?.children.forEach((mesh,i)=>mesh.visible=!buildings[i].modelReady);
  }
 };
}
