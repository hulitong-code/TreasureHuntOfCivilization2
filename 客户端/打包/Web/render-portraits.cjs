'use strict';
// 只在换人物模型时运行。安装客户端/源码依赖和 Playwright，按需用 CHROME_PATH 指定 Chrome。
// 用 Playwright 拦截所有请求，浏览器只能读取许可列表中的 Three.js 文件和本地人物模型。
const fs=require('node:fs');
const path=require('node:path');
const {createRequire}=require('node:module');
const base=__dirname;
const deps=createRequire(path.resolve(base,'../../源码/package.json'));
const {chromium}=deps('playwright');
const sharp=deps('sharp');
const three=path.resolve(path.dirname(deps.resolve('three')),'..');
const output=path.join(base,'portraits');
// 各人持物与头饰高度不同，按完整模型高度单独标定镜头。
const poses={
 guard:[.284,.866,-.34,.03],
 scout:[.29,.867,.32,-.042],
 settler:[.283,.861,-.35,.066],
 trader:[.283,.87,.37,-.051],
 artisan:[.283,.872,-.36,.046],
 farmer:[.306,.855,.89,-.112]
};

async function render({name,pose}){
 const T=await import('three');
 const {GLTFLoader}=await import('/examples/jsm/loaders/GLTFLoader.js');
 const scene=new T.Scene(),renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 renderer.setSize(768,768);
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=.9;
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 const {scene:model}=await new GLTFLoader().loadAsync('/'+name+'.glb');
 if(name==='farmer')model.rotateY(-Math.PI/2);
 model.updateMatrixWorld(true);
 const bounds=new T.Box3().setFromObject(model,true);
 const h=bounds.max.y-bounds.min.y;
 const p=new T.Vector3(),xs=[],zs=[];
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  mesh.castShadow=mesh.receiveShadow=true;
  if(name==='farmer'){
   mesh.material.roughnessMap=null;
   mesh.material.roughness=.82;
   mesh.material.metalness=0;
  }
  const pos=mesh.geometry.attributes.position;
  for(let j=0;j<pos.count;j++){
   p.fromBufferAttribute(pos,j).applyMatrix4(mesh.matrixWorld);
   const t=(p.y-bounds.min.y)/h;
   if(t>.83&&t<.92){xs.push(p.x);zs.push(p.z)}
  }
 });
 const center=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
 const [span,y,angle,slide]=pose;
 const rig=new T.Group();
 rig.add(model);
 rig.scale.setScalar(1/h);
 rig.position.set(-center(xs)/h,-bounds.min.y/h,-center(zs)/h);
 scene.add(rig);
 const camera=new T.PerspectiveCamera(22,1,.01,15);
 const radius=span/(2*Math.tan(11*Math.PI/180));
 camera.position.set(radius*Math.sin(angle),y+radius*.05,radius*Math.cos(angle));
 camera.lookAt(0,y,0);
 camera.setViewOffset(768,768,slide*768,0,768,768);
 function sun(x,y,z,tint,power){
  const light=new T.DirectionalLight(tint,power);
  light.position.set(x,y+.83,z);
  light.target.position.set(0,.83,0);
  scene.add(light,light.target);
  return light;
 }
 scene.add(new T.HemisphereLight(0xeaf2ff,0xffdbc2,1.04));
 // 农耕者的斗笠很宽，侧面补光保留笠沿下的面部细节。
 const key=name==='farmer'?sun(1.8,.98,2.8,0xffe0bd,3.65):sun(-1.4,1.78,2.8,0xffe0bd,3.65);
 key.castShadow=name!=='farmer';
 key.shadow.mapSize.set(2048,2048);
 Object.assign(key.shadow.camera,{left:-.39,right:.39,bottom:-.39,top:.39,near:2.1,far:5});
 key.shadow.camera.updateProjectionMatrix();
 key.shadow.bias=-.00011;
 key.shadow.normalBias=.00068;
 sun(1.2,.33,.77,0xb4dfff,1.07);
 sun(1.4,1.03,-1.4,0xffbf69,7.5);
 sun(-.84,1.83,-2,0x79bcff,2.63);
 renderer.render(scene,camera);
 return renderer.domElement.toDataURL('image/png').split(',')[1];
}

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const context=await browser.newContext({serviceWorkers:'block'});
  const origin='http://127.0.0.1';
  const assets=new Map();
  for(const file of ['build/three.module.js','build/three.core.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js']){
   assets.set(origin+'/'+file,path.join(three,file));
  }
  for(const name of Object.keys(poses))assets.set(origin+'/'+name+'.glb',path.join(base,'assets',name+'.glb'));
  await context.route('**/*',route=>{
   const url=route.request().url();
   if(url===origin+'/')return route.fulfill({contentType:'text/html',body:'<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'});
   if(!assets.has(url))return route.abort();
   return route.fulfill({path:assets.get(url)});
  });
  fs.mkdirSync(output,{recursive:true});
  const only=process.argv.slice(2);
  for(const [name,pose] of Object.entries(poses)){
   if(only.length&&!only.includes(name))continue;
   const page=await context.newPage();
   await page.goto(origin);
   const data=await page.evaluate(render,{name,pose});
   await page.close();
   await sharp(Buffer.from(data,'base64')).resize(256).webp({quality:94}).toFile(path.join(output,name+'.webp'));
   console.log('完成',name);
  }
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
