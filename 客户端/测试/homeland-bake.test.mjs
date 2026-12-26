import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {bake,bakeGLB} from '../打包/Web/bake.cjs';
import {textureLimit} from '../源码/scenery.js';
import {finishSurface} from '../源码/surfaces.js';
import {createDetails} from '../源码/homeland-details.js';
import {buildingScale,facilityDoor} from '../源码/homeland-dimensions.js';
import {thatchRoof} from '../源码/homeland-thatch.js';
const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const source=name=>readFileSync(new URL('../打包/Web/assets/'+name+'.glb',import.meta.url));
function read(bytes){
 const n=bytes.readUInt32LE(12);
 assert.equal(bytes.readUInt32LE(8),bytes.length);
 return {doc:JSON.parse(bytes.toString('utf8',20,20+n)),bin:bytes.subarray(28+n)};
}
test('同一平面无遮挡，遮棚下比棚顶更暗，重复烘焙逐字节相同',()=>{
 const roof=[-1,-1,0, 1,-1,0, 1,1,0, -1,1,0, 0,0,0];
 const normals=Array.from({length:10},()=>[0,0,1]).flat();
 const indices=[0,1,4, 1,2,4, 2,3,4, 3,0,4];
 const plain=bake(roof,normals.slice(0,15),indices);
 assert.ok(plain.every(v=>v===0));
 const twice=()=>bake(roof.concat(roof.map((v,i)=>i%3===2?v+.08:v)),normals,indices.concat(indices.map(i=>i+5)));
 const stacked=twice();
 assert.deepEqual(stacked,twice());
 assert.ok(stacked[16]>200&&stacked[17]>48&&stacked[36]===0);
});

test('农耕者 GLB 新增遮蔽数据，人物尺寸、原始几何、贴图和节点保持一致',()=>{
 const data=source('farmer'),a=read(data),b=read(bakeGLB(data));
 assert.ok(a.bin.equals(b.bin.subarray(0,a.bin.length)));
 for(const key of ['nodes','images','materials','textures','scenes'])assert.deepEqual(b.doc[key],a.doc[key]);
 assert.deepEqual(b.doc.accessors.slice(0,a.doc.accessors.length),a.doc.accessors);
 const attr=b.doc.meshes[0].primitives[0].attributes;
 const mask=b.doc.accessors[attr._WMDETAIL];
 assert.equal(mask.normalized,true);assert.equal(mask.componentType,5121);
 assert.equal(mask.count,b.doc.accessors[attr.POSITION].count);
 assert.equal(mask.type,'VEC4');
 const geometry=new T.BufferGeometry(),mat=new T.MeshStandardMaterial();
 geometry.setAttribute('_wmdetail',new T.BufferAttribute(new Uint8Array(mask.count*4),4,true));
 finishSurface(mat,'farmer',geometry);
 const shader={...T.ShaderLib.standard,uniforms:{}};
 mat.onBeforeCompile(shader);
 assert.match(shader.vertexShader,/wmCavity=_wmdetail/);
 assert.match(shader.fragmentShader,/indirectDiffuse\*=1\.-wmShelter/);
});

test('主政厅四面茅坡有独立几何和绳索，尺寸适配屋顶，不改变原有屋身',()=>{
 const {doc,bin}=read(source('council'));
 const a=doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION];
 const offset=(doc.bufferViews[a.bufferView].byteOffset||0)+(a.byteOffset||0);
 const g=new T.BufferGeometry();
 const pos=new Float32Array(bin.buffer,bin.byteOffset+offset,a.count*3);
 g.setAttribute('position',new T.BufferAttribute(pos,3));
 const height=a.min[1],r=1/(a.max[0]-a.min[0]);
 const m=new T.Matrix4().makeScale(r,r,r).multiply(new T.Matrix4().makeTranslation(
  -(a.max[0]+a.min[0])/2,-height,-(a.max[2]+a.min[2])/2));
 const copy=pos.slice(),layer=thatchRoof(g,m);
 assert.deepEqual(pos,copy);
 layer.geometry.computeBoundingBox();
 const {min,max}=layer.geometry.boundingBox;
 assert.ok(min.y>.21&&max.y<.60&&min.x<-.47&&max.x>.47);
 assert.ok(min.z<-.35&&max.z>.28);
 assert.equal(layer.geometry.attributes.color.count,layer.geometry.attributes.position.count);
 assert.ok(layer.geometry.attributes.normal.array.every(Number.isFinite));
 assert.equal(textureLimit('loamhome',4096),4096);
 assert.equal(textureLimit('hempstack',4096),2048);
 assert.equal(textureLimit('hempstack',2048),1024);
 assert.equal(textureLimit('council',1024),1024);
});

test('柴垛、绳索和工作台仅在建筑竣工后出现，拆除时随建筑回收',()=>{
 const region={userData:{objects:[]}},detail=createDetails(region,()=>.22);
 const home={site:{x:0,z:0},progress:.5};
 const jobs=['wood','stone'].map((kind,i)=>({site:{x:2+i*3,z:-3,kind},progress:.5}));
 const state={houses:[home],facilities:jobs,canals:[],outposts:[],plots:[]};
 assert.equal(detail.update(state),false);
 for(const job of [home,...jobs])job.progress=1;
 assert.equal(detail.update(state),true);
 assert.equal(detail.update(state),false);
 assert.deepEqual(region.userData.objects.map(o=>o.id),['loamhome','cordwood','logcamp','plankbench','rockcamp','hempstack']);
 assert.deepEqual(region.userData.objects.map(o=>o.r),[.927,.238,1.14,.419,.93,.225].map(r=>r*.75));
 for(const job of jobs){
  const p=detail.placed.get(job);
  assert.ok(Math.hypot(p.x-job.site.x,p.z-job.site.z-facilityDoor)>.36*buildingScale+p.r*.5);
 }
 state.houses=[];state.facilities=[];assert.ok(detail.update(state));
 assert.equal(region.userData.objects.length,0);
});
