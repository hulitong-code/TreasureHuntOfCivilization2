// 只在替换模型或修改动作时运行。Meshy 绑定模型仅供制作，网页使用透明的单次动画。
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createRequire}=require('node:module');
const deps=createRequire(path.resolve(__dirname,'../../源码/package.json'));
const {chromium}=deps('playwright'),sharp=deps('sharp');
const three=path.resolve(path.dirname(deps.resolve('three')),'..');
const width=960,height=1248,frames=72;
async function setup({width,height}){
 const T=await import('three');
 const {GLTFLoader}=await import('/examples/jsm/loaders/GLTFLoader.js');
 const loader=new GLTFLoader(),scene=new T.Scene();
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true});
 renderer.setSize(width,height);
 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=.98;
 renderer.shadowMap.enabled=true;
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 const [{scene:yu},{scene:lei}]=await Promise.all(['yu','lei'].map(name=>loader.loadAsync('/'+name+'.glb')));
 scene.add(yu,lei);
 const bones={};
 scene.traverse(node=>{
  if(node.isMesh)node.castShadow=node.receiveShadow=true;
  if(node.isBone)bones[node.name.replace(/^mixamorig:?/,'')]=node;
 });
 scene.updateMatrixWorld(true);
 const X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1);
 // 绕世界轴转动关节。子骨骼继承上臂和颈部的转动。
 function rotate(bone,axis,angle){
  const inverse=bone.parent.getWorldQuaternion(new T.Quaternion()).invert();
  bone.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(axis.clone().applyQuaternion(inverse),angle));
  bone.updateWorldMatrix(true,true);
 }
 const {LeftHand:hand,LeftForeArm:forearm,Head:head,Neck:neck}=bones;
 const grip=hand.worldToLocal(new T.Vector3(.313,.808,.0543));
 for(const finger of ['Index','Middle','Ring','Pinky']){
  for(const [i,angle] of [-.25,-.32,-.22].entries())rotate(bones['LeftHand'+finger+(i+1)],Z,angle);
 }
 rotate(forearm,X,-1.45);
 rotate(hand,X,-.12);
 hand.localToWorld(grip);
 lei.rotation.set(-.005,-.24,-.052);
 lei.position.copy(grip).sub(new T.Vector3(0,grip.y,0).applyEuler(lei.rotation));
 const camera=new T.PerspectiveCamera(22,width/height,.01,10);
 const azimuth=.38,distance=1.15/(2*Math.tan(11*Math.PI/180));
 camera.position.set(distance*Math.sin(azimuth),1.265,distance*Math.cos(azimuth));
 camera.lookAt(0,1.2,0);
 function sun(x,y,z,color,intensity){
  const lamp=new T.DirectionalLight(color,intensity);
  lamp.position.set(x,1.18+y,z);
  lamp.target.position.set(0,1.18,0);
  scene.add(lamp,lamp.target);return lamp;
 }
 scene.add(new T.HemisphereLight(0xf6f5fe,0xe6c1a4,1.05));
 const key=sun(-1.4,1.9,2.8,0xffdfb9,3.42);
 key.castShadow=true;
 key.shadow.mapSize.set(2048,2048);
 Object.assign(key.shadow.camera,{left:-.69,right:.69,bottom:-.85,top:.85,near:1.55,far:5.1});
 key.shadow.camera.updateProjectionMatrix();
 key.shadow.bias=-.00012;key.shadow.normalBias=.00068;
 sun(1.5,.26,.99,0xb4dfff,1.18);
 sun(1.5,.71,-1.5,0xffbf69,6.5);
 sun(-1.5,1.33,-1.5,0x99cbff,2.62);
 const startHead=head.quaternion.clone(),startNeck=neck.quaternion.clone();
 window.frame=t=>{
  const u=t*t*(3-2*t), arc=Math.sin(Math.PI*u);
  neck.quaternion.copy(startNeck);head.quaternion.copy(startHead);
  rotate(neck,Y,-.19+.31*u);
  rotate(head,Y,-.46+.735*u);
  rotate(head,X,-.077+.145*u+.054*arc);
  rotate(head,Z,-.019*arc);
  renderer.render(scene,camera);
  return renderer.domElement.toDataURL('image/png').split(',')[1];
 };
}
async function render(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({serviceWorkers:'block'});
  const origin='http://127.0.0.1',files=new Map();
  for(const file of ['build/three.module.js','build/three.core.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js']){
   files.set(origin+'/'+file,path.join(three,file));
  }
  files.set(origin+'/yu.glb',path.resolve(__dirname,'../../../君主/大禹/动画/Dayu-rigged.glb'));
  files.set(origin+'/lei.glb',path.resolve(__dirname,'../../app/assets/Dayu_Leisi.glb'));
  await page.route('**/*',route=>{
   const url=route.request().url();
   if(url===origin+'/')return route.fulfill({contentType:'text/html',body:'<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'});
   return files.has(url)?route.fulfill({path:files.get(url)}):route.abort();
  });
  await page.goto(origin);
  await page.evaluate(setup,{width,height});
  const output=path.join(__dirname,'assets');
  const preview=process.argv[2]==='--preview',steps=preview?2:frames;
  const pixels=[],delay=[];
  for(let i=0;i<=steps;i++){
   const data=await page.evaluate(t=>window.frame(t),i/steps);
   const shot=sharp(Buffer.from(data,'base64')).ensureAlpha();
   if(preview){
    await shot.resize(600).flatten({background:'#202629'}).jpeg({quality:94}).toFile('pose-'+i+'.jpg');
    continue;
   }
   if(i===steps)await shot.clone().webp({quality:93}).toFile(path.join(output,'dayu-still.webp'));
   pixels.push(await shot.raw().toBuffer());
   delay.push(i===0?1750:40);
  }
  if(!preview){
   const raw={width,height:height*pixels.length,pageHeight:height,channels:4};
   const file=path.join(output,'dayu-turn.webp');
   await sharp(Buffer.concat(pixels),{raw}).webp({quality:89,loop:1,delay,effort:4}).toFile(file);
   const info=await sharp(file,{animated:true}).metadata();
   console.log(info.width,info.pageHeight,info.pages,info.loop,fs.statSync(file).size);
  }
 }finally{await browser.close()}
}
render().catch(e=>{console.error(e);process.exitCode=1});
