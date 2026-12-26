import {bindArchive} from './homeland-archive.js';
import {growingCrops,restoreCrops} from './homeland-crops.js';
import {dispatchFacility} from './homeland-dispatch.js';
import {createHomelandSound} from './homeland-sound.js';
import {bindTownPanel} from './homeland-town-panel.js';
import {facilities,facilityPanel,bindDeposits} from './homeland-deposits.js';
import {pavingPanel,pavingButtons,createPaving} from './homeland-paving.js';
import {resourceBar,bindResourceBar} from './homeland-bar.js';
import {createHomeland,orders,residents} from './homeland-rules.js';
import {createAutoExplore} from './homeland-explore.js';
import {bindMigration,migrationPanel} from './homeland-migration.js';
import {bindWater,waterPanel} from './homeland-water-tools.js';
import {bindHousing,housingPanel} from './homeland-housing.js';
import {bindDirectory,directoryPanel} from './homeland-directory.js';
import {bindRegister,registerPanel,familyButton} from './homeland-register.js';
import {sexName,housing} from './homeland-towns.js';
import {valleySize,coordinates,worldPerUnit} from './valley-size.js';
import {createCamp} from './homeland-map.js';
import {preloadModels} from './homeland-preload.js';
import {preloadCatalogue} from './homeland-cache.js';
import {waitForGround} from './earth.js';
import {generateHomeland} from './homeland-terrain.js';
import {createChart} from './homeland-chart.js';
import {atlasPanel,bindAtlas} from './homeland-atlas.js';
import {bindPan} from './homeland-input.js';
import {createLocalMarch} from './homeland-march.js';
import {nearestUnit,unitScale} from './homeland-scale.js';
import {buildingScale} from './homeland-dimensions.js';
import {tones} from './homeland-residents.js';
import {createExploration} from './exploration.js';

const commands={
 found:['建立聚点','建立苇湾，解锁生产','M2 15Q10 12 16 4q6 8 14 11H2Zm5 2v9m18-9v9M11 26v-7h10v7M4 26h24M2 30h28M16 4V1'],
 survey:['勘察','勘察迁居新址','M4 27V5m1 1q7-4 13 0t10 0l-4 6 4 6q-5 3-11 0T5 18M1 28h8'],
 canal:['疏沟','引水 · 延伸支沟','M7 4l-4 18M25 4l4 18M16 3v14m-5-5 5 5 5-5M2 24q4-3 8 0t8 0t8 0l4 1M2 29q4-3 8 0t8 0t8 0l4 1'],
 build:['建场','伐木场 · 采石厂','M2 15 15 5l15 10M6 13v14m20-14v14M2 28h28M11 26v-9h10v9M23 9V4h4v8'],
 house:['居民屋','木 '+housing.wood+' · 石 '+housing.stone,'M2 15 16 3l14 12M6 13v15h20V13M12 28V17h8v11M21 7V4h4v7'],
 road:['铺路','预览 · 绕行','M1 28 11 4M31 28 21 4M16 6v4m0 5v5m0 5v4'],
 move:['转移住户','每次安置一户','M2 17 13 8l11 9M5 16v12h16V16m-11 12v-8h6v8M17 5h12m-4-4 4 4-4 4']
};
const productionName=item=>residents[item.id].name;
const pieces=['一','二','三'];
const icon=d=>`<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${d}"/></svg>`;
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value};
function newSeed(){
 return crypto.getRandomValues(new Uint32Array(1))[0].toString(36).toUpperCase().padStart(7,'0');
}
const archive=document.getElementById('delivery')?bindArchive():null;
function play(root){
 root.innerHTML=`
  <canvas id="camp-map" aria-label="伊洛河谷，苇湾坐落在河畔平原"></canvas>
  <canvas id="camp-clouds" aria-hidden="true"></canvas>
  <canvas id="camp-route" aria-hidden="true"></canvas>
  <div class="camp-light"></div>
  <header class="camp-head">
   <div class="camp-name"><b>夏</b><h1>伊洛河谷</h1></div>
   <div class="camp-village" hidden>
    <button id="camp-yu" disabled title="禹 · 奠基者" aria-label="禹">
     <img src="./assets/xia/yu.webp" alt="禹"><b>禹</b>
    </button>
    <button id="camp-census" title="返回聚点管理人口">
     <strong><span id="camp-town-name"></span> <span id="camp-count"></span></strong><small id="camp-gender"></small>
    </button>
   </div>
   ${resourceBar}
   <nav>
    <button type="button" id="camp-mist" aria-pressed="true" title="显示或隐藏探索迷雾">迷雾</button>
    <button type="button" id="camp-reset" title="再次点击，换一张随机地图重新开始">重开</button>
    <button type="button" data-cmd="pause">菜单</button>
   </nav>
  </header>
  <div class="camp-info">
   <div class="camp-ap" aria-label="行动点每秒恢复一点，上限五点">
    <div>行动点 <strong id="camp-points">5 / 5</strong></div>
    <div class="camp-gems" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <small>每秒 +1</small>
   </div>
   <div class="camp-tally" hidden>
   <span>开田 <b id="camp-fields"></b></span><span>迁居 <b id="camp-homes"></b></span>
   <span id="camp-road"></span><span id="camp-ditch"></span>
   </div>
   <div class="camp-assign" hidden>
    <button id="camp-switch" hidden title="切换聚点" aria-label="切换聚点">换邑 ›</button>
    <button id="camp-workers" title="依次选中本地劳作队 · 7">劳作队</button>
   </div>
   <button id="camp-range" hidden aria-pressed="false" title="查看聚点建设范围。居民屋、伐木场和采石厂每建成一栋，半径扩大 1 个坐标单位">
    <svg viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="10.5" stroke-dasharray="4 2"/><path d="M5 13l8-7 8 7m-13-2v8h10v-8m-7 8v-5h4v5"/></svg>
    建设半径 <b></b><span>查看</span>
   </button>
  </div>
  ${directoryPanel}
  ${registerPanel}
  ${atlasPanel}
  <aside id="camp-compass" aria-label="河谷舆图">
    <div class="camp-chart-frame">
     <div class="camp-caption">
      <button id="camp-atlas-open" title="展开伊洛河谷舆图" aria-haspopup="dialog">伊洛河谷 ↗</button><button id="camp-local" aria-pressed="true">近景</button><button id="camp-global" aria-pressed="false">全图</button>
     </div>
     <canvas id="camp-chart" width="480" height="276" aria-label="已探索区域和当前视野，点击或拖动定位"></canvas>
     <button id="camp-seed-open" title="查看或输入地图种子"><span>种子</span><b></b> ›</button>
    </div>
    <div class="camp-tools">
     <button id="camp-home" title="回到出生地" aria-label="回到出生地">归营</button>
     <button id="camp-focus" title="定位选中人物" aria-label="定位选中人物" hidden>寻人</button>
     <button id="camp-out" title="缩小" aria-label="缩小">−</button>
     <button id="camp-zoom" title="恢复默认倍率，保持当前位置" aria-label="恢复默认倍率">100%</button>
     <button id="camp-in" title="放大" aria-label="放大">＋</button>
    </div>
    <small id="camp-size">${valleySize.width} × ${valleySize.height}　<span></span></small>
  </aside>
  <dialog id="camp-seed-panel" aria-labelledby="camp-seed-title">
   <form>
    <h2 id="camp-seed-title">伊洛河谷</h2>
    <label for="camp-seed">地图种子</label>
    <div><input id="camp-seed" maxlength="32" required spellcheck="false" autocomplete="off">
     <button type="button" id="camp-roll">随机</button></div>
    <p>相同种子可以重现同一张地图。开启新局会清空当前进度。</p>
    <footer><button type="button" id="camp-back">取消</button><button type="submit">开启新局</button></footer>
   </form>
  </dialog>
  <button class="camp-town" id="camp-hub" data-map="hub" hidden aria-label="苇湾聚点，生产人物">
   <span><b>苇湾</b><small>聚点</small><i></i></span>
  </button>
  <button id="founder" data-map="chief" aria-label="奠基者，建立聚点" aria-pressed="false">
   <span>奠基者</span><i></i>
  </button>
  ${residents.map((r,id)=>`<button class="camp-resident" data-map="${id}" aria-label="选中${r.name}" style="--tone:${tones[id]}" hidden>
    <span>${r.name}</span></button>`).join('')}
  <div id="camp-crew" hidden aria-hidden="true"></div>
  ${pavingPanel}
  <output id="camp-lot-tip" hidden></output>
  <div class="camp-bottom">
    <div class="camp-status">
     <span id="camp-message" role="status"></span>
     <span id="camp-seconds"></span>
     <button id="camp-cancel-training" title="取消生产，退回消耗的行动点，最多回到 5 点" hidden>取消生产</button>
     ${pavingButtons}
     <button id="camp-close" hidden>收起</button>
     <i id="camp-progress"></i>
    </div>
    ${facilityPanel}
    ${housingPanel}
    ${waterPanel}
    <nav id="camp-orders" aria-label="行动指令" hidden>
     ${Object.entries(commands).filter(([kind])=>kind==='found'||orders[kind].role===6).map(([kind,[title,help,path]])=>`
      <button data-order="${kind}"${kind==='canal'?' id="camp-canal"':''}>
       ${icon(path)}<strong>${title}</strong><span>${orders[kind].cost} 点</span>
       <small>${help}</small>
      </button>`).join('')}
    </nav>
    <div id="camp-growth" hidden>
     <div><b id="camp-capacity"></b><small id="camp-support"></small></div>
     <div class="camp-bonus" title="每增加 4 名成年人，后续劳作效率提高 5%"><b id="camp-efficiency"></b><small>每增 4 名成人 +5%</small></div>
     ${familyButton}
    </div>
    <nav id="camp-production" aria-label="苇湾聚点 · 人物生产" hidden>
     ${residents.map((r,id)=>`<div class="camp-slot" style="--tone:${tones[id]}">
      <button data-recruit="${id}" aria-label="生产${r.name}">
       <img src="./assets/portraits/${r.file}.webp" alt=""><strong>${r.name}</strong>
       <small>${r.benefit}</small><span></span>
      </button>
      <button data-cycle="${id}" title="依次选中${r.name} · ${id+1}" aria-label="依次选中${r.name}" hidden></button>
     </div>`).join('')}
    </nav>
    ${migrationPanel}
    <div id="camp-person" hidden>
      <img alt=""><div><strong></strong><small></small></div>
      <button id="camp-task" hidden></button>
      <button id="camp-special" hidden></button>
      <button id="camp-auto" hidden aria-pressed="false">自动探路</button>
      <button id="camp-stop">驻足</button><button id="camp-return">聚点管理</button>
    </div>
  </div>`;
 const $=id=>root.querySelector('#'+id);
 const updateBar=bindResourceBar(root);
 const initial=new URLSearchParams(location.search).get('seed')?.trim().slice(0,32);
 let valley=generateHomeland(archive?.pending?.seed||initial||newSeed());
 const canvas=$('camp-map'),camp=createCamp(canvas,valley);
 const register=bindRegister(root,camp);
 const settlement=bindTownPanel(root,{
  open:step=>{
   const total=game.state.outposts.length+1;
   openTown((origin+step+total)%total);
  },
  close:()=>select(null),
  locate:unit=>{select(unit.key);focusUnit()},
  build:kind=>{
   if(!playing()||selected!=='hub'||homes.active)return;
   if(kind==='house'){
    restoreRange();noticeUntil=0;register.close();
    const {x,z,zoom,revision}=camp.view;
    townFrame.preview={x,z,zoom,framed:revision===townFrame.revision};
    if(townFrame.preview.framed)viewTown();
    homes.start(origin);
   }else{
    const error=dispatchFacility(game,local,origin,kind);
    inform(error||localTown().name+' · 劳作队已出发建造'+facilities[kind].name);
   }
   hud();
  }
 });
 const seedPanel=$('camp-seed-panel'),seedInput=$('camp-seed');
 let revision=-1,listen;
 function setup(){
  const local=createLocalMarch(valley,valley.ground);
  const chart=createChart($('camp-chart'),valley,camp);
  listen=createHomelandSound(valley,camp,chart);
  const fog=createExploration($('camp-clouds'),camp,valley,chart);
  root.dataset.seed=valley.seed;
  text($('camp-seed-open').querySelector('b'),valley.seed);
  const game=createHomeland(valley,chart.known,chart.explored);
  const explore=createAutoExplore(valley,game.state,chart,local,inform);
  const deposits=bindDeposits(root,camp,valley,game,chart,local,inform);
  const paving=createPaving(root,camp,game,local,deposits,inform);
  const water=bindWater(root,camp,game,local,inform);
  const homes=bindHousing(root,camp,game,chart,local,inform);
  const directory=bindDirectory(root,game,valley,chart,locateEntry);
  return {local,chart,fog,game,deposits,paving,homes,water,explore,directory};
 }
 const chief=$('founder'),hub=$('camp-hub'),crew=$('camp-crew'),reset=$('camp-reset');
 const task=$('camp-task'),special=$('camp-special');
 const mist=$('camp-mist'),panel=$('camp-person');
 let {local,chart,fog,game,deposits,paving,homes,water,explore,directory}=setup();
 const routes=$('camp-route').getContext('2d');
 const rangeButton=$('camp-range');
 let rangeView=null;
 const gems=[...root.querySelectorAll('.camp-gems i')];
 const actions=[...root.querySelectorAll('[data-order]')];
 const cycles=[...root.querySelectorAll('[data-cycle]')];
 const recruits=[...root.querySelectorAll('[data-recruit]')],figures=[...root.querySelectorAll('.camp-resident')];
 figures.forEach(el=>el.remove());
 const labels=new Map(),buttons=new Map();
 let selected=null,origin=0,shrouded=true,townFrame=null;
 let active=false,suspended=false,config,frame,prev=0,lastFrame=0,resetUntil=0;
 let notice='',noticeUntil=0,pointer,touch=false;
 const atlas=bindAtlas(root,{
  read:()=>({land:valley,state:game.state,chart,shrouded}),
  locate:p=>locateEntry({site:p}),restart:()=>restart(newSeed()),schedule
 });
 $('camp-atlas-open').onclick=()=>atlas.open();
 const playing=()=>active&&!suspended&&!document.hidden&&!seedPanel.open&&!atlas.active;
 const current=()=>game.state.units.find(unit=>unit.key===selected);
 const company=id=>game.state.units.filter(u=>u.id===id&&u.origin===origin);
 const localTown=()=>game.town(origin);
 const migration=bindMigration(root,()=>({game,camp,u:playing()?current():null,march:local,openTown,chart,removeUnitTag}),hud,inform);
 const nearby=(unit,site)=>!!site&&Math.hypot(unit.x-site.x,unit.z-site.z)<=2.25&&!unit.target;
 function inform(msg,seconds=2.5){
  notice=msg;noticeUntil=game.state.time+seconds;
 }
 function position(el,p){
  el.style.left=p.x+'px';el.style.top=p.y+'px';
 }
 function resize(){
  if(!active)return;
  camp.resize(config);
  const w=canvas.clientWidth,h=canvas.clientHeight;
  fog.resize(w,h);
  const ratio=Math.min(devicePixelRatio,2);
  routes.canvas.width=Math.round(w*ratio);routes.canvas.height=Math.round(h*ratio);
  routes.setTransform(ratio,0,0,ratio,0,0);
  hud();
 }
 function anchors(){
  const view=camp.view;
  if(revision===view.revision)return;
  revision=view.revision;
  root.dataset.camera=[view.x,view.z,view.zoom].map(v=>v.toFixed(3)).join(',');
  text($('camp-zoom'),Math.round(view.zoom*100)+'%');
  const spot=camp.screen(valley.founder);
  position(chief,spot);
  root.style.setProperty('--scale',spot.scale+'px');
  root.style.setProperty('--unit-size',spot.scale*unitScale+'px');
  root.style.setProperty('--building-size',spot.scale*buildingScale+'px');
  root.classList.toggle('camp-distant',spot.scale<58);
  position(hub,camp.screen(valley.hub,1.27*buildingScale));

 }
 function removeUnitTag(key){
  buttons.get(key)?.remove();
  buttons.delete(key);
 }
 function people(s){
  routes.clearRect(0,0,canvas.clientWidth,canvas.clientHeight);
  const range=showRange()?{site:localTown().site,radius:game.buildRadius(origin)}:null;
  const discovered=String(chart.draw(s,shrouded,routes,range));
  if(root.dataset.discovered!==discovered)root.dataset.discovered=discovered;
  directory.update(selected,origin,discovered);
  if(selected==='hub'&&!homes.active){
   const {x,y,scale}=camp.screen(localTown().site,.06);
   const r=scale*buildingScale*(origin?1.56:1.34);
   routes.save();
   routes.translate(x,y);routes.scale(1,camp.view.depth);
   routes.lineWidth=1.6;routes.shadowBlur=6;routes.shadowColor='#ffba4b';
   routes.strokeStyle='#ffe2a0df';
   for(let i=0;i<4;i++){
    routes.beginPath();routes.arc(0,0,r,.08,Math.PI/2-.08);routes.stroke();
    routes.fillStyle='#ffdc87';routes.beginPath();
    routes.moveTo(r+4,0);routes.lineTo(r,4);routes.lineTo(r-4,0);routes.lineTo(r,-4);routes.fill();
    routes.rotate(Math.PI/2);
   }
   routes.restore();
  }
  const v=camp.view;
  text($('camp-size').querySelector('span'),'视野 ('+coordinates(valley.bounds,v).join('，')+')');
  deposits.update(shrouded,origin);
  paving.update(routes,pointer,current());
  homes.update(routes,pointer);
  water.update(routes,pointer,current());
  migration.preview(routes,camp,chart,game,current(),pointer);
  for(const t of s.outposts){
   let tag=labels.get(t.index);
   if(!tag){
    tag=hub.cloneNode(true);tag.removeAttribute('id');
    tag.dataset.map='town-'+t.index;
    tag.disabled=tag.hidden=false;
    tag.setAttribute('aria-label',t.name+'聚点，生产人物');
    text(tag.querySelector('b'),t.name);
    labels.set(t.index,tag);root.append(tag);
   }
   position(tag,camp.screen(t.site,1.23*buildingScale));
   updateTag(tag,t);
  }
  for(const u of s.units){
   const {id,key}=u;
   let button=buttons.get(key);
   if(!button){
    button=figures[id].cloneNode(true);
    button.dataset.map=key;button.hidden=false;
    if(id===6)button.classList.add('worker');
    if(u.initial)button.classList.add('initial');
    const number=1+Math.floor(key/1000);
    const title=residents[id].name+(number>1?' '+number:'');
    text(button.querySelector('span'),title);
    button.setAttribute('aria-label','选中'+game.town(u.origin).name+title);
    buttons.set(key,button);root.append(button);
   }
   const p=camp.screen(u),r=Math.max(15,p.scale*.327*unitScale),color=tones[id];
   position(button,p);button.setAttribute('aria-pressed',String(key===selected));
   if(u.target){
    routes.beginPath();routes.moveTo(p.x,p.y);
    for(const point of u.path){
     const to=camp.screen(point);
     routes.lineTo(to.x,to.y);
    }
    routes.lineWidth=4;routes.strokeStyle='#0e201bba';routes.stroke();
    routes.setLineDash([5,5]);routes.lineDashOffset=-s.time*16;
    routes.lineWidth=2;routes.strokeStyle=color;routes.stroke();routes.setLineDash([]);
    const dest=camp.screen(u.target);
    routes.beginPath();routes.ellipse(dest.x,dest.y,8,6,0,0,Math.PI*2);routes.stroke();
   }
   function arc(radius,portion,width,ink){
    routes.beginPath();routes.ellipse(p.x,p.y,radius,radius*.74,0,-Math.PI/2,(portion*2-.5)*Math.PI);
    routes.lineWidth=width;routes.strokeStyle=ink;routes.stroke();
   }
   arc(r,1,4.6,'#152322d9');
   arc(r,u.ap/5,2.5,color);
   if(key===selected)arc(r+4,1,1.6,'#fff6cd');
  }
 }
 function updateTag(button,t){
  button.setAttribute('aria-pressed',String(selected==='hub'&&t.index===origin));
  const item=t.production;
  text(button.querySelector('small'),t.building?'营建中':item?productionName(item)+' '+Math.ceil(item.remaining)+'秒':'聚点');
  button.querySelector('i').style.width=(t.building?t.foundation:item?.progress||0)*100+'%';
 }
 function menu(s,done){
  const managing=selected==='hub'&&!homes.active;
  const t=localTown(),training=t.production,unit=current(),worker=unit?.id===6?unit:null;
  chief.hidden=s.founded;
  root.querySelector('.camp-name').hidden=s.founded;
  root.querySelector('.camp-village').hidden=!s.founded;
  root.querySelector('.camp-assign').hidden=!s.founded;
  root.querySelector('.camp-tally').hidden=!s.founded||showRange();
  rangeButton.hidden=!showRange();
  if(rangeView&&rangeView.revision!==camp.view.revision)rangeView=null;
  if(!rangeButton.hidden){
   text(rangeButton.querySelector('b'),root.dataset.radius);
   text(rangeButton.querySelector('span'),rangeView?'还原':'查看');
   rangeButton.setAttribute('aria-pressed',String(!!rangeView));
  }
  updateBar(s.stores);
  chief.setAttribute('aria-pressed',String(selected==='chief'));
  $('camp-growth').hidden=!managing;
  settlement.show(game,t,managing);
  if(s.founded){
   const {men,women}=t.population;
   text($('camp-town-name'),t.name);
   text($('camp-count'),game.used(origin)+' / '+game.capacity(origin));
   text($('camp-gender'),'男 '+men+'　女 '+women+'　童 '+t.children.length);
   $('camp-gender').title='在村成年平民与未成年孩童，点击人口查看户籍';
   $('camp-switch').hidden=!s.outposts.length;
   text($('camp-workers'),'劳作队 '+company(6).length);
   if(managing){
    register.show(game,t);
    const travelling=game.travelling(origin);
    text($('camp-capacity'),t.name+' · 在村 '+game.count(origin)+'　出队 '+(game.deployed(origin)-travelling)+
     (travelling?'　随行 '+travelling:'')+'　上限 '+game.capacity(origin));
    $('camp-capacity').title='首支劳作队不占名额。在村居民和生产的单位合计占用 '+game.used(origin)+' 个名额';
    text($('camp-support'),game.capacityHint(origin));
    text($('camp-efficiency'),'劳作效率 '+(100+game.bonus(origin))+'%');
   }
  }
  hub.hidden=!s.building&&!s.founded;
  hub.disabled=!s.founded;
  updateTag(hub,s);
  const planning=paving.active||homes.active||deposits.active||water.mode;
  $('camp-orders').hidden=planning||selected!=='chief'&&!worker;
  $('camp-production').hidden=!managing;
  $('camp-production').setAttribute('aria-label',t.name+'聚点 · 人物生产');
  $('camp-close').hidden=selected===null;
  $('camp-cancel-training').hidden=!managing||!training;
  text($('camp-cancel-training'),'取消生产');
  text($('camp-close'),paving.active?'取消铺路':homes.active?'取消建屋':deposits.active?'退出建场':water.mode==='canal'?'取消疏沟':water.mode?'退出选地':'收起');
  if(!$('camp-orders').hidden)for(const button of actions){
   const kind=button.dataset.order;
   button.hidden=worker?orders[kind].role!==worker.id:kind!=='found';
   if(button.hidden)continue;
   const reason=game.reason(kind,undefined,worker);
   button.disabled=!!reason;
   button.title=reason||commands[kind][1];
   button.classList.toggle('camp-current',(worker?worker.job:s.job)?.kind===kind);
   text(button.querySelector('span'),game.cost(kind)+' 点');
   const note=kind==='house'&&reason.startsWith('还缺')?reason:done[kind]?'已完成':
    commands[kind][1];
   text(button.querySelector('small'),note);
  }
  if(managing)for(const [id,b] of recruits.entries()){
   const r=residents[id],n=company(id).length,making=training?.id===id;
   cycles[id].hidden=!n;
   text(cycles[id],'×'+n);
   const reason=game.productionReason(id,origin);
   b.disabled=!!reason;
   b.title=reason||'生产'+r.name+'，完成后转出一名'+sexName(r.sex)+'居民';
   b.classList.toggle('camp-current',making);
   const missing=!t.population[r.sex];
   text(b.querySelector('span'),making?'生产中 '+Math.ceil(training.remaining)+'秒':
    missing?'缺少'+sexName(r.sex)+'居民':reason.startsWith('需留')?reason:game.price(id,origin)+'点 · '+r.seconds+'秒 · '+sexName(r.sex)+'−1');
  }
  panel.hidden=!unit||planning;
  migration.show(game,unit);
  $('camp-focus').hidden=!unit;
  if(unit){
   const r=residents[unit.id],avatar=panel.querySelector('img');
   if(avatar.dataset.role!==r.file){
    avatar.dataset.role=r.file;avatar.src=recruits[unit.id].querySelector('img').src;
   }
   const activity=unit.job?.kind==='build'?facilities[unit.job.index.kind].name:unit.job?commands[unit.job.kind][0]:unit.tilling?'开田':unit.autoExplore?'自动探路':unit.resting?'休整':unit.moving?'行军':'待命';
   const group=company(unit.id);
   const name=group.length>1?r.name+' '+(group.indexOf(unit)+1):r.name;
   text(panel.querySelector('strong'),name+' · '+activity);
   text(panel.querySelector('small'),t.name+'　行动力 '+unit.ap.toFixed(1)+' / 5');
   const auto=$('camp-auto');
   auto.hidden=unit.id!==1;
   if(!auto.hidden){
    auto.disabled=!!unit.job;
    const active=explore.active(unit);
    auto.setAttribute('aria-pressed',String(active));
    text(auto,active?'停止探路':'自动探路');
    auto.title=active?'停在当前位置':'沿迷雾边缘探索，行动力耗尽会自动休整';
   }
   $('camp-stop').disabled=!unit.autoExplore&&!unit.target&&!unit.tilling&&!['road','canal'].includes(unit.job?.kind);
   text($('camp-stop'),unit.job?.kind==='road'?'停止铺路':unit.job?.kind==='canal'?'停止疏沟':unit.tilling?'停止开田':'驻足');
   task.hidden=!!origin||!!unit.passengers||unit.id!==1&&unit.id!==2;
   if(!task.hidden){
    const kind=unit.id===1?'survey':'move',reason=game.reason(kind,undefined,unit);
    task.disabled=!!reason;
    task.title=reason||commands[kind][1];
    const hint=done[kind]?'已完成':unit.job?'执行中':kind==='move'&&!done.survey?'先勘察新址':game.cost(kind)+' 点';
    text(task,commands[kind][0]+' · '+hint);
   }
   special.hidden=unit.id!==5&&(unit.id!==2||!!unit.job);
   if(unit.id===5){
    special.title='拖选田地，松开后逐块开垦，行动点不足时自动等待';
    text(special,unit.tilling?'追加田地':'开田 · 2 点/块');
    special.disabled=false;
   }
  }
 }
 function status(s,finished){
  const t=localTown(),{production}=t,unit=current(),job=unit?.job||(!s.founded&&s.job);
  let msg='',seconds='',progress=0;
  if(paving.active)msg=paving.hint();
  else if(homes.active)msg=homes.hint();
  else if(deposits.active)msg=deposits.describe();
  else if(water.mode){msg=water.hint();progress=unit?.tilling?.progress||0}
  else if(selected==='hub'||(selected===null&&production)){
   if(production){
    const {id}=production;
    msg='生产中 · '+productionName(production)+' · '+sexName(residents[id].sex)+'居民 −1';
    seconds=Math.ceil(production.remaining)+' 秒';progress=production.progress;
   }else msg=t.name+' · 选择建筑或单位';
  }else if(job){
   const phase=({out:'出发',work:job.kind==='move'?'护送':job.kind==='found'?'营建':'劳作',back:'返程'})[job.phase];
   msg=(unit?residents[unit.id].name:'奠基者')+' · '+commands[job.kind][0]+' · '+phase;
   if(job.kind==='found')msg=s.foundation<.15?'整地夯土':s.foundation<.45?'架设木柱':s.foundation<.67?'上梁筑墙':'铺设茅顶';
   if(job.kind==='build')msg=facilities[job.index.kind].name+' · '+(job.phase==='out'?'前往产地':'营建中');
   if(job.kind==='canal')msg='疏沟 · '+(job.phase==='out'?'前往工地':'施工中 · 总进度 '+Math.floor(job.progress*100)+'%');
   if(job.kind==='house')msg='居民屋 · '+(job.phase==='out'?'前往工地':'营建中');
   if(job.kind==='road')msg='铺路 · '+Math.floor(game.workingRoad(unit).progress*100)+'% · 已伐 '+(job.felled||0)+' 棵';
   else if(job.felled)msg+=' · 已伐 '+job.felled+' 棵';
   seconds=Math.ceil(job.remaining)+' 秒';progress=job.progress;
  }else if(unit?.tilling){
   msg='农耕者 · '+(unit.tilling.waiting?'等待行动点':unit.target?'前往田地':'开垦中')+' · 余 '+game.pendingFields(unit).length+' 块';
   progress=unit.tilling.progress;
  }else if(unit){
   msg=touch?'轻点空地行军，再点人物切换':window.campBindings.text('march')+'点地行军 · '+window.campBindings.text('clear')+'取消选择';
   if(unit.autoExplore)msg='自动探路 · '+(unit.resting?'休整中，恢复后继续':unit.target?'正在揭开迷雾':'寻找下一处雾区')+' · '+window.campBindings.text('march')+'行军可接管';
   if(unit.id===2){
    if(unit.passengers)msg=window.campBindings.text('march')+'前往平地，到达后点「在此定居」或入驻村落';
    else if(game.atHome(unit))msg='选择随行人数，原聚点和新聚点各留一对成年平民';
    if(nearby(unit,game.nearestVillage(unit)))msg=game.settleReason(unit)||'已抵达村落，可以设立聚点';
   }
  }else if(finished)msg='三户安居，田成水通。河畔奠基已完成';
  else if(selected==='chief')msg='建成主政厅和三栋茅屋，安置 10 名居民';
  else msg=s.founded?'点击聚点管理人口，选中劳作队派工':'点击河边的奠基者，建立聚点';
  if(s.time<noticeUntil&&!water.fields.dragging){msg=notice;seconds=''}
  text($('camp-message'),msg);text($('camp-seconds'),seconds);
  $('camp-progress').style.width=progress*100+'%';
 }
 function hud(){
  anchors();
  const s=game.state,{job,ap}=s,t=localTown();
  const count=s.fields.filter(n=>n===1).length,fields=t.fields.filter(n=>n===1).length;
  const done={survey:s.trail===1,move:s.moved===valley.homes.length,farm:fields>=3};
  const data={job:current()?.job?.kind||job?.kind||'',ap:Math.floor(ap),fields:count,localFields:fields,
   moved:s.moved,trail:+done.survey,founded:+s.founded,population:game.count(origin),
   children:t.children.length,births:t.births,capacity:game.capacity(origin),production:t.production?.id??'',units:s.units.length,selected:selected??'',
   ...t.population,origin,used:game.used(origin),deployed:game.deployed(origin),towns:+s.founded+s.outposts.length,workers:company(6).length,
   constructing:s.units.filter(u=>u.origin===origin&&(u.job?.kind==='house'||u.job?.kind==='build')).length,
   radius:game.buildRadius(origin)/worldPerUnit,housing:+homes.active,houses:s.houses.filter(h=>h.progress===1).length,
   exploring:s.units.filter(u=>u.autoExplore).length,travelling:game.travelling(origin),
   partyMen:current()?.passengers?.men??0,partyWomen:current()?.passengers?.women??0,
   foundation:Math.floor(s.foundation*100),waterMode:water.mode,fieldDrag:+water.fields.dragging,fieldQueue:game.pendingFields(current()).length,canals:s.canals.filter(c=>c.progress===1).length,
   paving:+paving.active,waypoints:water.mode==='canal'?water.count:paving.count,buildingSite:+deposits.active,
   lumber:s.facilities.filter(f=>f.site.kind==='wood'&&f.progress===1).length,
   quarries:s.facilities.filter(f=>f.site.kind==='stone'&&f.progress===1).length,
   felled:s.felled.size,roads:s.roads.filter(r=>r.progress===1).length,marching:s.units.filter(u=>u.target).length,mist:+shrouded};
  for(const [key,value] of Object.entries(data)){
   if(root.dataset[key]!==String(value))root.dataset[key]=value;
  }
  text($('camp-points'),data.ap+' / 5');
  gems.forEach((gem,i)=>gem.style.setProperty('--fill',Math.max(0,Math.min(1,ap-i))*100+'%'));
  text($('camp-fields'),fields+' 块');
  text($('camp-homes'),s.moved+' / '+valley.homes.length+' 户');
  text($('camp-road'),done.survey?'新址已勘察':'新址待勘察');
  const channels=s.canals.filter(c=>c.origin===origin&&c.progress===1).length;
  text($('camp-ditch'),channels?'通水 '+channels+' 条':'沟渠未开');
  mist.setAttribute('aria-pressed',String(shrouded));
  text(reset,resetUntil>s.time?'确认重开':'重开');
  crew.hidden=!job||s.founded;
  if(!crew.hidden){
   position(crew,camp.screen(s.party,.83*unitScale));
   text(crew,job.kind==='move'&&job.phase==='work'?'护送第'+pieces[job.index]+'户':'劳作队');
  }
  fog.update(s,shrouded);
  people(s);
  menu(s,done);
  status(s,s.founded&&!origin&&done.survey&&done.move&&done.farm&&channels>0&&!job);
 }
 function showRange(){
  return selected==='hub'||homes.active||deposits.active||!!water.mode;
 }
 function restoreRange(){
  if(rangeView&&rangeView.revision===camp.view.revision){
   const {x,z,zoom,framed}=rangeView;
   camp.zoom(zoom/camp.view.zoom);camp.place(x,z);
   if(framed&&townFrame)townFrame.revision=camp.view.revision;
  }
  rangeView=null;
 }
 // 在左侧生产面板、右侧名册与底部操作栏之间展示当前聚点的边界。
 function frameRange(){
  const v=camp.view,r=game.buildRadius(origin);
  const left=$('town-panel').hidden?0:$('town-panel').getBoundingClientRect().right;
  const right=$('camp-directory').getBoundingClientRect().left;
  const top=root.querySelector('.camp-info').getBoundingClientRect().bottom;
  const bottom=root.querySelector('.camp-bottom').getBoundingClientRect().top;
  const scale=Math.min((right-left)*.44/r,(bottom-top)*.44/(r*v.depth));
  camp.zoom(scale/v.scale);
  const site=localTown().site;
  camp.place(site.x,site.z);
  const center=camp.screen(site);
  camp.pan((left+right)/2-center.x,(top+bottom)/2-center.y);
  rangeView.revision=v.revision;
 }
 rangeButton.onclick=()=>{
  if(!playing()||!showRange())return;
  if(rangeView)restoreRange();
  else{
   const {x,z,zoom,revision}=camp.view;
   rangeView={x,z,zoom,framed:revision===townFrame?.revision};
   frameRange();
  }
  hud();
 };
 function select(id,index=origin){
  if(id==='chief'&&game.state.founded||id==='hub'&&!game.state.founded)return;
  restoreRange();
  // 将院落移到面板和舆图之间。若玩家自行移动过镜头，则保留玩家的视角。
  const v=camp.view;
  if(id==='hub'){
   const site=game.town(index).site;
   townFrame={x:v.x,z:v.z};
   camp.place(site.x-canvas.clientWidth*.065/v.scale,site.z+.34-valley.ground(site.x,site.z)*.86);
   townFrame.revision=v.revision;
  }else if(townFrame){
   if(townFrame.revision===v.revision)camp.place(townFrame.x,townFrame.z);
   townFrame=null;
  }
  selected=id;paving.close();deposits.close();homes.close();water.close();register.close();noticeUntil=0;
  origin=current()?.origin??(id==='chief'?0:index);
  revision=-1;
  canvas.style.cursor=current()?'crosshair':'grab';
  hud();
 }
 function cancelHousing(){
  restoreRange();
  if(townFrame?.preview){
   const {x,z,zoom,framed}=townFrame.preview;
   camp.zoom(zoom/camp.view.zoom);
   camp.place(x,z);
   if(framed)townFrame.revision=camp.view.revision;
   delete townFrame.preview;
  }
  homes.close();noticeUntil=0;hud();
 }
 function viewTown(index=origin){
  camp.home();
  if(index){
   const t=game.town(index);
   camp.place(t.site.x,t.site.z+.8);
  }
 }
 function openTown(index){
  viewTown(index);select('hub',index);
 }
 function locateEntry({key,unit,town,site}){
  if(!playing())return;
  if(unit){select(unit.key);focusUnit()}
  else if(key==='chief'){camp.home();select('chief')}
  else if(town!==undefined)openTown(town);
  else{
   // 查看地标只移动镜头，保留正在规划的路线、施工和队伍选择。
   camp.place(site.x,site.z-.86*valley.ground(site.x,site.z));
  }
  hud();
 }
 function order(kind){
  if(!playing())return;
  const u=current();
  if(selected==='chief'){
   if(kind!=='found')return;
  }else if(!u||orders[kind]?.role!==u.id)return;
  noticeUntil=0;
  if(kind==='road'&&u){
   paving.start(u);
  }else if(kind==='house'&&u){
   homes.start(u.origin,u);
  }else if(kind==='build'&&u){
   deposits.show(u);
  }else if(kind==='canal'){
   if(!game.reason(kind,undefined,u))water.begin(u);
  }else{
   const error=game.issue(kind,undefined,local,u);
   if(!error&&kind==='survey')explore.stop(u,false);
   if(error)inform(error);
  }
  hud();
 }
 function recruit(id){
  if(selected!=='hub'||!playing())return;
  noticeUntil=0;
  const error=game.produce(id,origin);
  if(error)inform(error);
  hud();
 }
 function cycle(id){
  const list=company(id);
  if(!list.length)return;
  const next=list[(list.indexOf(current())+1)%list.length];
  select(next.key);focusUnit();
 }
 cycles.forEach((button,id)=>button.onclick=()=>cycle(id));
 actions.forEach(button=>button.onclick=()=>order(button.dataset.order));
 recruits.forEach((button,i)=>button.onclick=()=>recruit(i));
 $('camp-close').onclick=()=>{
  if(homes.active)cancelHousing();
  else select(water.mode||paving.active||deposits.active?selected:null);
 };
 $('water-stop').onclick=()=>$('camp-stop').click();
 $('camp-undo').onclick=()=>{
  noticeUntil=0;
  if(water.mode==='canal')water.back();else paving.back();
  if(!water.mode&&!paving.active)restoreRange();
  hud();
 };
 $('camp-commit').onclick=()=>{
  noticeUntil=0;
  if(water.mode==='canal')water.issue();else paving.finish();
  if(!water.mode&&!paving.active)restoreRange();
  hud();
 };
 for(const b of root.querySelectorAll('[data-find]'))b.onclick=()=>{noticeUntil=0;deposits.find(b.dataset.find);hud()};
 $('camp-suggest').onclick=()=>{noticeUntil=0;homes.suggest();hud()};
 $('camp-construct').onclick=()=>{
  noticeUntil=0;homes.build();
  if(townFrame&&!homes.active)delete townFrame.preview;
  hud();
 };
 $('camp-build').onclick=()=>{noticeUntil=0;deposits.confirm();hud()};
 $('camp-census').onclick=()=>openTown(origin);
 $('camp-switch').onclick=()=>openTown((origin+1)%(game.state.outposts.length+1));
 $('camp-workers').onclick=()=>cycle(6);
 $('camp-cancel-training').onclick=()=>{game.cancelProduction(origin);inform('已取消，行动点已退回');hud()};
 $('camp-auto').onclick=()=>{
  const u=current();
  if(!playing()||u?.id!==1||u.job)return;
  noticeUntil=0;
  if(!explore.stop(u)){
   const error=explore.start(u);
   if(error)inform(error);
  }
  hud();
 };
 $('camp-stop').onclick=()=>{
  const u=current();
  if(explore.stop(u)){noticeUntil=0;hud();return}
  if(u&&game.stopRoad(u))inform('已停工，保留铺成的路段');
  else if(u&&game.stopCanal(u))inform('已停止疏沟，保留已挖沟段');
  else if(u?.tilling){
   game.stopCultivation(u);local.stop(u);
   water.fields.cancel();inform('已停止开田，保留已完工的田地');
  }else if(u&&!u.job)local.stop(u);
  hud();
 };
 task.onclick=()=>order(current()?.id===1?'survey':'move');
 special.onclick=()=>{
  const u=current();
  if(!u||u.job||!playing())return;
  if(u.id===5){noticeUntil=0;water.begin(u);hud();return}
  if(u.id!==2||u.target)return;
  const error=migration.visit(game,u,local);
  if(error)inform(error);
  hud();
 };
 function focusUnit(){
  const unit=current();
  if(unit)camp.place(unit.x,unit.z-valley.ground(unit.x,unit.z)*.86);
 }
 $('camp-return').onclick=()=>openTown(origin);

 $('camp-home').onclick=camp.home;
 function setChart(local){
  chart.setLocal(local);
  $('camp-local').setAttribute('aria-pressed',String(chart.isLocal));
  $('camp-global').setAttribute('aria-pressed',String(!chart.isLocal));
 }
 $('camp-local').onclick=()=>setChart(true);
 $('camp-global').onclick=()=>setChart(false);
 $('camp-focus').onclick=focusUnit;
 $('camp-in').onclick=()=>camp.zoom(1.25);
 $('camp-out').onclick=()=>camp.zoom(.8);
 $('camp-zoom').onclick=()=>camp.zoom(1/camp.view.zoom);
 mist.onclick=()=>{shrouded=!shrouded;hud()};
 function snapshot(){
  const {x,z,zoom}=camp.view;
  return {version:1,seed:valley.seed,game:game.snapshot(),chart:chart.snapshot(),auto:explore.snapshot(),
   seedlings:growingCrops(game.state),shrouded,origin,camera:{x,z,zoom}};
 }
 // 恢复时不前推离线时间。工地、单位和迷雾都重新关联到同一种子的新实例。
 let used=false;
 function begin(save,retry=false){
  if(used)restart(save?.seed||(retry?valley.seed:newSeed()),true);
  used=true;
  if(!save)return;
  chart.restore(save.chart);
  game.restore(save.game,local);
  restoreCrops(game.state,save.seedlings);
  explore.restore(save.auto);
  origin=save.origin>=0&&save.origin<=game.state.outposts.length?save.origin:0;
  shrouded=save.shrouded;setChart(chart.isLocal);
  camp.zoom(save.camera.zoom/camp.view.zoom);
  camp.place(save.camera.x,save.camera.z);
  hud();
 }
 function restart(seed,entering=false){
  resetUntil=0;resetDrag();
  let next;
  try{next=generateHomeland(seed)}
  catch(error){if(entering)throw error;inform(error.message);return}
  if(!entering)archive?.reset();
  deposits.dispose();paving.close();homes.close();water.close();register.close();
  camp.reset(next);valley=next;
  ({local,chart,fog,game,deposits,paving,homes,water,explore,directory}=setup());
  setChart(true);
  for(const pool of [buttons,labels]){
   for(const el of pool.values())el.remove();
   pool.clear();
  }
  shrouded=true;selected=null;rangeView=null;townFrame=null;origin=0;noticeUntil=0;revision=-1;
  canvas.style.cursor='grab';
  resize();prev=performance.now();
 }
 reset.onclick=()=>{
  if(resetUntil>game.state.time)restart(newSeed());
  else resetUntil=game.state.time+3;
  hud();
 };
 $('camp-seed-open').onclick=()=>{
  seedInput.value=valley.seed;
  seedPanel.showModal();schedule();seedInput.select();
 };
 $('camp-roll').onclick=()=>{seedInput.value=newSeed();seedInput.focus();seedInput.select()};
 $('camp-back').onclick=()=>seedPanel.close();
 seedPanel.onkeydown=e=>e.stopPropagation();
 seedPanel.onclose=schedule;
 seedPanel.querySelector('form').onsubmit=e=>{
  e.preventDefault();
  if(!seedInput.value.trim()){seedInput.select();return}
  seedPanel.close();restart(seedInput.value.trim());
 };
 // 地图上的人物和建筑共用选中键；面板内的按钮保持标准点击操作。
 const mapPart=el=>el===canvas||el?.closest?.('[data-map]');
 function act(action,el,point){
  if(!playing()||!action)return false;
  if(action==='clear'&&selected!==null){
   if(homes.active)cancelHousing();
   else select(water.mode||paving.active||deposits.active?selected:null);
   return true;
  }
  if(water.mode&&point&&mapPart(el)){
   noticeUntil=0;
   if(action==='march'){
    if(water.mode==='canal')water.back();else water.close();
   }else if(action==='select'||action==='tap')water.pick(point);
   if(!water.mode)restoreRange();
   hud();return true;
  }
  if(!mapPart(el))return false;
  if(homes.active&&point){
   if(action==='march')cancelHousing();
   else{noticeUntil=0;homes.pick(point);hud()}
   return true;
  }
  if(paving.active&&current()&&point){
   noticeUntil=0;
   if(action==='march')paving.back();
   else paving.click(point,el);
   hud();return true;
  }
  let item=el.closest('[data-map]');
  if((action==='select'||action==='tap')&&game.state.founded&&!water.mode){
   if(point&&item?.classList.contains('camp-resident')){
    const stack=document.elementsFromPoint(point.x,point.y);
    if(stack[0]===item)item=nearestUnit(item,point,stack);
   }
   const worker=current()?.id===6?current():null;
   const site=deposits.at(el,!item&&worker&&point?camp.unproject(point.x,point.y):null);
   if(site){
    const f=deposits.facility(site),spec=facilities[site.kind];
    const message=!chart.known(site)?'请先派队伍探明这处'+spec.material+'产地':
     f?spec.name+(f.progress===1?' · '+spec.material+' +'+spec.rate+'/分':' · 正在施工'):
     game.rangeError(site,origin);
    if(message){inform(message);hud();return true}
    const idle=worker&&!worker.job?worker:company(6).find(u=>!u.job&&!u.target);
    if(!idle){inform('请先选中一支空闲的劳作队');return true}
    select(idle.key);deposits.show(idle,site);hud();return true;
   }
  }
  if(action==='select'||(action==='tap'&&item)){
   if(!item)select(null);
   else if(!item.disabled){
    const key=item.dataset.map;
    if(key==='hub'||key.startsWith('town-'))select('hub',key==='hub'?0:Number(key.slice(5)));
    else select(key==='chief'?key:Number(key));
    window.xiaSound?.click();
   }
  }else if(action==='march'||action==='tap'){
   const unit=current();
   if(unit){
    if(unit.job||unit.tilling){
     inform(unit.job?'请等待本队完成任务':'请先停止开田');return true;
    }
    deposits.close();
    const {x,z}=camp.unproject(point.x,point.y);
    const error=local.send(unit,x,z,game.state);
    if(error)inform(error);else{explore.stop(unit,false);noticeUntil=0;window.xiaSound?.click()}
    hud();
   }else if(action==='tap')select(null);
  }
  return true;
 }
 root.addEventListener('pointermove',e=>{pointer={x:e.clientX,y:e.clientY}});
 root.addEventListener('pointerleave',()=>{pointer=null});
 root.addEventListener('pointerdown',e=>{
  if(e.target!==reset)resetUntil=0;
  if(!mapPart(e.target))return;
  touch=e.pointerType==='touch'||e.pointerType==='pen';
  pointer={x:e.clientX,y:e.clientY};
 });
 const resetDrag=bindPan(root,camp,playing,act,()=>water.mode==='field'?water.fields:null);
 root.addEventListener('click',e=>{
  if(e.detail===0&&e.target.closest('[data-map]'))act('select',e.target);
 });
 root.oncontextmenu=root.onauxclick=e=>e.preventDefault();
 window.addEventListener('keydown',e=>{
  if(!playing()||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||document.querySelector('dialog[open]'))return;
  const el=pointer&&document.elementFromPoint(pointer.x,pointer.y);
  if(e.repeat)return;
  touch=false;
  const routing=paving.active||water.mode==='canal';
  if(e.code==='Backspace'&&routing){e.preventDefault();$('camp-undo').click();return}
  const change=window.campBindings.match(e.shiftKey&&routing?{code:e.code}:e);
  if(act(change,el,pointer&&{...pointer,shift:e.shiftKey}))e.preventDefault();
  else if(e.code==='KeyX'&&current())$('camp-stop').click();
  else if(/^[1-7]$/.test(e.key))cycle(+e.key-1);
 },true);
 function render(){
  if(!playing())return;
  const now=performance.now();
  if(!config.fps||now-lastFrame>=1000/config.fps-.6){
   const dt=prev?(now-prev)/1000:0;
   prev=lastFrame=now;
   const s=game.state,wasFounded=s.founded,t=localTown(),training=t.production;
   for(const unit of s.units)local.tick(unit,dt);
   const job=current()?.job,births=t.births,adults=t.births-t.children.length;
   const tilling=current()?.tilling;
   const wasShort=s.stores.food.shortage,radius=game.buildRadius(origin);
   game.tick(dt);
   if(!water.mode&&!paving.active&&!homes.active&&!deposits.active){
    const born=t.births-births,grown=t.births-t.children.length-adults;
    const news=[];
    if(born)news.push(born===1&&t.children.length?'新生一名'+sexName(t.children.at(-1).sex)+'孩':born+' 名孩子出生');
    if(grown)news.push(grown+' 人成年，可出队');
    if(news.length)inform(t.name+' · '+news.join('，'),3);
   }
   if(tilling&&!current().tilling&&t.fields[tilling.index]===1){
    inform('本批开垦完成 · '+t.name+' 已有 '+t.fields.filter(p=>p===1).length+' 块田');
   }
   if(job&&!current().job){
    if(job.kind==='canal')inform('沟渠已通水 · 选中农耕者，可在沟旁开田',3);
    if(job.kind==='road')inform('道路完工 · 行军快 50% · 伐木 '+(job.felled||0)+' 棵');
   }
   const expanded=game.buildRadius(origin);
   if(wasFounded&&expanded>radius){
    if(rangeView?.revision===camp.view.revision)frameRange();
    if(!paving.active&&!water.mode&&!homes.active&&!deposits.active){
     const extension=localTown().name+'建设半径 '+radius/worldPerUnit+' → '+expanded/worldPerUnit;
     const spec=job?.kind==='build'&&facilities[job.index.kind];
     const reward=job?.kind==='house'?'居民屋建成 · 人口上限 +'+housing.capacity+' · ':
      spec?spec.name+'建成 · '+spec.material+' +'+spec.rate+'/分 · ':'';
     const timber=reward&&job.felled?'伐木 '+job.felled+' 棵 · ':'';
     inform(reward+timber+extension,3);
    }
   }
   if(!wasFounded&&s.founded){
    if(selected==='chief')select('hub');
    else inform('苇湾建成，点击聚点生产人物');
   }
   if(training&&!t.production&&!water.mode&&!paving.active&&!homes.active&&!deposits.active)inform(
    productionName(training)+'已到任 · '+t.name+'转出一名'+sexName(residents[training.id].sex)+'居民');
   if(wasShort!==s.stores.food.shortage&&!water.mode&&!paving.active&&!homes.active&&!deposits.active){
    inform(wasShort?'口粮恢复供应，符合条件的家庭继续生育':'粮食耗尽，各聚点暂停生育。派农耕者开田增产',5);
   }
   hud();explore.tick();camp.draw(s,selected);
   listen(s,shrouded,dt===0);
  }
  frame=requestAnimationFrame(render);
 }
 function schedule(){
  resetDrag();cancelAnimationFrame(frame);
  prev=lastFrame=0;
  if(playing())frame=requestAnimationFrame(render);
 }
 window.addEventListener('resize',resize);
 document.addEventListener('visibilitychange',schedule);
 // 无论是新局还是读档，都在暂停状态下准备。所有异步回调归属本轮加载。
 async function prepare({signal,progress}){
  progress(10,'绘制伊洛河谷');
  await new Promise(requestAnimationFrame);
  if(signal.aborted)return;
  const draw=()=>camp.draw(game.state,selected);
  let terrain=0,models=0,catalogue=0;
  function report(label){
   if(!signal.aborted)progress(Math.round(10+10*terrain+24*models+50*catalogue),label);
  }
  await Promise.all([
   archive?.ready,
   waitForGround((done,n)=>{terrain=done/n;report('铺设河岸与草木')},signal,root),
   preloadModels({signal,draw,progress:(done,n)=>{
    models=Math.max(models,done/n);report('布置聚落与人物');
   }}),
   preloadCatalogue(signal,(done,n)=>{catalogue=done/n;report('载入河谷模型　'+done+' / '+n)}),
   window.xiaSound?.prepare(signal),
   window.prepareXiaMusic?.(signal)
  ]);
  if(signal.aborted)return;
  progress(96,'绘制河谷近景');
  // 下载过程中窗口尺寸可能变化。按最终镜头补齐新进入视野的模型。
  await new Promise(requestAnimationFrame);
  await preloadModels({signal,draw,progress:()=>{}});
  if(signal.aborted)return;
  hud();
  await new Promise(requestAnimationFrame);
  if(signal.aborted)return;
  draw();
  // 让最后一帧真正完成着色和纹理上传后才放行，等候期间旁白和提示仍能操作。
  const gl=canvas.getContext('webgl2'),fence=gl?.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!fence)throw Error('河谷画面未就绪');
  const deadline=performance.now()+30000;
  try{
   gl.flush();
   while(!signal.aborted){
    const state=gl.clientWaitSync(fence,0,0);
    if(state===gl.ALREADY_SIGNALED||state===gl.CONDITION_SATISFIED)break;
    if(state===gl.WAIT_FAILED||gl.isContextLost()||performance.now()>deadline)throw Error('河谷画面未就绪');
    await new Promise(requestAnimationFrame);
   }
  }finally{gl.deleteSync(fence)}
 }
 let staged=false,preview=false;
 return {
  start(settings,loading){
   config=settings;active=true;suspended=staged=true;preview=loading.source==='direct'&&new URLSearchParams(location.search).get('view')==='atlas';
   schedule();
   try{
    if(!used)resize();
    begin(archive?.pending,loading.retry);
    resize();
   }catch(error){
    if(archive?.pending)error.archive=true;
    throw error;
   }
   return prepare(loading);
  },
  rollback(backup){
   staged=false;suspended=true;preview=false;
   begin(backup);resize();schedule();
  },
  suspend(flag){
   if(!flag&&staged){
    staged=false;
    archive?.start(snapshot);
    if(preview)atlas.open(true);
   }
   suspended=flag;schedule();
  },
  leave(){archive?.leave();active=staged=false;resetUntil=0;schedule();camp.release()},
  configure(settings){config=settings;resize()}
 };
}

let session;
window.startHomeland=(settings,loading)=>{
 session??=play(document.getElementById('homeland'));
 return session.start(settings,loading);
};
window.rollbackHomeland=()=>session.rollback(archive.cancel());
window.suspendHomeland=flag=>session?.suspend(flag);
window.leaveHomeland=()=>{
 if(session)session.leave();
 else archive?.cancel();
};
window.applyHomelandSettings=settings=>session?.configure(settings);
