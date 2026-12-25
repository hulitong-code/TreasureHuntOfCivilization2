// 伊洛舆图的手绘符号，图例、缩放与地图标注共用同一套图形。
export const symbols={
 home:['玩家出生点','#a1371d'],neutral:['中立部落','#18534c'],hostile:['敌对部落','#712734'],
 grain:['野粟','#b37713'],wood:['木材','#29613e'],stone:['石料','#465967'],
 clay:['黏土','#ae5432'],copper:['铜矿','#984524'],jade:['玉石','#0a756a']
};
const tau=Math.PI*2,cream='#fff1c7';
const song='"Songti SC","STSong","SimSun",serif';
function polygon(c,p,fill,edge,width=1,close=true){
 c.beginPath();c.moveTo(p[0],p[1]);
 for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);
 if(close)c.closePath();
 if(fill){c.fillStyle=fill;c.fill()}
 if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke()}
}
const line=(c,p,ink,w=1)=>polygon(c,p,null,ink,w,false);
function ellipse(c,x,y,r,h,fill,edge,width=1){
 c.beginPath();c.ellipse(x,y,r,h,0,0,tau);
 if(fill){c.fillStyle=fill;c.fill()}
 if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
}
export function caption(c,t,x,y,size,ink,edge=cream,weight=700){
 c.font=weight+' '+size+'px '+song;c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
 if(edge){c.lineWidth=Math.max(2,size*.17);c.strokeStyle=edge;c.strokeText(t,x,y)}
 c.fillStyle=ink;c.fillText(t,x,y);
}
export function medallion(c,kind,r){
 const tint=symbols[kind][1];
 c.save();c.scale(r/18,r/18);
 c.shadowColor='#37210287';c.shadowOffsetY=2;c.shadowBlur=4;
 ellipse(c,0,0,18.5,18.5,'#d6aa60','#735736',.8);c.shadowColor='transparent';
 const color=c.createLinearGradient(-12,-14,9,17);
 color.addColorStop(0,tint);color.addColorStop(1,'#1f201e');
 ellipse(c,0,0,17.2,17.2,color,cream,1.4);ellipse(c,0,-.4,15,15,tint,'#fff7c266',.65);
 switch(kind){
  case 'grain':
   line(c,[0,11,0,-8],cream,1.4);
   for(const s of [-1,1])for(let i=0;i<3;i++){
    const z=7-i*5;
    c.beginPath();c.moveTo(0,z);c.quadraticCurveTo(s*7,z,s*7.6,z-7.5);
    c.quadraticCurveTo(s*1.8,z-5,0,z);c.fillStyle=cream;c.fill();
   }
   polygon(c,[0,-13,2.1,-8,0,-4,-2.1,-8],cream);break;
  case 'wood':
   polygon(c,[0,-12,6,-3,3,-3,9,6,1.35,6,1.35,11,-1.35,11,-1.35,6,-9,6,-3,-3,-6,-3],cream);break;
  case 'stone':
   polygon(c,[-11,5,-6,-3,-1,1,-3,6],cream);polygon(c,[-5,-4.5,-1,-8,7,-7,3,-1.3,0,0],cream);
   polygon(c,[-1,7,1,1,5,-1,8,-6,11,4,6,7],cream);break;
  case 'clay':
   polygon(c,[-6,-10,6,-10,6,-8,-6,-8],cream);
   polygon(c,[-4,-7,4,-7,4,-5,10,-1,10,4,5,9,-5,9,-10,4,-10,-1,-4,-5],cream);
   line(c,[-10,1,-6,0,0,3,6,0,10,1],tint,1.65);break;
  case 'copper':
   polygon(c,[-9,-3,-1,-10,6,-8,10,2,8,7,0,10,-10,6],'#cf7440',cream,1.25);
   line(c,[-9,-3,0,0,6,-8],cream,1.1);line(c,[0,0,0,10],cream,1.2);line(c,[0,0,10,2],cream,.7);break;
  case 'jade':
   ellipse(c,0,0,10,10,'#52a88a',cream,1.6);ellipse(c,0,0,7.5,7.5,'#0b6a60',cream,.65);
   ellipse(c,0,0,3.6,3.6,'#e5b95b',cream,.95);break;
 }
 c.restore();
}
export function pennant(c,kind,mark){
 const tint=symbols[kind][1];
 c.save();
 line(c,[0,27,0,-4],'#4e331e',2.6);line(c,[-.65,24,-.65,-4],'#ffdf8b',.7);
 ellipse(c,0,-5,1.95,1.95,'#e8bf69','#533920',.7);
 polygon(c,[1,-2,16,-1,34,-2,30,6,34,14,18,15,1,14],tint,'#452e20',1);
 line(c,[2,0,16,1,32,0],'#f0c577',1);
 line(c,[2,13,17,14,32,13],'#e9ad58',1);
 polygon(c,[1,-1,7,0,5,13,1,13],'#fff8c422');
 caption(c,mark,14,6,11.5,'#ffeec6',null);
 c.restore();
}
function hamlet(c,kind,mark){
 c.save();
 c.shadowColor='#362210a6';c.shadowBlur=6;c.shadowOffsetY=5;
 ellipse(c,0,3,47,14,'#61411d');c.shadowColor='transparent';
 ellipse(c,0,0,46,13,'#b57c37','#563416',1.8);
 const fence=(n,m)=>{
  for(let i=n;i<m;i++){
   const a=i*tau/82,u=Math.sin(a)*46,v=Math.cos(a)*13;
   if(v>0&&Math.abs(u)<7)continue;
   line(c,[u,v+3,u,v-6-i%3*.7],'#432818',3.25);line(c,[u-.32,v+2.4,u-.32,v-5.5-i%3*.7],i%3?'#ae783b':'#d4a752',1.65);
  }
 };
 fence(21,62);
 c.save();c.translate(7,-56);pennant(c,kind,mark);line(c,[0,26,0,35],'#4d2e18',2.1);c.restore();
 function hut(x,y,s){
  c.save();c.translate(x,y);c.scale(s,s);
  const edge='#4a2b19';
  polygon(c,[-21,-13,8,-9,22,-15,22,0,8,7,-21,3],'#b78541',edge,1.3);
  polygon(c,[-21,-13,8,-9,8,6,-21,2],'#e6b762',edge);
  for(const u of [-20,-16,-10,-4,2,7])line(c,[u,-11,u,5+u*.14],edge,1);
  polygon(c,[-10,-5,-3,-4,-3,5,-10,4],'#4e2c15',edge);
  polygon(c,[-28,-12,-11,-29,13,-26,27,-12,9,-6],'#e5b760',edge,1.2);
  polygon(c,[13,-26,27,-12,9,-6],'#ac6b2f',edge,1.1);
  for(let j=1;j<16;j++){
   const f=j/16;
   line(c,[-11+24*f,-29+3*f,-28+37*f,-12+6*f],j%2?'#8f5b32':'#fff1ab',.77);
  }
  line(c,[-12,-29,14,-26],edge,2.45);line(c,[-11,-29,13,-26],'#f2cd7a',.86);
  line(c,[-27,-11,9,-5,26,-11],edge,1.5);
  c.restore();
 }
 hut(-22,-4,.62);hut(19,-4,.71);hut(-3,4,1.07);fence(-20,21);
 for(const d of [-7,7])line(c,[d,7,d,16],'#342618',2.8);
 ellipse(c,0,15,3.4,3.4,'#f2d083','#55311d',1.3);
 c.restore();
}
export function settlement(c,kind,title,player){
 const w=Math.max(97,title.length*19+24),h=34,x=w/2;
 hamlet(c,kind,kind==='home'?'夏':title[0]);
 c.save();c.translate(0,-88);
 c.shadowColor='#381b0a73';c.shadowOffsetY=3;c.shadowBlur=5;
 polygon(c,[-x,0,-x+8,-h/2,x-8,-h/2,x,0,x-8,h/2,-x+8,h/2],symbols[kind][1],'#f6cb81',1.8);
 c.shadowColor='transparent';
 line(c,[-x+10,-14,x-10,-14],'#fff4c033');
 if(player){
  const [name,sub]=title.split(' · ');
  caption(c,name,-x+39,0,22,'#fff0c3',null);line(c,[-x+68,-11,-x+68,11],'#ffd991');
  caption(c,sub,29,0,17,'#ffefd1',null);
 }else caption(c,title,0,0,19,'#fff1cc',null);
 c.restore();
 return w;
}
function grove(c,random){
 for(let j=0;j<22;j++){
  const x=(random()-.5)*83,y=j*.92-5+random()*7,h=10+random()*12;
  const color=['#345932','#697d36','#355638','#4b722c','#567043'][j%5];
  ellipse(c,x+1.9,y+1,h*.36,h*.17,'#44381751');
  line(c,[x,y+1,x,y-h*.62],'#574219',1.4);
  if(j%3===1){
   polygon(c,[x,y-h,x+5,y-3,x-5,y-3],color,'#334326',.7);
   polygon(c,[x,y-h,x,y-4,x-4,y-4],'#a2ab54af');
  }else{
   ellipse(c,x,y-h*.59,h*.3,h*.44,color,'#2d4628',.62);
   ellipse(c,x-h*.1,y-h*.75,h*.159,h*.21,'#c8c66d81');
  }
 }
}
function wildMillet(c,random){
 for(let i=0;i<8;i++){
  const x=(i%2?1:-1)*(17+random()*18),y=i*3-6+random()*6;
  ellipse(c,x,y,8.5,2.8,'#483d1c45');
  for(let j=-2;j<=2;j++){
   const h=8+random()*11,u=x+j*3.6;
   line(c,[x+j,y,u,y-h,u+3,y-h+1],'#686321',1.25);
   line(c,[u,y-h,u+2.6,y-h+.4,u+4,y-h+2],'#895a19',3.1);
   line(c,[u,y-h,u+2.6,y-h+.4,u+4,y-h+2],'#f7ca53',1.9);
  }
 }
}
export function resource(c,kind,name,random,small){
 if(!small){
  if(kind==='grain')wildMillet(c,random);
  else if(kind==='wood')grove(c,random);
  else for(let i=0;i<7;i++){
   const x=(random()-.5)*58,d=random()*6+6,y=random()*9;
   polygon(c,[x-d,y,x-d*.45,y-d,x+d*.68,y-d*.84,x+d,y-1,x,y+2],kind==='clay'?'#b16b42':'#968453','#70583d',.65);
   polygon(c,[x-d,y,x-d*.45,y-d,x+d*.46,y-d*.81,x,y-3],'#f7e6b0');
  }
 }
 medallion(c,kind,small?10:17.5);
 if(!small)caption(c,name,0,31,16,'#253527','#fff4d2');
}
export function compass(c){
 ellipse(c,0,0,43,43,'#fff4cf99','#263730',1.4);
 ellipse(c,0,0,38,38,null,'#493c23',.86);
 for(let j=0;j<64;j++){
  c.rotate(tau/64);line(c,[0,43,0,j%4?40:36],'#42321c',.9);
 }
 for(let i=0;i<8;i++){
  const r=i%2?26:49,d=i%2?3:6;
  polygon(c,[0,-r,-d,0,0,0],'#173932','#272c25');
  polygon(c,[0,-r,d,0,0,0],'#fff3c3','#272c25');
  c.rotate(Math.PI/4);
 }
 ellipse(c,0,0,5,5,'#d1a25b','#182c24',2);
 caption(c,'北',0,-62,19,'#142d27');
}
export function scaleBar(c,px){
 const units=[1,2,5,10,20,40].filter(n=>n*px<=280).at(-1)||1;
 const span=units*px;
 c.fillStyle='#fff2cece';c.strokeStyle='#67512f99';c.lineWidth=1;
 c.beginPath();c.roundRect(-14,-26,span+48,51,4);c.fill();c.stroke();
 for(let i=0;i<4;i++){
  c.fillStyle=i%2?'#f8e9b8':'#26352a';c.fillRect(span*i/4,2,span/4,7);
 }
 c.strokeStyle='#243727';c.strokeRect(0,2,span,7);
 caption(c,'0',0,-10,14,'#283528',null);
 caption(c,String(units/2),span/2,-10,14,'#283528',null);
 caption(c,units+' 公里',span,-10,14,'#283528',null);
}
