import * as T from 'three';
import {treeKey} from './homeland-trees.js';

const duration=.6;
const checked=new WeakMap();
const axis=new T.Vector3(),scale=new T.Vector3(),root=new T.Vector3(),pose=new T.Matrix4();

// 沿树根绕水平轴加速倒伏，触地后轻弹、收缩。两种林木使用相同的动作。
function tilt(matrix,{x,z},age){
 const t=Math.max(0,age/duration),a=x*23.7+z*17.4;
 const u=Math.min(1,t/.76),bounce=Math.max(0,(t-.76)/.24);
 const angle=1.39*u*(.16+.84*u)-.08*Math.sin(Math.PI*bounce);
 const size=Math.max(.001,1-T.MathUtils.smoothstep(t,.7,1));
 matrix.makeRotationAxis(axis.set(Math.cos(a),0,Math.sin(a)),angle).scale(scale.setScalar(size));
}

// 末尾的实例填补空位，保留原来的颜色、树位及正在倒伏的初始矩阵。逆序遍历时它已更新。
function removeTree(mesh,roots,i){
 const last=--mesh.count;
 if(i!==last){
  roots[i]=roots[last];
  mesh.instanceMatrix.copyAt(i,mesh.instanceMatrix,last);
  if(mesh.instanceColor){
   mesh.instanceColor.copyAt(i,mesh.instanceColor,last);
   mesh.instanceColor.needsUpdate=true;
  }
 }
 roots.pop();
}

// 每局的伐木记录只增不减。平时只比对每块地上次核对的数量，重建的地块自动补做清理。
export function animateFelling(patches,felled,time,nature){
 if(!felled?.size)return;
 let refresh=false;
 for(const tile of patches.values()){
  if(checked.get(tile)===felled.size)continue;
  let moving=false,clearShade=false;
  for(const mesh of tile.children){
   const roots=mesh.userData.treeRoots;
   if(!roots)continue;
   let dirty=false;
   for(let i=roots.length-1;i>=0;i--){
    const p=roots[i],start=felled.get(p.treeKey??=treeKey(p));
    if(start===undefined)continue;
    dirty=true;
    if(time>=start+duration){
     removeTree(mesh,roots,i);
     clearShade=true;
    }else{
     if(!p.standing)mesh.getMatrixAt(i,p.standing=new T.Matrix4());
     tilt(pose,p,time-start);
     pose.multiply(p.standing).setPosition(root.setFromMatrixPosition(p.standing));
     mesh.setMatrixAt(i,pose);
     moving=true;
    }
   }
   if(dirty)mesh.instanceMatrix.needsUpdate=true;
  }
  if(clearShade)tile.userData.refreshShade?.(felled);
  for(const p of tile.userData.objects){
   if(!p.treeKey||p.felled)continue;
   const start=felled.get(p.treeKey);
   if(start===undefined)continue;
   if(time>=start+duration){
    p.felled=true;p.fall=null;refresh=true;
   }else{
    if(!p.fall){p.fall=new T.Matrix4();refresh=true}
    tilt(p.fall,p,time-start);
    moving=true;
   }
  }
  if(!moving)checked.set(tile,felled.size);
 }
 // 模型只在倒伏开始和结束时重选可见批次，中间帧仅更新动画批次的矩阵。
 if(refresh)nature.invalidate();
}
