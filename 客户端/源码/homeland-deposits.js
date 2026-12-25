// 产地保留地图生成时的对象身份。营地入口与工人、路网使用同一落点。
export const facilities={
 wood:{name:'伐木场',material:'木材',seconds:5,rate:18},
 stone:{name:'采石厂',material:'石料',seconds:6,rate:12}
};
export const entrance=site=>({x:site.x,z:site.z+.85});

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
 let worker=null,selected=null,search=null,following=-1;
 let mist=true;
 const visible=site=>!mist||chart.known(site);
 const facility=site=>state.facilities.find(f=>f.site===site);
 const idle=site=>!facility(site);
 const nearest=(list,unit)=>list.reduce((best,p)=>!best||distance(unit,p)<distance(unit,best)?p:best,null);
 function focus(site){
  const v=camp.view;
  camp.zoom(1/v.zoom);
  camp.place(site.x,site.z-.86*land.ground(site.x,site.z)+.45);
 }
 function show(u,site=null){
  worker=u;selected=site;search=null;
  if(site)focus(site);
 }
 function close(){
  worker=selected=search=null;
  panel.hidden=true;
 }
 function find(kind){
  if(!worker||worker.job)return;
  const free=deposits.filter(site=>site.kind===kind&&idle(site));
  const local=nearest(free.filter(visible),worker);
  const site=local||nearest(free,worker);
  if(!site)return;
  if(local){
   selected=local;search=null;focus(local);
   return;
  }
  // 没有探明的产地时，先由本队去寻找。探索不会扣除建场点数。
  const gate=entrance(site);
  const error=march.send(worker,gate.x,gate.z,state);
  if(error){inform(error);return}
  selected=null;search=site;following=camp.view.revision;
 }
 function update(shrouded){
  mist=shrouded;
  if(search){
   if(worker.target&&following===camp.view.revision){
    camp.place(worker.x,worker.z-.86*land.ground(worker.x,worker.z));
    following=camp.view.revision;
   }
   if(!worker.target){
    if(visible(search)){selected=search;focus(search)}
    else inform('未能抵达产地，请重新寻访');
    search=null;
   }
  }
  if(selected&&!visible(selected))selected=null;
  panel.hidden=!worker;
  if(worker){
   for(const el of choices){
    const kind=el.dataset.find;
    const free=deposits.filter(site=>site.kind===kind&&idle(site));
    const known=free.filter(visible).length;
    const label=!free.length?'均已开发':known?'定位产地 · '+known:'寻找'+facilities[kind].material;
    el.disabled=!free.length||!!search;
    el.setAttribute('aria-pressed',String((selected||search)?.kind===kind));
    text(el.querySelector('small'),search?.kind===kind?'寻访中…':label);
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
   if(Math.abs(site.x-v.x)>v.w/2+1.5||Math.abs(site.z-v.z)>v.h/2+5||!visible(site)){
    if(el)el.hidden=true;
    continue;
   }
   if(!el){
    el=document.createElement('button');el.type='button';el.className='camp-deposit';
    el.dataset.map='deposit-'+index;el.dataset.deposit=site.kind;
    el.innerHTML='<span></span><i></i>';root.append(el);markers.set(site,el);
   }
   const f=facility(site),r=facilities[site.kind],busy=f&&f.progress<1;
   const label=f?busy?r.name+' '+Math.floor(f.progress*100)+'%':r.name+' +'+r.rate:r.material;
   const p=camp.screen(site,f?1.36:.83);
   el.hidden=false;
   el.style.left=p.x+'px';el.style.top=p.y+'px';
   el.style.setProperty('--progress',(busy?f.progress*100:0)+'%');
   el.classList.toggle('finished',!!f&&!busy);
   el.setAttribute('aria-pressed',String(site===selected));
   text(el.firstChild,label);
   el.title=f?busy?'劳作队正在施工':r.name+' · '+r.material+' +'+r.rate+'/分':r.material+'产地 · 可建'+r.name;
  }
 }
 function at(el,point){
  const key=el?.closest?.('[data-deposit]')?.dataset.map;
  if(key)return deposits[+key.slice(8)];
  if(!point)return;
  const site=nearest(deposits.filter(visible),point);
  if(site&&distance(site,point)<(facility(site)?1.24:.86))return site;
 }
 function describe(){
  if(search)return '寻找'+facilities[search.kind].material+'产地 · 抵达后可建场';
  if(!selected)return '点击木材或石料产地，也可以派本队寻找';
  const f=facility(selected),r=facilities[selected.kind];
  if(f)return f.progress===1?r.name+' · '+r.material+' +'+r.rate+'/分，自动入库':r.name+' · 正在施工';
  return r.name+' · 抵达后施工约 '+Math.ceil(r.seconds/(1+game.bonus(worker.origin)/100))+' 秒 · 每处限建一座';
 }
 function confirm(){
  if(!selected||!worker||!visible(selected))return;
  const error=game.issue('build',selected,march,worker);
  if(error)inform(error);else close();
 }
 return {show,close,at,find,confirm,update,describe,facility,
  get active(){return !!worker},
  get gates(){return deposits.filter(visible).map(entrance)},
  dispose(){close();for(const el of markers.values())el.remove()}
 };
}
