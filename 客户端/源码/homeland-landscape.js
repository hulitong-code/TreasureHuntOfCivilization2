import * as T from 'three';
import {terrainSurface,bedrock} from './earth.js';

const {sin,cos}=Math,smooth=T.MathUtils.smoothstep;
const edge=8,steps=80;
const tones={plain:0xa4b467,forest:0x84994e,marsh:0x7e9c72,hill:0xb19d62,
 mountain:0xae9a89,canyon:0xb98e61,water:0xd2bb85,ford:0xbeb08b};
const colors=Object.fromEntries(Object.entries(tones).map(([key,c])=>[key,new T.Color(c)]));

// 相邻地块共用采样坐标。只给可能出水的三角形附加水面，湖泊与河道共享倒影。
function relief(tile,land,plants,soil,wet){
 const {x0,z0}=tile.userData,{ground,west,east,biome}=land;
 const plane=new T.PlaneGeometry(edge,edge,steps,steps).rotateX(-Math.PI/2).translate(x0+4,0,z0+4);
 const p=plane.attributes.position,stride=steps+1;
 const shade=new T.BufferAttribute(new Float32Array(p.count*3),3);
 const tint=new T.Color(),top=new T.Color(),base=new T.Color();
 // 低频生态着色做双线性插值，岸线、岩面和碎石使用实际高程。
 const quilt=Array.from({length:17*17},(_,i)=>colors[biome(x0+i%17*.5,z0+(i/17|0)*.5)]||colors.plain);
 const water=[],bed=[],flow=[];
 for(let j=0;j<=steps;j++){
  const z=z0+j/10,a=west(z),b=east(z),slope=(west(z+.1)-west(z-.1)+east(z+.1)-east(z-.1))*2.5;
  const v=Math.min(15,j/5|0);
  for(let k=0;k<=steps;k++){
   const i=j*stride+k,x=x0+k/10,y=ground(x,z);
   p.setY(i,y);
   const u=Math.min(15,k/5|0),q=v*17+u;
   top.lerpColors(quilt[q],quilt[q+1],k/5-u);
   base.lerpColors(quilt[q+17],quilt[q+18],k/5-u);
   tint.lerpColors(top,base,j/5-v).lerp(colors.water,1-smooth(y,.055,.16));
   tint.multiplyScalar(.94+.085*sin(.74*x+1.6*z)+.055*cos(4*z)*sin(4*x));
   shade.setXYZ(i,tint.r,tint.g,tint.b);
   if(!k||!j||Math.min(y,p.getY(i-stride),p.getY(i-1),p.getY(i-stride-1))>.023)continue;
   for(const vertex of [i-stride-1,i-1,i-stride,i-1,i,i-stride]){
    const X=p.getX(vertex),Z=p.getZ(vertex);
    water.push(X,.016,Z);bed.push(p.getY(vertex));
    if(X>a-.42&&X<b+.42)flow.push(slope,1.1+.16*sin(.85*Z-X));
    else flow.push(.09*sin(.4*Z),.085*cos(X*.5));
   }
  }
 }
 for(const {x,z,r} of plants){
  const ix=Math.round((x-x0)*10),iz=Math.round((z-z0)*10),radius=Math.ceil(6*r);
  for(let j=Math.max(-iz,-radius);j<=Math.min(steps-iz,radius);j++){
   for(let k=Math.max(-ix,-radius);k<=Math.min(steps-ix,radius);k++){
    const i=(iz+j)*stride+ix+k,ao=1-.56*Math.max(0,1-(k*k+j*j)/(radius*radius))**2;
    shade.setXYZ(i,shade.getX(i)*ao,shade.getY(i)*ao,shade.getZ(i)*ao);
   }
  }
 }
 plane.setAttribute('color',shade);
 plane.computeVertexNormals();
 const surface=new T.Mesh(plane,soil);
 surface.receiveShadow=true;tile.add(surface);
 if(!water.length)return;
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(water,3));
 geometry.setAttribute('bed',new T.Float32BufferAttribute(bed,1));
 geometry.setAttribute('flow',new T.Float32BufferAttribute(flow,2));
 const river=new T.Mesh(geometry,wet);
 river.layers.set(1);river.receiveShadow=true;
 tile.add(river);tile.userData.water=river;
}

function stoneShape(){
 const rock=new T.DodecahedronGeometry(1,1),points=rock.attributes.position;
 for(let i=0;i<points.count;i++){
  const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
  const k=1+.28*cos(7*x+2*z)*sin(4*y+3*z);
  points.setXYZ(i,k*x,k*y,k*z);
 }
 rock.computeVertexNormals();
 return rock;
}

function addStones(tile,stones,ground,random,rock,mineral){
 if(!stones.length)return;
 const boulders=new T.InstancedMesh(rock,mineral,stones.length);
 const stone=new T.Object3D(),color=new T.Color();
 stones.forEach(({x,z,r},i)=>{
  stone.position.set(x,ground(x,z)+r*.13,z);
  stone.rotation.set(random(),random()*6,random());
  stone.scale.set(r,.62*r,.84*r);stone.updateMatrix();boulders.setMatrixAt(i,stone.matrix);
  boulders.setColorAt(i,color.set(0xaca18c).multiplyScalar(.4+random()*.72));
 });
 boulders.receiveShadow=boulders.castShadow=true;tile.add(boulders);
}

export function buildCountryside(group,land,wet,flora){
 const {ground,west,east,random,homes,shelters,hub,features,fords,biome}=land;
 const patches=new Map([['camp',group]]),objects=group.userData.objects;
 const soil=terrainSurface(),rock=stoneShape(),mineral=bedrock();
 mineral.vertexColors=false;
 const prop=(id,x,z,r,angle=random()*6,y=ground(x,z)-.036)=>objects.push({id,x,z,y,r,angle,value:1});
 const landing=-.86-random()*.64;
 prop('canoe',west(landing)+.58,landing,1.32,1.28,.008);
 const near=-3.37-random();
 prop('willow',west(near)-.27,near,1.68+random()*.37);
 const opposite=.41+random()*2;
 prop('willow',east(opposite)+.32,opposite,1.70+random()*.44);
 const focus=[...objects],reserved=[...homes,...shelters,hub,...features];
 function build(x0,z0,key){
  const occupied=new Set(),random=land.scatter(key);
  const tile=new T.Group(),plants=[],grass=[],stones=[];
  const nearby=reserved.filter(p=>Math.abs(p.x-x0-4)<6&&Math.abs(p.z-z0-4)<6);
  const props=[];
  tile.userData={x0,z0,objects:props};
  const prop=(id,x,z,r,angle=random()*6,y=ground(x,z)-.036)=>props.push({id,x,z,y,r,angle,value:1});
  const clearing=(x,z)=>nearby.some(p=>(x-p.x)**2+(z-p.z)**2<
   (p.kind==='tribe'||p.kind==='village'?1.65:p.kind?1.06:1.12)**2);
  for(let i=0;i<370;i++){
   const z=z0+random()*edge,left=random()<.5;
   const x=(left?west(z):east(z))+(random()-.3)*(left?-1:1)*.49;
   if(x<x0||x>=x0+edge||ground(x,z)<-.04||left&&Math.abs(z-1)<.33)continue;
   if(i%3===0)grass.push({x,z,r:.08+random()*.23,reed:true});
   else stones.push({x,z,r:.018+.094*random()**3});
  }
  for(let i=0;i<222;i++){
   const x=x0+random()*edge,z=z0+random()*edge,y=ground(x,z);
   if(y<.105||clearing(x,z))continue;
   const camp=x>-8.22&&x<1.22&&z>-3.58&&z<3.35;
   if(camp&&x>-5.4&&x<.4&&z>-.96&&z<2.42)continue;
   const zone=biome(x,z),marsh=zone==='marsh';
   grass.push({x,z,r:random()*.126+.073,reed:marsh&&random()<.7});
   if(camp||fords.some(f=>Math.abs(z-f.z)<.63&&Math.abs(x-f.x)<3.6))continue;
   if(zone==='mountain'||zone==='canyon'){
    if(random()<.41)stones.push({x,z,r:.07+random()**2*.46});
    if(random()<.034)prop(zone==='canyon'?'outcrop':'cliff',x,z,1.55+random()*1.6,random()*6,y-.33);
   }
   const chance=zone==='forest'?.58:zone==='hill'?.23:marsh?.065:zone==='plain'?.099:.04;
   if(random()>chance||focus.some(o=>(x-o.x)**2+(z-o.z)**2<.67)||props.some(o=>(x-o.x)**2+(z-o.z)**2<.67))continue;
   const ix=Math.floor((x-x0)*1.9),iz=Math.floor((z-z0)*1.9);
   if(occupied.has(ix+iz*256))continue;
   occupied.add(ix+iz*256);
   let r=.76+random()*(zone==='forest'?1.47:1.13);
   if(x>-6.2&&x<1&&z>3.2)r=Math.min(r,.69*(z-2.86));
   const pine=y>.74&&random()<.79;
   if(r>1.29&&random()<.12)prop(marsh?'willow':pine?'pine':'oak',x,z,r);
   else plants.push({x,z,r,pine});
  }
  relief(tile,land,plants,soil,wet);
  addStones(tile,stones,ground,random,rock,mineral);
  flora.grow(tile,plants,grass,[],ground,land.seed+'#'+key);
  return tile;
 }
 // 只准备当前镜头和一圈缓冲区。按区块独立播种，返回原地点时树石不会挪动。
 let stamp='';
 const cache=new Map();
 function update({x,z,w,h}){
  const left=Math.floor((x-w/2-2)/edge),right=Math.floor((x+w/2+2)/edge);
  const top=Math.floor((z-h/2-2)/edge),bottom=Math.floor((z+h/2+4)/edge);
  const key=[left,right,top,bottom].join(',');
  if(key===stamp)return;
  stamp=key;
  const next=new Set();
  for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
   const x0=col*edge,z0=row*edge,id=x0+'_'+z0;
   next.add(id);
   const tile=cache.get(id)??build(x0,z0,id);
   cache.delete(id);
   cache.set(id,tile);
   if(!patches.has(id)){group.add(tile);patches.set(id,tile)}
  }
  for(const [id,tile] of patches)if(tile!==group&&!next.has(id)){
   tile.removeFromParent();patches.delete(id);
  }
  // 单棵树与石头的几何体、材质跨区共用，只回收本块独有的缓冲区。
  while(cache.size>Math.max(96,next.size)){
   const [old,tile]=cache.entries().next().value;
   cache.delete(old);
   for(const mesh of tile.children){
    if(mesh.isInstancedMesh)mesh.dispose();
    else mesh.geometry.dispose();
   }
  }
 }
 return {patches,update,dispose(){
  for(const tile of cache.values())if(!tile.parent)group.add(tile);
  cache.clear();
 }};
}
