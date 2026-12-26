import * as T from 'three';
import {buildHamlets} from './hamlets.js';
import {buildWorkshop} from './homeland-industry.js';
import {buildCottage} from './homeland-cottage.js';
import {craftMaterial} from './homeland-craft.js';
import {buildingScale} from './homeland-dimensions.js';

const tau=Math.PI*2,wood=0x724022,bark=0x482c20,cut=0xcd9656,rope=0xe4be7b;

// r 表示模型最长的水平边。圆木断面朝镜头；压低黏土阶地与石料堆，给标牌留出高度。
const deposits={
 wood:{id:'logpile',r:1.13,turn:-1.24,sink:.025},
 stone:{id:'quarrystone',r:1.26,turn:-Math.PI/2,sink:.047,stretch:.86},
 clay:{id:'ochrebank',r:1.37,turn:-Math.PI/2,sink:.036,stretch:.62},
 copper:{id:'malachite',r:1.26,turn:-1.4,sink:.055,stretch:.9},
 jade:{id:'jadeboulder',r:1.18,turn:-1.7,sink:.055,stretch:.92}
};

// 一处地标的器物合成一张网格，镜头移开后由 Three.js 按各自包围球剔除。
export function buildSites(group,land,placed){
 const {ground,features,fords}=land;
 const objects=group.userData.objects??=[],lots=[];
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide});
 const village=craftMaterial({apron:true}),yard=[village];
 const minerals=new Map();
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
  const angle=kind==='ford'?-feature.angle:cottage?0:(random()-.5)*(building?.19:.78);
  const c=Math.cos(angle),s=Math.sin(angle),positions=[],colors=[];
  // 工地、院墙和吊索在同一局部坐标系下制作。原始产地、浅滩和野粟仍按地图比例显示。
  const scale=building||kind==='tribe'||kind==='village'?buildingScale:1;
  const px=(u,w)=>x+(u*c+w*s)*scale,pz=(u,w)=>z+(w*c-u*s)*scale;
  const floor=(u,w)=>ground(px(u,w),pz(u,w))/scale;
  const at=(u,w,h=0)=>[u,floor(u,w)+h,w];
  function anchor(u,w,r,sink){
   const X=px(u,w),Z=pz(u,w);
   return {x:X,z:Z,y:ground(X,Z)-sink*scale,r:r*scale};
  }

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
  let courtStart=0,courtEnd=0,courtRadius=1;
  function court(r,tone){
   courtRadius=r;courtStart=positions.length;
   const edge=Array.from({length:28},(_,i)=>{
    const a=tau*i/28,d=r*(.9+.1*random());
    return t=>at(Math.sin(a)*d*t,Math.cos(a)*d*t,t<1?.011:-.005);
   });
   for(let j=0;j<edge.length;j++){
    const a=edge[j],b=edge[(j+1)%edge.length];
    for(let i=0;i<5;i++){
     const spacing=building?.2:.22,s=i*spacing,t=s+spacing;
     triangle(a(s),a(t),b(t),tone,.86+.24*random());
     if(i)triangle(a(s),b(t),b(s),tone,.86+.24*random());
    }
   }
   courtEnd=positions.length;
  }

  let finish;
  const shell={};
  if(building){
   const parts={positions,at,beam,boulder,block,triangle,court,random,shell};
   finish=cottage?buildCottage(parts):buildWorkshop(kind,parts);
  }else if(kind==='grain'){
   // 野粟扎根在草皮上，簇间留空，整片穗头随坡向同一侧低垂。
   const wind=random()*tau,lean=.02+.03*random(),spread=.46+.08*random(),sun=random();
   const dx=Math.cos(wind),dz=Math.sin(wind);
   for(let i=0;i<8;i++){
    const a=i*2.4+.6*random(),d=(spread+.04*random())*Math.sqrt(i/7);
    const cx=d*Math.cos(a),cz=d*Math.sin(a),r=.085+.079*random();
    if(i%3===0)objects.push({id:'fieldgrain',webOnly:true,x:px(cx,cz),z:pz(cx,cz),y:floor(cx,cz)-.008,r:.33,angle:angle+a,value:1});
    const height=.19+.084*random(),leaf=random()<.4?0x8a942f:0xadb13d;
    for(let j=0;j<6;j++){
     const turn=(j+random())*tau/6,t=r*Math.sqrt(random());
     const u=cx+t*Math.cos(turn),w=cz+t*Math.sin(turn),y=floor(u,w);
     const h=height*(.78+.39*random()),x=u+dx*lean+(random()-.5)*.059,z=w+dz*lean+(random()-.5)*.059;
     const head=[x,y+h,z],gold=random()<.23+.42*sun?0xffda69:0xe6a334;
     beam([u,y-.012,w],head,.008,leaf);
     for(const sign of [-1,1]){
      const vx=.093*sign*Math.cos(turn),vz=.093*sign*Math.sin(turn);
      triangle([u,y+h*.22,w],[u+vx,y+h*.65,w+vz],[x-vz*.15,y+h*.55,z+vx*.15],leaf);
     }
     beam(head,[x+.058*dx,y+h+.023,z+.058*dz],.018,gold);
     beam([x+.058*dx,y+h+.023,z+.058*dz],[x+.093*dx,y+h-.015,z+.093*dz],.014,gold);
    }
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
  }else if(kind==='clay'){
   // 低缓的红土阶地，断面上露出赭、褐、浅黄三层沉积物。
   court(.78,0xaa623e);
   const rim=Array.from({length:17},(_,i)=>{
    const a=tau*i/17,r=.54+.09*random();
    return [Math.cos(a)*r,Math.sin(a)*r*.73,.65+.35*random()];
   });
   let edge=rim.map(([u,w])=>at(u,w-.07,-.04));
   for(const [h,d,tone] of [[.093,.97,0x864629],[.17,.86,0xd48a53],[.236,.71,0xaa5233],[.28,.61,0xe0a16d]]){
    const next=rim.map(([u,w,t])=>at(u*d,w*d-.07,h*t));
    for(let i=0;i<edge.length;i++){
     const j=(i+1)%edge.length;
     triangle(edge[i],edge[j],next[j],tone);
     triangle(next[j],next[i],edge[i],tone,.91);
    }
    edge=next;
   }
   for(let i=0;i<edge.length;i++)triangle(edge[i],edge[(i+1)%edge.length],at(0,-.07,.27),0xc37955,.9+.15*random());
   for(let i=0;i<15;i++){
    const a=tau*random(),d=.49+.14*random();
    boulder(at(Math.cos(a)*d,Math.sin(a)*d),.058+random()*.068,.04+random()*.07,0xd17d50);
   }
  }else if(kind==='copper'||kind==='jade'){
   // 绿锈和铜色矿脉切过深色围岩，玉石以带白皮的浅青原石出露。
   const jade=kind==='jade';
   const ore=jade?[0x4f9980,0x94c7a1,0x438c7d,0x9bd6b8]:[0xb46539,0xd18347,0x487f68,0x84462b];
   court(.77,jade?0x767f76:0x755441);
   for(let i=0;i<19;i++){
    const a=i*2.4,d=.56*Math.sqrt(i/19);
    const u=Math.cos(a)*d,w=Math.sin(a)*d;
    boulder(at(u,w),.24-d*.23,(.67-d)*(.42+random()*.41),i%2?0x796a58:0x594f46);
   }
   for(let j=0;j<8;j++){
    const u=(j-3.5)*.134,w=Math.sin(j*.88)*.15;
    const r=.132+random()*.063,h=(.64-Math.abs(u)*.59)*(.74+random()*.33);
    if(jade)boulder(at(u,w),r+.024,h-.035,0xc6c8ac);
    boulder(at(u,w+.036,.023),r,h,ore[j%ore.length]);
    for(let i=0;i<3;i++){
     const t=(i-1)*.08;
     boulder(at(u+t,w+r*.57,h*(.58+t)),.038,.054,jade?0xcbe5c1:0xe6a763);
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
   // 露头只含天然碎岩。吊架与吊石专属于施工后的采石厂。
   for(let i=0;i<18;i++){
    const a=i*2.4,r=.47+.19*random();
    boulder(at(r*Math.sin(a),r*Math.cos(a)),.04+.061*random(),.033+.06*random(),tones[i%4]);
   }
  }else if(kind==='ford'){
   // 石径沿实际浅滩横穿，岸桩在两头标出渡口。
   const a=-feature.width/2,b=feature.width/2;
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
    const lot={id,variant,...anchor(u,w,r,.016),angle:angle+turn,value:1};
    lots.push(lot);objects.push(lot);
   }
   house('cottage',-.29,-.355,1.035,.04,tribe?'farmstead':'lodge');
   objects.push({id:'jarstack',webOnly:true,...anchor(-.756,.136,.269,.003),angle,value:.86});
   house(tribe?'tower':'cottage',.573,.298,.762,-.32,tribe?'clanwatch':'granaryhut');
   // 旧村的陶窑靠后墙，不遮挡门口幡杆。新开聚点不预生成陶窑。
   if(!tribe&&!feature.custom){
    objects.push({id:'clayforge',webOnly:true,...anchor(.56,-.494,.482,.013),angle:angle-.315,value:.84});
   }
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
   // 对应舆图中的旗色。敌对部落挂赤幡，中立部落和可落户的村落挂青幡。
   const flag=feature.custom?0xb67a24:feature.faction==='hostile'?0xb73820:0x21736e;
   for(const u of [-.47,.47]){
    beam(at(u,.941,-.032),at(u,.941,.785),.026,bark);
    beam(at(u-.138,.941,.753),at(u+.138,.941,.753),.016,wood);
    block(at(u,.97,.567),.184,.353,.014,flag);
    for(const h of [.446,.687])block(at(u,.984,h),.188,.026,.014,rope);
   }
  }else return;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  if((kind==='jade'||kind==='copper')&&!minerals.has(kind)){
   minerals.set(kind,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
    roughness:kind==='jade'?.32:.54,metalness:kind==='jade'?.03:.24}));
  }
  const crafted=building||kind==='tribe'||kind==='village'||kind==='wood'||kind==='stone';
  if(crafted){
   // 只有地坪外沿混入草土。木柱、棚顶、绳索与幡面保持完整。
   const edge=new Uint8Array(positions.length/3);
   for(let i=courtStart;i<courtEnd;i+=3){
    edge[i/3]=Math.min(255,Math.round(255*Math.hypot(positions[i],positions[i+2])/courtRadius));
   }
   geometry.setAttribute('yardEdge',new T.BufferAttribute(edge,1,true));
  }
  const mesh=new T.Mesh(geometry,crafted?village:minerals.get(kind)||mat);
  mesh.scale.setScalar(scale);
  mesh.name=kind==='ford'?'浅滩':name;mesh.position.set(x,0,z);mesh.rotation.y=angle;
  mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
  // 单材质绘制完整施工网格。近景模型就绪后只绘制台基、院墙和仍会动的器具。
  if(cottage){
   geometry.addGroup(0,shell.start,0);
   geometry.addGroup(shell.end,positions.length/3-shell.end,0);
   mesh.name='居民屋';
   cottages.set(feature,{mesh,update:finish(geometry)});
  }else if(building){
   mesh.name=kind==='wood'?'伐木场':'采石厂';
   // 按施工几何体的顶点顺序登记。每件器物独立加载、降级，共用原有的实例批次。
   const timber=kind==='wood',pieces=[];
   function piece(id,u,w,r,turn,stretch=1,breadth=1,sink=.008){
    const p={id,...anchor(u,w,r,sink),stretch,breadth,angle:angle+turn,
     value:1,webOnly:true,cleared:true};
    pieces.push(p);objects.push(p);
    return p;
   }
   const stock=timber?piece('logpile',.644,-.042,.795,-1.54,.93,.92):
    piece('quarrystone',.536,-.388,.943,-1.73,.82,.92,.023);
   const product=timber?piece('splitstump',-.521,.241,.67,-1.4):
    piece('ashlar',-.57,.24,.64,.11,.79);
   const hoist=timber?null:piece('stonehoist',.593,.135,.82,-Math.PI/2,1.34);
   // GLB 正面沿 +X，转向院门后两条前腿跨过吊石。悬点取原件麻绳下端的归一化坐标。
   const hook=hoist&&[.593+.006*hoist.r/scale,(hoist.y+.555*hoist.r*hoist.stretch)/scale,.135+.235*hoist.r/scale];
   const animate=finish(geometry);
   // 只在状态变化时改绘制区间，幡和吊索继续动画。
   let previous;
   function update(time,progress){
    const shed=placed?.get(feature)?.modelReady;
    const mask=(shed?1:0)|(stock.modelReady?2:0)|(product.modelReady?4:0)|(hoist?.modelReady?8:0);
    if(previous!==mask){
     previous=mask;
     mesh.material=mask?yard:village;
     geometry.clearGroups();
     let start=0;
     const omit=(a,b)=>{if(a>start)geometry.addGroup(start,a-start,0);start=b};
     if(shed)omit(shell.start,shell.end);
     if(stock.modelReady)omit(shell.stockStart,shell.stockEnd);
     if(product.modelReady)omit(shell.productStart,shell.productEnd);
     if(hoist?.modelReady)omit(shell.hoistStart,shell.hoistEnd);
     geometry.addGroup(start,geometry.attributes.position.count-start,0);
    }
    animate(time,progress,hoist?.modelReady?hook:null);
   }
   workshops.set(feature,{mesh,pieces,update});
  }else if(deposits[kind]){
   const {id,r,turn,sink,stretch=1}=deposits[kind];
   const model={id,x,z,y:floor(0,0)-sink,r,stretch,angle:angle+turn,value:1,webOnly:true,cleared:false};
   objects.push(model);
   resources.set(feature,{mesh,model});
  }
 }
 for(const feature of features)site(feature);
 for(const ford of fords)site({...ford,kind:'ford'});
 const {annexes}=buildHamlets({seed:land.seed,sites:{},cells:[],neighbors:[]},lots,true);
 group.add(annexes);
 // 新址采用与中立村落相同的院落和高清模型，仅为新建的院舍生成远景替身。
 const addOutpost=feature=>{
  const first=lots.length;
  site(feature);
  const added=buildHamlets({seed:land.seed,sites:{},cells:[],neighbors:[]},lots.slice(first),true);
  annexes.add(...added.annexes.children);
 };
 // 在场景重新挑选实例前移除已动工的资源。镜头静止时也要刷新，避免工棚压住旧料堆。
 const occupied=new Map();
 function sync(facilities,view){
  occupied.clear();
  for(const {site:feature,progress} of facilities)if(progress>0&&resources.has(feature)){
   occupied.set(feature,progress);
   if(!workshops.has(feature))site(feature,'workshop');
  }
  let changed=false;
  function clear(model,hidden){
   if(hidden===model.cleared)return;
   model.cleared=hidden;
   model.modelReady=false;
   changed=true;
  }
  for(const [feature,{model}] of resources)clear(model,view.w>24||occupied.has(feature));
  for(const [feature,{pieces}] of workshops){
   const hidden=view.w>24||occupied.get(feature)!==1;
   for(const p of pieces)clear(p,hidden);
  }
  return changed;
 }
 function update(time=0,facilities=[],houses=[]){
  for(let i=0;i<lots.length;i++)annexes.children[i].visible=!lots[i].modelReady;
  for(const {mesh,model} of resources.values())mesh.visible=!model.modelReady;
  // 首次动工才分配网格，取消施工时立即复原资源。原物和设施互斥显示。
  for(const {mesh} of workshops.values())mesh.visible=false;
  for(const {site:feature,progress} of facilities){
   if(!(progress>0)||!resources.has(feature))continue;
   if(!workshops.has(feature))site(feature,'workshop');
   const {mesh,update}=workshops.get(feature);
   resources.get(feature).mesh.visible=false;mesh.visible=true;
   update(time,progress);
  }
  // 自选宅地可撤销重选，清理废弃地基，仅保留仍在施工和已经入住的院舍。
  for(const {mesh} of cottages.values())mesh.visible=false;
  for(const {site:plot,progress} of houses){
   if(!(progress>0))continue;
   if(!cottages.has(plot))site(plot,'cottage');
   const {mesh,update}=cottages.get(plot);
   mesh.visible=true;
   mesh.material=placed?.get(plot)?.modelReady?yard:village;
   update(progress);
  }
  for(const [plot,{mesh}] of cottages)if(!mesh.visible){
   mesh.removeFromParent();mesh.geometry.dispose();cottages.delete(plot);
  }
 }
 return Object.assign(update,{addOutpost,sync});
}
