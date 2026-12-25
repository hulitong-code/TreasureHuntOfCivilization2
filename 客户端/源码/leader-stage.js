import {finishModel} from './surfaces.js';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

// 以世界坐标控制骨骼。父骨骼带动衣物和手臂，木耒始终穿过掌心的握点。
const X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1);
function pose(yu,lei,idleClip){
 const bones={};
 yu.traverse(node=>{
  if(node.isBone)bones[node.name.replace(/^mixamorig:?/,'')]=node;
 });
 yu.updateMatrixWorld(true);
 const q=new T.Quaternion(),axis=new T.Vector3();
 function rotate(bone,direction,angle){
  bone.parent.getWorldQuaternion(q).invert();
  axis.copy(direction).applyQuaternion(q);
  bone.quaternion.premultiply(q.setFromAxisAngle(axis,angle));
 }
 const hand=bones.LeftHand;
 const grip=hand.worldToLocal(new T.Vector3(.313,.808,.0543));
 for(const finger of ['Index','Middle','Ring','Pinky']){
  for(const [i,angle] of [-.25,-.32,-.22].entries())rotate(bones['LeftHand'+finger+(i+1)],Z,angle);
 }
 rotate(bones.LeftForeArm,X,-1.45);
 rotate(hand,X,-.12);
 const point=hand.localToWorld(grip.clone());
 lei.rotation.set(-.005,-.24,-.052);
 const base=point.clone().sub(new T.Vector3(0,point.y,0).applyEuler(lei.rotation));
 // Meshy 的站姿不带工具。只叠加相对首帧的动作，保留握耒姿势和视线方向。
 const weights={Spine:.42,Spine1:.32,Spine2:.31,Neck:.26,Head:.14,
  LeftShoulder:.14,LeftArm:.13,LeftForeArm:.13,RightShoulder:.23,RightArm:.34,RightForeArm:.33};
 const rest=new Map(Object.values(bones).map(bone=>[bone,bone.quaternion.clone()]));
 const home=bones.Hips.position.clone(),delta=new T.Quaternion(),offset=new T.Vector3();
 const tracks=idleClip.tracks.map(track=>{
  const [node,property]=track.name.split('.');
  const name=node.replace(/^mixamorig:?/,'');
  const curve=track.createInterpolant();
  if(property==='position'){
   const start=new T.Vector3().fromArray(track.values);
   return time=>bones.Hips.position.copy(home).addScaledVector(offset.fromArray(curve.evaluate(time)).sub(start),.53);
  }
  const inverse=new T.Quaternion().fromArray(track.values).invert();
  return time=>{
   delta.fromArray(curve.evaluate(time)).premultiply(inverse).normalize();
   bones[name].quaternion.multiply(q.identity().slerp(delta,weights[name]));
  };
 });
 const {sin,PI}=Math;
 const ease=(t,a,b)=>T.MathUtils.smoothstep(t,a,b);
 const arc=(t,a,b,c,d)=>ease(t,a,b)-ease(t,c,d);
 return (t,after)=>{
  for(const [bone,rotation] of rest)bone.quaternion.copy(rotation);
  const clipTime=(t*.43+.09*sin(.6*t))%idleClip.duration;
  tracks.forEach(sample=>sample(clipTime));
  const turn=ease(t,1.75,4.63),idle=Math.max(0,t-4.63),cycle=idle%24;
  const breath=sin(t*1.54-.3)+.15*sin(t*3.08);
  const shift=sin(t*.66)*.027+.009*sin(t*.37);
  const glance=arc(cycle,5,6.7,8.6,10.9),far=arc(cycle,16.3,18.6,19.7,22.3);
  const nod=arc(after,.35,1.24,1.46,2.87)*turn+.55*arc(cycle,12,12.8,13,14.2);
  const gesture=arc(cycle,5.4,7.2,8.4,10.6);
  const lean=.038*nod;
  bones.Hips.position.y+=.003*breath;
  rotate(bones.Spine,Z,shift);
  rotate(bones.Spine1,X,-.022*breath+lean);
  rotate(bones.Spine2,Y,-.093*(1-turn)-.15*glance+.054*far+.023*sin(t*.9));
  rotate(bones.Spine2,X,.012*breath);
  rotate(bones.Neck,Y,-.16+.28*turn-.136*glance+.08*far);
  rotate(bones.Head,Y,-.39+.665*turn-.28*glance+.15*far+.037*sin(t*1.15));
  rotate(bones.Head,X,-.077+.145*turn+.054*sin(PI*turn)+.025*breath+.14*nod+.041*glance-.053*far);
  rotate(bones.Head,Z,-.74*shift-.019*sin(PI*turn));
  // 向河谷示意，再收回手臂。不同周期的肩、肘动作避免僵硬同步。
  rotate(bones.RightShoulder,Z,.026*breath-.045*gesture);
  rotate(bones.RightArm,Z,-.045+.043*sin(.93*t)-.103*gesture);
  rotate(bones.RightArm,X,-.055-.045*sin(.74*t)-.21*gesture);
  rotate(bones.RightForeArm,X,-.13-.065*sin(1.38*t)-.84*gesture);
  rotate(bones.RightForeArm,Y,.89*gesture);
  rotate(bones.RightHand,Y,.28*gesture);
  rotate(bones.RightHand,X,-.12*gesture+.036*sin(t));
  rotate(bones.LeftArm,Z,.54*shift+.046*sin(.75*t));
  rotate(bones.LeftForeArm,X,.051*sin(.94*t)-.067*nod);
  hand.localToWorld(point.copy(grip));
  // 以耒底为支点，只改变杖身倾角，手可沿木柄小幅上下滑动。
  lei.position.copy(base);
  lei.quaternion.setFromUnitVectors(Y,point.sub(base).normalize());
  lei.rotateY(-.24);
 };
}
async function create(canvas){
 const loader=new GLTFLoader();
 const [{scene:yu,animations},{scene:lei}]=await Promise.all([canvas.dataset.body,canvas.dataset.tool].map(url=>loader.loadAsync(url)));
 const scene=new T.Scene(),animate=pose(yu,lei,animations[0]);
 finishModel(yu,'Dayu');finishModel(lei,'Dayu_Leisi');
 scene.add(yu,lei);
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=.98;
 const span=Math.min(screen.width,screen.height)<600?550:800;
 renderer.setSize(Math.round(span*1.404),span*1.3,false);
 const camera=new T.PerspectiveCamera(22,1.08,.01,10);
 const angle=.38,d=1.15/(2*Math.tan(11*Math.PI/180));
 camera.position.set(d*Math.sin(angle),1.265,d*Math.cos(angle));
 camera.lookAt(0,1.2,0);
 function sun(x,y,z,color,intensity){
  const light=new T.DirectionalLight(color,intensity);
  light.position.set(x,1.18+y,z);
  light.target.position.set(0,1.18,0);
  scene.add(light,light.target);
  return light;
 }
 scene.add(new T.HemisphereLight(0xf6f5fe,0xe6c1a4,1.05));
 const key=sun(-1.4,1.9,2.8,0xffdfb9,3.42);
 if(span>=800){
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  scene.traverse(node=>{if(node.isMesh)node.castShadow=node.receiveShadow=true});
  key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-.69,right:.69,bottom:-.85,top:.85,near:1.55,far:5.1});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias=-.00012;key.shadow.normalBias=.00068;
 }
 sun(1.5,.26,.99,0xb4dfff,1.18);
 sun(1.5,.71,-1.5,0xffbf69,6.5);
 sun(-1.5,1.33,-1.5,0x99cbff,2.62);
 return (t,after)=>{animate(t,after);renderer.render(scene,camera)};
}

let stage,run=0,frame,begin,chosen,canvas;
function stop(){
 run++;
 cancelAnimationFrame(frame);
 canvas?.removeAttribute('data-live');
}
window.leaderStage={
 stop,
 confirm(){chosen=performance.now()},
 async play(target){
  stop();
  canvas=target;
  const id=run;
  begin=performance.now();chosen=Infinity;
  let last=0;
  try{
   const render=await (stage??=create(canvas));
   if(id!==run)return;
   function tick(now){
    if(id!==run)return;
    if(now-last>=32){
     last=now;
     render((now-begin)/1000,(now-chosen)/1000);
     if(!canvas.dataset.live)canvas.dataset.live='true';
    }
    frame=requestAnimationFrame(tick);
   }
   tick(performance.now());
  }catch(error){
   stage=null;
   console.warn('实时领袖模型无法载入，使用出场动画',error);
  }
 }
};
