import * as T from 'three';
import {buildHamlets} from './hamlets.js';
import {buildWorkshop} from './homeland-industry.js';
import {buildCottage} from './homeland-cottage.js';

const tau=Math.PI*2,wood=0x724022,bark=0x482c20,cut=0xcd9656,rope=0xe4be7b;

// 一处地标的器物合成一张网格，镜头移开后由 Three.js 按各自包围球剔除。
export function buildSites(group,land){
 const {ground,features,fords,west,east}=land;
 const objects=group.userData.objects??=[],lots=[];
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide});
 const rod=new T.CylinderGeometry(1,1,1,6).toNonIndexed().attributes.position;
 const stem=new T.CylinderGeometry(.72,1,1,4,1,true).toNonIndexed().attributes.position;
 const rock=new T.DodecahedronGeometry(1).attributes.position;
 const chip=new T.IcosahedronGeometry(1).attributes.position;
 const brick=new T.BoxGeometry().toNonIndexed().attributes.position;
 const up=new T.Vector3(0,1,0),q=new T.Quaternion(),v=new T.Vector3(),size=new T.Vector3();
 const color=new T.Color();
 function sequence(key){
  let seed=13;
  for(const ch of String(key))seed=Math.imul(seed^ch.codePointAt(0),16777619);
  return ()=>{
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   return seed/4294967296;
  };
 }
 const baseRandom=sequence(land.seed),resources=new Map(),workshops=new Map(),cottages=new Map();

 function site(feature,building){
  const {x,z,kind,name}=feature;
  const cottage=building==='cottage';
  // 施工顺序不影响各处木棚的朝向与用料。
  const random=building?sequence(land.seed+'/'+x+'/'+z):baseRandom;
  const angle=cottage||kind==='ford'?0:(random()-.5)*(building?.19:.78);
  const c=Math.cos(angle),s=Math.sin(angle),positions=[],colors=[];
  const px=(u,w)=>x+u*c+w*s,pz=(u,w)=>z+w*c-u*s;
  const floor=(u,w)=>ground(px(u,w),pz(u,w));
  const at=(u,w,h=0)=>[u,floor(u,w)+h,w];

  function shape(points,center,w,h,d,tone){
   color.set(tone);
   size.set(w,h,d);
   for(let i=0;i<points.count;i++){
    v.fromBufferAttribute(points,i).multiply(size).applyQuaternion(q);
    positions.push(center[0]+v.x,center[1]+v.y,center[2]+v.z);
    colors.push(color.r,color.g,color.b);
   }
  }
  function beam(a,b,r,tone){
   v.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
   const length=v.length();
   q.setFromUnitVectors(up,v.normalize());
   shape(r<.019?stem:rod,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],r,length,r,tone);
  }
  function boulder(p,r,h,tone){
   q.setFromAxisAngle(up,random()*tau);
   shape(r<.14?chip:rock,p,r,h,r*(.66+random()*.42),tone);
  }
  function block(p,w,h,d,tone){
   q.identity();shape(brick,p,w,h,d,tone);
  }
  function triangle(a,b,c,tone,light=1){
   color.set(tone).multiplyScalar(light);
   positions.push(...a,...b,...c);
   for(let i=0;i<3;i++)colors.push(color.r,color.g,color.b);
  }
  // 地坪有打夯后的色差，外圈沉入草皮，边缘随地形自然淡出。
  function court(r,tone){
   const edge=Array.from({length:28},(_,i)=>{
    const a=tau*i/28,d=r*(.9+.1*random());
    return t=>at(Math.sin(a)*d*t,Math.cos(a)*d*t,t<1?.011:-.018);
   });
   for(let j=0;j<edge.length;j++){
    const a=edge[j],b=edge[(j+1)%edge.length];
    for(let i=0;i<5;i++){
     const spacing=building?.2:.22,s=i*spacing,t=s+spacing;
     triangle(a(s),a(t),b(t),tone,.86+.24*random());
     if(i)triangle(a(s),b(t),b(s),tone,.86+.24*random());
    }
   }
  }

  let finish;
  if(building){
   const parts={positions,at,beam,boulder,block,triangle,court,random};
   finish=cottage?buildCottage(parts):buildWorkshop(kind,parts);
  }else if(kind==='grain'){
   // 曲穗粟在垄上成行，割下的粟束倒挂在木架上。
   court(.73,0x75522d);
   for(let row=0;row<5;row++){
    const w=.15*row-.19;
    beam(at(-.48,w),at(.48,w),.043,0x895333);
    for(let j=0;j<10;j++){
     const u=(j-4.5)*.098+.018*random(),h=random()*.138+.158;
     const head=at(u,w,h);
     beam(at(u,w),head,.009,0x8e932f);
     beam(at(u,w,.048),at(u-.049,w+.023,h*.68),.012,0xacb043);
     beam(head,at(u+.048,w+.041,h-.064),.026,random()<.4?0xe6a726:0xf1ca4a);
    }
   }
   for(const u of [-.41,.41])for(const d of [-.084,.084])
    beam(at(u,-.407+d,-.04),at(u,-.407,.46),.021,wood);
   beam(at(-.52,-.407,.41),at(.52,-.407,.41),.024,bark);
   for(let i=-3;i<=3;i++){
    const u=i*.102;
    for(const d of [-.071,.071])beam(at(u,-.407,.42),at(u,-.407+d,.15+random()*.063),.043,0xe4a936);
    beam(at(u,-.407,.35),at(u,-.407,.32),.061,wood);
   }
  }else if(kind==='wood'){
   // 圆木码成三层，露出浅色断面与芯材。
   court(.714,0xae8357);
   for(let row=0;row<3;row++)for(let i=0;i<4-row;i++){
    const u=(i-1.5+row*.5)*.17-.16,w=.441+random()*.056;
    const y=floor(u,0)+.083+row*.147;
    beam([u,y,-w],[u,y,w],.087,i%2?wood:0x8c5030);
    beam([u,y,w],[u,y,w+.006],.071,cut);
    beam([u,y,w+.006],[u,y,w+.009],.036,0x955836);
   }
   for(const w of [-.32,.32])for(const u of [-.53,.21])
    beam(at(u,w,-.049),at(u,w,.31),.029,bark);
   for(const w of [-.34,.17]){
    const h=.16+.1*random();
    beam(at(.415,w,-.038),at(.415,w,h),.144,wood);
    beam(at(.415,w,h),at(.415,w,h+.008),.121,cut);
    beam(at(.415,w,h+.008),at(.415,w,h+.01),.06,0xa46a39);
    if(w>0){
     block(at(.41,w,h+.041),.158,.086,.049,0x72665a);
     beam(at(.42,w,h+.049),at(.586,w+.151,h+.283),.018,wood);
    }
   }
  }else if(kind==='stone'){
   const tones=[0xa59779,0x978b75,0xc0b798,0x7a756f];
   court(.718,0x91846c);
   for(let i=0;i<37;i++){
    const a=i*2.4,d=.497*Math.sqrt(i/37),u=Math.sin(a)*d,w=Math.cos(a)*d-.094;
    const h=(.6-d)*(.63+random()*.52);
    boulder(at(u,w),.114+random()*.139,h,tones[i%4]);
   }
   const peak=at(-.29,.16,.75),tip=at(-.04,.436,.73);
   for(const [u,w] of [[-.547,.3],[-.409,-.282],[-.073,.325]])
    beam(at(u,w,-.036),peak,.023,wood);
   beam(at(-.545,-.154,.622),tip,.026,bark);
   beam(tip,at(-.04,.436,.305),.008,rope);
   block(at(-.04,.436,.224),.21,.145,.163,0xab9d87);
   for(const u of [-.114,.034])beam(at(-.04,.436,.305),at(u,.522,.151),.008,rope);
  }else if(kind==='ford'){
   // 石径沿实际浅滩横穿，岸桩在两头标出渡口。
   const a=west(z)-x,b=east(z)-x;
   for(let u=a;u<b;u+=.126){
    for(const side of [-1,1]){
     const w=side*(.074+.082*random());
     boulder(at(u,w),.086+random()*.051,.039,random()<.5?0xb19f7b:0x877e6c);
    }
   }
   for(const u of [a-.22,b+.22])for(const w of [-.23,.23]){
    beam(at(u,w,-.061),at(u,w,.39),.042,wood);
    beam(at(u,w,.262),at(u,w,.313),.049,rope);
   }
  }else if(kind==='village'||kind==='tribe'){
   const tribe=kind==='tribe';
   court(1.21,0xb99363);
   function house(id,u,w,r,turn,variant){
    const lot={id,variant,x:px(u,w),z:pz(u,w),y:floor(u,w)-.016,angle:angle+turn,r,value:1};
    lots.push(lot);objects.push(lot);
   }
   house('cottage',-.29,-.355,1.035,.04,'farmstead');
   house(tribe?'tower':'cottage',.573,.298,.762,-.32);
   // 门边陶罐和柴垛，给围栏中的院舍留下空地。
   for(const [u,w] of [[-.667,.298],[-.482,.334],[-.594,.462]]){
    boulder(at(u,w,.069),.088,.106,0xa85a2f);
    beam(at(u,w,.125),at(u,w,.18),.058,0x8d3b1f);
    beam(at(u,w,.18),at(u,w,.188),.042,0x351b12);
   }
   for(let i=0;i<5;i++){
    const h=i<3?.054:.153,w=(i<3?i:i-2.5)*.108-.519;
    beam(at(.386,w,h),at(.898,w,h),.054,wood);
    beam(at(.898,w,h),at(.903,w,h),.047,cut);
   }
   const radius=1.148,steps=tribe?53:25;
   let prev;
   for(let i=0;i<=steps;i++){
    const t=.445+(tau-.89)*i/steps,u=Math.sin(t)*radius,w=Math.cos(t)*radius;
    const h=(tribe?.36:.155)+random()*.087;
    beam(at(u,w,-.042),at(u,w,h),tribe?.052:.027,wood);
    if(prev)beam(prev,at(u,w,.117),.017,bark);
    prev=at(u,w,.117);
   }
   // 两色门幡区分寨栅和村落。
   for(const u of [-.47,.47]){
    beam(at(u,.941,-.032),at(u,.941,.785),.026,bark);
    beam(at(u-.138,.941,.753),at(u+.138,.941,.753),.016,wood);
    block(at(u,.97,.567),.184,.353,.014,tribe?0xb73820:0x26706c);
    for(const h of [.446,.687])block(at(u,.984,h),.188,.026,.014,rope);
   }
  }else return;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,mat);
  mesh.name=kind==='ford'?'浅滩':name;mesh.position.set(x,0,z);mesh.rotation.y=angle;
  mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  if(cottage){
   mesh.name='居民屋';
   cottages.set(feature,{mesh,update:finish(geometry)});
  }else if(building){
   mesh.name=kind==='wood'?'伐木场':'采石厂';
   workshops.set(feature,{mesh,update:finish(geometry)});
  }else if(kind==='wood'||kind==='stone')resources.set(feature,mesh);
 }
 for(const feature of features)site(feature);
 for(const ford of fords)site({...ford,kind:'ford'});
 const {annexes}=buildHamlets({seed:land.seed,sites:{},cells:[],neighbors:[]},lots,true);
 group.add(annexes);
 return (time=0,facilities=[],houses=[])=>{
  for(let i=0;i<lots.length;i++)annexes.children[i].visible=!lots[i].modelReady;
  // 首次动工才分配网格，取消施工时立即复原资源。原物和设施互斥显示。
  for(const [feature,{mesh}] of workshops){
   mesh.visible=false;resources.get(feature).visible=true;
  }
  for(const {site:feature,progress} of facilities){
   if(!(progress>0)||!resources.has(feature))continue;
   if(!workshops.has(feature))site(feature,'workshop');
   const {mesh,update}=workshops.get(feature);
   resources.get(feature).visible=false;mesh.visible=true;
   update(time,progress);
  }
  // 自选宅地可撤销重选，清理废弃地基，仅保留仍在施工和已经入住的院舍。
  for(const {mesh} of cottages.values())mesh.visible=false;
  for(const {site:plot,progress} of houses){
   if(!(progress>0))continue;
   if(!cottages.has(plot))site(plot,'cottage');
   const {mesh,update}=cottages.get(plot);
   mesh.visible=true;
   update(progress);
  }
  for(const [plot,{mesh}] of cottages)if(!mesh.visible){
   mesh.removeFromParent();mesh.geometry.dispose();cottages.delete(plot);
  }
 };
}
