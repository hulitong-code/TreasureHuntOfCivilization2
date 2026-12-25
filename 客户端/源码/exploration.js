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

// 保留世界坐标下的足迹。窗口旋转后重新投影，关闭迷雾不会改写探索进度。
export function createExploration(canvas,screen,land){
 const ctx=canvas.getContext('2d'),seen=new Map(),changes=new Set();
 let last,redraw=true;
 function reveal(p,r){
  const key=Math.round(p.x*6)+','+Math.round(p.z*6);
  if(seen.get(key)?.r>=r)return;
  seen.set(key,{x:p.x,z:p.z,r});
  changes.add(key);
 }
 function draw(){
  const {width,height}=canvas;
  if(redraw)paintMist(ctx,width,height);
  ctx.save();
  ctx.scale(.5,.5);
  ctx.globalCompositeOperation='destination-out';
  for(const key of redraw?seen.keys():changes){
   const p=seen.get(key);
   const {x,y,scale}=screen(p),r=scale*p.r;
   ctx.save();
   ctx.translate(x,y-scale*.18);
   ctx.scale(r,r*.81);
   const fade=ctx.createRadialGradient(0,0,0,0,0,1);
   fade.addColorStop(0,'#000');fade.addColorStop(.48,'#000');
   fade.addColorStop(.72,'#000b');fade.addColorStop(1,'#0000');
   ctx.fillStyle=fade;ctx.fillRect(-1,-1,2,2);
   ctx.restore();
  }
  ctx.restore();
  redraw=false;
  changes.clear();
 }
 function update(state,enabled){
  if(last!==state){
   last=state;seen.clear();changes.clear();redraw=true;
   reveal(land.founder,3.28);
   reveal(land.hub,2.66);
   for(const home of land.homes)reveal(home,1.68);
   reveal(land.plots[1],2.49);
   reveal(land.plots[0],1.62);
  }
  if(state.founded)reveal(land.hub,3.66);
  if(state.party)reveal(state.party,1.94);
  for(const unit of state.units)reveal(unit,unit.id===1?3.84:2.38);
  // 低帧率下即使跨过整段任务，也要留下已开通的道路和迁居地。
  if(state.trail===1)for(const p of land.trail)reveal(p,2.18);
  for(let i=0;i<state.moved;i++)reveal(land.shelters[i],1.82);
  if(state.drain===1)for(const p of land.ditch)reveal(p,1.68);
  for(let i=0;i<land.plots.length;i++)if(state.fields[i])reveal(land.plots[i],2.1);
  canvas.hidden=!enabled;
  if(enabled&&(redraw||changes.size))draw();
 }
 return {update,resize(w,h){
  canvas.width=Math.ceil(w/2);canvas.height=Math.ceil(h/2);redraw=true;
 }};
}
