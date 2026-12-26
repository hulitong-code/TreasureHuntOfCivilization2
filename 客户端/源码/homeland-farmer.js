import * as T from 'three';
import {companyModels} from './company-models.js';
import {unitScale} from './homeland-scale.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const {sin,cos,sqrt,PI}=Math;
const flax=0xf6d6a3,skin=0xd79770,hair=0x261b18,band=0xde5317,cloth=0x994023;
const leather=0x613222,wood=0x77462c,sage=0x44756b;

// 将保持相对静止的衣物、饰物及工具烘成带顶点色的网格。
function tailor(){
 const parts=[],up=new T.Vector3(0,1,0);
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.83});
 function add(g,tint,x=0,y=0,z=0){
  const p=g.attributes.position,c=new T.Color();
  const colors=new T.BufferAttribute(new Float32Array(p.count*3),3);
  for(let i=0;i<p.count;i++){
   if(typeof tint==='function')tint(c,p.getX(i),p.getY(i),p.getZ(i));
   else c.set(tint);
   colors.setXYZ(i,c.r,c.g,c.b);
  }
  g.setAttribute('color',colors);
  g.translate(x,y,z);parts.push(g);
 }
 function oval(tint,x,y,z,w,h,d,n=12){
  add(new T.SphereGeometry(1,n,Math.ceil(n*.66)).scale(w,h,d),tint,x,y,z);
 }
 function rod(tint,x,y,z,top,bottom,h,depth=1,n=16){
  add(new T.CylinderGeometry(top,bottom,h,n).scale(1,1,depth),tint,x,y,z);
 }
 function beam(tint,from,to,r,s=r){
  const a=new T.Vector3(...from),b=new T.Vector3(...to),axis=b.clone().sub(a);
  const g=new T.CylinderGeometry(s,r,axis.length(),9);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,axis.normalize()));
  add(g,tint,...a.lerp(b,.5).toArray());
 }
 function cord(tint,r,...points){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  add(new T.TubeGeometry(path,points.length*3,r,6),tint);
 }
 function finish(parent,name){
  const object=new T.Mesh(mergeGeometries(parts),mat);
  parts.length=0;object.name=name;
  object.castShadow=object.receiveShadow=true;parent.add(object);
  return object;
 }
 return {add,oval,rod,beam,cord,finish};
}

// 眼眶、鼻梁、颧骨和下颌都按同一曲面放样，以便近景头像和地图共用模型。
function portrait({add,oval,rod,cord,beam,finish},chest){
 const head=new T.Group();
 chest.add(head);head.position.set(0,.324,.009);
 const exp=Math.exp;
 function depth(x,y){
  const u=Math.abs(x),k=1+Math.min(0,y/.084)*.19;
  const front=.074*sqrt(Math.max(0,1-(x/(.062*k))**2-(y/.084)**2));
  const bump=(x0,y0,a,b)=>exp(-(((u-x0)/a)**2+((y-y0)/b)**2));
  return front+.017*bump(0,-.018,.009,.029)+.008*bump(0,-.024,.012,.008)-
   .006*bump(.025,.002,.019,.01)+.005*bump(.027,-.019,.024,.017)+
   .006*bump(.008,-.046,.024,.012)+.01*bump(0,-.064,.021,.011);
 }
 const face=new T.SphereGeometry(1,88,70),p=face.attributes.position;
 for(let i=0;i<p.count;i++){
  const y=p.getY(i),x=p.getX(i)*.062*(1+Math.min(y,0)*.19);
  p.setXYZ(i,x,y*.084,p.getZ(i)>0?depth(x,y*.084):p.getZ(i)*.071);
 }
 face.computeVertexNormals();
 const blush=new T.Color(0xc9624f);
 add(face,(c,x,y)=>{
  const u=Math.abs(x),flush=exp(-(((u-.031)/.016)**2+((y+.023)/.012)**2));
  const socket=exp(-(((u-.024)/.022)**2+((y-.005)/.01)**2));
  c.set(0xdda682).lerp(blush,flush*.46).multiplyScalar(.96-.29*socket);
 });
 for(const side of [-1,1]){
  oval(skin,side*.055,-.013,-.001,.012,.019,.011);
  oval(0x8f523c,side*.059,-.014,.005,.008,.012,.006);
  oval(0xd19a51,side*.056,-.035,.005,.0038,.009,.0038);
  oval(0xa0c9b8,side*.056,-.044,.005,.0048,.006,.0048);
  // 眼睑微弯，虹膜高光偏向同一侧。
  const at=(u,y,h=0)=>[side*u,y,depth(u,y)+h];
  cord(0x41271f,.00167,at(.011,.013),at(.024,.016),at(.034,.015),at(.043,.011));
  cord(0x583328,.00125,at(.009,.012),at(.023,.0145),at(.034,.014));
  const eye=new T.SphereGeometry(1,48,22),v=eye.attributes.position;
  for(let j=0;j<v.count;j++){
   const x=side*.023+.012*v.getX(j),y=.004*v.getY(j)+.052*(Math.abs(x)-.023);
   v.setXYZ(j,x,y,depth(x,y)+.0027*v.getZ(j)+.0006);
  }
  eye.computeVertexNormals();
  add(eye,(c,x,y)=>{
   const r=Math.hypot(x-side*.023,y-.0007);
   c.set(r>.0056?0xe3c7a8:r<.003?0x141013:0x422722);
  });
  oval(0xfff9d9,...at(.023-.0014*side,.0015,.0034),.00085,.00085,.00085,7);
  cord(hair,.00112,at(.011,-.001,.0006),at(.022,.004,.0019),at(.03,.0038,.001),at(.037,.002));
  cord(0x975538,.00065,at(.014,.004),at(.022,.0075),at(.031,.007),at(.035,.005));
  cord(0xad6750,.00063,at(.014,-.003),at(.023,-.004),at(.031,-.0028));
  oval(0x8e4d39,...at(.0057,-.028,.0001),.0021,.0013,.0012);
  // 两鬓收至耳后，麻巾从斗笠下露出。
  oval(hair,side*.051,.019,.014,.014,.042,.029);
  for(let i=0;i<4;i++)cord(i===1?0x463028:hair,.0031,
   at(.012,.056),at(.037,.037+i*.003),[.056*side,.009+i*.002,.036],
   [.055*side,-.019+i*.005,.026]);
 }
 // 唇线贴合下颌，嘴角稍稍上扬。
 for(const upper of [true,false]){
  const lip=new T.SphereGeometry(1,32,14),v=lip.attributes.position;
  for(let i=0;i<v.count;i++){
   const u=v.getX(i),x=.018*u,taper=1-u*u;
   const y=-.043+.0031*u*u+(upper?.0016:-.0021)*taper+.0022*v.getY(i);
   v.setXYZ(i,x,y,depth(x,y)+.0006+.0024*v.getZ(i));
  }
  lip.computeVertexNormals();add(lip,upper?0xa5473a:0xc66153);
 }
 const edge=t=>[.018*t,-.043+.0031*t*t,depth(.018*t,-.043+.0031*t*t)+.0022];
 cord(0x662f26,.00069,edge(-1),edge(-.5),edge(0),edge(.5),edge(1));
 oval(hair,0,.006,-.029,.067,.084,.069,24);
 oval(hair,0,-.043,-.075,.044,.052,.036);
 oval(hair,0,.055,-.014,.07,.048,.081,28);
 rod(band,0,.044,-.007,.071,.07,.029,1.16,48);
 for(const h of [.033,.056])rod(h===.033?0xfab547:0x9e3823,0,h,-.007,.072,.071,.0025,1.16,48);
 for(let i=-12;i<=12;i++){
  const t=i*.081;
  beam(0xffbd6a,[.071*sin(t),.038,.082*cos(t)-.007],[.071*sin(t+.04),.042,.082*cos(t+.04)-.007],.00081);
 }
 cord(band,.013,[.037,.04,-.052],[.06,.014,-.086],[.099,-.056,-.063],[.115,-.096,-.072]);
 finish(head,'农耕者 · 橙巾与玉坠');
 // 竹骨从帽顶辐射至编织的笠沿。
 const brim=.176;
 const bamboo=new T.CylinderGeometry(.019,brim,.07,96,19);
 add(bamboo,(c,x,y,z)=>c.set(0xc69551).multiplyScalar(.97+.15*sin(41*Math.atan2(z,x)+870*y)+.11*cos(y*761)),0,.035,0);
 for(let i=0;i<9;i++){
  const r=brim-.018*i;
  add(new T.TorusGeometry(r,i?.00083:.0036,5,64).rotateX(PI/2),i?0xb07836:0xe4be76,0,.008*i,0);
 }
 for(let i=0;i<36;i++){
  const a=i*PI/18;
  beam(i%3?0xd5ad6a:0xa97340,[.034*cos(a),.065,.034*sin(a)],[brim*cos(a),0,brim*sin(a)],.00125);
  if(i%2===0)beam(0x895626,[.078*cos(a),-.001,.078*sin(a)],[brim*cos(a),-.001,brim*sin(a)],.0012);
 }
 rod(0x743f1e,0,.071,0,.015,.024,.009);
 const hat=finish(head,'农耕者 · 竹笠');
 hat.position.set(0,.053,-.016);hat.rotation.x=-.097;
 return head;
}

// 远处看不到眉眼和竹笠的编织纹，只保留髻、巾、笠和脸部轮廓。
function simplePortrait({oval,rod,finish},head){
 oval(skin,0,-.005,.012,.06,.078,.062);
 oval(hair,0,.009,-.025,.068,.084,.067);
 oval(hair,0,-.048,-.076,.039,.044,.039);
 rod(band,0,.043,-.007,.071,.07,.029,1.16);
 rod(0xca9758,0,.087,-.016,.019,.176,.07);
 rod(0x996731,0,.053,-.016,.176,.176,.008);
 finish(head,'农耕者 · 远景头饰');
}

function buildTemplate(){
 const model=new T.Group(),chest=new T.Group();
 model.name='农耕者';model.add(chest);
 chest.name='农耕者 · 上身';
 const tools=tailor(),{rod,beam,oval,cord,finish}=tools;
 const arms=[];
 for(const side of [-1,1]){
  rod(0x58412d,0,-.202,0,.048,.035,.328);
  rod(0xc5a478,0,-.302,0,.043,.037,.142);
  for(let i=0;i<3;i++)rod(0x795238,0,-.272-.035*i,0,.043,.044,.009);
  oval(leather,0,-.389,.017,.042,.032,.073);
  const leg=finish(model,'农耕者 · 绑腿');
  leg.position.set(.054*side,.421,0);
  oval(cloth,0,0,0,.057,.044,.057);
  beam(cloth,[0,0,0],[.031*side,-.13,.03],.058,.045);
  beam(flax,[.031*side,-.13,.03],[.033*side,-.15,.04],.047);
  beam(skin,[.033*side,-.149,.04],[.038*side,-.205,.129],.033,.024);
  oval(skin,.038*side,-.205,.133,.033,.03,.037);
  for(let j=0;j<4;j++)oval(skin,.034*side,-.229+j*.014,.158,.021,.009,.012,8);
  const arm=finish(chest,'农耕者 · 短袖');
  arm.position.set(.118*side,.199,0);arms.push(arm);
 }
 rod(sage,0,.313,0,.091,.143,.312,.716);
 rod(0x2e514e,0,.17,0,.142,.147,.034,.716);
 rod(flax,0,.193,0,.141,.142,.01,.716);
 finish(model,'农耕者 · 靛青下裳');
 rod(cloth,0,.125,0,.129,.097,.188,.668);
 oval(cloth,0,.204,0,.151,.047,.086,24);
 rod(flax,0,.235,0,.056,.091,.043,.695);
 rod(skin,0,.241,0,.035,.051,.096);
 rod(leather,0,.047,0,.106,.11,.049,.74);
 rod(0xc39447,0,.056,0,.108,.109,.011,.751);
 cord(flax,.012,[.042,.255,.018],[.038,.226,.071],[.026,.196,.085],[-.059,.071,.062]);
 cord(0xe5b169,.012,[-.042,.255,.018],[-.048,.226,.07],[-.018,.181,.086],[.014,.152,.081]);
 // 边筐和粟穗随上身摆动。
 rod(0xb77839,0,.127,-.129,.119,.091,.198,.75);
 for(let i=0;i<8;i++)rod(i%3?0xd19952:0x79512f,0,.044+.025*i,-.129,
   .095+i*.00372,.096+i*.00372,.014,.76);
 for(const side of [-1,1])cord(0xd8b375,.011,[.072*side,.051,.045],[.105*side,.218,.051],
  [.093*side,.243,-.018],[.074*side,.184,-.138]);
 for(let i=0;i<13;i++){
  const x=.087*sin(2.4*i),y=.274+.038*cos(i*7),z=-.14+.051*cos(i*2.4);
  beam(0xe7ac43,[x,.194,z],[x*1.32,y,z],.007,.015);
 }
 finish(chest,'农耕者 · 交领短襦与背篓');
 const head=portrait(tools,chest);
 head.name='农耕者 · 头部';
 simplePortrait(tools,head);
 rod(wood,0,.017,0,.011,.014,.814);
 for(const sign of [-1,1])for(let i=0;i<4;i++)rod(0xca9758,0,sign*(.312+.019*i),0,.015,.016,.009);
 beam(0x6b5645,[0,-.355,-.026],[0,-.399,.114],.026,.039);
 rod(0x7b7460,0,-.405,.117,.04,.067,.034,.52);
 const hoe=finish(arms[1],'农耕者 · 木柄石锄');
 hoe.position.set(.038,-.205,.133);
 return model;
}

// 造型只建一次。实例共享几何体和材质，关节变换与动作回调各自独立。
let template;
export function createFarmer(){
 template??=buildTemplate();
 const model=template.clone(true);
 model.scale.setScalar(unitScale);
 // 网页近景按需加载带贴图的整身人物。加载中、远景和离线客户端沿用原有动作。
 const fallback=model.children.slice();
 const web=typeof document!=='undefined'&&!!document.documentElement.dataset.models;
 const detailed=web?companyModels(model,5,[[0,0,1.42]]):null;
 const chest=model.getObjectByName('农耕者 · 上身');
 const head=chest.getObjectByName('农耕者 · 头部');
 const low=head.getObjectByName('农耕者 · 远景头饰');
 const arms=chest.getObjectsByProperty('name','农耕者 · 短袖');
 const legs=model.getObjectsByProperty('name','农耕者 · 绑腿');
 const skirt=model.getObjectByName('农耕者 · 靛青下裳');
 const hoe=chest.getObjectByName('农耕者 · 木柄石锄');
 model.userData.walk=(time,moving,working=false,span=0,selected=false)=>{
  if(detailed&&span>0){
   const near=detailed(time,moving,span,undefined,selected,working&&!moving);
   for(const child of fallback)child.visible=!near;
   if(near)return;
  }
  // 两个切换距离可避免临界位置滚轮缩放时来回闪动。
  const far=!selected&&span>(low.visible?17:20);
  if(low.visible!==far)for(const child of head.children)child.visible=child===low?far:!far;
  const stride=moving?.467*sin(10.36*time):0;
  const dig=working&&!moving?.5-.5*cos(time*4.12):0;
  const hip=.421-.145*stride*stride;
  legs[0].position.y=legs[1].position.y=hip;
  skirt.position.y=hip-.421;
  chest.position.y=hip+.003*sin(2.19*time);
  chest.rotation.x=.049+dig*.365+.012*sin(time*1.54);
  chest.rotation.y=.109*stride;
  head.rotation.set(.02+dig*.163,.1*sin(.84*time),.023*cos(time*1.47));
  legs[0].rotation.x=stride;legs[1].rotation.x=-stride;
  arms[0].rotation.x=.35-stride-.62*dig;
  arms[1].rotation.x=-.083+.22*stride-(working?.51*(1-dig):moving?.21:0);
  hoe.rotation.x=-.218+stride*.18-(working?.83-.49*dig:moving?.095:0);
 };
 model.userData.walk(0,false);
 return model;
}
