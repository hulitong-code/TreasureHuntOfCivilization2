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
 const {depth:projectZ,rise:up}=camp.view;
 const {minX,maxX,minZ,maxZ}=land.bounds;
 const resolution=Math.min(20,4608/(maxX-minX+18)),x0=minX-9,y0=minZ*projectZ-9;
 paper.width=Math.ceil((maxX-minX+18)*resolution);
 paper.height=Math.ceil(((maxZ-minZ)*projectZ+18)*resolution);
 const prev=new WeakMap();
 let revision=-1,dirty=true;
 // 云纹重复平铺，避免大地图上纹理拉伸成模糊色块。
 for(let y=0;y<paper.height;y+=706)for(let x=0;x<paper.width;x+=932){
  ink.save();ink.translate(x,y);
  if(x/932%2){ink.translate(932,0);ink.scale(-1,1)}
  if(y/706%2){ink.translate(0,706);ink.scale(1,-1)}
  paintMist(ink,932,706);ink.restore();
 }
 ink.globalCompositeOperation='destination-out';
 function reveal(p,r){
  const key=Math.round(p.x*5)+','+Math.round(p.z*5);
  if((seen.get(key)??0)>=r)return;
  seen.set(key,r);dirty=true;
  chart.reveal(p,r);
  ink.save();
  ink.translate((p.x-x0)*resolution,(p.z*projectZ-land.ground(p.x,p.z)*up-y0-.18)*resolution);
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
  if(state.founded){
   reveal(land.hub,3.66);
   for(const p of land.plots)reveal(p,3.07);
  }
  for(const town of state.outposts)reveal(town.site,4.35);
  for(const t of [state,...state.outposts]){
   t.plots?.forEach((p,i)=>{if(t.fields[i]===1)reveal(p,2.1)});
  }
  for(const f of state.facilities)if(f.progress===1)reveal(f.site,3.4);
  for(const h of state.houses)if(h.progress===1)reveal(h.site,2.94);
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
   ctx.drawImage(paper,(v.x-x0-v.w/2)*resolution,((v.z-v.h/2)*projectZ-y0)*resolution,
    v.w*resolution,v.h*projectZ*resolution,0,0,canvas.width,canvas.height);
   revision=v.revision;dirty=false;
  }
 }
 return {update,resize(w,h){
  canvas.width=Math.ceil(w/2);canvas.height=Math.ceil(h/2);dirty=true;
 }};
}
