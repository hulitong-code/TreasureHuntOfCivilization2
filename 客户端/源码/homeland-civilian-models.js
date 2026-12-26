import {finishSurface} from './surfaces.js';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {readModel} from './assets.js';

const {smoothstep,clamp}=T.MathUtils;
const {sin,cos,abs}=Math;
const labels={villagerman:'男村民',villagerwoman:'女村民',villagechild:'孩童'};
const cache=new Map(),loader=new GLTFLoader();
const step=.13;

// 只改变衣料的色调。脸、发髻和鞋保留贴图原色。
function dye(shader){
 shader.vertexShader=shader.vertexShader.replace('#include <color_vertex>',`
  #include <color_vertex>
  #ifdef USE_INSTANCING_COLOR
   float cloth=smoothstep(.16,.36,position.y)*(1.-smoothstep(.72,.80,position.y));
   vColor.rgb=mix(vec3(1.),vColor.rgb,cloth);
  #endif
 `);
}

// 模型均为正面站姿。每种人物在第一次载入时烘焙相对位移，所有实例共用。
// 两足独立适应地高，支撑脚贴地、摆动脚提膝。髋部以上由肩带动衣袖。
function poseTargets(geometry,child){
 const pos=geometry.attributes.position,n=pos.count;
 const targets=Array.from({length:child?8:5},()=>new T.BufferAttribute(new Float32Array(3*n),3));
 const [walk,left,right,drop,bend,catchBall,tossBall,grow]=targets;
 const hip=child?.44:.48;
 for(let i=0;i<n;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),w=abs(x);
  const side=x<0?-1:1;
  const sleeve=child?1-smoothstep(z,.032,.065):1;
  const arm=smoothstep(w,.119,.157)*smoothstep(y,.32,.36)*(1-smoothstep(y,.55,.72))*sleeve;
  const hem=smoothstep(y,.22,.32)*(1-smoothstep(w,.035,.124));
  const leg=(1-arm)*(1-hem)*(1-smoothstep(y,.34,hip));
  const shoe=leg*(1-smoothstep(y,.068,.37));
  const thigh=leg*(1-smoothstep(y,.06,hip));
  const knee=Math.sin(Math.PI*clamp((y-.06)/(hip-.06),0,1))*leg;
  walk.setZ(i,side*step*(thigh-.72*arm));
  // 两侧分别抬脚，膝盖同时向前送，脚掌保持水平。
  (side<0?left:right).setXYZ(i,0,shoe,knee*.77);
  drop.setY(i,-.022*(1-shoe)+.017*arm);
  const above=smoothstep(y,.42,.59);
  bend.setXYZ(i,0,-above*(.19*z+.012),above*(y-.48)*.19+.055*arm);
  if(child){
   // 先绕肩关节抬起上臂，再绕肘折回前臂，接球时掌心落在球的两侧。
   const cuff=smoothstep(y,.438,.528);
   const reach=smoothstep(w,.133-.054*cuff,.136+.035*cuff)*smoothstep(y,.338,.363)*(1-smoothstep(y,.61,.715))*sleeve;
   if(reach){
    const hand=1-smoothstep(y,.39,.565);
    const da=-side*(.017+.091*hand);
    const wrist=Math.min(0,y-.49),upper=y-wrist-.64;
    for(const target of [catchBall,tossBall]){
     const a=target===catchBall?.924:1.43,b=a+.81;
     const tilt=a+.81*(1-smoothstep(y,.446,.514));
     const Y=.64+upper*cos(a)+wrist*cos(b)+(z+.03)*sin(tilt);
     const Z=-.03-upper*sin(a)-wrist*sin(b)+(z+.03)*cos(tilt);
     target.setXYZ(i,reach*da,reach*(Y-y),reach*(Z-z));
    }
   }
   // 少年身形更修长，随着年龄逐渐收窄头部比例。
   const head=smoothstep(y,.71,.82);
   grow.setXYZ(i,-x*.16*head,.038*(smoothstep(y,.11,.59)-smoothstep(y,.76,.995)),-z*.16*head);
  }
 }
 geometry.morphTargetsRelative=true;
 geometry.morphAttributes.position=targets;
 geometry.computeBoundingSphere();
}

async function load(file){
 const {scene}=await loader.parseAsync(await readModel(file+'.glb'),'');
 scene.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(scene,true);
 const height=bounds.max.y-bounds.min.y;
 if(!(height>0&&Number.isFinite(height)))throw Error('人物高度无效');
 const mid=bounds.getCenter(new T.Vector3()),parts=[],maps=new Set();
 const feet=[new T.Box3(),new T.Box3()],v=new T.Vector3();
 scene.traverse(node=>{
  if(!node.isMesh)return;
  const geometry=node.geometry.applyMatrix4(node.matrixWorld);
  // 这三份 Tripo 原件的脸朝 +X，行军逻辑以 +Z 为正前方。
  geometry.translate(-mid.x,-bounds.min.y,-mid.z).rotateY(-Math.PI/2).scale(1/height,1/height,1/height);
  for(const material of [].concat(node.material)){
   material.metalness=0;
   material.onBeforeCompile=dye;
   finishSurface(material,file,geometry);
   for(const texture of Object.values(material))if(texture?.isTexture)maps.add(texture);
  }
  const pos=geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
   v.fromBufferAttribute(pos,i);
   if(v.y<.065)feet[v.x<0?0:1].expandByPoint(v);
  }
  poseTargets(geometry,file==='villagechild');
  parts.push({geometry,material:node.material});
 });
 if(!parts.length)throw Error('人物网格为空');
 // 以脚掌而非衣袖或发饰的包围盒确定落脚处。
 const soles=feet.map((box,i)=>{
  const v=box.getCenter(new T.Vector3());
  return box.isEmpty()?{x:i?.065:-.065,y:0,z:0}:{x:v.x,y:box.min.y,z:v.z};
 });
 // 原版文件保留完整贴图。近景居民共用 2048 像素底色与 1024 像素法线、粗糙度贴图。
 const resized=new Map();
 for(const map of maps){
  const image=map.image,size=map.colorSpace===T.SRGBColorSpace?2048:1024;
  if(Math.max(image.width,image.height)>size){
   const k=size/Math.max(image.width,image.height);
   if(!resized.has(image))resized.set(image,await createImageBitmap(image,{
    resizeWidth:Math.round(image.width*k),resizeHeight:Math.round(image.height*k),
    resizeQuality:'high',colorSpaceConversion:'none'
   }));
   map.image=resized.get(image);
  }
  map.anisotropy=8;map.needsUpdate=true;
 }
 for(const image of resized.keys())image.close?.();
 return {parts,soles};
}

function template(file){
 let entry=cache.get(file);
 if(!entry||performance.now()>=entry.retry){
  entry={retry:Infinity};cache.set(file,entry);
  load(file).then(asset=>{entry.asset=asset}).catch(()=>{
   entry.retry=performance.now()+60000;
   console.warn(labels[file]+'高清模型暂不可用，继续显示简化人物');
  });
 }
 return entry.asset;
}

export function civilianModels(root,land,capacity){
 const groups=new Map(),pivot=new T.Object3D(),tint=new T.Color();
 const pose={morphTargetInfluences:[]};
 function batch(file,asset){
  const meshes=asset.parts.map(({geometry,material})=>{
   const mesh=new T.InstancedMesh(geometry,material,capacity);
   mesh.name='近景 · '+labels[file];
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.frustumCulled=false; // 绘制前逐人做过视野判断。
   mesh.castShadow=mesh.receiveShadow=true;
   // Three.js 按首次 setMorphAt 时的 count 分配权重纹理容量。
   mesh.setMorphAt(0,{morphTargetInfluences:geometry.morphAttributes.position.map(()=>0)});
   mesh.count=0;root.add(mesh);
   return mesh;
  });
  groups.set(file,meshes);
  return meshes;
 }
 function clear(){
  for(const meshes of groups.values())for(const m of meshes){m.visible=false;m.count=0}
 }
 function draw(view,{x,z,yaw,height,phase,gait,lean,tone,woman,age,flight=0}){
  if(!view||view.w>24||typeof window==='undefined')return false;
  if(abs(x-view.x)>view.w/2+.5||abs(z-view.z)>view.h/2+3)return true;
  const child=age!==undefined;
  const file=child?'villagechild':woman?'villagerwoman':'villagerman';
  const asset=template(file);
  if(!asset)return false;
  const meshes=groups.get(file)||batch(file,asset);
  const walk=gait*sin(phase),swing=gait*cos(phase);
  const c=cos(yaw),s=sin(yaw),ground=land.ground(x,z);
  const a=pose.morphTargetInfluences;
  a.length=child?8:5;
  a[0]=walk;
  for(let i=0;i<2;i++){
   const foot=asset.soles[i],side=i?1:-1;
   const forward=foot.z+side*step*walk;
   const floor=land.ground(x+height*(c*foot.x+s*forward),z+height*(c*forward-s*foot.x));
   const contact=clamp((floor-ground)/height,-.1,.1)-foot.y;
   a[i+1]=contact+.078*Math.max(0,side*swing)**2;
  }
  a[3]=walk*walk;
  a[4]=lean;
  if(child){
   a[5]=age<12?1-flight:0;
   a[6]=age<12?flight:0;
   a[7]=smoothstep(age,5,17);
  }
  pivot.position.set(x,ground,z);pivot.rotation.y=yaw;pivot.scale.setScalar(height);pivot.updateMatrix();
  tint.set(tone);
  for(const m of meshes){
   const i=m.count++;
   m.setMatrixAt(i,pivot.matrix);m.setColorAt(i,tint);m.setMorphAt(i,pose);
  }
  return true;
 }
 function finish(){
  let visible=false;
  for(const meshes of groups.values())for(const m of meshes){
   if(!m.count)continue;
   visible=m.visible=true;
   m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=m.morphTexture.needsUpdate=true;
  }
  return visible;
 }
 return {clear,draw,finish};
}
