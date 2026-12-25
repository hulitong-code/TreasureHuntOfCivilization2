import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildSites} from '../源码/homeland-sites.js';

const {Group}=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const features=[
 {x:2,z:4,kind:'wood',name:'木材'},
 {x:-4,z:-3,kind:'stone',name:'石料'}
];
const land={seed:'夯土',features,fords:[],ground:(x,z)=>.23+.016*Math.cos(x+z)};
const jobs=features.map((site,origin)=>({site,origin,progress:1}));

for(const [index,name] of ['伐木场','采石厂'].entries()){
 test(name+'逐步营造、完工活动，前场保留工人站位，撤除时还原地标',()=>{
  const group=new Group(),update=buildSites(group,land);
  const resource=group.getObjectByName(features[index].name);
  const job={...jobs[index],progress:0};
  update(0,[job]);
  assert.ok(resource.visible);
  assert.equal(group.getObjectByName(name),undefined);
  const ranges=new Set();
  let previous=0;
  for(let i=1;i<=100;i++){
   job.progress=i*.01;
   update(job.progress,[job]);
   const workshop=group.getObjectByName(name);
   assert.ok(workshop.visible&&!resource.visible);
   const {count}=workshop.geometry.drawRange;
   assert.ok(count>=previous&&count%3===0);
   previous=count;ranges.add(count);
  }
  assert.ok(ranges.size>25);
  const mesh=group.getObjectByName(name),p=mesh.geometry.attributes.position;
  assert.equal(previous,p.count);
  const before=p.array.slice();
  update(3,[job]);
  assert.notDeepEqual(p.array,before);
  const angle=mesh.rotation.y;
  for(let j=0;j<p.count;j++){
   const x=p.getX(j),z=p.getZ(j),y=p.getY(j);
   assert.ok(Number.isFinite(y)&&Math.hypot(x,z)<=1.3);
   if(y>.33){
    const u=x*Math.cos(angle)+z*Math.sin(angle);
    const w=z*Math.cos(angle)-x*Math.sin(angle);
    assert.ok(Math.hypot(u,w-.85)>.36);
   }
  }
  update(4,[]);
  assert.ok(!mesh.visible&&resource.visible);
  update(5,[job]);
  assert.equal(group.getObjectByName(name),mesh);
  assert.equal(group.getObjectsByProperty('name',name).length,1);
 });
}

test('同一种子开工先后不改变场地外观和朝向',()=>{
 const a=new Group(),b=new Group();
 buildSites(a,land)(9,jobs);
 buildSites(b,land)(9,[...jobs].reverse());
 for(const name of ['伐木场','采石厂']){
  const m=a.getObjectByName(name),n=b.getObjectByName(name);
  assert.equal(m.rotation.y,n.rotation.y);
  for(const key of ['position','color']){
   assert.deepEqual(m.geometry.attributes[key].array,n.geometry.attributes[key].array);
  }
 }
});
