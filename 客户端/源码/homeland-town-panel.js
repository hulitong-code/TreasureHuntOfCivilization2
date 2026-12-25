import {readyCrew} from './homeland-dispatch.js';
import {housing,residents} from './homeland-towns.js';
import {facilities} from './homeland-deposits.js';
import {adultRation,childRation,townYield} from './homeland-stores.js';

const write=(el,value)=>{if(el.textContent!==String(value))el.textContent=value};
const signed=n=>n>0?'+'+n:String(n);
const glyphs={
 people:'M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M5 21v-2q0-6 7-6t7 6v2zM2 9a3 3 0 0 1 4-3M2 19q0-5 4-6M22 9a3 3 0 0 0-4-3M22 19q0-5-4-6',
 field:'M2 7l10-4 10 4-10 4zM2 12l10 4 10-4M2 17l10 4 10-4',
 clock:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18M12 7v5l4 2',
 next:'M8 4l8 8-8 8',close:'M5 5l14 14M19 5 5 19'
};
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[k]+'"/></svg>';
// 每座建筑采用独立的圆形徽记。图案跟游戏中的茅草顶、木栈和露头配色一致。
function emblem(kind){
 const hut='<path fill="#99613b" d="M12 31h38v18L33 54l-21-6z"/><path fill="#cd9254" d="M12 31h21v22l-21-5z"/><path fill="#472f26" d="M20 51V38h8v14m8-6V36l10-1v9z"/><path fill="#e0ad5d" d="m6 32 15-18 20 2 15 14-22 6z"/><path fill="#926039" d="M21 14 6 32l28 4z"/><path d="M24 17l11 15m-6-14 11 14m-5-13 10 11m-4-11 10 10M19 13l24 2" stroke="#ffe29a" stroke-width="1.6"/>';
 const forest='<path fill="#5a8a68" d="M6 38 17 13l10 25M16 29 28 5l11 24M32 33 44 9l11 24"/><path fill="#9e6537" d="M33 48 51 35l5 8-17 13-24-2-1-9 19-17 8 7z"/><path fill="none" stroke="#ebc382" stroke-width="3" d="m16 45 17-16m-7 18 17-16m-6 17 16-13"/>'+[17,27,37].map(x=>'<circle cx="'+x+'" cy="49" r="5" fill="#e2ab6a"/><circle cx="'+x+'" cy="49" r="2.6" fill="#96552f"/>').join('');
 const stone='<path fill="#75848a" d="m4 40 14-18 12 1 11-10 17 33-20 10-18-4z"/><path fill="#ddd2ad" d="m7 39 11-16h11l-8 13zm26-12 8-13 5 11-6 9zm-13 21 10-14 11 6-7 10z"/><path stroke="#522f24" stroke-width="5" d="m42 49-18-30"/><path stroke="#d8a75f" stroke-width="3" d="m42 49-18-30"/><path fill="#d7c9a0" d="M8 34Q15 11 36 11L25 21z"/>';
 return '<svg viewBox="0 0 64 64" aria-hidden="true" class="town-emblem"><circle cx="32" cy="32" r="30" fill="#24342f" stroke="#caab69" stroke-width="2"/><circle cx="32" cy="32" r="27" fill="#415148" stroke="#8d754b"/><g stroke="#392b21" stroke-linejoin="round" stroke-width="1.2">'+({house:hut,wood:forest,stone})[kind]+'</g></svg>';
}
const builds=[
 ['house','居民屋','人口上限 +'+housing.capacity,'地图选址 · 木材 '+housing.wood+'　石料 '+housing.stone,housing.seconds],
 ...Object.entries(facilities).map(([key,v])=>[key,v.name,v.material+' +'+v.rate+'/分','自动选已探明的'+v.material+'产地',v.seconds])
];
const fold=(key,title,n)=>'<button class="town-fold" data-town-group="'+key+'" aria-expanded="true" aria-controls="town-'+key+'"><span>'+title+'</span><small>'+n+'</small>'+icon('next')+'</button>';
const stats=[['people','人口'],['grain','净粮'],['wood','木材'],['stone','石料'],['field','农田']];
const labels=[
 ['户口',['男性平民','女性平民','孩童','出队人口','随行平民','人口上限','居民屋']],
 ['粮食收支 · 每分钟',['基础与田地产粮','成人口粮','孩童口粮','粮食净变化']],
 ['乡邑营建',['开垦农田','已灌溉','通水沟渠','伐木场','采石厂','劳作效率']]
];
const markup=()=>`
 <header class="town-heading">
  <button id="town-prev" title="上一个聚点" aria-label="上一个聚点">${icon('next')}</button>
  <h2><i></i><b id="town-title"></b><i></i></h2>
  <button id="town-next" title="下一个聚点" aria-label="下一个聚点">${icon('next')}</button>
  <button id="town-dismiss" aria-label="关闭聚点" title="关闭聚点">${icon('close')}</button>
 </header>
 <div id="town-summary">${stats.map(([id,name])=>`<div data-town-stat="${id}"><span>${glyphs[id]?icon(id):''}${name}</span><b></b></div>`).join('')}</div>
 <div class="town-tabs"><button data-town-tab="production" aria-pressed="true">生产</button><button data-town-tab="details" aria-pressed="false">聚点详情</button></div>
 <div id="town-list">
   ${fold('buildings','建筑',builds.length)}
   <div id="town-buildings">${builds.map(([k,name,gain,cost])=>`
    <button class="town-action" data-town-build="${k}">
     ${emblem(k)}<strong>${name}</strong><em>${gain}</em>
     <small>${cost}</small><span>${icon('clock')}<b></b></span>
    </button>`).join('')}</div>
   ${fold('units','单位',residents.length)}<div id="town-units"></div>
 </div>
 <div id="town-details" hidden>${labels.map(([title,items])=>`<section><h3>${title}</h3>${items.map(label=>`<div>${label}<b></b></div>`).join('')}</section>`).join('')}
 <p>本邑产出计入共有仓库。出队居民照常领粮，首支劳作队不占人口名额。</p></div>
 <footer id="town-foot"><div id="town-work"></div></footer>`;

export function bindTownPanel(root,{open,close,build,locate}){
 const panel=document.createElement('aside');
 panel.id='town-panel';panel.hidden=true;panel.setAttribute('aria-labelledby','town-title');
 panel.innerHTML=markup();root.append(panel);
 const $=id=>root.querySelector('#'+id);
 $('town-units').append($('camp-production'));
 $('town-foot').append($('camp-growth'));
 for(const k of ['grain','wood','stone']){
  const el=panel.querySelector('[data-town-stat='+k+']');
  el.title='本聚点每分钟'+(k==='grain'?'粮食净变化':k==='wood'?'木材产出':'石料产出');
  el.firstElementChild.prepend(root.querySelector('[data-resource='+k+'] svg').cloneNode(true));
 }
 const tabs=[...panel.querySelectorAll('[data-town-tab]')],list=$('town-list'),details=$('town-details');
 const rows=[...details.querySelectorAll('b')],figures=[...panel.querySelectorAll('[data-town-stat] b')];
 const actions=[...panel.querySelectorAll('[data-town-build]')];
 const folds=[...panel.querySelectorAll('[data-town-group]')];
 function tab(key){
  for(const b of tabs)b.setAttribute('aria-pressed',String(key===b.dataset.townTab));
  list.hidden=key!=='production';details.hidden=!list.hidden;
 }
 for(const b of tabs)b.onclick=()=>tab(b.dataset.townTab);
 function toggle(button,expanded){
  button.setAttribute('aria-expanded',String(expanded));
  $(button.getAttribute('aria-controls')).hidden=!expanded;
 }
 for(const b of folds)b.onclick=()=>toggle(b,b.getAttribute('aria-expanded')!=='true');
 for(const b of actions)b.onclick=()=>build(b.dataset.townBuild);
 $('town-dismiss').onclick=close;
 $('town-prev').onclick=()=>open(-1);
 $('town-next').onclick=()=>open(1);
 let village=null,last='';
 function show(game,t,active){
  if(!active){
   if(!panel.hidden)panel.hidden=true;
   village=null;return;
  }
  if(t!==village){
   panel.hidden=false;
   if(!village){tab('production');for(const b of folds)toggle(b,true)}
   village=t;last='';list.scrollTop=details.scrollTop=0;
   write($('town-title'),t.name);
  }
  const s=game.state,i=t.index;
  const {men,women}=t.population,children=t.children.length,deployed=game.deployed(i);
  const workers=s.units.filter(u=>u.origin===i&&u.id===6),bonus=game.bonus(i);
  const idle=workers.find(u=>readyCrew(u,i));
  const jobs=workers.filter(u=>['build','house','canal','drain'].includes(u.job?.kind));
  const work=$('town-work');
  while(work.children.length>jobs.length)work.lastElementChild.remove();
  jobs.forEach((u,k)=>{
   let row=work.children[k];
   if(!row){
    row=document.createElement('button');
    row.innerHTML='<span></span><b></b><i></i>';
    row.title='定位施工队';work.append(row);
   }
   if(row.worker!==u){row.worker=u;row.onclick=()=>locate(u)}
   const job=u.job,name=job.kind==='build'?facilities[job.index.kind].name:({house:'居民屋',canal:'新沟',drain:'苇湾旧沟'})[job.kind];
   write(row.firstElementChild,name+' · '+(job.phase==='out'?'前往施工地点':job.phase==='back'?'返程':'施工中'));
   write(row.children[1],Math.ceil(job.remaining)+' 秒　›');
   row.lastElementChild.style.width=(100*job.progress).toFixed(1)+'%';
  });
  const totals=townYield(s,t),cap=game.capacity(i),used=game.used(i);
  const houses=s.houses.filter(h=>h.origin===i&&h.progress===1).length;
  const available=builds.map(([kind])=>{
   if(!idle)return '暂无空闲劳作队';
   if(kind==='house')return game.reason('house',undefined,idle);
   return game.depositHint(kind,i)||game.reason('build',undefined,idle);
  });
  const data=[men,women,children,deployed-game.travelling(i),game.travelling(i),cap,houses,totals.grain,-totals.adults*adultRation,-children*childRation,signed(totals.net),
   totals.fields+' 块',totals.watered+' 块',
   (s.canals.filter(c=>c.origin===i&&c.progress===1).length+Number(i===0&&s.drain===1))+' 条',totals.woodSites,totals.stoneSites,(100+bonus)+'%'];
  const values=[used+'/'+cap,signed(totals.net),signed(totals.wood),signed(totals.stone),totals.fields+' 块'];
  const stamp=[...data,...values,...available,s.outposts.length].join('|');
  if(stamp===last)return;
  last=stamp;
  $('town-prev').disabled=$('town-next').disabled=!s.outposts.length;
  figures.forEach((el,j)=>write(el,values[j]));
  figures[1].classList.toggle('negative',totals.net<0);
  rows.forEach((el,j)=>write(el,data[j]));
  actions.forEach((b,j)=>{
   const [kind,name,,,seconds]=builds[j];
   b.disabled=!!available[j];
   const cost=game.cost(kind==='house'?'house':'build');
   const action=kind==='house'?'在地图上选择平地，确认后派本邑劳作队建屋':'立即派本邑劳作队前往已探明的产地建造'+name;
   b.title=available[j]||action+'，消耗 '+cost+' 点行动点';
   write(b.querySelector('span b'),cost+' 点 · '+Math.ceil(seconds/(1+bonus/100))+' 秒');
   write(b.querySelector('small'),available[j]||builds[j][3]);
   b.setAttribute('aria-label',name+'，'+b.title);
  });
 }
 return {show};
}
