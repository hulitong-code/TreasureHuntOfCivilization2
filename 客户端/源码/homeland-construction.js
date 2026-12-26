import {finishModel} from './surfaces.js';
import * as T from 'three';
import {craftMaterial} from './homeland-craft.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {readModel} from './assets.js';
import {createBuilders} from './homeland-builders.js';
import {buildingScale} from './homeland-dimensions.js';

const {sin,cos,PI}=Math;
const ease=(n,a,b)=>T.MathUtils.smoothstep(n,a,b);
const earth=0xb58150,wood=0x804929;
const up=new T.Vector3(0,1,0);

// 材料在本局只加载一次。晚到的下载不能把已经落成或重开的院落变回工地。
async function timber(parent,cut,alive){
 const bytes=await readModel('hallframe.glb');
 if(!alive())return;
 const {scene}=await new GLTFLoader().parseAsync(bytes,'');
 const box=new T.Box3().setFromObject(scene,true),size=box.getSize(new T.Vector3());
 const scale=new T.Vector3(1.76/size.x,1.11/size.y,1.24/size.z);
 const pivot=new T.Group();
 pivot.name='营建 · 绳结木构架';
 pivot.scale.copy(scale);
 pivot.position.copy(box.getCenter(new T.Vector3())).setY(box.min.y).multiply(scale).negate();
 pivot.position.y+=.065;
 const maps=new Set();
 scene.traverse(obj=>{
  if(!obj.isMesh)return;
  obj.castShadow=obj.receiveShadow=true;
  const m=obj.material;
  m.clippingPlanes=[cut];m.clipShadows=true;
  m.color.multiplyScalar(.78);
  for(const tex of Object.values(m))if(tex?.isTexture)maps.add(tex);
 });
 finishModel(scene,'hallframe');
 pivot.add(scene);
 const dispose=()=>{
  pivot.removeFromParent();
  scene.traverse(obj=>{if(obj.isMesh){obj.geometry.dispose();obj.material.dispose()}});
  for(const tex of maps){tex.dispose();tex.image?.close?.()}
 };
 if(!alive()){dispose();return}
 parent.add(pivot);
 return dispose;
}

// 沿台基周缘分层放脚，夯层压痕保持在同一位置。顶面的土色由梁脚向庭心过渡。
function foundation(width,depth){
 const positions=[],colors=[],x=width*.47,z=depth*.465;
 const corners=[[-x+.055,-z],[x-.055,-z],[x,-z+.055],[x,z-.055],
  [x-.055,z],[-x+.055,z],[-x,z-.055],[-x,-z+.055]];
 const edge=[];
 for(let j=0;j<corners.length;j++){
  const [a,b]=corners[j],[u,v]=corners[(j+1)%corners.length];
  const n=Math.ceil(Math.hypot(u-a,v-b)/.109);
  for(let i=0;i<n;i++)edge.push([a+(u-a)*i/n,b+(v-b)*i/n]);
 }
 function triangle(a,b,c){
  for(const [x,y,z,k] of [a,b,c]){
   positions.push(x,y,z);colors.push(k,k,k);
  }
 }
 let last;
 for(const [factor,y,light] of [[1.064,-.096,.44],[1.023,.008,.68],[1.019,.04,.73],
  [.992,.059,.93],[.851,.06,.71],[.42,.06,.95]]){
  const ring=edge.map(([u,v],i)=>{
   const warp=factor*(1+.009*sin(i*37)+.005*cos(i*18+y*71));
   return [u*warp,y+.0029*cos(i*1.9+35*y),v*warp,light+.095*sin(17*i+y*78)];
  });
  if(last)for(let i=0;i<edge.length;i++){
   const j=(i+1)%ring.length;
   triangle(last[i],ring[i],last[j]);triangle(last[j],ring[i],ring[j]);
  }
  last=ring;
 }
 for(let i=0;i<edge.length;i++)triangle(last[i],[0,.061,0,1],last[(i+1)%edge.length]);
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geo.computeVertexNormals();
 return geo;
}

// 同批次实例共用几何和材质，柱从脚部立起，梁从上方放下，苫草沿屋面逐束铺开。
function siteParts(group,width,depth,height,hall){
 const parts=[],pose=new T.Object3D(),axis=new T.Vector3(),q=new T.Quaternion();
 const x=width*.423,z=depth*.41,base=.072,top=height*.67;
 const add=(a,b,r,color,start,span,frame=false,lift=0)=>{
  const p=new T.Vector3(...a),v=new T.Vector3(...b).sub(p),length=v.length();
  parts.push({p,v,length,rotation:q.setFromUnitVectors(up,axis.copy(v).normalize()).clone(),
   r,color:new T.Color(color),start,span,frame,lift});
 };
 const beam=(a,b,r,start,frame=true)=>add(a,b,r,wood,start,.14,frame,.17);
 // 基座沿四周由木板围护，幢幢木柱依次直立。
 for(const sign of [-1,1]){
  add([-x,base*.68,sign*z],[x,base*.68,sign*z],.039,0x855837,.035,.12);
  add([sign*x,.04,-z],[sign*x,.04,z],.037,0x95603a,.075,.12);
  for(let i=0;i<4;i++){
   const px=(i/1.5-1)*x;
   add([px,base,sign*z],[px,top,sign*z],.033,wood,.15+i*.035+.025*sign,.18,true);
   for(const h of [base+.009,top-.096]){
    add([px,h,sign*z],[px,h+.024,sign*z],.038,0xc39256,.35+i*.025,.047,true);
   }
  }
  beam([-x-.07,top,sign*z],[x+.07,top,sign*z],.038,.36+sign*.035);
 }
 for(let i=-3;i<=3;i++){
  const px=x*i/3;
  for(const sign of [-1,1]){
   beam([px,height,0],[px,top-.024,sign*(z+.07)],.022,.47+i*.022);
  }
 }
 beam([-x-.1,height,0],[x+.1,height,0],.036,.44);
 // 门两侧逐道插入墙板，留出正面开口。
 for(let i=0;i<27;i++){
  const px=x*(i-13)/13;
  for(const sign of [-1,1]){
   if(sign===1&&Math.abs(px)<width*.15)continue;
   add([px,base,sign*(z-.05)],[px,top-.04,sign*(z-.05)],x/23,
    i%3?0xc18b58:0xb27e4f,.49+.006*i,.125);
  }
 }
 // 屋脊和茅草下沿间有不规则飘檐。多层干草形成锯齿状自然边缘。
 const count=hall?74:42;
 for(let i=0;i<count;i++){
  const px=width*(i/(count-1)-.5);
  for(const sign of [-1,1]){
   const jitter=sin(738*i+sign);
   const time=.66+(i/count)*.235+sign*.018;
   add([px,height+.032+jitter*.009,0],[px+.012*jitter,top-.036+jitter*.018,sign*(depth*.52+jitter*.018)],
    width/count*.87,[0xb07e40,0xd8ae66,0xd2a359,0xc8944e,0xe0b270][i%5],time,.081);
  }
 }
 add([-width*.523,height+.046,0],[width*.523,height+.046,0],.041,0x8f5325,.9,.093,false,.11);
 const material=craftMaterial({instanced:true});
 const mesh=new T.InstancedMesh(new T.CylinderGeometry(.91,1,1,7),material,parts.length);
 mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
 mesh.name='营建 · 束柱上梁与苫草';group.add(mesh);
 const baseMesh=new T.Mesh(foundation(width,depth),craftMaterial({color:earth}));
 baseMesh.receiveShadow=true;
 group.add(baseMesh);
 return (n,ready)=>{
  baseMesh.scale.y=.45+.55*ease(n,0,.21);
  baseMesh.position.y=-.041+.053*ease(n,0,.21);
  let j=0;
  for(const part of parts){
   if(n<=part.start||ready&&part.frame)continue;
   const {p,v,r,rotation,length,lift}=part,t=ease(n,part.start,part.start+part.span);
   pose.position.copy(p).addScaledVector(v,lift?.5:t*.5);
   pose.position.y+=lift*(1-t);
   pose.scale.set(r,length*(lift?1:t),r);
   pose.quaternion.copy(rotation);pose.updateMatrix();
   mesh.setMatrixAt(j,pose.matrix);mesh.setColorAt(j++,part.color);
  }
  mesh.count=j;
  mesh.instanceMatrix.needsUpdate=true;
  if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
 };
}

function dust(group){
 const mat=new T.MeshBasicMaterial({color:0xe5be86,transparent:true,opacity:.34,depthWrite:false});
 // 每团扬尘沿镜头视平面扩散，淡出时不留下硬边或相交的多面体。
 mat.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 puff;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   vec4 mvPosition=modelViewMatrix*instanceMatrix[3];
   mvPosition.xy+=position.xy*instanceMatrix[0].x;
   puff=position.xy;
   gl_Position=projectionMatrix*mvPosition;
  `);
  shader.fragmentShader='varying vec2 puff;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   diffuseColor.a*=1.-smoothstep(.0,1.,dot(puff,puff));
  `);
 };
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(2,2),mat,32);
 const pose=new T.Object3D();
 mesh.name='营建 · 夯击浮尘';mesh.frustumCulled=false;
 group.add(mesh);
 return progress=>{
  let n=0;
  for(let i=0;i<32;i++){
   const east=i%2,phase=(progress*(east?4.4:3.6)+(east?.48:0)+.22-i%5*.024)%1;
   if(phase<0||phase>.42||progress<.16||progress>.93)continue;
   const t=phase/.42,r=.045+.165*t,angle=i*2.4;
   pose.position.set((east?.94:-.95)+cos(angle)*r,.043+t*(.14+.08*sin(i)),(east?.28:.51)+sin(angle)*r);
   pose.scale.setScalar(.056*sin(PI*t));
   pose.updateMatrix();mesh.setMatrixAt(n++,pose.matrix);
  }
  mesh.count=n;mesh.instanceMatrix.needsUpdate=true;
 };
}

export function createConstruction(region,land){
 const root=new T.Group();
 root.name='河畔聚点 · 夯土地基';root.visible=false;region.add(root);
 const lots=[land.hub,...land.homes].map(({x,z},i)=>{
  const g=new T.Group(),w=[1.8,1.03,1.31,1.03][i];
  g.position.set(x,land.ground(x,z),z);
  g.scale.setScalar(buildingScale);
  g.rotation.y=[.045,-.29,.16,.31][i];root.add(g);
  return {g,update:siteParts(g,w,i?w*.73:1.33,i?w*.62:1.18,!i)};
 });
 const hall=lots[0].g,builders=createBuilders(hall),puffs=dust(hall);
 const cut=new T.Plane(new T.Vector3(0,-1,0),hall.position.y);
 let alive=true,release;
 if(typeof window!=='undefined'&&document.documentElement.dataset.models){
  timber(hall,cut,()=>alive).then(dispose=>{if(!alive)dispose?.();else release=dispose})
   .catch(()=>console.warn('营建木架未载入，使用逐根搭建的木构架'));
 }
 function dispose(){
  alive=false;release?.();release=null;
 }
 function update(state){
  const n=state.foundation;
  root.visible=!!state.building&&n>0&&!state.founded;
  if(state.founded&&alive)dispose();
  if(!root.visible)return;
  // 裁切平面使用世界坐标，须与局部木架一起缩放。
  cut.constant=hall.position.y+buildingScale*(.046+1.18*ease(n,.125,.635));
  for(const [i,lot] of lots.entries()){
   const delay=[0,.095,.035,.16][i];
   lot.g.visible=n>delay;
   if(lot.g.visible)lot.update((n-delay)/(1-delay),i===0&&!!release);
  }
  builders(n,state.time);puffs(n);
 }
 return {update,dispose};
}
