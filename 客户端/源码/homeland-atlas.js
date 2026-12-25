import {valleySize,coordinates,metersPerUnit,worldPerUnit} from './valley-size.js';
import {paintAtlasPaper} from './homeland-atlas-paper.js';
import {symbols,medallion,pennant,caption,resource,settlement,compass,scaleBar} from './homeland-atlas-art.js';

export const atlasPanel=`
 <dialog id="camp-atlas" aria-labelledby="atlas-title">
  <header>
   <b class="atlas-seal">夏</b><h2 id="atlas-title">伊洛河谷</h2><span class="atlas-era">夏朝开局地图</span>
   <div class="atlas-edition">利葛特的文明求索 2<small>河畔奠基　/　种子 <b id="atlas-seed"></b></small></div>
   <button id="atlas-roll" type="button">换一张</button>
   <button id="atlas-scope" type="button"></button>
   <button id="atlas-close" type="button" autofocus></button>
  </header>
  <div class="atlas-frame">
   <canvas id="atlas-land" aria-label="伊洛河谷全图，滚轮缩放，按住左键拖动，点击返回对应地点"></canvas>
   <i></i><i></i><i></i><i></i>
  </div>
  <nav aria-label="筛选地标" id="atlas-legend">
   ${Object.entries(symbols).map(([kind,[name]])=>`<button type="button" data-layer="${kind}" aria-pressed="false"><canvas width="90" height="88" aria-hidden="true"></canvas><span>${name}</span></button>`).join('')}
  </nav>
  <div class="atlas-note">
   <span id="atlas-info"></span>
   <span class="atlas-hint">点击图例筛选　·　滚轮缩放　·　拖动平移　·　点击地图定位</span>
   <button id="atlas-less" aria-label="缩小舆图">−</button><button id="atlas-reset">全图</button><button id="atlas-more" aria-label="放大舆图">＋</button>
  </div>
 </dialog>`;

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
// 标签均取自当前地貌。文字的偏移量沿河段选取，使汇流处保留描线。
const riverLabels={
 黄河:[3,-54,.29,29],涧河:[-117,-4,.13,20],瀍河:[-38,-19,.96,19],
 伊洛河:[88,-11,-.4,23],洛河:[-111,41,-.35,23],伊河:[-32,42,-1.04,22],济河:[51,-64,-.1,19]
};
function iconLayer(p){
 return p.kind==='tribe'?p.faction:p.kind==='village'?'neutral':p.kind;
}
function symbolKey(p){
 return p.kind+'@'+p.x+','+p.z;
}
function at(ctx,x,y,scale,draw){
 ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);draw();ctx.restore();
}
function markers(land,state,chart,all){
 const owns=new Set(state.outposts.map(t=>t.site));
 const built=new Map(state.facilities.map(f=>[f.site,f.site.kind==='wood'?'伐木场':'采石厂']));
 const places=[{...land.hub,kind:'home',name:state.founded?'苇湾 · 聚点':'苇湾 · 玩家出生点',player:true}];
 for(const t of state.outposts)places.push({...t.site,kind:'home',name:t.name});
 for(const p of land.features){
  if(owns.has(p)||!all&&!chart.known(p))continue;
  places.push(built.has(p)?{...p,name:built.get(p),yard:true}:p);
 }
 return places;
}
export function bindAtlas(root,{read,locate,restart,schedule}){
 const $=id=>root.querySelector('#'+id);
 const panel=$('camp-atlas'),screen=$('atlas-land'),ctx=screen.getContext('2d');
 const buttons=[...panel.querySelectorAll('[data-layer]')];
 let snapshot,paper,cache,drag,redraw,preview,all,sites,layer='',hover=null;
 let zoom=1,u=.5,v=.5,w,h,unit,hit=[];
 const pinKind=p=>p.kind==='home'||p.kind==='tribe'||p.kind==='village';
 for(const button of buttons){
  const kind=button.dataset.layer,c=button.querySelector('canvas').getContext('2d');
  if(['home','neutral','hostile'].includes(kind)){
   at(c,14,23,1.97,()=>pennant(c,kind,kind==='home'?'夏':kind==='neutral'?'中':'敌'));
  }else at(c,45,44,1,()=>medallion(c,kind,36));
  button.onclick=()=>{layer=layer===kind?'':kind;hover=null;refresh()};
 }
 function refresh(){
  const {land,state,chart}=snapshot;
  sites=markers(land,state,chart,all);
  $('atlas-seed').textContent=land.seed;
  $('atlas-roll').hidden=!preview;
  $('atlas-scope').hidden=preview;
  $('atlas-scope').textContent=all?'仅看已探明':'预览全部';
  $('atlas-close').textContent=preview?'进入河谷　›':'返回河谷　›';
  panel.dataset.scope=all?'all':'known';
  panel.dataset.sites=sites.length;
  panel.dataset.layer=layer;
  buttons[0].querySelector('span').textContent=state.founded?'我方聚点':'玩家出生点';
  for(const b of buttons){
   b.setAttribute('aria-pressed',String(b.dataset.layer===layer));
   const kind=b.dataset.layer;
   const count=sites.filter(p=>iconLayer(p)===kind).length;
   b.title=(kind==='neutral'?'中立部落和村落':b.textContent.trim())+' · '+count+' 处';
   b.dataset.count=count;
   b.classList.toggle('empty',!count);
  }
  if(cache!==land){
   paper=document.createElement('canvas');
   paper.width=valleySize.width*9;paper.height=valleySize.height*9;
   paintAtlasPaper(paper.getContext('2d'),land,paper.width,paper.height);
   cache=land;
  }
  resize();
 }
 function resize(){
  if(!panel.open)return;
  const pixel=Math.min(2,Math.max(1.35,devicePixelRatio));
  w=screen.clientWidth;h=screen.clientHeight;
  unit=clamp(Math.min(w/1480,h/860),.76,1.45);
  screen.width=Math.round(w*pixel);screen.height=Math.round(h*pixel);
  ctx.setTransform(screen.width/w,0,0,screen.height/h,0,0);
  draw();
 }
 function coords(x,y){
  const {minX,maxX,minZ,maxZ}=snapshot.land.bounds;
  return {x:minX+(u+(x/w-.5)/zoom)*(maxX-minX),z:minZ+(v+(y/h-.5)/zoom)*(maxZ-minZ)};
 }
 function draw(){
  if(!panel.open)return;
  const {land,state}=snapshot,{minX,maxX,minZ,maxZ}=land.bounds;
  const px=w*zoom/(maxX-minX),pz=h*zoom/(maxZ-minZ);
  const X=x=>(x-minX)*px+w*(.5-u*zoom),Y=z=>(z-minZ)*pz+h*(.5-v*zoom);
  const a=unit;
  const fit=(x,y,pad=0)=>x>=pad&&x<=w-pad&&y>=pad&&y<=h-pad;
  ctx.drawImage(paper,(u-.5/zoom)*paper.width,(v-.5/zoom)*paper.height,paper.width/zoom,paper.height/zoom,0,0,w,h);
  hit=[];
  const boxes=[];
  function reserve(x,y,bw,bh,gap=0,force=false){
   const box={l:x-bw/2,r:x+bw/2,t:y-bh/2,b:y+bh/2};
   if(!force&&(box.l<2||box.r>w-2||box.t<2||box.b>h-2||
    boxes.some(b=>b.r+gap>box.l&&b.l-gap<box.r&&b.b+gap>box.t&&b.t-gap<box.b)))return false;
   boxes.push(box);return true;
  }
  const roseX=w-144*a,roseY=88*a;
  reserve(roseX,roseY-9*a,106*a,130*a,0,true);
  reserve(141*a,h-46*a,280*a,67*a,0,true);
  const route=(points,color,width)=>{
   ctx.beginPath();for(const p of points)ctx.lineTo(X(p.x),Y(p.z));
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  };
  for(const r of state.roads){
   const pts=r.path.filter(p=>p.length<=r.length*r.progress);
   route(pts,'#5c432eac',3.6*a);route(pts,'#ffe195',1.6*a);
  }
  const shown=sites.filter(p=>fit(X(p.x),Y(p.z))&&(!layer||p.player||iconLayer(p)===layer));
  const major=shown.filter(p=>p.kind==='home');
  function village(p,force=false){
   const x=X(p.x),y=Y(p.z);
   const scale=a*(p.player?1.03:p.kind==='village'?.68:.88);
   const span=Math.max(104,19*p.name.length+24)*scale;
   if(!reserve(x,y-44*scale,span,123*scale,(layer?9:33)*a,force))return false;
   at(ctx,x,y,scale,()=>settlement(ctx,iconLayer(p),p.name,p.player));
   hit.push({p,x,y,dx:span/2,top:107*scale,bottom:17*scale});
   return true;
  }
  for(const p of major)village(p,true);
  function script(name,x,z,angle,size,color,peak=false){
   const sx=X(x),sy=Y(z),d=size*a;
   if(!fit(sx,sy)||!reserve(sx,sy,d*(name.length+.45),d*(Math.abs(Math.sin(angle))+.93),2*a))return;
   at(ctx,sx,sy,a,()=>{
    ctx.rotate(angle);
    if(peak)caption(ctx,'▲',0,-15,13,color);
    caption(ctx,[...name].join(' '),0,0,size,color,'#fff1ca');
   });
  }
  for(const river of land.rivers){
   const tag=riverLabels[river.name];
   if(tag){
    const [x,z,angle,size]=tag;
    script(river.name,x*(maxX-minX)/310,z*(maxZ-minZ)/178.5,angle,size,'#135774');
   }
  }
  for(const p of land.ranges){
   // 把邙山题字沿山脊移到苇湾旗号的东侧。
   const x=p.name==='邙山'?p.x+Math.max(0,184*a/px-p.x):p.x;
   script(p.name,x,p.z,p.angle,p.peak?14:p.name==='嵩山'?34:p.name==='洛阳盆地'?23:26,'#493722',p.peak);
  }
  // 同一类按种子稳定排序。全图以代表性地点为主，缩近或筛选后让出空间给其余地标。
  const random=land.scatter('舆图顺序');
  const ranked=shown.filter(p=>p.kind!=='home').map(p=>{
   // 先标注文字不压住河道的位置。定位始终使用原始地标坐标。
   const bank=land.shore(p.x,p.z+(pinKind(p)?-76:31)*a/pz);
   return {p,order:random()+Number(bank*px<12*a)};
  }).sort((a,b)=>a.order-b.order).map(row=>row.p);
  const small=[];
  const groups=new Map();
  for(const p of ranked){
   const k=iconLayer(p);
   if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(p);
  }
  const crowded=all&&zoom<1.85&&!layer;
  function oreAndFields(kind,limit){
   let number=0;
   for(const p of groups.get(kind)||[]){
    if(crowded&&number>=limit)break;
    const x=X(p.x),y=Y(p.z);
    if(!reserve(x,y+9*a,kind==='wood'||kind==='grain'?84*a:62*a,66*a,(crowded?24:4)*a)){
     if(!crowded)small.push(p);
     continue;
    }
    at(ctx,x,y,a,()=>resource(ctx,kind,p.name,land.scatter(symbolKey(p)),false));
    hit.push({p,x,y,dx:25*a,top:23*a,bottom:40*a});number++;
   }
  }
  oreAndFields('jade',1);
  for(const kind of ['neutral','hostile']){
   let number=0;
   const people=(groups.get(kind)||[]).sort((a,b)=>Number(a.kind==='village')-Number(b.kind==='village'));
   for(const p of people){
    if(crowded&&number>=(kind==='neutral'?3:2))break;
    if(village(p))number++;
    else if(!crowded)small.push(p);
   }
  }
  for(const [kind,limit] of Object.entries({copper:2,clay:2,wood:6,grain:5,stone:5}))oreAndFields(kind,limit);
  for(const p of small){
   const x=X(p.x),y=Y(p.z);
   if(!reserve(x,y,20*a,20*a,1))continue;
   if(pinKind(p))at(ctx,x-8*a,y-5*a,a*.54,()=>pennant(ctx,iconLayer(p),p.name[0]));
   else at(ctx,x,y,a,()=>resource(ctx,p.kind,p.name,null,true));
   hit.push({p,x,y,dx:11*a,top:12*a,bottom:12*a});
  }
  at(ctx,roseX,roseY,a,()=>compass(ctx));
  at(ctx,46*a,h-45*a,a,()=>scaleBar(ctx,px/a*worldPerUnit*1000/metersPerUnit));
  panel.dataset.zoom=zoom.toFixed(2);
  $('atlas-less').disabled=zoom<=1;
  $('atlas-more').disabled=zoom>=10;
  describe();
 }
 function describe(){
  const n=layer?sites.filter(p=>iconLayer(p)===layer).length:sites.length;
  const left=layer?symbols[layer][0]+'　'+n+' 处':(all?'全境预览':'已探明地标')+'　·　'+valleySize.width+' × '+valleySize.height+'　每单位约 '+metersPerUnit+' 米';

  const value=hover?hover.name+'　('+coordinates(snapshot.land.bounds,hover).join('，')+')'+
    (hover.faction?'　'+(hover.kind==='village'?'中立村落':symbols[hover.faction][0]):''):left;
  if($('atlas-info').textContent!==value)$('atlas-info').textContent=value;
 }
 function frame(){
  const d=.5/zoom;
  u=clamp(u,d,1-d);v=clamp(v,d,1-d);
  hover=null;
  cancelAnimationFrame(redraw);redraw=requestAnimationFrame(draw);
 }
 function scale(factor,x=w*.5,y=h*.5){
  const old=zoom;
  zoom=clamp(zoom*factor,1,10);
  u+=(x/w-.5)*(1/old-1/zoom);v+=(y/h-.5)*(1/old-1/zoom);
  frame();
 }
 function reset(){zoom=1;u=v=.5;frame()}
 screen.onwheel=e=>{
  e.preventDefault();
  scale(Math.exp(-clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?320:1),-350,350)*.0019),e.offsetX,e.offsetY);
 };
 const find=e=>hit.find(({x,y,dx,top,bottom})=>Math.abs(e.offsetX-x)<dx&&e.offsetY>=y-top&&e.offsetY<=y+bottom)?.p;
 screen.onpointerdown=e=>{
  if(e.button!==0)return;
  screen.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,u,v,moved:false};
 };
 screen.onpointermove=e=>{
  if(!drag){
   hover=find(e);screen.style.cursor=hover?'pointer':zoom>1?'grab':'crosshair';describe();return;
  }
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<5)return;
  drag.moved=true;screen.style.cursor='grabbing';
  u=drag.u-dx/(w*zoom);v=drag.v-dy/(h*zoom);frame();
 };
 screen.onpointercancel=()=>{drag=null};
 screen.onpointerleave=()=>{hover=null;describe()};
 screen.onpointerup=e=>{
  if(!drag||e.button!==0)return;
  const moved=drag.moved;drag=null;
  if(moved)return;
  const p=find(e)||coords(e.offsetX,e.offsetY);
  panel.close();locate(p);
 };
 $('atlas-less').onclick=()=>scale(1/1.55);
 $('atlas-more').onclick=()=>scale(1.55);
 $('atlas-reset').onclick=reset;
 $('atlas-scope').onclick=()=>{all=!all;hover=null;refresh()};
 $('atlas-close').onclick=()=>panel.close();
 $('atlas-roll').onclick=()=>{
  if(!preview)return;
  restart();snapshot=read();
  const url=new URL(location.href);url.searchParams.set('seed',snapshot.land.seed);
  history.replaceState(null,'',url);
  hover=null;refresh();
 };
 panel.onkeydown=e=>e.stopPropagation();
 panel.onclose=()=>{
  cancelAnimationFrame(redraw);drag=null;
  if(preview){
   const url=new URL(location.href);
   url.searchParams.set('view','play');url.searchParams.set('seed',snapshot.land.seed);
   history.replaceState(null,'',url);
  }
  schedule();
 };
 window.addEventListener('resize',resize);
 function open(initial=false){
  if(panel.open)return;
  snapshot=read();preview=initial;all=preview||!snapshot.shrouded;layer='';hover=drag=null;
  zoom=1;u=v=.5;
  panel.showModal();schedule();refresh();
 }
 return {open,get active(){return panel.open}};
}
