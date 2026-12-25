// 用同一幅多尺度云纹给两张地图的未知区域着色。离屏生成，不请求图片。
let cloud;
export function paintMist(ctx,width,height){
 if(!cloud){
  cloud=document.createElement('canvas');
  cloud.width=cloud.height=512;
  const paper=cloud.getContext('2d');
  paper.fillStyle='#142f35';paper.fillRect(0,0,512,512);
  let seed=25;
  const layer=document.createElement('canvas'),ink=layer.getContext('2d');
  for(const n of [5,9,18,34,68,135,270]){
   layer.width=layer.height=n;
   const field=ink.createImageData(n,n);
   for(let i=0;i<field.data.length;i+=4){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const light=(seed/4294967296)**2;
    field.data.set([113*light,128*light+24,126*light+31,255],i);
   }
   ink.putImageData(field,0,0);
   paper.globalAlpha=.48*Math.pow(5/n,.59);
   paper.drawImage(layer,0,0,512,512);
  }
 }
 ctx.drawImage(cloud,0,0,width,height);
}

// 记录在世界坐标里。镜头只裁切云图，平移、缩放和关闭迷雾均不算探索。
export function createExploration(canvas,camp,land,chart){
 const ctx=canvas.getContext('2d'),seen=new Map();
 const paper=document.createElement('canvas'),ink=paper.getContext('2d');
 const resolution=32;
 paper.width=72*resolution;paper.height=60*resolution;
 const projectZ=Math.sin(.86),up=Math.cos(.86);
 const prev=new WeakMap();
 let revision=-1,dirty=true;
 paintMist(ink,paper.width,paper.height);
 ink.globalCompositeOperation='destination-out';
 function reveal(p,r){
  const key=Math.round(p.x*5)+','+Math.round(p.z*5);
  if((seen.get(key)??0)>=r)return;
  seen.set(key,r);dirty=true;
  chart.reveal(p,r);
  ink.save();
  ink.translate((p.x+38)*resolution,(p.z*projectZ-land.ground(p.x,p.z)*up+30-.18)*resolution);
  ink.scale(r*resolution,r*resolution*.81);
  const fade=ink.createRadialGradient(0,0,0,0,0,1);
  fade.addColorStop(0,'#000');fade.addColorStop(.48,'#000');
  fade.addColorStop(.72,'#000b');fade.addColorStop(1,'#0000');
  ink.fillStyle=fade;ink.fillRect(-1,-1,2,2);
  ink.restore();
 }
 function track(p,r){
  const last=prev.get(p);
  if(last){
   const steps=Math.ceil(Math.hypot(p.x-last.x,p.z-last.z)/.35);
   for(let i=1;i<steps;i++)reveal({x:last.x+(p.x-last.x)*i/steps,z:last.z+(p.z-last.z)*i/steps},r);
  }
  prev.set(p,{x:p.x,z:p.z});
  reveal(p,r);
 }
 reveal(land.founder,3.28);
 reveal(land.hub,2.66);
 for(const home of land.homes)reveal(home,1.68);
 for(const [i,plot] of land.plots.entries())reveal(plot,i===1?2.49:1.62);
 function update(state,enabled){
  if(state.founded)reveal(land.hub,3.66);
  if(state.party)track(state.party,1.94);
  for(const unit of state.units)track(unit,unit.id===1?3.84:2.38);
  if(state.trail===1)for(const p of land.trail)reveal(p,2.18);
  for(let i=0;i<state.moved;i++)reveal(land.shelters[i],1.82);
  if(state.drain===1)for(const p of land.ditch)reveal(p,1.68);
  for(let i=0;i<land.plots.length;i++)if(state.fields[i])reveal(land.plots[i],2.1);
  canvas.hidden=!enabled;
  const v=camp.view;
  if(enabled&&(dirty||revision!==v.revision)){
   ctx.clearRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(paper,(38+v.x-v.w/2)*resolution,(30+(v.z-v.h/2)*projectZ)*resolution,
    v.w*resolution,v.h*projectZ*resolution,0,0,canvas.width,canvas.height);
   revision=v.revision;dirty=false;
  }
 }
 return {update,resize(w,h){
  canvas.width=Math.ceil(w/2);canvas.height=Math.ceil(h/2);dirty=true;
 }};
}
