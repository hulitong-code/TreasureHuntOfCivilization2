import {adultRation,childRation} from './homeland-stores.js';

// 顶栏的物资从左到右与仓储记录对应。图标采用本作的铜金、青石和谷穗色。
const materials=[
 ['wood','木材','聚点、劳作队和伐木场增加木材产出',`<g transform="rotate(-27 16 16)">
   <path fill="#b37c47" d="M5 10h21v10H5z"/><path fill="#f4c17b" d="M5 10h21v3H5z"/>
   <ellipse cx="26" cy="15" rx="4" ry="5" fill="#e0a65c"/><ellipse cx="26" cy="15" rx="2" ry="3" fill="#815431"/>
   <path d="M3 17h19v10H3z" fill="#a46a35"/><path fill="#e7ab62" d="M3 17h19v3H3z"/>
   <path d="M4 23h8m1 0h5M5 15h11" stroke="#6a4029"/><path stroke="#f9da9e" stroke-width="2" d="M8 10v7l-1 1v9"/>
   <ellipse cx="22" cy="22" rx="4" ry="5" fill="#ffda94"/><ellipse cx="22" cy="22" rx="2" ry="3" fill="#995c35"/>
  </g>`],
 ['stone','石料','聚点、治水工匠和采石厂增加石料产出',`<path fill="#8d7e66" d="M3 17 8 8l11-3 5 5 6 12-4 4-16 1-8-4z"/>
   <path fill="#f1dfbd" d="m3 17 5-9 11-3 5 5-10 5zM14 23l5-6 7-2 4 7-9 1z"/>
   <path fill="#b4a68e" d="m3 17 11-2-4 12-8-4zm11 6h7l-3 4h-8z"/>
   <path fill="#6f6655" d="m14 15 10-5 2 5-7 2-9 10z"/>`],
 ['grain','粮食','开田产粮，通水沟旁的农田每分钟多产 6 粮。',`<g transform="rotate(25 16 16)">
   <path d="M16 6v24M16 27Q3 24 3 14M16 28q10-3 12-14" fill="none" stroke="#d2b565" stroke-width="2"/>
   <path fill="#ffda82" d="M16 1q-5 5 0 9 5-4 0-9M8 6q-1 7 7 8 0-6-7-8m0 6q-1 7 7 8 0-6-7-8m0 6q0 6 7 7 0-5-7-7"/>
   <path fill="#e7a742" d="M24 6q1 7-7 8 0-6 7-8m0 6q1 7-7 8 0-6 7-8m0 6q0 6-7 7 0-5 7-7"/>
  </g>`]
];
const treasury=[
 ['shell','🐚 海贝','开局 10 枚，每秒自动获得 0 枚，储存无上限'],
 ['craft','技艺','开田、铺路、疏沟和治水工匠到任提高技艺'],
 ['rites','礼乐','建立聚点和安置迁居住户提高礼乐'],
 ['influence','名声','聚点数量、累计入籍人数和勘察迁居新址提高名声']
];
const grainDetail=hint=>`
 <section id="camp-grain-detail" role="tooltip">
  <strong>各聚点粮食收支</strong><span>每分钟</span>
  <span>聚点与田地</span><span id="camp-grain-yield"></span>
  <span>成人 <span id="camp-grain-adult-count"></span> 人 × ${adultRation}</span><span id="camp-grain-adults"></span>
  <span>孩童 <span id="camp-grain-child-count"></span> 人 × ${childRation}</span><span id="camp-grain-children"></span>
  <strong>净变化</strong><strong id="camp-grain-net"></strong>
  <p>出队人口也耗粮。${hint}</p>
 </section>`;
const signed=n=>n>0?'+'+n:String(n);
export const resourceBar=`
  <div id="camp-treasury" role="group" aria-label="府库与发展">
   ${treasury.map(([id,label,hint])=>`<span data-value="${id}" title="${hint}">${label} <b>0</b></span>`).join('')}
  </div>
  <div id="camp-resources" role="group" aria-label="各聚点共有物资，每分钟净变化与库存上限">
   ${materials.map(([id,label,hint,art])=>`<div data-resource="${id}" ${id==='grain'?
    'tabindex="0" role="group" aria-label="粮食" aria-describedby="camp-grain-detail"':
    `title="${hint}。上行是每分钟产出，下行是库存与上限"`}>
    <div><svg viewBox="0 0 32 32" aria-hidden="true">${art}</svg>${label} <em></em></div>
    <div><b></b><small></small>${id==='grain'?'<span id="camp-grain-alert" role="status" hidden>缺粮停育</span>':''}</div>
    ${id==='grain'?grainDetail(hint):''}
   </div>`).join('')}
  </div>`;

export function bindResourceBar(root){
 const materials=[...root.querySelectorAll('[data-resource]')].map(el=>({
  id:el.dataset.resource,el,rate:el.querySelector('em'),amount:el.querySelector('b'),capacity:el.querySelector('small')
 }));
 const scores=[...root.querySelectorAll('[data-value]')].map(el=>[el.dataset.value,el.querySelector('b')]);
 const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
 const grain=id=>root.querySelector('#camp-grain-'+id);
 const alert=grain('alert'),output=grain('yield'),net=grain('net');
 const adults=grain('adult-count'),children=grain('child-count'),adultCost=grain('adults'),childCost=grain('children');
 return ({stock,rates,limit,ledger,food})=>{
  for(const [id,el] of scores)set(el,String(ledger[id])+(id==='shell'?' 枚':''));
  set(output,signed(rates.grain));set(net,signed(food.net));
  set(adults,String(food.adults));set(adultCost,signed(-food.adults*adultRation));
  set(children,String(food.children));set(childCost,signed(-food.children*childRation));
  if(alert.hidden===food.shortage)alert.hidden=!food.shortage;
  for(const {id,el,rate,amount,capacity} of materials){
   const stored=Math.floor(stock[id]+1e-8),full=stored>=limit;
   if(id==='grain'){
    set(rate,signed(food.net)+'/分');
    set(amount,!stored&&food.hasGrain?'<1':String(stored));
    el.classList.toggle('deficit',food.net<0);
    el.classList.toggle('shortage',food.shortage);
   }else{
    set(rate,full?'已满':'+'+rates[id]+'/分');
    set(amount,String(stored));
   }
   set(capacity,' / '+limit);
   el.classList.toggle('full',full);
  }
 };
}
