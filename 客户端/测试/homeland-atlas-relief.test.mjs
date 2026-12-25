import test from 'node:test';
import assert from 'node:assert/strict';
import {paintRidges} from '../源码/homeland-atlas-relief.js';

function render(scale,heightAt){
 const width=109,height=109,n=width*height;
 const data=new Uint8ClampedArray(n*4),surface=new Float32Array(n);
 for(let k=0;k<n;k++){
  surface[k]=heightAt((k%width-54)/scale,(Math.floor(k/width)-54)/scale);
  data.set([118,118,81,255],4*k);
 }
 const before=surface.slice();
 paintRidges({data,width,height},surface,scale);
 assert.deepEqual(surface,before,'着色不改变高程和通行条件');
 return (x,z=0)=>{
  const k=(54+Math.round(z*scale))*width+54+Math.round(x*scale);
  return Array.from(data.subarray(k*4,k*4+4));
 };
}

test('全图及小地图在同一山脊迎光、背光，山顶显岩而河道和平原保留原色',()=>{
 const maps=[6,8/3].map(scale=>render(scale,x=>x< -8?-.32:.26+3.1*Math.max(0,1-Math.abs(x)/6)));
 for(const at of maps){
  assert.ok(at(-2)[0]>at(2)[0]+60);
  assert.ok(at(0)[2]>105);
  assert.deepEqual(at(-7),[118,118,81,255]);
  assert.deepEqual(at(-9),[118,118,81,255]);
 }
 for(const x of [-3,0,3])assert.ok(Math.abs(maps[0](x)[0]-maps[1](x)[0])<12);
});

test('西北侧有邻峰时谷地积阴，相反朝向不产生同样遮挡',()=>{
 const shade=side=>render(6,(x,z)=>Math.hypot(x-2.4*side,z-2.4*side)<.8?3.7:1.5)(0)[0];
 assert.ok(shade(-1)+15<shade(1));
});
