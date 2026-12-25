import {createHomeland,orders} from './homeland-rules.js';
import {createCamp,valley} from './homeland-map.js';

const commands={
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
  <div class="camp-light"></div>
  <header class="camp-head">
   <div class="camp-name"><b>夏</b><h1>河畔奠基</h1></div>
   <div class="camp-ap" aria-label="行动点每秒恢复一点，上限五点">
    <div>行动点 <strong id="camp-points">5 / 5</strong></div>
    <div class="camp-gems" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <small>每秒 +1</small>
   </div>
   <nav>
    <button type="button" id="camp-reset">重开</button>
    <button type="button" data-cmd="pause">菜单</button>
   </nav>
  </header>
  <div class="camp-tally">
   <span>开田 <b id="camp-fields"></b></span><span>迁居 <b id="camp-homes"></b></span>
   <span id="camp-road"></span><span id="camp-ditch"></span>
  </div>
  <span class="camp-place" id="camp-high">高地</span>
  <button id="founder" aria-label="奠基者，安排劳作队" aria-pressed="false">
   <span>奠基者</span><i></i>
  </button>
  ${names.map((n,i)=>`<button class="camp-plot" data-plot="${i}" aria-label="开垦${n}荒地" hidden><span>${n}</span></button>`).join('')}
  <div id="camp-crew" hidden aria-hidden="true"></div>
  <div class="camp-bottom">
    <div class="camp-status">
     <span id="camp-message" role="status"></span>
     <span id="camp-seconds"></span>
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
  </div>`;
 const $=id=>root.querySelector('#'+id);
 const canvas=$('camp-map'),camp=createCamp(canvas);
 const chief=$('founder'),crew=$('camp-crew'),reset=$('camp-reset');
 const gems=[...root.querySelectorAll('.camp-gems i')];
 const actions=[...root.querySelectorAll('[data-order]')],plots=[...root.querySelectorAll('[data-plot]')];
 let game=createHomeland(valley),selected=false,picking=false;
 let active=false,suspended=false,config,frame,prev=0,lastFrame=0,resetUntil=0;
 const playing=()=>active&&!suspended&&!document.hidden;
 function position(el,p){
  el.style.left=p.x+'px';el.style.top=p.y+'px';
 }
 function resize(){
  if(!active)return;
  camp.resize(config);
  const spot=camp.screen(valley.founder);
  position(chief,spot);
  chief.style.setProperty('--scale',spot.scale+'px');
  position($('camp-high'),camp.screen({x:-6.91,z:-1.25},.18));
  plots.forEach((el,i)=>{
   const plot=valley.plots[i];
   position(el,camp.screen(plot));
   el.style.width=plot.w*spot.scale+'px';
   el.style.height=plot.d*spot.scale*.76+'px';
   el.style.setProperty('--angle',(-plot.angle*.76)+'rad');
  });
 }
 function hud(){
  const s=game.state,{job,ap}=s;
  const count=s.fields.filter(n=>n===1).length;
  const done={survey:s.trail===1,drain:s.drain===1,move:s.moved===valley.homes.length,farm:count===plots.length};
  const finished=Object.values(done).every(Boolean)&&!job;
  const data={job:job?.kind||'',ap:Math.floor(ap),fields:count,moved:s.moved,trail:+done.survey,drain:+done.drain};
  for(const [key,value] of Object.entries(data)){
   if(root.dataset[key]!==String(value))root.dataset[key]=value;
  }
  text($('camp-points'),data.ap+' / 5');
  gems.forEach((gem,i)=>gem.style.setProperty('--fill',Math.max(0,Math.min(1,ap-i))*100+'%'));
  text($('camp-fields'),count+' / '+plots.length);
  text($('camp-homes'),s.moved+' / '+valley.homes.length+' 户');
  text($('camp-road'),done.survey?'高地路通':'高地未探');
  text($('camp-ditch'),done.drain?'沟渠已通':'沟渠未开');
  $('camp-high').hidden=done.survey;
  text(reset,resetUntil>s.time?'确认重开':'重开');
  chief.setAttribute('aria-pressed',String(selected));
  $('camp-orders').hidden=!selected;
  $('camp-close').hidden=!selected;
  text($('camp-close'),picking?'取消选地':'收起');
  const phase=job&&({out:'出发',work:job.kind==='move'?'护送':'劳作',back:'返程'})[job.phase];
  const message=job?'劳作队 · '+commands[job.kind][0]+' · '+phase
   :finished?'三户安居，田成水通。河畔奠基已完成'
   :picking?'点选一块荒地开垦 · 消耗 3 点'
   :selected?'劳作队待命 · 仅有一队人手':'点击河边的奠基者，安排劳作队';
  text($('camp-message'),message);
  text($('camp-seconds'),job?Math.ceil(job.remaining)+' 秒':'');
  $('camp-progress').style.width=(job?job.progress*100:0)+'%';
  plots.forEach((el,i)=>el.hidden=!picking||s.fields[i]>0);
  for(const button of actions){
   const kind=button.dataset.order,reason=game.reason(kind);
   button.disabled=!!reason;
   button.title=reason||commands[kind][1];
   button.classList.toggle('camp-current',job?.kind===kind||picking&&kind==='farm');
   const note=done[kind]?'已完成':kind==='move'&&!done.survey?'先勘察高地':commands[kind][1];
   text(button.querySelector('small'),note);
  }
  crew.hidden=!job;
  if(job){
   const p=camp.screen(s.party,.83);
   position(crew,p);
   text(crew,job.kind==='move'&&job.phase==='work'?'护送第'+pieces[job.index]+'户':'劳作队');
  }
 }
 function cancel(){
  if(!selected)return false;
  selected=picking=false;hud();return true;
 }
 function select(){
  selected=true;picking=false;hud();
 }
 function order(kind,index){
  if(!selected||!playing())return;
  if(kind==='farm'&&index===undefined){
   if(!game.reason(kind))picking=!picking;
  }else{
   if(kind==='farm'&&!picking)return;
   if(!game.issue(kind,index)){
    picking=false;
    // 不把点击前渲染上一帧的时间记到刚派出的队伍上。
    prev=performance.now();
   }
  }
  hud();
 }
 actions.forEach(button=>button.onclick=()=>order(button.dataset.order));
 plots.forEach((button,i)=>button.onclick=()=>order('farm',i));
 $('camp-close').onclick=()=>{if(picking){picking=false;hud()}else cancel()};
 reset.onclick=()=>{
  if(resetUntil>game.state.time){
   game=createHomeland(valley);selected=picking=false;resetUntil=0;prev=performance.now();
  }else resetUntil=game.state.time+3;
  hud();
 };
 root.addEventListener('pointerdown',e=>{if(e.target!==reset)resetUntil=0});
 // 地图采用设置中的选中键。指令和地块都是界面按钮，触屏和键盘仍可直接激活。
 chief.onclick=e=>{if(!e.detail||e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)select()};
 root.addEventListener('pointerdown',e=>{
  if(!playing()||!(e.target===canvas||chief.contains(e.target)))return;
  if(e.pointerType==='touch'||e.pointerType==='pen'){
   if(chief.contains(e.target))select();else cancel();
   return;
  }
  const action=window.campBindings.match(e);
  if(e.button!==0||e.ctrlKey)e.preventDefault();
  if(action==='select'&&chief.contains(e.target))select();
  else if(action==='clear'||e.target===canvas&&action==='select')cancel();
 });
 root.oncontextmenu=root.onauxclick=e=>e.preventDefault();
 window.addEventListener('keydown',e=>{
  if(!playing()||e.defaultPrevented||document.querySelector('dialog[open]'))return;
  const action=window.campBindings.match(e);
  if(action==='clear'&&selected){e.preventDefault();cancel()}
  else if(action==='select'&&chief.matches(':hover')){e.preventDefault();select()}
 },true);

 function render(){
  if(!playing())return;
  const now=performance.now();
  if(!config.fps||now-lastFrame>=1000/config.fps-.6){
   if(prev)game.tick((now-prev)/1000);
   prev=lastFrame=now;
   hud();camp.draw(game.state,selected);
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
  start(settings){config=settings;active=true;suspended=false;resize();hud();schedule()},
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
