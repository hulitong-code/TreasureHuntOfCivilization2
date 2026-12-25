// 同一串圆形视野同时驱动地表云雾和小地图。坐标精度约为 1/40 个云图像素，
// 从第一次揭雾起就用这套坐标，读档时不会因舍入多探明一块地。
const scale=512;
const invalid=()=>{throw Error('探索记录无效')};

// 每三个字节编码成四个 Base64 字符。常规行军只写与上一点的偏移，
// 换队伍、跳到远处或半径改变时再写绝对坐标和以百分之一为单位的半径。
function encode(points){
 let bytes='';
 const write=n=>{bytes+=String.fromCharCode(n>>>16,n>>>8&255,n&255)};
 for(let i=0;i<points.length;i+=3){
  const x=points[i],z=points[i+1],r=points[i+2];
  const dx=x-points[i-3],dz=z-points[i-2];
  if(r===points[i-1]&&Math.abs(dx)<1024&&Math.abs(dz)<1024){
   write(0x800000|((dx+1024)<<11)|(dz+1024));
  }else{
   write(x<<3|r>>>6);
   write(z<<6|r&63);
  }
 }
 return btoa(bytes);
}

function decode(path,limitX,limitZ){
 if(typeof path!=='string'||path.length%4)invalid();
 let bytes;
 try{bytes=atob(path)}catch{invalid()}
 if(bytes.length*4!==path.length*3)invalid();
 const read=i=>bytes.charCodeAt(i)*65536+bytes.charCodeAt(i+1)*256+bytes.charCodeAt(i+2);
 const points=[];
 let x,z,r;
 for(let i=0;i<bytes.length;i+=3){
  const first=read(i);
  if(first&0x800000){
   if(!i||first&0x400000)invalid();
   x+=(first>>>11&2047)-1024;z+=(first&2047)-1024;
  }else{
   i+=3;
   if(i>=bytes.length)invalid();
   const second=read(i);
   x=first>>>3;z=second>>>6;r=(first&7)<<6|second&63;
  }
  if(x<0||x>limitX||z<0||z>limitZ||!r||r>435)invalid();
  points.push(x,z,r);
 }
 return points;
}

export function createSurvey({minX,maxX,minZ,maxZ}){
 const limitX=Math.round((maxX-minX)*scale),limitZ=Math.round((maxZ-minZ)*scale);
 const layers=[],seen=new Map(),points=[];
 function reveal({x,z},radius){
  const a=Math.round((x-minX)*scale),b=Math.round((z-minZ)*scale);
  const r=Math.round(radius*100);
  // 同一小片土地只在视野扩大时重画。保留先前经过的足迹以重现柔边。
  const key=Math.round(5*a/scale)*2048+Math.round(5*b/scale);
  if((seen.get(key)||0)>=r)return;
  seen.set(key,r);points.push(a,b,r);
  const p={x:minX+a/scale,z:minZ+b/scale};
  for(const layer of layers)layer.paint(p,r/100);
 }
 function attach(reset,paint){
  layers.push({reset,paint});
  reset();
  for(let i=0;i<points.length;i+=3){
   paint({x:minX+points[i]/scale,z:minZ+points[i+1]/scale},points[i+2]/100);
  }
 }
 function restore(path){
  const marks=decode(path,limitX,limitZ);
  seen.clear();points.length=0;
  for(const layer of layers)layer.reset();
  // 各队的位置可能相距很远，只重放确实走过的点，不能在记录之间补线。
  for(let i=0;i<marks.length;i+=3){
   reveal({x:minX+marks[i]/scale,z:minZ+marks[i+1]/scale},marks[i+2]/100);
  }
 }
 return {reveal,attach,snapshot:()=>encode(points),restore};
}
