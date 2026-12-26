import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createFarm} from '../源码/homeland-farm.js';

const {Scene,ShaderLib}=createRequire(new URL('../源码/package.json',import.meta.url))('three');

test('田块共用叶脉材质和投影，缩放时保持同一阵风，退场释放阴影材质',()=>{
 const scene=new Scene(),farm=createFarm(scene,()=>.2);
 const state={time:3,plots:[0,1.2].map(x=>({x,z:0,w:1.1,d:.8})),fields:[1,1]};
 const update=w=>farm.update(state,{x:0,z:0,w,h:w});
 update(5);
 const [a,b]=scene.getObjectByName('河畔田垄').children.map(g=>g.getObjectByName('禾苗'));
 const depth=a.customDepthMaterial;
 assert.equal(a.material,b.material);
 assert.equal(depth,b.customDepthMaterial);
 const {position,vein}=a.geometry.attributes;
 assert.equal(position.count,vein.count);
 assert.equal(vein.normalized,true);
 assert.ok(vein.array.includes(0)&&vein.array.includes(-96)&&vein.array.includes(96));
 const shader={...ShaderLib.standard,uniforms:{}},shadow={...ShaderLib.depth,uniforms:{}};
 a.material.onBeforeCompile(shader);
 depth.onBeforeCompile(shadow);
 assert.equal(shader.uniforms.season,shadow.uniforms.season);
 assert.equal(shader.uniforms.season.value,3);
 for(const width of [12,23,6]){
  state.time+=1;update(width);
  const plant=scene.getObjectByName('禾苗');
  assert.equal(plant.customDepthMaterial,depth);
  assert.equal(plant.castShadow,width<16);
  assert.equal(shadow.uniforms.season.value,state.time);
 }
 let count=0;
 depth.addEventListener('dispose',()=>count++);
 farm.dispose();
 assert.equal(count,1);
});
