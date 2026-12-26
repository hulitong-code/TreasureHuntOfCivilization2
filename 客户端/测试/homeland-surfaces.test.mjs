import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {nearestUnit,fitCompany,unitScale} from '../源码/homeland-scale.js';
import {createActors} from '../源码/homeland-actors.js';
import {createResidents} from '../源码/homeland-residents.js';
import {surfaceType,finishSurface} from '../源码/surfaces.js';

const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');

test('可操作队伍远近均为原尺寸的六成，坡地采样和站位同步',()=>{
 assert.equal(unitScale,.60);
 const root=new T.Group(),near=new T.Group();
 root.name='河卫';near.name='河卫 · 近景';
 root.add(near);
 root.position.set(2,.5,3);
 let point,lift;
 root.userData.walk=(t,moving,w,ground)=>{lift=ground(3,5)-root.position.y};
 fitCompany(root);
 root.userData.walk(0,false,9,(x,z)=>{point=[x,z];return 0});
 assert.equal(root.scale.x,1.28*.60);
 assert.ok(Math.hypot(point[0]-2.768,point[1]-4.536)<1e-8);
 assert.ok(Math.abs(root.position.y+lift*root.scale.y)<1e-8);
 near.visible=false;root.userData.walk(0,false,45,()=>.5);
 assert.equal(root.scale.x,1.78*.60);
});

test('奠基者、临时工匠和七类可操作单位统一缩放，行军坐标保持世界单位',t=>{
 // 首帧使用程序模型，在异步载入完成前退出场景。
 globalThis.window={client:{model:()=>new ArrayBuffer(0)}};
 t.after(()=>{delete globalThis.window});
 const scene=new T.Group(),ground=(x,z)=>.3*x+.1*z;
 const actors=createActors(scene,ground,{x:2,z:3});
 try{
  actors.update(0,{x:1,z:2,yaw:0,moving:true},false,false);
  scene.updateMatrixWorld(true);
  const [founder,crew]=scene.children,[body,shadow]=founder.children;
  assert.equal(body.scale.x,.60);
  assert.equal(crew.scale.x,1.25*.60);
  assert.ok(Math.abs(new T.Box3().setFromObject(body).max.y-founder.position.y-.66)<.001);
  const p=shadow.geometry.attributes.position;
  assert.ok(Math.abs(p.getX(1)-.29*.60)<1e-6);
  for(let i=0;i<p.count;i++){
   assert.ok(Math.abs(p.getY(i)-ground(p.getX(i),p.getZ(i))-.005)<1e-6);
  }
 }finally{actors.dispose()}
 const units=Array.from({length:7},(_,id)=>({id,key:id,x:id,z:2,yaw:0,moving:true}));
 const residents=createResidents(scene,ground);
 residents.update(.3,units,5,{x:2,z:2,w:45,h:29});
 assert.equal(scene.children.length,7);
 for(const [id,model] of scene.children.entries()){
  const size=(id===5?1:id===6?1.42:1.78)*.60;
  assert.deepEqual(model.scale.toArray(),[size,size,size]);
  assert.deepEqual(model.position.toArray(),[id,ground(id,2),2]);
 }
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
