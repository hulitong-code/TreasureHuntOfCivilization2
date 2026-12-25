import fs from 'node:fs'
import {createRequire} from 'module'
import * as mikk from 'three/examples/jsm/libs/mikktspace.module.js'
const require=createRequire(import.meta.url),sharp=require('sharp');
const b=fs.readFileSync(new URL('./Meshy.glb',import.meta.url)),head=JSON.parse(b.subarray(20,20+b.readUInt32LE(12))),buffer=b.subarray(28+b.readUInt32LE(12));
const chunk=i=>{const view=head.bufferViews[i];return buffer.subarray(view.byteOffset,view.byteOffset+view.byteLength)}
const arr=(i,typ=Float32Array)=>new typ(Uint8Array.from(chunk(i)).buffer);
const pos=arr(0),norm=arr(1),uv=arr(2),tri=arr(3,Uint32Array),N=pos.length/3;
const clamp=a=>Math.max(0,Math.min(1,a));
function smooth(s,e,x){const t=clamp((x-s)/(e-s));return t*t*(3-2*t)}
const orig=pos.slice();
// Smooth stray flyaways by matching seam duplicates and adjusting locally in object space.
const weld=new Map(),pair=Uint32Array.from({length:N},(_,j)=>j),neighbors=new Map();
for(let j=0;j<N;j++){
 if(pos[3*j+1]<1.39)continue;
 let id=pos.slice(3*j,3*j+3).join();
 if(!weld.has(id)){weld.set(id,j);neighbors.set(j,new Set())}
 pair[j]=weld.get(id);
}
for(let i=0;i<tri.length;i+=3){
 let f=tri.subarray(i,i+3).map(x=>pair[x]);
 for(let a of f)for(let c of f)if(a!==c&&neighbors.has(a))neighbors.get(a).add(c)
}
function soft(x,y,z){
 const w=Math.abs(x);
 return smooth(.064,.079,w)*smooth(1.49,1.527,y)*smooth(1.59,1.571,y)*smooth(.033,.01,z)*smooth(-.033,-.005,z)*.61+
 smooth(.021,.009,w)*smooth(1.519,1.532,y)*smooth(1.541,1.53,y)*smooth(.103,.122,z)*.12+
 smooth(.045,.017,w)*smooth(1.419,1.425,y)*smooth(1.46,1.432,y)*smooth(.078,.10,z)*.31
}
for(let t=0;t<7;t++){
 const prev=pos.slice();
 for(let j of weld.values()){
 const w=soft(orig[j*3],orig[j*3+1],orig[j*3+2]);
 if(w<=0)continue;
 const nb=neighbors.get(j); if(!nb.size)continue;
 for(let d=0;d<3;d++){
 let v=0;for(let k of nb)v+=prev[3*k+d];
 pos[j*3+d]=prev[3*j+d]*(1-w)+w*v/nb.size;
 }
 }
}
for(let j=0;j<N;j++)if(pair[j]!==j)pos.set(pos.subarray(pair[j]*3,pair[j]*3+3),3*j);
for(let j=0;j<N;j++){
 let x=pos[j*3], y=pos[j*3+1],z=pos[j*3+2];
 let rim=smooth(1.502,1.525,y)*smooth(1.587,1.566,y)*smooth(.017,.001,z)*smooth(-.03,-.002,z);
 pos[j*3]-=Math.sign(x)*rim*Math.max(0,Math.abs(x)-.069)*.98;
 let tuft=smooth(.023,.01,Math.abs(x))*smooth(.079,.098,z)*smooth(1.402,1.415,y);
 pos[j*3+1]+=tuft*Math.max(0,1.431-y)*.73;
}
const sums=new Float32Array(norm.length);
for(let i=0;i<tri.length;i+=3){
 let a=tri[i]*3,c=tri[i+1]*3,d=tri[i+2]*3;
 if(pos[a+1]<1.4)continue;
 const [u,v,w]=[0,1,2].map(j=>pos[c+j]-pos[a+j]),[x,y,z]=[0,1,2].map(j=>pos[d+j]-pos[a+j]);
 for(let k of [a,c,d]){let p=pair[k/3]*3;sums[p]+=v*z-w*y;sums[p+1]+=w*x-u*z;sums[p+2]+=u*y-v*x}
}
for(let j=0;j<N;j++){
 const w=Math.min(1,soft(...orig.subarray(j*3,j*3+3))*3.8);
 if(!w)continue;let p=pair[j]*3,mag=Math.hypot(...sums.subarray(p,p+3));if(mag<1e-12)continue;
 for(let i=0;i<3;i++)norm[j*3+i]=norm[j*3+i]*(1-w)+sums[p+i]/mag*w;
 mag=Math.hypot(...norm.subarray(3*j,3*j+3));
 for(let i=0;i<3;i++)norm[j*3+i]/=mag
}
// Identify head UV patches. Pack the second UV set for the face, keeping the source PBR UVs.
const dsu=Uint32Array.from({length:N},(_,j)=>j),root=a=>dsu[a]===a?a:dsu[a]=root(dsu[a]);
const face=[],body=[],ids=new Set();
for(let i=0;i<tri.length;i+=3){
 const [a,c,d]=tri.subarray(i,i+3);
 if([a,c,d].some(j=>pos[3*j+1]>1.403&&pos[3*j+1]<1.676&&pos[3*j+2]>-.023&&Math.abs(pos[3*j])<.102)){
  face.push(a,c,d);ids.add(a);ids.add(c);ids.add(d);dsu[root(a)]=dsu[root(c)]=root(d)
 }else body.push(a,c,d)
}
let groups={};
for(let i of ids){
 let g=groups[root(i)]??={x0:1e6,y0:1e6,x1:-1,y1:-1,list:[]};
 const x=uv[2*i]*4096,y=uv[2*i+1]*4096;
 g.x0=Math.min(g.x0,x);g.y0=Math.min(g.y0,y);g.x1=Math.max(g.x1,x);g.y1=Math.max(g.y1,y);g.list.push(i)
}
const patches=Object.values(groups).sort((a,c)=>(c.y1-c.y0)-(a.y1-a.y0));
const W=2048,pad=9,atlasUV=new Float32Array(uv.length);
let scale=3.6;
for(;scale>=.5;scale-=.05){
 let x=0,y=0,row=0;
 for(const g of patches){
  let w=Math.ceil((g.x1-g.x0)*scale)+pad*2,h=Math.ceil((g.y1-g.y0)*scale)+pad*2;
  if(x+w>W){y+=row;row=0;x=0}
  row=Math.max(row,h);
  for(let i of g.list){atlasUV[2*i]=(x+pad+(uv[2*i]*4096-g.x0)*scale)/W;atlasUV[2*i+1]=(y+pad+(uv[2*i+1]*4096-g.y0)*scale)/W}
  x+=w;
 }
 if(y+row<=W){console.log('head atlas',patches.length,scale,face.length/3);break}
}
if(scale<.5)throw Error('atlas overflow')
const old=await sharp(chunk(5)).removeAlpha().raw().toBuffer();
const src=await sharp(fs.readFileSync(new URL('../参考/大禹头部.png',import.meta.url))).removeAlpha().raw().toBuffer();
const paint=Buffer.alloc(W*W*3),mask=new Uint8Array(W*W);
function sample(texture,w,x,y,k){
 x=Math.min(w-1.001,Math.max(0,x));y=Math.min(w-1.001,Math.max(0,y));
 const a=Math.floor(x),b=Math.floor(y),q=x-a,t=y-b,o=3*(a+b*w)+k;
 return (texture[o]*(1-q)+texture[o+3]*q)*(1-t)+(texture[o+3*w]*(1-q)+texture[o+3*(w+1)]*q)*t
}
function map(y,points){
 for(let i=1;i<points.length;i++)if(points[i][0]>=y){
  const [y0,u0]=points[i-1],[y1,u1]=points[i];return u0+(u1-u0)*(y-y0)/(y1-y0)
 }return points[points.length-1][1]
}
const Y=[[-100,-200],[252,198],[393,365],[520,535],[568,601],[652,717],[688,768],[724,811],[753,850],[780,881],[824,944],[927,1082],[1005,1218],[1120,1260]];
const X=[[170,1.32],[395,1.33],[565,1.34],[666,1.34],[758,1.35],[818,1.36],[935,1.34],[1100,1.25]];
for(let i=0;i<face.length;i+=3){
 const [a,c,d]=face.slice(i,i+3);
 const [ax,ay,cx,cy,dx,dy]=[a,c,d].flatMap(j=>[atlasUV[j*2]*W-.5,atlasUV[j*2+1]*W-.5]);
 const det=(cx-ax)*(dy-ay)-(dx-ax)*(cy-ay);
 if(Math.abs(det)<1e-8)continue;
 const xmin=Math.floor(Math.min(ax,cx,dx)), xmax=Math.ceil(Math.max(ax,cx,dx)),ymin=Math.floor(Math.min(ay,cy,dy)),ymax=Math.ceil(Math.max(ay,cy,dy));
 for(let iy=ymin;iy<=ymax;iy++)for(let ix=xmin;ix<=xmax;ix++){
  const wc=((ix-ax)*(dy-ay)-(iy-ay)*(dx-ax))/det,wd=((cx-ax)*(iy-ay)-(cy-ay)*(ix-ax))/det,wa=1-wc-wd;
  if(Math.min(wa,wc,wd)<-1e-5)continue;
  const lerp=(array,n,h)=>array[a*n+h]*wa+array[c*n+h]*wc+array[d*n+h]*wd;
  const x=lerp(pos,3,0),y=lerp(pos,3,1),z=lerp(pos,3,2),u=4096*lerp(uv,2,0)-.5,v=4096*lerp(uv,2,1)-.5;
  const k=2844.444*2.8/(2.8-z+.00072),xp=(x-.00069)*k,yp=512+(1.59-y)*k;
  const ty=map(yp,Y),tx=map(yp,[[200,627],[401,634],[568,638],[689,640],[755,639],[950,634]])+xp*map(yp,X);
  let blend=smooth(.024,.074,z)*smooth(1.419,1.449,y)*smooth(1.67,1.638,y)*smooth(247,180,Math.abs(xp));
  if(yp>770)blend*=smooth(231,178,Math.abs(xp))*smooth(1.424,1.46,y);
  const hair= smooth(.066,.079,Math.abs(x))*smooth(1.50,1.531,y)*smooth(1.607,1.572,y)*smooth(.013,.001,z);
  const o=(iy*W+ix);mask[o]=1;
  for(let ch=0;ch<3;ch++){
   let r=sample(old,4096,u,v,ch);
   r=r*(1-hair*.79)+[43,29,22][ch]*hair*.79;
   const value=sample(src,1254,tx,ty,ch);
   paint[o*3+ch]=Math.round(Math.min(255,r*(1-blend)+value*blend*[1.01,1.015,1.04][ch]));
  }
 }
}
for(let round=1;round<=8;round++)for(let o=W+1;o<W*(W-1)-1;o++)if(mask[o]===round){
 for(const d of [1,-1,W,-W])if(!mask[o+d]){
  mask[o+d]=round+1;paint[(o+d)*3]=paint[3*o];paint[(o+d)*3+1]=paint[3*o+1];paint[(o+d)*3+2]=paint[3*o+2]
 }
}
const atlas=await sharp(paint,{raw:{width:W,height:W,channels:3}}).png().toBuffer();
await mikk.ready;
function expand(a,n){let out=new Float32Array(tri.length*n);for(let i=0;i<tri.length;i++)for(let j=0;j<n;j++)out[i*n+j]=a[tri[i]*n+j];return out}
const tangent=mikk.generateTangents(expand(pos,3),expand(norm,3),expand(uv,2));
const tan=new Float32Array(N*4);
for(let i=0;i<tri.length;i++){
 const j=tri[i],x=tangent[4*i],y=tangent[4*i+1],z=tangent[4*i+2];let len=Math.hypot(x,y,z);
 if(len>1e-6){tan[4*j]=x/len;tan[4*j+1]=y/len;tan[4*j+2]=z/len;tan[4*j+3]=-tangent[4*i+3]}
}
for(let j=0;j<N;j++)if(Math.abs(tan[4*j+3])!==1){tan[4*j]=1;tan[4*j+3]=1}
const bin=[],json={asset:{version:'2.0',generator:'Meshy 7.5 / Dayu portrait UV / MikkTSpace'},scene:0,scenes:[{name:'Dayu',nodes:[0]}],nodes:[{name:'Dayu',mesh:0}],meshes:[{name:'Dayu',primitives:[]}],materials:[head.materials[0],structuredClone(head.materials[0])],textures:structuredClone(head.textures),samplers:head.samplers,images:[],buffers:[],bufferViews:[],accessors:[]};
json.materials[0].name='Dayu · Hemp and leather';json.materials[1].name='Dayu · Portrait';
let length=0;
function add(bytes,target){
 let b=Buffer.isBuffer(bytes)?bytes:Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const id=json.bufferViews.length;json.bufferViews.push({buffer:0,byteLength:b.length,byteOffset:length,target});const gap=(4-b.length%4)%4;
 bin.push(b,Buffer.alloc(gap));length+=b.length+gap;return id
}
function accessor(arr,size,idx=false,bounds=false){
 const id=json.accessors.length,a={bufferView:add(arr,idx?34963:34962),componentType:idx?5125:5126,count:arr.length/size,type:size===1?'SCALAR':'VEC'+size};
 if(bounds){
 a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];for(let i=0;i<arr.length;i++){a.min[i%3]=Math.min(a.min[i%3],arr[i]);a.max[i%3]=Math.max(a.max[i%3],arr[i])}
 }
 json.accessors.push(a);return id
}
for(const [material,indices] of [body,face].entries()){
 const used=Array.from(new Set(indices)),map=new Map(used.map((k,i)=>[k,i]));
 const take=(a,n)=>{let out=new Float32Array(used.length*n);used.forEach((u,j)=>{for(let d=0;d<n;d++)out[j*n+d]=a[u*n+d]});return out};
 let attr={POSITION:accessor(take(pos,3),3,false,true),NORMAL:accessor(take(norm,3),3),TANGENT:accessor(take(tan,4),4),TEXCOORD_0:accessor(take(uv,2),2)};
 if(material===1)attr.TEXCOORD_1=accessor(take(atlasUV,2),2);
 json.meshes[0].primitives.push({attributes:attr,indices:accessor(Uint32Array.from(indices,k=>map.get(k)),1,true),material})
}
for(const image of head.images)json.images.push({...image,bufferView:add(chunk(image.bufferView))});
json.images.push({bufferView:add(atlas),mimeType:'image/png',name:'Portrait detail'});json.textures.push({source:3,sampler:head.textures[1].sampler});json.materials[1].pbrMetallicRoughness.baseColorTexture={index:3,texCoord:1};
json.buffers=[{byteLength:length}];
const js=Buffer.from(JSON.stringify(json)),padding=Buffer.alloc((4-js.length%4)%4,32),size=js.length+padding.length;
const ints=(...a)=>Buffer.from(Uint32Array.from(a).buffer);
fs.writeFileSync(new URL('./Dayu-rebaked.glb',import.meta.url),Buffer.concat([ints(0x46546c67,2,28+size+length,size,0x4e4f534a),js,padding,ints(length,0x004e4942),...bin]));
