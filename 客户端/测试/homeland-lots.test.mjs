import {hallWidth,homeRadius,villageRadius,facilityRadius} from '../源码/homeland-dimensions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {constructionTrees,crosses,lotReason} from '../源码/homeland-lots.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {campProps,scatterPatch,treeKey,edge} from '../源码/homeland-trees.js';
import {createLocalMarch,houseDoor,houseRadius,roadHalfWidth} from '../源码/homeland-march.js';

const flat={ground:()=>.2,passable:()=>true};
const at=(x,z)=>({x,z});
const zero=at(0,0),land=generateHomeland('渭水');

test('建屋检查院内、圆周和门口的可通行性，支持离聚点很远的任意坐标',()=>{
 const bounds={minX:-150,maxX:150,minZ:-85,maxZ:85};
 const world={...flat,bounds,hub:zero};
 for(const site of [undefined,at(Infinity,0),at(0,NaN)])assert.ok(lotReason(world,{},site));
 assert.equal(lotReason(world,{},at(-138.3518,79.035)),'');
 assert.match(lotReason(world,{},at(-150+houseRadius-.01,0)),/地图/);
 assert.match(lotReason(world,{},at(2,85-houseDoor+.01)),/地图/);
 assert.match(lotReason({...flat,ground:(x,z)=>z>houseDoor-.01?.085:.2},{},zero),/水/);
 assert.match(lotReason({...flat,ground:(x,z)=>x>houseRadius-.01?1.6:.2},{},zero),/山/);
 assert.match(lotReason({...flat,ground:(x,z)=>Math.abs(z-houseRadius/2)<.01?.41:.2},{},zero),/起伏/);
 const shelf={...flat,passable:(x,z,surveyed)=>surveyed||z<houseDoor-.01};
 assert.match(lotReason(shelf,{trail:.8},zero),/勘察/);
 assert.equal(lotReason(shelf,{trail:1},zero),'');
 assert.match(lotReason({...flat,passable:x=>x> -houseRadius+.01},{trail:1},zero),/通行/);
});

test('避开原聚点、新聚点、两地实际选中的田块、各类地标及沟渠',()=>{
 const plot={...at(6,0),w:2,d:.8,angle:Math.PI/2};
 const world={...flat,hub:zero};
 assert.match(lotReason(world,{},at(hallWidth+houseRadius-.01,.4)),/聚点/);
 assert.equal(lotReason(world,{},at(6,1+houseRadius-.01)),'');
 const home={plots:[plot]};
 assert.match(lotReason(world,home,at(6,1+houseRadius-.01)),/田地/);
 assert.equal(lotReason(world,home,at(7.25,.1)),'');
 const state={outposts:[{site:zero,plots:[plot]}]};
 assert.match(lotReason(flat,state,at(.7,0)),/聚点/);
 assert.match(lotReason(flat,state,at(6,1+houseRadius-.01)),/田地/);
 for(const kind of ['wood','stone','grain','tribe','village']){
  assert.ok(lotReason({...flat,features:[{kind,...zero}]},{},at(.88,.5)));
 }
 assert.equal(lotReason(flat,{},zero),'');
 for(const progress of [0,.4,1]){
  const canals=[{path:[at(-2,houseDoor),at(2,houseDoor)],progress}];
  assert.match(lotReason(flat,{canals},zero),/沟渠/);
 }
 assert.match(lotReason({...flat,trail:[at(-2,0),at(2,0)]},{},zero),/小路/);
});

test('迁居释放旧宅位置，施工中和已落成的居民屋均保留南侧通道',()=>{
 const world={...flat,homes:[zero],shelters:[at(5,0)]};
 assert.match(lotReason(world,{moved:0},zero),/住宅/);
 assert.match(lotReason(world,{moved:0},at(5,0)),/安置点/);
 assert.equal(lotReason(world,{moved:1},zero),'');
 assert.ok(lotReason(world,{moved:1},at(5,0)));
 for(const progress of [0,.6,1]){
  const state={houses:[{site:zero,progress,origin:3}]};
  for(const site of [at(2*houseRadius-.01,0),at(0,houseDoor+houseRadius),at(0,-houseDoor-houseRadius)])assert.ok(lotReason(flat,state,site));
  assert.equal(lotReason(flat,state,at(2*houseRadius+.01,0)),'');
 }
});

test('道路整段含圆头预留占地，门口可接路，规划中和未完工段同样生效',()=>{
 const path=[at(-8,0),at(8,0),at(8,0),at(12,4)];
 assert.ok(crosses(9,1,path,.1));
 assert.ok(crosses(-8.5,0,path,.51));
 assert.ok(!crosses(-8.5,0,path,.49));
 assert.ok(!crosses(0,0,[],.1));
 assert.ok(crosses(0,0,[zero],.1));
 for(const progress of [0,.2,1]){
  const state={roads:[{path,progress}]};
  assert.match(lotReason(flat,state,at(3,houseRadius+roadHalfWidth-.01)),/道路/);
  assert.equal(lotReason(flat,state,at(3,-houseDoor)),'');
 }
});

test('允许在树位建屋，院落与门口预览只统计尚未清理的树木',()=>{
 // 从真实植被里选一株独立的树，确保院子和门口都不受相邻树干或地形影响。
 const cleared={...land,scatter:undefined};
 let trunk;
 for(let z=-2*edge;z<=2*edge&&!trunk;z+=edge){
  const {plants,props}=scatterPatch(land,edge,z);
  const trees=plants.concat(props.filter(p=>p.treeKey));
  trunk=plants.find(t=>t.x>edge+1.2&&t.z>z+1.2&&t.x<2*edge-1.2&&t.z<z+edge-1.2&&
   trees.every(p=>p===t||Math.hypot(t.x-p.x,t.z-p.z)>1.2)&&!lotReason(cleared,{},t));
 }
 assert.ok(trunk);
 const site=at(trunk.x,trunk.z),felled=new Map();
 assert.equal(lotReason(land,{felled},site),'');
 const hit=()=>constructionTrees(land,{felled},'house',site).some(p=>treeKey(p)===treeKey(trunk));
 assert.ok(hit());
 assert.equal(felled.size,0);
 felled.set(treeKey(trunk),0);
 assert.equal(lotReason(land,{felled},site),'');
 assert.equal(hit(),false);
 const world={...land,...flat,hub:at(-12,-12),homes:[],shelters:[],trail:[]};
 const willow=campProps(world).find(p=>p.id==='willow');
 const gate=at(willow.x,willow.z-houseDoor);
 assert.equal(lotReason(world,{},gate),'');
 assert.ok(constructionTrees(world,{},'house',gate).some(p=>treeKey(p)===willow.treeKey));
});

test('渭水开局河畔平原可连续选建两屋，工人能绕过屋身到达门口',()=>{
 const march=createLocalMarch(land,land.ground);
 const crew={x:land.hub.x+1.02,z:.13,id:6};
 const state={founded:true,moved:0,trail:0,houses:[]};
 for(const site of [at(-3.58,1.65),at(-1.29,1.65)]){
  assert.equal(lotReason(land,state,site),'');
  state.houses.push({site,origin:0,progress:0});
  const gate=at(site.x,site.z+houseDoor);
  assert.equal(march.send(crew,gate.x,gate.z,state),'');
  march.tick(crew,40);
  assert.deepEqual(at(crew.x,crew.z),gate);
  state.houses.at(-1).progress=1;
 }
});

test('院落按新尺寸紧邻，资源地只在建场后改用缩小的实际院场',()=>{
 assert.equal(houseRadius,.75*.75);
 assert.ok(houseDoor>=houseRadius+roadHalfWidth);
 const left=at(1.043,1.399);
 const border=(world,state,r)=>{
  const atEdge=gap=>lotReason({...flat,...world},state,at(left.x+r+houseRadius+gap,left.z));
  assert.ok(atEdge(-.001));
  assert.equal(atEdge(.001),'');
 };
 border({hub:left},{},hallWidth);
 border({homes:[left]},{},homeRadius);
 border({},{houses:[{site:left}]},houseRadius);
 for(const kind of ['tribe','village'])border({features:[{...left,kind,r:4.2}]},{},villageRadius);
 for(const kind of ['wood','stone']){
  const site={...left,kind,r:1.45},world={features:[site]};
  border(world,{},site.r);
  for(const progress of [0,.5,1])border(world,{facilities:[{site,progress}]},facilityRadius);
  assert.equal(site.r,1.45);
 }
});
