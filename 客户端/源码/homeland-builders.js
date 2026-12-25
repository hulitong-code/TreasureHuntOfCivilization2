import * as T from 'three';
import {peopleScale} from './homeland-scale.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {figures} from './homeland-villagers.js';

const {sin,cos,PI}=Math,{smoothstep}=T.MathUtils;
const wood=0x92572c,grain=0xe1ac65,rope=0xd8b26c,skin=0xc28456;

// 沿工具自身的轴线装配木柄、夯头、锤头及成束木料，每件工具只绘制一次。
function tool(group,material,name,parts){
 const mesh=new T.Mesh(mergeGeometries(parts.map(([color,x,y,z,r,h,turn=0])=>{
  const geo=new T.CylinderGeometry(r,r,h,9).rotateX(turn).translate(x,y,z);
  const tint=new T.Color(color),count=geo.attributes.position.count;
  const rgb=new T.BufferAttribute(new Float32Array(count*3),3);
  for(let i=0;i<count;i++)rgb.setXYZ(i,tint.r,tint.g,tint.b);
  geo.setAttribute('color',rgb);
  return geo;
 })),material);
 mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;
 group.add(mesh);
 return mesh;
}

// 局部坐标中正门朝 +Z。门前留给原劳作队，另两人在外沿夯土、打桩，一人沿东侧运木。
export function createBuilders(parent){
 const group=new T.Group();
 group.name='营建 · 夯土、打桩与运木';group.visible=false;parent.add(group);
 const {men:{body},leg,batches}=figures(group,3);
 for(const mesh of batches)mesh.visible=mesh===body||mesh===leg;
 const mat=body.material;
 mat.transparent=true;
 const materials=[mat];
 function limbs(name,geometry,color){
  const material=new T.MeshStandardMaterial({color,roughness:.92,transparent:true});
  const mesh=new T.InstancedMesh(geometry,material,6);
  mesh.name=name;mesh.castShadow=mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  materials.push(material);group.add(mesh);
  return mesh;
 }
 const sleeve=limbs('交领短褐 · 袖',new T.CylinderGeometry(.054,.071,1,8),0x476970);
 const arm=limbs('营建 · 小臂',new T.CylinderGeometry(.028,.046,1,8),skin);
 const fist=limbs('营建 · 握持',new T.SphereGeometry(.042,8,6),skin);
 const people=[0xffffff,0xffd5ac,0xe9eaff].map((tint,i)=>{
  const pivot=new T.Group(),color=new T.Color(tint);
  pivot.scale.setScalar([.44,.432,.435][i]*peopleScale);
  body.setColorAt(i,color);
  for(const j of [i*2,i*2+1])sleeve.setColorAt(j,color);
  group.add(pivot);return pivot;
 });
 const ram=tool(people[0],mat,'夯杵',[
  [wood,0,.49,0,.028,.76],[0x765036,0,.106,0,.105,.208],
  [rope,0,.183,0,.11,.028],[grain,0,.024,0,.107,.026]
 ]);
 const mallet=tool(people[1],mat,'木槌',[
  [wood,0,.095,0,.024,.39],[grain,0,.26,0,.077,.204,PI/2],
  [0x69402a,0,.26,.077,.079,.024,PI/2],[0x69402a,0,.26,-.077,.079,.024,PI/2]
 ]);
 const logs=tool(people[2],mat,'绳束木料',[
  ...[-1,1].flatMap(sign=>[
   [wood,sign*.055,0,0,.055,1.19,PI/2],
   [grain,sign*.055,0,.595,.048,.009,PI/2],
   [grain,sign*.055,0,-.595,.048,.009,PI/2],
   [rope,0,0,sign*.387,.112,.032,PI/2]
  ])
 ]);
 const joint=new T.Object3D(),chest=new T.Matrix4(),world=new T.Matrix4();
 const up=new T.Vector3(0,1,0),shoulder=new T.Vector3(),elbow=new T.Vector3();
 const hand=new T.Vector3(),axis=new T.Vector3(),bend=new T.Vector3();
 function draw(mesh,index,pivot){
  joint.updateMatrix();
  mesh.setMatrixAt(index,world.multiplyMatrices(pivot.matrix,joint.matrix));
 }
 function connect(mesh,index,pivot,from,to){
  axis.subVectors(to,from);
  joint.position.lerpVectors(from,to,.5);
  joint.scale.set(1,axis.length(),1);
  joint.quaternion.setFromUnitVectors(up,axis.normalize());
  draw(mesh,index,pivot);
 }
 // 两臂反解到工具的实际握点。双手高低错开，抬杵时手掌与杵柄一起上升。
 function reach(i,side,x,y,z){
  const pivot=people[i],index=2*i+Number(side>0);
  shoulder.set(side*.142,.264,0).applyMatrix4(chest);
  hand.set(x,y,z);
  axis.subVectors(hand,shoulder);
  const bow=Math.sqrt(Math.max(0,.17**2-axis.lengthSq()/4));
  axis.normalize();
  bend.set(side*.68,-1,-.25);
  bend.addScaledVector(axis,-bend.dot(axis)).setLength(bow);
  elbow.lerpVectors(shoulder,hand,.5).add(bend);
  connect(sleeve,index,pivot,shoulder,elbow);
  connect(arm,index,pivot,elbow,hand);
  joint.scale.setScalar(1);joint.position.copy(hand);
  draw(fist,index,pivot);
 }
 function pose(i,x,z,yaw,stride,lean,stance){
  const pivot=people[i],hip=.425*cos(stride)*cos(stance);
  pivot.position.set(x,.006,z);pivot.rotation.y=yaw;pivot.updateMatrix();
  joint.position.set(0,hip,0);joint.rotation.set(lean,.1*stride,0);
  draw(body,i,pivot);chest.copy(joint.matrix);
  for(const side of [-1,1]){
   joint.position.x=side*.065;joint.rotation.set(side*stride,0,side*stance);
   draw(leg,2*i+Number(side>0),pivot);
  }
 }
 return (progress,time)=>{
  group.visible=progress>0&&progress<1;
  if(!group.visible)return;
  const fade=smoothstep(progress,0,.065)*(1-smoothstep(progress,.93,1));
  for(const m of materials)m.opacity=fade;
  for(let i=0;i<2;i++){
   const sign=i?1:-1,t=progress-i*.024;
   const enter=smoothstep(t,0,.19),leave=smoothstep(t,.8,.97);
   const work=enter-leave,walk=1-work;
   const stride=walk*.39*sin((enter+leave)*3*PI);
   // 慢抬、快落、触地停顿。两人错开力点，夯杵竖直落地，木槌绕手腕转动。
   const phase=(progress*(i?4.4:3.6)+i*.48)%1;
   const beat=smoothstep(phase,.57,.83)+1-smoothstep(phase,.04,.52);
   const hit=work*beat;
   pose(i,sign*(1.08+.055*walk),.94-(i?.66:.43)*work,
    -sign*PI*(1-.5*enter-.5*leave),stride,.09+.35*hit+.012*sin(time*3+i),.25*work);
   if(i===0){
    ram.position.set(0,.245-.244*hit,.281);
    for(const side of [-1,1])reach(i,side,.031*side,ram.position.y+.53+.062*side,.281);
   }else{
    mallet.position.set(.14,.74-.23*hit,.22+.05*hit);
    mallet.rotation.x=.24+1.96*hit;
    reach(i,1,mallet.position.x,mallet.position.y,mallet.position.z);
    reach(i,-1,-.17,.385,.095+.14*hit);
   }
  }
  const u=2*progress-1,gait=.4*sin(11*PI*progress);
  pose(2,1.48-.34*u**4,1.12-2.24*progress,Math.atan2(-2.72*u**3,-2.24),gait,.14,0);
  logs.position.set(.209,.805-.2*gait*gait,.045);
  logs.rotation.x=.046+.048*gait;
  reach(2,1,.211,logs.position.y-.047,.23);
  reach(2,-1,-.163,.39,.06-.27*gait);
  for(const mesh of [body,leg,sleeve,arm,fist]){
   mesh.instanceMatrix.needsUpdate=true;
   mesh.computeBoundingSphere();
  }
 };
}
