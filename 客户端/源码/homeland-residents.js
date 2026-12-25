import {createFarmer} from './homeland-farmer.js';
import {buildCompany} from './companies.js';
import {adultHeight,fitCompany,unitVisibility} from './homeland-scale.js';

// 人物只在第一次到任时加载。重开时隐藏旧实例，下一局沿用模型与骨架。
const dyes=[0xba4930,0x206664,0xcf743c,0x684277,0x587f35];
export const tones=['#ffdb81','#86ede0','#ffad8e','#dbbafc','#bce985','#f8bb67','#ff9587'];

// 三人沿用工匠的木槌、石斧和行装，队旗与单独的治水工匠分色。
function workers(){
 const team=fitCompany(buildCompany(4,0xb3412a),adultHeight*1.03);
 const detail=team.getObjectByName(team.name+' · 近景');
 team.name='劳作队';
 const walk=team.userData.walk;
 team.userData.walk=(time,moving,span,ground,selected,job)=>{
  walk(time,moving,span,ground,selected);
  const task=job?.phase==='work'?job.kind:null;
  const dig=task==='build'||task==='house'||task==='road'||task==='canal';
  // 原步态每帧重置胸骨，叠加错开节奏的挥槌、探路和负重动作。
  if(!task)return;
  if(!detail?.visible){
   if(dig)team.scale.y*=.94+.06*Math.cos(time*5.6);
   return;
  }
  for(const [i,figure] of detail.children.entries()){
   const chest=figure.children.find(node=>node.isSkinnedMesh)?.skeleton.bones[1];
   if(!chest)continue;
   if(dig){
    const beat=5.6*time+i*2.1;
    chest.rotation.x+=.35-.46*Math.cos(beat);
    chest.rotation.y+=.15*Math.sin(beat);
   }
  }
 };
 return team;
}

export function createResidents(scene,ground){
 const actors=new Map();
 function update(time,units,selected,view){
  for(const model of actors.values())model.visible=false;
  for(const {id,key,x,z,yaw,moving,target,tilling,job} of units){
   if(Math.abs(x-view.x)>view.w/2+1||Math.abs(z-view.z)>view.h/2+4)continue;
   let model=actors.get(key);
   if(!model){
    model=id===6?workers():id===5?createFarmer():
     fitCompany(buildCompany(id,dyes[id],true),adultHeight*(id===0?1.03:1));
    actors.set(key,model);
    scene.add(model);
   }
   model.visible=true;
   model.position.set(x,ground(x,z),z);
   model.rotation.y=yaw;
   if(id===5){
    model.scale.setScalar(adultHeight/.888*unitVisibility(view.w));
    model.userData.walk(time,moving,!!tilling&&!tilling.waiting&&!target&&!moving,view.w,key===selected);continue;
   }
   model.userData.walk(time,moving,view.w,ground,key===selected,job);
  }
 }
 return {update};
}
