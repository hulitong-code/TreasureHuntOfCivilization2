import {paintRidges} from './homeland-atlas-relief.js';

// 大舆图与行军共用高程。近邻坡面决定明暗，较远的山势决定底色。
// 纸纹不使用地标的随机序列，打开舆图不会改变当局的布局。
const {abs,min,max,round,floor}=Math;
const clamp=t=>t<0?0:t>1?1:t;
function smooth(t){
 t=clamp(t);
 return t*t*(3-2*t);
}

function paperNoise(){
 let n=89601243;
 const values=Float32Array.from({length:65536},()=>{
  n^=n<<13;n^=n>>>17;n^=n<<5;
  return n/2147483648;
 });
 return (x,y)=>{
  const u=floor(x),v=floor(y),a=u&255,b=(u+1)&255,c=(v&255)<<8,d=((v+1)&255)<<8;
  const dx=smooth(x-u),dy=smooth(y-v);
  return (values[c+a]*(1-dx)+values[c+b]*dx)*(1-dy)+(values[d+a]*(1-dx)+values[d+b]*dx)*dy;
 };
}

// 用两次滑动均值去掉地块边界与微小碎石造成的噪点。
function soften(source,tmp,target,w,h,r){
 r=min(w-1,h-1,r);
 const factor=1/(2*r+1);
 for(let y=0;y<h;y++){
  const start=y*w,end=start+w-1;
  let value=source[start]*(r+1);
  for(let x=1;x<=r;x++)value+=source[start+x];
  for(let k=start;k<=end;k++){
   tmp[k]=value*factor;
   value+=source[min(k+r+1,end)]-source[max(k-r,start)];
  }
 }
 const sums=new Float64Array(w);
 for(let x=0;x<w;x++)sums[x]=tmp[x]*(r+1);
 for(let y=1;y<=r;y++)for(let x=0;x<w;x++)sums[x]+=tmp[y*w+x];
 for(let y=0;y<h;y++){
  const add=min(h-1,y+r+1)*w,remove=max(0,y-r)*w;
  for(let x=0;x<w;x++){
   target[y*w+x]=sums[x]*factor;
   sums[x]+=tmp[add+x]-tmp[remove+x];
  }
 }
}

// 远山底色只需按地貌区采样。使用同一局真实林地和湿地的分布调色。
function hypsometry(land,w,h,pixels){
 const {minX,maxX,minZ,maxZ}=land.bounds;
 const cols=161,rows=round((maxZ-minZ)/(maxX-minX)*(cols-1))+1;
 const hills=new Float32Array(cols*rows),temp=new Float32Array(hills.length);
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const x=minX+(maxX-minX)*i/(cols-1),z=minZ+(maxZ-minZ)*j/(rows-1);
  const kind=land.biome(x,z);
  hills[j*cols+i]=max(.16,land.ground(x,z))+(kind==='forest'?.12:kind==='marsh'?.06:0);
 }
 soften(hills,temp,hills,cols,rows,4);
 soften(hills,temp,hills,cols,rows,3);
 // 在最终着色前复用图像的红色通道，避免再分配整张图大小的浮点数组。
 for(let j=0;j<h;j++){
  const v=(j+.5)*(rows-1)/h,row=floor(v),f=v-row;
  for(let i=0;i<w;i++){
   const u=(i+.5)*(cols-1)/w,col=floor(u),t=u-col,k=row*cols+col;
   const a=hills[k]*(1-t)+hills[k+1]*t,b=hills[k+cols]*(1-t)+hills[k+cols+1]*t;
   pixels[4*(j*w+i)]=96*((1-f)*a+f*b);
  }
 }
}

function topography(ctx,land,w,h){
 const bounds=land.bounds,dx=(bounds.maxX-bounds.minX)/w,dz=(bounds.maxZ-bounds.minZ)/h;
 const noise=paperNoise(),count=w*h;
 const surface=new Float32Array(count),ranges=new Float32Array(count),scratch=new Float32Array(count);
 const image=ctx.createImageData(w,h),pixels=image.data;
 const scale=1/max(dx,dz);
 for(let j=0;j<h;j++){
  const z=bounds.minZ+(j+.5)*dz;
  for(let i=0;i<w;i++){
   const x=bounds.minX+(i+.5)*dx,k=j*w+i;
   const y=land.ground(x,z);
   surface[k]=max(.16,y);
  }
 }
 soften(surface,scratch,surface,w,h,max(1,round(scale*.49)));
 soften(surface,scratch,ranges,w,h,max(1,round(scale*1.55)));
 soften(ranges,scratch,ranges,w,h,max(1,round(scale*1.47)));
 hypsometry(land,w,h,pixels);
 // 顺坡向前后取样，让细沟自然汇入谷地，宽谷只保留很浅的纸纹。
 const reach=max(1,round(scale*1.2));
 for(let j=0;j<h;j++){
  const z=bounds.minZ+(j+.5)*dz;
  const n=max(0,j-reach)*w,s=min(h-1,j+reach)*w;
  for(let i=0;i<w;i++){
   const k=j*w+i,x=bounds.minX+(i+.5)*dx;
   const rough=smooth((pixels[k*4]/96*.66+ranges[k]*.34-.29)*1.45);
   const u=x*.87+z*.5,v=z*.87-x*.5;
   const bend=noise(.195*u,.19*v);
   const gx=ranges[j*w+min(w-1,i+reach)]-ranges[j*w+max(0,i-reach)];
   const gz=ranges[s+i]-ranges[n+i];
   const X=x*.48+bend*.77,Z=z*.46+noise(.18*x,.22*z)*.83;
   const folds=.48*noise(X,Z)+.26*(noise(X-gx,Z-gz)+noise(X+gx,Z+gz));
   const cuts=noise(u*.94+folds*.69,v*.63+bend);
   const ridge=.54*(.36-abs(folds))+.24*(.39-abs(cuts));
   const grain=noise(2.3*u,2.7*v);
   scratch[k]=surface[k]*.57+(.026+rough)*ridge+.038*grain*rough;
   pixels[k*4+3]=round(clamp(.5+grain*.5)*255);
  }
 }
 const r=max(1,round(scale*.29)),a=max(1,round(scale*.94));
 for(let j=0;j<h;j++){
  const offset=j*w,up=max(0,j-r)*w,down=min(h-1,j+r)*w;
  const north=max(0,j-a)*w,south=min(h-1,j+a)*w;
  for(let i=0;i<w;i++){
   const k=offset+i,p=k*4;
   const relief=ranges[k],height=surface[k];
   const direct=(scratch[offset+min(w-1,i+r)]-scratch[offset+max(0,i-r)])*.82+
     scratch[down+i]-scratch[up+i];
   const ambient=(ranges[offset+min(w-1,i+a)]-ranges[offset+max(0,i-a)])*.82+
     ranges[south+i]-ranges[north+i];
   const slope=direct*1.85+ambient*.44;
   const light=slope/(.7+abs(slope));
   const u=i*dx,v=j*dz;
   const wash=noise(u*.077+v*.024,v*.077-u*.024);
   const tint=noise(.36*u+.12*v,.36*v-.12*u);
   const tooth=pixels[p+3]/127.5-1;
   const texture=wash*5+tint*4+tooth*4;
   const mountain=pixels[p]/96;
   const altitude=(height*.08+relief*.19+mountain*.73)+wash*.083+tint*.047;
   // 嵩山深岭偏苍青，黄河北岸和西侧丘陵偏黄绿。
   const east=smooth((i/w-.51)/.30)*smooth((j/h-.41)/.27);
   const foothill=smooth((altitude-.28)*1.39);
   const high=smooth((altitude-.68)*.78)*(.42+.58*east);
   const damp=clamp((relief-height)*.75);
   const shade=light*(.27+.57*smooth((mountain-.18)*1.78))*(1-.39*smooth((height-.56)*.92));
   const shine=max(0,shade),shadow=min(0,shade);
   pixels[p]=248-73*foothill-89*high+shine*93+shadow*104+texture-damp*12;
   pixels[p+1]=227-43*foothill-60*high+shine*80+shadow*104+texture-damp*9;
   pixels[p+2]=171-47*foothill-31*high+shine*59+shadow*57+texture-damp*5;
   pixels[p+3]=255;
   surface[k]+=(scratch[k]-.57*height)*.67;
  }
 }
 paintRidges(image,surface,scale);
 ctx.putImageData(image,0,0);
}

function waterways(ctx,land,w,h){
 if(!land.rivers?.length)return;
 const {minX,maxX,minZ,maxZ}=land.bounds;
 const sx=w/(maxX-minX),sz=h/(maxZ-minZ);
 const channels=land.rivers.map(({points,width})=>{
  const rim=new Path2D(),left=new Path2D(),current=new Path2D(),bank=[],other=[];
  // 按实际断面向两侧偏移。小支流压细，保留曲岸和苇湾的局部展宽。
  for(let i=0;i<points.length;i++){
   const {x,z,radius=width*.5}=points[i];
   const a=points[max(0,i-1)],b=points[min(i+1,points.length-1)];
   const u=b.x-a.x,v=b.z-a.z;
   const ratio=.38+.59*smooth((radius-.56)/.65);
   const r=radius*ratio/(Math.hypot(u,v)||1);
   const X=(x-minX)*sx,Y=(z-minZ)*sz,dx=v*r*sx,dy=-u*r*sz;
   bank.push([X+dx,Y+dy]);other.push([X-dx,Y-dy]);
   left.lineTo(X+dx*.74,Y+dy*.74);current.lineTo(X+dx*.2,Y+dy*.2);
  }
  bank.push(...other.reverse());
  for(let i=0;i<bank.length;i++){
   const [x,y]=bank[i],[u,v]=bank[(i+1)%bank.length];
   rim.quadraticCurveTo(x,y,(x+u)/2,(y+v)/2);
  }
  rim.closePath();
  return {rim,left,current,width};
 });
 ctx.save();
 ctx.lineJoin=ctx.lineCap='round';
 // 分层描绘全水系，让支流和干流在河口处连成一体。
 for(const [extra,ink] of [[.77,'#fff2bdc9'],[.22,'#245c6c']]){
  ctx.strokeStyle=ink;
  ctx.lineWidth=extra*sx;
  for(const {rim} of channels)ctx.stroke(rim);
 }
 ctx.fillStyle='#398c97';
 for(const {rim} of channels)ctx.fill(rim);
 ctx.lineWidth=max(.5,.13*sx);
 for(const {left,current,width} of channels)if(width>1.5){
  ctx.strokeStyle='#c7f8e47d';
  ctx.setLineDash([4*sx,11*sx,1.8*sx,17*sx]);
  ctx.stroke(left);
  ctx.strokeStyle='#ddf7e5a0';
  ctx.setLineDash([1.74*sx,6.2*sx,.78*sx,16*sx,2.33*sx,11*sx]);
  ctx.stroke(current);
 }
 ctx.restore();
}

export function paintAtlasPaper(ctx,land,width,height){
 topography(ctx,land,width,height);
 waterways(ctx,land,width,height);
}
