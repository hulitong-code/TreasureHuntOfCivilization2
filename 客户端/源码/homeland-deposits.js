import {buildingScale,facilityDoor,facilityRadius} from './homeland-dimensions.js';
// 产地保留地图生成时的对象身份。营地入口与工人、路网使用同一落点。
export const facilities={
 wood:{name:'伐木场',material:'木材',seconds:5,rate:18},
 stone:{name:'采石厂',material:'石料',seconds:6,rate:12}
};
export const entrance=site=>({x:site.x,z:site.z+facilityDoor});

export const facilityPanel=`
 <div id="camp-industry" hidden>
  ${Object.entries(facilities).map(([kind,r])=>`
   <button data-find="${kind}">
    <strong>${r.name}</strong><span>${r.material} +${r.rate}/分</span><small></small>
   </button>`).join('')}
  <button id="camp-build" hidden></button>
 </div>`;

const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function text(el,content){if(el.textContent!==content)el.textContent=content}

export function bindDeposits(root,camp,land,game,chart,march,inform){
 const state=game.state;
 const panel=root.querySelector('#camp-industry'),build=root.querySelector('#camp-build');
 const choices=[...panel.querySelectorAll('[data-find]')],markers=new Map();
 const deposits=land.features.filter(site=>Object.hasOwn(facilities,site.kind));
 let worker=null,selected=null;
 const facility=site=>state.facilities.find(f=>f.site===site);
 // 已有的场址属于玩家，读档重建探索层时也不能退回「未探明」。
 const discovered=site=>!!facility(site)||chart.known(site);
 const nearest=(list,unit)=>list.reduce((best,p)=>!best||distance(unit,p)<distance(unit,best)?p:best,null);
 function focus(site){
  const v=camp.view;
  camp.zoom(1/v.zoom);
  camp.place(site.x,site.z-.86*land.ground(site.x,site.z)+.45);
 }
 function show(u,site=null){
  if(site&&!discovered(site))return;
  worker=u;selected=site;
  if(site)focus(site);
 }
 function close(){
  worker=selected=null;
  panel.hidden=true;
 }
 function find(kind){
  if(!worker||worker.job)return;
  const site=nearest(game.buildSites(kind,worker.origin),worker);
  if(!site){inform(game.depositHint(kind,worker.origin));return}
  selected=site;focus(site);
 }
 function update(shrouded,origin){
  if(selected&&!discovered(selected))selected=null;
  panel.hidden=!worker;
  if(worker){
   for(const el of choices){
    const kind=el.dataset.find;
    const count=game.buildSites(kind,worker.origin).length;
    el.disabled=!count;
    el.setAttribute('aria-pressed',String(selected?.kind===kind));
    text(el.querySelector('small'),count?'定位产地 · '+count:game.depositHint(kind,worker.origin));
   }
   build.hidden=!selected;
   if(selected){
    const f=facility(selected),r=facilities[selected.kind];
    const reason=game.reason('build',selected,worker);
    build.disabled=!!reason;
    text(build,f?f.progress===1?'已投产':'正在施工':'建造'+r.name+' · '+game.cost('build')+' 点');
    build.title=reason||'抵达后施工，完工自动入库';
   }
  }
  const v=camp.view;
  if(!state.founded)return;
  for(const [index,site] of deposits.entries()){
   let el=markers.get(site);
   if(Math.abs(site.x-v.x)>v.w/2+1.5||Math.abs(site.z-v.z)>v.h/2+5||shrouded&&!discovered(site)){
    if(el)el.hidden=true;
    continue;
   }
   if(!el){
    el=document.createElement('button');el.type='button';el.className='camp-deposit';
    el.dataset.map='deposit-'+index;el.dataset.deposit=site.kind;
    el.innerHTML='<span></span><i></i>';root.append(el);markers.set(site,el);
   }
   const f=facility(site),r=facilities[site.kind],busy=f&&f.progress<1;
   const known=!!f||chart.known(site),outside=known&&!f&&!game.inBuildRange(site,origin);
   const label=!known?r.material+' · 未探明':outside?r.material+' · 圈外':f?busy?r.name+' '+Math.floor(f.progress*100)+'%':r.name+' +'+r.rate:r.material;
   const p=camp.screen(site,f?1.36*buildingScale:.83);
   el.hidden=false;
   el.style.left=p.x+'px';el.style.top=p.y+'px';
   el.style.setProperty('--progress',(busy?f.progress*100:0)+'%');
   el.classList.toggle('finished',!!f&&!busy);
   el.setAttribute('aria-pressed',String(site===selected));
   text(el.firstChild,label);
   el.title=!known?'派队伍到附近探索后才能建场':outside?'超出'+game.town(origin).name+'建设范围，先在圈内建造':f?busy?'劳作队正在施工':r.name+' · '+r.material+' +'+r.rate+'/分':r.material+'产地 · 可建'+r.name;
  }
 }
 function at(el,point){
  const key=el?.closest?.('[data-deposit]')?.dataset.map;
  if(key)return deposits[+key.slice(8)];
  if(!point)return;
  const site=nearest(deposits.filter(discovered),point);
  if(site&&distance(site,point)<(facility(site)?facilityRadius:.86))return site;
 }
 function describe(){
  if(!selected)return '先派队伍探索，再选择已探明的木材或石料产地';
  const f=facility(selected),r=facilities[selected.kind];
  if(f)return f.progress===1?r.name+' · '+r.material+' +'+r.rate+'/分，自动入库':r.name+' · 正在施工';
  if(!game.inBuildRange(selected,worker.origin))return game.reason('build',selected,worker);
  return r.name+' · 抵达后施工约 '+Math.ceil(r.seconds/(1+game.bonus(worker.origin)/100))+' 秒 · 每处限建一座';
 }
 function confirm(){
  if(!selected||!worker||!chart.known(selected))return;
  const error=game.issue('build',selected,march,worker);
  if(error)inform(error);else close();
 }
 return {show,close,at,find,confirm,update,describe,facility,
  get active(){return !!worker},
  get gates(){return deposits.filter(discovered).map(entrance)},
  dispose(){close();for(const el of markers.values())el.remove()}
 };
}
