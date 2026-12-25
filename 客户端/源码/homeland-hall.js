import * as T from 'three';
import {courtyards} from './homesteads.js';
import {buildHamlets} from './hamlets.js';

// 木作按立柱、横梁、屋脊、椽子的次序装配，整座木架共用一次实例绘制。
function construction(lot){
 const beams=[],up=new T.Vector3(0,1,0);
 function beam(from,to,r,tone){
  const a=new T.Vector3(...from),b=new T.Vector3(...to);
  const dir=b.clone().sub(a),length=dir.length();
  const q=new T.Quaternion().setFromUnitVectors(up,dir.normalize());
  beams.push({matrix:new T.Matrix4().compose(a.lerp(b,.5),q,new T.Vector3(r,length,r)),tone});
 }
 const columns=[-.7,-.25,.25,.7],timber=0x7d4528,reed=0xd2a361;
 for(const z of [-.44,.44])for(const x of columns)beam([x,0,z],[x,.56,z],.044,timber);
 for(const z of [-.44,.44])beam([-.81,.54,z],[.81,.54,z],.04,reed);
 for(const x of columns){
  beam([x,.54,-.54],[x,.54,.54],.034,timber);
  beam([x,.54,0],[x,.96,0],.035,timber);
 }
 beam([-.83,.96,0],[.83,.96,0],.046,reed);
 for(let i=-6;i<=6;i++)for(const side of [-1,1]){
  const x=i*.132;
  beam([x,.98,0],[x,.46,side*.62],.021,i%2?timber:reed);
 }
 const mesh=new T.InstancedMesh(new T.CylinderGeometry(.86,1,1,9),
  new T.MeshStandardMaterial({roughness:.94}),beams.length);
 beams.forEach(({matrix,tone},i)=>{
  mesh.setMatrixAt(i,matrix);
  mesh.setColorAt(i,new T.Color(tone));
 });
 mesh.position.set(lot.x,lot.y,lot.z);
 mesh.rotation.y=lot.angle;
 mesh.computeBoundingSphere();
 mesh.castShadow=mesh.receiveShadow=true;
 mesh.name='河畔聚点 · 立木上梁';
 return mesh;
}

export function createHall(scene,ground,hub){
 const lot={...hub,id:'council',angle:.045,y:ground(hub.x,hub.z)+.049,r:1.94,value:1.09};
 const yard=new T.Group(),frame=construction(lot);
 // 屋檐伸出台基，朝南的门、台阶与双幡之间留出通向村道的入口。
 const details=courtyards([{...lot,r:1.55}],ground,yard);
 const {annexes}=buildHamlets({seed:'河畔聚点',sites:{},cells:[],neighbors:[]},[lot],true);
 yard.name='河畔聚点 · 夯土院落';
 scene.add(yard,frame,annexes);
 return {
  // 仅在落成和重开时重建可见批次。未载入的模型由同位置的茅屋接替。
  sync(objects,founded){
   const index=objects.indexOf(lot);
   if((index>=0)===!!founded)return false;
   if(founded)objects.push(lot);
   else objects.splice(index,1);
   return true;
  },
  update({building,foundation,founded,time}){
   // 队伍抵达后才在空地上动工，出发阶段仍是一片草地。
   frame.visible=building&&foundation>0&&!founded;
   yard.visible=frame.visible||founded;
   annexes.visible=founded&&!lot.modelReady;
   if(!yard.visible)return;
   if(frame.visible)frame.count=Math.floor(frame.instanceMatrix.count*foundation);
   details.update(time);
  }
 };
}
