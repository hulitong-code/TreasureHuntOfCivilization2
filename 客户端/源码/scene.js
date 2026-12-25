import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
window.showDayu=async function(config){
const canvas=document.querySelector('#model'),scene=new T.Scene(),camera=new T.PerspectiveCamera(26,1,0.007,60);
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:false,powerPreference:'high-performance'});
renderer.setPixelRatio(config.dpr);renderer.outputColorSpace=T.SRGBColorSpace;
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=0.96;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
const controls=new OrbitControls(camera,canvas);
controls.enableDamping=true;controls.dampingFactor=.13;controls.minDistance=.3;controls.maxDistance=9;controls.maxPolarAngle=Math.PI*.86;
const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
scene.environment=pmrem.fromScene(room,0.03).texture;scene.environmentIntensity=.44;pmrem.dispose();room.dispose();
const sun=(x,y,z,power,tint)=>{let l=new T.DirectionalLight(tint,power);l.position.set(x,y,z);l.target.position.set(0,1,0);scene.add(l,l.target);return l};
const key=sun(-2,4.2,3.3,2.35,0xffe6cb);key.castShadow=!!config.shadow;
Object.assign(key.shadow.camera,{left:-1.45,right:1.45,top:1.45,bottom:-1.45,near:.5,far:12});key.shadow.mapSize.set(config.shadow||512,config.shadow||512);key.shadow.bias=-.00024;key.shadow.normalBias=.0023;
sun(3,2.6,3,.86,0xdcecff);sun(1.5,3.2,-2,3.3,0xffdfa9);sun(-2,1.6,-3,1.4,0xbddae9);
const disk=new T.Group();scene.add(disk);
function ring(r,R,y,c,o){const obj=new T.Mesh(new T.RingGeometry(r,R,180),new T.MeshBasicMaterial({color:c,transparent:true,opacity:o,side:T.DoubleSide}));obj.rotation.x=-Math.PI/2;obj.position.y=y;disk.add(obj)}
function base(r,b,y,h,c){const obj=new T.Mesh(new T.CylinderGeometry(r,b,h,160),new T.MeshStandardMaterial({color:c,roughness:.72,metalness:.37}));obj.position.y=y;obj.receiveShadow=true;disk.add(obj)}
base(.62,.625,-.014,.028,0x15201f);base(.625,.626,-.032,.008,0xa78951);base(.627,.641,-.047,.022,0x18231f);
ring(.594,.596,.0008,0xdaba74,.62);ring(.603,.604,.0008,0xdaba74,.48);
function shadow(x,y,z,w,d,op){
 const px=document.createElement('canvas');px.width=px.height=180;
 const ctx=px.getContext('2d'),g=ctx.createRadialGradient(90,90,2,90,90,88);g.addColorStop(0,'#000');g.addColorStop(.46,'#0009');g.addColorStop(1,'#0000');ctx.fillStyle=g;ctx.fillRect(0,0,180,180);
 let plane=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:new T.CanvasTexture(px),transparent:true,depthWrite:false,opacity:op}));plane.rotation.x=-Math.PI/2;plane.position.set(x,y,z);disk.add(plane);return plane
}
shadow(0,-.064,0,2.5,1.85,.64);shadow(0,.001,0,1,.62,.6);
const sh1=shadow(-.185,.002,.04,.29,.45,.78),sh2=shadow(.185,.002,.04,.29,.45,.78);
const loader=new GLTFLoader();
const mats=new Map(),clay=new T.MeshStandardMaterial({color:0xc6b196,roughness:.86});
let tris=0;
async function load(id,height,angle) {
 const file=id==='hero'?'Dayu.glb':'Dayu_Leisi.glb';
 const array=window.client?await client.model(file):new Uint8Array(await (await fetch('assets/'+file)).arrayBuffer());
 const {scene:model}=await loader.parseAsync(array.buffer,'');
 const pivot=new T.Group();pivot.add(model);
 pivot.rotation.y=angle;let box=new T.Box3().setFromObject(pivot,true);
 const factor=height/(box.max.y-box.min.y);pivot.scale.setScalar(factor);
 box=new T.Box3().setFromObject(pivot,true);pivot.position.set(-(box.max.x+box.min.x)/2,-box.min.y,-(box.max.z+box.min.z)/2);
 model.traverse(o=>{if(o.isMesh){
  mats.set(o,o.material);o.castShadow=true;o.receiveShadow=true;
  if(o.material.map)o.material.map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),config.aniso);
  if(id=='hero') tris+=(o.geometry.index||o.geometry.attributes.position).count/3;
 }});
 scene.add(pivot);return pivot
}
const [body,tool]=await Promise.all([load('hero',1.75,0),load('prop',1.45,0)]);
let view='body',dirty=true;
const render=()=>{renderer.render(scene,camera);dirty=false};
function choose(v){
 view=v;const isTool=v=='tool';tool.visible=isTool;body.visible=!isTool;
 sh1.visible=sh2.visible=!isTool;disk.scale.setScalar(isTool?.53:1);
 const [cy,span,w,a,e,cz]=({body:[.755,2.34,1.30,-.26,.05,0],rear:[.755,2.34,1.30,Math.PI,.05,0],head:[1.53,.59,.51,-.19,.008,.047],half:[1.265,1.12,1.0,.32,.027,.012],tool:[.62,1.9,.74,.46,.053,0]})[v];
 const dist=Math.max(span,w/camera.aspect)/(2*Math.tan(T.MathUtils.degToRad(camera.fov*.5)));
 controls.target.set(0,cy,cz);camera.position.set(dist*Math.sin(a),cy+e*dist,dist*Math.cos(a)+cz);camera.lookAt(controls.target);controls.update();
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===v)));
 dirty=true
}
function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);choose(view)}
addEventListener('resize',resize);resize();
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>choose(b.dataset.view));
const paint=document.querySelector('#clay');
paint.onclick=()=>{let on=paint.getAttribute('aria-pressed')!=='true';paint.setAttribute('aria-pressed',String(on));paint.textContent=on?'原材质':'素模';for(let [o,m] of mats)o.material=on?clay:m;dirty=true};
canvas.ondblclick=()=>choose(view);
controls.addEventListener('change',()=>dirty=true);
window.refreshModel=resize;
window.setRenderSettings=cfg=>{
 config=cfg;
 const r=cfg.shadow||512;
 key.castShadow=!!cfg.shadow;
 renderer.shadowMap.enabled=!!cfg.shadow;
 if(key.shadow.map){key.shadow.map.dispose();key.shadow.map=null}
 key.shadow.mapSize.set(r,r);
 renderer.setPixelRatio(cfg.dpr);
 for(const m of new Set([...mats.values(),clay,...disk.children.map(c=>c.material)])){
   for(const t of [m.map,m.normalMap,m.roughnessMap,m.metalnessMap]){
     if(t){t.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),cfg.aniso);t.needsUpdate=true}
   }
   m.needsUpdate=true;
 }
 if(canvas.clientWidth&&canvas.clientHeight){renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);dirty=true}
};
window.setRenderSettings(config);
let last=-100;
function tick(t){
 requestAnimationFrame(tick);
 if(document.getElementById('gallery').hidden)return;
 if(config.fps&&t-last<1000/config.fps-1)return;
 last=t;controls.update();if(dirty)render();
}
tick(0);document.querySelector('#msg').hidden=true;
};
