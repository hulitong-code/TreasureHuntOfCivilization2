'use strict';
// 构建期烘焙。保持原模型、骨骼、动画及贴图逐字节不变，新增每顶点四字节。
// 远近两层遮挡分别用于天光和接缝，再保留凸棱和凹槽两个独立的磨损掩码。
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {min,max,abs,sqrt,round,cos,sin}=Math;
const clamp=x=>min(1,max(0,x));
const directions=48,dim=384,scale=dim-6;

function bake(position,normals,indices){
 const count=position.length/3;
 assert.equal(normals.length,position.length);
 const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
 for(let i=0;i<position.length;i++){
  const j=i%3;
  bounds[j]=min(bounds[j],position[i]);
  bounds[j+3]=max(bounds[j+3],position[i]);
 }
 const size=Math.hypot(...bounds.slice(3).map((v,j)=>v-bounds[j]))||1;
 const p=new Float32Array(position.length);
 const depth=new Float32Array(dim*dim),screen=new Float32Array(p.length);
 const weights=new Float32Array(count),occ=new Float32Array(count),near=new Float32Array(count);
 const curvature=new Float32Array(count),degree=new Uint32Array(count),weld=new Uint32Array(count);
 const same=new Map();
 for(let i=0;i<count;i++){
  let key=0;
  for(let j=0;j<3;j++){
   const k=3*i+j;
   p[k]=(position[k]-(bounds[j]+bounds[j+3])*.5)/size;
   key=key*131072+round((p[k]+.5)*131071);
  }
  // UV 接缝的重复顶点共享曲率，硬边上的朝向和受光仍各自计算。
  if(!same.has(key))same.set(key,i);
  weld[i]=same.get(key);
 }
 const triangles=indices??Uint32Array.from({length:count},(_,i)=>i);
 function edge(a,b){
  const i=a*3,j=b*3,x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[j+2]-p[i+2];
  const d2=x*x+y*y+z*z;
  if(d2<1e-14)return;
  const v=(x*(normals[j]-normals[i])+y*(normals[j+1]-normals[i+1])+z*(normals[j+2]-normals[i+2]))/sqrt(d2);
  const k=weld[a],l=weld[b];
  curvature[k]+=v;curvature[l]+=v;degree[k]++;degree[l]++;
 }
 for(let i=0;i<triangles.length;i+=3){
  const a=triangles[i],b=triangles[i+1],c=triangles[i+2];
  edge(a,b);edge(b,c);edge(c,a);
 }
 // 斐波那契球面等面积采样。正交深度图用重心坐标光栅化三角形，双面遮挡。
 for(let pass=0;pass<directions;pass++){
  const theta=pass*2.399963229728653,c=cos(theta),s=sin(theta);
  const z=2*(pass+.5)/directions-1,r=sqrt(1-z*z),nx=r*c,ny=r*s;
  depth.fill(-Infinity);
  for(let i=0;i<p.length;i+=3){
   const x=p[i],y=p[i+1],h=p[i+2];
   screen[i]=scale*(y*c-x*s)+dim/2;
   screen[i+1]=scale*(h*r-z*(x*c+y*s))+dim/2;
   screen[i+2]=scale*(nx*x+ny*y+z*h);
  }
  for(let t=0;t<triangles.length;t+=3){
   const a=3*triangles[t],b=3*triangles[t+1],d=3*triangles[t+2];
   const ax=screen[a],ay=screen[a+1],az=screen[a+2];
   const bx=screen[b],by=screen[b+1],cx=screen[d],cy=screen[d+1];
   const x0=Math.ceil(min(ax,bx,cx)),x1=Math.floor(max(ax,bx,cx));
   const y0=Math.ceil(min(ay,by,cy)),y1=Math.floor(max(ay,by,cy));
   if(x0>x1||y0>y1)continue;
   const u=bx-ax,v=by-ay,w=cx-ax,h=cy-ay;
   const area=u*h-v*w;
   if(abs(area)<1e-6)continue;
   const du=h/area,dv=-v/area,dz=screen[b+2]-az,ez=screen[d+2]-az;
   for(let j=y0;j<=y1;j++){
    let l=(x0-ax)*du-(j-ay)*w/area,m=(x0-ax)*dv+(j-ay)*u/area;
    for(let i=x0;i<=x1;i++,l+=du,m+=dv){
     if(l<0||m<0||l+m>1)continue;
     const k=j*dim+i;
     depth[k]=max(depth[k],az+l*dz+m*ez);
    }
   }
  }
  for(let i=0;i<count;i++){
   const j=3*i;
   const facing=nx*normals[j]+ny*normals[j+1]+z*normals[j+2];
   if(facing<.09)continue;
   weights[i]+=facing;
   const delta=depth[round(screen[j+1])*dim+round(screen[j])]-screen[j+2];
   // 斜面按深度梯度增加偏移，避免平面因像素取整而出现条纹。
   if(delta<.48+.76/facing)continue;
   occ[i]+=facing;
   near[i]+=facing*clamp(1-delta/(scale*.085));
  }
 }
 const output=Buffer.alloc(4*count);
 for(let i=0;i<count;i++){
  const j=weld[i],bend=curvature[j]/max(1,degree[j]),w=max(weights[i],1);
  output[i*4]=round(255*clamp(occ[i]/w));
  output[i*4+1]=round(255*clamp(near[i]/w));
  output[i*4+2]=round(255*clamp(bend*1.7-.04));
  output[i*4+3]=round(255*clamp(-bend*1.7-.04));
 }
 return output;
}

function bakeGLB(bytes){
 assert.equal(bytes.toString('ascii',0,4),'glTF');
 const end=20+bytes.readUInt32LE(12),doc=JSON.parse(bytes.toString('utf8',20,end));
 assert.equal(bytes.readUInt32LE(end+4),0x004e4942);
 const binary=bytes.subarray(end+8);
 const chunks=[binary];
 let offset=binary.length;
 function data(index){
  const a=doc.accessors[index],view=doc.bufferViews[a.bufferView];
  const Constructor={5120:Int8Array,5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
  const width={VEC3:3,SCALAR:1}[a.type],stride=Constructor.BYTES_PER_ELEMENT*width;
  assert.ok(!view.buffer&&!a.sparse&&stride);
  const start=(view.byteOffset||0)+(a.byteOffset||0);
  const packed=view.byteStride||stride;
  if(packed===stride&&!a.normalized)return new Constructor(binary.buffer,binary.byteOffset+start,a.count*width);
  const result=new Float32Array(a.count*width);
  const divisor=a.normalized?(a.componentType===5120?127:255):1;
  for(let i=0;i<a.count;i++){
   const row=new Constructor(binary.buffer,binary.byteOffset+start+packed*i,width);
   for(let j=0;j<width;j++)result[i*width+j]=max(-1,row[j]/divisor);
  }
  return result;
 }
 for(const mesh of doc.meshes)for(const prim of mesh.primitives){
  const attr=prim.attributes;
  assert.ok(attr._WMDETAIL===undefined&&(prim.mode??4)===4);
  const result=bake(data(attr.POSITION),data(attr.NORMAL),prim.indices==null?null:data(prim.indices));
  const view=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:result.length,target:34962})-1;
  attr._WMDETAIL=doc.accessors.push({bufferView:view,componentType:5121,normalized:true,type:'VEC4',count:result.length/4})-1;
  chunks.push(result);offset+=result.length;
 }
 doc.buffers[0].byteLength=offset;
 const json=Buffer.from(JSON.stringify(doc)),n=(json.length+3)&~3,header=Buffer.alloc(n+28,32);
 bytes.copy(header,0,0,20);header.writeUInt32LE(header.length+offset,8);header.writeUInt32LE(n,12);
 json.copy(header,20);header.writeUInt32LE(offset,20+n);header.writeUInt32LE(0x004e4942,24+n);
 return Buffer.concat([header,...chunks]);
}

function buildModel(file,target){
 const src=fs.statSync(file),dst=fs.statSync(target,{throwIfNoEntry:false});
 if(dst&&dst.size>src.size&&dst.mtimeMs>=Math.max(src.mtimeMs,fs.statSync(__filename).mtimeMs))return;
 const bytes=bakeGLB(fs.readFileSync(file));
 fs.writeFileSync(target+'.tmp',bytes);
 fs.renameSync(target+'.tmp',target);
}
module.exports={buildModel,bake,bakeGLB};
