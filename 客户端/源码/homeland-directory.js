import {coordinates} from './valley-size.js';
import {residents,housing} from './homeland-towns.js';
import {facilities} from './homeland-deposits.js';

export const directoryPanel=`
 <aside id="camp-directory" aria-label="河谷一览">
  <nav>
   <button data-list="units" aria-pressed="true">队伍 <b></b></button>
   <button data-list="sites" aria-pressed="false">地标 <b></b></button>
   <button id="camp-fold" aria-expanded="true" aria-label="收起列表">⌃</button>
  </nav>
  <div id="camp-entries"></div>
 </aside>`;

const jobs={road:'铺路',house:'建屋',survey:'勘察',move:'迁居',farm:'开田',drain:'疏沟',canal:'开沟',build:'建场'};
const short={village:'村',tribe:'寨',wood:'木',stone:'石',grain:'田',clay:'土',copper:'铜',jade:'玉'};
const descriptions={village:'村落 · 可设聚点',grain:'粮食产地',clay:'黏土产地',copper:'铜矿产地',jade:'玉石产地'};
function text(el,s){if(el.textContent!==s)el.textContent=s}

// 列表位置以河谷西北角为原点，显示整坐标，地图移动仍然使用连续坐标。
export function bindDirectory(root,game,land,chart,locate){
 const pane=root.querySelector('#camp-directory'),list=pane.querySelector('#camp-entries');
 const [army,places]=pane.querySelectorAll('[data-list]'),fold=pane.querySelector('#camp-fold');
 const {state}=game;
 const coords=p=>coordinates(land.bounds,p).join('，');
 const pins=land.features.map((site,i)=>({site,key:'feature-'+i}));
 const rows=new Map();
 const offsets={units:0,sites:0};
 let category='units',closed=false,stamp='',sites=[],last;
 list.replaceChildren();
 function open(value){
  closed=!value;list.hidden=closed;fold.textContent=closed?'⌄':'⌃';
  fold.setAttribute('aria-expanded',String(value));
  fold.setAttribute('aria-label',closed?'展开列表':'收起列表');
 }
 function tab(kind){
  if(!closed)offsets[category]=list.scrollTop;
  category=kind;open(true);
  army.setAttribute('aria-pressed',String(kind==='units'));
  places.setAttribute('aria-pressed',String(kind==='sites'));
  if(last)update(...last);
  list.scrollTop=offsets[kind];
 }
 tab('units');
 army.onclick=()=>tab('units');places.onclick=()=>tab('sites');
 fold.onclick=()=>{
  if(closed)tab(category);
  else{offsets[category]=list.scrollTop;open(false)}
 };
 function getSites(){
  const result=[],owned=new Set();
  if(state.founded)for(const town of [state,...state.outposts]){
   result.push({key:'town-'+town.index,site:town.site,badge:'邑',name:town.name,sub:'聚点　'+game.used(town.index)+' / '+game.capacity(town.index),town:town.index});
   owned.add(town.site);
  }
  for(const [i,f] of state.facilities.entries()){
   owned.add(f.site);
   const type=facilities[f.site.kind],ready=f.progress===1;
   result.push({key:'yard-'+i,site:f.site,badge:short[f.site.kind],name:type.name,
    sub:ready?type.material+' +'+type.rate+'/分':'施工中',yard:true});
  }
  for(const [i,h] of state.houses.entries()){
   result.push({key:'house-'+i,site:h.site,badge:'屋',name:'居民屋',sub:game.town(h.origin).name+(h.progress===1?'　上限 +'+housing.capacity:'　施工中')});
  }
  for(const pin of pins){
   const p=pin.site;
   if(owned.has(p)||!chart.known(p))continue;
   const sub=p.kind==='tribe'?(p.faction==='hostile'?'敌对部落':'中立部落'):
    facilities[p.kind]?'可建'+facilities[p.kind].name:descriptions[p.kind];
   result.push({...pin,badge:short[p.kind],name:p.name,sub});
  }
  return result;
 }
 function update(selected,origin,discovered){
  last=[selected,origin,discovered];
  // 仅展示实地发现的地标，临时关闭迷雾不会将未知地点加入名册。
  const workers=state.founded?state.units.length:1;
  const key=[discovered,state.founded,state.outposts.length,state.houses.length,state.facilities.length,
   state.houses.filter(p=>p.progress===1).length,state.facilities.filter(p=>p.progress===1).length,
   state.stores.ledger.influence,state.stores.ledger.craft,state.births,...state.outposts.map(t=>game.used(t.index)),game.used(),state.moved,state.drain===1].join('/');
  if(stamp!==key){sites=getSites();stamp=key}
  text(army.firstElementChild,String(workers));text(places.firstElementChild,String(sites.length));
  if(closed)return;
  const seen=new Set();
  function row(entry,portrait,badge,title,sub,active,bar){
   const {key,site}=entry;
   seen.add(key);
   let button=rows.get(key);
   if(!button){
    button=document.createElement('button');
    button.type='button';button.dataset.locate=key;
    button.innerHTML='<i></i><strong></strong><small></small><em></em><span></span>';
    if(portrait){
     const image=document.createElement('img');
     image.src='./assets/'+portrait+'.webp';image.alt='';
     button.firstChild.append(image);
    }else text(button.firstChild,badge);
    button.onclick=()=>locate(entry);
    rows.set(key,button);list.append(button);
   }
   const [,name,info,pos,meter]=button.children;
   text(name,title);text(info,sub);text(pos,'('+coords(site)+')');
   if(button.getAttribute('aria-pressed')!==String(active))button.setAttribute('aria-pressed',String(active));
   if(bar!==undefined){
    const width=Math.round(bar*100)+'%';
    if(meter.style.width!==width)meter.style.width=width;
   }
  }
  if(category==='units'){
   if(!state.founded){
    row({key:'chief',site:land.founder},'xia/yu','','奠基者',state.building?'奠基中':'河畔待命',selected==='chief',state.ap/5);
   }
   for(const u of state.units){
    const r=residents[u.id],n=1+Math.floor(u.key/1000);
    const phase=u.job?jobs[u.job.kind]:u.autoExplore?(u.resting?'探路休整':'自动探路'):u.target?(u.resting?'休整':'行军'):u.tilling?'开田':'待命';
    const detail=phase+' · '+(u.passengers?'随行 '+(u.passengers.men+u.passengers.women)+' 人':game.town(u.origin).name)+'　'+u.ap.toFixed(1)+'/5';
    row({key:'unit-'+u.key,unit:u,site:u},'portraits/'+r.file,'',r.name+(n===1?'':' '+n),
     detail,selected===u.key,u.ap/5);
   }
  }else{
   for(const f of sites)row(f,null,f.badge,f.name,f.sub,selected==='hub'&&f.town===origin);
  }
  for(const [id,el] of rows)if(!seen.has(id)){rows.delete(id);el.remove()}
  if(!seen.size&&!list.firstChild){
   const item=document.createElement('p');text(item,'探索河谷后记录地标');list.append(item);
  }else if(seen.size&&list.firstChild?.tagName==='P')list.firstChild.remove();
 }
 return {update};
}
