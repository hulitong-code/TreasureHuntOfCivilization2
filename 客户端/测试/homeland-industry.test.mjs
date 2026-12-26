import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildSites} from '../源码/homeland-sites.js';
import {buildingScale,facilityDoor} from '../源码/homeland-dimensions.js';

const {Group}=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const features=[
 {x:2,z:4,kind:'wood',name:'木材'},
 {x:-4,z:-3,kind:'stone',name:'石料'}
];
const land={seed:'夯土',features,fords:[],ground:(x,z)=>.23+.016*Math.cos(x+z)};
const jobs=features.map((site,origin)=>({site,origin,progress:1}));

test('五种资源各有近景模型，远景和未加载时回退，开工及完工不再显示原始资源',()=>{
 const group=new Group(),all=[...features,
  {x:3,z:-4,kind:'clay',name:'黏土'},{x:0,z:1,kind:'copper',name:'铜矿'},
  {x:-2,z:3,kind:'jade',name:'玉石'}];
 const ids=['logpile','quarrystone','ochrebank','malachite','jadeboulder'];
 const view={w:16},update=buildSites(group,{...land,features:all});
 const objects=group.userData.objects.filter(p=>ids.includes(p.id));
 const original=all.map(p=>group.getObjectByName(p.name));
 assert.deepEqual(objects.map(p=>p.id),ids);
 for(const [i,p] of objects.entries()){
  assert.deepEqual([p.x,p.z],[all[i].x,all[i].z]);
  const sink=land.ground(p.x,p.z)-p.y;
  assert.ok(p.webOnly&&p.r>1&&p.r<1.5&&sink>0&&sink<.1&&Number.isFinite(p.angle));
 }
 update.sync([],view);update();
 assert.ok(original.every(m=>m.visible));
 assert.ok(original.every(m=>m.scale.x===1));
 // 只成功载入其中四项，玉石的程序化网格仍需显示。
 for(const p of objects.slice(0,4))p.modelReady=true;
 update();
 assert.deepEqual(original.map(m=>m.visible),[false,false,false,false,true]);
 assert.equal(update.sync([],{w:35}),true);update();
 assert.ok(objects.every(p=>p.cleared)&&original.every(m=>m.visible));
 assert.equal(update.sync([],view),true);
 for(const p of objects)p.modelReady=true;
 const sites=[{...jobs[0],progress:0},{...jobs[1],progress:.1}];
 assert.equal(update.sync(sites,view),true);update(1,sites);
 assert.deepEqual(objects.map(p=>p.cleared),[false,true,false,false,false]);
 assert.ok(group.getObjectByName('采石厂').visible);
 assert.ok(original.every(m=>!m.visible));
 assert.equal(update.sync(jobs,view),true);update(2,jobs);
 assert.deepEqual(objects.map(p=>p.cleared),[true,true,false,false,false]);
 assert.ok(original.every(m=>!m.visible));
 assert.equal(update.sync(jobs,view),false,'施工状态相同不刷新模型集合');
 assert.equal(update.sync([],view),true);update();
 assert.ok(objects.every(p=>!p.cleared));
 assert.deepEqual(original.map(m=>m.visible),[true,true,false,false,false]);
 assert.ok(!group.getObjectByName('采石厂').visible&&!group.getObjectByName('伐木场').visible);
});

test('原料、成品、吊架、工棚独立切换，动画连续，远景回退，拆除还原原产地',()=>{
 const group=new Group(),placed=new Map(),update=buildSites(group,land,placed),view={w:10};
 const objects=group.userData.objects;
 const originals=objects.slice();
 const work=jobs.map(j=>({...j,progress:.8}));
 update.sync(work,view);update(2,work);
 const pieces=objects.slice(originals.length);
 assert.deepEqual(pieces.map(p=>p.id),['logpile','splitstump','quarrystone','ashlar','stonehoist']);
 assert.ok(objects.every(p=>p.cleared));
 assert.ok(update.sync(jobs,view));
 update(3,jobs);
 for(const [i,site] of features.entries()){
  const mesh=group.getObjectByName(i?'采石厂':'伐木场');
  const size=()=>mesh.geometry.groups.reduce((n,g)=>n+g.count,0);
  const total=mesh.geometry.attributes.position.count;
  assert.equal(size(),total);
  let reduced=total;
  for(const p of i?pieces.slice(2):pieces.slice(0,2)){
   const offset=Math.hypot(site.x-p.x,site.z-p.z);
   assert.ok(!p.cleared&&p.webOnly&&offset>.45*buildingScale&&offset<.8*buildingScale&&p.r>0&&p.r<buildingScale);
   assert.ok(Math.hypot(site.x-p.x,site.z+facilityDoor-p.z)>p.r/2+.36*buildingScale);
   p.modelReady=true;update(4,jobs);
   assert.ok(size()<reduced,p.id+' 就绪时只移除对应替身');
   reduced=size();
  }
  placed.set(site,{modelReady:true});update(5,jobs);
  assert.ok(size()>0&&size()<reduced);
  const moving=mesh.geometry.attributes.position.array;
  const rest=moving.slice(-90);
  update(6,jobs);
  if(i){
   assert.notDeepEqual(moving.slice(-90),rest,'石料吊索继续摆动');
   // 绳索顶端应接在模型的绳结下方，且移开镜头后回到替身横梁。
   const crane=pieces.find(p=>p.id==='stonehoist');
   const x=crane.x-site.x,z=crane.z-site.z,c=Math.cos(mesh.rotation.y),s=Math.sin(mesh.rotation.y);
   const mount=[x*c-z*s+.006*crane.r,crane.y+.555*crane.r*crane.stretch,x*s+z*c+.235*crane.r];
   const nearMount=()=>{
    for(let j=0;j<moving.length;j+=3){
     if(Math.hypot(moving[j]*mesh.scale.x-mount[0],moving[j+1]*mesh.scale.y-mount[1],moving[j+2]*mesh.scale.z-mount[2])<.014*buildingScale)return true;
    }
    return false;
   };
   assert.ok(nearMount());
   crane.modelReady=false;update(7,jobs);
   assert.ok(!nearMount());
   crane.modelReady=true;update(8,jobs);
   assert.ok(nearMount());
  }
 }
 assert.ok(update.sync(jobs,{w:34}));
 assert.ok(pieces.every(p=>p.cleared&&!p.modelReady));
 assert.ok(update.sync([],view));
 assert.ok(pieces.every(p=>p.cleared)&&originals.every(p=>!p.cleared));
});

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
  assert.deepEqual(mesh.scale.toArray(),[.75,.75,.75]);
  assert.equal(previous,p.count);
  const before=p.array.slice();
  update(3,[job]);
  assert.notDeepEqual(p.array,before);
  const angle=mesh.rotation.y;
  for(let j=0;j<p.count;j++){
   const x=p.getX(j)*mesh.scale.x,z=p.getZ(j)*mesh.scale.z,y=p.getY(j)*mesh.scale.y;
   assert.ok(Number.isFinite(y)&&Math.hypot(x,z)<=1.3*buildingScale);
   const u=x*Math.cos(angle)+z*Math.sin(angle);
   const w=z*Math.cos(angle)-x*Math.sin(angle);
   const ground=land.ground(mesh.position.x+u,mesh.position.z+w);
   if(y-ground>.02*buildingScale){
    assert.ok(Math.hypot(u,w-facilityDoor)>.36*buildingScale);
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
