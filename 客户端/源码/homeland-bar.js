// 顶栏的物资从左到右与仓储记录对应。图标采用本作的铜金、青石和谷穗色。
const materials=[
 ['wood','木材','聚点和劳作队增加木材产出',`<g transform="rotate(-27 16 16)">
   <path fill="#b37c47" d="M5 10h21v10H5z"/><path fill="#f4c17b" d="M5 10h21v3H5z"/>
   <ellipse cx="26" cy="15" rx="4" ry="5" fill="#e0a65c"/><ellipse cx="26" cy="15" rx="2" ry="3" fill="#815431"/>
   <path d="M3 17h19v10H3z" fill="#a46a35"/><path fill="#e7ab62" d="M3 17h19v3H3z"/>
   <path d="M4 23h8m1 0h5M5 15h11" stroke="#6a4029"/><path stroke="#f9da9e" stroke-width="2" d="M8 10v7l-1 1v9"/>
   <ellipse cx="22" cy="22" rx="4" ry="5" fill="#ffda94"/><ellipse cx="22" cy="22" rx="2" ry="3" fill="#995c35"/>
  </g>`],
 ['iron','铁矿','聚点和治水工匠增加铁矿产出',`<path fill="#6c858f" d="M2 21 7 10l9-6 7 4 7 15-14 5-11-2z"/>
   <path fill="#c3dae1" d="M7 10 16 4l7 4-6 5zM15 18l9-4 5 5-8 3z"/>
   <path fill="#849faa" d="M7 10l10 3-3 8L2 21zM15 18l6 4-5 6z"/>
   <path fill="#42535f" d="m17 13 6-5 1 6-9 4zm4 9 8-3 1 4-14 5z"/>
   <path fill="#eead69" d="m12 12 1 5-5 3 3-4zM22 20l-3-4 1 3-3 1z"/>`],
 ['stone','石料','聚点和治水工匠增加石料产出',`<path fill="#8d7e66" d="M3 17 8 8l11-3 5 5 6 12-4 4-16 1-8-4z"/>
   <path fill="#f1dfbd" d="m3 17 5-9 11-3 5 5-10 5zM14 23l5-6 7-2 4 7-9 1z"/>
   <path fill="#b4a68e" d="m3 17 11-2-4 12-8-4zm11 6h7l-3 4h-8z"/>
   <path fill="#6f6655" d="m14 15 10-5 2 5-7 2-9 10z"/>`],
 ['grain','粮食','开田提高粮食产出，苇湾疏沟后再增产',`<g transform="rotate(25 16 16)">
   <path d="M16 6v24M16 27Q3 24 3 14M16 28q10-3 12-14" fill="none" stroke="#d2b565" stroke-width="2"/>
   <path fill="#ffda82" d="M16 1q-5 5 0 9 5-4 0-9M8 6q-1 7 7 8 0-6-7-8m0 6q-1 7 7 8 0-6-7-8m0 6q0 6 7 7 0-5-7-7"/>
   <path fill="#e7a742" d="M24 6q1 7-7 8 0-6 7-8m0 6q1 7-7 8 0-6 7-8m0 6q0 6-7 7 0-5 7-7"/>
  </g>`]
];
const treasury=[
 ['shell','🐚 海贝','开局 10 枚，每秒自动获得 0 枚，储存无上限'],
 ['craft','技艺','开田、铺路、疏沟和治水工匠到任提高技艺'],
 ['rites','礼乐','建立聚点和安置高地住户提高礼乐'],
 ['influence','名声','聚点数量、累计入籍人数和打通高地小路提高名声']
];
export const resourceBar=`
  <div id="camp-treasury" role="group" aria-label="府库与发展">
   ${treasury.map(([id,label,hint])=>`<span data-value="${id}" title="${hint}">${label} <b>0</b></span>`).join('')}
  </div>
  <div id="camp-resources" role="group" aria-label="各聚点共有物资，每分钟产出与库存上限">
   ${materials.map(([id,label,hint,art])=>`<div data-resource="${id}" title="${hint}。上行是每分钟产出，下行是库存与上限">
    <div><svg viewBox="0 0 32 32" aria-hidden="true">${art}</svg>${label} <em></em></div>
    <div><b></b><small></small></div>
   </div>`).join('')}
  </div>`;

export function bindResourceBar(root){
 const materials=[...root.querySelectorAll('[data-resource]')].map(el=>({
  id:el.dataset.resource,el,rate:el.querySelector('em'),amount:el.querySelector('b'),capacity:el.querySelector('small')
 }));
 const scores=[...root.querySelectorAll('[data-value]')].map(el=>[el.dataset.value,el.querySelector('b')]);
 const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
 return ({stock,rates,limit,ledger})=>{
  for(const [id,el] of scores)set(el,String(ledger[id])+(id==='shell'?' 枚':''));
  for(const {id,el,rate,amount,capacity} of materials){
   const stored=Math.floor(stock[id]+1e-8),full=stored>=limit;
   set(rate,full?'已满':'+'+rates[id]+'/分');
   set(amount,String(stored));set(capacity,' / '+limit);
   el.classList.toggle('full',full);
  }
 };
}
