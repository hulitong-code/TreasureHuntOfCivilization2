import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createScenery} from '../源码/scenery.js';
import {modelResource,preloadModels,collectingModels} from '../源码/homeland-preload.js';

function gate(){
 let open;
 const wait=new Promise(resolve=>{open=resolve});
 return {open,wait};
}

test('首帧重复实例只准备一次，第二帧新增的部件也必须挂载完毕',async()=>{
 const steps=[],calls=[];
 let frames=0,visible=false;
 const house=modelResource('聚点',async()=>{calls.push('聚点');return {}});
 const roof=modelResource('屋顶',async()=>{calls.push('屋顶');return {}});
 await preloadModels({
  signal:new AbortController().signal,
  draw(){
   frames++;
   assert.ok(collectingModels());
   assert.equal(house(),house());
   if(house()&&roof())visible=true;
  },
  progress:(done,total)=>steps.push([done,total])
 });
 assert.equal(visible,true);
 assert.deepEqual(calls,['聚点','屋顶']);
 assert.equal(frames,3);
 assert.deepEqual(steps,[[0,1],[1,1],[1,2],[2,2]]);
 assert.equal(collectingModels(),false);
});

test('重选停止排队，重入共用进行中的请求，迟到结果不更新旧进度',async()=>{
 const first=new AbortController(),second=new AbortController(),download=gate();
 const calls=[],old=[],fresh=[];
 const models=Array.from({length:6},(_,i)=>modelResource('地貌'+i,async()=>{
  calls.push(i);await download.wait;return {};
 }));
 const draw=()=>models.forEach(model=>model());
 const left=preloadModels({draw,signal:first.signal,progress:n=>old.push(n)});
 assert.deepEqual(calls,[0,1,2]);
 first.abort();
 await left;
 const next=preloadModels({draw,signal:second.signal,progress:n=>fresh.push(n)});
 assert.deepEqual(calls,[0,1,2]);
 download.open();
 await next;
 assert.deepEqual(old,[0]);
 assert.deepEqual(fresh,[0,1,2,3,4,5,6]);
 assert.deepEqual(calls,[0,1,2,3,4,5]);
});

test('模型解码失败时阻止进入，显式重试不用等一分钟，保留已就绪的模板',async()=>{
 let attempts=0,ok=0;
 const actor=modelResource('队伍',async()=>{ok++;return {}});
 const bad=modelResource('草木',async()=>{
  if(++attempts===1)throw Error('贴图损坏');
  return {};
 });
 const run=()=>preloadModels({
  signal:new AbortController().signal,progress:()=>{},draw(){actor();bad()}
 });
 await assert.rejects(run(),/贴图损坏/);
 await run();
 assert.ok(bad()&&actor());
 assert.equal(ok,1);
 assert.equal(attempts,2);
});

test('真实河谷近景挂载后才撤掉茅屋替身，移镜后重复的模型沿用缓存',async t=>{
 const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');
 const requests=[];
 globalThis.window={client:{model(file){
  requests.push(file);
  return readFile(new URL('../打包/Web/assets/'+file,import.meta.url));
 }}};
 globalThis.document={documentElement:{dataset:{models:'4k'}}};
 globalThis.self=globalThis;
 globalThis.createImageBitmap=async(_,opts)=>({width:opts.resizeWidth??4096,height:opts.resizeHeight??4096});
 t.after(()=>{delete globalThis.window;delete globalThis.document;delete globalThis.self;delete globalThis.createImageBitmap});
 const scene=new T.Group(),nature=createScenery(scene);
 const objects=['reedhouse','logboat','rivershingle','reedhouse'].map(id=>({id,r:1,value:1,angle:0,x:0,y:0,z:0}));
 const draw=x=>nature.update([{userData:{objects}}],x,0,15,12,0,8);
 const run=x=>preloadModels({signal:new AbortController().signal,draw:()=>draw(x),progress:()=>{}});
 const first=run(0);
 assert.equal(nature.loading,3);
 assert.ok(!objects[0].modelReady);
 await first;
 assert.equal(nature.loading,0);
 assert.ok(objects[0].modelReady&&objects[3].modelReady);
 assert.equal(scene.getObjectByName('河谷 · reedhouse').count,2);
 await run(20);
 assert.equal(scene.getObjectByName('河谷 · reedhouse').count,0);
 await run(0);
 assert.equal(scene.getObjectByName('河谷 · reedhouse').count,2);
 assert.deepEqual(requests.sort(),['logboat.glb','reedhouse.glb','rivershingle.glb']);
});
