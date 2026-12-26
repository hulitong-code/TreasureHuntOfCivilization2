import {wicker,babyBatch} from './homeland-swaddle.js';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {ageSeconds,adultAge} from './homeland-family.js';
import {civilianModels} from './homeland-civilian-models.js';
import {peopleScale} from './homeland-scale.js';
import {buildingScale,houseRadius} from './homeland-dimensions.js';

const {sin,cos,abs}=Math,limit=96;
const skin=0xd18d5d,hair=0x2b211d,flax=0xf6d89a,bark=0x603821,reed=0xbc803c;

// 各聚点共享同一套实例网格。衣襟、发饰与脸随躯干运动，四肢单独摆动。
function models(group){
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.91}),parts=[];
 function part(shape,tint,x,y,z,roll=0){
  shape.rotateZ(roll).translate(x,y,z);
  const color=new T.Color(tint),n=shape.attributes.position.count;
  const rgb=new T.BufferAttribute(new Float32Array(n*3),3);
  for(let i=0;i<n;i++)rgb.setXYZ(i,color.r,color.g,color.b);
  shape.setAttribute('color',rgb);parts.push(shape);
 }
 function oval(tint,x,y,z,w,h,d,roll=0){
  part(new T.SphereGeometry(1,8,5).scale(w,h,d),tint,x,y,z,roll);
 }
 function rod(tint,x,y,z,top,bottom,h,roll=0,depth=1){
  part(new T.CylinderGeometry(top,bottom,h,8).scale(1,1,depth),tint,x,y,z,roll);
 }
 function batch(name,n=limit){
  const mesh=new T.InstancedMesh(mergeGeometries(parts),material,n);
  parts.length=0;
  mesh.name='院前 · '+name;mesh.count=0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.frustumCulled=false; // 提交实例前已经逐宅按视野剔除。
  group.add(mesh);
  return mesh;
 }
 wicker(part);
 const cradle=batch('摇篮');
 // 网络载入和远景也保留襁褓的衣领、布带及黑发轮廓。
 oval(0x993925,.028,.09,0,.069,.042,.046);
 oval(0xe5ab61,.026,.09,0,.009,.043,.048,-.08);
 oval(flax,-.018,.104,0,.024,.039,.046,-.36);
 oval(hair,-.062,.112,-.004,.036,.033,.036);
 oval(skin,-.056,.123,.004,.032,.029,.032);
 for(const s of [-1,1])oval(hair,-.059,.149,.006+.012*s,.0016,.0017,.005);
 const wrapped=batch('襁褓');
 const baby=babyBatch(group,limit);

 function person(girl,teen){
  const cloth=girl?(teen?0xa94933:0xd4733b):(teen?0x376368:0x498b93);
  const hem=girl?0x763325:0x283f49,skirt=girl&&teen?-.239:-.118;
  rod(cloth,0,(skirt+.27)/2,0,.134,.169,.27-skirt,0,.72);
  rod(hem,0,skirt,0,.168,.17,.036,0,.72);
  rod(flax,0,skirt+.028,0,.169,.169,.012,0,.72);
  rod(bark,0,.052,0,.161,.166,.049,0,.74);
  rod(flax,.051,.224,.096,.015,.015,.147,-.68);
  rod(flax,-.018,.189,.106,.016,.016,.225,.66);
  rod(skin,0,.303,0,.064,.066,.083);
  const r=teen?.11:.135;
  oval(hair,0,.443,-.013,r*1.04,r*1.12,r);
  oval(skin,0,.414,.034,r*.926,r,.91*r);
  for(const s of [-1,1]){
   oval(hair,s*r*.385,.421,r*1.077,.012,.009,.009);
   oval(skin,s*r*.96,.397,.013,.024,.034,.024);
  }
  if(girl&&!teen){
   for(const s of [-1,1]){
    oval(hair,s*.114,.537,-.017,.067,.062,.065);
    oval(0xeb4f23,s*.127,.527,.043,.039,.017,.014,.38*s);
   }
  }else{
   oval(hair,0,.56,-.031,.067,.073,.067);
   rod(girl?0xd09b44:0xbe4724,0,.539,-.031,.069,.068,.022);
   if(girl)rod(flax,.019,.576,-.018,.013,.01,.246,1.34);
  }
  if(teen){
   // 少年斜挎小竹篓，避免与成年村民的斗笠和背篓混淆。
   rod(bark,0,.139,.118,.014,.014,.406,-.81);
   rod(reed,-.169,-.021,.052,.087,.062,.165,0,.76);
   for(const h of [-.056,.048])rod(flax,-.169,h,.052,.088,.086,.018,0,.76);
  }
  return batch(teen?(girl?'少女':'少年'):(girl?'女童':'男童'));
 }
 const young={men:person(false,false),women:person(true,false)};
 const youth={men:person(false,true),women:person(true,true)};
 rod(0xe6ba75,0,-.086,0,.064,.049,.208);
 rod(bark,0,-.176,0,.052,.053,.026);
 oval(skin,0,-.226,.017,.042,.067,.046);
 const arm=batch('衣袖',limit*2);
 rod(0x59473e,0,-.16,0,.069,.044,.315);
 rod(0xd2a15c,0,-.293,0,.052,.047,.067);
 oval(bark,0,-.349,.03,.055,.037,.093);
 const leg=batch('布履',limit*2);
 oval(0xbc4422,0,0,0,.066,.066,.066);
 rod(flax,0,0,0,.067,.067,.022);
 const toy=batch('布球');
 return {cradle,baby,wrapped,young,youth,arm,leg,toy};
}

// 镜头从南侧俯视，优先选两侧山墙边，避免南面的树冠和门口队伍遮住摇篮。
const offsets=[[.859,.106,.035],[-.859,.106,.035],[-.844,-.276,.034],[.844,-.276,.034],
 [0,.464,0],[.553,.668,.05],[-.553,.668,.05],[.354,.857,.05],[-.354,.857,.05]];

export function createChildren(group,land){
 const crowd=new T.Group();
 crowd.name='院前孩童';crowd.visible=false;group.add(crowd);
 const closeUp=civilianModels(crowd,land,limit);
 const yards=new WeakMap(),places=new WeakMap(),occupied=[];
 const pivot=new T.Object3D(),part=new T.Object3D(),base=new T.Matrix4(),pose=new T.Matrix4();
 let figures;
 function choose(child,state,neighbors){
  const {house}=child,{site}=house;
  let spots=yards.get(house);
  if(!spots){
   // 侧院随墙面内收，沿墙保留摇篮与孩童之间的纵向间距。
   spots=offsets.map(([dx,dz,r])=>({x:site.x+dx*buildingScale,z:site.z+dz*(abs(dx)>.8?1:buildingScale),dx,r}))
    .filter(({x,z})=>land.ground(x,z)>.1&&(!land.passable||land.passable(x,z,true)));
   yards.set(house,spots);
  }
  function free(p){
   for(const q of occupied)if((q.x-p.x)**2+(q.z-p.z)**2<.32**2)return false;
   for(const u of neighbors){
    const x=u.x-p.x,z=u.z-p.z;
    // 门口的劳作队有三个人，正后方也容易被队旗和人物遮住。
    if(x*x+z*z<(u.id===6?.5:.33+(u.r||0))**2||abs(x)<.26&&z>0&&z<.84)return false;
   }
   for(const h of state.houses)if(h!==house&&(h.site.x-p.x)**2+(h.site.z-p.z)**2<(houseRadius+.1)**2)return false;
   return true;
  }
  const last=places.get(child);
  if(last&&free(last))return last;
  const p=spots.find(free);
  if(p)places.set(child,p);
  return p;
 }
 function limb(batch,x,y,z,pitch,roll){
  part.position.set(x,y,z);part.rotation.set(pitch,0,roll);part.updateMatrix();
  batch.setMatrixAt(batch.count++,pose.multiplyMatrices(base,part.matrix));
 }
 function draw(child,p,age,time,view){
  const {cradle,young,youth,arm,leg,toy}=figures;
  const phase=child.id*2.31+child.house.site.x,cycle=time*1.82+phase;
  const x=p.x+(age<2?0:p.r*sin(cycle)),z=p.z;
  const ground=land.ground(x,z)+(p.dx===0?.025:.003);
  if(age<2){
   pivot.position.set(x,ground+.003,z);
   pivot.scale.setScalar(peopleScale*(.97+.06*age));
   pivot.rotation.set(.061*sin(cycle),-.37*p.dx,0);pivot.updateMatrix();
   cradle.setMatrixAt(cradle.count++,pivot.matrix);
   if(!figures.baby(view,pivot.matrix)){
    const wrap=figures.wrapped;
    wrap.setMatrixAt(wrap.count++,pivot.matrix);
   }
   return;
  }
  const teen=age>=12,body=(teen?youth:young)[child.sex];
  const scale=peopleScale*(.192+.239*(age-2)/(adultAge-2));
  const yaw=-.7*p.dx+.32*cos(cycle);
  const t=(time*.87+.5+.5*sin(phase))%1,flight=4*t*(1-t);
  const tone=child.sex==='women'?(teen?0xde7054:0xffb184):(teen?0x92c5cc:0x9ddbdd);
  if(closeUp.draw(view,{x,z,yaw,age,tone,flight,height:scale,phase:5*cycle,
   gait:p.r?.56*abs(cos(cycle)):0,lean:.2+.25*sin(cycle)})){
   if(!teen){
    pivot.position.set(x,ground,z);
    pivot.scale.setScalar(scale);pivot.rotation.set(0,yaw,0);pivot.updateMatrix();
    base.copy(pivot.matrix);
    limb(toy,.13*flight,.59+.86*flight,.225,2*t,3*t);
   }
   return;
  }
  const stride=p.r?.25*sin(5*cycle)*abs(cos(cycle)):0;
  const bounce=teen?0:.036*abs(sin(cycle*2));
  pivot.scale.setScalar(scale);
  pivot.position.set(x,ground+scale*(.386+bounce-.16*stride*stride),z);
  pivot.rotation.set(0,yaw,0);pivot.updateMatrix();
  base.copy(pivot.matrix);
  for(const side of [-1,1])limb(leg,.067*side,0,0,side*stride,0);
  part.position.set(0,0,0);
  part.rotation.set(.045+.066*sin(cycle),.13*sin(cycle*1.37),.033*cos(cycle));
  part.updateMatrix();base.multiply(part.matrix);
  body.setMatrixAt(body.count++,base);
  // 小孩双手抛接布球，弧顶速度最低。少年改为挎篓散步。
  for(const side of [-1,1]){
   const pitch=teen?-.31-side*stride:-1.12-.56*sin(flight*3);
   limb(arm,.139*side,.242,0,pitch,side*(teen?.2:-.34));
  }
  if(!teen)limb(toy,.13*flight,.163+.86*flight,.226,2*t,3*t);
 }
 return (state,view,neighbors=state.units)=>{
  crowd.visible=false;
  closeUp.clear();
  for(const mesh of crowd.children)mesh.count=0;
  if(!state.founded||view.w>26)return;
  occupied.length=0;
  function town(t){
   for(const child of t.children){
    if(occupied.length===limit)return;
    const {house}=child,{x,z}=house.site;
    if(house.progress!==1||abs(x-view.x)>view.w/2+1||abs(z-view.z)>view.h/2+3)continue;
    // 与家庭计时使用相同的容差，避免刚到生日的一帧仍显示上个阶段。
    const age=(state.time-child.born+1e-8)/ageSeconds;
    if(age<0||age>=adultAge)continue;
    const spot=choose(child,state,neighbors);
    if(!spot)continue;
    occupied.push(spot);
    figures??=models(crowd);
    draw(child,spot,age,state.time,view);
   }
  }
  town(state);
  for(const t of state.outposts)town(t);
  crowd.visible=occupied.length>0;
  closeUp.finish();
  for(const mesh of crowd.children){
   if(mesh.morphTexture)continue;
   mesh.visible=mesh.count>0;
   if(!mesh.visible)continue;
   mesh.instanceMatrix.clearUpdateRanges();
   mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
   mesh.instanceMatrix.needsUpdate=true;
  }
 };
}
