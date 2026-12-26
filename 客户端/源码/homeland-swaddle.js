import {finishSurface} from './surfaces.js';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {readModel} from './assets.js';

// 柳条从立篾的内、外侧交替绕过，收口以两股藤条搓合。坐标以摇篮长边为 X。
export function wicker(part){
 const skin=0xae6c35;
 function strand(points,r,color,closed=false){
  const path=new T.CatmullRomCurve3(points,closed);
  part(new T.TubeGeometry(path,points.length,r,5,closed),color,0,0,0);
 }
 for(const z of [-.047,.047]){
  const foot=[];
  for(let i=-6;i<=6;i++)foot.push(new T.Vector3(i*.016,.007+i*i*.00047,z));
  strand(foot,.0065,0x734123);
 }
 const circle=(a,h,d)=>new T.Vector3((.107+h*.32+d)*Math.cos(a),h,(.057+h*.24+d)*Math.sin(a));
 for(let i=0;i<44;i++){
  const a=i*Math.PI/22;
  strand([circle(a,.014,-.008),circle(a,.026,0),circle(a,.068,.001)],.0022,i%3?skin:0xdb9d52);
 }
 for(let j=0;j<11;j++){
  const pts=[];
  for(let i=0;i<176;i++){
   const a=i*Math.PI/88;
   const top=j>8,twist=a*33+Math.PI*j;
   const h=top?.067+.0023*Math.sin(twist):.018+.0055*j;
   pts.push(circle(a,h,top?.0023*Math.cos(twist):.0023*Math.cos(22*a+j*Math.PI)));
  }
  strand(pts,j>8?.0032:.00285,[0xc3874f,0xab692f,0xdb9a56,0xc89054][j%4],true);
 }
 // 浅色衬垫和头枕。褥子中心略低，让襁褓陷进软垫。
 for(const [x,y,w,h,d] of [[0,.042,.124,.022,.066],[-.066,.057,.055,.018,.05]]){
  const geo=new T.SphereGeometry(1,32,16);
  const pos=geo.attributes.position;
  for(let i=0;i<pos.count;i++){
   const u=pos.getX(i),v=pos.getY(i),z=pos.getZ(i);
   pos.setXYZ(i,w*u,h*v*(.75+.6*z*z)+.002*Math.sin(u*27)*z*z,d*z);
  }
  geo.computeVertexNormals();
  part(geo,0xedd4a3,x,y,0);
 }
}

let asset,loading=false,retry=0;
async function load(){
 const {scene}=await new GLTFLoader().parseAsync(await readModel('swaddle.glb'),'');
 scene.updateMatrixWorld(true);
 const source=scene.getObjectByProperty('isMesh',true);
 const geometry=source.geometry.applyMatrix4(source.matrixWorld);
 // 原件沿 Y 竖放、朝 +X，先把脸转向天空，再向镜头倾约 12 度。
 geometry.center().rotateZ(Math.PI/2).rotateX(.21);
 geometry.computeBoundingBox();
 const {min,max}=geometry.boundingBox;
 const k=.194/(max.x-min.x);
 geometry.scale(k,k,k).translate(.002,.05-k*min.y,0);
 const material=source.material;material.metalness=0;
 finishSurface(material,'swaddle',geometry);
 const resized=new Map();
 for(const map of Object.values(material)){
  if(!map?.isTexture)continue;
  const image=map.image;
  const size=map.colorSpace===T.SRGBColorSpace?2048:1024;
  if(image.width>size){
   if(!resized.has(image))resized.set(image,await createImageBitmap(image,{
    resizeWidth:size,resizeHeight:size,resizeQuality:'high',colorSpaceConversion:'none'
   }));
   map.image=resized.get(image);
  }
  map.anisotropy=8;map.needsUpdate=true;
 }
 for(const image of resized.keys())image.close?.();
 return {geometry,material};
}

export function babyBatch(group,limit){
 let batch;
 return (view,matrix)=>{
  if(typeof document==='undefined'||!document.documentElement.dataset.models||view.w>16)return false;
  if(!asset){
   if(!loading&&performance.now()>retry){
    loading=true;
    load().then(model=>{asset=model}).catch(()=>{
     retry=performance.now()+60000;console.warn('襁褓模型暂不可用，保留远景人物');
    }).finally(()=>{loading=false});
   }
   return false;
  }
  if(!batch){
   batch=new T.InstancedMesh(asset.geometry,asset.material,limit);
   batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
   batch.name='近景 · 襁褓中的婴儿';batch.count=0;batch.frustumCulled=false;
   batch.castShadow=batch.receiveShadow=true;group.add(batch);
  }
  batch.setMatrixAt(batch.count++,matrix);
  return true;
 };
}

// 户籍近看与地图共用同一个 WebGL 上下文和同一套网格。先画小视口并取出图像，
// 正常河谷渲染随后覆盖整张画布。仅在查看婴儿时刷新，不另开渲染循环。
export function cradlePortrait(renderer,world,canvas){
 const viewport=new T.Vector4();
 let portrait,basket,previous=-1;
 return time=>{
  if(!asset||!canvas||canvas.hidden||!canvas.clientWidth||Math.abs(time-previous)<.06)return;
  const source=world.getObjectByName('院前 · 摇篮');
  if(!source)return;
  if(!portrait||basket.geometry!==source.geometry){
   const scene=new T.Scene(),camera=new T.OrthographicCamera(-.173,.173,.111,-.111,.01,3);
   camera.position.set(.16,.83,.57);camera.lookAt(0,.058,0);
   const sun=new T.DirectionalLight(0xffebce,2.12);
   sun.position.set(-.55,1,.63);
   const root=new T.Group();
   basket=new T.Mesh(source.geometry,source.material);
   root.add(basket,new T.Mesh(asset.geometry,asset.material));
   scene.add(root,sun,new T.HemisphereLight(0xfff6de,0xaa7955,1.68));
   scene.background=new T.Color(0x162926);
   portrait={scene,camera,root};
  }
  const {scene,camera,root}=portrait;
  root.rotation.set(.061*Math.sin(time*1.82),-.47+.08*Math.sin(time*.54),0);
  const {width,height}=canvas,dpr=renderer.getPixelRatio();
  if(width>renderer.domElement.width||height>renderer.domElement.height)return;
  renderer.getViewport(viewport);
  try{
   renderer.setViewport(0,0,width/dpr,height/dpr);
   renderer.render(scene,camera);
   canvas.getContext('2d').drawImage(renderer.domElement,0,renderer.domElement.height-height,
    width,height,0,0,width,height);
   previous=time;
  }finally{renderer.setViewport(viewport)}
 };
}
