import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildSites} from '../源码/homeland-sites.js';
import {buildingScale,houseDoor,houseRadius} from '../源码/homeland-dimensions.js';

const {Group}=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const wood={kind:'wood',name:'木材',x:4,z:6};
const land={seed:'苇湾',features:[wood],fords:[],ground:(x,z)=>.42+.037*Math.sin(2*x+z)};
const a={x:1,z:-2},b={x:-1,z:3};

test('居民屋抵达后才动工，地基、墙架、屋面与院落沿同一网格逐步建成',()=>{
 const group=new Group(),update=buildSites(group,land);
 const house={origin:0,site:a,progress:0};
 update(0,[],[house]);
 assert.equal(group.getObjectByName('居民屋'),undefined);
 const steps=new Set();
 let previous=0,mesh;
 for(let i=1;i<=100;i++){
  house.progress=i/100;
  update(i/10,[],[house]);
  mesh??=group.getObjectByName('居民屋');
  assert.ok(mesh.visible);
  assert.equal(group.getObjectByName('居民屋'),mesh);
  const {count}=mesh.geometry.drawRange;
  assert.ok(count>=previous&&count%3===0);
  previous=count;steps.add(count);
 }
 assert.ok(steps.size>40);
 assert.deepEqual(mesh.position.toArray(),[a.x,0,a.z]);
 assert.deepEqual(mesh.scale.toArray(),[.75,.75,.75]);
 assert.equal(mesh.rotation.y,0);
 const p=mesh.geometry.attributes.position;
 assert.equal(previous,p.count);
 const version=p.version;
 update(15,[],[house]);
 assert.equal(p.version,version);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i)*mesh.scale.x,y=p.getY(i)*mesh.scale.y,z=p.getZ(i)*mesh.scale.z;
  const height=y-land.ground(a.x+x,a.z+z);
  assert.ok(Number.isFinite(height)&&Math.hypot(x,z)<=houseRadius);
  if(height>.07*buildingScale){
   assert.ok(Math.hypot(x,z-houseDoor)>.34*buildingScale);
   assert.ok(Math.abs(x)>.15*buildingScale||z<.3*buildingScale);
  }
 }
});

test('住宅与伐木场并行施工，撤销只回收对应地基，重建时同一宅地外观一致',()=>{
 const group=new Group(),update=buildSites(group,land);
 const houses=[{origin:0,site:a,progress:.37},{origin:1,site:b,progress:1}];
 const facilities=[{origin:0,site:wood,progress:.6}];
 update(1,facilities,houses);
 const homes=()=>group.getObjectsByProperty('name','居民屋');
 const [first,second]=homes(),shop=group.getObjectByName('伐木场');
 assert.ok(first.geometry.drawRange.count<second.geometry.drawRange.count);
 assert.equal(first.material,second.material);
 let disposed=false;
 first.geometry.addEventListener('dispose',()=>{disposed=true});
 update(2,facilities,[houses[1]]);
 assert.ok(disposed);
 assert.equal(homes().length,1);
 assert.equal(homes()[0],second);
 assert.ok(shop.visible);
 update(3,facilities,[houses[1],houses[0]]);
 assert.equal(homes().length,2);
 for(const key of ['position','color']){
  assert.deepEqual(homes()[1].geometry.attributes[key].array,first.geometry.attributes[key].array);
 }
 update(4);
 assert.equal(homes().length,0);
 assert.ok(!shop.visible&&group.getObjectByName('木材').visible);
});
