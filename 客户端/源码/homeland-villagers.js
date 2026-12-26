import {buildingScale,facilityRadius} from './homeland-dimensions.js';
import * as T from 'three';
import {peopleScale} from './homeland-scale.js';
import {crosses} from './homeland-lots.js';
import {houseRadius} from './homeland-march.js';
import {onPlot} from './homeland-meadow.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {civilianModels} from './homeland-civilian-models.js';

const skin=0xc28456,hair=0x291f1a,flax=0xfcdfa5,leather=0x5f3827;
const {sin,cos,abs}=Math;
const distance=(p,x,z)=>Math.hypot(p.x-x,p.z-z);

// 身体、手臂和腿各自合并网格，动作绕髋关节和肩关节摆动。
export function figures(group,capacity){
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.91});
 const parts=[],batches=[];
 function part(shape,tint,x,y,z,tilt=0){
  shape.rotateZ(tilt).translate(x,y,z);
  const color=new T.Color(tint),n=shape.attributes.position.count;
  const rgb=new T.BufferAttribute(new Float32Array(n*3),3);
  for(let i=0;i<n;i++)rgb.setXYZ(i,color.r,color.g,color.b);
  shape.setAttribute('color',rgb);parts.push(shape);
 }
 function oval(tint,x,y,z,w,h,d){
  part(new T.SphereGeometry(1,8,6).scale(w,h,d),tint,x,y,z);
 }
 function rod(tint,x,y,z,top,base,h,tilt=0,aspect=1){
  part(new T.CylinderGeometry(top,base,h,9).scale(1,1,aspect),tint,x,y,z,tilt);
 }
 function batch(name,n){
  const mesh=new T.InstancedMesh(mergeGeometries(parts),material,n);
  parts.length=0;
  mesh.name=name;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.castShadow=mesh.receiveShadow=true;
  batches.push(mesh);group.add(mesh);
  return mesh;
 }
 function dress(woman){
  const cloth=woman?0xb65533:0x476970,hem=woman?0x703a31:0x334547;
  // 长裳和短褐的衽缘、衣带和下摆。
  const bottom=woman?-.283:-.126;
  rod(woman?0x863d29:cloth,0,(bottom+.109)/2,0,.106,.176,.109-bottom,0,.71);
  rod(hem,0,bottom,0,.175,.182,.039,0,.71);
  rod(flax,0,bottom+.032,0,.171,.174,.014,0,.71);
  rod(cloth,0,.201,0,.159,.105,.233,0,.682);
  rod(flax,.044,.272,.092,.017,.018,.129,-.68);
  rod(flax,-.025,.239,.094,.018,.016,.216,.66);
  rod(leather,0,.101,0,.121,.126,.051,0,.79);
  oval(0xcd9a57,0,.101,.095,.039,.023,.008);
  rod(skin,0,.33,0,.055,.067,.1);
  oval(hair,0,.458,-.021,.112,.131,.108);
  oval(skin,0,.43,.034,.094,.116,.099);
  for(const side of [-1,1])oval(hair,side*.039,.439,.123,.012,.008,.008);
  oval(skin,0,.413,.127,.014,.015,.013);
  if(woman){
   oval(hair,0,.531,-.082,.104,.094,.086);
   rod(0xdaac62,.012,.569,-.061,.01,.011,.285,1.28);
   oval(0xc2d8b3,.136,.526,-.058,.025,.026,.021);
  }else{
   rod(0x9c6834,0,.51,0,.167,.191,.032);
   rod(0xdca858,0,.578,0,.042,.19,.113);
   rod(leather,0,.633,0,.029,.047,.027);
  }
  const body=batch(woman?'村民 · 挽髻长裳':'村民 · 笠帽短褐',capacity);
  rod(cloth,0,-.1,0,.074,.057,.238);
  rod(flax,0,-.209,0,.058,.06,.029);
  oval(skin,0,-.261,.022,.038,.064,.039);
  const arm=batch('村民 · 衣袖',2*capacity);
  return {body,arm};
 }
 const men=dress(false),women=dress(true);
 rod(0x604637,0,-.165,0,.069,.047,.336);
 rod(0xd2af73,0,-.322,0,.047,.048,.086);
 oval(leather,0,-.392,.029,.054,.036,.092);
 const leg=batch('村民 · 足履',2*capacity);
 rod(0xbb8141,0,.02,0,.105,.078,.202);
 for(let i=0;i<5;i++)rod(i%2?flax:0x7d512e,0,-.052+i*.039,0,.086+i*.005,.086+i*.005,.012);
 oval(0xedd285,0,.12,0,.101,.038,.099);
 const basket=batch('村民 · 竹篓',capacity);
 return {men,women,leg,basket,batches};
}

// 先按原有院落和河岸选位，玩家选址后再根据实际占地让路。
function places({homes,shelters,hub,founder,ground,west,passable},moved){
 const houses=homes.map((h,i)=>i<moved?shelters[i]:h);
 const options=[];
 function open(x,z){
  if(x>west(z)-.37||distance(founder,x,z)<.56||ground(x,z)<.121||!passable(x,z,true))return false;
  if(abs(x-hub.x)<1.22*buildingScale&&abs(z-hub.z)<1.17*buildingScale)return false;
  if(houses.some((h,i)=>distance(h,x,z)<(i===1?.91:.79)*buildingScale))return false;
  return true;
 }
 function add(x,z,yaw,walk=0){
  if(!open(x,z))return;
  const r=walk&&open(x-walk,z)&&open(x+walk,z)?walk:0;
  options.push({x,z,yaw,r});
 }
 for(const i of [0,2,1]){
  const h=houses[i];
  if(i<moved){
   add(h.x+.33,h.z+.8,-.51);
   add(h.x-.47,h.z+.745,.79);
  }else if(i!==1){
   // 后排民居的门口在厅堂屋脊背后，住户改在村道上活动。
   add(h.x-.33,h.z+.853,.63,.15);
   add(h.x+.424,h.z+.82,-.65);
  }
 }
 for(const dx of [-.9,.9])add(hub.x+dx,hub.z+1.211,-.97*dx,.23);
 for(const z of [-1.37,1.324,-2.23,1.879,-.734])add(Math.min(.49,west(z)-.445),z,-.56);
 // 迁居后原宅地留作晒场，新址只在已有住户的屋前安排人手。
 for(let i=0;i<moved;i++){
  const h=homes[i],s=shelters[i];
  if(i!==1){
   add(h.x-.34,h.z+.06,.94,.168);
   add(h.x+.35,h.z-.27,-.58);
  }
  for(let j=0;j<11;j++){
   const a=j*2.4,x=s.x+.99*cos(a),z=s.z+.99*sin(a);
   if(x> -8.15&&x< -6.62&&z> -3.21&&z<2.81)add(x,z,-a+.74);
  }
 }
 // 低差异序列提供宽松分散的候选点。选位时先留足间距，再在村道补位。
 for(let i=1;i<=320;i++){
  const x=-5.07+(i*.754877666%1)*5.68,z=-3.16+(i*.569840291%1)*5.91;
  if(z< -1&&x<hub.x+1.2&&x>hub.x-1.2)continue;
  if(houses.some(h=>abs(x-h.x)<.61&&z<h.z))continue;
  add(x,z,1.43*sin(i*5.3));
 }
 for(let i=0;i<11;i++){
  add(-.68-i*.434,-.273-.114*sin(i),sin(i*3.72)*1.525,.14);
  add(-.84-i*.417,.303+.044*cos(i),cos(i*2.91)*1.476);
 }
 // 屋前和路口被队伍占用时，尚有近岸与坡脚可供劳作。
 for(const z of [-.94,-.538,-.212,.192])add(-4.971,z,.862);
 add(.399,.474,-.917);
 return options;
}

function outpostPlaces(group,land,site){
 // 以村寨的实际朝向放置院里两人，门外留出村道；外圈在围栏与树林之间。
 const angle=group.getObjectByName(site.name)?.rotation.y??0;
 const spots=[];
 function add(u,w,yaw,walk=0){
  const x=site.x+(u*cos(angle)+w*sin(angle))*buildingScale,z=site.z+(w*cos(angle)-u*sin(angle))*buildingScale;
  if(!land.passable(x,z,true)||land.ground(x,z)<.09)return;
  const canWalk=walk&&land.passable(x-walk,z,true)&&land.passable(x+walk,z,true);
  spots.push({x,z,yaw:angle+yaw,r:canWalk?walk:0});
 }
 add(-.164,.365,.41);add(.006,.884,-.49);
 for(let i=0;i<40;i++){
  const a=(i*13%40)*Math.PI/20,r=1.412+.065*cos(9*a);
  add(sin(a)*r,cos(a)*r,1.36*sin(2*a+.8),i%5===0?.07:0);
  const b=a+.12,d=1.855+.064*sin(7*b);
  add(sin(b)*d,cos(b)*d,1.73*cos(b*5),i%4===0?.074:0);
 }
 return spots;
}

function createFigures(group,land,name,capacity){
 const crowd=new T.Group();
 crowd.name=name;crowd.visible=false;group.add(crowd);
 const {men,women,leg,basket,batches}=figures(crowd,capacity);
 const closeUp=civilianModels(crowd,land,capacity);
 const pivot=new T.Object3D(),joint=new T.Object3D(),part=new T.Object3D();
 const world=new T.Matrix4(),base=new T.Matrix4(),color=new T.Color();
 const tones=[0xfff6e1,0xf7ecff,0xffdfbe,0xddd7ed];
 function limb(mesh,x,y,z,pitch,roll){
  part.position.set(x,y,z);part.rotation.set(pitch,0,roll);part.updateMatrix();
  mesh.setMatrixAt(mesh.count++,world.multiplyMatrices(base,part.matrix));
 }
 function draw(i,woman,p,time,view){
  const {body,arm}=woman?women:men;
  const phase=1.97*i,cycle=(.75+.037*(i%5))*time+phase;
  const x=p.x+(p.r||0)*sin(cycle),z=p.z;
  const walking=p.r>0,speed=walking?abs(cos(cycle)):0;
  const convoy=p.moving!==undefined;
  const stride=(p.moving ? .43 : .284*speed)*sin(time*9.1+phase);
  const work=convoy?0:(1-speed)*(.5+.5*sin(2.46*cycle));
  const yaw=convoy?p.yaw:walking?1.54*Math.tanh(5*cos(cycle)):p.yaw+.15*sin(cycle);
  const scale=peopleScale*((woman?.414:.43)+.009*cos(i*4));
  const tone=tones[(i>>1)%tones.length];
  if(closeUp.draw(view,{x,z,yaw,woman,tone,height:scale*1.054,phase:time*9.1+phase,
   gait:p.moving?1:.66*speed,lean:.045*sin(cycle)+work}))return;
  pivot.position.set(x,land.ground(x,z)+scale*(.425-.043*abs(stride)),z);
  pivot.rotation.y=yaw;pivot.scale.setScalar(scale);pivot.updateMatrix();
  base.copy(pivot.matrix);
  for(const side of [-1,1])limb(leg,side*.065,0,0,side*stride,0);
  joint.rotation.set(.063+.352*work,.042*sin(cycle),.022*sin(3*cycle));
  joint.updateMatrix();base.multiply(joint.matrix);
  body.setColorAt(body.count,color.set(tone));
  body.setMatrixAt(body.count++,base);
  for(const side of [-1,1]){
   arm.setColorAt(arm.count,color);
   limb(arm,.146*side,.264,0,-.24-side*stride-.55*work,side*.21);
  }
  if(i%3!==1)limb(basket,0,.151,-.185,-.081,0);
 }
 function clear(){
  closeUp.clear();
  for(const m of batches)m.count=0;
  crowd.visible=false;
 }
 function finish(){
  crowd.visible=closeUp.finish()||leg.count>0;
  for(const m of batches){
   m.instanceMatrix.needsUpdate=true;
   if(m.instanceColor)m.instanceColor.needsUpdate=true;
   m.computeBoundingSphere();
  }
 }
 clear();
 return {draw,clear,finish};
}

function createCrowd(group,land,name,capacity,scaleFactor){
 const {clear,draw,finish}=createFigures(group,land,name+' · 村中百姓',capacity);
 // 男女分别编号。每次训练只移除该性别最后一人，不挪动其他人的位置。
 const occupied=new Array(capacity*2);
 const reserved=new Map();
 let previous,sites=[];
 return function update(options,population,time,units=[],party,state={},view){
  clear();
  if(!population||!(population.men+population.women))return;
  if(options!==previous){previous=options;occupied.fill(null)}
  // 选址、撤销或截短一条沟才重新检查地块。逐帧只需避让移动中的队伍。
  const next=[...(state.plots??[]),...(state.canals??[]),...(state.houses??[]),...(state.facilities??[])];
  for(const town of state.outposts??[])next.push(...town.plots);
  if(next.length!==sites.length||next.some((p,i)=>p!==sites[i])){
   sites=next;reserved.clear();
  }
  function blocked(p){
   const {x,z,r}=p;
   if(!reserved.has(p))reserved.set(p,sites.some(site=>{
    if(site.path)return crosses(x,z,site.path,r+.21)||
      site.inlet&&crosses(x,z,[site.inlet,site.path[0]],r+.21);
    if(site.site)return distance(site.site,x,z)<r+(site.site.kind?facilityRadius:houseRadius);
    return onPlot(x,z,r+.13,site);
   }));
   return reserved.get(p)||party&&distance(party,x,z)<r+.43||units.some(u=>distance(u,x,z)<r+.38);
  }
  const free=(p,gap)=>!blocked(p)&&!occupied.some(q=>q&&distance(q,p.x,p.z)<gap+p.r+q.r);
  for(let i=0;i<occupied.length;i++){
   const woman=i%2===1;
   if((i>>1)>=(woman?population.women:population.men)){occupied[i]=null;continue}
   if(!occupied[i]||blocked(occupied[i])){
    occupied[i]=options.find(p=>free(p,.516*scaleFactor))||options.find(p=>free(p,.335*scaleFactor));
   }
   if(occupied[i])draw(i,woman,occupied[i],time,view);
  }
  // 只写当帧的避让表，不把常住百姓塞进行军单位名册。
  if(view&&units!==state.units)for(const p of occupied)if(p)units.push(p);
  finish();
 };
}

// 开拓者在前，村民在后交错随行。靠近河岸、院落时优先向队伍两侧收拢。
function formation(group,land,state,unit,occupied){
 const {men,women}=unit.passengers,yaw=unit.yaw||0,dx=sin(yaw),dz=cos(yaw);
 const nearby=(group.userData.objects||[]).filter(o=>
  (o.id==='council'||o.id==='cottage'||o.id==='tower')&&distance(o,unit.x,unit.z)<4);
 const places=[];
 function tryPlace(side,back,gap=.33){
  const x=unit.x+side*dz-back*dx,z=unit.z-side*dx-back*dz;
  if(!land.passable(x,z,true)||occupied.some(o=>distance(o,x,z)<gap))return;
  if(state.facilities?.some(f=>distance(f.site,x,z)<facilityRadius))return;
  if(nearby.some(o=>distance(o,x,z)<.55*o.r+.09))return;
  if(state.houses?.some(h=>distance(h.site,x,z)<houseRadius))return;
  const p={x,z,yaw,moving:!!unit.moving};
  occupied.push(p);places.push(p);
 }
 const count=men+women;
 for(let row=0;row<4&&places.length<count;row++){
  for(const side of [-.46,.46,0]){
   tryPlace(side,.46+row*.44+(side?0:.13));
   if(places.length===count)break;
  }
 }
 // 满员通过狭窄浅滩时，先尝试正常间距，再缩短间距排成窄队。
 for(const step of [.42,.28]){
  for(let ring=1;ring*step<=2.53&&places.length<count;ring++){
   for(let i=0;i<6*ring&&places.length<count;i++){
    const a=(i%2?-1:1)*Math.ceil(i/2)*Math.PI/(3*ring);
    tryPlace(step*ring*sin(a),step*ring*cos(a),step*.8);
   }
  }
 }
 return places;
}

export function createConvoys(group,land){
 // 只为视野内的随行者分配实例。解散、落户或调离时清空，后续队伍复用。
 const batches=[],capacity=24;
 return function update(state,view){
  for(const batch of batches)batch.clear();
  const occupied=state.units.slice();
  let total=0;
  for(const u of state.units){
   if(u.id!==2||!u.passengers)continue;
   if(abs(u.x-view.x)>view.w/2+1||abs(u.z-view.z)>view.h/2+4)continue;
   const places=formation(group,land,state,u,occupied);
   let {men,women}=u.passengers;
   for(let i=0;i<places.length;i++){
    const index=Math.floor(total/capacity);
    batches[index]??=createFigures(group,land,'开拓者 · 随行平民',capacity);
    const woman=!men||!!women&&i%2===1;
    if(woman)women--;else men--;
    batches[index].draw(i,woman,places[i],state.time,view);
    total++;
   }
  }
  for(let i=0;i*capacity<total;i++)batches[i].finish();
  return occupied;
 };
}

export function createVillagers(group,land){
 const update=createCrowd(group,land,'苇湾',36,.94);
 let previous=-1,options;
 return (state,occupied=state.units,view)=>{
  const {time,population,founded,moved=0,party}=state;
  if(founded&&moved!==previous){options=places(land,moved);previous=moved}
  update(options,founded?population:null,time,occupied,party,state,view);
 };
}

export function createOutpostVillagers(group,land,site){
 const options=outpostPlaces(group,land,site);
 const update=createCrowd(group,land,site.name,24,.81);
 return (population,time,units,state,view)=>update(options,population,time,units,null,state,view);
}
