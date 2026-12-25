import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const skin=0xc28456,hair=0x291f1a,flax=0xfcdfa5,leather=0x5f3827;
const {sin,cos,abs}=Math;
const outside=8; // 男女各有八个户外位置，其余人口在屋内。
const distance=(p,x,z)=>Math.hypot(p.x-x,p.z-z);

// 身体、手臂和腿各自合并网格，动作绕髋关节和肩关节摆动。
function figures(group){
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
  const body=batch(woman?'村民 · 挽髻长裳':'村民 · 笠帽短褐',outside);
  rod(cloth,0,-.1,0,.074,.057,.238);
  rod(flax,0,-.209,0,.058,.06,.029);
  oval(skin,0,-.261,.022,.038,.064,.039);
  const arm=batch('村民 · 衣袖',2*outside);
  return {body,arm};
 }
 const men=dress(false),women=dress(true);
 rod(0x604637,0,-.165,0,.069,.047,.336);
 rod(0xd2af73,0,-.322,0,.047,.048,.086);
 oval(leather,0,-.392,.029,.054,.036,.092);
 const leg=batch('村民 · 足履',4*outside);
 rod(0xbb8141,0,.02,0,.105,.078,.202);
 for(let i=0;i<5;i++)rod(i%2?flax:0x7d512e,0,-.052+i*.039,0,.086+i*.005,.086+i*.005,.012);
 oval(0xedd285,0,.12,0,.101,.038,.099);
 const basket=batch('村民 · 竹篓',2*outside);
 return {men,women,leg,basket,batches};
}

// 屋前、地头、沟边各留一段可活动的路，农田即使尚未开垦也不占用。
function places({homes,shelters,hub,founder,ground,plots,ditch,west},moved){
 const houses=homes.map((h,i)=>i<moved?shelters[i]:h);
 const options=[];
 function open(x,z){
  if(x>west(z)-.37||distance(founder,x,z)<.56||ground(x,z)<.121)return false;
  if(abs(x-hub.x)<1.22&&abs(z-hub.z)<1.17)return false;
  if(houses.some((h,i)=>distance(h,x,z)<(i===1?.91:.79)))return false;
  if(plots.some(p=>abs(x-p.x)<p.w*.5+.13&&abs(z-p.z)<p.d*.5+.23))return false;
  for(let i=1;i<ditch.length;i++){
   const a=ditch[i-1],b=ditch[i];
   if(x>=a.x&&x<=b.x&&abs(z-a.z-(b.z-a.z)*(x-a.x)/(b.x-a.x))<.18)return false;
  }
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
 for(const [i,p] of plots.entries()){
  const z=p.z+p.d*.5+.268;
  add(p.x+.126,z,i===0?1.89:-1.97,.315);
 }
 for(const dx of [-.9,.9])add(hub.x+dx,hub.z+1.211,-.97*dx,.23);
 for(const z of [-1.37,1.324,-2.23,1.879,-.734])add(Math.min(.49,west(z)-.445),z,-.56);
 for(const p of plots){
  add(p.x-.43,p.z+p.d*.5+.266,.63);
  add(p.x+.61,p.z+p.d*.5+.251,-.49);
 }
 for(let i=0;i<11;i++){
  add(-.68-i*.434,-.273-.114*sin(i),sin(i*3.72)*1.525,.14);
  add(-.84-i*.417,.303+.044*cos(i),cos(i*2.91)*1.476);
 }
 // 屋前和路口被队伍占用时，尚有近岸、田埂与坡脚可供劳作。
 for(const p of plots){
  for(const dx of [-.33,.29])add(p.x+dx,p.z+p.d*.5+.276,.58);
 }
 for(const z of [-.94,-.538,-.212,.192])add(-4.971,z,.862);
 add(.399,.474,-.917);
 return options;
}

export function createVillagers(group,land){
 const crowd=new T.Group();
 crowd.name='苇湾 · 村中百姓';crowd.visible=false;group.add(crowd);
 const {men,women,leg,basket,batches}=figures(crowd);
 const pivot=new T.Object3D(),joint=new T.Object3D(),part=new T.Object3D();
 const world=new T.Matrix4(),base=new T.Matrix4(),color=new T.Color();
 const tones=[0xfff6e1,0xf7ecff,0xffdfbe,0xddd7ed];
 const occupied=new Array(outside*2);
 let previous=-1,options;
 function limb(mesh,x,y,z,pitch,roll){
  part.position.set(x,y,z);part.rotation.set(pitch,0,roll);part.updateMatrix();
  mesh.setMatrixAt(mesh.count++,world.multiplyMatrices(base,part.matrix));
 }
 function draw(i,woman,p,time){
  const {body,arm}=woman?women:men;
  const phase=1.97*i,cycle=(.75+.037*(i%5))*time+phase;
  const x=p.x+p.r*sin(cycle),z=p.z;
  const walking=p.r>0,speed=walking?abs(cos(cycle)):0;
  const stride=.284*speed*sin(time*9.1+phase);
  const work=(1-speed)*(.5+.5*sin(2.46*cycle));
  const yaw=walking?1.54*Math.tanh(5*cos(cycle)):p.yaw+.15*sin(cycle);
  const scale=(woman?.43:.453)+.017*cos(i*4);
  pivot.position.set(x,land.ground(x,z)+scale*(.425-.043*abs(stride)),z);
  pivot.rotation.y=yaw;pivot.scale.setScalar(scale);pivot.updateMatrix();
  base.copy(pivot.matrix);
  for(const side of [-1,1])limb(leg,side*.065,0,0,side*stride,0);
  joint.rotation.set(.063+.352*work,.042*sin(cycle),.022*sin(3*cycle));
  joint.updateMatrix();base.multiply(joint.matrix);
  body.setColorAt(body.count,color.set(tones[(i>>1)%tones.length]));
  body.setMatrixAt(body.count++,base);
  for(const side of [-1,1]){
   arm.setColorAt(arm.count,color);
   limb(arm,.146*side,.264,0,-.24-side*stride-.55*work,side*.21);
  }
  if(i%3!==1)limb(basket,0,.151,-.185,-.081,0);
 }
 return function update({time,population,founded,moved,party,units}){
  crowd.visible=!!(founded&&population);
  if(!crowd.visible)return;
  if(moved!==previous){
   options=places(land,moved);previous=moved;
   occupied.fill(null);
  }
  for(const m of batches)m.count=0;
  // 只让被队伍占用位置的村民让路，其余人保持原来的活动范围。
  const blocked=({x,z,r})=>party&&distance(party,x,z)<r+.43||units.some(u=>distance(u,x,z)<r+.38);
  const free=(p,gap)=>!blocked(p)&&!occupied.some(q=>q&&distance(q,p.x,p.z)<gap+p.r+q.r);
  for(let i=0;i<occupied.length;i++){
   const woman=i%2===1;
   if((i>>1)>=(woman?population.women:population.men)){occupied[i]=null;continue}
   if(!occupied[i]||blocked(occupied[i])){
    occupied[i]=options.find(p=>free(p,.514))||options.find(p=>free(p,.324));
   }
   if(occupied[i])draw(i,woman,occupied[i],time);
  }
  for(const m of batches){
   m.instanceMatrix.needsUpdate=true;
   if(m.instanceColor)m.instanceColor.needsUpdate=true;
   m.computeBoundingSphere();
  }
 };
}
