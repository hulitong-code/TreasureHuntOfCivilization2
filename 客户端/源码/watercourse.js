// 读取生成地图时保留的主河、支流中心线。河面每片共用世界坐标，拼接处流速一致。
const dx=Math.sqrt(3),dz=1.5;
function sample(points,t){
  const s=Math.max(0,Math.min(t,points.length-1));
  const i=Math.min(points.length-2,Math.floor(s));
  return points[i]+(points[i+1]-points[i])*(s-i);
}
const smooth=t=>t*t*(3-2*t);
export function createFlow({channel,halfWidth,branches}){
 return function flow(x,z,waterDepth,out,offset){
  const row=z/dz,col=x/dx;
  const width=sample(halfWidth,row);
  const side=col-sample(channel,row);
  const trend=(sample(channel,row+1.35)-sample(channel,row-1.35))*dx/(2.7*dz);
  const norm=Math.hypot(trend,1);
  let u=trend/norm,v=1/norm;
  for(const b of branches){
   if(row<b.lower-3||row>b.upper+3)continue;
   const d=(col-b.mouth)*b.sideOfRiver;
   if(d<0||d>b.centerline.length-1)continue;
   const distance=Math.abs(row-sample(b.centerline,d));
   if(distance>b.half+1.5)continue;
   const incline=(sample(b.centerline,d+1)-sample(b.centerline,d-1))*dz/(2*dx);
   const blend=smooth(Math.min(1,Math.max(0,(Math.abs(side)-width*.19)/1.85)))*
     smooth(Math.min(1,b.half+1.5-distance));
   const n=Math.hypot(incline,1);
   u=u*(1-blend)-blend*b.sideOfRiver/n;
   v=v*(1-blend)-blend*incline/n;
  }
  const angle=.075*Math.sin(x*1.54+z*.91)+.041*Math.sin(x*2.81-z*2.22);
  const s=Math.sin(angle),c=Math.cos(angle);
  const speed=1+.17*Math.max(0,Math.min(1,(1.72-width)*1.4))+
    .36*(1-smooth(Math.max(0,Math.min(1,waterDepth/.18))));
  const a=speed/Math.max(.01,Math.hypot(u,v));
  out[offset]=a*(u*c-v*s);out[offset+1]=a*(v*c+u*s);
 };
}
