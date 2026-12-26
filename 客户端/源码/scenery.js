import {finishSurface} from './surfaces.js';
import {thatchRoof} from './homeland-thatch.js';
import {readModel} from './assets.js';
import {canopyDetail} from './canopy.js';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

// 网页近景使用 Tripo 和 Meshy 模型，远处共用程序林带和院舍。
const sizes={clanwatch:3,loamhome:8,clayforge:4,cordwood:8,griststone:6,millettray:6,
 fishcreel:3,hempstack:5,plankbench:5,driftroot:5,stoneledge:7,cliff:8,outcrop:8,bank:9,reed:9,oak:6,pine:8,willow:4,millet:7,canoe:2,landing:1,cottage:8,tower:2,kiln:2,granary:2,council:1,
 farmstead:4,weavery:3,watchhut:1,waterwillow:4,elm:5,ridgepine:6,vitex:7,wildaster:10,foxtail:12,
 songwall:18,wananridge:18,mangbluff:16,logboat:2,limestone:5,sandbank:5,rivershingle:12,reedbed:9,riversedge:10,hackberry:5,wildpear:4,mountainpine:5,
 reedhouse:8,logcamp:3,rockcamp:3,granaryhut:4,lodge:6,milletsheaf:8,sluice:6,jarstack:6,fieldgrain:10,
 milletbin:6,kilnjars:8,ashlar:5,stonehoist:5,splitstump:5,
 xiawell:3,weaverack:3,dryingrack:3,awning:3,hearth:5,harvestpair:6,
 logpile:5,quarrystone:5,ochrebank:4,jadeboulder:4,malachite:4,
 riveriris:6,goldrush:7,shadefern:8,sunrock:9,willowbank:4};
const fittings=['milletbin','kilnjars','ashlar','stonehoist','splitstump'];
const buildings=new Set([...fittings,'clanwatch','loamhome','clayforge','awning','logpile','quarrystone','ochrebank','jadeboulder','malachite','council','tower','cottage','kiln','granary','farmstead','weavery','watchhut','reedhouse','logcamp','rockcamp','granaryhut','lodge']);
const woodland=new Set(['willowbank','waterwillow','elm','ridgepine','hackberry','wildpear','mountainpine']);
const meadow=new Set(['riveriris','goldrush','shadefern','vitex','wildaster','foxtail','reedbed','riversedge','fieldgrain']);
const crags=new Set(['sunrock','songwall','wananridge','mangbluff']);
const small=new Set([...fittings,'hempstack','plankbench','driftroot','stoneledge','cordwood','fishcreel','griststone','millettray','xiawell','weaverack','dryingrack','hearth','harvestpair','milletsheaf','sluice','jarstack','rivershingle','fieldgrain']);
const trees=new Set(['riveriris','goldrush','shadefern','oak','pine','willow','reed','millet','reedbed','riversedge','fieldgrain',...woodland]);
const variants={willow:'waterwillow',oak:'elm',pine:'ridgepine'};
const wind={value:0};
// 以树脚为固定端，叶尖随风轻摆。阴影与水上倒影共用同一形变。
function groveWind(shader){
 shader.uniforms.breeze=wind;
 shader.vertexShader='uniform float breeze; attribute vec3 branch;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  vec3 anchor=instanceMatrix[3].xyz;
  float phase=dot(anchor.xz,vec2(1.46,.74))+breeze*1.67;
  float tip=smoothstep(.15,1.,branch.y);
  float flutter=dot(branch,vec3(6.,8.,3.))+breeze*3.24;
  transformed.x+=branch.z*(.013*tip*sin(phase)+.005*sin(flutter));
  transformed.z+=branch.z*.006*tip*cos(phase+.31*flutter);
 `);
}
const windDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
windDepth.onBeforeCompile=groveWind;
const dock=new Set(['canoe','landing','logboat']);
const cache=new Map();
const loader=new GLTFLoader();
// 每次移动视角都按当前画面重排。已经开始的下载保留，尚未开始的旧视野草木让位给山体与建筑。
// 屋檐与工场在极致档保留更高的纹理层级，细草和小陶罐按投影大小限幅。
const focusModels=new Set(['council','reedhouse','loamhome','lodge','farmstead','clanwatch','logcamp','rockcamp']);
const workshop=new Set(['stonehoist','ashlar','splitstump','logpile','quarrystone','plankbench','clayforge','hempstack','sluice','milletbin','logboat','cordwood','griststone','fishcreel','millettray','driftroot','stoneledge']);
export function textureLimit(id,res){
 if(res>=4096&&focusModels.has(id))return 4096;
 if(res>=4096&&workshop.has(id))return 2048;
 return Math.min(res,meadow.has(id)||small.has(id)?1024:2048);
}

const queue=[];
let active=0;
function pump(){
 while(active<3&&queue.length){
  const entry=queue.shift();
  if(!entry.load)continue;
  active++;
  const run=entry.load;
  entry.load=null;
  run().finally(()=>{active--;pump()});
 }
}
function release(asset){
 if(!asset)return;
 for(const m of asset.parts){m.geometry.dispose();m.material.dispose()}
 for(const t of asset.maps){t.dispose();t.image?.close?.()}
}
async function load(id,res){
 const file=id+'.glb';
 const buf=await readModel(file);
 const {scene}=await loader.parseAsync(buf,'');
 const bounds=new T.Box3().setFromObject(scene,true);
 const size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
 const scale=1/(trees.has(id)?size.y:Math.max(size.x,size.z));
 // 倒伏时绕树根旋转，避免偏冠乔木的树干在地面上滑动。
 const pivot={willowbank:[-.007,.04],hackberry:[-.045,-.002],mountainpine:[0,.056],wildpear:[.015,-.069]}[id];
 if(pivot){center.x+=pivot[0]*size.y;center.z+=pivot[1]*size.y}
 const origin=new T.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z);
 // 各模型的正面与原点不同，统一将门、台阶和塔梯转向院门。
 const front={clanwatch:-Math.PI/2,clayforge:-Math.PI/2,loamhome:-Math.PI/2,plankbench:-Math.PI/2,cordwood:-Math.PI/2,stoneledge:-Math.PI/2,mangbluff:-Math.PI/2,reedhouse:-Math.PI/2,lodge:-Math.PI/2,granaryhut:-Math.PI/2,logcamp:-Math.PI/2,rockcamp:-Math.PI/2,sluice:-Math.PI/2,
  farmstead:Math.PI,weavery:Math.PI,watchhut:-Math.PI/2};
 const frame=new T.Matrix4().makeRotationY(front[id]??((dock.has(id)||id==='rivershingle')&&size.z>size.x?Math.PI/2:0));
 frame.scale(new T.Vector3(scale,scale*(id==='cliff'?1.15:1),scale));frame.multiply(origin);
 const parts=[],maps=new Set();
 scene.traverse(node=>{
  if(!node.isMesh)return;
  const {geometry,material}=node;
  for(const v of Object.values(material))if(v?.isTexture)maps.add(v);
  const local=frame.clone().multiply(node.matrixWorld);
  if(crags.has(id)){
   // 让原件外缘沉入坡地，消除扫描模型的直角底座，保留中部岩层的纹理。
   const pos=geometry.attributes.position,pt=new T.Vector3(),undo=local.clone().invert();
   for(let i=0;i<pos.count;i++){
    pt.fromBufferAttribute(pos,i).applyMatrix4(local);
    const d=Math.hypot(pt.x,pt.z);
    const rim=T.MathUtils.smoothstep(d,.24,.58);
    if(id==='mangbluff'){
     // 黄土塬的有效坡面位于原件背侧。把塬顶移到锚点，背坡与侧壁向地下收口。
     const end=T.MathUtils.smoothstep(Math.abs(pt.x),.26,.52);
     const back=T.MathUtils.smoothstep(-pt.z,.412,.497);
     pt.y-=.54*end+.79*back+.54*T.MathUtils.smoothstep(pt.z,.04,.48);
     pt.z=.66*(pt.z+.337)+.069*Math.sin(pt.x*9);
     pt.x*=1-.055*Math.cos(pt.z*16.);
    }else{
     pt.y-=rim*(id==='songwall'?.15:.42);
     if(id==='wananridge')pt.y-=.83*T.MathUtils.smoothstep(-pt.z,.267,.333);
     pt.z+=.045*Math.sin(10*pt.x+3*pt.y);
    }
    pt.applyMatrix4(undo);
    pos.setXYZ(i,pt.x,pt.y,pt.z);
   }
   geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
   material.metalness=0;material.roughness=1;
   if(id==='sunrock')material.color.multiply(new T.Color(.68,.64,.57));
   else if(id==='mangbluff')material.color.multiply(new T.Color(.75,.94,1.26));
   else material.color.multiplyScalar(1.04);
  }
  if(woodland.has(id)||meadow.has(id)){
   const pos=geometry.attributes.position,weight=new Float32Array(pos.count*3);
   const pt=new T.Vector3(),worldScale=new T.Vector3().setFromMatrixScale(local);
   for(let i=0;i<pos.count;i++){
    pt.fromBufferAttribute(pos,i).applyMatrix4(local);
    weight[3*i]=pt.x+pt.z;weight[3*i+1]=pt.y;
    weight[3*i+2]=Math.min(1,pt.y*pt.y+Math.hypot(pt.x,pt.z)*.6)/worldScale.x;
   }
   geometry.setAttribute('branch',new T.BufferAttribute(weight,3));
   material.onBeforeCompile=groveWind;
   if(id==='ridgepine'||id==='mountainpine'){
    // 校正原模型过红的松皮和偏青蓝的松针，保留底色明暗及法线细节。
    material.onBeforeCompile=shader=>{
     groveWind(shader);
     shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 albedo=diffuseColor.rgb;
      float bark=smoothstep(.004,.035,albedo.r-albedo.g);
      float tone=dot(albedo,vec3(.32,.53,.15));
      vec3 twig=vec3(1.35,.77,.47)*(tone+.018);
      vec3 needle=mix(vec3(.26,.62,.43),vec3(.65,.78,.39),smoothstep(.03,.29,tone))*tone;
      diffuseColor.rgb=mix(needle,twig,bark);
     `);
    };
   }
   if(id==='waterwillow'||id==='willowbank'){
    material.onBeforeCompile=shader=>{
     groveWind(shader);
     shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 leaf=diffuseColor.rgb;
      float verdant=smoothstep(-.026,.012,leaf.g-leaf.r);
      diffuseColor.rgb=mix(leaf,leaf*vec3(.91,1.13,.66)+vec3(.006,.014,.001),verdant);
     `);
    };
   }
   const detail=woodland.has(id)&&canopyDetail(id,geometry,material,local,groveWind);
   if(detail)parts.push(detail);
  }
  if(buildings.has(id)||woodland.has(id)||meadow.has(id)){
   material.metalness=0;
  }
  if(id==='loamhome'||id==='clanwatch'||id==='farmstead'||id==='watchhut'||id==='weavery'){
   material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec3 straw=diffuseColor.rgb;
     float dry=smoothstep(.064,.34,straw.r-straw.b)*smoothstep(.032,.18,straw.g);
     diffuseColor.rgb=mix(straw,.71*straw+vec3(.012,.024,.043),dry);
    `);
   };
  }
  if(id==='council'&&res>=2048){
   const mat=thatchRoof(geometry,local);
   if(mat)parts.push(mat);
  }
  finishSurface(material,id,geometry);
  parts.push({geometry,material,frame:local});
 });
 // “极致”保留4K。普通视距限制小物件显存用量，场景切换时复用纹理。
 const images=new Map();
 for(const map of maps){
  const image=map.image;
  if(image.width>res){
   if(!images.has(image))images.set(image,await createImageBitmap(image,{
    resizeWidth:res,resizeHeight:Math.round(res*image.height/image.width),resizeQuality:'high',colorSpaceConversion:'none'
   }));
   map.image=images.get(image);
  }
  map.anisotropy=res>=4096?16:res>=2048?12:8;map.needsUpdate=true;
 }
 for(const img of images.keys())img.close?.();
 return {parts,maps};
}
function request(id,res){
 let entry=cache.get(id);
 if(entry?.res===res)return entry;
 release(entry?.asset);
 entry={res};cache.set(id,entry);
 entry.load=async()=>{
  if(cache.get(id)!==entry)return;
  try{
   const asset=await load(id,res);
   if(cache.get(id)===entry)entry.asset=asset;
   else release(asset);
  }
  catch{entry.failed=true;console.warn('地貌模型载入失败，保留远景细节',id)}
 };
 return entry;
}

export function createScenery(scene){
 const web=!!document.documentElement.dataset.models;
 const batches=new Map();
 const matrix=new T.Matrix4(),rot=new T.Quaternion(),v=new T.Vector3(),s=new T.Vector3(),tmp=new T.Matrix4();
 const up=new T.Vector3(0,1,0),color=new T.Color();
 let last='',missing=false,visible,ordered,loading=0;
 const animated=[];
 function clear(batch){for(const mesh of batch.meshes){mesh.removeFromParent();mesh.dispose()}}
 function render(id,points,time){
  const batch=batches.get(id);
  if(!batch)return;
  const {asset,meshes}=batch;
  for(const mesh of meshes){mesh.count=points.length;mesh.visible=points.length>0}
  for(const p of points)if(buildings.has(id))p.modelReady=true;
  points.forEach(({x,y,z,angle,r,value,stretch=1,breadth=1,fall},i)=>{
   const bob=id==='canoe'||id==='logboat'?.004*Math.sin(time*1.75+i):0;
   matrix.compose(v.set(x,y+bob,z),rot.setFromAxisAngle(up,angle),s.set(r,r*stretch,r*breadth));
   if(fall)matrix.setPosition(0,0,0).premultiply(fall).setPosition(v);
   color.setRGB(value,value,value);
   for(const [j,mesh] of meshes.entries()){
    mesh.setMatrixAt(i,tmp.multiplyMatrices(matrix,asset.parts[j].frame));mesh.setColorAt(i,color);
   }
  });
  for(const m of meshes){
   m.instanceMatrix.needsUpdate=true;
   if(m.instanceColor)m.instanceColor.needsUpdate=true;
  }
 }
 return {
  get loading(){return loading},
  invalidate(){last=''},
  update(patches,cx,cz,w,h,time,aniso){
   wind.value=time;
   const res=aniso>=16?4096:aniso>=8?2048:1024;
   const key=[res,cx,cz,w,h].join('-');
   if(key!==last){
    if(visible)for(const id of buildings)for(const p of visible[id]||[])p.modelReady=false;
    last=key;visible={};missing=true;animated.length=0;
    for(const group of patches.values())for(const p of group.userData.objects){
     if(p.felled||p.cleared||p.webOnly&&!web)continue;
     if(Math.abs(p.x-cx)>w*.5+p.r||Math.abs(p.z-cz)>h*.5+p.r+.8)continue;
     const id=web?(p.variant||variants[p.id]||p.id):p.id;
     if(meadow.has(id)&&(!web||w>22))continue;
     if(w>31&&!dock.has(id)&&!buildings.has(id)&&!crags.has(id))continue;
     if(w>18&&(id==='millet'||small.has(id)))continue;
     (visible[id]??=[]).push(p);
    }
    const priority=p=>Math.hypot(cx-p.x,cz-p.z)/p.r;
    ordered=Object.entries(visible);
    for(const [id,points] of ordered){
     points.sort((a,b)=>priority(a)-priority(b));
     points.length=Math.min(points.length,Math.ceil(sizes[id]*(aniso<=2&&!buildings.has(id)?.45:1)));
     if(id==='canoe'||id==='logboat'||points.some(p=>p.fall))animated.push(id);
    }
    const rank=([id,points])=>crags.has(id)?-3:buildings.has(id)?-2:dock.has(id)?-1:
     priority(points[0])*(woodland.has(id)?.54:1);
    ordered.sort((a,b)=>rank(a)-rank(b));
    for(const id of batches.keys())if(!visible[id])render(id,[],time);
   }
   if(missing){
    missing=false;loading=0;queue.length=0;
    for(const [id,points] of ordered){
     const current=batches.get(id);
     const entry=request(id,textureLimit(id,res));
     if(current&&entry!==current.entry){clear(current);batches.delete(id)}
     if(entry.load)queue.push(entry);
     const asset=entry.asset;
     if(!asset){if(!entry.failed){missing=true;loading++}continue}
     if(!batches.has(id)){
      const meshes=asset.parts.map(({geometry,material,detail})=>{
       const m=new T.InstancedMesh(geometry,material,sizes[id]);
       if((woodland.has(id)||meadow.has(id))&&!detail)m.customDepthMaterial=windDepth;
       m.name='河谷 · '+id;m.castShadow=!detail;m.receiveShadow=true;m.frustumCulled=false;
       scene.add(m);return m;
      });
      batches.set(id,{meshes,asset,entry});
     }
     render(id,points,time);
    }
    pump();
   }else for(const id of animated)render(id,visible[id],time);
  },
  dispose(){for(const batch of batches.values())clear(batch)}
 };
}
