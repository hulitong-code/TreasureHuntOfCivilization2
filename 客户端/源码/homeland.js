import {createHomeland,orders,residents} from './homeland-rules.js';
import {createCamp,valley,ground} from './homeland-map.js';
import {createLocalMarch} from './homeland-march.js';
import {tones} from './homeland-residents.js';
import {createExploration} from './exploration.js';

const commands={
 found:['建立聚点','解锁人物生产','M2 15Q10 12 16 4q6 8 14 11H2Zm5 2v9m18-9v9M11 26v-7h10v7M4 26h24M2 30h28M16 4V1'],
 survey:['勘察','探明高地小路','M4 27V5m1 1q7-4 13 0t10 0l-4 6 4 6q-5 3-11 0T5 18M1 28h8'],
 farm:['开田','选地开垦','M6 3l17 21M15 12l-6 5-5 9 8 3 4-10 5-2M19 8q1-5 8-5-1 7-8 8zM22 13q4-4 9-1-4 5-9 3'],
 drain:['疏沟','引水入田','M7 4l-4 18M25 4l4 18M16 3v14m-5-5 5 5 5-5M2 24q4-3 8 0t8 0t8 0l4 1M2 29q4-3 8 0t8 0t8 0l4 1'],
 move:['转移住户','每次安置一户','M2 17 13 8l11 9M5 16v12h16V16m-11 12v-8h6v8M17 5h12m-4-4 4 4-4 4']
};
const names=['坡下','河湾','近岸'];
const pieces=['一','二','三'];
const icon=d=>`<svg viewBox="0 0 32 32" aria-hidden="true"><path d="${d}"/></svg>`;
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value};
function play(root){
 root.innerHTML=`
  <canvas id="camp-map" aria-label="渭水河畔，西有高地，东临河流"></canvas>
  <canvas id="camp-clouds" aria-hidden="true"></canvas>
  <canvas id="camp-route" aria-hidden="true"></canvas>
  <div class="camp-light"></div>
  <header class="camp-head">
   <div class="camp-name"><b>夏</b><h1>河畔奠基</h1></div>
   <div class="camp-ap" aria-label="行动点每秒恢复一点，上限五点">
    <div>行动点 <strong id="camp-points">5 / 5</strong></div>
    <div class="camp-gems" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <small>每秒 +1</small>
   </div>
   <nav>
    <button type="button" id="camp-mist" aria-pressed="true" title="显示或隐藏探索迷雾">迷雾</button>
    <button type="button" id="camp-reset">重开</button>
    <button type="button" data-cmd="pause">菜单</button>
   </nav>
  </header>
  <div class="camp-tally">
   <span>开田 <b id="camp-fields"></b></span><span>迁居 <b id="camp-homes"></b></span>
   <span id="camp-road"></span><span id="camp-ditch"></span>
  </div>
  <span class="camp-place" id="camp-high">高地</span>
  <button id="camp-hub" data-map="hub" hidden aria-label="苇湾聚点，生产人物">
   <span><b>苇湾</b><small>聚点</small><i></i></span>
  </button>
  <button id="founder" data-map="chief" aria-label="奠基者，建立聚点或安排劳作队" aria-pressed="false">
   <span>奠基者</span><i></i>
  </button>
  ${residents.map((r,id)=>`<button class="camp-resident" data-map="${id}" aria-label="选中${r.name}" style="--tone:${tones[id]}" hidden>
    <span>${r.name}</span></button>`).join('')}
  ${names.map((n,i)=>`<button class="camp-plot" data-plot="${i}" aria-label="开垦${n}荒地" hidden><span>${n}</span></button>`).join('')}
  <div id="camp-crew" hidden aria-hidden="true"></div>
  <div class="camp-bottom">
    <div class="camp-status">
     <span id="camp-message" role="status"></span>
     <span id="camp-seconds"></span>
     <button id="camp-cancel-training" title="取消生产，退回消耗的行动点，最多回到 5 点" hidden>取消生产</button>
     <button id="camp-close" hidden>收起</button>
     <i id="camp-progress"></i>
    </div>
    <nav id="camp-orders" aria-label="奠基者指令" hidden>
     ${Object.entries(commands).map(([kind,[title,help,path]])=>`
      <button data-order="${kind}">
       ${icon(path)}<strong>${title}</strong><span>${orders[kind].cost} 点</span>
       <small>${help}</small>
      </button>`).join('')}
    </nav>
    <nav id="camp-production" aria-label="苇湾聚点 · 人物生产" hidden>
     ${residents.map((r,id)=>`<button data-recruit="${id}" style="--tone:${tones[id]}">
       <img src="./assets/portraits/${r.file}.webp" alt=""><strong>${r.name}</strong>
       <small>${r.benefit}</small><span></span>
      </button>`).join('')}
    </nav>
    <div id="camp-person" hidden>
      <img alt=""><div><strong></strong><small></small></div>
      <button id="camp-stop">驻足</button><button id="camp-return">回聚点</button>
    </div>
  </div>`;
 const $=id=>root.querySelector('#'+id);
 const canvas=$('camp-map'),camp=createCamp(canvas);
 const chief=$('founder'),hub=$('camp-hub'),crew=$('camp-crew'),reset=$('camp-reset');
 const mist=$('camp-mist'),panel=$('camp-person');
 const local=createLocalMarch(valley,ground);
 const fog=createExploration($('camp-clouds'),camp.screen,valley);
 const routes=$('camp-route').getContext('2d');
 const gems=[...root.querySelectorAll('.camp-gems i')];
 const actions=[...root.querySelectorAll('[data-order]')],plots=[...root.querySelectorAll('[data-plot]')];
 const recruits=[...root.querySelectorAll('[data-recruit]')],figures=[...root.querySelectorAll('.camp-resident')];
 let game=createHomeland(valley),selected=null,picking=false,shrouded=true;
 let active=false,suspended=false,config,frame,prev=0,lastFrame=0,resetUntil=0;
 let notice='',noticeUntil=0,pointer,touch=false;
 const playing=()=>active&&!suspended&&!document.hidden;
 const current=()=>game.state.units.find(unit=>unit.id===selected);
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
  const spot=camp.screen(valley.founder);
  position(chief,spot);
  root.style.setProperty('--scale',spot.scale+'px');
  position(hub,camp.screen(valley.hub,1.27));
  position($('camp-high'),camp.screen({x:-6.91,z:-1.25},.18));
  plots.forEach((el,i)=>{
   const plot=valley.plots[i];
   position(el,camp.screen(plot));
   el.style.width=plot.w*spot.scale+'px';
   el.style.height=plot.d*spot.scale*.76+'px';
   el.style.setProperty('--angle',(-plot.angle*.76)+'rad');
  });
  hud();
 }
 function people(s){
  routes.clearRect(0,0,canvas.clientWidth,canvas.clientHeight);
  for(const [id,button] of figures.entries()){
   const u=s.units.find(p=>p.id===id);
   button.hidden=!u;
   if(!u)continue;
   const p=camp.screen(u),r=Math.max(11,p.scale*.327),color=tones[id];
   position(button,p);button.setAttribute('aria-pressed',String(id===selected));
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
   if(id===selected)arc(r+4,1,1.6,'#fff6cd');
  }
 }
 function menu(s,done){
  const training=s.production,unit=current();
  chief.setAttribute('aria-pressed',String(selected==='chief'));
  hub.hidden=!s.building&&!s.founded;
  hub.disabled=!s.founded;
  hub.setAttribute('aria-pressed',String(selected==='hub'));
  text(hub.querySelector('small'),s.building?'营建中':training?residents[training.id].name+' '+Math.ceil(training.remaining)+'秒':'聚点');
  hub.querySelector('i').style.width=(s.building?s.foundation:training?.progress||0)*100+'%';
  $('camp-orders').hidden=selected!=='chief';
  $('camp-production').hidden=selected!=='hub';
  $('camp-close').hidden=selected===null;
  $('camp-cancel-training').hidden=selected!=='hub'||!training;
  text($('camp-close'),picking?'取消选地':'收起');
  plots.forEach((el,i)=>el.hidden=!picking||s.fields[i]>0);
  if(selected==='chief')for(const button of actions){
   const kind=button.dataset.order,open=kind==='found'&&s.founded;
   const reason=open?'':game.reason(kind);
   button.disabled=!!reason;
   button.title=reason||(open?'进入聚点安排人物生产':commands[kind][1]);
   button.classList.toggle('camp-current',s.job?.kind===kind||picking&&kind==='farm');
   text(button.querySelector('strong'),open?'聚点生产':commands[kind][0]);
   text(button.querySelector('span'),open?'›':game.cost(kind)+' 点');
   const note=open?'进入苇湾':done[kind]?'已完成':kind==='move'&&!done.survey?'先勘察高地':commands[kind][1];
   text(button.querySelector('small'),note);
  }
  if(selected==='hub')for(const [id,b] of recruits.entries()){
   const r=residents[id],ready=game.has(id),making=training?.id===id;
   const reason=game.productionReason(id);
   b.disabled=!ready&&!!reason;
   b.title=ready?'选中'+r.name:reason||'生产'+r.name;
   b.classList.toggle('camp-current',making);
   b.classList.toggle('camp-ready',ready);
   text(b.querySelector('span'),ready?'已到任':making?'生产中 '+Math.ceil(training.remaining)+'秒':game.price(id)+'点 · '+r.seconds+'秒');
  }
  panel.hidden=!unit;
  if(unit){
   const r=residents[unit.id];
   const avatar=panel.querySelector('img');
   if(avatar.dataset.role!==r.file){
    avatar.dataset.role=r.file;avatar.src=recruits[unit.id].querySelector('img').src;
   }
   text(panel.querySelector('strong'),r.name+' · '+(unit.resting?'休整':unit.moving?'行军':'待命'));
   text(panel.querySelector('small'),r.benefit+'　行动力 '+unit.ap.toFixed(1)+' / 5');
   $('camp-stop').disabled=!unit.target;
  }
 }
 function status(s,finished){
  const {job,production}=s;
  let msg='',seconds='',progress=0;
  if(selected==='hub'||(selected===null&&production)){
   if(production){
    msg='生产中 · '+residents[production.id].name;
    seconds=Math.ceil(production.remaining)+' 秒';progress=production.progress;
   }else msg=s.units.length===residents.length?'苇湾 · 全员到任，点选人物':'苇湾 · 选择要生产的人物';
  }else if(current()){
   msg=touch?'轻点空地行军，再点人物切换':window.campBindings.text('march')+'点地行军 · '+window.campBindings.text('clear')+'取消选择';
  }else if(job){
   const phase=({out:'出发',work:job.kind==='move'?'护送':job.kind==='found'?'营建':'劳作',back:'返程'})[job.phase];
   msg='劳作队 · '+commands[job.kind][0]+' · '+phase;
   seconds=Math.ceil(job.remaining)+' 秒';progress=job.progress;
  }else if(picking)msg='点选一块荒地开垦 · 消耗 3 点';
  else if(finished)msg='三户安居，田成水通。河畔奠基已完成';
  else if(selected==='chief')msg=s.founded?'劳作队待命 · 仅有一队人手':'建立聚点后，可生产五种人物';
  else msg=s.founded?'点苇湾生产人物，点奠基者派工':'点击河边的奠基者，建立聚点';
  if(s.time<noticeUntil){msg=notice;seconds=''}
  text($('camp-message'),msg);text($('camp-seconds'),seconds);
  $('camp-progress').style.width=progress*100+'%';
 }
 function hud(){
  const s=game.state,{job,ap}=s;
  const count=s.fields.filter(n=>n===1).length;
  const done={survey:s.trail===1,drain:s.drain===1,move:s.moved===valley.homes.length,farm:count===plots.length};
  const data={job:job?.kind||'',ap:Math.floor(ap),fields:count,moved:s.moved,trail:+done.survey,drain:+done.drain,
   founded:+s.founded,production:s.production?.id??'',units:s.units.length,selected:selected??'',
   marching:s.units.filter(u=>u.target).length,mist:+shrouded};
  for(const [key,value] of Object.entries(data)){
   if(root.dataset[key]!==String(value))root.dataset[key]=value;
  }
  text($('camp-points'),data.ap+' / 5');
  gems.forEach((gem,i)=>gem.style.setProperty('--fill',Math.max(0,Math.min(1,ap-i))*100+'%'));
  text($('camp-fields'),count+' / '+plots.length);
  text($('camp-homes'),s.moved+' / '+valley.homes.length+' 户');
  text($('camp-road'),done.survey?'高地路通':'高地未探');
  text($('camp-ditch'),done.drain?'沟渠已通':'沟渠未开');
  $('camp-high').hidden=done.survey||shrouded;
  mist.setAttribute('aria-pressed',String(shrouded));
  text(reset,resetUntil>s.time?'确认重开':'重开');
  crew.hidden=!job;
  if(job){
   position(crew,camp.screen(s.party,.83));
   text(crew,job.kind==='move'&&job.phase==='work'?'护送第'+pieces[job.index]+'户':'劳作队');
  }
  fog.update(s,shrouded);
  people(s);
  menu(s,done);
  status(s,s.founded&&Object.values(done).every(Boolean)&&!job);
 }
 function select(id){
  selected=id;picking=false;noticeUntil=0;
  canvas.style.cursor=current()?'crosshair':'default';
  hud();
 }
 function order(kind,index){
  if(selected!=='chief'||!playing())return;
  if(kind==='found'&&game.state.founded)return select('hub');
  noticeUntil=0;
  if(kind==='farm'&&index===undefined){
   if(!game.reason(kind))picking=!picking;
  }else{
   if(kind==='farm'&&!picking)return;
   const error=game.issue(kind,index);
   if(error)inform(error);else picking=false;
  }
  hud();
 }
 function recruit(id){
  if(selected!=='hub'||!playing())return;
  if(game.has(id))return select(id);
  noticeUntil=0;
  const error=game.produce(id);
  if(error)inform(error);
  hud();
 }
 actions.forEach(button=>button.onclick=()=>order(button.dataset.order));
 plots.forEach((button,i)=>button.onclick=()=>order('farm',i));
 recruits.forEach((button,i)=>button.onclick=()=>recruit(i));
 $('camp-close').onclick=()=>{if(picking){picking=false;hud()}else select(null)};
 $('camp-cancel-training').onclick=()=>{game.cancelProduction();inform('已取消生产，行动点已退回');hud()};
 $('camp-stop').onclick=()=>{if(current())local.stop(current());hud()};
 $('camp-return').onclick=()=>select('hub');
 mist.onclick=()=>{shrouded=!shrouded;hud()};
 reset.onclick=()=>{
  if(resetUntil>game.state.time){
   game=createHomeland(valley);resetUntil=0;prev=performance.now();shrouded=true;
   select(null);
  }else resetUntil=game.state.time+3;
  hud();
 };
 // 地图上的人物和建筑共用选中键；面板内的按钮保持标准点击操作。
 const mapPart=el=>el===canvas||el?.closest?.('[data-map]');
 function act(action,el,point){
  if(!playing()||!action)return false;
  if(action==='clear'&&selected!==null){select(null);return true}
  if(!mapPart(el))return false;
  const item=el.closest('[data-map]');
  if(action==='select'||(action==='tap'&&item)){
   if(!item)select(null);
   else if(!item.disabled){
    const key=item.dataset.map;
    select(key==='chief'||key==='hub'?key:Number(key));
   }
  }else if(action==='march'||action==='tap'){
   const unit=current();
   if(unit){
    const {x,z}=camp.unproject(point.x,point.y);
    const error=local.send(unit,x,z,game.state);
    if(error)inform(error);else noticeUntil=0;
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
  if(e.button!==0||e.ctrlKey)e.preventDefault();
  act(touch?'tap':window.campBindings.match(e),e.target,pointer);
 });
 root.addEventListener('click',e=>{
  if(e.detail===0&&e.target.closest('[data-map]'))act('select',e.target);
 });
 root.oncontextmenu=root.onauxclick=e=>e.preventDefault();
 window.addEventListener('keydown',e=>{
  if(!playing()||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||document.querySelector('dialog[open]'))return;
  const el=pointer&&document.elementFromPoint(pointer.x,pointer.y);
  if(e.repeat)return;
  touch=false;
  if(act(window.campBindings.match(e),el,pointer))e.preventDefault();
  else if(e.code==='KeyX'&&current())$('camp-stop').click();
  else if(/^[1-5]$/.test(e.key)&&game.has(+e.key-1))select(+e.key-1);
 },true);
 function render(){
  if(!playing())return;
  const now=performance.now();
  if(!config.fps||now-lastFrame>=1000/config.fps-.6){
   const dt=prev?(now-prev)/1000:0;
   prev=lastFrame=now;
   const s=game.state,wasFounded=s.founded,training=s.production;
   for(const unit of s.units)local.tick(unit,dt);
   game.tick(dt);
   if(!wasFounded&&s.founded){
    if(selected==='chief')select('hub');
    else inform('苇湾建成，点击聚点生产人物');
   }
   if(training&&!s.production)inform(residents[training.id].name+'已到任，点选人物可行军');
   hud();camp.draw(s,selected);
  }
  frame=requestAnimationFrame(render);
 }
 function schedule(){
  cancelAnimationFrame(frame);
  prev=lastFrame=0;
  if(playing())frame=requestAnimationFrame(render);
 }
 window.addEventListener('resize',resize);
 document.addEventListener('visibilitychange',schedule);
 return {
  start(settings){config=settings;active=true;suspended=false;resize();schedule()},
  suspend(flag){suspended=flag;schedule()},
  leave(){active=false;resetUntil=0;schedule();camp.release()},
  configure(settings){config=settings;resize()}
 };
}

let session;
window.startHomeland=settings=>{
 session??=play(document.getElementById('homeland'));
 session.start(settings);
};
window.suspendHomeland=flag=>session?.suspend(flag);
window.leaveHomeland=()=>session?.leave();
window.applyHomelandSettings=settings=>session?.configure(settings);
