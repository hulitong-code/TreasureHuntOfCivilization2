import {readModel} from './assets.js';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

// 近处使用 Meshy 原网格。远景保留分区内的林带、芦苇、田垄和碎岩。
const sizes={cliff:8,outcrop:8,bank:9,reed:9,oak:6,pine:8,willow:4,millet:7,canoe:2,landing:1,cottage:8,tower:2,kiln:2,granary:2,council:1};
const buildings=new Set(['council','tower','cottage','kiln','granary']);
const trees=new Set(['oak','pine','willow','reed','millet']);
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
 const frame=new T.Matrix4().makeRotationY(dock.has(id)&&size.z>size.x?Math.PI/2:0);
 frame.scale(new T.Vector3(scale,scale*(id==='cliff'?1.15:1),scale));frame.multiply(origin);
 const parts=[],maps=new Set();
 scene.traverse(node=>{
  if(!node.isMesh)return;
  const {geometry,material}=node;
  for(const v of Object.values(material))if(v?.isTexture)maps.add(v);
  parts.push({geometry,material,frame:frame.clone().multiply(node.matrixWorld)});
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
  catch{console.warn('地貌模型载入失败，保留远景细节',id)}
 });
 pump();
 return entry;
}

export function createScenery(scene){
 const batches=new Map();
 const matrix=new T.Matrix4(),rot=new T.Quaternion(),v=new T.Vector3(),s=new T.Vector3(),tmp=new T.Matrix4();
 const up=new T.Vector3(0,1,0),color=new T.Color();
 let last='',missing=false,visible,ordered;
 function clear(batch){for(const mesh of batch.meshes){mesh.removeFromParent();mesh.dispose()}}
 function render(id,points,time){
  const batch=batches.get(id);
  if(!batch)return;
  const {asset,meshes}=batch;
  for(const mesh of meshes){mesh.count=points.length;mesh.visible=points.length>0}
  for(const p of points)if(buildings.has(id))p.modelReady=true;
  points.forEach(({x,y,z,angle,r,value,stretch=1},i)=>{
   const bob=id==='canoe'?.004*Math.sin(time*1.75+i):0;
   matrix.compose(v.set(x,y+bob,z),rot.setFromAxisAngle(up,angle),s.set(r,r*stretch,r));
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
  invalidate(){last=''},
  update(patches,cx,cz,w,h,time,aniso){
   const res=document.documentElement.dataset.models==='4k'||aniso>=16?4096:aniso>=8?2048:1024;
   const key=[res,cx,cz,w,h].join('-');
   if(key!==last){
    if(visible)for(const id of buildings)for(const p of visible[id]||[])p.modelReady=false;
    last=key;visible={};missing=true;
    for(const group of patches.values())for(const p of group.userData.objects){
     if(w>31&&!dock.has(p.id)&&!buildings.has(p.id))continue;
     if(w>18&&p.id==='millet')continue;
     if(Math.abs(p.x-cx)>w*.5+p.r||Math.abs(p.z-cz)>h*.5+p.r+.8)continue;
     (visible[p.id]??=[]).push(p);
    }
    const priority=p=>Math.hypot(cx-p.x,cz-p.z)/p.r;
    ordered=Object.entries(visible);
    for(const [id,points] of ordered){
     points.sort((a,b)=>priority(a)-priority(b));
     points.length=Math.min(points.length,Math.ceil(sizes[id]*(aniso<=2&&!buildings.has(id)?.45:1)));
    }
    const rank=([id,points])=>dock.has(id)?-1:priority(points[0]);
    ordered.sort((a,b)=>rank(a)-rank(b));
    for(const id of batches.keys())if(!visible[id])render(id,[],time);
   }
   if(missing){
    missing=false;
    for(const [id,points] of ordered){
     const current=batches.get(id);
     const entry=request(id,res);
     if(current&&entry!==current.entry){clear(current);batches.delete(id)}
     const asset=entry.asset;
     if(!asset){missing=true;continue}
     if(!batches.has(id)){
      const meshes=asset.parts.map(({geometry,material})=>{
       const m=new T.InstancedMesh(geometry,material,sizes[id]);
       m.name='河谷 · '+id;m.castShadow=m.receiveShadow=true;m.frustumCulled=false;
       scene.add(m);return m;
      });
      batches.set(id,{meshes,asset,entry});
     }
     render(id,points,time);
    }
   }else if(visible.canoe)render('canoe',visible.canoe,time);
  },
  dispose(){for(const batch of batches.values())clear(batch)}
 };
}
