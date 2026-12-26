const {sin,cos,PI}=Math;
const earth=0xc8915c,soil=0x96613a,wood=0x854a2b,bark=0x59351f,split=0xb57743;
const dark=0x301e15,flax=0xf4d492,red=0xb03d23;

// 门朝 +Z，北侧起屋，南侧留晒场。院墙和踏石贴地，梁、檩、屋脊在同一水平基准上。
export function buildCottage({positions,at,beam,boulder,block,triangle,court,random,shell}){
 const stages=[],step=progress=>stages.push([progress,positions.length/3]);
 const sides=[-1,1],mid=-.106,front=.151,rear=2*mid-front;
 const level=Math.max(...sides.flatMap(s=>[front,rear].map(z=>at(s*.4,z)[1])))+.062;
 const p=(x,h,z)=>[x,level+h,z];
 const clay=random()>.5?earth:0xcf9d66,straw=random()>.5?0xd4a762:0xb88a4e;
 const hand=random()>.5?1:-1;
 function panel(a,b,c,d,tone,k=1){
  triangle(a,b,c,tone,k);
  triangle(a,c,d,tone,k);
 }
 // 石板不悬空。底缘顺地势埋进土里，踏面有凿缺的转角和一圈磨亮的斜棱。
 function slab(x,z,w,d,top){
  const rim=[[-.93,-.68],[-.66,-1],[.74,-.91],[1,-.58],[.98,.68],[.69,.97],[-.76,.95],[-1,.56]]
   .map(([u,v])=>[u*(.92+.13*random()),v*(.91+.12*random())]);
  const color=random()<.5?0x968775:0xa49983;
  const corners=rim.map(([u,v])=>{
   const a=x+u*w,b=z+v*d;
   return [at(a,b,-.012),[a,top-.011-.006*random(),b],[x+u*(w-.009),top,z+v*(d-.008)]];
  });
  for(let i=0;i<corners.length;i++){
   const [a,b,c]=corners[i],[u,v,t]=corners[(i+1)%corners.length];
   panel(a,b,v,u,color,.61);panel(b,c,t,v,color,.9+.2*random());
   triangle(c,t,[x,top+.003,z],color,.96+.08*random());
  }
 }
 court(.74,0xb99363);
 step(0);
 // 夯实台基，退台外沿与地表相接。
 const corners=[[-.44,rear-.041],[.44,rear-.041],[.44,front+.041],[-.44,front+.041]];
 for(let i=0;i<4;i++){
  const [x,z]=corners[i],[u,v]=corners[(i+1)%4];
  panel(at(x,z,-.028),at(u,v,-.028),p(u,0,v),p(x,0,z),soil,.88+random()*.17);
  step(.025+.009*i);
 }
 block(p(0,-.012,mid),.881,.031,.598,clay);
 const stair=at(0,.235);
 slab(0,.235,.129,.052,Math.max(stair[1]+.02,level-.018));
 step(.066);
 shell.start=positions.length/3;
 // 立柱、穿枋、撑木与麻绳箍。夯土墙分层填筑，正面门洞保持敞开。
 for(const [i,x] of [-.393,-.114,.114,.393].entries()){
  for(const z of [front,rear]){
   beam(p(x,0,z),p(x,.352,z),.021,wood);
   beam(p(x,.279,z),p(x,.299,z),.023,flax);
  }
  beam(p(x,.335,rear-.045),p(x,.335,front+.045),.019,bark);
  step(.086+.022*i);
 }
 for(const z of [front,rear])beam(p(-.45,.318,z),p(.45,.318,z),.025,bark);
 for(let j=0;j<7;j++){
  const h=.027+j*.044,tint=j===0?soil:j%2?clay:earth;
  block(p(0,h,rear+.029),.774,.044,.058,tint);
  for(const s of sides){
   block(p(.361*s,h,mid),.058,.044,.4,tint);
   block(p(.254*s,h,front-.029),.278,.044,.058,tint);
  }
  step(.174+j*.019);
 }
 block(p(0,.149,front-.058),.232,.298,.014,dark);
 for(let j=0;j<3;j++)block(p(hand*(.091-.032*j),.14,front-.009),.03,.28,.018,j===1?split:wood);
 for(const h of [.053,.234])block(p(hand*.059,h,front+.004),.092,.014,.011,bark);
 block(p(0,.294,front+.013),.278,.031,.036,red);
 block(p(0,.353,mid),.773,.088,.483,soil);
 for(const s of sides){
  const x=s*.254;
  block(p(x,.173,front+.002),.136,.115,.009,dark);
  for(let i=-2;i<=2;i++)block(p(x+.029*i,.173,front+.009),.009,.116,.009,wood);
  for(const h of [.113,.231])block(p(x,h,front+.014),.159,.015,.026,split);
  block(p(s*.358,.197,front+.012),.039,.172,.012,red);
  block(p(s*.358,.127,front+.021),.04,.013,.007,flax);
  triangle(p(s*.389,.388,rear),p(s*.389,.388,front),p(s*.389,.617,mid),soil);
 }
 step(.321);

 // 承脊柱与成对椽条，逐层从檐口向上压茅。每束茅草有独立的色差、端面与草梗。
 for(const s of sides)beam(p(s*.395,0,mid),p(s*.395,.608,mid),.019,bark);
 beam(p(-.506,.591,mid),p(.506,.591,mid),.023,wood);
 const roof=(x,t,s,dy=0)=>p(x,.618-.298*t-.013*sin(PI*t)+.016*cos(11*x)*(t-.76)+dy,mid+s*.345*t);
 for(let j=0;j<9;j++){
  const x=(j-4)*.112;
  for(const s of sides)beam(roof(x,0,s,-.015),roof(x,1.04,s,-.023),.014,split);
  step(.342+.01*j);
 }
 for(const s of sides){
  for(let j=0;j<3;j++){
   const start=(2-j)/3,h=.019*j;
   for(let i=0;i<36;i++){
    const a=(i-18)*.027,b=a+.027,t=start+.36+random()*.074;
    const end=h-.008+.006*sin(i*14.6+s),k=.75+.37*random();
    const left=roof(a,t,s,end),right=roof(b,t,s,end);
    panel(roof(a,start,s,h),left,right,roof(b,start,s,h),straw,k);
    panel(left,roof(a,t,s,end-.033),roof(b,t,s,end-.033),right,0x91562a,k);
    // 茅束略带起伏，梢头顺坡分叉。三角草片贴近屋面，不再整齐排成木瓦。
    for(let n=0;n<3;n++){
     const stalk=a+.009*n+.003*random(),tip=stalk+.015*(random()-.5);
     const len=t+.025+.048*random(),glint=n===1?0x825629:0xe8bf79;
     triangle(roof(stalk,start+.03,s,h+.004),roof(tip,len,s,end+.003),
      roof(stalk+.005,t-.034,s,end+.006),glint,k);
    }
    if(i%6===5)step(.426+(s>0?.168:0)+j*.056+i*.0015);
   }
  }
  for(const x of [-.48,.48])beam(roof(x,0,s,.036),roof(x,1.071,s,-.005),.013,wood);
  for(const x of [-.39,.39])beam(roof(x,-.195,s,.033),roof(x,.39,s,.041),.014,bark);
 }
 beam(p(-.52,.667,mid),p(.52,.667,mid),.027,0x945c2e);
 for(const x of [-.39,-.126,.126,.39])beam(p(x-.016,.667,mid),p(x+.016,.667,mid),.031,flax);
 for(const s of sides){
  for(let i=0;i<12;i++){
   const tie=k=>roof((k-6)*.078,.611+.008*sin(k*.91),s,.021);
   beam(tie(i),tie(i+1),.006,0x775232);
  }
 }
 step(.775);
 shell.end=positions.length/3;

 // 半围合的矮篱留出进门小径。石板、柴堆和陶罐随宅地种子变化。
 for(const s of sides){
  let prev;
  for(let j=0;j<=12;j++){
   const a=.384+j*.206,r=.653+.022*random(),x=s*r*sin(a),z=r*cos(a);
   const h=.115+.047*random();
   beam(at(x,z,-.018),at(x,z,h),.016,wood);
   beam(at(x,z,h-.004),at(x,z,h+.002),.011,split);
   if(j%4===0)beam(at(x,z,.092),at(x,z,.111),.018,0xc39a5d);
   if(prev){
    const [u,v]=prev;
    for(const y of [.042,.104])beam(at(u,v,y),at(x,z,y),.01,bark);
    // 篱条在每根桩处交替绕到前后，在接缝处咬入圆木。
    const reed=(t,y,bend)=>at(u+(x-u)*t+(z-v)*bend,v+(z-v)*t-(x-u)*bend,y);
    for(let k=0;k<3;k++){
     const y=.046+.018*k,bend=(k+j)%2?.098:-.098;
     panel(reed(0,y,bend),reed(1,y,-bend),reed(1,y+.013,-bend),reed(0,y+.013,bend),
      k===1?0x815734:0x996b3a,.85+.23*random());
    }
   }
   prev=[x,z];
   if(j%4===0)step(.79+(s>0?.046:0)+.003*j);
  }
 }
 for(let i=0;i<4;i++){
  const x=.018*(i%2?1:-1),z=.335+i*.089;
  slab(x,z,.09+.016*random(),.042,at(x,z,.023)[1]);
 }
 for(let i=0;i<6;i++){
  const x=hand*(.322+.073*(i<3?i-1:i<5?i-3.5:0)),h=i<3?.048:i<5?.111:.171;
  const z=.467+random()*.028;
  beam(at(x,.243,h),at(x,z,h),.037,i%2?wood:bark);
  beam(at(x,z,h),at(x,z+.006,h),.03,0xd8a460);
 }
 step(.901);
 function jar(x,z,r,tone){
  const [u,y,v]=at(x,z,.005);
  const ring=(i,h,w)=>[u+w*r*cos(i*PI/8),y+h*r,v+w*r*sin(i*PI/8)];
  const profile=[[0,.54],[.14,.59],[.78,.94],[1.11,1],[1.26,.99],[1.53,.9],[1.61,.84],
    [1.87,.52],[1.98,.49],[2.05,.59],[2.14,.59],[2.17,.43],[1.91,.41]];
  for(let j=1;j<profile.length;j++)for(let i=0;i<16;i++){
   const a=profile[j-1],b=profile[j];
   const tint=j===4||j===6?0x53271c:j>=12?dark:j>=9?0xb45c36:tone;
   panel(ring(i,...a),ring(i+1,...a),ring(i+1,...b),ring(i,...b),tint,j===1?.55:.97+.045*sin(7*i));
   if(j===5)triangle(ring(i,...a),ring(i+.5,1.52,.919),ring(i+1,...a),0x612915);
   if(j===12)triangle(ring(i,...b),ring(i+1,...b),[u,y+r*1.49,v],0x211610);
  }
 }
 jar(-hand*.329,.291,.091,0xa04d2a);
 jar(-hand*.252,.442,.064,0x64311d);
 step(.955);
 for(const s of sides)for(let i=0;i<5;i++){
  const x=s*(.472+.056*random()),z=-.303+i*.121+.053*(random()-.5);
  boulder(at(x,z,.013),.036+random()*.043,.021+.029*random(),i%2?0x756854:0x93816c);
  boulder(at(x+s*.043,z+.027,.009),.011+random()*.026,.014,0x9a886b);
  if(i%2===0)for(let k=0;k<8;k++){
   const a=x+.014*cos(2.4*k),b=z+.052+.015*sin(2.4*k),h=.039+.05*random();
   triangle(at(a-.005,b,.002),at(a+.006,b,.003),at(a+.043*cos(k*2.4),b+.035*sin(k*2.4),h),
    k%3?0x8e863a:0xb4a151,.75+.28*random());
  }
 }
 jar(-hand*.427,.407,.055,0xb7633f);
 step(1);

 // 施工只移动绘制终点，竣工后再无几何上传。
 return geometry=>{
  let current=-1;
  return progress=>{
   if(progress===current)return;
   current=progress;
   let i=stages.length-1;
   while(i>0&&stages[i][0]>progress)i--;
   geometry.setDrawRange(0,stages[i][1]);
  };
 };
}
