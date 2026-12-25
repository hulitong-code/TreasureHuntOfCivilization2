import * as T from 'three';
import {valleyLight} from './lighting.js';
import {generateValley} from './valley.js';
import {valleySize,valleySpan} from './valley-size.js';
import {createMarch} from './march.js';
import {buildLandscape,palette,topography} from './landscape.js';
import {buildCompany} from './companies.js';
import {paintMist} from './exploration.js';
import {mountainTypes,mountainStyle,ridgeKinds} from './mountains.js';

const tones=['#ffdb81','#86ede0','#ffad8e','#dbbafc','#bce985'];
const dyes=[0xba4930,0x206664,0xcf743c,0x684277,0x587f35];
const symbols=['卫','勘','迁','商','工'];
const kinds={plain:'平原',field:'粟田',hill:'丘陵',forest:'林地',mountain:'峭壁',water:'急流',ford:'浅滩',sand:'沙洲',stone:'石场',marsh:'沼泽'};
const valleySounds={苇湾:'river',高岸:'field',石滩:'hearth',water:'rapids',ford:'rapids',sand:'river',marsh:'river',forest:'forest',hill:'forest',mountain:'forest',stone:'forest'};
const spotSounds={
 苇湾渡口:['river','dock'],泊舟听水:['river','paddle'],柳岸人家:['river'],
 浅滩水道:['rapids','wade'],石滩作坊:['hearth','stake'],议事大屋:['hearth','chime'],
 苇湾农舍:['hearth','lid'],村落织棚:['hearth'],高岸望楼:['forest'],
 高岸粮仓:['field','grain'],河畔秋收:['field'],秋林深处:['forest','branch'],北麓山林:['forest']
};
const clamp=T.MathUtils.clamp, angle=.88, S=Math.sin(angle), C=Math.cos(angle), tau=Math.PI*2;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const setText=(el,s)=>{if(el.textContent!==s)el.textContent=s};

function createWorld(){
 const root=document.getElementById('world');
 const web=!!document.documentElement.dataset.models;
 root.innerHTML=`
  <canvas id="valley" aria-label="河谷地形"></canvas>
  <canvas id="orders" tabindex="0"></canvas>
  <div class="w-vignette"></div>
  <div class="w-ribbon">
    <button data-cmd="home" class="w-return" title="返回主界面">‹ <span>主界面</span></button>
    <b>河谷行军</b>
    <span class="w-dynasty">夏</span><span class="w-size">${valleySize.width} × ${valleySize.height}</span>
    <form id="regenerate"><label>种子 <input id="seed" aria-label="地图种子" maxlength="32" spellcheck="false" required></label><button title="使用输入的种子重新生成" type="submit">生成</button></form>
    <button id="shuffle" title="换一张随机地图，重置队伍">随 机</button>
    <div class="w-space"></div>
    <button id="look" title="走近渡口 · V">观景</button>
    <button id="mist" aria-pressed="true">迷雾</button>
    <button data-cmd="roster">人物志</button>
    <button data-cmd="settings">设置</button>
    <button data-cmd="pause" title="暂停菜单 · Esc">菜单</button>
  </div>
  <div class="w-vista" hidden>
   ${web?'<small id="scenery-load" hidden></small>':''}
   <button id="returnOrders">‹ 返回行军</button>
   <button id="previousSpot" aria-label="上一景">‹</button><b id="spot"></b><button id="nextSpot" aria-label="下一景">›</button>
   <span>拖动环视　滚轮缩放　V 返回</span>
  </div>
  <div class="w-location"><span id="district"></span><span id="terrain"></span></div>
  ${web?`<div class="ridge-tools" id="ridge-tools">
    <label><svg viewBox="0 0 28 20" aria-hidden="true"><path d="M1 18 10 3l9 15H1Zm14-9 4-6 8 15h-5M7 9l3 2 3-2"/></svg>
    <span>山形</span><select id="mountain-type" aria-label="山形" title="切换山形，保留行军进度">
    ${Object.entries(mountainTypes).map(([id,item])=>'<option value="'+id+'">'+item.label+'</option>').join('')}
    </select></label>
    <button id="see-mountain" title="近看北麓山形">看山</button><button id="see-squad" title="环视选中队伍">看队伍</button>
  </div>`:''}
  <div id="guide" hidden><button id="subject" data-cmd="roster"></button><span id="clue"></span><button id="nextClue">下一处</button><button id="endClue" aria-label="关闭导览">×</button></div>
  <div id="w-notice" role="status" hidden></div>
  <div class="w-chart">
   <canvas id="chart" width="480" height="282"></canvas>
   <div><button id="gather" title="返回聚落全景">三邑</button><button id="near" aria-label="放大地图">＋</button><button id="far" aria-label="缩小地图">−</button><button id="find" title="定位当前队伍">定位</button></div>
  </div>
  <div class="w-panel">
   <div id="squads"></div>
    <div class="w-hint"><span id="orderHint"></span><span id="orderHelp">圆环显示剩余行动力</span></div>
  </div>
  <div class="w-clock"><output id="time">00:00</output><button id="halt" title="停止所选队伍 · X">驻足</button><button id="hold" title="暂停或继续 · 空格">暂停</button></div>`;
 const $=id=>root.querySelector('#'+id), surface=$('orders'), pen=surface.getContext('2d');
 const chart=$('chart'),mini=chart.getContext('2d'),paper=document.createElement('canvas');
 function refreshHints(){
  const name=key=>window.campBindings?.text(key)??({select:'左键',march:'右键',clear:'Esc / 中键'})[key];
  const pick=name('select'),go=name('march'),clear=name('clear');
  setText($('orderHint'),pick+'选队 · '+go+'行军 · '+clear+'取消');
  const hint=pick+'选队或点空地取消，'+go+'行军，'+clear+'取消选择并保留行军命令';
  $('orderHint').title=hint;
  surface.setAttribute('aria-label',hint+'，拖动平移，滚轮缩放。触屏轻点选队，再点地行军');
  chart.title=pick+'移动视角，'+go+'行军';
  chart.setAttribute('aria-label','河谷全览，'+chart.title);
 }
 refreshHints();
 window.addEventListener('campbindingschange',refreshHints);
 const renderer=new T.WebGLRenderer({canvas:$('valley'),antialias:true,powerPreference:'high-performance'});
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.05,180);
 scene.background=new T.Color(0x627a6f);
 const lighting=valleyLight(renderer,scene),light=lighting.key;
 const models=dyes.map((d,i)=>buildCompany(i,d));
 scene.add(...models);
 let config, data, land, sample, march, roads,selected, guide, dragging,hover,preview, lastPointer, noticeTimer;
 let mountain='mixed',ridges;
 if(web){
  try{mountain=mountainStyle(localStorage.getItem('wmqs2-ridges'))}catch{}
  const select=$('mountain-type');
  select.value=mountain;
  select.onchange=()=>{
   mountain=mountainStyle(select.value);ridges=ridgeKinds(data,mountain);
   land.setRidges(ridges);drawAtlas();prev=0;
   try{localStorage.setItem('wmqs2-ridges',mountain)}catch{}
   if(vista?.at.peak)peakTitle();
   if(!vista)notice('山形 · '+mountainTypes[mountain].label+'　点「看山」近观');
   surface.focus({preventScroll:true});
  };
  $('see-mountain').onclick=()=>sightseeing(true,-1);
  $('see-squad').onclick=()=>sightseeing(true,selected?.id??0,true);
 }
 const lens=new T.PerspectiveCamera(34,1,.03,150);
 camera.layers.enable(1);lens.layers.enable(1);
 let vista=null;
 let ambience, candidate, nextListen=0;
 function terrainSound(index){
  const c=data.cells[index];
  if(!c||(mist&&!guide&&!march.seen.has(index)))return 'river';
  return valleySounds[c.site||c.kind]||'field';
 }
 function listen(now){
  if(now<nextListen)return;
  nextListen=now+180;
  const at=unproject(w/2,h/2),sound=terrainSound(march.pick(at.x,at.z));
  // 镜头快速扫过地形边缘时，等连续两次采样一致再换声。
  if(sound!==ambience&&(!ambience||candidate===sound)){
   window.xiaSound?.ambience(sound);ambience=sound;
  }
  candidate=sound;
 }
 const footsteps=new WeakMap();
 function stepSound(u){
  const last=footsteps.get(u);
  if(u.moving){
   if(last===u.cell)return;
   footsteps.set(u,u.cell);
  }else{
   if(last===undefined)return;
   footsteps.delete(u);
   if(last===u.cell)return;
  }
  const p=project(u),edge=Math.max(Math.abs(2*p.x/w-1),Math.abs(2*p.y/h-1));
  if(edge>1)return;
  const c=data.cells[u.cell];
  const sound=c.kind==='ford'?'wade':c.site==='苇湾'?'dock':
   c.kind==='forest'&&data.cells[last]?.kind!=='forest'?'branch':'leaves';
  window.xiaSound?.effect(sound,(1-.65*edge)*clamp(15/span,.6,1));
 }
 function turnLens(){
  const {yaw,pitch,at}=vista;
  const range=span/(2*Math.tan(17*Math.PI/180)*(w/h));
  const y=ground(at.x,at.z)+at.raise;
  const flat=range*Math.cos(pitch);
  lens.aspect=w/h;lens.updateProjectionMatrix();
  lens.position.set(at.x+flat*Math.sin(yaw),y+range*Math.sin(pitch),at.z+flat*Math.cos(yaw));
  lens.lookAt(at.x,y,at.z);
  // 竖屏镜头离主体更远，远雾需要在可见地形块的尽头之前合拢。
  const haze=clamp((lens.aspect-.55)/.9,0,1);
  scene.fog=new T.Fog(0xc5d2d1,range*1.09,range*(1.52+.66*haze));
  scene.background.copy(scene.fog.color);
 }
 function peakTitle(){
  setText($('spot'),mountainTypes[ridges.get(vista.at.i)].label);
 }
 function visit(index){
  const bay=data.cells[data.start],high=data.cells[data.sites['高岸']],stone=data.cells[data.sites['石滩']];
  const direction=high.x>bay.x?1:-1;
  const near=kind=>data.cells.filter(c=>c.kind===kind).sort((a,b)=>distance(a,bay)-distance(b,bay))[0]||bay;
  const peak=near('mountain');
  // 取林缘朝向林心，避免镜头越过单棵树后只看见田地或屋顶。
  const grove=web&&data.cells.filter(c=>c.kind==='forest'&&!c.blocked&&
    data.neighbors[c.i].filter(i=>data.cells[i].kind==='forest').length>=3)
    .sort((a,b)=>distance(a,bay)-distance(b,bay))[0]||near('forest');
  const open=data.neighbors[grove.i].map(i=>data.cells[i]).find(c=>c.kind==='plain'&&!c.site);
  const spots=vista.squads?march.units.map(unit=>({
    x:unit.x,z:unit.z,name:unit.name,unit,
    pitch:.36,raise:.34,size:Math.max(1.67,w/h*1.42)
  })):[
   {...bay,name:'苇湾渡口',shift:1.09*direction,yaw:.83*direction,pitch:.63,raise:.28,size:6.3},
   {...high,name:'高岸粮仓',yaw:-.52*direction,pitch:.56,raise:.31,size:5.8},
   {...stone,name:'石滩作坊',yaw:.62*direction,pitch:.6,raise:.28,size:5.7},
   {...near('ford'),name:'浅滩水道',yaw:-.18,pitch:.54,raise:.14,size:7.5},
   {...near('field'),name:'河畔秋收',yaw:.29,pitch:.54,raise:.25,size:4.8},
   ...(web?[
    {...bay,name:'泊舟听水',shift:2.12*direction,yaw:1.12*direction,pitch:.44,raise:.12,size:Math.max(4.1,2.82*w/h)},
    {...grove,name:'秋林深处',yaw:open?Math.atan2(open.x-grove.x,open.z-grove.z):.62,pitch:.51,raise:.55,size:Math.max(4.2,2.85*w/h)},
    {...bay,name:'柳岸人家',view:'village',shift:.56*direction,yaw:1.47*direction,pitch:.5,raise:.33,size:Math.max(5.4,4.28*w/h)},
    ...(land.farmstead?[{...land.farmstead,name:'苇湾农舍',view:'farm',yaw:land.farmstead.angle+.42,pitch:.44,raise:.28,size:Math.max(2.91,1.78*w/h)}]:[]),
    ...(land.weavery?[{...land.weavery,name:'村落织棚',view:'loom',yaw:land.weavery.angle-.48,pitch:.45,raise:.29,size:Math.max(3.06,1.89*w/h)}]:[]),
    ...(land.watch?[{...land.watch,name:'高岸望楼',view:'watch',yaw:land.watch.angle+2.19,pitch:.49,raise:.59,size:Math.max(3.12,2.37*w/h)}]:[])
   ]:[]),
   ...(land.council?[{x:land.council.x,z:land.council.z,name:'议事大屋',view:'hall',yaw:land.council.angle+.37,
     pitch:.46,raise:.54,size:Math.max(3.3,w/h*2.84)}]:[]),
   {...peak,name:'北麓山林',peak:web,yaw:-.36,pitch:.51,raise:.71,size:Math.max(6.3,4.27*w/h)}
  ];
  if(typeof index==='string'){
   const found=spots.findIndex(p=>p.view===index);
   index=found>=0?found:0;
  }
  vista.index=(index+spots.length)%spots.length;
  const at=spots[vista.index];at.x+=at.shift||0;
  if(at.unit)at.yaw=land.portraitYaw(at.unit,models[at.unit.id].rotation.y);
  Object.assign(vista,{at,yaw:at.yaw,pitch:at.pitch});
  models.forEach((m,i)=>m.visible=i===at.unit?.id);
  root.querySelector(".w-vista").toggleAttribute("data-peak",!!at.peak);
  if(at.peak)peakTitle();else setText($('spot'),at.name);
  center(at,at.size);turnLens();
  window.xiaSound?.cut();
  const [sound,cue]=spotSounds[at.name]??[terrainSound(at.unit?.cell??at.i)];
  window.xiaSound?.ambience(sound);
  if(cue)window.xiaSound?.effect(cue);
  ambience=candidate=null;nextListen=0;
 }
 function sightseeing(on,start=0,squads=false){
  if(!!vista===on)return;
  resetInput();pen.clearRect(0,0,w,h);
  root.classList.toggle('viewing',on);root.querySelector('.w-vista').hidden=!on;
  models.forEach(m=>m.visible=!on);surface.focus({preventScroll:true});
  if(on){
   vista={cx,cz,span,follow,squads};follow=false;
   visit(start);
  }else{
   window.xiaSound?.cut();
   const state=vista;vista=null;scene.fog=null;scene.background.setHex(0x627a6f);follow=state.follow;
   center({x:state.cx,z:state.cz},state.span);
  }
 }
 $('look').onclick=()=>sightseeing(true);$('returnOrders').onclick=()=>sightseeing(false);
 if(web)window.openScenery=view=>sightseeing(true,({river:5,forest:6,ford:3,dock:0})[view]??view);
 $('previousSpot').onclick=()=>visit(vista.index-1);$('nextSpot').onclick=()=>visit(vista.index+1);
 let running=false,covered=false,paused=false,mist=true, follow=false;
 let w,h,ratio,cx,cz,span,px,depth,xMax,zMax;
 let time=0,raf,prev,rangeKey='',hoverTime=0;
 const keys=new Set();
 const cards=models.map((m,i)=>{
  const el=document.createElement('button');
  el.className='w-unit';el.dataset.squad=i;el.style.setProperty('--dye',tones[i]);
  el.innerHTML=`<span>${symbols[i]}</span><b>${m.name}</b><small></small>`;
  el.title=['沿旧路行军更省力','熟悉山林，探察范围更远','转移居民，途中自动休整','擅长涉水过浅滩','穿越石场更省力'][i]+' · '+(i+1);
  el.onclick=()=>select(i,true);$('squads').append(el);
  return {el,readout:el.querySelector('small')};
 });
 function notice(s){
  clearTimeout(noticeTimer);setText($('w-notice'),s);$('w-notice').hidden=false;
  noticeTimer=setTimeout(()=>$('w-notice').hidden=true,2400);
 }
 function settings(c){
  config=c;
  renderer.setPixelRatio(c.dpr);renderer.shadowMap.enabled=light.castShadow=!!c.shadow;
  if(light.shadow.mapSize.x!==(c.shadow||512)){
   light.shadow.map?.dispose();light.shadow.map=null;
   light.shadow.mapSize.setScalar(c.shadow||512);
  }
  if(running)resize();
 }
 function resize(){
  w=root.clientWidth;h=root.clientHeight;if(!w||!h)return;
  ratio=Math.min(2,devicePixelRatio);
  surface.width=Math.round(w*ratio);surface.height=Math.round(h*ratio);pen.setTransform(ratio,0,0,ratio,0,0);
  renderer.setSize(w,h,false);rangeKey='';if(span)frameView();
 }
 function frameView(){
  span=vista?clamp(span,vista.at.unit?Math.max(.97,w/h*.78):vista.at.view?2.1:3.2,Math.max(10.4,w/h*4.5)):clamp(span,4.5,Math.min(45,39*w/h));px=w/span;depth=h/(S*px);
  cx=clamp(cx,span*.5+.1,xMax-span*.5-.1);
  cz=clamp(cz,depth*.5+.1,zMax-depth*.5-.1);
  const r=Math.max(span,depth)*(vista?1.14:.68)+2;
  lighting.frame(cx,cz,r);
  const b=h/(2*px);
  Object.assign(camera,{left:-span/2,right:span/2,top:b,bottom:-b});
  camera.position.set(cx,92*S,cz+92*C);camera.lookAt(cx,0,cz);camera.updateProjectionMatrix();
  if(vista)turnLens();
  hoverTime=0;
 }
 function center(point,newSpan=span){
  cx=point.x;cz=point.z;span=newSpan;frameView();
 }
 function overview(){
  follow=false;
  const sites=Object.values(data.sites).map(i=>data.cells[i]);
  const range=key=>[Math.min(...sites.map(p=>p[key])),Math.max(...sites.map(p=>p[key]))];
  const [l,r]=range('x'),[n,s]=range('z');
  center({x:(l+r)/2,z:(n+s)/2-.78},Math.max(21,(s-n+7.3)*S*w/h));
 }
 const ground=(x,z)=>Math.max(.022,sample(x,z));
 function project(p){
  return {x:w*.5+(p.x-cx)*px,y:h*.5+((p.z-cz)*S-ground(p.x,p.z)*C)*px};
 }
 function unproject(x,y){
  const X=cx+(x-w*.5)/px, base=cz+(y-h*.5)/(px*S);
  let z=base;for(let i=0;i<5;i++)z=base+ground(X,z)*C/S;
  return {x:X,z};
 }
 function zoom(factor,x=w/2,y=h/2){
  if(vista){span*=factor;frameView();return}
  const at=unproject(x,y);
  span*=factor;frameView();const after=unproject(x,y);
  cx+=at.x-after.x;cz+=at.z-after.z;follow=false;frameView();
 }
 function select(i,locate=false){
  selected=march.units[i]??null;rangeKey='';preview=hover=null;hoverTime=0;
  cards.forEach(({el},j)=>el.setAttribute('aria-pressed',String(i===j)));
  follow=!!selected&&locate;
  surface.style.cursor=selected?'crosshair':'default';
  $('find').disabled=!selected;
  $('halt').disabled=selected?.goal==null;
  setText($('terrain'),'');
  if(!selected){
   setText($('orderHelp'),'请选择队伍　·　拖动平移，滚轮缩放');
   return;
  }
  if(locate){endGuide();center(selected)}
  $('orderHelp').textContent='行动力 '+selected.max+'　·　点选队伍可跟随';
 }
 function generate(seed){
  const next=generateValley(seed);
  land?.dispose();data=next;sample=topography(data);march=createMarch(data);
  roads=new Set(data.roads.flat());
  ({xMax,zMax}=valleySpan(data));
  ridges=web?ridgeKinds(data,mountain):null;
  land=buildLandscape(data,scene,sample,march.pick,march.units,ridges);
  mist=true;$('mist').setAttribute('aria-pressed','true');
  time=0;prev=0;hover=preview=dragging=null;endGuide();rangeKey='';
  $('seed').value=seed;
  setText($('district'),'渭河渡口');
  models.forEach(m=>m.rotation.y=.54);
  select(null);overview();drawAtlas();pause(false);
  try{localStorage.setItem('valley-v2',JSON.stringify({seed}))}catch{}
 }
 function regen(seed){
  try{generate(seed);notice('已重绘河谷　·　'+seed)}
  catch(error){$('seed').value=data.seed;notice(error.message)}
 }
 function drawAtlas(){
  const W=paper.width=chart.width,H=paper.height=chart.height;
  const ctx=paper.getContext('2d'),colors=Object.fromEntries(Object.entries(palette).map(([k,v])=>[k,'#'+v.toString(16).padStart(6,'0')]));
  ctx.fillStyle='#34443c';ctx.fillRect(0,0,W,H);
  const dx=W/data.width,dy=H/data.height;
  for(const c of data.cells){
   ctx.fillStyle=ridges?.has(c.i)?'#'+mountainTypes[ridges.get(c.i)].color.toString(16):colors[c.kind];
   ctx.fillRect(c.x/xMax*W-dx*.6,c.z/zMax*H-dy*.56,dx*1.28,dy*1.24);
  }
 }
 function inset(){
  const W=chart.width,H=chart.height,dx=W/xMax,dy=H/zMax;
  mini.drawImage(paper,0,0);
  mini.fillStyle=mist?'#102b30':'#0a222734';mini.fillRect(0,0,W,H);
  if(mist){
   mini.save();mini.beginPath();
   for(const i of march.seen){const c=data.cells[i];mini.rect(c.x*dx-dx,c.z*dy-dy,2*dx,2*dy)}
   mini.clip();mini.drawImage(paper,0,0);mini.restore();
  }
  for(const i of Object.values(data.sites)){
   if(mist&&!march.seen.has(i))continue;
   const p=data.cells[i];mini.fillStyle='#802b1c';mini.fillRect(p.x*dx-4,p.z*dy-4,8,8);
  }
  for(const u of march.units){
   mini.beginPath();mini.arc(u.x*dx,u.z*dy,u===selected?6:4,0,tau);
   mini.fillStyle=tones[u.id];mini.fill();mini.strokeStyle='#172722';mini.lineWidth=2;mini.stroke();
  }
  const box=[(cx-span/2)*dx,(cz-depth/2)*dy,span*dx,depth*dy];
  mini.strokeStyle='#15221c';mini.lineWidth=6;mini.strokeRect(...box);
  mini.strokeStyle='#fff0b2';mini.lineWidth=3;mini.strokeRect(...box);
 }
 function endGuide(){guide=null;$('guide').hidden=true;}
 function showGuide(id){
  const person=window.xiaPeople.find(p=>p.id===id);
  const match={yu:c=>c.kind==='ford',yi:c=>c.kind==='forest',tushan:c=>c.site==='高岸',
   houyi:c=>c.kind==='hill',mi:c=>roads.has(c.i)&&!c.site,ai:c=>c.blocked.includes('关口'),zhu:c=>c.kind==='stone'}[id];
  if(!person||!match)return;
  const start=data.cells[data.start], targets=data.cells.filter(match);
  targets.sort((a,b)=>distance(a,start)-distance(b,start));
  if(!targets.length){notice('此处未找到目标，请换一个种子。');return}
  guide={targets,person,index:-1};
  $('guide').hidden=false;$('nextClue').hidden=targets.length<2;
  $('subject').dataset.person=id;setText($('subject'),person.name+' · '+person.ability);
  nextGuide();
 }
 function nextGuide(){
  follow=false;guide.index=(guide.index+1)%guide.targets.length;
  const c=guide.targets[guide.index];
  setText($('clue'),c.blocked||guide.person.effect);
  center(c,guide.person.id==='tushan'?Math.max(8.5,w/h*5):14);
 }
 function pause(flag){paused=flag;setText($('hold'),flag?'继续':'暂停');prev=0}
 function resetInput(){touches.clear();keys.clear();dragging=preview=hover=lastPointer=null;prev=0}

 // 用相互重叠的圆形笔触羽化可达区域，边界仅作提示，具体消耗由预览路线计算。
 const layer=document.createElement('canvas'), ink=layer.getContext('2d');
 const brush=document.createElement('canvas'), mask=brush.getContext('2d');
 function area(){
  if(!selected&&(!mist||guide))return;
  const stamp=[selected?.id,selected&&Math.round(selected.ap*6),selected?.cell,cx,cz,span,w,h,mist,guide?.index,guide?.person.id,march.seen.size].join('|');
  if(rangeKey!==stamp){
   const W=layer.width=brush.width=Math.ceil(w*.5), H=layer.height=brush.height=Math.ceil(h*.5);
   function mark(index){
    const p=project(data.cells[index]);
    if(p.x< -px*2||p.y< -px*2||p.x>w+px*2||p.y>h+px*2)return;
    mask.beginPath();mask.ellipse(p.x*.5,p.y*.5,px*.58,px*.58*S,0,0,tau);mask.fill();
   }
   if(mist&&!guide){
    paintMist(ink,W,H);
    for(const i of march.seen)mark(i);
    ink.globalCompositeOperation='destination-out';ink.filter='blur('+Math.max(3,px*.17)+'px)';
    ink.drawImage(brush,0,0);ink.globalCompositeOperation='source-over';mask.clearRect(0,0,W,H);
   }
   if(selected){
    mask.fillStyle=tones[selected.id];
    for(const i of march.range(selected).keys())mark(i);
    ink.filter='blur('+Math.max(3,px*.21)+'px)';ink.globalAlpha=.09;ink.drawImage(brush,0,0);
   }
   // 一条柔和的高亮线标出单次补给的大致范围，不显示底层寻路样本。
   if(selected&&!guide){
    mask.globalCompositeOperation='source-in';
    mask.fillStyle='#fff3be';mask.fillRect(0,0,W,H);
    mask.globalCompositeOperation='destination-out';
    mask.filter='blur('+Math.max(2,px*.16)+'px)';mask.drawImage(brush,0,0);
    ink.filter='blur(1px)';ink.globalAlpha=.63;ink.drawImage(brush,0,0);
   }
   ink.globalAlpha=1;ink.filter='none';
   rangeKey=stamp;
  }
  pen.drawImage(layer,0,0,w,h);
 }
 function ellipse({x,y},r,color,width,portion=1){
  pen.beginPath();pen.ellipse(x,y,r,r*S,0,-Math.PI/2,tau*portion-Math.PI/2);
  pen.lineWidth=width;pen.strokeStyle=color;pen.stroke();
 }
 function lines(object,points,color,demo=false){
  if(!points?.length)return;
  let p=project(object);
  pen.beginPath();pen.moveTo(p.x,p.y);
  for(const to of points){
   p=project(to);pen.lineTo(p.x,p.y);
  }
  pen.lineCap='round';pen.lineJoin='round';pen.lineWidth=demo?2:4.5;
  pen.strokeStyle='#081d21a6';pen.stroke();
  pen.setLineDash(demo?[2,6]:[6,6]);pen.lineDashOffset=-time*17;
  pen.lineWidth=demo?1.6:2.7;pen.strokeStyle=color;pen.stroke();pen.setLineDash([]);
  ellipse(p,9,'#18312b',5);ellipse(p,9,color,2.5);
  if(!demo){
   pen.fillStyle=color;pen.beginPath();pen.moveTo(p.x,p.y);pen.lineTo(p.x,p.y-24);pen.lineTo(p.x+15,p.y-18);pen.lineTo(p.x+1,p.y-13);pen.closePath();pen.fill();
  }
 }
 function tag(c,text,adjust=0,dx=0){
  const p=project(c),size=clamp(w*.012,13,21);
  const y=p.y+adjust;p.x+=dx;
  if(p.x<0||p.x>w||y<0||y>h)return;
  pen.font='bold '+size+'px "Songti SC","SimSun",serif';pen.textAlign='center';pen.textBaseline='middle';
  const r=pen.measureText(text).width/2+size*.92,b=size*.85;
  pen.beginPath();pen.moveTo(p.x-r-5,y);pen.lineTo(p.x-r,y-b);pen.lineTo(p.x+r,y-b);
  pen.lineTo(p.x+r+5,y);pen.lineTo(p.x+r,y+b);pen.lineTo(p.x-r,y+b);pen.closePath();
  pen.lineWidth=1;pen.fillStyle='#14251fed';pen.fill();pen.strokeStyle='#eaca91';pen.stroke();
  pen.fillStyle='#fff2ce';pen.fillText(text,p.x,y+1);
 }
 function aim(){
  if(!guide)return;
  const c=guide.targets[guide.index],p=project(c),r=clamp(px*.83,22,125);
  ellipse(p,r+5*Math.sin(time*3),'#fff2b3',2.4);ellipse(p,r+10,'#ffe291ae',1);
  if(!c.site)tag(c,c.blocked?'关  口':guide.person.id==='mi'?'旧  路':kinds[c.kind],-r-17);
 }
 function paint(){
  pen.clearRect(0,0,w,h);area();
  for(const u of march.units)lines(u,u.waypoints,tones[u.id]);
  if(preview?.ok&&(!selected.destPoint||distance(selected.destPoint,preview.destPoint)>.05))lines(selected,preview.waypoints,'#fff5d6',true);
  if(preview&&!preview.ok&&hover)ellipse(hover,9,'#ff8460',3);
  aim();
  // 放置地名时避开行军标志，尤其是聚落紧邻路口的小视角。
  for(const [name,id] of Object.entries(data.sites)){
   if(mist&&!guide&&!march.seen.has(id))continue;
   const c=data.cells[id],p=project(c),f=clamp(1.02*px,37,144);
   const unitPoints=march.units.map(project);
   const offsets=[[0,-f],[0,f*.89],[-f*.9-32,0],[f*.9+32,0],[-f*.88,-f*.83],[f*.88,-f*.83]];
   const [dx,dy]=offsets.find(([x,y])=>p.y+y>h*.11&&p.y+y<h*.84&&!unitPoints.some(pt=>
    Math.abs(pt.x-p.x-x)<px*.61+38&&Math.abs(pt.y-p.y-y)<px*.6+15))||offsets[0];
   tag(c,name[0]+'  '+name[1],dy,dx);
  }
  for(const u of march.units){
   const p=project(u),r=Math.max(13,px*(web?.605:.54)),tone=tones[u.id],active=u===selected;
   if(active){
    ellipse(p,r+6,'#203426c9',3);ellipse(p,r+6,'#fff5c6',1.5);
    const y=p.y-r-12+Math.sin(time*3)*2;
    pen.fillStyle='#fff6c2';pen.strokeStyle='#41371c';pen.lineWidth=1;
    pen.beginPath();pen.moveTo(p.x,y);pen.lineTo(p.x-7,y-9);pen.lineTo(p.x+7,y-9);pen.closePath();pen.stroke();pen.fill();
   }
   ellipse(p,r,'#132625e8',active?6:5);ellipse(p,r,tone,active?3.5:2.6,u.ap/u.max);
   if(u.moving||u.resting){
    const radius=clamp(px*.16,9,16);
    const cx=p.x+r*.81,cy=p.y+r*.5;
    pen.fillStyle='#112520e8';pen.beginPath();pen.arc(cx,cy,radius,0,tau);pen.fill();
    pen.lineWidth=1.45;pen.strokeStyle=tone;pen.stroke();pen.fillStyle=tone;
    pen.font=(radius*1.48)+'px Ma';pen.textBaseline='middle';pen.textAlign='center';
    pen.fillText(symbols[u.id],cx,cy+1);
   }
   const card=cards[u.id],status=u.resting?'休整':u.moving?'行军':u.ap<u.max?'恢复':'待命';
   const value=u.ap.toFixed(1).replace(/\.0$/,'');
   setText(card.readout,status+'  '+value+' / '+u.max);
   card.el.style.setProperty('--ap',(100*u.ap/u.max).toFixed(1)+'%');
  }
  const clock=Math.floor(time),pad=v=>String(v).padStart(2,'0');
  setText($('time'),pad(Math.floor(clock/60))+':'+pad(clock%60));
  $('halt').disabled=selected?.goal==null;
  inset();
 }
 function identify(pt){
  let best=Infinity, found;
  for(const u of march.units){
   const p=project(u),d=Math.hypot(p.x-pt.x,(p.y-pt.y-px*.095)/S);
   if(d<Math.max(17,px*.62)&&d<best){found=u;best=d}
  }
  return found;
 }
 function inspect(){
  preview=null;surface.style.cursor=dragging?'grabbing':selected?'crosshair':'default';
  if(!hover||dragging){setText($('terrain'),'');return}
  const unit=identify(hover);
  if(unit){
   setText($('terrain'),unit.name+'　·　行动力 '+unit.ap.toFixed(1)+' / '+unit.max);
   surface.style.cursor='pointer';return;
  }
  const at=unproject(hover.x,hover.y),index=march.pick(at.x,at.z),c=data.cells[index];
  if(!c){setText($('terrain'),'地图边界');return}
  if(mist&&!guide&&!march.seen.has(index)){setText($('terrain'),'尚未探索');return}
  const where=ridges?.has(index)?mountainTypes[ridges.get(index)].label:kinds[c.kind];
  const location=[c.site||where,c.resource,roads.has(index)?'旧路':''].filter(Boolean).join(' · ');
  if(!selected){setText($('terrain'),location);return}
  preview=march.route(selected,at);
  const cost=preview.ok?'预计消耗 '+preview.cost.toFixed(1)+(preview.cost>selected.ap?'　途中休整':''):preview.reason;
  setText($('terrain'),location+'　'+cost);
 }
 function order(destination){
  if(!selected)return;
  const plan=march.go(selected,destination);
  if(!plan.ok){notice(plan.reason);return}
  window.xiaSound?.click();
  endGuide();preview=null;
  hover=null;const waiting=plan.cost>selected.ap;
  setText($('orderHelp'),selected.name+' · 预计消耗 '+plan.cost.toFixed(1)+(waiting?'，途中自动休整':''));
 }
 function animate(now){
  if(!running)return;
  raf=requestAnimationFrame(animate);
  if(covered||document.hidden){prev=0;return}
  const elapsed=prev?now-prev:0;
  const fps=config.fps||240;
  if(prev&&elapsed<1000/fps-.75)return;
  const dt=Math.min(.4,elapsed*.001);prev=now;
  if(vista){
   vista.clock=(vista.clock??time)+dt;
   if(vista.at.unit){
    const u=vista.at.unit,m=models[u.id];
    m.position.set(u.x,ground(u.x,u.z),u.z);
    m.userData.walk(vista.clock,false,span,ground,true);
   }
   const breadth=span*Math.max(1.95,1.8*h/w);
   land.update(cx,cz,breadth,breadth,vista.clock,config.aniso);
   if(web){
    const message=$('scenery-load');
    message.hidden=!land.loading;
    if(land.loading)setText(message,'正在载入近景 · 剩余 '+land.loading+' 件');
   }
   land.reflect(renderer,lens,config.quality);
   lighting.draw(lens,config.quality,vista.clock);return;
  }
  if(!paused){march.tick(dt);time+=dt}
  if(keys.size){
   follow=false;
   const down=k=>Number(keys.has(k));
   cx+=(down('d')-down('a'))*span*dt*.52;cz+=(down('s')-down('w'))*span*dt*.52;frameView();
  }else if(follow&&selected&&(selected.x!==cx||selected.z!==cz))center(selected);
  listen(now);
  if(now-hoverTime>105||!hoverTime){inspect();hoverTime=now}
  land.update(cx,cz,span,depth,time,config.aniso);
  for(const u of march.units){
   if(!paused)stepSound(u);
   const m=models[u.id];m.position.set(u.x,ground(u.x,u.z),u.z);
   if(u.waypoints.length){const at=u.waypoints[0];m.rotation.y=Math.atan2(at.x-u.x,at.z-u.z)}
   m.userData.walk(time,u.moving,span,ground,selected===u);
  }
  land.reflect(renderer,camera,config.quality);
  lighting.draw(camera,config.quality,time);paint();
 }
 const point=e=>({x:e.clientX,y:e.clientY});
 const touches=new Map();
 let pinch=0;
 function spread(){
  const [a,b]=touches.values();
  return Math.hypot(a.x-b.x,a.y-b.y);
 }
 function binding(e){
  if(window.campBindings)return window.campBindings.match(e);
  if(e.type==='keydown')return e.key==='Escape'?'clear':'';
  const button=e.button===0&&e.ctrlKey?2:e.button;
  return ['select','clear','march'][button]||'';
 }
 function pointerAction(e){
  if(e.pointerType==='touch'||(e.pointerType==='pen'&&e.button===0))return 'tap';
  lastPointer=point(e);
  return binding(e);
 }
 // 鼠标和键盘共用一条下令路径。取消只解除选择，驻足才会撤回行军命令。
 function act(action,target,pt){
  if(!action||vista||!running||covered||document.querySelector('dialog[open]'))return false;
  if(action==='clear'){
   if(!selected)return false;
   dragging=null;select(null);window.xiaSound?.click();return true;
  }
  if(dragging||!pt)return false;
  if(target===chart){
   const box=chart.getBoundingClientRect();
   const at={x:(pt.x-box.left)*xMax/box.width,z:(pt.y-box.top)*zMax/box.height};
   if(action==='march')order(at);
   else{follow=false;center(at);window.xiaSound?.click()}
   return true;
  }
  if(target!==surface)return false;
  if(action==='march')order(unproject(pt.x,pt.y));
  else{
   const unit=identify(pt);
   if(unit){select(unit.id);window.xiaSound?.click()}
   else if(action==='tap')order(unproject(pt.x,pt.y));
   else if(selected){select(null);window.xiaSound?.click()}
  }
  return true;
 }
 // hover 会在每次选队和下令后清空。另存鼠标位置，让键盘可以原地连续操作。
 root.onpointermove=e=>{if(e.pointerType!=='touch')lastPointer=point(e)};
 root.onpointerleave=()=>{lastPointer=null};
 surface.onpointerdown=e=>{
  if(!running||covered||document.querySelector('dialog[open]'))return;
  const action=pointerAction(e);
  surface.focus({preventScroll:true});
  if(e.button!==0||(e.pointerType==='mouse'&&e.ctrlKey)){
   e.preventDefault();dragging=null;
   act(action,surface,point(e));
   return;
  }
  surface.setPointerCapture(e.pointerId);
  if(e.pointerType==='touch'){
   touches.set(e.pointerId,point(e));
   if(touches.size>=2){pinch=spread();dragging=null;return}
  }
  dragging={...point(e),cx,cz,moved:false,action,yaw:vista?.yaw,pitch:vista?.pitch};hoverTime=0;
 };
 surface.onpointermove=e=>{
  if(touches.has(e.pointerId)){
   touches.set(e.pointerId,point(e));
   if(touches.size>=2){
    const newSpread=spread(),[a,b]=touches.values();
    if(newSpread>5&&pinch>5)zoom(pinch/newSpread,(a.x+b.x)/2,(a.y+b.y)/2);
    pinch=newSpread;return;
   }
  }
  hover=point(e);
  if(!dragging)return;
  const dx=e.clientX-dragging.x,dy=e.clientY-dragging.y;
  if(!dragging.moved&&Math.hypot(dx,dy)<4)return;
  dragging.moved=true;
  if(vista){
   vista.yaw=dragging.yaw-dx*.006;
   vista.pitch=clamp(dragging.pitch+dy*.003,vista.at.unit?.19:.42,1.19);turnLens();return;
  }
  follow=false;cx=dragging.cx-dx/px;cz=dragging.cz-dy/(px*S);frameView();
 };
 surface.onpointerup=e=>{
  touches.delete(e.pointerId);
  const click=e.button===0&&dragging&&!dragging.moved;
  const action=dragging?.action;
  dragging=null;hoverTime=0;
  if(click&&document.elementFromPoint(e.clientX,e.clientY)===surface)act(action,surface,point(e));
 };
 surface.onlostpointercapture=e=>{dragging=null;touches.delete(e.pointerId)};
 surface.onpointerleave=()=>{hover=null;hoverTime=0};
 root.oncontextmenu=e=>{
  if(e.target.closest('input,select'))return;
  e.preventDefault();
 };
 surface.onauxclick=chart.onauxclick=e=>e.preventDefault();
 surface.onwheel=e=>{e.preventDefault();zoom(Math.exp(clamp(e.deltaY,-150,150)*.0019),e.clientX,e.clientY)};
 chart.onpointerdown=e=>{
  if(e.button!==0)e.preventDefault();
  act(pointerAction(e),chart,point(e));
 };
 $('near').onclick=()=>zoom(.76);$('far').onclick=()=>zoom(1/.76);
 $('find').onclick=()=>{if(selected)select(selected.id,true)};$('gather').onclick=()=>{endGuide();overview()};
 $('hold').onclick=()=>pause(!paused);
 $('halt').onclick=()=>{if(selected){march.stop(selected);setText($('orderHelp'),selected.name+' · 原地恢复行动力')}};
 $('nextClue').onclick=nextGuide;$('endClue').onclick=endGuide;
 $('mist').onclick=()=>{
  mist=!mist;$('mist').setAttribute('aria-pressed',String(mist));
  notice(mist?'迷雾开启，派勘河人探察远方':'河谷全貌已展开');rangeKey='';
 };
 $('shuffle').onclick=()=>regen(crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase());
 $('regenerate').onsubmit=e=>{e.preventDefault();regen($('seed').value.trim());surface.focus()};

 window.addEventListener('resize',()=>{if(running)resize()});
 window.addEventListener('blur',resetInput);
 window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
 // 先让地图处理绑定键；未选队时 Esc 仍交给客户端的暂停菜单。
 window.addEventListener('keydown',e=>{
  if(!running||covered||vista||e.repeat||e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||
    e.target?.matches?.('input,select,textarea,[contenteditable=true]')||document.querySelector('dialog[open]'))return;
  const action=binding(e);
  if(action&&act(action,lastPointer&&document.elementFromPoint(lastPointer.x,lastPointer.y),lastPointer))e.preventDefault();
 },true);
 window.addEventListener('keydown',e=>{
  if(!running||covered||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.target?.matches?.('input, select')||document.querySelector('dialog[open]'))return;
  const k=e.key.toLowerCase();
  if(k==='v'&&!e.repeat){sightseeing(!vista);return}
  if(vista){
   if(k==='arrowleft')visit(vista.index-1);
   if(k==='arrowright')visit(vista.index+1);
   return;
  }
  if(/^[wasd]$/.test(k))keys.add(k);
  if(e.repeat)return;
  if(k===' '){e.preventDefault();pause(!paused)}
  if(k==='x')$('halt').click();
  if(/^[1-5]$/.test(k))select(+k-1,true);
 });
 return {
  start(c,subject){
   running=true;covered=false;resetInput();settings(c);
   ambience=candidate=null;nextListen=0;
   if(!data){
    let saved;
    try{saved=JSON.parse(localStorage.getItem('valley-v2'))}catch{}
    if(typeof saved?.seed==='string'&&saved.seed.length<=32&&saved.seed.trim())generate(saved.seed);
    else generate('河洛');
   }
   if(subject)showGuide(subject);
   surface.focus({preventScroll:true});
   cancelAnimationFrame(raf);raf=requestAnimationFrame(animate);
  },
  settings,leave(){if(vista)sightseeing(false);running=false;resetInput();lighting.release();cancelAnimationFrame(raf)},
  suspend(flag){covered=flag;resetInput()}
 };
}
let current;
window.startWorld=(config,id)=>(current??=createWorld()).start(config,id);
window.closeVista=()=>{if(!document.querySelector("#world.viewing"))return false;document.getElementById("returnOrders").click();return true};
window.leaveWorld=()=>current?.leave();
window.applyWorldSettings=config=>current?.settings(config);
window.suspendWorld=flag=>current?.suspend(flag);
