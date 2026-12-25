import {adultAge,ageSeconds,birthSeconds,childAge} from './homeland-family.js';
import {adultRation,childRation} from './homeland-stores.js';

export const familyButton=`
 <button id="camp-family" aria-expanded="false" aria-controls="camp-roster">
  <b></b><small id="camp-family-next"></small>
 </button>`;
export const registerPanel=`
 <aside id="camp-roster" aria-label="聚点户籍" hidden>
  <div class="camp-book-head"><strong></strong><button id="camp-book-close" aria-label="合上户籍">×</button></div>
  <div class="camp-book-count"></div>
  <p class="camp-pair"></p><div class="camp-birth"><i></i></div>
  <canvas id="camp-infant" aria-label="婴儿与柳编摇篮近景" width="628" height="404" hidden></canvas>
  <div id="camp-children-list"></div>
  <p class="camp-book-rule">每名成人每分钟耗粮 ${adultRation} 份，孩童只需 ${childRation} 份。缺粮暂停生育，补足后继续计时。每栋新建居民屋增加 5 个名额，可住一对成年平民。有空位时每 ${birthSeconds} 秒生育一人，男孩、女孩各 50%。每 ${ageSeconds} 秒长一岁，${adultAge} 岁成年后可出队。</p>
 </aside>`;
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value};
export function bindRegister(root,camp){
 const $=id=>root.querySelector('#'+id);
 const toggle=$('camp-family'),panel=$('camp-roster'),list=$('camp-children-list');
 const title=panel.querySelector('strong'),counts=panel.querySelector('.camp-book-count');
 const pair=panel.querySelector('.camp-pair'),progress=panel.querySelector('.camp-birth i');
 const infant=$('camp-infant');
 let town=null,inspected=null;
 function open(value){
  panel.hidden=!value;toggle.setAttribute('aria-expanded',String(value));
  if(!value){list.replaceChildren();town=null;inspected=null;infant.hidden=true}
 }
 toggle.onclick=()=>open(panel.hidden);
 $('camp-book-close').onclick=()=>open(false);
 function show(game,t){
  const n=t.children.length,{men,women}=t.population;
  const {houses,pairs,free,remaining}=game.family(t.index);
  const {shortage}=game.state.stores.food;
  const next=shortage?'缺粮停育':!houses.length?'建屋后可成家':!free?'人口已满':
   !pairs?'缺成年平民':'距出生 '+Math.ceil(remaining)+' 秒';
  toggle.classList.toggle('shortage',shortage);
  panel.classList.toggle('shortage',shortage);
  text(toggle.firstElementChild,'户籍 · 孩童 '+n);
  text($('camp-family-next'),next);
  if(panel.hidden)return;
  if(t!==town){list.replaceChildren();town=t}
  text(title,t.name+' · 户籍');
  text(counts,'在村成人　男 '+men+'　女 '+women+'　　孩童 '+n);
  text(pair,'居民屋 '+houses.length+'　成家 '+pairs+' 对　'+next);
  progress.style.width=(Number.isFinite(remaining)?100*(1-remaining/birthSeconds):0)+'%';
  const time=game.state.time;
  infant.hidden=!(inspected&&t.children.includes(inspected)&&childAge(inspected,time)<2);
  // 出生按时间入册。点击条目可在保持户籍打开的同时查看这名孩子的住所。
  while(list.firstChild&&list.firstChild.dataset.child!==String(t.children[0]?.id))list.firstChild.remove();
  for(const [i,c] of t.children.entries()){
   let row=list.children[i];
   if(!row){
    row=document.createElement('button');row.dataset.child=c.id;
    row.innerHTML='<b></b><span></span><small></small><i></i>';
    row.title='定位居民屋';
    row.onclick=()=>{
     inspected=c;
     const site=c.house.site;
     camp.zoom(2.1/camp.view.zoom);camp.place(site.x,site.z+.36);
    };
    list.append(row);
   }
   const [name,age,stage,meter]=row.children;
   const years=childAge(c,time),ratio=(time-c.born)/(ageSeconds*adultAge);
   const sex=c.sex==='men'?'男孩':'女孩';
   text(name,sex+' · '+c.id);
   text(age,years+' 岁');
   text(stage,(years<2?'婴儿':years<12?'儿童':'少年')+'　'+Math.ceil((1-ratio)*ageSeconds*adultAge)+' 秒后成年　›');
   meter.style.width=(ratio*100).toFixed(1)+'%';
  }
 }
 return {show,close:()=>open(false)};
}
