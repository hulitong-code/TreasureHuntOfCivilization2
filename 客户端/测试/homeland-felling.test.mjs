import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createForest} from '../源码/foliage.js';
import {treeKey} from '../源码/homeland-trees.js';
import {animateFelling} from '../源码/homeland-felling.js';

const {Group,Matrix4}=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const stems=[.123456789,1.75,2.9,4.2].map((x,i)=>({x,z:5.3,r:1+i*.2}));
function matrix(mesh,i){
 const m=new Matrix4();
 mesh.getMatrixAt(i,m);
 return m.elements;
}

test('铺路时程序林逐株倒伏、撤销接触阴影，实例换位保留颜色与正在倒伏的姿势',t=>{
 const forest=createForest(null,{value:0},()=>()=>.35);
 t.after(()=>forest.dispose());
 const felled=new Map(),patches=new Map();
 let changes=0;
 function plant(){
  const tile=new Group();
  tile.userData.objects=[];
  tile.userData.refreshShade=map=>{assert.equal(map,felled);changes++};
  forest.grow(tile,stems,()=>.6,'杉林');
  patches.set('0_0',tile);
  return tile.children[0];
 }
 const mesh=plant(),draw=time=>animateFelling(patches,felled,time);
 const first=matrix(mesh,0),last=matrix(mesh,3),survivor=matrix(mesh,2);
 const color=mesh.instanceColor.array.slice(6,9);
 assert.notEqual(first[12],stems[0].x);
 felled.set(treeKey(stems[0]),0);
 draw(0);
 assert.deepEqual(matrix(mesh,0),first);
 draw(.29);
 assert.notDeepEqual(matrix(mesh,0),first);
 assert.deepEqual(matrix(mesh,0).slice(12),first.slice(12));
 felled.set(treeKey(stems[3]),.3);
 draw(.59);
 const falling=matrix(mesh,3);
 assert.ok(falling[5]<last[5]);
 assert.equal(changes,0);
 draw(.6);
 assert.equal(changes,1);
 assert.equal(mesh.count,3);
 assert.deepEqual(matrix(mesh,0).slice(12),last.slice(12));
 assert.ok(matrix(mesh,0)[5]<falling[5]);
 draw(1);
 assert.equal(mesh.count,2);
 assert.deepEqual(matrix(mesh,0),survivor);
 assert.deepEqual(mesh.instanceColor.array.slice(0,3),color);
 const version=mesh.instanceMatrix.version;
 draw(2);
 assert.equal(changes,2);
 assert.equal(mesh.instanceMatrix.version,version);
 const replacement=plant();
 draw(3);
 assert.equal(replacement.count,2);
 assert.equal(changes,3);
 assert.deepEqual(replacement.userData.treeRoots.map(treeKey).sort(),stems.slice(1,3).map(treeKey).sort());
});

test('河岸和野外 GLB 只在倒伏起止刷新可见列表，重建地块不重新长树',()=>{
 const a={id:'willow',x:4,z:.7},b={id:'oak',x:6,z:1};
 function patch(p){
  const tile=new Group();
  tile.userData.objects=[{...p,treeKey:treeKey(p)},{id:'canoe'}];
  return tile;
 }
 const camp=patch(a),tile=patch(b),patches=new Map([['camp',camp],['0_0',tile]]);
 const felled=new Map([[treeKey(a),2],[treeKey(b),2]]);
 let refresh=0;
 const draw=time=>animateFelling(patches,felled,time,{invalidate(){refresh++}});
 draw(2);
 const willow=camp.userData.objects[0],oak=tile.userData.objects[0];
 const pose=willow.fall;
 draw(2.35);
 assert.equal(refresh,1);
 assert.equal(willow.fall,pose);
 assert.ok(pose.elements[5]<1);
 assert.ok(oak.fall);
 assert.equal(camp.userData.objects[1].fall,undefined);
 draw(2.6);draw(3);
 assert.equal(refresh,2);
 assert.ok(willow.felled&&oak.felled);
 assert.equal(willow.fall,null);
 const rebuilt=patch(b);
 patches.set('0_0',rebuilt);
 draw(8);
 assert.ok(rebuilt.userData.objects[0].felled);
 assert.equal(refresh,3);
});
