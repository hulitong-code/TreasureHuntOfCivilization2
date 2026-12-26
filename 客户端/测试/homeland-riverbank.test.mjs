import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildCountryside} from '../源码/homeland-landscape.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createRiver} from '../源码/river.js';
import {packedEarth,shingleMap,terrainSurface} from '../源码/earth.js';

const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');

// 在 Node 中跳过 JPEG 下载。地表着色器、流向和网格均使用运行时的实现。
function withGround(fn){
 const original=globalThis.document;
 try{
  globalThis.document={documentElement:{dataset:{}},createElementNS:()=>({addEventListener(){}})};
  return fn();
 }finally{
  if(original)globalThis.document=original;
  else delete globalThis.document;
 }
}

test('两岸、河床及夯土路复用可平铺的砾石法线与石色，不随地块重复分配',()=>{
 const tex=shingleMap();
 assert.equal(tex.wrapS,T.RepeatWrapping);
 assert.equal(tex.wrapT,T.RepeatWrapping);
 assert.ok(tex.generateMipmaps);
 const {data}=tex.image;
 let stones=0;
 for(let i=3;i<data.length;i+=4)if(data[i]>128)stones++;
 assert.ok(stones>0&&stones<data.length/4);
 withGround(()=>{
  for(const material of [packedEarth(),terrainSurface(false),terrainSurface(true)]){
   const shader={...T.ShaderLib.standard,uniforms:{}};
   material.onBeforeCompile(shader);
   assert.equal(shader.uniforms.shingle.value,tex);
  }
  assert.equal(createRiver().uniforms.shingle.value,tex);
 });
});

test('同一河段的相邻地块在交界处共享地表法线、河床高度和水流向量',()=>{
 const group=new T.Group(),land=generateHomeland('1DFNIHI');
 group.userData.objects=[];
 const country=withGround(()=>buildCountryside(group,land,createRiver(),{grow(){}}));
 country.update({x:3.5,z:0,w:1,h:1});
 const shore=new Map(),flow=new Map();
 let joined=0;
 for(const id of ['0_-8','0_0']){
  const tile=country.patches.get(id),water=tile.userData.water.geometry;
  const {position,normal}=tile.children[0].geometry.attributes;
  for(let i=0;i<position.count;i++)if(position.getZ(i)===0){
   const x=position.getX(i),n=[normal.getX(i),normal.getY(i),normal.getZ(i)];
   if(shore.has(x))assert.deepEqual(n,shore.get(x));
   else shore.set(x,n);
  }
  const a=water.attributes,coords=new Set();
  assert.ok(water.index.count>a.position.count);
  for(let i=0;i<a.position.count;i++){
   const x=a.position.getX(i),z=a.position.getZ(i);
   coords.add(x+','+z);
   if(z!==0)continue;
   const v=[a.bed.getX(i),a.flow.getX(i),a.flow.getY(i)];
   if(flow.has(x)){
    assert.deepEqual(v,flow.get(x));joined++;
   }else flow.set(x,v);
  }
  assert.equal(coords.size,a.position.count);
 }
 assert.ok(joined>10);
});
