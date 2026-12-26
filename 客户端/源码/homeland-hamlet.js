import * as T from 'three';
import {packedEarth} from './earth.js';
import {craftMaterial,cloth,wood,pottery} from './homeland-craft.js';
import {courtyards} from './homesteads.js';
import {crosses} from './homeland-lots.js';
import {buildingScale,houseRadius,roadHalfWidth} from './homeland-dimensions.js';

const {sin,cos,abs,PI}=Math;
const timber=0x754126,dark=0x482814,reed=0xe2b16b,red=0xac391e;
const up=new T.Vector3(0,1,0);
function meshData(positions,colors,uv){
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,uv?4:3));
 if(uv)geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.computeVertexNormals();
 geo.computeBoundingSphere();
 return geo;
}

// 村民踏出的土径只覆盖草皮，不改变道路速度、田地或建筑占用。泥边随实测高程贴地。
function lanes({ground,homes,shelters,trail},town,moved,angle){
 const pos=[],uv=[],colors=[];
 const {x,z}=town.site,origin=town.index;
 function path(points,width){
  width*=buildingScale;
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)));
  const steps=Math.ceil(curve.getLength()*14);
  let last;
  for(let i=0;i<=steps;i++){
   const t=i/steps,p=curve.getPoint(t),d=curve.getTangent(t);
   const edge=T.MathUtils.smoothstep(Math.min(i,steps-i),0,3);
   const row=[-1,-.68,-.33,0,.33,.68,1].map((k,j)=>{
    const r=width*(k*(1+.12*sin(21*t+j))+.06*sin(44*t));
    const u=p.x+r*d.z,v=p.z-r*d.x,y=ground(u,v);
    return [u,y+.008,v,(j===0||j===6?0:j===1||j===5?.5:.87)*edge*T.MathUtils.smoothstep(y,.075,.14)];
   });
   if(last)for(let j=1;j<row.length;j++){
    for(const [u,y,v,a] of [last[j-1],row[j-1],last[j],last[j],row[j-1],row[j]]){
     const k=.95+.1*sin(u*19+v*8);
     pos.push(u,y,v);uv.push(1.31*u,-1.31*v);colors.push(1.32*k,1.09*k,.78*k,a);
    }
   }
   last=row;
  }
 }
 if(!origin){
  const lane=z+1.32;
  path([[x,.44+z],[x+.06,z+.94],[x,lane],[x-.19,.24]],.32);
  path([[homes[2].x-.51,lane+.06],[homes[2].x,lane-.08],[x,lane],[homes[0].x,lane+.08],[.47,lane-.13]],.225);
  for(const i of [0,2]){
   const p=homes[i];
   if(i>=moved)path([[p.x,p.z+.18],[p.x+(i? .17:-.16),p.z+.74],[p.x,lane+.13]],.142);
  }
  if(moved<2){
   const p=homes[1],u=x+Math.sign(p.x-x)*1.084;
   path([[p.x,p.z+.24],[u,p.z+.76],[u,z],[u,lane+.1]],.116);
  }
  for(const p of shelters.slice(0,moved)){
   const end=trail.at(-1);
   path([[p.x,p.z+.25],[p.x+.39,p.z+.75],[end.x,end.z]],.139);
  }
 }else{
  const at=(u,v)=>[x+(u*cos(angle)+v*sin(angle))*buildingScale,z+(v*cos(angle)-u*sin(angle))*buildingScale];
  path([at(-.25,-.23),at(-.06,.26),at(0,1.19),at(.1,1.73)],.212);
  path([at(.59,.61),at(.32,.86),at(0,1.05)],.134);
 }
 return meshData(pos,colors,uv);
}

// 用旋转截面做出木桩、陶器和高脚粟囷。每个聚点的器物只提交一个网格。
// 院门左侧避开主厅挑檐和正门台阶。分邑的陶灶位于门内，粮仓另放至侧院。
function corner(side){
 return side?{urn:[-.969,.338],store:[-.89,-.367]}:{urn:[-.662,.704],store:[-.994,.876]};
}
function furnishings(land,town,angle,harvest,crew,houses,showJars,showBin){
 const pos=[],colors=[],layers=[],shade=new T.Color();
 // 门楼与粮囷共享聚点锚点。先在门柱缩放后的位置取高程，再换回网格局部高度。
 const x=town.site.x/buildingScale,z=town.site.z/buildingScale,side=town.index!==0;
 const ground=(u,v)=>land.ground(u*buildingScale,v*buildingScale)/buildingScale;
 const at=(u,v,h=0)=>{
  const a=x+u*cos(angle)+v*sin(angle),b=z+v*cos(angle)-u*sin(angle);
  return new T.Vector3(a,ground(a,b)+h,b);
 };
 function panel(a,b,c,d,color,k=1,layer=cloth){
  shade.set(color).multiplyScalar(k);
  for(const p of [a,b,c,a,c,d]){
   layers.push(layer);pos.push(p.x,p.y,p.z);colors.push(shade.r,shade.g,shade.b);
  }
 }
 function turned(center,profile,n=10,q,layer=wood){
  const ring=(r,h)=>Array.from({length:n},(_,i)=>{
   const p=new T.Vector3(r*cos(i*2*PI/n),h,r*sin(i*2*PI/n));
   if(q)p.applyQuaternion(q);
   return p.add(center);
  });
  let last;
  for(const [height,r,color] of profile){
   const row=ring(r,height);
   if(last)for(let i=0;i<n;i++){
    const j=(i+1)%n;
    panel(last[i],row[i],row[j],last[j],color,.93+.13*sin(i*13),layer);
   }
   last=row;
  }
 }
 function pole(a,b,r,tone,sides=8){
  const axis=b.clone().sub(a),d=axis.length();
  turned(a,[[0,r],[d,r*.92,tone],[d+.002,.001,0xbd8a51]],sides,new T.Quaternion().setFromUnitVectors(up,axis.normalize()));
 }
 function jar(u,v,r,onBase=false){
  const base=at(u,v,-.009);
  if(onBase&&!side)base.y=Math.max(base.y,ground(x,z)+.05);
  turned(base,[[0,r*.55],[r*.19,r*.63,0x62321e],[r*.84,r*.964,0x96482a],
   [r*1.05,r,0xa95730],[r*1.15,r,0x632f21],[r*1.36,r*.933,0x9f4e31],
   [r*1.67,.55*r,0xbe6539],[r*1.78,.543*r,0x782e1a],[r*1.82,.61*r,0xbd6e46],
   [r*1.89,.61*r,0x81422b],[r*1.93,.43*r,0xca784a],[r*1.72,.42*r,0x49261b],[r*1.46,.001,dark]],16,null,pottery);
 }
 function bin(u,v){
  for(const i of [-1,1])for(const j of [-1,1]){
   const a=u+i*.093,b=v+j*.093;
   pole(at(a,b,-.029),at(a,b,.178),.026,dark);
  }
  const center=at(u,v);
  turned(center,[[.087,.178],[.116,.178,timber],[.12,.15,reed],[.16,.153,0xd29951],[.174,.154,dark],
   [.317,.148,0xc18748],[.33,.15,timber],[.347,.219,0x7d4423],[.376,.219,0xb7863d],
   [.407,.168,0xd49c44],[.42,.171,0x926230],[.527,.018,0xedbe66],[.54,.001,reed]],16);
  for(let i=0;i<14;i++){
   const a=i*PI/7;
   pole(center.clone().add(new T.Vector3(.151*cos(a),.125,.151*sin(a))),
    center.clone().add(new T.Vector3(.151*cos(a),.341,.151*sin(a))),.008,timber);
  }
 }
 // 门楣侧立，中央留足台阶与通道，分邑挂上苇湾的朱色旌旗。
 const width=side?.47:.498,v=side?.941:.868;
 // 横木用统一标高。沿坡而建时，柱脚随院道变化，布幔与绑绳依然紧贴门楣。
 const left=at(-width,v),right=at(width,v);
 const lintel=Math.max(left.y,right.y)+(side?.84:.807);
 const gate=(u,y,d=0)=>new T.Vector3(x+u*cos(angle)+(v+d)*sin(angle),lintel+y,z+(v+d)*cos(angle)-u*sin(angle));
 for(const j of [-1,1]){
  const u=j*width;
  const base=j<0?left:right,h=lintel-base.y;
  const pt=(x,y,z=0)=>base.clone().add(new T.Vector3(x*cos(angle)+z*sin(angle),y,z*cos(angle)-x*sin(angle)));
  turned(base,[[-.043,.047],[.038,.044,0x452917],[.064,.036,0x69412a],[.082,.036,dark],
   [.099,.031,0xb27a42],[h-.074,.026,timber],[h+.065,.026,0x634127],[h+.073,.021,0xad6d3a],
   [h+.074,.001,0xc58b47]],12);
  pole(pt(0,h-.146),pt(.18*j,h),.015,dark);
  // 双股麻绳绕柱，在榫口斜交。绳圈两端的木销露在横梁端面前。
  for(const y of [.105,h-.057,h+.047]){
   for(let i=0;i<2;i++)pole(pt(0,y+i*.011),pt(0,y+.009+i*.011),y<.2?.035:.031,i?0xb5854d:0xd8b275);
  }
  for(const s of [-1,1]){
   pole(pt(-.044*s,h-.04,.021),pt(.044*s,h+.047,.028),.005,0xddbb81,5);
   pole(pt(s*.066,h,-.029),pt(s*.066,h,.04),.008,0x874824,7);
  }
  if(side){
   for(const [a,b,col] of [[.386,.416,reed],[.416,.717,red],[.717,.748,reed]]){
    panel(pt(-.095,a,.041),pt(.095,a,.041),pt(.095,b,.041),pt(-.095,b,.041),col);
   }
   for(const s of [-1,1])panel(pt(0,.486,.043),pt(.08*s,.555,.043),pt(.08*s,.589,.043),pt(0,.52,.043),reed);
  }
 }
 pole(gate(-width-.225,0),gate(width+.225,0),.032,dark,12);
 pole(gate(-width-.159,.038),gate(width+.159,.038),.016,0xc18e56);
 for(const s of [-1,1])for(const offset of [.098,.14]){
  const start=s*(width+offset);
  pole(gate(start,0),gate(start+.016*s,0),.035,0xc7a16a);
 }
 // 门幔两侧卷边，七片朱布叠出褶皱，每片独立收尖。菱纹随布面起伏。
 for(let i=-3;i<=3;i++){
  const u=i*.056;
  const hem=(t,y,depth=0)=>gate(u+.028*t,-y,.034+depth+.007*cos(PI*t)+.036*y*sin(2*i));
  const length=.117-.011*abs(i);
  for(const s of [-1,1]){
   panel(hem(0,.002),hem(s,.002),hem(s,length),hem(0,length+.024),i%2?red:0x922c1c,s<0?.79:1);
   panel(hem(0,.009,.002),hem(s,.009,.002),hem(s,.016,.002),hem(0,.016,.002),0xd59b5b);
   panel(hem(0,.028,.002),hem(s*.81,.051,.002),hem(s*.46,.051,.002),hem(0,.04,.002),reed);
   panel(hem(0,.079,.002),hem(s*.81,.051,.002),hem(s*.46,.051,.002),hem(0,.066,.002),reed);
   panel(hem(0,length+.009,.002),hem(s,length-.015,.002),hem(s,length-.009,.002),hem(0,length+.015,.002),0xe0b978);
  }
 }
 const edge=side?1.044:.864;
 const {urn:[a,b],store}=corner(side);
 if(showJars){
  jar(a-.049,b-.045,.074,true);jar(a+.061,b+.013,.052,true);jar(a-.041,b+.081,.046,true);
 }
 if(showBin)bin(...store);
 if(harvest>1)jar(a+.048,b+.161,.053);
 if(harvest>2)jar(a-.061,b+.199,.051);
 // 生产后院角码起柴料，住宅落成后撑起染布棚。
 if(crew)for(let i=0;i<6;i++){
  const a=i<3?i-1:i<5?i-3.5:0,b=i<3?0:i<5?1:2;
  const p=edge+a*.067;
  pole(at(p,-.24,.039+b*.058),at(p,.114,.039+b*.058),.035,timber);
 }
 if(houses){
  const u=side?.44:.817,b=side?-.882:.633;
  for(const i of [-1,1])for(const j of [-1,1]){
   const a=u+i*.208,c=b+j*.118;
   pole(at(a,c,-.048),at(a,c,.31),.015,dark);
  }
  const canopy=(k,t,drop=0)=>at(u+.064*k,b+.165*t,.44-.142*abs(t)-.033*cos(k*.37)-.009*sin(PI*abs(t))+.004*cos(k*PI*2)-drop);
  for(let i=-4;i<4;i++){
   const shade=i%2?0xae4029:0xe6bf78;
   for(const s of [-1,1])for(const k of [i,i+.5]){
    for(const t of [0,.5])panel(canopy(k,t*s),canopy(k+.5,t*s),canopy(k+.5,(t+.5)*s),canopy(k,(t+.5)*s),shade);
    const edge=a=>canopy(a,s,.035-.006*cos(a*PI*2));
    panel(canopy(k,s),canopy(k+.5,s),edge(k+.5),edge(k),shade,.85);
   }
  }
  jar(u,b,.086);
 }
 return meshData(pos,colors).setAttribute('craft',new T.Uint8BufferAttribute(layers,1));
}

// 井栏、织架与晒网架是院外陈设，不占用建筑名额。玩家选址和规划不受影响，
// 已经派工的地块优先，释放地块后仍可沿用原实例。
function appointments(region,land,town,angle){
 const objects=region.userData.objects??=[],props=[];
 function add(id,base,u,v,r,yaw){
  const x=base.x+u*buildingScale,z=base.z+v*buildingScale;
  r*=buildingScale;
  const y=Math.min(...[-1,1].flatMap(i=>[-1,1].map(j=>land.ground(x+i*r*.24,z+j*r*.24))));
  const item={id,x,z,y:y-.007*buildingScale,r,angle:yaw,value:1,webOnly:true};
  objects.push(item);
  return item;
 }
 function inside(id,u,v,r,turn){
  return add(id,town.site,u*cos(angle)+v*sin(angle),v*cos(angle)-u*sin(angle),r,angle+turn);
 }
 const side=town.index!==0;
 // 陶釜口沿约到成人腰际，转向院道的一面露出灶膛与柴火。
 if(side)inside('hearth',-.425,.655,.236,1.49).stretch=.82;
 else{
  props.push(add('xiawell',land.homes[2],-.827,.34,.43,-1.04));
  // 小院右侧沿岸留有三处村民站位，织架避开取水和通行的位置。
  const east=land.homes[0],u=.786;
  const v=[.34,.055,-.252].find(d=>[-2.23,-1.37,-.734].every(z=>
   Math.hypot(Math.min(.49,land.west(z)-.445)-east.x-u*buildingScale,z-east.z-d*buildingScale)>.303));
  props.push(add('weaverack',east,u,v??.34,.391,-1.284));
  const bank=-2.775;
  props.push(add('dryingrack',{x:land.west(bank)-.632,z:bank},0,0,.626,-1.178));
 }
 // 集市随本邑首栋民屋落成。模型未到位或离开近景，条纹布棚仍可作替身。
 const stall=side?inside('awning',.467,-.722,.46,1.44):inside('awning',.994,.762,.539,1.358);
 stall.stretch=.746;
 stall.cleared=true;
 const {urn,store}=corner(side);
 // 主厅左侧三只陶罐坐在夯土台上。粮囷木梯朝向村道，待第一块田开垦完毕再立仓。
 const jars=inside('kilnjars',...urn,.247,-1.88);
 jars.stretch=.81;
 if(!side)jars.y=Math.max(jars.y,land.ground(town.site.x,town.site.z)+.05*buildingScale);
 const silo=inside('milletbin',...store,side?.366:.423,-.747);
 silo.stretch=1.16;silo.value=.89;
 silo.cleared=true;
 if(!side){
  const bank=-2.775;
  props.push(add('fishcreel',{x:land.west(bank)-.43,z:bank},0,.312,.268,-1.04));
 }
 // 舂磨和簸箕随首块田投产。分邑的院落较紧凑，器具放在独立的一侧。
 const quern=side?inside('griststone',.555,.778,.218,.36):inside('griststone',.633,.85,.292,-.51);
 const tray=side?inside('millettray',.259,.693,.227,-.32):inside('millettray',.673,1.085,.293,-.29);
 // 簸箕底薄，落在四角较高的土面，不能和厚底陶罐一样向地下沉。
 tray.y=.002+Math.max(...[-1,1].flatMap(i=>[-1,1].map(j=>land.ground(tray.x+i*.11*buildingScale,tray.z+j*.057*buildingScale))));
 quern.cleared=tray.cleared=true;
 let signature='';
 function update(state,houses,harvest){
  const noMarket=!houses,noGrain=!harvest;
  let changed=stall.cleared!==noMarket||silo.cleared!==noGrain;
  stall.cleared=noMarket;
  silo.cleared=quern.cleared=tray.cleared=noGrain;
  if(side)return changed;
  const {roads=[],canals=[],plots=[]}=state;
  const stamp=[state.houses.length,roads.length,canals.length,plots.length].join('/');
  if(stamp===signature)return changed;
  signature=stamp;
  for(const item of props){
   const {x,z,r}=item,w=.44*r;
   const hidden=state.houses.some(h=>h.site&&Math.hypot(h.site.x-x,h.site.z-z)<houseRadius+w)||
    plots.some(p=>abs(p.x-x)<p.w/2+w&&abs(p.z-z)<p.d/2+w)||
    roads.some(p=>crosses(x,z,p.path,w+roadHalfWidth))||canals.some(p=>crosses(x,z,p.path,w+.12));
   if(!!item.cleared!==hidden){item.cleared=hidden;changed=true}
  }
  return changed;
 }
 return {update,stall,jars,silo};
}

// 只在建成、迁居和本邑生产进度跨过里程碑时重建。离开地图由 region 统一回收。
export function createHamlet(region,land,town,lots){
 const group=new T.Group();
 group.name=town.name+' · 村巷';
 region.add(group);
 const village=town.index?region.getObjectByName(town.name):null;
 const angle=village?.rotation.y??.045;
 const furnishings3D=appointments(region,land,town,angle);
 const track=new T.Mesh(new T.BufferGeometry(),packedEarth({side:T.DoubleSide}));
 const objects=new T.Mesh(new T.BufferGeometry(),craftMaterial({marked:true}));
 objects.scale.setScalar(buildingScale);
 track.name='村巷 · 夯土';objects.name='村巷 · 门楼与粮囷';
 track.receiveShadow=objects.castShadow=objects.receiveShadow=true;
 group.add(track,objects);
 let yards,moved=-1,stage=-1;
 function replace(mesh,geo){
  mesh.geometry.dispose();
  mesh.geometry=geo;
 }
 let harvest=0,crew=false;
 function updateFallbacks(){
  const {stall,silo,jars}=furnishings3D;
  const canopy=!stall.cleared&&!stall.modelReady;
  const showBin=!silo.cleared&&!silo.modelReady;
  const showJars=!jars.modelReady;
  const next=16*harvest+8*crew+4*canopy+2*showBin+Number(showJars);
  if(stage!==next){
   stage=next;
   replace(objects,furnishings(land,town,angle,harvest,crew,canopy,showJars,showBin));
  }
 }
 function sync(state){
  if(!town.index&&moved!==state.moved){
   yards?.dispose();
   yards=courtyards(lots.map(p=>({...p,r:p.variant==='farmstead'?1.095:.925,
    y:land.ground(p.x,p.z)-.009*buildingScale})),land.ground,group,[],buildingScale);
  }
  const count=town.index?0:state.moved;
  if(moved!==count){
   moved=count;
   replace(track,lanes(land,town,moved,angle));
  }
  harvest=Math.min(3,town.fields.reduce((n,p)=>n+Number(p===1),0));
  crew=state.units.some(u=>!u.initial&&u.origin===town.index);
  const houses=state.houses.some(p=>p.progress===1&&p.origin===town.index);
  const changed=furnishings3D.update(state,houses,harvest);
  updateFallbacks();
  return changed;
 }
 // 场景挑选完可见模型后再核对就绪状态，避免镜头切换时两套器物短暂重叠。
 sync.updateFallbacks=updateFallbacks;
 return sync;
}
