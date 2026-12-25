import {finishModel} from './surfaces.js';
import {readModel} from './assets.js';
import {courtyards} from './homesteads.js';
import {createBotany} from './botany.js';
import {createRiver} from './river.js';
import {createFlow} from './watercourse.js';
import {riverMirror} from './reflections.js';
import {terrainSurface,gravelMap,bedrock,packedEarth,groundFiltering} from './earth.js';
import {mountainTypes,ridgeGeometry} from './mountains.js';
import {createScenery} from './scenery.js';
import * as T from 'three';
import {buildHamlets} from './hamlets.js';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

const S=Math.sqrt(3), clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
export const palette={water:0x328c95,ford:0x9dc7ad,forest:0x597247,hill:0x9aa461,plain:0xa6b862,field:0xd5aa4c,sand:0xd8c182,stone:0x9d9981,mountain:0x857f6c,marsh:0x6f925b};
const tint=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,new T.Color(v)]));
function hash(s){
 let h=17;for(const c of String(s))h=Math.imul(31,h)+c.charCodeAt(0)|0;
 return ()=>((h=Math.imul(h,1664525)+1013904223|0)>>>0)/4294967296;
}
// 地面是连续曲面。采样点只用于控制水系、坡度与植被分布。
export function topography(data){
 const {width:W,height:H,cells}=data;
 function sample(x,z,color=null,field=false){
  const row=clamp(Math.round(z/1.5),0,H-1);
  let n=0,h=0,red=0,green=0,blue=0,crop=0;
  for(let r=Math.max(0,row-1);r<=Math.min(H-1,row+1);r++){
   const xc=clamp(Math.round(x/S-(r%2)*.5),0,W-1);
   for(let col=Math.max(0,xc-1);col<=Math.min(W-1,xc+1);col++){
    const c=cells[r*W+col],dx=c.x-x,dz=c.z-z,d2=dx*dx+dz*dz;
    const q=Math.max(0,1-d2/3.4),w=q*q*q;
    if(!w)continue;
    if(field){if(c.kind==='field')crop+=w;n+=w;continue}
    const level=c.kind==='water'?-.235:c.kind==='ford'?.009:c.elev;
    n+=w;h+=w*level;
    if(color){
     const p=tint[c.kind];red+=w*p.r;green+=w*p.g;blue+=w*p.b;
    }
   }
  }
  if(field)return n?crop/n:0;
  if(!n)return -.2;
  h/=n;
  const ripple=Math.sin(2.65*x+.41*z)*Math.cos(3.8*z+x)+Math.sin(6.1*z+3.35*x)*.51;
  const crag=.024*Math.sin(9.1*x+z*6.27)+.009*Math.cos(x*18.5-z*5.71);
  const shore=clamp(1-Math.abs(h)*6,0,1);
  let height=h+ripple*(h>.66?.082:.014)+crag*(clamp(h-.41,0,1)+shore*.83);
  if(h<.044)height=h+(height-h)*clamp((h-.012)/.032,0,1);
  if(shore>0){
   const ripple=.022*Math.sin(x*4.5-z*2.21)+.009*Math.cos(x*16.23+z*5.32)
      +.014*Math.sin(2.9*z+1.17*x)*Math.cos(7.18*z-.84*x);
   height+=ripple*shore*clamp(Math.abs(h-.009)*22,0,1);
  }
  if(color){
   color.setRGB(red/n,green/n,blue/n);
   color.lerp(tint.sand,clamp((.16-height)*7,0,.9));
   color.multiplyScalar(1+.11*ripple+.085*Math.sin(x*.72+z*.38)+.055*Math.sin(x*22.5+z*1.5));
  }
  return height
 }
 return sample
}

const stored=new Map();
async function villageFile(id){
 if(!stored.has(id)){
   const p=(async()=>{
    const file=id+'.glb';
    const buffer=await readModel(file);
    const {scene}=await new GLTFLoader().parseAsync(buffer,'');
    const box=new T.Box3().setFromObject(scene,true),sz=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
    const s=2.34/Math.max(sz.x,sz.z);
    scene.scale.setScalar(s);scene.position.set(-center.x*s,-box.min.y*s-.026,-center.z*s);
    scene.traverse(m=>{if(m.isMesh){m.castShadow=m.receiveShadow=true;if(m.material.map)m.material.map.anisotropy=4;}});
    finishModel(scene,id);
    const group=new T.Group();group.add(scene);return group;
   })();
   stored.set(id,p);
   p.catch(()=>stored.delete(id))
 }
 return stored.get(id)
}

export function buildLandscape(data,scene,sample,pick,units=[],ridges=null){
 const staticGroup=new T.Group();scene.add(staticGroup);
 const {cells,seed,sites,roads,width:W,height:H}=data;
 const flora=createBotany(),nature=createScenery(scene);
 const fieldAt=(x,z)=>{
  const val=sample(x,z,null,true);
  if(!val)return 0;
  if(occupiedYard(x,z))return 0;
  return val;
 };
 const earth=terrainSurface(),wet=createRiver(),strata=ridges?bedrock():null;
 const flow=createFlow(data.hydrology),mirror=riverMirror(wet,.016);
 const m=new T.MeshStandardMaterial({map:gravelMap(),roughness:1});
 m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 pebble=texture2D(map,vMapUv).rgb;
   float gray=dot(pebble,vec3(.29,.54,.17));
   diffuseColor.rgb*=mix(vec3(gray),pebble,.062)*vec3(.98,1.,1.07);
  `);
 };
 const stone=new T.DodecahedronGeometry(1,1);
 const rockPosition=stone.attributes.position;
 for(let j=0;j<rockPosition.count;j++){
  const x=rockPosition.getX(j),y=rockPosition.getY(j),z=rockPosition.getZ(j);
  const k=1+.17*Math.cos(7*x+2*z)*Math.sin(4*y+3*z);
  rockPosition.setXYZ(j,k*x,k*y,k*z);
 }
 stone.computeVertexNormals();
 const geos={rock:stone,shingle:new T.IcosahedronGeometry(1)};
 const patches=new Map(),edge=12;
 const roadsSet=new Set(roads.flat()),black=new T.Color(),matrix=new T.Matrix4(),quat=new T.Quaternion(),euler=new T.Euler(),v=new T.Vector3(),scale=new T.Vector3();
 const bay=cells[sites['苇湾']],upstream=cells[sites['高岸']].x>bay.x?1:-1;
 // 根据出发岸到主流的位置确定码头朝向，种子改变时渡口跟随河岸。
 let shoreline=0;
 for(let d=.3;d<4;d+=.045){
  if(sample(bay.x+d*upstream,bay.z)<.016){shoreline=d;break}
 }
 // 村落外围沿坡选址。避开渡口、队伍出生位置、山崖和已有建筑。
 const camps=units.map(u=>({x:u.x,z:u.z})),lots=[],spurs=[];
 const centers=Object.values(sites).map(i=>cells[i]);
 const roadPoints=[...roadsSet].map(i=>cells[i]);
 const obstacles=cells.filter(c=>(c.kind==='mountain'||c.kind==='stone')&&
   centers.some(s=>Math.abs(c.x-s.x)<8&&Math.abs(c.z-s.z)<8));
 const web=!!document.documentElement.dataset.models;
 const siteRand=hash(seed+'-houses');
 function homestead(site,id,r){
  const c=cells[sites[site]];
  const hall=id==='council', clearance=r*.76;
  let best=Infinity,where=null;
  for(let j=0;j<(hall?224:150);j++){
   const angle=j*2.39996+siteRand()*.19,d=1.23+clearance+j*.014;
   const x=c.x+Math.sin(angle)*d,z=c.z+Math.cos(angle)*d;
   const t=cells[pick(x,z)],y=sample(x,z);
   if(!t||t.blocked||t.site||t.kind==='ford'||y<.135||roadsSet.has(t.i))continue;
   if(camps.some(p=>Math.hypot(p.x-x,p.z-z)<clearance+.76))continue;
   if(centers.some(p=>Math.hypot(p.x-x,p.z-z)<clearance+1.18))continue;
   if(obstacles.some(p=>Math.hypot(p.x-x,p.z-z)<clearance+(p.kind==='mountain'?1.46:.95)))continue;
   if(lots.some(b=>Math.hypot(b.x-x,b.z-z)<clearance+b.clearance))continue;
   // 先找通向村心的干燥短径，避开旧路、先建的院墙、河沟与石场。
   if(roadPoints.some(p=>Math.hypot(p.x-x,p.z-z)<clearance+.19))continue;
   const breaksPath=spurs.some(([a,b])=>{
    const dx=b.x-a.x,dz=b.z-a.z,u=clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);
    return Math.hypot(a.x+u*dx-x,a.z+u*dz-z)<clearance+.06;
   });
   if(breaksPath)continue;
   let blocked=false;
   for(let u=.18;u<.86;u+=.09){
    const X=c.x+u*(x-c.x),Z=c.z+u*(z-c.z);
    if(sample(X,Z)<.09||lots.some(p=>Math.hypot(p.x-X,p.z-Z)<p.clearance+.06)){blocked=true;break}
   }
   if(blocked)continue;
   const h=[y];
   for(let k=0;k<8;k++)h.push(sample(x+r*.54*Math.sin(angle+k*Math.PI/4),z+r*.54*Math.cos(angle+k*Math.PI/4)));
   h.sort((a,b)=>a-b);
   const slope=h[8]-h[0];
   if(h[0]<.097||slope>.20)continue;
   const score=d+slope*7+(t.kind==='plain'?0:t.kind==='field'?.27:.42)+(z>c.z?.46:0)+
    (hall?.6*(1+Math.cos(angle)):0);
   if(score<best){
    best=score;
    // 夯土垫层承托建筑，朝向院门。屋脚略埋入台面，避免悬空或半截埋入斜坡。
    where={x,z,y:h[7]+(hall?.04:.01),clearance,r,id,angle:Math.atan2(c.x-x,c.z-z),value:1.02+.11*Math.cos(3.7*x+z)};
   }
  }
  if(!where)return false;
  lots.push(where);
  spurs.push([c,where]);
  return true;
 }
 if(web&&!homestead('苇湾','council',1.83)&&!homestead('高岸','council',1.83))homestead('苇湾','council',1.49);
 homestead('高岸','granary',1.16);homestead('石滩','kiln',1.03);
 homestead('苇湾','cottage',1.06);homestead('高岸','tower',.8);
 for(const name of ['石滩','高岸','苇湾','石滩','高岸'])homestead(name,'cottage',.79+siteRand()*.24);
 // 保留原来选址与碰撞范围。渡口两侧优先布置纺织棚和农舍，另保留土屋。
 const homes=lots.filter(p=>p.id==='cottage').sort((a,b)=>
   Math.hypot(a.x-bay.x,a.z-bay.z)-Math.hypot(b.x-bay.x,b.z-bay.z));
 const watch=lots.find(p=>p.id==='tower');
 if(web){
  const styles=['farmstead','weavery','cottage','farmstead','weavery','farmstead'];
  homes.forEach((p,i)=>p.variant=styles[i]);
  if(watch)watch.variant='watchhut';
 }
 // 只在靠近水面的坚实河岸栽柳，不遮挡队伍、渔网、屋舍和码头。
 function bankTree(){
  for(const distance of [-2.06,1.63,-2.47,2.82,-2.91,3.22]){
   const z=bay.z+distance;
   let d=.25;
   while(d<3.5&&sample(bay.x+upstream*d,z)>.124)d+=.04;
   const x=bay.x+upstream*d,y=sample(x,z);
   if(d>=3.5||y<.075||busy(x,z)||cells[pick(x,z)]?.kind==='ford')continue;
   if(lots.some(p=>Math.hypot(x-p.x,z-p.z)<p.clearance+.42))continue;
   if(roadPoints.some(p=>Math.hypot(x-p.x,z-p.z)<.39))continue;
   return {id:'willow',x,z,y:y-.035,r:1.32,value:.96,angle:.72*upstream};
  }
 }
 const yards=courtyards(lots,sample,scene,centers);
 const pads=[...lots,...centers.map(({x,z})=>({x,z,clearance:1.21}))];
 const willow=web&&bankTree();
 function occupiedYard(x,z){
  return pads.some(b=>Math.abs(b.x-x)<b.clearance&&
    (b.x-x)**2+(b.z-z)**2<b.clearance*b.clearance);
 }
 function busy(x,z){
  return camps.some(c=>(c.x-x)**2+(c.z-z)**2<.56)||occupiedYard(x,z);
 }
 function makePatch(ix,iz){
  const x0=ix*edge,z0=iz*edge,K=96,rand=hash(seed+'#'+ix+'_'+iz),group=new T.Group();
  const g=new T.PlaneGeometry(edge,edge,K,K).rotateX(-Math.PI/2).translate(x0+edge/2,0,z0+edge/2);
  const p=g.attributes.position,color=new Float32Array(p.count*3);
  const bed=new Float32Array(p.count);
  let water=false;
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),z=p.getZ(i),y=sample(x,z,black);
   const ao=clamp(1-.38*Math.max(0,black.g-black.r),.7,1);
   black.multiplyScalar(ao);
   bed[i]=y;if(y<.05)water=true;
   black.toArray(color,i*3);
   p.setY(i,y);g.attributes.uv.setXY(i,x*.125,-z*.125);
  }
  g.setAttribute('color',new T.BufferAttribute(color,3));g.computeVertexNormals();
  const land=new T.Mesh(g,earth);land.receiveShadow=true;group.add(land);
  if(water){
   const river=new T.Mesh(new T.PlaneGeometry(edge,edge,K,K).rotateX(-Math.PI/2).translate(x0+edge/2,.016,z0+edge/2),wet);
   const current=new Float32Array(p.count*2);
   for(let i=0;i<p.count;i++)if(bed[i]<.16)flow(p.getX(i),p.getZ(i),.016-bed[i],current,i*2);
   river.geometry.setAttribute('flow',new T.BufferAttribute(current,2));
   river.geometry.setAttribute('bed',new T.BufferAttribute(bed,1));river.receiveShadow=true;
   river.layers.set(1);group.userData.water=river;group.add(river);
  }
  const batches={},plants=[],grass=[],crops=[],peaks=ridgeGeometry(T);
  const objects=group.userData.objects=lots.filter(p=>p.x>=x0&&p.x<x0+edge&&p.z>=z0&&p.z<z0+edge);
  const prop=(id,x,z,r,angle,y,value=.93+rand()*.15)=>objects.push({id,x,z,r,angle,y,value});
  if(willow&&willow.x>=x0&&willow.x<x0+edge&&willow.z>=z0&&willow.z<z0+edge)objects.push(willow);
  if(bay.x>=x0&&bay.x<x0+edge&&bay.z>=z0&&bay.z<z0+edge&&shoreline){
   const dock=bay.x+upstream*(shoreline+.44);
   prop('landing',dock+upstream*.45,bay.z-.04,1.29,upstream===1?.15:Math.PI+.15,-.16,1);
   prop('canoe',dock+upstream*.89,bay.z+.59,1.24,-.17*upstream,.006,1);
   wet.uniforms.landingPose.value.set(dock+upstream*.89,bay.z+.59,upstream,1);
  }
  function item(type,x,y,z,w,h,d,col,ry=0,rx=0,rz=0){
    const bag=batches[type]??={transforms:[],colors:[]};
    matrix.compose(v.set(x,y,z),quat.setFromEuler(euler.set(rx,ry,rz)),scale.set(w,h,d));
    bag.transforms.push(...matrix.elements);
    const k=rand()*1.42+3.64;black.set(col);bag.colors.push(black.r*k,black.g*k,black.b*k);
  }
  function rock(x,z,r,col){
    const h=sample(x,z);item('rock',x,h+r*.19,z,r*.91,r*(.45+rand()*.88),r*.85,col,rand()*6,rand()*.35,rand()*.45);
  }
  for(let row=Math.max(0,Math.floor(z0/1.5));row<Math.min(H,Math.ceil((z0+edge)/1.5));row++){
   for(let col=Math.max(0,Math.floor(x0/S)-1);col<Math.min(W,Math.ceil((x0+edge)/S)+1);col++){
    const c=cells[row*W+col],{x,z,kind}=c;
    if(x<x0||x>=x0+edge||z<z0||z>=z0+edge||c.site)continue;
    if(kind==='water')continue;
    if(kind==='field'){
     const a=.19*Math.sin(.82*row)+.22;
     crops.push({x,z,a});
     for(let j=0;j<3;j++){
      const px=x+rand()-.5,pz=z+rand()-.5;
      if(!busy(px,pz)&&j===1)prop('millet',px,pz,.254+rand()*.11,rand()*6,sample(px,pz)-.024);
     }
    }
    // 沿实际水位放置沙洲、碎石、芦苇和垂柳。排除道路与聚落，留出行军视线。
    const nearWater=data.neighbors[c.i].some(j=>cells[j].kind==='water');
    if(nearWater&&!c.blocked&&kind!=='ford'){
     const wetCell=cells[data.neighbors[c.i].find(j=>cells[j].kind==='water')];
     const dx=wetCell.x-x,dz=wetCell.z-z;
     let t=0;while(t<1&&sample(x+t*dx,z+t*dz)>.036)t+=.04;
     const ax=x+dx*t,az=z+dz*t,turn=Math.atan2(dx,dz);
     if(Math.hypot(ax-bay.x,az-bay.z)>1.53){
      const sign=rand()<.5?-1:1;
      for(let j=0;j<13;j++){
       const px=ax+(rand()-.5)*1.23,pz=az+(rand()-.5)*1.23,y=sample(px,pz);
       if(y<-.05||y>.15)continue;
       if(rand()<.52)rock(px,pz,.034+rand()*.083,0xc9c3ae);
       else grass.push({x:px,z:pz,reed:true,r:.12+rand()*.3});
      }
      if(rand()>.38)prop('bank',ax,az,.61+rand()*.82,turn+rand()*.55,.002-.082*rand());
      prop('reed',ax+.24*sign,az+.23,.34+rand()*.32,rand()*6,.005);
      if(!busy(x,z)&&!roadsSet.has(c.i)&&kind!=='field'&&rand()>.44){
       const r=1.04+rand()*.41,angle=rand()*6,value=.93+rand()*.15;
       if(!willow||Math.hypot(x-willow.x,z-willow.z)>1.32)prop('willow',x,z,r,angle,sample(x,z)-.07,value);
      }
     }
    }
    let count=kind==='forest'?17:kind==='hill'?7:kind==='plain'&&!roadsSet.has(c.i)&&rand()>.57?3:0;
    for(let j=0;j<count;j++){
     const a=rand()*6.28,d=Math.sqrt(rand())*.97,px=x+Math.sin(a)*d,pz=z+Math.cos(a)*d;
     if(busy(px,pz)||roadsSet.has(pick(px,pz))||fieldAt(px,pz)>.38)continue;
     const pine=kind==='hill'||rand()<.28,r=.42+rand()*.71;
     plants.push({x:px,z:pz,r,pine});
     if(j===0&&sample(px,pz)>.12){
      prop(pine?'pine':'oak',px,pz,1.08*r+.25,rand()*6,sample(px,pz)-.067);
     }
    }
    if(kind==='mountain'||kind==='stone'){
     const big=kind==='mountain';
     const type=big&&ridges?.get(c.i);
     if(type)peaks.peak(c,type,hash(seed+'-ridge-'+c.i),sample,objects,plants);
     else prop(big?'cliff':'outcrop',x,z,big?2.21+rand()*.81:1.53+rand()*.29,rand()*6.28,
       sample(x,z)-(big?.56:.23));
     for(let j=0;j<(big?6:5);j++){
      const a=rand()*6.28,r=rand()*1.08;
      rock(x+Math.sin(a)*r,z+Math.cos(a)*r,(.12+rand()*.27)*(big?1.20-.54*r:.57),type?mountainTypes[type].rock:big?(rand()>.4?0x807e6c:0x999383):0xa4a18f);
     }
    }
    if(kind==='ford'){
     for(let j=-3;j<=3;j++){
      const px=x+j*.25+.04*rand(),pz=z+rand()*.35-.175+.11*Math.sin(x);
      item('rock',px,.022,pz,.083+rand()*.063,.023+rand()*.057,.085+rand()*.079,rand()<.42?0x887e62:0xb3a27c,rand()*6);
     }
    }
    if(kind==='ford'||kind==='sand'||kind==='marsh'){
     for(let j=0;j<14;j++){
      const px=x+rand()*1.46-.73,pz=z+rand()*1.26-.63;
      if(kind==='marsh')grass.push({x:px,z:pz,r:.32+rand()*.2,reed:true});
      else rock(px,pz,.035+rand()*.086,0xb2a383)
     }
    }else if(kind!=='mountain'&&kind!=='field'){
     for(let j=0;j<27;j++){
      const px=x+rand()*1.6-.8,pz=z+rand()*1.55-.78,py=sample(px,pz);
      if(py<.1||busy(px,pz))continue;
      grass.push({x:px,z:pz,r:.058+rand()*.082});
     }
    }
   }
  }
  // 沿实际水线撒成簇的扁卵石。单独的种子让增减岸边细节不影响房屋与林木。
  if(water){
   const shore=hash(seed+'-bank-'+ix+'_'+iz);
   for(let i=0;i<bed.length;i++){
    if(bed[i]<.021||bed[i]>.093||shore()>.16)continue;
    const x=p.getX(i),z=p.getZ(i);
    if(Math.abs(z-bay.z)<.33&&Math.abs(x-bay.x)<shoreline+.9)continue;
    const tuft=shore()>.63,angle=shore()*6.28;
    for(let j=0;j<6;j++){
     const a=angle+shore()*.72,d=(shore()-.5)*.47;
     const X=x+d*Math.cos(a),Z=z+d*Math.sin(a),y=sample(X,Z);
     if(y<-.012||y>.136)continue;
     if(tuft&&y>.029){
      grass.push({x:X,z:Z,r:.062+.148*shore(),reed:j===0});
     }else{
      const r=.009+.04*shore()**2;
      item('shingle',X,y+.004,Z,r,r*(.34+.31*shore()),r*.71,
       [0x8f8979,0x746e63,0xb8a180,0x9c9584][j%4],a+shore(),shore()*.4,shore()*.4);
     }
    }
   }
  }
  // 接触阴影随地表起伏，远看也能辨出树丛和岩石的根部。
  function darken(x,z,r,opacity){
   const u=(x-x0)*K/edge, v=(z-z0)*K/edge, rad=r*K/edge;
   for(let j=Math.max(0,Math.floor(v-rad));j<=Math.min(K,v+rad);j++){
    for(let i=Math.max(0,Math.floor(u-rad));i<=Math.min(K,u+rad);i++){
     const k=1-((u-i)**2+(v-j)**2)/(rad*rad);
     if(k<=0)continue;
     const idx=3*(i+j*(K+1)),ao=1-opacity*k*k;
     for(let a=0;a<3;a++)color[idx+a]*=ao;
    }
   }
  }
  for(const {x,z,r} of plants)darken(x,z,r*.64,.44);
  for(const {x,z,r} of objects)darken(x,z,r*.62,.52);
  for(const index of Object.values(sites)){
   const c=cells[index];darken(c.x,c.z,1.7,.7);
  }
  for(const [type,batch] of Object.entries(batches)){
    const mesh=new T.InstancedMesh(geos[type],m,batch.colors.length/3);
    mesh.instanceMatrix.array.set(batch.transforms);
    mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(batch.colors),3);
    mesh.castShadow=type!=='shingle';mesh.receiveShadow=true;group.add(mesh);
  }
  const ridge=peaks.finish();
  if(ridge){
   const cliffs=new T.Mesh(ridge,strata);
   cliffs.name='山脊';cliffs.castShadow=cliffs.receiveShadow=true;group.add(cliffs);
  }
  group.userData.ridges=!!ridge||objects.some(p=>p.stretch);
  group.userData.trees=plants;
  flora.grow(group,plants,grass,crops,sample,seed+'#'+ix+'_'+iz,fieldAt,{x0,z0,edge});
  staticGroup.add(group);return group
 }
 const dirt=packedEarth({color:0xe9f6ff,side:T.DoubleSide});
 dirt.forceSinglePass=true;
 for(const road of [...roads.map(route=>route.map(i=>cells[i])),...spurs]){
  const curve=new T.CatmullRomCurve3(road.map(p=>new T.Vector3(p.x,0,p.z)));
  const pts=curve.getPoints(road.length*18),pos=[],idx=[],tints=[],uv=[];
  const track=road.length>2,profile=[-1,-.79,-.48,-.24,0,.24,.48,.79,1];
  const stride=profile.length;
  pts.forEach((p,i)=>{
    const d=pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(0,i-1)]).normalize();
    const w=(road.length===2?.089:.147)+.022*Math.sin(i*.78)+.016*Math.cos(i*1.76);
    // 泥路两边渐隐，涉水处只留下浅滩与细碎的踏脚石。
    for(const f of profile){
     const x=p.x+w*f*d.z,z=p.z-w*f*d.x,y=sample(x,z);
     const wear=track?Math.exp(-((Math.abs(f)-.48)**2)*24):1-f*f;
     const mottling=Math.sin(33*x+19*z)*Math.cos(27*z-8*x);
     pos.push(x,Math.max(y+.018-.005*wear,.029),z);uv.push(x*.74,z*.74);
     const lum=1.06+.35*wear+.126*mottling+.068*Math.sin(i*.86);
     const rim=clamp((1-Math.abs(f))*(2.66+1.3*mottling),0,1);
     const fade=track?.62+.38*wear+.11*mottling:1;
     tints.push(lum*1.04,lum*1.06,lum*.99,rim*Math.min(1,fade)*clamp((y-.022)*13,0,1));
    }
    if(i)for(let j=i*stride;j<(i+1)*stride-1;j++)idx.push(j-stride,j-stride+1,j,j,j-stride+1,j+1);
  });
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(tints,4));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  const strip=new T.Mesh(g,dirt);strip.receiveShadow=true;staticGroup.add(strip);
 }
 const {villages,annexes}=buildHamlets(data,lots,web);
 staticGroup.add(villages,annexes);
 let disposed=false,filter=4;
 for(const mesh of villages.children)mesh.position.y-=.012;
 const models=new Map(),asked=new Set();
 function applyFilter(object){
  object.traverse(m=>{
   if(!m.isMesh)return;
   for(const tex of new Set([m.material.map,m.material.normalMap,m.material.roughnessMap])){
    if(tex&&tex.anisotropy!==filter){tex.anisotropy=filter;tex.needsUpdate=true}
   }
  })
 }
 function refreshSettlements(cx,cz,span){
  for(const base of villages.children){
    const zoom=span<=29&&Math.hypot(base.position.x-cx,base.position.z-cz)<span*.76;
    const k=base.name,id={'石滩':'shitan','苇湾':'weiwan','高岸':'gaoan'}[k];
    if(zoom&&!asked.has(k)){
      asked.add(k);
      villageFile(id).then(obj=>{
        if(disposed)return;
        const h=obj.clone();h.position.copy(base.position);h.rotation.y=base.rotation.y;
        applyFilter(h);scene.add(h);models.set(k,h);h.visible=false;
      }).catch(()=>console.warn('本地精细模型暂不可用，保留远景造型',k));
    }
    if(models.has(k)){models.get(k).visible=zoom;base.visible=!zoom}
  }
 }
 function release(group){
   group.traverse(o=>{if(o.isInstancedMesh)o.dispose();else if(o.geometry)o.geometry.dispose()});
   group.removeFromParent()
 }
 return {
  council:lots.find(p=>p.id==='council'),
  farmstead:homes[0],weavery:homes[1],watch,willow,
  get loading(){return nature.loading},
  reflect(renderer,camera,quality){mirror.update(renderer,scene,camera,quality,patches)},
  // 用附近树冠、房屋与山石的近似轮廓选出视线更通透的一侧。
  portraitYaw(unit,facing){
   const nearby=[];
   function barrier(p,r,h){
    const dx=p.x-unit.x,dz=p.z-unit.z;
    if(dx*dx+dz*dz>15)return;
    nearby.push({dx,dz,r,y:sample(p.x,p.z)-sample(unit.x,unit.z)+h});
   }
   for(const p of centers)barrier(p,1.05,1.1);
   for(const p of lots)barrier(p,p.r*.48,p.r*.71);
   for(const patch of patches.values()){
    for(const p of patch.userData.trees)barrier(p,p.r*.3,p.r*.94);
    for(const p of patch.userData.objects)if(['oak','pine','willow','outcrop','cliff'].includes(p.id))barrier(p,p.r*.39,p.r);
   }
   let best=Infinity,yaw=facing;
   for(const offset of [.51,-.51,.29,-.29,1.03,-1.03,1.43,-1.43]){
    const a=facing+offset,s=Math.sin(a),c=Math.cos(a);
    let cost=Math.abs(Math.abs(offset)-.51);
    for(const p of nearby){
     const d=p.dx*s+p.dz*c;
     if(d<=.14||p.y<=.11+d*.38)continue;
     const overlap=p.r+.43-Math.abs(p.dx*c-p.dz*s);
     if(overlap>0)cost+=overlap*Math.min(1,p.y-.11-d*.38)*3;
    }
    if(cost<best){best=cost;yaw=a}
    if(!cost)break;
   }
   return yaw;
  },
  setRidges(next){
   ridges=next;
   for(const [key,p] of patches)if(p.userData.ridges){release(p);patches.delete(key)}
   nature.invalidate();
  },
  update(x,z,sw,sh,sec,aniso=4){
   groundFiltering(aniso);
   if(filter!==aniso){
    filter=aniso;
    for(const model of models.values())applyFilter(model);
   }
   flora.update(sec);wet.uniforms.sec.value=sec;refreshSettlements(x,z,sw);
   const keep=new Set();
   for(let j=Math.floor((z-sh*.5-3)/edge);j<=Math.floor((z+sh*.5+3)/edge);j++)
    for(let i=Math.floor((x-sw*.5-1)/edge);i<=Math.floor((x+sw*.5+1)/edge);i++){
     const key=i+'/'+j;keep.add(key);if(!patches.has(key))patches.set(key,makePatch(i,j));
    }
   for(const [k,p] of patches)if(!keep.has(k)){release(p);patches.delete(k)}
   nature.update(patches,x,z,sw,sh,sec,aniso);
   for(let i=0;i<lots.length;i++)annexes.children[i].visible=!lots[i].modelReady;
   yards.update(sec);
  },
  dispose(){
   disposed=true;for(const h of models.values())h.removeFromParent();
   villages.children[0]?.material.dispose();release(staticGroup);
   for(const o of Object.values(geos))o.dispose();
   flora.dispose();nature.dispose();yards.dispose();mirror.dispose();
   for(const mat of [m,earth,dirt,wet,strata])mat?.dispose()
  }
 }
}
