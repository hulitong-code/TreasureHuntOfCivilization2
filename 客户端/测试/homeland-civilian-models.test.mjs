import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {createVillagers,createConvoys,createOutpostVillagers} from '../源码/homeland-villagers.js';
import {createChildren} from '../源码/homeland-children.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {ageSeconds} from '../源码/homeland-family.js';

const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const matrix=(mesh,i=0)=>{
 const m=new T.Matrix4();
 mesh.getMatrixAt(i,m);return m;
};
const position=(mesh,i=0)=>new T.Vector3().setFromMatrixPosition(matrix(mesh,i));

// 读取真实打包模型。Node 在这里只模拟图片解码和尺寸变化，GLB 几何、动画和投影都使用客户端代码。
test('近景村民、开拓者随行平民和孩童共用网格，转身与成长时按人更新动作',async t=>{
 const reads=[];
 globalThis.window={client:{model(file){
  reads.push(file);
  return readFile(new URL('../打包/Web/assets/'+file,import.meta.url));
 }}};
 globalThis.self=globalThis;
 globalThis.createImageBitmap=async(_,opts)=>({width:opts.resizeWidth??4096,height:opts.resizeHeight??4096});
 t.after(()=>{delete globalThis.window;delete globalThis.self;delete globalThis.createImageBitmap});
 const root=new T.Group(),land=generateHomeland('0PX7P42'),view={x:-2.81,z:-.19,w:14,h:10};
 const village=createVillagers(root,land),convoy=createConvoys(root,land),children=createChildren(root,land);
 const house={site:{x:-3.58,z:3.05},origin:0,progress:1};
 const u={id:2,x:-1,z:1,yaw:.82,passengers:{men:2,women:2},moving:true};
 const child={id:1,sex:'women',house,born:0};
 const state={time:ageSeconds*3,founded:true,population:{men:5,women:5},outposts:[],
  children:[child],houses:[house],units:[u]};
 const draw=()=>{
  const occupied=convoy(state,view);
  village(state,occupied,view);children(state,view,occupied);
  assert.equal(state.units.length,1);
 };
 const main=root.getObjectByName('苇湾 · 村中百姓');
 const men=()=>main.getObjectByName('近景 · 男村民'),women=()=>main.getObjectByName('近景 · 女村民');
 const kid=()=>root.getObjectByName('近景 · 孩童');
 draw();
 assert.equal(main.getObjectByName('村民 · 笠帽短褐').count,5,'首帧加载时使用程序人物');
 assert.equal(root.getObjectByName('院前 · 女童').count,1);
 for(let i=0;i<200&&(!men()||!women()||!kid());i++){await delay(10);draw()}
 assert.deepEqual(reads.sort(),['villagechild.glb','villagerman.glb','villagerwoman.glb']);
 assert.equal(men().count,5);assert.equal(women().count,5);assert.equal(kid().count,1);
 assert.equal(main.getObjectByName('村民 · 足履').count,0,'高清加载后不能再叠加简化人物');
 assert.equal(root.getObjectByName('院前 · 女童').count,0);
 assert.equal(root.getObjectByName('院前 · 布球').count,1);
 const line=root.getObjectByName('开拓者 · 随行平民').getObjectByName('近景 · 男村民');
 assert.equal(line.count,2);assert.equal(line.geometry,men().geometry);assert.equal(line.material,men().material);
 assert.notDeepEqual(men().instanceColor.array.slice(0,3),men().instanceColor.array.slice(3,6));
 assert.equal(line.material.map.image.width,2048);assert.equal(line.material.normalMap.image.width,1024);
 for(const mesh of [line,men(),women(),kid()]){
  const p=position(mesh),b=new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position);
  assert.ok(Math.abs(p.y-land.ground(p.x,p.z))<1e-5);
  assert.ok(Math.abs(b.min.y)<1e-6&&Math.abs(b.max.y-1)<1e-6);
  assert.ok(b.max.x-b.min.x>b.max.z-b.min.z,'双臂方向应与行军方向垂直');
 }
 assert.ok(Math.abs(Math.atan2(matrix(line).elements[8],matrix(line).elements[10])-u.yaw)<1e-6);
 const footstep=line.morphTexture.image.data.slice(0,6),size=matrix(kid()).elements[5];
 state.time+=.1;draw();assert.notDeepEqual(line.morphTexture.image.data.slice(0,6),footstep);
 const camp=land.features.find(s=>s.kind==='village');
 const remote=createOutpostVillagers(root,land,camp);
 remote({men:2,women:1},state.time,[],state,{...view,x:camp.x,z:camp.z});
 const out=root.getObjectByName(camp.name+' · 村中百姓').getObjectByName('近景 · 男村民');
 assert.equal(out.count,2);assert.equal(out.geometry,men().geometry);assert.equal(reads.length,3);
 u.passengers=null;state.time=ageSeconds*14;draw();
 assert.equal(line.count,0);
 assert.ok(matrix(kid()).elements[5]>size);assert.equal(root.getObjectByName('院前 · 布球').count,0);
 view.w=25;draw();
 assert.equal(men().count,0);assert.equal(kid().count,0);
 assert.equal(main.getObjectByName('村民 · 笠帽短褐').count,5);
 assert.equal(root.getObjectByName('院前 · 少女').count,1);
 view.w=14;state.time=ageSeconds*18;draw();
 assert.equal(kid().count,0);assert.equal(men().count,5);assert.equal(reads.length,3);
});
