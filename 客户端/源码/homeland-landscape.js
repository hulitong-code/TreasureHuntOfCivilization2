import {crestRocks,ridgeKind} from './homeland-ridges.js';
import * as T from 'three';
import {meadow,riverbank} from './homeland-meadow.js';
import {latitude} from './homeland-groves.js';
import {terrainSurface,bedrock} from './earth.js';
import {edge,campProps,scatterPatch,treeKey} from './homeland-trees.js';

const {sin,cos}=Math,smooth=T.MathUtils.smoothstep;
const steps=80;
const tones={loess:0xc6aa67,plain:0xa4b467,forest:0x84994e,marsh:0x7e9c72,hill:0xb19d62,
 mountain:0xae9a89,canyon:0xb98e61,water:0xd2bb85,ford:0xbeb08b};
const colors=Object.fromEntries(Object.entries(tones).map(([key,c])=>[key,new T.Color(c)]));

// 每棵树的根部遮蔽仅乘一次，砍伐时撤销这一棵的贡献，保留交叠树影。
function shadeTrees(tile,plants,shade){
 const {x0,z0}=tile.userData,stride=steps+1;
 const roots=plants.map(p=>({key:treeKey(p),ix:Math.round((p.x-x0)*10),
  iz:Math.round((p.z-z0)*10),radius:Math.ceil(6*p.r),lit:true}));
 function refresh(felled){
  let changed=false;
  for(const root of roots){
   const lit=felled?.has(root.key)??false;
   if(lit===root.lit)continue;
   root.lit=lit;changed=true;
   const {ix,iz,radius}=root;
   for(let j=Math.max(-iz,-radius);j<=Math.min(steps-iz,radius);j++){
    for(let k=Math.max(-ix,-radius);k<=Math.min(steps-ix,radius);k++){
     const i=(iz+j)*stride+ix+k,ao=1-.56*Math.max(0,1-(k*k+j*j)/(radius*radius))**2;
     const factor=lit?1/ao:ao;
     shade.setXYZ(i,shade.getX(i)*factor,shade.getY(i)*factor,shade.getZ(i)*factor);
    }
   }
  }
  if(changed)shade.needsUpdate=true;
 }
 refresh();
 tile.userData.refreshShade=refresh;
}

// 相邻地块共用采样坐标。只给可能出水的三角形附加水面，各河段共享倒影。
function relief(tile,land,plants,soil,wet,yellow){
 const {x0,z0}=tile.userData,{ground,shore,biome}=land;
 const plane=new T.PlaneGeometry(edge,edge,steps,steps).rotateX(-Math.PI/2).translate(x0+4,0,z0+4);
 const p=plane.attributes.position,stride=steps+1;
 const shade=new T.BufferAttribute(new Float32Array(p.count*3),3);
 const tint=new T.Color(),top=new T.Color(),base=new T.Color();
 // 低频生态着色做双线性插值，岸线、岩面和碎石使用实际高程。
 const quilt=Array.from({length:17*17},(_,i)=>{
  const x=x0+i%17*.5,z=z0+(i/17|0)*.5,type=biome(x,z);
  const c=colors[type]||colors.plain,north=yellow(x);
  if(north===undefined||z>=north||type!=='hill'&&type!=='plain')return c;
  return c.clone().lerp(colors.loess,.87*smooth(north-z,1.6,8.2));
 });
 const water=[],bed=[],flow=[],indices=[],current={};
 // 水面只保留河道经过的顶点。同一坐标的各三角面共用流向，避免过弯时水纹逐格错开。
 const waterIndex=new Uint16Array(p.count);
 let alpine=false;
 for(let j=0;j<=steps;j++){
  const z=z0+j/10;
  const v=Math.min(15,j/5|0);
  for(let k=0;k<=steps;k++){
   const i=j*stride+k,x=x0+k/10,y=ground(x,z);
   p.setY(i,y);
   if(y>1.56)alpine=true;
   const u=Math.min(15,k/5|0),q=v*17+u;
   top.lerpColors(quilt[q],quilt[q+1],k/5-u);
   base.lerpColors(quilt[q+17],quilt[q+18],k/5-u);
   tint.lerpColors(top,base,j/5-v).lerp(colors.water,1-smooth(y,.055,.16));
   tint.multiplyScalar(.94+.085*sin(.74*x+1.6*z)+.055*cos(4*z)*sin(4*x));
   shade.setXYZ(i,tint.r,tint.g,tint.b);
   if(!k||!j||Math.min(y,p.getY(i-stride),p.getY(i-1),p.getY(i-stride-1))>.023)continue;
   for(const vertex of [i-stride-1,i-1,i-stride,i-1,i,i-stride]){
    if(!waterIndex[vertex]){
     const X=p.getX(vertex),Z=p.getZ(vertex);
     if(shore(X,Z,current)>.42){current.x=.09*sin(.4*Z);current.z=.085*cos(X*.5)}
     const speed=1.1+.16*sin(.85*Z-X);
     water.push(X,.016,Z);
     waterIndex[vertex]=bed.push(p.getY(vertex));
     flow.push(current.x*speed,current.z*speed);
    }
    indices.push(waterIndex[vertex]-1);
   }
  }
 }
 shadeTrees(tile,plants,shade);
 plane.setAttribute('color',shade);
 plane.computeVertexNormals();
 // 边线法线也从相邻区块取样，陡坡两端不会产生笔直的亮缝。
 const n=plane.attributes.normal;
 function edgeNormal(j,k){
  const x=x0+k/10,z=z0+j/10;
  const dx=ground(x-.1,z)-ground(x+.1,z),dz=ground(x,z-.1)-ground(x,z+.1);
  const len=Math.hypot(dx,.2,dz);
  n.setXYZ(j*stride+k,dx/len,.2/len,dz/len);
 }
 for(let i=0;i<=steps;i++){
  edgeNormal(i,0);edgeNormal(i,steps);edgeNormal(0,i);edgeNormal(steps,i);
 }
 if(alpine)tile.userData.objects.push(...crestRocks(land,x0,z0));
 const surface=new T.Mesh(plane,soil);
 surface.castShadow=alpine;
 surface.receiveShadow=true;tile.add(surface);
 if(!water.length)return;
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(water,3));
 geometry.setAttribute('bed',new T.Float32BufferAttribute(bed,1));
 geometry.setAttribute('flow',new T.Float32BufferAttribute(flow,2));
 geometry.setIndex(indices);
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
  const y=ground(x,z);
  if(y>1.56)r*=.21+.4*Math.abs(sin(1.31*x+z));
  stone.position.set(x,y+r*.09,z);
  stone.rotation.set(random(),random()*6,random());
  stone.scale.set(r,.62*r,.84*r);stone.updateMatrix();boulders.setMatrixAt(i,stone.matrix);
  boulders.setColorAt(i,color.set(0xaca18c).multiplyScalar(.4+random()*.72));
 });
 boulders.receiveShadow=boulders.castShadow=true;tile.add(boulders);
}

export function buildCountryside(group,land,wet,flora){
 const {ground}=land;
 const patches=new Map([['camp',group]]);
 const soil=terrainSurface(true),rock=stoneShape(),mineral=bedrock(),yellow=latitude(land,'黄河');
 mineral.vertexColors=false;
 group.userData.objects.push(...campProps(land));
 function build(x0,z0,key){
  const {plants,grass,stones,props,random}=scatterPatch(land,x0,z0);
  const tile=new T.Group();
  const herbs=meadow(land,key,grass,plants);
  herbs.push(...riverbank(land,key,grass,stones));
  // 高山使用连片岩脊。小块石灰岩留在坡脚和山口。
  const outcrops=props.filter(p=>{
   if(p.id!=='cliff')return true;
   if(p.variant!=='limestone'||ground(p.x,p.z)>2.23)return false;
   const loess=ridgeKind(p.x,p.z)==='mangbluff';
   if(loess){p.id='mangbluff';delete p.variant;p.webOnly=true;p.angle=.45*sin(p.angle)}
   p.r*=loess?.88:.72;
   p.y=ground(p.x,p.z)-p.r*(loess?.27:.31);
   p.stretch=loess?1.02:.87;
   return true;
  });
  tile.userData={x0,z0,objects:outcrops.concat(herbs),herbs};
  relief(tile,land,plants,soil,wet,yellow);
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
