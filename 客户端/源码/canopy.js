import * as T from 'three';
import {drawPlants} from './botany.js';

// 与树干共用模型的几何叶团容易出现硬轮廓。在纹理确认是枝叶的表面加一层细叶。
let atlas,willow;
function fronds(){
 const canvas=document.createElement('canvas');
 canvas.width=256;canvas.height=512;
 const ctx=canvas.getContext('2d');
 let seed=278;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
 for(let j=0;j<15;j++){
  const x=22+rnd()*212,end=211+rnd()*251,phase=rnd()*6;
  ctx.strokeStyle='#716233';ctx.lineWidth=1.1;
  const X=t=>x+16*Math.sin(t*4+phase)+(132-x)*(1-t)**4;
  ctx.beginPath();ctx.moveTo(132,0);
  for(let i=0;i<=32;i++)ctx.lineTo(X(i/32),end*i/32);
  ctx.stroke();
  for(let i=0;i<32;i++){
   const t=i/32,a=X(t),b=end*t,s=(i%2?-1:1)*(.3+.7*rnd());
   ctx.fillStyle=['#344824','#697b38','#7c9041','#adb95e'][Math.floor(4*rnd())];
   ctx.beginPath();ctx.moveTo(a,b);
   ctx.quadraticCurveTo(a+s*17,b+8,a+s*19,b+25+rnd()*20);
   ctx.quadraticCurveTo(a+s*6,b+16,a,b);ctx.fill();
  }
 }
 return canvas;
}
export function canopyDetail(id,geometry,material,frame,wind){
 const {position,uv,normal}=geometry.attributes;
 if(!material.map||!uv||!normal)return;
 const pine=id==='ridgepine'||id==='mountainpine',hanging=id==='waterwillow'||id==='willowbank';
 const probe=document.createElement('canvas');
 probe.width=probe.height=256;
 const context=probe.getContext('2d');
 context.drawImage(material.map.image,0,0,256,256);
 const albedo=context.getImageData(0,0,256,256).data;
 const rot=new T.Matrix3().getNormalMatrix(frame);
 const p=new T.Vector3(),n=new T.Vector3(),coords=[],colors=[],uvs=[],index=[],normals=[],weights=[];
 let seed=35209;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
 const sparse=id==='willowbank';
 for(let i=0;i<(sparse?3400:1800)&&index.length<6*(sparse?690:510);i++){
  const k=Math.floor(rnd()*position.count);
  p.fromBufferAttribute(position,k).applyMatrix4(frame);
  if(p.y<(sparse?.34:.24))continue;
  n.fromBufferAttribute(normal,k).applyMatrix3(rot).normalize();
  const a=(Math.floor(uv.getX(k)*255)+256*Math.floor(uv.getY(k)*255))*4;
  if(pine?albedo[a+1]<albedo[a]:albedo[a+1]<albedo[a]*(sparse?.87:.96)||albedo[a+1]<albedo[a+2]*1.15)continue;
  if(hanging&&n.y>.55)continue;
  const tile=hanging?0:pine?4+i%2:i%4;
  const start=coords.length/3,phi=Math.atan2(n.z,n.x)+rnd()*1.24-.62;
  const co=Math.cos(phi),si=Math.sin(phi),size=.039+rnd()*.055;
  const droop=hanging?.085+rnd()*.246:size*(.94*rnd()-.2);
  const push=hanging?.013:size*(.72+.45*rnd());
  const strength=.69+.48*rnd();
  for(const [t,v] of [[-1,0],[1,0],[1,1],[-1,1]]){
   const d=(v-.22)*push,x=p.x+co*d-si*t*size,y=p.y-droop*v+.022,z=p.z+si*d+co*t*size;
   coords.push(x,y,z);normals.push(n.x*.57,.86,n.z*.57);
   const c=strength*(.57+.53*p.y)*(v?.97:.78);
   colors.push(c*(pine?.74:.88),c,c*.95);
   weights.push(x+z,y,Math.max(.03,y*y+.31*v));
   if(hanging)uvs.push((t+1)*.5,1-v);
   else uvs.push((tile%4+.5+t*.477)/4,(3-Math.floor(tile/4)+.976-.952*v)/4);
  }
  index.push(start,start+1,start+2,start,start+2,start+3);
 }
 if(!index.length)return;
 const mesh=new T.BufferGeometry();
 for(const [key,array,stride] of [['position',coords,3],['normal',normals,3],['uv',uvs,2],['color',colors,3],['branch',weights,3]])
  mesh.setAttribute(key,new T.Float32BufferAttribute(array,stride));
 mesh.setIndex(index);
 const map=hanging?(willow??=new T.CanvasTexture(fronds())):(atlas??=new T.CanvasTexture(drawPlants()));
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const leaves=new T.MeshLambertMaterial({vertexColors:true,map,alphaTest:.35,side:T.DoubleSide});
 leaves.onBeforeCompile=shader=>{
  wind(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
   '#include <normal_fragment_begin>\nnormal*=faceDirection;totalEmissiveRadiance+=.075*diffuseColor.rgb;');
 };
 return {geometry:mesh,material:leaves,frame:new T.Matrix4(),detail:true};
}
