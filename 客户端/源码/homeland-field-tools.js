import {newField,fieldArea} from './homeland-irrigation.js';

export const fieldPanel=`
 <div id="water-actions" hidden>
  <svg aria-hidden="true" viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="1.6">
   <path d="M3 22l15-6 15 6-15 9zM3 26l15 9 15-9M10 19l15 8M18 22V7"/>
   <path d="M18 17Q8 17 8 8q10 0 10 9M18 12q0-9 10-9 0 9-10 9"/>
  </svg>
  <div><strong></strong><small></small></div>
  <span id="water-jobs"></span>
  <button id="water-stop" hidden>停止开田</button>
 </div>`;

const set=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const inside=(p,site)=>Math.abs(p.x-site.x)<=site.w/2&&Math.abs(p.z-site.z)<=site.d/2;

// 田界投影到实际地表。拖选时只显示这一次的范围，排队中的田保留金色编号。
function drawPlot(ctx,camp,site,kind,number){
 const {x,z,w,d}=newField(site);
 const project=(i,j)=>camp.screen({x:x+i*w,z:z+j*d},.028);
 const mid=project(0,0),width=mid.scale*w;
 if(mid.x< -width||mid.y< -width||mid.x>ctx.canvas.clientWidth+width||mid.y>ctx.canvas.clientHeight+width)return;
 const bad=kind==='blocked',queue=kind==='pending',work=kind==='work';
 const ink=bad?'#ff9478':work?'#fff2b1':queue?'#ffce71':'#aeffcb';
 const corners=[project(-.5,-.5),project(.5,-.5),project(.5,.5),project(-.5,.5)];
 ctx.beginPath();
 for(const q of corners)ctx.lineTo(q.x,q.y);
 ctx.closePath();ctx.fillStyle=ink+(work?'22':bad?'27':queue?'34':'55');ctx.fill();
 ctx.lineWidth=3.5;ctx.strokeStyle='#10251e90';ctx.stroke();
 ctx.lineWidth=work?2.2:1.5;ctx.strokeStyle=ink;
 if(queue)ctx.setLineDash([5,3]);
 ctx.stroke();ctx.setLineDash([]);
 if(width<17)return;
 ctx.lineWidth=1.2;ctx.beginPath();
 if(bad){
  for(const i of [-.17,.17]){
   const a=project(i,-.21),b=project(-i,.21);
   ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  }
 }else if(!work){
  for(const i of [-.3,-.1,.1,.3]){
   const a=project(i,-.46),b=project(i,.46);
   ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  }
 }
 ctx.stroke();
 if(number&&width>32){
  const r=number>99?13:10;
  ctx.beginPath();ctx.arc(mid.x,mid.y,r,0,2*Math.PI);
  ctx.fillStyle='#172c28';ctx.fill();ctx.stroke();
  ctx.fillStyle=ink;ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(String(number),mid.x,mid.y+.5);
 }
}

export function bindFields(root,camp,game,march,inform){
 const box=root.querySelector('#water-actions'),tip=root.querySelector('#camp-lot-tip');
 const name=box.querySelector('strong'),detail=box.querySelector('small'),jobs=box.querySelector('#water-jobs');
 const stop=box.querySelector('#water-stop');
 let farmer=null,start=null,preview=null,key='',submitted=null;
 const world=p=>camp.unproject(p.x,p.y);
 function close(){
  farmer=start=preview=submitted=null;key='';
  box.hidden=tip.hidden=true;
 }
 function begin(u){
  close();farmer=u;box.hidden=false;
 }
 function area(first,last){
  const plan=fieldArea(first,last),cells=[],valid=[];
  let wet=0;
  for(const p of plan.sites){
   const reason=game.fieldReason(p,farmer.origin);
   cells.push({p,reason});
   if(!reason){
    valid.push(p);
    if(game.watered(p,farmer.origin))wet++;
   }
  }
  const n=valid.length,cost=n*2,skip=cells.length-n;
  const benefit='粮食 +'+(12*n+6*wet)+'/分 · 人口上限 +'+(4*n+2*wet);
  const amount=(plan.clipped?'上限 ':'')+plan.cols+' × '+plan.rows+'　可开 '+n+' 块';
  const message=cells.length===1?(wet?'灌溉田':'河畔田')+' · '+benefit:benefit;
  const reason=cells.find(cell=>cell.reason)?.reason;
  return {cells,valid,amount,skip,cost,message,reason};
 }
 function submit(point){
  if(!farmer)return;
  const end=world(point),first=start||end;
  start=null;key='';submitted=point;
  // 释放时重新检查占地和路线。拖动过程不写入地图，也不预扣行动点。
  const {sites}=fieldArea(first,end);
  const {error,added,skipped}=game.cultivateBatch(farmer,sites,march);
  if(error)return inform(error,1.8);
  inform('已安排 '+added+' 块田'+(skipped?' · 跳过 '+skipped+' 块':'')+' · 可继续拖选',1.6);
 }
 function draw(ctx,selected,pointer){
  const pending=selected?.id===5?game.pendingFields(selected):[];
  if(pending.length){
   ctx.save();
   pending.forEach((plot,i)=>drawPlot(ctx,camp,plot,i===0&&!selected.tilling.waiting?'work':'pending',i+1));
   ctx.restore();
  }
  if(!farmer)return;
  stop.hidden=!pending.length;
  const phase=farmer.tilling?.waiting?'等行动点':farmer.target?'前往田地':'开垦中';
  set(jobs,pending.length?phase+' · 余 '+pending.length+' 块':'每块 2 点');
  const over=pointer&&document.elementFromPoint(pointer.x,pointer.y)?.closest('#camp-map,[data-map]');
  const sticky=submitted&&pointer&&Math.hypot(pointer.x-submitted.x,pointer.y-submitted.y)<4;
  if(!sticky)submitted=null;
  const end=over&&!sticky&&!root.classList.contains('camp-drag')&&world(pointer);
  tip.hidden=true;
  if(!end||(!start&&pending.some(p=>inside(end,p)))){
   set(name,game.town(farmer.origin).name+' · 连续开田');
   set(detail,'临河 +12 粮/分　灌溉 +18 粮/分');
   return;
  }
  const first=start||end;
  // 仅在范围或地面状态变化时重算；雾区随行军刷新。
  const state=game.state;
  const stamp=[first.x,first.z,end.x,end.z,state.houses.length,state.roads.length,state.canals.length,
   state.outposts.length,game.town(farmer.origin).plots.length,game.buildRadius(farmer.origin)].join('/');
  if(stamp!==key||state.time-preview.at>.2){
   key=stamp;preview=area(first,end);preview.at=state.time;
  }
  const {cells,valid,amount,cost,message,skip,reason}=preview;
  ctx.save();
  for(const {p,reason} of cells)drawPlot(ctx,camp,p,reason?'blocked':'good');
  ctx.restore();
  set(name,start?amount+' · '+cost+' 点':game.town(farmer.origin).name+' · 连续开田');
  set(detail,valid.length?message:reason);
  const label=!valid.length?reason:start?'松开开垦 '+valid.length+' 块'+(skip?' · 跳过 '+skip+' 块':''):message;
  tip.classList.toggle('invalid',!valid.length);
  set(tip,label);tip.hidden=false;
  const gap=camp.view.scale*.56+16,limit=root.clientWidth-tip.offsetWidth-10;
  const right=pointer.x+gap,left=pointer.x-gap-tip.offsetWidth;
  const side=(right>limit||end.x<first.x)&&left>=10?left:right;
  tip.style.left=Math.max(10,Math.min(side,limit))+'px';
  tip.style.top=Math.max(90,pointer.y-tip.offsetHeight-12)+'px';
 }
 function hint(){
  const pick=window.campBindings.text('select'),back=window.campBindings.text('march');
  if(start)return '松开派工 · 绿色可开垦 · 红色跳过';
  return pick+'拖选田地 · 单击开一块 · '+back+'退出选地';
 }
 return {begin,close,draw,hint,submit,
  start(point){start=world(point);key='';submitted=null},
  cancel(){start=null;key=''},
  get dragging(){return !!start}
 };
}
