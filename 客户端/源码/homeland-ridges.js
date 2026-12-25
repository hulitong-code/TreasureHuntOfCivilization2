import {ranges} from './homeland-yiluo.js';

const {sin,cos,min,max,abs}=Math;
// 黄河与洛河之间是低而狭长的邙山，东南部嵩山的支脊近乎直立。
export function ridgeKind(x,z){
 if(x>-67&&x<113&&z<-8&&z>-42+.006*x)return 'mangbluff';
 if((x>64&&z>3)||(x< -88&&z< -25))return 'songwall';
 return 'wananridge';
}

// 折线和冲沟只在不可走的山体内部起伏。低处原样返回，原先的隘口、树位与河岸不移动。
export function mountainHeight(x,z,y){
 if(y<=1.56)return y;
 const h=y-1.56,shape=ridgeKind(x,z);
 const spur=.75*x+.41*z+.44*sin(.82*z-.43*x);
 const fissure=abs(sin(spur*2.05+.59*sin(3.1*z)))*.26+abs(cos(spur*.91+z*.82))*.57;
 const steep=shape==='songwall'?1.22:shape==='mangbluff'?.68:1;
 const split=steep*(.28-fissure)+.095*sin(x*6.8+z*3.9);
 const rise=h*(1.34-.135*h)+min(1,h*1.6)*split;
 return 1.56+min(2.81,max(.35*h,rise));
}

// 每片地沿起伏寻找峰肩，先从山口向内收缩底面，防止岩座悬空或盖住可通行的谷道。
export function crestRocks(land,x0,z0){
 const {ground}=land,rocks=[],rnd=land.scatter('岩脊/'+x0+'/'+z0);
 for(let i=0;i<4;i++){
  const cx=x0+2+(i%2)*4,cz=z0+2+(i>>1)*4;
  let x,z,y=1.89;
  for(let j=0;j<12;j++){
   const u=cx+rnd(-1.35,1.35),v=cz+rnd(-1.35,1.35),h=ground(u,v);
   if(h>y){x=u;z=v;y=h}
  }
  if(x===undefined||rocks.some(p=>(x-p.x)**2+(z-p.z)**2<5))continue;
  const kind=ridgeKind(x,z),cliff=kind==='songwall',earth=kind==='mangbluff';
  let r=min(5.9,(y-1.17)*rnd(1.55,2.35)+.98),low=y;
  const minimum=earth?1.04:1.56;
  while(r>minimum){
   low=y;
   for(let k=0;k<12;k++){
    const a=k*Math.PI/6;
    low=min(low,ground(x+.5*r*cos(a),z+.5*r*sin(a)));
   }
   if(low>1.59&&y-low<r*.41)break;
   r*=.78;
  }
  if(r<=minimum)continue;
  // 错开伸展方向，最高的主峰两侧压低支脊，较小的岩肩露出另一层岩性。
  const angle=rnd(-1.56,1.56)*(earth?.34:1)+(rnd()<.5&&!earth?Math.PI:0);
  const side=abs(sin(x*1.74+z*1.09));
  const flank=!earth&&side<.4;
  const id=flank?(cliff?'wananridge':'songwall'):kind;
  const stretch=(earth?1.1:cliff?1:.93)*rnd(.8,1.18)*(flank?.83:.8+.36*side);
  // 主峰南坡可见浅色石英岩层，半埋在原有山脊内，不改变碰撞高度和通行隘口。
  const bright=cliff&&!flank&&side>.79&&Math.cos(.62*x-.34*z)>.05;
  rocks.push({id,variant:bright?'sunrock':undefined,webOnly:true,x,z,y:low-r*(bright?.16:.065),
   angle,r,stretch:bright?stretch*.83:stretch,
   breadth:earth?.92:.64+.36*abs(sin(7.73*x-5.14*z)),value:rnd(.89,1.16)});
 }
 return rocks;
}

// 地图上的题名锚定在实际山岭，地貌噪声产生的低谷不能作为山顶。
export function ridgeTitles(land){
 const titles=[];
 for(const p of ranges){
  if(!p.peak&&!p.name.endsWith('山'))continue;
  let best=1.56,peak;
  for(let dz=-4;dz<=4;dz++)for(let dx=-5;dx<=5;dx++){
   const x=p.x+dx,z=p.z+dz;
   const score=land.ground(x,z)-.069*(dx*dx+dz*dz);
   if(score>best){best=score;peak={...p,x,z}}
  }
  if(peak)titles.push(peak);
 }
 return (ctx,camp,shrouded,explored)=>{
  const {w}=camp.view,width=ctx.canvas.clientWidth,height=ctx.canvas.clientHeight;
  if(w<14)return;
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.lineJoin='round';ctx.strokeStyle='rgba(26,28,23,.88)';ctx.fillStyle='#fff0ce';
  ctx.shadowColor='#211b14';ctx.shadowBlur=4;
  for(const p of titles){
   if(shrouded&&!explored(p))continue;
   const {x,y}=camp.screen(p,.32);
   if(x<55||x>width-50||y<122||y>height-68)continue;
   ctx.globalAlpha=min(1,(w-14)/4);
   ctx.font='bold '+(p.peak?14:20)+'px "STKaiti", "Songti SC", serif';
   const label=[...p.name].join(' ');
   ctx.lineWidth=3.6;ctx.strokeText(label,x,y);ctx.fillText(label,x,y);
   ctx.beginPath();ctx.moveTo(x-7,y+18);ctx.lineTo(x,y+11);ctx.lineTo(x+7,y+18);
   ctx.stroke();ctx.lineWidth=1.4;ctx.strokeStyle='#f3cc80';ctx.stroke();
   ctx.strokeStyle='rgba(26,28,23,.88)';
  }
  ctx.restore();
 };
}
