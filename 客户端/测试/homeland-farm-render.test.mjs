import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createFarm} from '../源码/homeland-farm.js';
import {clearMeadow} from '../源码/homeland-meadow.js';
import {createChart} from '../源码/homeland-chart.js';

const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const ground=(x,z)=>.24+x*.012+z*.037;
const plot=x=>({x,z:1,w:1.1,d:.8,custom:true,angle:0});
const canal=()=>({origin:0,inlet:{x:.5,z:3},length:4,progress:0,
 path:[{x:1,z:3,length:0},{x:3,z:3,length:2},{x:5,z:3,length:4}]});

test('行军时不破土，取消中间田块只释放本田，分邑与苇湾的田垄各自生长',()=>{
 const scene=new T.Scene();
 const farm=createFarm(scene,ground);
 const village={plots:[plot(20)],fields:[0]};
 const state={time:12,plots:[plot(1),plot(7),plot(9)],fields:[1,0,0],outposts:[village]};
 const draw=()=>farm.update(state);
 draw();
 const root=scene.children[0],base=root.children[0];
 assert.equal(root.children.length,1);
 assert.ok(base.getObjectByName('禾苗').visible);
 state.fields[1]=.42;state.fields[2]=1;village.fields[0]=.1;draw();
 const [,active,finished,remote]=root.children;
 const soil=active.getObjectByName('田垄').geometry;
 assert.ok(soil.drawRange.count>0&&soil.drawRange.count<soil.index.count);
 assert.ok(!active.getObjectByName('禾苗').visible);
 const first=soil.drawRange.count;
 state.fields[1]=.75;draw();
 assert.ok(soil.drawRange.count>first);
 let freed=0;
 active.children.forEach(m=>m.geometry.addEventListener('dispose',()=>freed++));
 state.plots.splice(1,1);state.fields.splice(1,1);village.fields[0]=1;draw();
 assert.equal(freed,2);
 assert.deepEqual(root.children,[base,finished,remote]);
 assert.ok(remote.getObjectByName('禾苗').visible);
 village.fields[0]=0;draw();
 assert.equal(remote.parent,null);
 farm.dispose();
 assert.equal(scene.children.length,0);
});

test('开局不生成任何田垄沟渠，玩家选线后从水头贴坡挖到施工处，竣工后才通水',()=>{
 const scene=new T.Scene(),farm=createFarm(scene,ground);
 const c=canal(),state={plots:[],fields:[],time:4,canals:[]};
 const draw=()=>farm.update(state);
 draw();
 assert.equal(scene.children[0].children.length,0);
 state.canals.push(c);draw();
 assert.ok(!scene.getObjectByName('渠水'));
 assert.ok(!scene.getObjectByName('引水沟'));
 c.progress=.5;draw();
 const group=scene.getObjectByName('引水沟');
 const bank=group.getObjectByName('沟岸').geometry,water=group.getObjectByName('渠水');
 const p=bank.attributes.position,end=bank.index.getX(bank.drawRange.count-2);
 assert.ok(Math.abs(p.getX(0)-.5)<1e-5);
 assert.ok(Math.abs(p.getX(end)-3)<.04);
 assert.ok(!water.visible);
 c.progress=1;draw();
 assert.equal(bank.drawRange.count,bank.index.count);
 assert.ok(water.visible);
 const flow=water.geometry.attributes.position;
 for(let i=0;i<flow.count;i++){
  const x=flow.getX(i),z=flow.getZ(i);
  assert.ok(Math.abs(flow.getY(i)-ground(x,z)-.022)<1e-5);
 }
 assert.equal(flow.getX(flow.count-1),5);
 const freed=new Set(),resources=new Set();
 scene.traverse(node=>{
  if(node.isMesh){resources.add(node.geometry);resources.add(node.material)}
 });
 for(const item of resources)item.addEventListener('dispose',()=>freed.add(item));
 farm.dispose();
 assert.equal(group.parent,null);
 assert.equal(scene.children.length,0);
 assert.deepEqual(freed,resources);
 const fresh=createFarm(scene,ground);
 fresh.update({plots:[],fields:[],time:0,canals:[]});
 assert.ok(!scene.getObjectByName('引水沟'));
 fresh.dispose();
});

test('停工后只保留已挖的通水段，续挖的折线渠可独立开工和通水',()=>{
 const scene=new T.Scene(),farm=createFarm(scene,ground),c=canal();
 c.progress=.5;
 const state={time:1,plots:[],fields:[],canals:[c]};
 farm.update(state);
 const old=scene.getObjectByName('引水沟');
 assert.ok(!old.getObjectByName('渠水').visible);
 const first={...c,path:c.path.slice(0,2),progress:1,length:2};
 const next={inlet:{x:3,z:3},path:[{x:3,z:3,length:0},{x:3,z:4,length:1},{x:4,z:4,length:2}],length:2,progress:.75};
 state.canals=[first,next];
 farm.update(state);
 const [main,branch]=scene.children[0].children;
 assert.equal(old.parent,null);
 const wet=main.getObjectByName('渠水'),dry=branch.getObjectByName('渠水');
 assert.ok(wet.visible&&!dry.visible);
 const end=wet.geometry.attributes.position;
 assert.equal(end.getX(end.count-2),3);
 next.progress=1;farm.update(state);
 assert.ok(dry.visible);
 const line=dry.geometry.attributes.position;
 for(let i=1;i<line.count;i+=3){
  assert.ok(Math.abs(line.getX(i)-3)<1e-5||Math.abs(line.getZ(i)-4)<1e-5);
 }
 assert.equal(line.getX(line.count-2),4);assert.equal(line.getZ(line.count-2),4);
 farm.dispose();
});

function grassTile(){
 const tile=new T.Group(),positions=[],indices=[];
 const herbs=[{x:1,z:1},{x:3,z:1},{x:.7,z:3},{x:2,z:3},{x:4,z:3},{x:6,z:3}];
 for(const p of herbs){
  p.r=.2;
  const i=positions.length/3,{x,z}=p;
  positions.push(x-.1,0,z,x+.1,0,z,x+.1,.2,z,x-.1,.2,z);
  indices.push(i,i+1,i+2,i+2,i+3,i);
 }
 tile.userData={x0:0,z0:0,herbs};
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setIndex(indices);
 const cards=new T.Mesh(geometry);
 cards.name='林木与粟田';tile.add(cards);
 return tile;
}

test('田地和沟渠同时清除草丛模型及叶片，取消可恢复，重进区块清理一致',()=>{
 const c=canal(),village={plots:[plot(3)],fields:[0]};
 const state={houses:[],outposts:[village],roads:[],plots:[plot(1)],fields:[0],canals:[c]};
 const tile=grassTile(),geometry=tile.children[0].geometry;
 const original=geometry.index.array.slice();
 const check=(t,hidden)=>{
  clearMeadow([t],state);
  const g=t.children[0].geometry;
  const visible=t.userData.herbs.flatMap((p,i)=>p.cleared?[]:[i]);
  assert.deepEqual(visible,[0,1,2,3,4,5].filter(i=>!hidden.includes(i)));
  const cards=Array.from(g.index.array.slice(0,g.drawRange.count)).filter((v,i)=>i%6===0);
  assert.deepEqual(cards,visible.map(i=>4*i));
 };
 check(tile,[]);
 state.fields[0]=.1;village.fields[0]=.1;c.progress=.5;
 check(tile,[0,1,2,3]);
 const version=geometry.index.version;
 check(tile,[0,1,2,3]);assert.equal(geometry.index.version,version);
 state.plots.pop();state.fields.pop();c.progress=1;
 check(tile,[1,2,3,4]);check(grassTile(),[1,2,3,4]);
 village.fields[0]=0;state.canals=[];
 check(tile,[]);assert.deepEqual(geometry.index.array,original);
});

test('小地图标出建成的田和沟，绘制在迷雾下，近景与全图不改变探索记录',()=>{
 const log=[];
 function canvas(){
  const element={width:160,height:80};
  const ctx={canvas:element,createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
   putImageData(){},save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},arc(){},fill(){},
   drawImage(){log.push('底图或雾层')},strokeRect(){},
   fillRect(x,y,w){if(this.fillStyle==='#d1d568')log.push(w)},
   stroke(){if(this.strokeStyle==='#79e2e2')log.push('通水')}
  };
  element.getContext=()=>ctx;return element;
 }
 const land={ground,hub:{x:0,z:0},bounds:{minX:-80,maxX:80,minZ:-40,maxZ:40},
  features:[],fords:[],biome:()=>'plain'};
 const prev=globalThis.document;
 let chart;
 try{
  globalThis.document={createElement:canvas};
  chart=createChart(canvas(),land,{view:{x:0,z:0,w:8,h:4}});
 }finally{
  if(prev)globalThis.document=prev;else delete globalThis.document;
 }
 const c=canal(),state={founded:true,units:[],facilities:[],roads:[],houses:[],
  plots:[plot(1)],fields:[.5],outposts:[{site:{x:4,z:1},plots:[plot(6)],fields:[1]}],canals:[c]};
 const draw=()=>{
  log.length=0;
  assert.equal(chart.draw(state,true,canvas().getContext()),0);
  return log;
 };
 c.progress=.8;
 assert.deepEqual(draw(),['底图或雾层',4.4,'底图或雾层']);
 state.fields[0]=1;c.progress=1;
 assert.deepEqual(draw(),['底图或雾层',4.4,4.4,'通水','底图或雾层']);
 chart.setLocal(false);
 assert.deepEqual(draw(),['底图或雾层',3,3,'通水','底图或雾层']);
});
