import test from 'node:test';
import assert from 'node:assert/strict';
import {createChart} from '../源码/homeland-chart.js';
import {createExploration} from '../源码/exploration.js';

// 记录 Canvas 接到的裁切、标记与雾层擦除指令，不依赖浏览器或额外的图形库。
function canvas(){
 const el={width:160,height:80,clientWidth:160,clientHeight:80,
  getBoundingClientRect:()=>({left:10,top:5,width:160,height:80}),
  setPointerCapture(id){this.captured=id}
 };
 const ctx={canvas:el,images:[],dots:[],frames:[],cleared:[],labels:[],
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  putImageData(){},fillRect(){},save(){},restore(){},moveTo(){},lineTo(){},stroke(){},setLineDash(){},
  drawImage(...args){
   if(this.globalCompositeOperation==='source-over')this.cleared=[];
   this.images.push(args);
  },
  strokeRect(...args){this.frames.push(args)},
  beginPath(){this.circle=null},
  arc(x,y,r){this.circle={x,y,r}},
  fill(){
   if(!this.circle)return;
   if(this.globalCompositeOperation==='destination-out')this.cleared.push(this.circle);
   else this.dots.push({...this.circle,color:this.fillStyle});
  },
  getImageData(x,y){
   const visible=this.cleared.some(p=>Math.hypot(p.x-x-.5,p.y-y-.5)<p.r);
   return {data:[0,0,0,visible?0:255]};
  },
  measureText:()=>({width:12}),fillText(label){this.labels.push(label)}
 };
 el.getContext=()=>ctx;
 return el;
}

function fixture(){
 const sheet=canvas(),ctx=sheet.getContext(),overlay=canvas().getContext();
 const state={founded:true,roads:[],facilities:[],outposts:[],houses:[],units:[]};
 const view={x:0,z:0,w:8,h:4};
 const camp={view,place(x,z){Object.assign(view,{x,z})},screen:p=>({x:80+p.x,y:40+p.z,scale:1})};
 const land={seed:'苇湾',bounds:{minX:-80,maxX:80,minZ:-40,maxZ:40},biome:()=> 'plain',ground:()=>.2,
  hub:{x:0,z:0},fords:[],features:[
   {x:2,z:1,kind:'grain',name:'谷物'},{x:-3,z:1,kind:'tribe',name:'山部',r:2}
  ]};
 const prev=globalThis.document;
 let chart;
 try{
  globalThis.document={createElement:canvas};
  chart=createChart(sheet,land,camp);
 }finally{
  if(prev)globalThis.document=prev;
  else delete globalThis.document;
 }
 function draw(mist=true){
  ctx.images=[];ctx.dots=[];ctx.frames=[];overlay.labels=[];
  return chart.draw(state,mist,overlay);
 }
 const pointer=(x,y,id=1)=>({clientX:10+x,clientY:5+y,pointerId:id,isPrimary:true,button:0,preventDefault(){}});
 return {sheet,ctx,overlay,state,view,land,chart,draw,pointer};
}

test('默认近景跟随视角，保留一倍半相机范围，到地图边缘停止平移，切回全图可精确定位',()=>{
 const {sheet,view,chart,ctx,draw,pointer}=fixture();
 const crop=()=>{
  draw();
  const [map,x,z,w,h]=ctx.images[0];
  return [x/map.width,z/map.height,w/map.width,h/map.height];
 };
 assert.equal(chart.isLocal,true);
 assert.deepEqual(crop(),[.375,.375,.25,.25]);
 assert.deepEqual(ctx.frames.at(-1),[64,32,32,16]);
 view.x=20;view.z=10;
 assert.deepEqual(crop(),[.5,.5,.25,.25]);
 view.w=32;view.h=20;
 assert.deepEqual(crop(),[.4375,.4375,.375,.375]);
 view.x=74;view.z=-34;
 assert.deepEqual(crop(),[.625,0,.375,.375]);
 chart.setLocal(false);
 assert.equal(chart.isLocal,false);
 assert.deepEqual(crop(),[0,0,1,1]);
 sheet.onpointerdown(pointer(30,32));
 assert.deepEqual([view.x,view.z],[-50,-8]);
 sheet.onpointerup(pointer(30,32));
 chart.setLocal(true);
 assert.deepEqual(crop(),[0,.2125,.375,.375]);
});

test('拖动期间固定按下时的映射，忽略其他指针，松开或取消后重新跟随',()=>{
 const {sheet,view,draw,pointer}=fixture();
 draw();
 sheet.onpointerdown({...pointer(120,60),button:2});
 assert.equal(view.x,0);
 sheet.onpointerdown(pointer(120,60));
 assert.equal(sheet.captured,1);
 assert.deepEqual([view.x,view.z],[10,5]);
 draw();
 sheet.onpointermove(pointer(0,0,2));
 assert.deepEqual([view.x,view.z],[10,5]);
 for(const x of [128,136,128]){
  sheet.onpointermove(pointer(x,60));
  assert.deepEqual([view.x,view.z],[(x-80)/4,5]);
  draw();
 }
 sheet.onpointerup(pointer(128,60));draw();
 sheet.onpointerdown(pointer(80,40));
 assert.deepEqual([view.x,view.z],[12,5]);
 sheet.onpointermove(pointer(-40,100));
 assert.deepEqual([view.x,view.z],[-8,15]);
 sheet.onpointercancel(pointer(0,0));
 sheet.onpointermove(pointer(130,40));
 assert.deepEqual([view.x,view.z],[-8,15]);
});

test('近景、全图和临时关雾共用探索记录，未知地标及标签不会泄露，已知点保留原色',()=>{
 const {chart,land,ctx,overlay,state,draw}=fixture();
 const [grain,tribe]=land.features;
 state.houses.push({site:{x:1,z:0},progress:1});
 chart.reveal(grain,2);
 for(const local of [true,false,true]){
  chart.setLocal(local);
  assert.equal(draw(false),1);
  assert.equal(ctx.images.length,1);
  assert.ok(overlay.labels.includes('山部'));
  assert.equal(draw(true),1);
  assert.equal(ctx.images.length,2);
  assert.deepEqual(overlay.labels,['谷物']);
  assert.deepEqual(ctx.dots.map(p=>p.color),['#ffcf6c','#ffdf8a','#f9c47d']);
  assert.equal(chart.known(grain),true);
  assert.equal(chart.explored(grain),true);
  assert.equal(chart.known(tribe),false);
  assert.equal(chart.explored(tribe),false);
  assert.equal(chart.explored({x:81,z:0}),false);
 }
 chart.reveal(tribe,2);
 assert.equal(draw(),2);
 assert.equal(chart.known(tribe),true);
 assert.equal(chart.explored(tribe),true);
});

test('恢复探索时重放两张图的足迹，原地扩视、停留和换队不揭开中间的迷雾',()=>{
 const {chart,land,view,state,draw}=fixture(),[grain,tribe]=land.features;
 land.founder={x:35,z:0};land.hub={x:34,z:1};land.homes=[];land.trail=[];
 Object.assign(view,{depth:.77,rise:.64,revision:0});
 const main=canvas(),ctx=main.getContext(),stamps=[];
 ctx.clearRect=()=>{};
 const prev=globalThis.document;
 let fog;
 try{
  globalThis.document={createElement(){
   const sheet=canvas(),ink=sheet.getContext();
   ink.translate=(x,y)=>{ink.center=[x,y]};
   ink.scale=(x,y)=>{ink.radius=[x,y]};
   ink.createRadialGradient=()=>({addColorStop(){}});
   ink.fillRect=()=>{if(ink.globalCompositeOperation==='destination-out')stamps.push([...ink.center,...ink.radius])};
   return sheet;
  }};
  fog=createExploration(main,{view},land,chart);
 }finally{
  if(prev)globalThis.document=prev;
  else delete globalThis.document;
 }
 const scout={x:2,z:1,id:1},other={x:-32,z:-4,id:6};
 state.units=[scout,other];state.moved=0;
 fog.update(state,true);
 assert.ok(chart.known(grain)&&!chart.known(tribe));
 assert.equal(chart.explored({x:-18,z:0}),false);
 scout.x=9.214;
 fog.update(state,false);draw(false);
 chart.setLocal(false);
 const saved=JSON.parse(JSON.stringify(chart.snapshot())),prior=stamps.slice();
 assert.ok(chart.explored({x:7,z:1}));
 scout.x=-45;fog.update(state,true);
 assert.ok(chart.known(tribe));
 stamps.length=0;
 chart.restore(saved);scout.x=9.214;fog.update(state,true);
 assert.equal(chart.isLocal,false);
 assert.deepEqual(stamps,prior);
 assert.deepEqual(chart.snapshot(),saved);
 assert.ok(chart.known(grain)&&!chart.known(tribe));
 assert.ok(chart.explored({x:7,z:1})&&chart.explored(other));
 assert.ok(!chart.explored(tribe)&&!chart.explored({x:-18,z:1}));
});

test('换地图或探索记录损坏时拒绝读档，不改动原探索范围',()=>{
 const {chart,land}=fixture();
 chart.reveal(land.features[0],2);
 const saved=chart.snapshot();
 for(const broken of [{seed:'异地'},{local:'no'},{path:'X'},{path:'AAAA'},{path:'////'},{path:'AAAAAAAA'}]){
  assert.throws(()=>chart.restore({...saved,...broken}),/探索记录/);
  assert.deepEqual(chart.snapshot(),saved);
 }
});
