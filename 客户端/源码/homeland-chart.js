import {ridgeTitles} from './homeland-ridges.js';
import {paintMist} from './exploration.js';
import {paintRidges} from './homeland-atlas-relief.js';
import {createSurvey} from './homeland-survey.js';

// 小地图只显示真实探明的地点。隐藏迷雾可以临时看全图，不改变记录。
const hues={plain:[188,172,114],forest:[87,109,69],marsh:[114,152,135],hill:[168,130,82],
 mountain:[117,84,62],canyon:[214,181,128],water:[66,127,140],ford:[197,212,188]};
const inks={grain:'#ffcf6c',wood:'#bde797',stone:'#eee8cc',clay:'#ffa27b',copper:'#ff9854',jade:'#6ee6d0',
 village:'#97e7cf',tribe:'#ff9774',ford:'#bcf2ff'};
const tone=p=>p.faction==='neutral'?inks.village:inks[p.kind];
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

// 底图仅生成一次。加密采样使近景保留岸线弯曲和山脊明暗。
function paintLand(map,land){
 const {minX,maxX,minZ,maxZ}=land.bounds;
 const {width,height}=map.canvas,dx=(maxX-minX)/width,dz=(maxZ-minZ)/height;
 const image=map.createImageData(width,height),heights=new Float32Array(width*height);
 for(let v=0;v<height;v++)for(let u=0;u<width;u++){
  const x=minX+(u+.5)*dx,z=minZ+(v+.5)*dz,y=land.ground(x,z);
  const kind=land.biome(x,z);
  const [r,g,b]=hues[kind];
  heights[v*width+u]=y;
  const light=kind==='water'?clamp(1.1+y,.65,1.15):kind==='mountain'?1:
    clamp(1+(y-land.ground(x-.4,z-.34))*.9,.67,1.37);
  const offset=(v*width+u)*4;
  image.data[offset]=r*light;image.data[offset+1]=g*light;
  image.data[offset+2]=b*light;image.data[offset+3]=255;
 }
 paintRidges(image,heights,1/Math.max(dx,dz));
 map.putImageData(image,0,0);
}

function frame(ctx,x,z,w,h){
 // 双描边在雾区和亮色河滩都能读清。缩至全图后仍留出视框中心。
 ctx.strokeStyle='#0e1a1ad9';ctx.lineWidth=5;ctx.strokeRect(x,z,w,h);
 ctx.strokeStyle='#ffe6a0';ctx.lineWidth=2;ctx.strokeRect(x,z,w,h);
 const d=Math.min(10,w/4,h/4);
 ctx.beginPath();
 for(const i of [0,1])for(const j of [0,1]){
  const a=x+i*w,b=z+j*h;
  ctx.moveTo(a+(i?-d:d),b);ctx.lineTo(a,b);ctx.lineTo(a,b+(j?-d:d));
 }
 ctx.strokeStyle='#fff8de';ctx.lineWidth=3.5;ctx.stroke();
}

export function createChart(canvas,land,camp){
 const {minX,maxX,minZ,maxZ}=land.bounds;
 const worldW=maxX-minX,worldH=maxZ-minZ;
 const width=canvas.width,height=Math.round(worldH*width/worldW);
 canvas.height=height;
 const ctx=canvas.getContext('2d');
 const mountains=ridgeTitles(land);
 const locations=[...land.features,...land.fords.map(p=>({...p,kind:'ford',name:'浅滩'}))];
 const discovered=new Set();
 const layer=(willReadFrequently=false)=>{
  const sheet=document.createElement('canvas');
  sheet.width=width*2;sheet.height=height*2;
  return sheet.getContext('2d',{willReadFrequently});
 };
 const map=layer(),fog=layer(true);
 const col=x=>(x-minX)*fog.canvas.width/worldW,row=z=>(z-minZ)*fog.canvas.height/worldH;
 paintLand(map,land);
 let ring=null;
 const survey=createSurvey(land.bounds);
 function reset(){
  ring=null;discovered.clear();
  fog.globalCompositeOperation='source-over';
  paintMist(fog,fog.canvas.width,fog.canvas.height);
  fog.fillStyle='#10272677';fog.fillRect(0,0,fog.canvas.width,fog.canvas.height);
  fog.globalCompositeOperation='destination-out';
 }
 function uncover(p,r){
  // 只有边界附近的迷雾变化时才需要重新采样，平移与缩放只改变投影。
  if(ring&&Math.abs(Math.hypot(p.x-ring.site.x,p.z-ring.site.z)-ring.r)<=r+1)ring=null;
  fog.beginPath();
  fog.arc(col(p.x),row(p.z),r*fog.canvas.width/worldW*.82,0,Math.PI*2);fog.fill();
  for(const site of locations){
   if(Math.abs(site.x-p.x)<r&&!discovered.has(site)&&Math.hypot(site.x-p.x,site.z-p.z)<r*.86)discovered.add(site);
  }
 }
 survey.attach(reset,uncover);

 let local=true,drag=null,shown=null;
 function region(){
  const v=camp.view;
  const scale=local?Math.min(1,Math.max(.25,v.w*1.5/worldW,v.h*1.5/worldH)):1;
  const w=worldW*scale,h=worldH*scale;
  return {x:clamp(v.x-w/2,minX,maxX-w),z:clamp(v.z-h/2,minZ,maxZ-h),w,h};
 }
 function setLocal(value){
  local=!!value;shown=null;drag=null;
 }
 function locate(e){
  const box=canvas.getBoundingClientRect(),{x,z,w,h}=drag.region;
  camp.place(x+w*clamp((e.clientX-box.left)/box.width,0,1),
             z+h*clamp((e.clientY-box.top)/box.height,0,1));
 }
 // 按下时冻结正在显示的范围，让视框跟着指针移动；松开后近景才重新居中。
 canvas.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||drag)return;
  e.preventDefault();canvas.setPointerCapture(e.pointerId);
  drag={id:e.pointerId,region:shown||region()};locate(e);
 };
 canvas.onpointermove=e=>{if(drag?.id===e.pointerId)locate(e)};
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(drag?.id===e.pointerId)drag=null;
 };

 // 建设圈在已探索处贴合地表。迷雾下按平面投影，避免通过边线暴露山脊。
 function boundary(ctx,site,r,shrouded){
  const {view:v}=camp,center=camp.screen(site);
  const radius=r*v.scale;
  const {clientWidth:w,clientHeight:h}=ctx.canvas;
  if(center.x+radius<0||center.x-radius>w||center.y+radius*v.depth+3*v.scale<0||center.y-radius*v.depth-3*v.scale>h)return;
  if(ring?.site!==site||ring.r!==r||ring.shrouded!==shrouded){
   const points=[];
   for(let i=0;i<144;i++){
    const a=i*Math.PI/72,dx=r*Math.cos(a),dz=r*Math.sin(a);
    const p={x:site.x+dx,z:site.z+dz};
    const dy=shrouded&&!explored(p)?dz*v.depth:(camp.screen(p,.02).y-center.y)/v.scale;
    points.push({dx,dy});
   }
   ring={site,r,shrouded,points};
  }
  const markers=[];
  ctx.save();ctx.beginPath();
  for(const [i,{dx,dy}] of ring.points.entries()){
   const x=center.x+dx*v.scale,y=center.y+dy*v.scale;
   ctx.lineTo(x,y);
   if(i%18===0)markers.push({x,y});
  }
  ctx.closePath();
  ctx.lineJoin='round';ctx.lineWidth=5;ctx.strokeStyle='#14211da6';ctx.stroke();
  ctx.lineWidth=1.9;ctx.strokeStyle='#ffda86';ctx.setLineDash([12,5]);ctx.stroke();
  ctx.setLineDash([]);ctx.lineWidth=1.5;ctx.fillStyle='#725027';
  for(const {x,y} of markers){
   ctx.beginPath();ctx.moveTo(x-5,y);ctx.lineTo(x,y-5);
   ctx.lineTo(x+5,y);ctx.lineTo(x,y+5);ctx.closePath();ctx.fill();ctx.stroke();
  }
  ctx.restore();
 }
 function draw(state,shrouded,overlay,range=null){
  const view=camp.view,places=shrouded?discovered:locations;
  shown=drag?.region||region();
  const {x:left,z:top,w,h}=shown;
  const ratio=width/w,sx=x=>(x-left)*ratio,sz=z=>(z-top)*height/h;
  const paint=sheet=>{
   const s=sheet.canvas;
   ctx.drawImage(s,(left-minX)/worldW*s.width,(top-minZ)/worldH*s.height,
    w/worldW*s.width,h/worldH*s.height,0,0,width,height);
  };
  paint(map);
  const dot=(p,r,color)=>{
   ctx.beginPath();ctx.arc(sx(p.x),sz(p.z),r,0,Math.PI*2);
   ctx.fillStyle=color;ctx.fill();ctx.lineWidth=1.7;ctx.strokeStyle='#121d1c';ctx.stroke();
  };
  for(const road of state.roads){
   const done=road.length*road.progress;
   if(!done)continue;
   const start=road.path[0];
   ctx.beginPath();ctx.moveTo(sx(start.x),sz(start.z));
   for(let i=1;i<road.path.length;i++){
    const p=road.path[i],prev=road.path[i-1];
    if(p.length>done){
     const t=(done-prev.length)/(p.length-prev.length);
     ctx.lineTo(sx(prev.x+(p.x-prev.x)*t),sz(prev.z+(p.z-prev.z)*t));
     break;
    }
    ctx.lineTo(sx(p.x),sz(p.z));
   }
   ctx.strokeStyle='#47321ed9';ctx.lineWidth=local?5:3.5;ctx.stroke();
   ctx.strokeStyle='#fbd58f';ctx.lineWidth=local?2.7:1.6;ctx.stroke();
  }
  // 田地和水渠只画完工部分，先画在地形之上，再由原有探索遮罩裁去雾区。
  // 坐标投影沿用当前近景或全图范围，不回读像素，也不写入探索记录。
  for(const t of [state,...state.outposts]){
   if(!t.fields)continue;
   for(let i=0;i<t.fields.length;i++){
    if(t.fields[i]!==1)continue;
    const p=t.plots[i],x=sx(p.x),y=sz(p.z);
    if(x< -10||x>width+10||y< -10||y>height+10)continue;
    const dx=Math.max(3,p.w*ratio),dy=Math.max(2.5,p.d*height/h);
    ctx.fillStyle='#d1d568';ctx.fillRect(x-dx/2,y-dy/2,dx,dy);
    ctx.lineWidth=local?1.4:1;ctx.strokeStyle='#54331d';
    ctx.strokeRect(x-dx/2,y-dy/2,dx,dy);
    if(local&&dy>=5){
     ctx.fillStyle='#826134';ctx.fillRect(x-dx/2,y-.55,dx,1.1);
    }
   }
  }
  if(state.canals?.some(c=>c.progress===1)){
   ctx.save();ctx.beginPath();
   const channel=(path=[],inlet=path[0])=>{
    if(!inlet)return;
    ctx.moveTo(sx(inlet.x),sz(inlet.z));
    for(const p of path)ctx.lineTo(sx(p.x),sz(p.z));
   };
   for(const c of state.canals??[])if(c.progress===1)channel(c.path,c.inlet);
   ctx.lineJoin=ctx.lineCap='round';
   ctx.strokeStyle='#153d42';ctx.lineWidth=local?4.5:2.7;ctx.stroke();
   ctx.strokeStyle='#79e2e2';ctx.lineWidth=local?2.4:1.4;ctx.stroke();
   ctx.restore();
  }
  if(shrouded)paint(fog);
  if(range){
   const {site,radius}=range;
   ctx.save();ctx.beginPath();
   ctx.ellipse(sx(site.x),sz(site.z),radius*ratio,radius*height/h,0,0,Math.PI*2);
   ctx.strokeStyle='#152521';ctx.lineWidth=4;ctx.stroke();
   ctx.strokeStyle='#ffda80';ctx.lineWidth=2.2;ctx.stroke();ctx.restore();
   boundary(overlay,site,radius,shrouded);
  }
  const built=new Map(state.facilities.map(f=>[f.site,f]));
  const allied=new Set(state.outposts.map(t=>t.site));
  for(const p of places){
   if(allied.has(p))continue;
   if(built.has(p)){
    const r=local?4.5:3;
    ctx.fillStyle=built.get(p).progress===1?'#fff0a6':'#c39761';
    ctx.fillRect(sx(p.x)-r,sz(p.z)-r,r*2,r*2);
    ctx.lineWidth=1.7;ctx.strokeStyle='#121d1c';
    ctx.strokeRect(sx(p.x)-r,sz(p.z)-r,r*2,r*2);
    continue;
   }
   dot(p,(p.kind==='tribe'||p.kind==='village'?4:2.65)+(local?1.4:0),tone(p));
   if(p.kind==='tribe'){
    ctx.beginPath();ctx.arc(sx(p.x),sz(p.z),p.r*ratio,0,Math.PI*2);
    ctx.strokeStyle=tone(p)+'b0';ctx.lineWidth=1.8;ctx.stroke();
   }
  }
  dot(state.founded?land.hub:land.founder,local?6:5,'#ffdf8a');
  for(const site of allied)dot(site,local?6:5,'#ffdf8a');
  for(const h of state.houses)if(h.progress===1)dot(h.site,local?3.5:2.6,'#f9c47d');
  for(const unit of state.units)dot(unit,local?4:3.3,'#f5fffb');
  frame(ctx,sx(view.x-view.w/2),sz(view.z-view.h/2),view.w*ratio,view.h*height/h);
  // 地标锚点跟随地势起伏。部族边界沿地表投影，在村寨四周留出空隙。
  mountains(overlay,camp,shrouded,explored);
  overlay.save();
  overlay.font='bold 13px "PingFang SC", sans-serif';
  overlay.textAlign='center';overlay.textBaseline='middle';
  const {clientWidth,clientHeight}=overlay.canvas;
  for(const p of places){
   if(allied.has(p)||Math.abs(view.x-p.x)>view.w/2+7||Math.abs(view.z-p.z)>view.h/2+10)continue;
   if(state.founded&&(p.kind==='wood'||p.kind==='stone'))continue;
   const tribe=p.kind==='tribe',village=tribe||p.kind==='village',color=tone(p);
   const pt=camp.screen(p),x=pt.x,y=pt.y-pt.scale*(village?1.03:p.kind==='ford'?.25:.58)-12;
   if(tribe){
    overlay.beginPath();
    for(let i=0;i<=96;i++){
     const a=i*Math.PI/48;
     const point=camp.screen({x:p.x+p.r*Math.cos(a),z:p.z+p.r*Math.sin(a)});
     overlay.lineTo(point.x,point.y);
    }
    overlay.lineWidth=2;overlay.strokeStyle=color+'c4';overlay.setLineDash([8,6]);overlay.stroke();
    overlay.setLineDash([]);overlay.fillStyle=color+'1b';overlay.fill();
   }
   if(x< -50||x>clientWidth+50||y< -24||y>clientHeight+24)continue;
   const name=p.kind==='village'&&!p.name.endsWith('村')?p.name+'村':p.name;
   const w=Math.ceil(overlay.measureText(name).width)+20;
   overlay.fillStyle=tribe&&p.faction!=='neutral'?'#582e20ed':'#132623ed';
   overlay.fillRect(x-w/2,y-11,w,22);
   overlay.lineWidth=1;overlay.strokeStyle=color;overlay.strokeRect(x-w/2,y-11,w,22);
   overlay.fillStyle=color;overlay.fillText(name,x,y+1);
   overlay.beginPath();overlay.moveTo(x-4,y+11);overlay.lineTo(x+4,y+11);overlay.lineTo(x,y+15);overlay.fill();
  }
  overlay.restore();
  return discovered.size;
 }
 // 自由选址与小地图使用同一份探索记录，关雾预览不写入记录。
 function explored(p){
  return p.x>=minX&&p.x<maxX&&p.z>=minZ&&p.z<maxZ&&
   fog.getImageData(Math.floor(col(p.x)),Math.floor(row(p.z)),1,1).data[3]<128;
 }
 function snapshot(){
  return {seed:land.seed,local,path:survey.snapshot()};
 }
 function restore(data){
  if(!data||data.seed!==land.seed||typeof data.local!=='boolean')throw Error('探索记录与当前河谷不匹配');
  survey.restore(data.path);
  setLocal(data.local);
 }
 return {draw,reveal:survey.reveal,attachFog:survey.attach,snapshot,restore,
  known:p=>discovered.has(p),explored,setLocal,get isLocal(){return local}};
}
