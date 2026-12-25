import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {treeKey,treeTrunks,campProps,edge,scatterPatch,timberAlong} from '../源码/homeland-trees.js';
import {buildCountryside} from '../源码/homeland-landscape.js';

const land=generateHomeland('渭水');
function route(...points){
 let length=0;
 return points.map(({x,z},i)=>{
  if(i)length+=Math.hypot(x-points[i-1].x,z-points[i-1].z);
  return {x,z,length};
 });
}

test('河边两株柳树可砍，独木舟不计入，路肩和圆头按树干位置判定',()=>{
 const [boat,...trees]=campProps(land);
 assert.equal(boat.id,'canoe');
 assert.ok(!boat.treeKey);
 assert.equal(trees.length,2);
 for(const tree of trees){
  const {x,z}=tree;
  assert.equal(tree.id,'willow');
  assert.equal(tree.treeKey,treeKey(tree));
  function hit(...points){
   return timberAlong(land,route(...points)).find(p=>p.key===tree.treeKey);
  }
  const cross=hit({x:x-1,z:z+.39},{x:x+1,z:z+.39});
  assert.ok(Math.abs(cross.length-1)<1e-9);
  assert.equal(hit({x:x-1,z:z+.391},{x:x+1,z:z+.391}),undefined);
  const cap=hit({x:x+.28,z:z-.26},{x:x+1,z});
  assert.equal(cap.length,0);
  assert.equal(hit({x:x+.28,z:z-.28},{x:x+1,z}),undefined);
 }
 const path=route(...trees,boat,...trees);
 const hits=timberAlong(land,path);
 assert.ok(!hits.some(p=>p.key===treeKey(boat)));
 for(const tree of trees)assert.equal(hits.filter(p=>p.key===tree.treeKey).length,1);
 assert.deepEqual(timberAlong({},path),[]);
 assert.deepEqual(timberAlong(land,[]),[]);
});

test('程序林只计算露出水面的树，低岸仍可砍有实体的模型树',()=>{
 const shore={...land,ground:()=>.11,biome:()=>'forest'};
 const dry={...shore,ground:()=>.116};
 const low=scatterPatch(shore,16,16),high=scatterPatch(dry,16,16);
 assert.ok(high.plants.length>0&&low.props.length>0);
 assert.equal(low.plants.length,0);
 const path=route(...high.plants,...high.props);
 const inside=world=>timberAlong(world,path).filter(p=>p.x>=16&&p.x<24&&p.z>=16&&p.z<24);
 const hits=inside(shore);
 assert.deepEqual(new Set(hits.map(p=>p.key)),new Set(low.props.map(treeKey)));
 assert.equal(inside(dry).length,high.plants.length+high.props.length);
});

test('同一片林地改成沙洲、浅滩或农田后不生树，田界外仍能生成树木',()=>{
 const world={...land,features:[],plots:[],ground:()=>.3,biome:()=>'forest',
  shore:()=>Infinity,crossing:()=>Infinity};
 const trunks=changes=>treeTrunks({...world,...changes},-136,-64);
 const original=trunks({});
 assert.ok(original.length>10);
 assert.deepEqual(trunks({shore:()=>.4}),[]);
 assert.deepEqual(trunks({crossing:()=>.4}),[]);
 for(const kind of ['sand','ford','farm'])assert.deepEqual(trunks({biome:()=>kind}),[]);
 // 将农田、耕地资源分别放在原有树干处，检验实际清场距离。
 const {x,z}=original[0];
 for(const patch of [{plots:[{x,z,w:1.6,d:1.2}]},{features:[{x,z,kind:'grain'}]}]){
  const outside=trunks(patch);
  assert.ok(outside.length>0);
  assert.ok(outside.every(t=>Math.hypot(t.x-x,t.z-z)>=1.35));
 }
});

test('同面积的洛阳盆地比南北山地稀疏，程序树和模型树与铺路缓存一致',()=>{
 function count(x0,z0){
  let sum=0;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
   const x=x0+i*edge,z=z0+j*edge;
   const {plants,props}=scatterPatch(land,x,z);
   const roots=plants.concat(props.filter(p=>p.treeKey));
   assert.deepEqual(treeTrunks(land,x,z).map(treeKey),roots.map(treeKey));
   for(const root of roots)assert.ok(land.shore(root.x,root.z)>.41);
   sum+=roots.length;
  }
  return sum;
 }
 const basin=count(0,16);
 for(const mountain of [count(-136,-64),count(-16,56),count(72,48)])assert.ok(basin<mountain);
});

test('斜路、竖路与负坐标区块边界逐棵对照渲染数据，经过同一片林地只记一次',()=>{
 const trunks=campProps(land).filter(p=>p.treeKey);
 const models=[],rocks=[];
 // 从盆地穿过林缘进入山林，确保稀疏平地与密林都参与逐棵核对。
 const span=edge*6,reach=span-2;
 for(let x=-span;x<span;x+=edge)for(let z=-span;z<span;z+=edge){
  const {plants,props}=scatterPatch(land,x,z);
  trunks.push(...plants);
  for(const p of props){
   if(['oak','pine','willow'].includes(p.id)){
    assert.equal(p.treeKey,treeKey(p));
    trunks.push(p);models.push(p);
   }else{
    assert.ok(!p.treeKey);rocks.push(p);
   }
  }
 }
 assert.ok(models.length>0&&rocks.length>0);
 const path=route({x:-8,z:-reach},{x:-8,z:reach},{x:reach,z:-8},{x:-reach,z:-8},
  models[0],rocks[0],{x:-8,z:-reach},{x:-8,z:reach});
 const hits=timberAlong(land,path);
 const expected=new Set();
 for(const p of trunks){
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],d=b.length-a.length;
   const ux=(b.x-a.x)/d,uz=(b.z-a.z)/d;
   const s=Math.min(d,Math.max(0,(p.x-a.x)*ux+(p.z-a.z)*uz));
   if(Math.hypot(a.x+ux*s-p.x,a.z+uz*s-p.z)>.39)continue;
   expected.add(treeKey(p));
   const match=hits.find(h=>h.key===treeKey(p));
   assert.ok(match&&Math.abs(match.length-a.length-s)<1e-8);
   break;
  }
 }
 assert.ok(expected.size>20);
 assert.equal(hits.length,expected.size);
 assert.deepEqual(new Set(hits.map(treeKey)),expected);
 assert.ok(hits.every((p,i)=>!i||p.length>=hits[i-1].length));
});

test('长斜路只生成沿途区块，镜头顺序、缓存淘汰与模型变动不影响再次查询',()=>{
 let calls=0;
 const world={...land,scatter:key=>{calls++;return land.scatter(key)}};
 const path=route({x:80,z:80},{x:-80,z:-80});
 const first=timberAlong(world,path),count=calls;
 assert.ok(first.length>0&&count<80);
 assert.deepEqual(timberAlong(world,path),first);
 assert.equal(calls,count);
 const props=campProps(world);
 props[1].x=100;world.random();
 for(let i=0;i<140;i++){
  const patch=scatterPatch(world,80+(i%8)*edge,Math.floor(i/8)*edge-80);
  for(const p of [...patch.props,...patch.plants])p.z=0;
 }
 const before=calls;
 assert.deepEqual(timberAlong(world,path),first);
 assert.ok(calls>before);
 assert.deepEqual(campProps(world),campProps(land));
});

test('程序树倒下只撤销自身的遮蔽，重复刷新仍保留邻树阴影',()=>{
 const {Group}=createRequire(new URL('../源码/package.json',import.meta.url))('three');
 const group=new Group();
 group.userData.objects=[];
 let country,plants;
 // 在 Node 中跳过纹理下载，仍使用真实的 Three.js 地形和顶点缓冲区。
 const original=globalThis.document;
 try{
  globalThis.document={documentElement:{dataset:{}},createElementNS:()=>({addEventListener(){}})};
  country=buildCountryside(group,land,{}, {grow(tile,p){plants=p}});
 }finally{
  if(original)globalThis.document=original;
  else delete globalThis.document;
 }
 // 在林地里找一对真实树影相交的树，出生地的草甸无需满足这个条件。
 let x0,z0,tree;
 const u=p=>Math.round((p.x-x0)*10),v=p=>Math.round((p.z-z0)*10);
 const overlap=(a,b)=>a!==b&&Math.hypot(u(a)-u(b),v(a)-v(b))<Math.ceil(6*b.r);
 for(const x of [-2*edge,-3*edge,-4*edge]){
  x0=x;z0=-edge;
  country.update({x:x0+4,z:z0+3,w:1,h:1});
  tree=plants.find(p=>plants.some(q=>overlap(p,q)));
  if(tree)break;
 }
 assert.ok(tree);
 const tile=country.patches.get(x0+'_'+z0),shade=tile.children[0].geometry.attributes.color;
 const other=plants.find(p=>overlap(tree,p)),i=u(tree)+v(tree)*81;
 const initial=shade.getX(i),felled=new Map([[treeKey(tree),0]]);
 tile.userData.refreshShade(felled);
 assert.ok(Math.abs(shade.getX(i)*.44-initial)<1e-6);
 const version=shade.version;
 tile.userData.refreshShade(felled);
 assert.equal(shade.version,version);
 const shadow=shade.getX(i);
 felled.set(treeKey(other),1);
 tile.userData.refreshShade(felled);
 assert.ok(shade.getX(i)>shadow);
 country.dispose();
});
