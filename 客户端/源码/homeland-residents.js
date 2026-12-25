import {buildCompany} from './companies.js';

// 人物只在第一次到任时加载。重开时隐藏旧实例，下一局沿用模型与骨架。
const dyes=[0xba4930,0x206664,0xcf743c,0x684277,0x587f35];
export const tones=['#ffdb81','#86ede0','#ffad8e','#dbbafc','#bce985'];
export function createResidents(scene,ground){
 const actors=new Map();
 function update(time,units,selected){
  for(const model of actors.values())model.visible=false;
  for(const {id,x,z,yaw,moving} of units){
   let model=actors.get(id);
   if(!model){
    model=buildCompany(id,dyes[id],true);
    actors.set(id,model);
    scene.add(model);
   }
   model.visible=true;
   model.position.set(x,ground(x,z),z);
   model.rotation.y=yaw;
   model.userData.walk(time,moving,18,ground,id===selected);
   const near=model.getObjectByName(model.name+' · 近景');
   model.scale.setScalar(near?.visible?1.28:1.78);
  }
 }
 return {update};
}
