// 禹和木耒换模型时执行。保留原始顶点、骨架、绑定矩阵和材质，网页运行时无需额外解码器。
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const sharp=require('node:module').createRequire(path.resolve(__dirname,'../../源码/package.json'))('sharp');
const align=n=>(n+3)&~3;

async function pack(source,output,profiles){
 const data=fs.readFileSync(path.resolve(__dirname,source)),end=20+data.readUInt32LE(12);
 assert.equal(data.toString('ascii',0,4),'glTF');
 const doc=JSON.parse(data.subarray(20,end)),bin=data.subarray(end+8);
 assert.equal(doc.images.length,profiles.length);
 assert.equal(doc.bufferViews.length,doc.accessors.length+doc.images.length);
 const parts=doc.bufferViews.map(v=>bin.subarray(v.byteOffset,v.byteOffset+v.byteLength));
 const omitted=new Set();
 function floats(a){
  const bytes=parts[a.bufferView];
  assert.equal(a.componentType,5126);
  return new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
 }
 // 网页只需要上身的动态轨道。其余动作完整保存在 Meshy 的骨骼源文件里。
 for(const clip of doc.animations||[]){
  const retained=new Set(),samplers=[];
  clip.channels=clip.channels.filter(channel=>{
   const {path,node}=channel.target;
   const bone=doc.nodes[node].name.split(':').at(-1);
   if(!(path==='rotation'&&/^(Spine[12]?|Head|Neck|(Right|Left)(Shoulder|Arm|ForeArm))$/.test(bone)||
     path==='translation'&&bone==='Hips'))return false;
   const sampler=clip.samplers[channel.sampler];
   retained.add(sampler.input);retained.add(sampler.output);
   channel.sampler=samplers.push(sampler)-1;
   return true;
  });
  for(const {input,output} of clip.samplers){
   if(!retained.has(input))omitted.add(input);
   if(!retained.has(output))omitted.add(output);
  }
  clip.samplers=samplers;
 }
 for(const {indices,attributes:attrs,material} of doc.meshes[0].primitives){
  const mat=doc.materials[material],pbr=mat.pbrMetallicRoughness;
  // 服装的第二套 UV 全零。脸部仍用两套，木耒的平色材质不采样纹理。
  if(attrs.TEXCOORD_1!=null&&!floats(doc.accessors[attrs.TEXCOORD_1]).some(Boolean)){
   assert.equal(pbr.baseColorTexture.texCoord||0,0);
   omitted.add(attrs.TEXCOORD_1);
   delete attrs.TEXCOORD_1;
  }
  if(!pbr.baseColorTexture&&!pbr.metallicRoughnessTexture&&!mat.normalTexture){
   omitted.add(attrs.TEXCOORD_0);
   delete attrs.TEXCOORD_0;
  }
  for(const key of ['TEXCOORD_0','TEXCOORD_1','WEIGHTS_0']){
   if(attrs[key]==null)continue;
   const a=doc.accessors[attrs[key]],src=floats(a);
   if(src.some(x=>x<0||x>1))continue;
   const dst=Uint16Array.from(src,x=>Math.round(x*65535));
   if(key==='WEIGHTS_0'){
    for(let j=0;j<dst.length;j+=4){
     let max=j,sum=0;
     for(let k=j;k<j+4;k++){sum+=dst[k];if(dst[k]>dst[max])max=k}
     assert.ok(Math.abs(sum-65535)<=2);
     dst[max]+=65535-sum;
    }
   }
   a.componentType=5123;a.normalized=true;
   parts[a.bufferView]=Buffer.from(dst.buffer);
  }
  const normal=doc.accessors[attrs.NORMAL],src=floats(normal);
  const packed=new Int8Array(normal.count*4);
  for(let i=0;i<normal.count;i++){
   for(let k=0;k<3;k++)packed[4*i+k]=Math.round(127*src[3*i+k]);
  }
  normal.componentType=5120;normal.normalized=true;
  doc.bufferViews[normal.bufferView].byteStride=4;
  parts[normal.bufferView]=Buffer.from(packed.buffer);
  const index=doc.accessors[indices];
  if(index.componentType===5125&&normal.count<65535){
   const bytes=parts[index.bufferView],values=new Uint32Array(bytes.buffer,bytes.byteOffset,index.count);
   assert.ok(values.every(v=>v<normal.count));
   parts[index.bufferView]=Buffer.from(Uint16Array.from(values).buffer);
   index.componentType=5123;
  }
 }
 doc.extensionsUsed=doc.extensionsRequired=['KHR_mesh_quantization'];
 for(const [i,im] of doc.images.entries()){
  const [size,quality]=profiles[i];
  parts[im.bufferView]=await sharp(parts[im.bufferView])
   .resize(size,size,{fit:'inside',withoutEnlargement:true})
   .jpeg({quality,chromaSubsampling:'4:4:4'}).toBuffer();
  im.mimeType='image/jpeg';
 }
 const views=[],accessors=[],chunks=[];
 let offset=0;
 function link(obj){
  const i=obj.bufferView,bytes=parts[i];
  obj.bufferView=views.length;
  views.push({...doc.bufferViews[i],byteOffset:offset,byteLength:bytes.length});
  chunks.push(bytes,Buffer.alloc(align(bytes.length)-bytes.length));
  offset+=align(bytes.length);
 }
 const refs=doc.accessors.map((a,i)=>{
  if(omitted.has(i))return;
  link(a);return accessors.push(a)-1;
 });
 doc.accessors=accessors;
 for(const p of doc.meshes[0].primitives){
  p.indices=refs[p.indices];
  for(const k of Object.keys(p.attributes))p.attributes[k]=refs[p.attributes[k]];
 }
 for(const skin of doc.skins||[])skin.inverseBindMatrices=refs[skin.inverseBindMatrices];
 for(const clip of doc.animations||[])for(const sampler of clip.samplers){
  sampler.input=refs[sampler.input];sampler.output=refs[sampler.output];
 }
 doc.images.forEach(link);
 doc.bufferViews=views;doc.buffers[0].byteLength=offset;
 const json=Buffer.from(JSON.stringify(doc)),length=align(json.length);
 const header=Buffer.from(new Uint32Array([0x46546c67,2,28+length+offset,length,0x4e4f534a]).buffer);
 const body=Buffer.from(new Uint32Array([offset,0x004e4942]).buffer);
 const result=Buffer.concat([header,json,Buffer.alloc(length-json.length,32),body,...chunks]);
 fs.writeFileSync(path.join(__dirname,'assets',output),result);
 console.log(output,result.length,'bytes');
}
async function main(){
 await pack('../../../君主/大禹/动画/Dayu-rigged.glb','dayu-rig.glb',[[1536,89],[2048,92],[1024,88],[1024,94]]);
 await pack('../../app/assets/Dayu_Leisi.glb','dayu-tool.glb',[[1024,90]]);
}
main().catch(err=>{console.error(err);process.exitCode=1});
