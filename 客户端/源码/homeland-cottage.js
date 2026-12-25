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
 const stair=at(0,.235),rise=Math.max(.018,(level-stair[1])*.69);
 stair[1]+=rise*.5-.013;
 block(stair,.251,rise+.026,.098,0xae9470);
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
 const roof=(x,t,s,dy=0)=>p(x,.618-.298*t+.012*cos(11*x)*(t-.76)+dy,mid+s*.345*t);
 for(let j=0;j<9;j++){
  const x=(j-4)*.112;
  for(const s of sides)beam(roof(x,0,s,-.015),roof(x,1.04,s,-.023),.014,split);
  step(.342+.01*j);
 }
 for(const s of sides){
  for(let j=0;j<3;j++){
   const start=(2-j)/3,h=.019*j;
   for(let i=0;i<36;i++){
    const a=(i-18)*.027,b=a+.027,t=start+.373+random()*.049;
    const end=h-.009,k=.69+.54*random();
    const left=roof(a,t,s,end),right=roof(b,t,s,end);
    panel(roof(a,start,s,h),left,right,roof(b,start,s,h),straw,k);
    panel(left,roof(a,t,s,end-.033),roof(b,t,s,end-.033),right,0x91562a,k);
    const reed=a+random()*.014;
    triangle(roof(reed,start,s,h+.002),roof(reed+.004,t+.026,s,end+.002),
     roof(reed+.011,t+.009,s,end+.002),i%3?0xe8be78:0x8e602d,k);
    if(i%6===5)step(.426+(s>0?.168:0)+j*.056+i*.0015);
   }
  }
  for(const x of [-.48,.48])beam(roof(x,0,s,.036),roof(x,1.071,s,-.005),.013,wood);
  for(const x of [-.39,.39])beam(roof(x,-.195,s,.033),roof(x,.39,s,.041),.014,bark);
 }
 beam(p(-.52,.667,mid),p(.52,.667,mid),.027,0x945c2e);
 for(const x of [-.39,-.126,.126,.39])beam(p(x-.016,.667,mid),p(x+.016,.667,mid),.031,flax);
 step(.775);
 shell.end=positions.length/3;

 // 半围合的矮篱留出进门小径。石板、柴堆和陶罐随宅地种子变化。
 for(const s of sides){
  let prev;
  for(let j=0;j<=12;j++){
   const a=.384+j*.206,x=s*.665*sin(a),z=.665*cos(a);
   beam(at(x,z,-.018),at(x,z,.12+.038*random()),.016,wood);
   for(const h of [.049,.099])if(prev)beam(at(...prev,h),at(x,z,h),.01,bark);
   prev=[x,z];
   if(j%4===0)step(.79+(s>0?.046:0)+.003*j);
  }
 }
 for(let i=0;i<4;i++){
  const x=.018*(i%2?1:-1),z=.335+i*.089;
  block(at(x,z,.016),.163+.046*random(),.018,.079,i%2?0xa0927b:0xbaaa8e);
 }
 for(let i=0;i<6;i++){
  const x=hand*(.322+.073*(i<3?i-1:i<5?i-3.5:0)),h=i<3?.048:i<5?.111:.171;
  const z=.467+random()*.028;
  beam(at(x,.243,h),at(x,z,h),.037,i%2?wood:bark);
  beam(at(x,z,h),at(x,z+.006,h),.03,0xd8a460);
 }
 step(.901);
 function jar(x,z,r,tone){
  const [u,y,v]=at(x,z,.012);
  const ring=(i,h,w)=>[u+w*r*cos(i*PI/5),y+h*r,v+w*r*sin(i*PI/5)];
  const profile=[[0,.62],[1.1,1],[1.65,.84],[1.96,.53],[2.13,.64],[2.19,.43]];
  for(let j=1;j<profile.length;j++)for(let i=0;i<10;i++){
   const a=profile[j-1],b=profile[j];
   panel(ring(i,...a),ring(i+1,...a),ring(i+1,...b),ring(i,...b),j===5?split:tone);
   if(j===5)triangle(ring(i,...b),ring(i+1,...b),[u,y+r*1.98,v],dark);
  }
 }
 jar(-hand*.329,.291,.091,0xa04d2a);
 jar(-hand*.252,.442,.064,0x64311d);
 step(.955);
 for(const s of sides)for(let i=0;i<5;i++){
  boulder(at(.511*s,-.31+i*.125,.024),.047+random()*.024,.041,0x908672);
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
