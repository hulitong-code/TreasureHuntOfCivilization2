import {readModel} from './assets.js';
import {canopyDetail} from './canopy.js';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

// 网页近景使用 Tripo 和 Meshy 模型，远处共用程序林带和院舍。
const sizes={cliff:8,outcrop:8,bank:9,reed:9,oak:6,pine:8,willow:4,millet:7,canoe:2,landing:1,cottage:8,tower:2,kiln:2,granary:2,council:1,
 farmstead:4,weavery:3,watchhut:1,waterwillow:4,elm:5,ridgepine:6,vitex:7,wildaster:10,foxtail:12};
const buildings=new Set(['council','tower','cottage','kiln','granary','farmstead','weavery','watchhut']);
const woodland=new Set(['waterwillow','elm','ridgepine']);
const meadow=new Set(['vitex','wildaster','foxtail']);
const trees=new Set(['oak','pine','willow','reed','millet',...woodland]);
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
const dock=new Set(['canoe','landing']);
const cache=new Map();
const loader=new GLTFLoader();
// 先展示码头，再加载分散在四周的地貌。限制并发，避免同时解码整片林地的贴图。
const queue=[];
let active=0;
function pump(){
 while(active<2&&queue.length){
  active++;
  queue.shift()().finally(()=>{active--;pump()});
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
 const origin=new T.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z);
 // 各模型的正面与原点不同，统一将门、台阶和塔梯转向院门。
 const front={farmstead:Math.PI,weavery:Math.PI,watchhut:-Math.PI/2};
 const frame=new T.Matrix4().makeRotationY(front[id]??(dock.has(id)&&size.z>size.x?Math.PI/2:0));
 frame.scale(new T.Vector3(scale,scale*(id==='cliff'?1.15:1),scale));frame.multiply(origin);
 const parts=[],maps=new Set();
 scene.traverse(node=>{
  if(!node.isMesh)return;
  const {geometry,material}=node;
  for(const v of Object.values(material))if(v?.isTexture)maps.add(v);
  const local=frame.clone().multiply(node.matrixWorld);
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
   if(id==='ridgepine'){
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
   if(id==='waterwillow'){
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
   if(material.normalMap)material.normalScale.multiplyScalar(1.16);
  }
  if(id==='farmstead'||id==='watchhut'||id==='weavery'){
   material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec3 straw=diffuseColor.rgb;
     float dry=smoothstep(.064,.34,straw.r-straw.b)*smoothstep(.032,.18,straw.g);
     diffuseColor.rgb=mix(straw,.71*straw+vec3(.012,.024,.043),dry);
    `);
   };
  }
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
  map.anisotropy=res>=2048?8:4;map.needsUpdate=true;
 }
 for(const img of images.keys())img.close?.();
 return {parts,maps};
}
function request(id,res){
 let entry=cache.get(id);
 if(entry?.res===res)return entry;
 const old=entry;
 entry={res};cache.set(id,entry);
 queue.push(async()=>{
  release(old?.asset);
  if(cache.get(id)!==entry)return;
  try{
   const asset=await load(id,res);
   if(cache.get(id)===entry)entry.asset=asset;
   else release(asset);
  }
  catch{entry.failed=true;console.warn('地貌模型载入失败，保留远景细节',id)}
 });
 pump();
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
  points.forEach(({x,y,z,angle,r,value,stretch=1,fall},i)=>{
   const bob=id==='canoe'?.004*Math.sin(time*1.75+i):0;
   matrix.compose(v.set(x,y+bob,z),rot.setFromAxisAngle(up,angle),s.set(r,r*stretch,r));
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
   const res=document.documentElement.dataset.models==='4k'||aniso>=16?4096:aniso>=8?2048:1024;
   const key=[res,cx,cz,w,h].join('-');
   if(key!==last){
    if(visible)for(const id of buildings)for(const p of visible[id]||[])p.modelReady=false;
    last=key;visible={};missing=true;animated.length=0;
    for(const group of patches.values())for(const p of group.userData.objects){
     if(p.felled||p.cleared)continue;
     if(meadow.has(p.id)&&(!web||w>22))continue;
     if(w>31&&!dock.has(p.id)&&!buildings.has(p.id))continue;
     if(w>18&&p.id==='millet')continue;
     if(Math.abs(p.x-cx)>w*.5+p.r||Math.abs(p.z-cz)>h*.5+p.r+.8)continue;
     const id=web?(p.variant||variants[p.id]||p.id):p.id;
     (visible[id]??=[]).push(p);
    }
    const priority=p=>Math.hypot(cx-p.x,cz-p.z)/p.r;
    ordered=Object.entries(visible);
    for(const [id,points] of ordered){
     points.sort((a,b)=>priority(a)-priority(b));
     points.length=Math.min(points.length,Math.ceil(sizes[id]*(aniso<=2&&!buildings.has(id)?.45:1)));
     if(id==='canoe'||points.some(p=>p.fall))animated.push(id);
    }
    const rank=([id,points])=>dock.has(id)?-.5:priority(points[0])*(buildings.has(id)||woodland.has(id)?.54:1);
    ordered.sort((a,b)=>rank(a)-rank(b));
    for(const id of batches.keys())if(!visible[id])render(id,[],time);
   }
   if(missing){
    missing=false;loading=0;
    for(const [id,points] of ordered){
     const current=batches.get(id);
     // 低矮草花只有几十个屏幕像素，近景用原网格，限制同时驻留的贴图尺寸。
     const entry=request(id,meadow.has(id)?Math.min(1024,res):res);
     if(current&&entry!==current.entry){clear(current);batches.delete(id)}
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
   }else for(const id of animated)render(id,visible[id],time);
  },
  dispose(){for(const batch of batches.values())clear(batch)}
 };
}
