import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {nearestUnit,fitCompany} from '../源码/homeland-scale.js';
import {surfaceType,finishSurface} from '../源码/surfaces.js';

const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');

test('可操作队伍保留原尺寸，近景脚下采样点跟随队形',()=>{
 const root=new T.Group(),near=new T.Group();
 root.name='河卫';near.name='河卫 · 近景';
 root.add(near);
 root.position.set(2,.5,3);
 let point;
 root.userData.walk=(t,moving,w,ground)=>ground(3,5);
 fitCompany(root);
 root.userData.walk(0,false,9,(x,z)=>{point=[x,z];return 0});
 assert.equal(root.scale.x,1.28);
 assert.ok(Math.hypot(point[0]-3.28,point[1]-5.56)<1e-8);
 near.visible=false;root.userData.walk(0,false,45,()=>.5);
 assert.equal(root.scale.x,1.78);
});

test('重叠队伍选近处，完全重合可逐支点选，点名牌不切队',()=>{
 const unit=(id,x,chosen)=>({
  dataset:{map:String(id)},classList:{contains:c=>c==='camp-resident'},
  getAttribute:()=>String(chosen),getBoundingClientRect:()=>({left:x,top:0,width:40,height:48})
 });
 const a=unit(6,0,true),b=unit(7,10,false),c=unit(8,0,false);
 const point={x:29,y:24};
 assert.equal(nearestUnit(a,point,[a,b]),b);
 assert.equal(nearestUnit(a,point,[a,c]),c);
 assert.equal(nearestUnit(a,point,[a]),a);
 assert.equal(nearestUnit(a,point,[]),a);
});

test('不同材质共享各自的微表面图，不破坏原来的树梢和衣料着色程序',()=>{
 const shared=new Map();
 for(const [id,type] of Object.entries({ashlar:'rock',quarrystone:'rock',stonehoist:'reed',
  splitstump:'reed',milletbin:'reed',kilnjars:'clay',willowbank:'leaf',farmer:'linen',swaddle:'linen'})){
  assert.equal(surfaceType(id),type);
  const m=new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture()});
  m.onBeforeCompile=s=>{s.vertexShader+='\n//wind'};
  finishSurface(m,id);
  const scale=m.normalScale.x;
  finishSurface(m,id);
  assert.equal(m.normalScale.x,scale);
  const shader={...T.ShaderLib.standard,uniforms:{}};
  m.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/wind/);
  assert.match(shader.fragmentShader,/wmRelief/);
  const tex=shader.uniforms.wmSurface.value;
  assert.ok(tex.generateMipmaps&&tex.isDataTexture);
  if(shared.has(type))assert.equal(tex,shared.get(type));
  shared.set(type,tex);
 }
 assert.equal(new Set(shared.values()).size,5);
});
