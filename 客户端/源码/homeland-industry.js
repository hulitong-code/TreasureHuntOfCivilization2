import {DynamicDrawUsage} from 'three';

const {sin,cos}=Math;
const bark=0x613a25,beamWood=0x92532d,split=0xc28a4c,flax=0xf3ce86;
const shale=[0x81796c,0xac967b,0xa29d8f,0x665f57];

// 工序按顶点写入次序排列。绘制范围只推进到完整构件，施工时不重建几何体。
// 入口留在近侧，劳作队可在场心以南 0.85 的位置施工。
export function buildWorkshop(kind,{positions,at,beam,boulder,block,triangle,court,random,shell}){
 const timber=kind==='wood',steps=[],phase=random()*6.28;
 const step=progress=>steps.push([progress,positions.length/3]);
 const post=(u,w,h,r,tone=beamWood)=>beam(at(u,w,-.018),at(u,w,h),r,tone);
 const rail=(u,v,w,x,y,z,r,tone)=>beam(at(u,w,v),at(x,z,y),r,tone);
 function panel(a,b,c,d,tone,k=1){
  triangle(a,b,c,tone,k);
  triangle(a,c,d,tone,k);
 }

 // 夯土院场，后檐下铺防潮的木排，两侧以短桩和原木护坡。
 court(1.286,timber?0xb38c5a:0x9c8a70);
 step(0);
 for(const side of [-1,1]){
  let last;
  for(let i=0;i<10;i++){
   const a=.998+i*.206,u=side*1.14*sin(a),w=1.14*cos(a);
   post(u,w,.137+.06*random(),.024,bark);
   if(last)beam(last,at(u,w,.109),.014,split);
   last=at(u,w,.109);
  }
  step(side<0?.033:.067);
 }
 shell.start=positions.length/3;
 const cx=timber?-.262:-.411,cz=-.455,half=timber?.59:.433;
 const left=cx-half+.094,right=cx+half-.094;
 const eaves=timber?.56:.482,ridge=eaves+.293;
 for(let j=0;j<9;j++){
  const w=cz-.302+j*.073;
  block(at(cx,w,.033),2*half-.075,.05,.069,j%2?0x8e5932:0xa87442);
  step(.073+j*.006);
 }
 // 四柱、穿枋、斜撑和捆扎。横竿上绑茅束，从檐向脊逐层压茅。
 for(const [j,u] of [left,right].entries()){
  for(const w of [cz-.271,cz+.271]){
   post(u,w,eaves+.027,.039);
   rail(u,eaves-.19,w,u+(j?-.147:.147),eaves,w,.023,bark);
   rail(u,eaves-.15,w,u,eaves,cz,.022,split);
   for(const h of [eaves-.08,eaves-.059,.105])rail(u,h,w,u,h+.014,w,.043,flax);
   step(.146+.054*j+(w>cz?.028:0));
  }
  rail(u,eaves,cz-.346,u,eaves,cz+.346,.035,beamWood);
  rail(u,eaves,cz,u,ridge,cz,.026,bark);
 }
 for(const w of [cz-.271,cz+.271])rail(cx-half,eaves,w,cx+half,eaves,w,.036,bark);
 rail(cx-half-.045,ridge,cz,cx+half+.045,ridge,cz,.029,bark);
 for(let j=0;j<15;j++){
  const u=left+(right-left)*j/14,w=cz-.283;
  rail(u,.06,w,u,eaves-.038,w,.025,j%2?beamWood:split);
 }
 step(.258);
 for(let i=0;i<8;i++){
  const u=cx+(i/3.5-1)*(half-.057);
  for(const side of [-1,1])rail(u,ridge+.027,cz,u,eaves-.039,cz+side*.408,.017,split);
  step(.273+.012*i);
 }
 for(const side of [-1,1]){
  const roof=(u,t,h)=>at(u,cz+side*.392*t,ridge+.052+h-t*.33+.012*cos(u*9)*(1-t));
  for(let j=0;j<3;j++){
   const k=(2-j)/3;
   for(let i=0;i<34;i++){
    const a=cx+half*(i/17-1),b=a+half/17,t=k+.365+.041*random(),h=j*.017;
    const c=timber?0xc28d45:0xbb935f;
    const light=.76+.42*random();
    panel(roof(a,k,h),roof(a,t,h),roof(b,t,h),roof(b,k,h),c,light);
    panel(roof(a,t,h),roof(b,t,h),roof(b,t,h-.035),roof(a,t,h-.035),0x86522a,light);
    if(i%7===0)step(.366+(side>0?.104:0)+j*.034+i*.00088);
   }
  }
 }
 rail(cx-half-.024,ridge+.093,cz,cx+half+.024,ridge+.093,cz,.028,beamWood);
 for(const u of [left,cx,right])rail(u-.016,ridge+.093,cz,u+.016,ridge+.093,cz,.031,flax);
 step(.576);
 shell.end=positions.length/3;

 // 棚外搁放石斧和鹤嘴石镐，榫头用两圈麻绳缚紧。
 function tool(u,w,h){
  rail(u,.025,w,u+.092,h,w-.035,.017,split);
  const grip=at(u+.09,w-.036,h-.034);
  beam(at(u-.029,w-.036,h-.046),grip,.018,0x59554a);
  beam(grip,at(u+.187,w-.034,h-.063),timber?.047:.028,0x756f63);
  for(const y of [h-.064,h-.047])rail(u+.081,y,w-.035,u+.086,y+.013,w-.035,.023,flax);
 }
 if(timber){
  // 码木架的圆木朝向入口。每支原木都露出浅色断面和深色木心。
  for(const u of [.245,1.048])for(const w of [-.382,.256]){
   post(u,w,.453,.028,bark);
   rail(u,.453,w,u,.456,w,.023,split);
   for(const h of [.12,.148,.367,.388])rail(u,h,w,u,h+.014,w,.032,flax);
  }
  for(const u of [.245,1.048]){
   rail(u,.135,-.409,u,.135,.286,.027,beamWood);
   rail(u,.37,-.382,u,.133,.256,.017,split);
  }
  shell.stockStart=positions.length/3;
  for(let row=0;row<4;row++){
   for(let i=0;i<4-row;i++){
    const u=.383+(i+row*.5)*.17,v=.103+row*.142,w=.37+random()*.061;
    rail(u,v,-.58+random()*.12,u,v,w,.089,(i+row)%2?beamWood:0x774127);
    rail(u,v,w,u,v,w+.008,.075,0xd7a365);
    rail(u,v,w+.008,u,v,w+.011,.044,0xaf6e34);
    rail(u,v,w+.011,u,v,w+.013,.018,0xd7944f);
   }
   step(.594+row*.045);
  }
  shell.stockEnd=positions.length/3;
  // 两个劈柴墩、木楔与散落的刨片。
  shell.productStart=positions.length/3;
  for(const [u,w,r] of [[-.624,.264,.186],[-.214,.097,.127]]){
   post(u,w,r*1.26,r,bark);
   rail(u,r*1.26,w,u,r*1.26+.012,w,r*.89,r>.15?0xe5b571:0xcf9453);
   rail(u,r*1.26+.012,w,u,r*1.26+.016,w,r*.45,split);
  }
  block(at(-.612,.264,.287),.153,.104,.051,0x66716c);
  rail(-.6,.294,.264,-.336,.563,.209,.021,split);
  shell.productEnd=positions.length/3;
  for(let i=0;i<19;i++){
   const u=-.784+random()*.672,w=.427+.115*random();
   beam(at(u,w,.021),at(u+random()*.079,w-.073*random(),.032),.013,i%2?flax:split);
  }
  step(.757);
 }else{
  // 从石堆到已修整的方料，再立三脚木架吊运。起吊区与工人站位错开。
  shell.stockStart=positions.length/3;
  for(let i=0;i<29;i++){
   const r=.398*Math.sqrt(i/29),a=i*2.4;
   boulder(at(.532+r*sin(a),-.364+r*cos(a)),.116+.086*random(),.61-r,shale[i%4]);
   if(i%5===0)step(.588+i*.0023);
  }
  shell.stockEnd=positions.length/3;
  shell.productStart=positions.length/3;
  for(let j=0;j<3;j++){
   for(let i=0;i<3-j;i++){
    const u=-.823+(i+j*.5)*.24;
    const a=.031+.164*j,b=a+.148;
    // 斧凿痕与风化的石皮沿断面延伸，每块条石棱角各异。
    const rim=[[-.11,.088],[-.08,.052],[.091,.052],[.113,.082],[.11,.354],[.08,.389],[-.093,.388],[-.113,.351]];
    const base=rim.map(([x,z])=>at(u+x,z,a)),top=rim.map(([x,z])=>at(u+x*.955,z,b-random()*.013));
    const tone=shale[(i+j)%3];
    for(let k=0;k<rim.length;k++){
     const n=(k+1)%rim.length;
     triangle(at(u,.212,b),top[k],top[n],tone,1.12+random()*.18);
     panel(base[k],base[n],top[n],top[k],tone,.87+random()*.2);
    }
    for(let k=0;k<5;k++){
     const x=u-.082+k*.034;
     rail(x,a+.043,.389,x+.014,a+.091+random()*.032,.39,.003,0xb9ae97);
    }
   }
   step(.657+j*.016);
  }
  shell.productEnd=shell.hoistStart=positions.length/3;
  const pivot=at(.538,.016,1.017);
  for(const [u,w] of [[.102,.134],[.976,.149],[.534,-.772]]){
   const foot=at(u,w,-.021);
   beam(foot,pivot,.043,beamWood);
   const along=t=>foot.map((v,i)=>v+(pivot[i]-v)*t);
   for(const t of [.043,.061,.079,.793,.817,.84])beam(along(t),along(t+.014),.048,flax);
  }
  // 绞盘、缠麻、曲柄和从盘引到臂端的牵引索。
  rail(.124,.222,.119,.949,.222,.132,.036,bark);
  for(const u of [.43,.642])rail(u,.222,.125,u+.021,.222,.125,.079,split);
  for(let i=0;i<12;i++){
   const u=.452+.016*i;
   rail(u,.222,.125,u+.013,.222,.125,.052,i%2?flax:0xbf914f);
  }
  rail(.948,.222,.132,.948,.343,.201,.017,split);
  rail(.947,.343,.201,1.045,.343,.201,.017,bark);
  rail(.602,.244,.164,.594,1.089,.407,.009,flax);
  rail(.485,1.084,.432,.613,1.084,.432,.042,split);
  rail(.51,.713,-.555,.545,1.086,.457,.042,bark);
  for(const h of [.938,.969,1.003])rail(.538,h,.016,.538,h+.018,.016,.064,flax);
  shell.hoistEnd=positions.length/3;
  step(.74);
 }
 tool(-.035,.185,.41);
 for(let i=0;i<24;i++){
  const a=i*2.4,r=.872+random()*.221;
  if(cos(a)<.415)boulder(at(r*sin(a),r*cos(a)),.035+.058*random(),.026+.044*random(),shale[i%4]);
 }
 step(.785);

 // 两色竖幡随风摆动，采石厂的石料吊索绕悬点轻晃。
 const mast=-.992,front=.288;
 post(mast,front,1.124,.025,bark);
 rail(mast-.118,1.057,front,mast+.118,1.057,front,.014,split);
 rail(mast,1.09,front,mast,1.145,front,.032,flax);
 step(.82);
 const start=positions.length,top=at(mast,front,1.057)[1];
 const cloth=(u,t)=>at(mast+.096*u,front+.027+.044*t+.012*sin(11*t),1.057-.42*t+.022*sin(u*4)*t);
 const dye=timber?0x1e7064:0xb34327;
 for(let i=0;i<15;i++){
  const a=i/15,b=(i+1)/15;
  panel(cloth(-1,a),cloth(-1,b),cloth(1,b),cloth(1,a),i===1||i===12?flax:dye,1+.16*sin(11*a));
  step(.831+.007*i);
 }
 for(const side of [-1,1])triangle(cloth(side,1),cloth(0,1),cloth(side,1.202),dye);
 const end=positions.length,pivot=at(.545,.457,1.085);
 if(!timber){
  rail(.545,1.085,.457,.545,.533,.457,.01,flax);
  block(at(.545,.457,.348),.281,.193,.228,0xaba294);
  for(const u of [.454,.636]){
   rail(u,.255,.33,u,.255,.584,.009,flax);
   for(const w of [.33,.584])rail(.545,.533,.457,u,.255,w,.009,flax);
  }
 }else{
  // 干燥架上的剥皮木料。
  for(let i=0;i<5;i++){
   const u=-.404+i*.127;
   rail(u,.08,-.445,u+.053,.499,-.63,.054,i%2?split:0xd7ac74);
  }
 }
 step(1);
 return geometry=>animate(geometry,steps,start,end,top,phase,timber?null:pivot);
}

// 只上传幡面和悬挂的石料，静态屋顶、木料与地坪不随帧重建。
function animate(geometry,steps,start,end,top,phase,pivot){
 const p=geometry.attributes.position;
 p.setUsage(DynamicDrawUsage);
 const rest=p.array.slice(start,pivot?p.array.length:end);
 return (time,progress,hook)=>{
  let i=steps.length-1;
  while(i>0&&steps[i][0]>progress)i--;
  geometry.setDrawRange(0,steps[i][1]);
  if(progress<1)return;
  const t=time+phase;
  for(let j=0;j<end-start;j+=3){
   const d=top-rest[j+1];
   p.array[start+j]=rest[j]+d*d*(.29+.19*sin(t*3-13*d));
   p.array[start+j+2]=rest[j+2]+d*.057*cos(t*3.1-12*d);
  }
  if(pivot){
   const [x,y,z]=hook||pivot,a=.064*sin(2*t),c=cos(a),s=sin(a);
   for(let j=end-start;j<rest.length;j+=3){
    // 近景三脚架自带上段绳结，只把活动吊索的上端缩到绳结处，吊石保持原大小。
    const u=rest[j]-pivot[0],v=rest[j+1]-pivot[1];
    const dy=hook&&v<-.25?v+.42:v;
    p.array[start+j]=x+c*u-s*dy;
    p.array[start+j+1]=y+s*u+c*dy;
    p.array[start+j+2]=z+(rest[j+2]-pivot[2]);
   }
  }
  p.clearUpdateRanges();p.addUpdateRange(start,rest.length);p.needsUpdate=true;
 };
}
