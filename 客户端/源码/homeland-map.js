import * as T from 'three';
import {createBotany} from './botany.js';
import {createScenery} from './scenery.js';
import {buildHamlets} from './hamlets.js';
import {terrainSurface,gravelMap,bedrock} from './earth.js';
import {createRiver} from './river.js';
import {riverMirror} from './reflections.js';
import {valleyLight} from './lighting.js';
import {createFarm} from './homeland-farm.js';
import {createActors} from './homeland-actors.js';
import {createHall} from './homeland-hall.js';
import {createResidents} from './homeland-residents.js';

const point=(x,z)=>({x,z});
const founder=point(0,0);
const hub=point(-2.48,-1.7);
const homes=[point(-.75,-1.86),point(-1.56,-3.34),point(-4.29,-1.87)];
const shelters=[point(-6.82,-2.27),point(-7.26,-.56),point(-6.78,1.12)];
const trail=[point(-.53,-.23),point(-1.83,-.55),point(-3.24,-.4),point(-4.58,-.63),point(-5.22,-.48),point(-5.93,-.22),point(-6.51,-.48)];
const ditch=[point(-5.2,.65),point(-4.02,.72),point(-2.8,.77),point(-1.37,.69),point(-.24,.63),point(.65,.82),point(1.22,1.05)];
const plots=[[-4.37,1.65,-.055],[-2.52,1.71,.02],[-.67,1.58,.09]].map(([x,z,angle])=>({x,z,w:1.64,d:1.21,angle}));
export const valley={founder,hub,homes,shelters,plots,trail,ditch};

// 本关固定的河谷横断面。人物、农田、道路、水岸共用一个连续的高度函数。
const {sin,cos}=Math, smooth=T.MathUtils.smoothstep;
const west=z=>.95+.26*sin(z*1.16)+.17*sin(.59*z)-.078*cos(3*z);
const east=z=>3.43+.36*sin(z*.95)+.32*cos(z*.53)+.129*sin(2*z);
export function ground(x,z){
 const shore=Math.max(west(z)-x,x-east(z));
 const hill=smooth(-x+.095*sin(z*2)+.09*cos(z*3),4.84,6.54);
 const edge=smooth(Math.abs(z)+.4*cos(x*2.7),3.25,6.75)+smooth(x,4.3,6.8);
 const y=.192+hill*.96+edge*(.43+.27*cos(2.12*x+.92*z)+.12*cos(z*4-x))+
   .018*sin(3.1*x+z)*cos(z*2.6)+.008*sin(z*7-x*6)*cos(3*x+z);
 return T.MathUtils.lerp(-.34,y,smooth(shore,-.89,.53));
}

function landscape(group,wet,plants){
 const plane=new T.PlaneGeometry(40,44,400,440).rotateX(-Math.PI/2).translate(-2,0,0);
 const pos=plane.attributes.position,colors=new T.BufferAttribute(new Float32Array(pos.count*3),3);
 const tint=new T.Color(),foothill=new T.Color(0xa2a865),bank=new T.Color(0xd2bb85);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),y=ground(x,z);
  pos.setY(i,y);
  tint.set(0xa4b467).lerp(foothill,smooth(y,.21,.75)).lerp(bank,1-smooth(y,.062,.17));
  tint.multiplyScalar(.93+.09*sin(.74*x+1.6*z)+.055*cos(4*z)*sin(4*x));
  colors.setXYZ(i,tint.r,tint.g,tint.b);
 }
 for(const {x,z,r} of plants){
  const ix=Math.round((x+22)*10),iz=Math.round((z+22)*10),radius=Math.ceil(6*r);
  for(let j=-radius;j<=radius;j++)for(let k=-radius;k<=radius;k++){
   const i=(iz+j)*401+ix+k,ao=1-.56*Math.max(0,1-(k*k+j*j)/(radius*radius))**2;
   colors.setXYZ(i,colors.getX(i)*ao,colors.getY(i)*ao,colors.getZ(i)*ao);
  }
 }
 plane.setAttribute('color',colors);
 plane.computeVertexNormals();
 const land=new T.Mesh(plane,terrainSurface());
 land.receiveShadow=true;group.add(land);

 const channel=new T.PlaneGeometry(7,44,112,440).rotateX(-Math.PI/2).translate(2,.016,0);
 const vertices=channel.attributes.position,bed=new Float32Array(vertices.count),flow=new Float32Array(vertices.count*2);
 for(let i=0;i<vertices.count;i++){
  const x=vertices.getX(i),z=vertices.getZ(i);
  bed[i]=ground(x,z);
  flow[i*2]=(west(z+.1)-west(z-.1)+east(z+.1)-east(z-.1))*2.5;
  flow[i*2+1]=1.1+.16*sin(.85*z-x);
 }
 channel.setAttribute('bed',new T.BufferAttribute(bed,1));
 channel.setAttribute('flow',new T.BufferAttribute(flow,2));
 const river=new T.Mesh(channel,wet);
 river.layers.set(1);river.receiveShadow=true;
 group.add(river);group.userData.water=river;
}

// 路宽与两侧色泽略有变化。按真实路径里程绘制，勘察到哪里，路就通到哪里。
function mountainRoad(scene){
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
    const opacity=Math.abs(k)===2?0:.91*smooth(Math.min(-x-.53,x+6.51),0,.22);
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

function populate(group,flora,lots){
 let seed=373;
 function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 const plants=[],grass=[],objects=group.userData.objects=[...lots];
 const prop=(id,x,z,r,angle=0,y=ground(x,z)-.036)=>objects.push({id,x,z,y,r,angle,value:1});
 prop('willow',west(-3.58)-.27,-3.58,1.86,.9);
 prop('willow',east(1.34)+.31,1.34,1.74,2);
 prop('willow',west(4.5)-.36,4.5,1.52,1.2);
 prop('canoe',west(-1.1)+.52,-1.1,1.36,1.28,.008);
 prop('oak',-4.72,-3.53,1.74,1.07);
 prop('oak',-5.43,3.73,1.43,2.2);
 prop('pine',-7.8,2.41,1.76,.7);
 prop('pine',-8.5,-1.53,2.07,.08);
 const stones=[];
 for(let i=0;i<980;i++){
  const z=random()*24-12,left=random()<.5,x=(left?west(z):east(z))+(random()-.3)*(left?-1:1)*.49;
  if(ground(x,z)<-.04||left&&Math.abs(z-1)<.28)continue;
  if(i%3===0)grass.push({x,z,r:.08+random()*.23,reed:true});
  else stones.push({x,z,r:.018+.094*random()**3});
 }
 for(let i=0;i<2350;i++){
  const x=random()*24-14,z=random()*29-14.5;
  if(ground(x,z)<.14)continue;
  const inside=x>-8.07&&x<1.21&&z>-3.61&&z<3.3;
  if(inside){
   if(x>-5.4&&x<.34&&z>-.96&&z<2.35)continue;
   if(Math.hypot(x-hub.x,z-hub.z)<1.1||[...homes,...shelters,founder].some(p=>Math.hypot(x-p.x,z-p.z)<.73))continue;
  }
  grass.push({x,z,r:random()*.126+.073});
  if(inside||random()<.73||Math.hypot(x-homes[1].x,z-homes[1].z)<1.39)continue;
  const r=.87+random()*1.54;
  if(objects.some(o=>Math.hypot(x-o.x,z-o.z)<.72)||plants.some(p=>Math.hypot(x-p.x,z-p.z)<.61))continue;
  // 近岸的树冠在俯视镜头里会向上投影，不盖住田地和劳作队。
  const foreground=x>-5.9&&x<.86&&z>3.2;
  const height=foreground?Math.min(r,.73*(z-2.81)):r;
  plants.push({x,z,r:height,pine:x<-4&&random()<.63});
 }
 for(let i=0;i<106;i++){
  const z=random()*9.6-4.8,x=-5.11-random()*.91;
  if(Math.abs(z+.45)>.5&&!(x>-5.36&&z>0&&z<2.5))stones.push({x,z,r:.073+.24*random()});
 }
 const rock=new T.DodecahedronGeometry(1,1),points=rock.attributes.position;
 for(let i=0;i<points.count;i++){
  const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
  const k=1+.28*cos(7*x+2*z)*sin(4*y+3*z);
  points.setXYZ(i,k*x,k*y,k*z);
 }
 rock.computeVertexNormals();
 const mineral=bedrock();
 mineral.vertexColors=false;
 const boulders=new T.InstancedMesh(rock,mineral,stones.length);
 const stone=new T.Object3D(),stoneColor=new T.Color();
 stones.forEach(({x,z,r},i)=>{
  stone.position.set(x,ground(x,z)+r*.13,z);
  stone.rotation.set(random(),random()*6,random());
  stone.scale.set(r,.62*r,.84*r);stone.updateMatrix();boulders.setMatrixAt(i,stone.matrix);
  boulders.setColorAt(i,stoneColor.set(0xaca18c).multiplyScalar(.4+random()*.72));
 });
 boulders.receiveShadow=boulders.castShadow=true;group.add(boulders);
 flora.grow(group,plants,grass,[],ground,'河畔奠基');
 return plants;
}

export function createCamp(canvas){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.2,100);
 const lighting=valleyLight(renderer,scene),wet=createRiver(),mirror=riverMirror(wet,.016);
 const group=new T.Group(),patches=new Map([['camp',group]]);
 camera.layers.enable(1);
 const nature=createScenery(scene),flora=createBotany();
 const lots=homes.map(({x,z},i)=>({id:'cottage',variant:i===1?'farmstead':'cottage',x,z,
  y:ground(x,z)-.03,r:i===1?1.54:1.25,angle:[-.29,.16,.31][i],value:1}));
 const {annexes}=buildHamlets({seed:'渭水',cells:[],sites:{},neighbors:[]},lots,true);
 const plants=populate(group,flora,lots);
 landscape(group,wet,plants);
 scene.add(group,annexes);
 const road=mountainRoad(scene),actors=createActors(scene,ground,founder);
 const hall=createHall(scene,ground,hub),residents=createResidents(scene,ground);
 const farm=createFarm(scene,ground,plots,ditch);
 let config,moved=0,scale,width,height;
 const tilt=.86;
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
  // 奠基者、三块田和高地都需留在可点范围内，上下给操作栏留白。
  scale=Math.min(width/10.85,height/8.95);
  const cx=-2.81,cz=-.19;
  camera.position.set(cx,40*sin(tilt),cz+40*cos(tilt));camera.lookAt(cx,0,cz);
  camera.left=-width/(2*scale);camera.right=-camera.left;
  camera.top=height/(2*scale);camera.bottom=-camera.top;
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  lighting.frame(cx,cz,10.6);
 }
 function screen({x,z},rise=0){
  const p=new T.Vector3(x,ground(x,z)+rise,z).project(camera);
  return {x:(1+p.x)*width/2,y:(1-p.y)*height/2,scale};
 }
 // 正交镜头沿 z 轴俯视，同一屏幕像素对应固定的 x。
 // 在地形高程范围内沿视线二分取交点，避免把高地上的指令投到山下。
 function unproject(px,py){
  const p=new T.Vector3(2*px/width-1,1-2*py/height,0).unproject(camera);
  const slope=cos(tilt)/sin(tilt),base=p.z-p.y*slope;
  let low=-.34,high=3;
  for(let i=0;i<18;i++){
   const y=(low+high)*.5;
   if(ground(p.x,base+y*slope)>y)low=y;
   else high=y;
  }
  return point(p.x,base+(low+high)*.5*slope);
 }
 function draw(state,selected){
  const {time}=state;
  if(moved!==state.moved){
   moved=state.moved;
   lots.forEach((lot,i)=>{
    const {x,z}=i<moved?shelters[i]:homes[i];
    Object.assign(lot,{x,z,y:ground(x,z)-.03});
    annexes.children[i].position.set(x,lot.y,z);
   });
   nature.invalidate();
  }
  if(hall.sync(group.userData.objects,state.founded))nature.invalidate();
  nature.update(patches,-2,0,20,20,time,config.aniso);
  hall.update(state);
  annexes.children.forEach((mesh,i)=>mesh.visible=!lots[i].modelReady);
  road(state.trail);farm.update(state.fields,state.drain,time);
  actors.update(time,state.party,selected==='chief');
  residents.update(time,state.units,selected);
  flora.update(time);wet.uniforms.sec.value=time;
  mirror.update(renderer,scene,camera,config.quality,patches);
  lighting.draw(camera,config.quality,time);
 }
 return {resize,screen,unproject,draw,release(){lighting.release();mirror.dispose()}};
}
