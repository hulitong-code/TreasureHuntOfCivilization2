/**
 * 离线处理 0.2.0 的运行时模型。原九件人物和聚落资产仅在运行文件缺失时重建。
 *   node 客户端/源码/pack-models.cjs                 # 跳过未到位的原件
 *   node 客户端/源码/pack-models.cjs cliff oak      # 仅处理指定模型
 *   node 客户端/源码/pack-models.cjs --nature       # 仅处理十件自然资产
 *   node 客户端/源码/pack-models.cjs --buildings    # 仅处理四件建筑
 *   node 客户端/源码/pack-models.cjs --web          # 网页专用的人物、院舍与林木
 *   node 客户端/源码/pack-models.cjs --check         # 核对全部原件和运行文件，不写入
 *   node 客户端/源码/pack-models.cjs --force         # 从原件重新编码自然资产和建筑
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const ARCHIVED = ['weiwan','shitan','gaoan','houyi','mi','zhu','ai','yi','tushan'];
const NATURE = ['cliff','bank','oak','pine','reed','millet','canoe','landing','outcrop','willow'];
const BUILDINGS = ['cottage','granary','kiln','tower'];
const web=process.argv.slice(2).includes('--web');
const IDS = web ? require('../打包/Web/models.cjs').extras : [...ARCHIVED,...NATURE,...BUILDINGS];
function sourceDirectory(id) {
  const {meadow,grove,valley,closeups,trades,hamlet}=require('../打包/Web/models.cjs');
  const version=!web?'0.2.0':hamlet.includes(id)?'网页0.2.22':trades.includes(id)?'网页0.2.21':closeups.includes(id)?'网页0.2.20':valley.includes(id)?'网页0.2.19':meadow.includes(id)?'网页0.2.16':grove.includes(id)?'网页0.2.3':'网页0.2.1';
  return path.resolve(__dirname,'../../发布/模型原件-'+version);
}
const OUTPUT = path.resolve(__dirname, web?'../打包/Web/assets':'../app/assets');
const MIB = 1024 * 1024;
const align = n => Math.ceil(n/4)*4;
const u32 = (...list) => {
  const b = Buffer.alloc(4*list.length);
  list.forEach((n,i)=>b.writeUInt32LE(n,4*i));
  return b;
};

function readGLB(bytes) {
  assert.equal(bytes.toString('ascii',0,4),'glTF','无效的 GLB 文件头');
  assert.equal(bytes.readUInt32LE(4),2);
  assert.equal(bytes.readUInt32LE(8),bytes.length,'GLB 尚未完整下载');
  const end = 20 + bytes.readUInt32LE(12);
  assert.equal(bytes.toString('ascii',16,20),'JSON');
  const doc = JSON.parse(bytes.toString('utf8',20,end));
  assert.equal(bytes.readUInt32LE(end+4),0x004e4942);
  assert.equal(end + 8 + bytes.readUInt32LE(end),bytes.length);
  assert.equal(doc.buffers.length,1,'只处理自带单个二进制缓冲区的 GLB');
  assert(!doc.buffers[0].uri);
  assert.equal(align(doc.buffers[0].byteLength),bytes.length-end-8);
  const views = doc.bufferViews.map(({buffer,byteOffset=0,byteLength})=>{
    assert.equal(buffer,0);
    assert(byteOffset>=0 && byteLength>0 && byteOffset+byteLength<=doc.buffers[0].byteLength);
    return bytes.subarray(end+8+byteOffset,end+8+byteOffset+byteLength);
  });
  return {doc,views};
}

function writeGLB({doc,views}) {
  let size = 0;
  const pieces = [];
  for (const [i,data] of views.entries()) {
    Object.assign(doc.bufferViews[i],{byteOffset:size,byteLength:data.length});
    pieces.push(data,Buffer.alloc(align(data.length)-data.length));
    size+=align(data.length);
  }
  doc.buffers[0].byteLength=size;
  const json=Buffer.from(JSON.stringify(doc));
  const n=align(json.length);
  return Buffer.concat([u32(0x46546c67,2,28+n+size,n,0x4e4f534a),json,
    Buffer.alloc(n-json.length,0x20),u32(size,0x004e4942),...pieces]);
}

// 根据 PBR 槽位解析贴图。不同模型有不同顺序，金属度、粗糙度及遮蔽不进行有损重编码。
function imageRoles(doc) {
  const roles=new Map();
  function mark(slot,role) {
    if(!slot)return;
    const image=doc.textures[slot.index].source;
    assert(Number.isInteger(image) && Number.isInteger(doc.images[image].bufferView));
    const i=doc.images[image].bufferView;
    assert(!roles.has(i)||roles.get(i).role===role,'一个贴图同时用作多个不兼容的 PBR 槽位');
    roles.set(i,{image,role});
  }
  for (const mat of doc.materials) {
    const p=mat.pbrMetallicRoughness;
    mark(p?.baseColorTexture,'color');
    mark(mat.normalTexture,'normal');
    mark(p?.metallicRoughnessTexture,'keep');
    mark(mat.occlusionTexture,'keep');
  }
  const slots = [...roles.values()].map(v=>v.role);
  assert(slots.includes('color') && slots.includes('normal'),'未找到完整的底色和法线贴图');
  return roles;
}

async function encode(source,roles,colorQuality,normalQuality) {
  const doc=structuredClone(source.doc),views=source.views.slice();
  for (const [i,{image,role}] of roles) {
    if(role==='keep'||role==='transparent')continue;
    const input=sharp(source.views[i],{failOn:'error'});
    views[i]=await input.removeAlpha().jpeg({
      quality:role==='color'?colorQuality:normalQuality,
      chromaSubsampling:'4:4:4',optimiseCoding:true,progressive:true,
      // 颜色采用感知量化，切线空间法线采用标准量化。禁用色度抽样。
      quantisationTable:role==='color'?3:0,trellisQuantisation:true,optimiseScans:true
    }).toBuffer();
    doc.images[image].mimeType='image/jpeg';
  }
  return writeGLB({doc,views});
}

async function verify(source,output,roles) {
  const a=source.doc,b=output.doc;
  assert.deepEqual(a.materials,b.materials);
  assert.deepEqual(a.textures,b.textures);
  assert.deepEqual(a.meshes,b.meshes);
  assert.deepEqual(a.accessors,b.accessors);
  assert.equal(a.bufferViews.length,b.bufferViews.length);
  const sizes=[];
  for(let i=0;i<source.views.length;i++) {
    const job=roles.get(i);
    if(!job||job.role==='keep'||job.role==='transparent'){
      assert(source.views[i].equals(output.views[i]),'不应改动的缓冲区发生变化');
      if (job?.role==='transparent') {
        assert.deepEqual(a.images[job.image],b.images[job.image]);
        const meta=await sharp(output.views[i]).metadata();
        sizes.push('transparent '+meta.width+'×'+meta.height);
      }
      continue;
    }
    const prev=await sharp(source.views[i]).metadata(), now=await sharp(output.views[i]).metadata();
    assert.equal(prev.width,now.width);
    assert.equal(prev.height,now.height);
    assert.equal(now.format,'jpeg');
    assert.equal(now.chromaSubsampling,'4:4:4');
    assert.equal(b.images[job.image].mimeType,'image/jpeg');
    sizes.push(job.role+' '+now.width+'×'+now.height);
  }
  return sizes.join(', ');
}

async function pack(id,{check,force}) {
  const src=path.join(sourceDirectory(id),id+'.glb'),dst=path.join(OUTPUT,id+'.glb');
  if(!fs.existsSync(src)) {
    if(check)throw new Error('缺少原件');
    console.log(id,'等待原件');
    return;
  }
  const stat=fs.lstatSync(src);
  assert(stat.isFile(),'原件必须为常规文件');
  const exists=fs.existsSync(dst);
  if(exists)assert(fs.lstatSync(dst).isFile() && fs.realpathSync(src)!==fs.realpathSync(dst));
  const archived=ARCHIVED.includes(id);
  if(check && !exists)throw new Error('缺少运行文件');
  const source=readGLB(fs.readFileSync(src)), roles=imageRoles(source.doc);
  // 叶片、芦苇等可能含裁切透明度，保留整张原图。其他槽位也始终保持源分辨率。
  if(!archived) for(const [i,job] of roles) {
    if(job.role==='keep')continue;
    const input=sharp(source.views[i],{failOn:'error'});
    if((await input.metadata()).hasAlpha && !(await input.stats()).isOpaque)job.role='transparent';
  }
  // 只比较源资产和目标资产的时间，脚本本身更新不会触发重编码。
  const latest=exists && fs.statSync(dst).mtimeMs>=stat.mtimeMs;
  const reuse=check || (archived && exists) || (!force && latest);
  let bytes,action;
  if(reuse) {
    bytes=fs.readFileSync(dst);action='核对';
  } else {
    // 两次均从原件编码，避免二次有损压缩。保留质量下限，即使因此略超目标体积。
    const settings=stat.size>36*MIB?[[92,96]]:[[94,97],[92,96]];
    for(const [color,normal] of settings) {
      bytes=await encode(source,roles,color,normal);
      action='JPEG '+color+'/'+normal;
      if(bytes.length<18*MIB)break;
    }
  }
  const dimensions=await verify(source,readGLB(bytes),roles);
  if(!reuse) {
    fs.mkdirSync(OUTPUT,{recursive:true});
    fs.writeFileSync(dst,bytes,{flag:archived?'wx':'w'});
  }
  console.log(id,action,dimensions,(stat.size/MIB).toFixed(2)+' → '+(bytes.length/MIB).toFixed(2)+' MiB');
}

async function main(){
  const args=process.argv.slice(2),check=args.includes('--check'),force=args.includes('--force');
  const selected=[];
  if(args.includes('--nature'))selected.push(...NATURE);
  if(args.includes('--buildings'))selected.push(...BUILDINGS);
  const available=selected.length?selected:IDS;
  if(web&&selected.length)throw Error('--web 不与 --buildings 或 --nature 混用');
  const ids=[...new Set(args.filter(a=>!['--check','--force','--nature','--buildings','--web'].includes(a)))];
  assert(ids.every(x=>available.includes(x)), '可选模型为 '+available.join(', '));
  for(const id of ids.length?ids:available){
    try{await pack(id,{check,force})}
    catch(e){process.exitCode=1;console.error(id,e.message)}
  }
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
