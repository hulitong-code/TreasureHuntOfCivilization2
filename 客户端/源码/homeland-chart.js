// 小地图只显示真实探明的地点。隐藏迷雾可以临时看全图，不改变记录。
const hues={plain:'#bcac72',forest:'#576d45',marsh:'#729887',hill:'#a88252',
 mountain:'#75543e',canyon:'#d6b580',water:'#427f8c',ford:'#c5d4bc'};
const inks={grain:'#ffcf6c',wood:'#bde797',stone:'#eee8cc',iron:'#efae91',
 village:'#97e7cf',tribe:'#ff9774',ford:'#bcf2ff'};
export function createChart(canvas,land,camp){
 const {minX,maxX,minZ,maxZ}=land.bounds;
 const ctx=canvas.getContext('2d'),ratio=canvas.width/(maxX-minX);
 canvas.height=Math.round((maxZ-minZ)*ratio);
 const locations=[...land.features,...land.fords.map(p=>({...p,kind:'ford',name:'浅滩'}))];
 const local=new Set();
 const layer=()=>{
  const sheet=document.createElement('canvas');
  sheet.width=canvas.width;sheet.height=canvas.height;
  return sheet.getContext('2d');
 };
 const map=layer(),fog=layer();
 const col=x=>(x-minX)*ratio,row=z=>(z-minZ)*ratio;
 for(let j=0;j<canvas.height;j++)for(let i=0;i<canvas.width;i++){
  const x=minX+i/ratio,z=minZ+j/ratio;
  map.fillStyle=hues[land.biome(x,z)];map.fillRect(i,j,1,1);
 }
 fog.fillStyle='#182e2d';fog.fillRect(0,0,canvas.width,canvas.height);
 fog.globalCompositeOperation='destination-out';
 function reveal(p,r){
  fog.beginPath();
  fog.arc(col(p.x),row(p.z),r*ratio*.82,0,Math.PI*2);fog.fill();
  for(const site of locations){
   if(!local.has(site)&&Math.hypot(site.x-p.x,site.z-p.z)<r*.86)local.add(site);
  }
 }
 function locate(e){
  const rect=canvas.getBoundingClientRect();
  camp.place(minX+(maxX-minX)*(e.clientX-rect.left)/rect.width,
             minZ+(maxZ-minZ)*(e.clientY-rect.top)/rect.height);
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary)return;
  e.preventDefault();canvas.setPointerCapture(e.pointerId);locate(e);
 };
 canvas.onpointermove=e=>{if(canvas.hasPointerCapture(e.pointerId))locate(e)};
 function draw(state,shrouded,overlay){
  const view=camp.view,places=shrouded?local:locations;
  ctx.drawImage(map.canvas,0,0);
  if(shrouded)ctx.drawImage(fog.canvas,0,0);
  const dot=(p,r,color)=>{
   ctx.beginPath();ctx.arc(col(p.x),row(p.z),r,0,Math.PI*2);
   ctx.fillStyle=color;ctx.fill();ctx.lineWidth=1.7;ctx.strokeStyle='#121d1c';ctx.stroke();
  };
  for(const road of state.roads){
   ctx.beginPath();
   for(const p of road.path){
    if(p.length>road.length*road.progress)break;
    ctx.lineTo(col(p.x),row(p.z));
   }
   ctx.strokeStyle='#fbd58f';ctx.lineWidth=2;ctx.stroke();
  }
  const allied=new Set(state.outposts.map(t=>t.site));
  for(const p of places){
   if(allied.has(p))continue;
   dot(p,p.kind==='tribe'||p.kind==='village'?4:2.65,inks[p.kind]);
   if(p.kind==='tribe'){
    ctx.beginPath();ctx.arc(col(p.x),row(p.z),p.r*ratio,0,Math.PI*2);
    ctx.strokeStyle='#ffaf87b0';ctx.lineWidth=1.8;ctx.stroke();
   }
  }
  dot(state.founded?land.hub:land.founder,5,'#ffdf8a');
  for(const site of allied)dot(site,5,'#ffdf8a');
  for(const unit of state.units)dot(unit,3.3,'#f5fffb');
  ctx.strokeStyle='#fff1bf';ctx.lineWidth=1.65;
  ctx.strokeRect(col(view.x-view.w/2),row(view.z-view.h/2),view.w*ratio,view.h*ratio);
  // 地标锚点跟随地势起伏。部族边界沿地表投影，在村寨四周留出空隙。
  overlay.save();
  overlay.font='bold 13px "PingFang SC", sans-serif';
  overlay.textAlign='center';overlay.textBaseline='middle';
  const width=overlay.canvas.clientWidth,height=overlay.canvas.clientHeight;
  for(const p of places){
   if(allied.has(p)||Math.abs(view.x-p.x)>view.w/2+7||Math.abs(view.z-p.z)>view.h/2+10)continue;
   const tribe=p.kind==='tribe',village=tribe||p.kind==='village',color=inks[p.kind];
   const pt=camp.screen(p),x=pt.x,y=pt.y-pt.scale*(village?1.03:p.kind==='ford'?.25:.58)-12;
   if(tribe){
    overlay.beginPath();
    for(let i=0;i<=96;i++){
     const a=i*Math.PI/48;
     const point=camp.screen({x:p.x+p.r*Math.cos(a),z:p.z+p.r*Math.sin(a)});
     overlay.lineTo(point.x,point.y);
    }
    overlay.lineWidth=2;overlay.strokeStyle='#ffc197c4';overlay.setLineDash([8,6]);overlay.stroke();
    overlay.setLineDash([]);overlay.fillStyle='#c946211b';overlay.fill();
   }
   if(x< -50||x>width+50||y< -24||y>height+24)continue;
   const name=p.kind==='village'&&!p.name.endsWith('村')?p.name+'村':p.name;
   const w=Math.ceil(overlay.measureText(name).width)+20;
   overlay.fillStyle=tribe?'#582e20ed':'#132623ed';
   overlay.fillRect(x-w/2,y-11,w,22);
   overlay.lineWidth=1;overlay.strokeStyle=color;overlay.strokeRect(x-w/2,y-11,w,22);
   overlay.fillStyle=color;overlay.fillText(name,x,y+1);
   overlay.beginPath();overlay.moveTo(x-4,y+11);overlay.lineTo(x+4,y+11);overlay.lineTo(x,y+15);overlay.fill();
  }
  overlay.restore();
  return local.size;
 }
 return {draw,reveal};
}
