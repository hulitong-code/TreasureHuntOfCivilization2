import {animateFelling} from './homeland-felling.js';
import * as T from 'three';
import {createBotany} from './botany.js';
import {createScenery} from './scenery.js';
import {buildHamlets} from './hamlets.js';
import {gravelMap} from './earth.js';
import {createRiver} from './river.js';
import {riverMirror} from './reflections.js';
import {valleyLight} from './lighting.js';
import {createFarm} from './homeland-farm.js';
import {createActors} from './homeland-actors.js';
import {createHall} from './homeland-hall.js';
import {createHamlet} from './homeland-hamlet.js';
import {createResidents} from './homeland-residents.js';
import {createVillagers,createOutpostVillagers} from './homeland-villagers.js';
import {buildCountryside} from './homeland-landscape.js';
import {createRoads} from './homeland-roads.js';
import {buildSites} from './homeland-sites.js';
import {createChildren} from './homeland-children.js';

const {sin,cos}=Math, smooth=T.MathUtils.smoothstep;
const tilt=.88,depth=sin(tilt),rise=cos(tilt);

// 路宽与两侧色泽略有变化。按真实路径里程绘制，勘察到哪里，路就通到哪里。
function surveyTrail(scene,{ground,trail}){
 const pos=[],uv=[],indices=[],colors=[];
 let length=0;
 for(let i=1;i<trail.length;i++){
  const a=trail[i-1],b=trail[i],distance=Math.hypot(b.x-a.x,b.z-a.z);
  const steps=Math.ceil(distance*26);
  for(let j=0;j<=steps;j++){
   if(i>1&&!j)continue;
   const t=j/steps,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t;
   const start=pos.length/3;
   for(let k=-2;k<=2;k++){
    const dz=z+k*(.07+.01*sin(5.8*x)+.006*sin(35*x))+.014*sin(x*13);
    pos.push(x,ground(x,dz)+.012,dz);
    uv.push(x*1.45,-dz*1.45);
    const c=.91+.14*sin(17*x-k)+.13*cos(34*x+k*3);
    const opacity=Math.abs(k)===2?0:.91*smooth(Math.min(trail[0].x-x,x-trail.at(-1).x),0,.22);
    colors.push(1.28*c,1.18*c,.84*c,opacity);
    if(start&&k<2){
     const n=start+k+2;
     indices.push(n-5,n,n+1,n-5,n+1,n-4);
    }
   }
  }
  length+=steps;
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(indices);geo.computeVertexNormals();
 const path=new T.Mesh(geo,new T.MeshStandardMaterial({
  vertexColors:true,map:gravelMap(),roughness:1,transparent:true,depthWrite:false
 }));
 path.receiveShadow=true;scene.add(path);
 return progress=>geo.setDrawRange(0,24*Math.round(progress*length));
}

// 重开只替换地貌和村舍。保留 WebGL 上下文、人物骨架与已下载的高清模型。
function buildRegion(scene,land,wet,nature){
 const region=new T.Group(),flora=createBotany();
 const {homes,shelters,ground,plots,ditch,hub}=land;
 const lots=homes.map(({x,z},i)=>({id:'cottage',variant:i===1?'farmstead':'cottage',x,z,
  y:ground(x,z)-.03,r:i===1?1.54:1.25,angle:[-.29,.16,.31][i],value:1}));
 region.userData.objects=lots.slice();
 const {annexes}=buildHamlets({seed:land.seed,cells:[],sites:{},neighbors:[]},lots,true);
 const country=buildCountryside(region,land,wet,flora),{patches}=country;
 const sites=buildSites(region,land),roads=createRoads(region,land);
 const village=createVillagers(region,land),villages=new Map(),children=createChildren(region,land);
 region.add(annexes);
 const road=surveyTrail(region,land),hall=createHall(region,ground,hub);
 const farm=createFarm(region,ground,plots,ditch);
 scene.add(region);
 nature.invalidate();
 let moved=0,hamlet;
 return {
  patches,
  update(state,view,config){
   if(moved!==state.moved){
    moved=state.moved;
    lots.forEach((lot,i)=>{
     const {x,z}=i<moved?shelters[i]:homes[i];
     Object.assign(lot,{x,z,y:ground(x,z)-.03});
     annexes.children[i].position.set(x,lot.y,z);
    });
    nature.invalidate();
   }
   if(hall.sync(region.userData.objects,state.founded))nature.invalidate();
   if(state.founded){
    hamlet??=createHamlet(region,land,state,lots);
    hamlet(state);
   }
   country.update(view);roads(state.roads);
   animateFelling(patches,state.felled,state.time,nature);
   const {x,z,w,h}=view;
   for(const town of state.outposts){
    if(Math.abs(town.site.x-x)>w/2+4||Math.abs(town.site.z-z)>h/2+6)continue;
    if(!villages.has(town))villages.set(town,{
     hamlet:createHamlet(region,land,town),
     crowd:createOutpostVillagers(region,land,town.site),
     fields:createFarm(region,ground,town.plots)
    });
    const outpost=villages.get(town);
    outpost.hamlet(state);
    outpost.crowd(town.population,state.time,state.units);
    outpost.fields.update(town.fields,0,state.time);
   }
   nature.update(patches,x,z,w,h,state.time,config.aniso);
   hall.update(state);sites(state.time,state.facilities,state.houses);village(state);
   children(state,view);
   annexes.children.forEach((mesh,i)=>mesh.visible=!lots[i].modelReady);
   road(state.trail);farm.update(state.fields,state.drain,state.time);
   flora.update(state.time);
  },
  dispose(){
   region.removeFromParent();country.dispose();
   const resources=new Set();
   region.traverse(node=>{
    if(node.isInstancedMesh)resources.add(node);
    if(node.geometry)resources.add(node.geometry);
    if(node.material&&node.material!==wet)resources.add(node.material);
   });
   for(const item of resources)item.dispose();
   flora.dispose();
  }
 };
}

export function createCamp(canvas,land){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.2,100);
 const lighting=valleyLight(renderer,scene),wet=createRiver(),mirror=riverMirror(wet,.016);
 camera.layers.enable(1);
 const nature=createScenery(scene);
 const ground=(x,z)=>land.ground(x,z);
 const actors=createActors(scene,ground,land.founder),residents=createResidents(scene,ground);
 let region=buildRegion(scene,land,wet,nature);
 let config,width,height,baseScale;
 const view={depth,rise,x:-2.81,z:-.19,zoom:1,scale:1,w:0,h:0,revision:0};
 const clamp=T.MathUtils.clamp;
 function place(x,z){
  const {minX,maxX,minZ,maxZ}=land.bounds;
  const w=view.w=width/view.scale,h=view.h=height/(view.scale*depth);
  // 四周留出界外山色，边缘地块仍能移到操作栏之外。
  view.x=clamp(x,minX+Math.max(0,w/2-5),maxX-Math.max(0,w/2-5));
  view.z=clamp(z,minZ+Math.max(0,h/2-5),maxZ-Math.max(0,h/2-3));
  camera.position.set(view.x,40*depth,view.z+40*rise);camera.lookAt(view.x,0,view.z);
  camera.left=-w/2;camera.right=w/2;
  camera.top=height/(2*view.scale);camera.bottom=-camera.top;
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lighting.frame(view.x,view.z,Math.max(6,w*.67,h*.64));
  view.revision++;
 }
 function scaleTo(factor,px=width/2,py=height/2){
  const prev=view.scale;
  view.scale=clamp(baseScale*factor,Math.max(width/45,height/39),width/4.5);
  view.zoom=view.scale/baseScale;
  const offset=1/prev-1/view.scale;
  place(view.x+(px-width/2)*offset,view.z+(py-height/2)*offset/depth);
 }
 function home(){scaleTo(1);place(-2.81,-.19)}
 function resize(settings){
  config=settings;
  width=canvas.clientWidth;height=canvas.clientHeight;
  if(!width||!height)return;
  renderer.setPixelRatio(config.dpr);renderer.setSize(width,height,false);
  renderer.shadowMap.enabled=lighting.key.castShadow=!!config.shadow;
  const shadow=lighting.key.shadow;
  if(shadow.mapSize.x!==(config.shadow||512)){
   shadow.map?.dispose();shadow.map=null;
   shadow.mapSize.setScalar(config.shadow||512);
  }
  baseScale=Math.max(width/40,height/(42*depth),Math.min(width/10.85,height/8.95));
  scaleTo(view.zoom);
 }
 function screen({x,z},lift=0){
  const {scale}=view;
  return {x:width/2+(x-view.x)*scale,y:height/2+((z-view.z)*depth-(ground(x,z)+lift)*rise)*scale,scale};
 }
 // 沿视线从高处向下找第一段交点，再二分细化。山脊遮挡时选中面向玩家的近坡。
 function unproject(px,py){
  const x=view.x+(px-width/2)/view.scale,base=view.z+(py-height/2)/(view.scale*depth);
  const slope=rise/depth;
  let high=4.5,low=high-.1;
  while(low>-.4&&ground(x,base+low*slope)<low){high=low;low-=.1}
  for(let i=0;i<14;i++){
   const y=(low+high)*.5;
   if(ground(x,base+y*slope)>y)low=y;
   else high=y;
  }
  return {x,z:base+(low+high)*.5*slope};
 }
 function draw(state,selected){
  const {time}=state;
  region.update(state,view,config);
  actors.update(time,state.founded?null:state.party,selected==='chief',state.founded);
  residents.update(time,state.units,selected,view);
  wet.uniforms.sec.value=time;
  mirror.update(renderer,scene,camera,config.quality,region.patches);
  lighting.draw(camera,config.quality,time);
 }
 return {
  resize,screen,unproject,draw,view,home,place,
  pan(dx,dy){place(view.x-dx/view.scale,view.z-dy/(view.scale*depth))},
  zoom(k,x,y){scaleTo(k*view.zoom,x,y)},
  reset(next){
   const replacement=buildRegion(scene,next,wet,nature);
   region.dispose();region=replacement;
   land=next;actors.relocate();home();
  },
  release(){lighting.release();mirror.dispose()}
 };
}
