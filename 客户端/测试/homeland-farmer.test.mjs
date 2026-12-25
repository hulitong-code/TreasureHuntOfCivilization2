import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createResidents} from '../源码/homeland-residents.js';

const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const unit=key=>({id:5,origin:0,key,x:0,z:0,yaw:0,moving:false});
const view={x:0,z:0,w:11,h:9};

test('农耕者只在到达且不等行动点时挥锄，行军途中休整也不提前作业',()=>{
 const scene=new T.Group(),residents=createResidents(scene,()=>0),farmer=unit(5);
 function strike(){
  residents.update(.76,[farmer],null,view);
  return scene.getObjectByName('农耕者 · 木柄石锄').rotation.x;
 }
 const idle=strike();
 farmer.tilling={waiting:true};
 assert.equal(strike(),idle);
 farmer.tilling.waiting=false;farmer.target={x:1,z:2};
 assert.equal(strike(),idle);
 farmer.target=null;
 assert.notEqual(strike(),idle);
});

test('近景农耕者共享贴图与几何体，步态和挥锄骨架独立，缩远后切回简模',async t=>{
 const bytes=readFileSync(new URL('../打包/Web/assets/farmer.glb',import.meta.url));
 const requests=[];
 // Node 不解码图片。让 GLTFLoader 读取真实几何与材质引用，解码与着色由 Chrome 实测。
 const browser={document:{documentElement:{dataset:{models:'4k'}}},
  self:{URL},createImageBitmap:async()=>({close(){}}),
  window:{client:{model:file=>{requests.push(file);return bytes}}}};
 for(const [name,value] of Object.entries(browser)){
  const before=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value,configurable:true});
  t.after(()=>{if(before)Object.defineProperty(globalThis,name,before);else delete globalThis[name]});
 }
 const scene=new T.Group(),actors=createResidents(scene,()=>0),a=unit(5),b=unit(1005);
 const render=(time,w=11)=>actors.update(time,[a,b],null,{...view,w});
 render(0);
 const [first,second]=scene.children;
 const near=actor=>actor.getObjectByName('农耕者 · 近景');
 const fallback=first.getObjectByName('农耕者 · 上身');
 assert.ok(fallback.visible);
 for(let i=0;i<100&&!near(second).children.length;i++)await new Promise(resolve=>setTimeout(resolve,10));
 render(.1);
 assert.deepEqual(requests,['farmer.glb']);
 assert.ok(near(first).visible&&!fallback.visible);
 const body=actor=>near(actor).getObjectByProperty('isSkinnedMesh',true);
 const one=body(first),two=body(second);
 assert.equal(one.geometry,two.geometry);
 assert.ok(one.material.map&&one.material.map===two.material.map);
 assert.notEqual(one.skeleton,two.skeleton);
 // 在实际蒙皮过的网格上取锄刃最低点，防止只弯腰而工具仍悬空。
 function bladeHeight(){
  scene.updateMatrixWorld(true);
  const {position,skinIndex,skinWeight}=one.geometry.attributes;
  const vertex=new T.Vector3();
  let height=Infinity;
  for(let i=0;i<position.count;i++){
   if(skinIndex.getX(i)!==8||skinWeight.getX(i)!==1||position.getX(i)>-.3)continue;
   one.getVertexPosition(i,vertex).applyMatrix4(one.matrixWorld);
   height=Math.min(height,vertex.y);
  }
  assert.ok(Number.isFinite(height));
  return height;
 }
 // 门框高 .294，成人身高约 .27，工具离地高度按人物比例同步换算。
 assert.ok(first.scale.y*.888>.25&&first.scale.y*.888<.28);
 assert.ok(bladeHeight()>.25*first.scale.y);
 a.moving=true;a.z=.14;render(.2);
 assert.notEqual(one.skeleton.bones[2].rotation.x,two.skeleton.bones[2].rotation.x);
 a.moving=false;a.tilling={waiting:false};
 render(.76);
 assert.notEqual(one.skeleton.bones[1].rotation.x,two.skeleton.bones[1].rotation.x);
 assert.ok(Math.abs(bladeHeight())<.04*first.scale.y);
 render(1.53);
 assert.ok(bladeHeight()>.32*first.scale.y);
 render(1.8,45);
 assert.ok(fallback.visible&&!near(first).visible);
 render(2);
 assert.ok(near(first).visible&&!fallback.visible);
 assert.equal(requests.length,1);
});
