import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeland} from '../源码/homeland-rules.js';
import {fieldArea} from '../源码/homeland-irrigation.js';
import {createLocalMarch} from '../源码/homeland-march.js';

const at=(x,z)=>({x,z});
const flat={
 seed:'河田',founder:at(0,0),hub:at(-2,-2),homes:[],shelters:[],trail:[],features:[],
 bounds:{minX:-18,maxX:18,minZ:-18,maxZ:18},
 ground:(x,z)=>z>5?-.1:.2,shore:(x,z)=>5-z,passable:(x,z)=>z<=5
};
const sites=fieldArea(at(-5,3.4),at(-1.5,4.26)).sites;
function begin(land=flat){
 const g=createHomeland(land),s=g.state,march=createLocalMarch(land,land.ground);
 assert.equal(g.issue('found'),'');g.tick(10);
 function train(id){
  assert.equal(g.produce(id),'');g.tick(8);return s.units.at(-1);
 }
 const farmer=train(5);
 const send=(list,u=farmer)=>g.cultivateBatch(u,list,march);
 const pending=(u=farmer)=>g.pendingFields(u).map(({x,z})=>at(x,z));
 function advance(seconds){
  for(let i=0;i<seconds*10;i++){
   for(const u of s.units)march.tick(u,.1);
   g.tick(.1);
  }
 }
 return {g,s,march,farmer,train,send,pending,advance};
}

test('框选两行田，行军中追加下一批，依次抵达、扣点、完工并计产',()=>{
 const {g,s,march,farmer,send,pending,advance}=begin();
 assert.equal(sites.length,8);
 assert.deepEqual(send(sites.slice(0,4)),{error:'',added:4,skipped:0});
 assert.equal(s.ap,3);
 const task=farmer.tilling,goal=farmer.target;
 assert.deepEqual(send(sites.slice(3)),{error:'',added:4,skipped:1});
 assert.equal(farmer.tilling,task);assert.equal(farmer.target,goal);
 assert.equal(s.ap,3);
 assert.deepEqual(pending(),sites);
 assert.deepEqual(s.fields,Array(8).fill(0));
 assert.equal(g.capacity(),12);assert.equal(s.stores.rates.grain,12);
 march.tick(farmer,30);g.tick(3);
 assert.equal(s.ap,3);
 assert.deepEqual(s.fields,[1,0,0,0,0,0,0,0]);
 assert.deepEqual(pending(),sites.slice(1));
 assert.deepEqual(farmer.target,sites[1]);
 assert.equal(g.capacity(),16);assert.equal(s.stores.rates.grain,24);
 advance(45);
 assert.deepEqual(s.fields,Array(8).fill(1));
 assert.equal(g.capacity(),44);assert.equal(s.stores.rates.grain,108);
 assert.equal(farmer.tilling,null);assert.deepEqual(pending(),[]);
 assert.deepEqual(at(farmer.x,farmer.z),sites.at(-1));
});

test('行动点不足可继续圈地，等到恰好 2 点自动出发，保留单块立即派工的校验',()=>{
 const {g,s,march,farmer,send,pending}=begin();
 s.ap=.5;
 assert.match(g.cultivate(farmer,sites[0],march),/行动点/);
 assert.equal(send([sites[0]]).added,1);
 assert.equal(send([sites[1]]).added,1);
 assert.equal(farmer.tilling.waiting,true);assert.equal(farmer.target,null);
 assert.deepEqual(pending(),sites.slice(0,2));assert.equal(s.ap,.5);
 g.tick(1.4);assert.equal(farmer.tilling.waiting,true);assert.deepEqual(s.fields,[0,0]);
 g.tick(.1);assert.equal(s.ap,0);
 assert.equal(farmer.tilling.waiting,false);assert.deepEqual(farmer.target,sites[0]);
 g.stopCultivation(farmer);
 assert.equal(farmer.target,null);assert.equal(farmer.tilling,null);
 assert.deepEqual(s.plots,[]);assert.deepEqual(s.fields,[]);assert.equal(s.ap,0);
 assert.equal(send(sites).added,8);
 g.stopCultivation(farmer);g.tick(8);
 assert.equal(s.ap,5);assert.deepEqual(pending(),[]);assert.deepEqual(s.plots,[]);
});

test('并行开田预占选中位置，任一农耕者中途撤单，保留已成田和另一人的整个队列',()=>{
 const {g,s,march,farmer,train,send,pending,advance}=begin(),other=train(5);
 assert.equal(send(sites.slice(0,2)).added,2);
 assert.deepEqual(send(sites.slice(1,4),other),{error:'',added:2,skipped:1});
 assert.equal(send(sites.slice(4)).added,4);
 assert.equal(s.ap,1);
 march.tick(farmer,15);g.tick(3);
 assert.equal(s.fields[0],1);
 assert.equal(other.tilling.index,2);
 assert.deepEqual(pending(other),sites.slice(2,4));
 g.stopCultivation(farmer);
 assert.equal(other.tilling.index,1);
 assert.deepEqual(s.fields,[1,0,0]);
 assert.match(g.fieldReason(sites[0]),/田地/);
 assert.equal(g.fieldReason(sites[1]),'');
 assert.match(g.fieldReason(sites[3]),/田地/);
 assert.match(g.reason('house',sites[3],s.units[0]),/田地/);
 assert.equal(g.fieldReason(sites[4]),'');
 advance(20);
 assert.deepEqual(s.fields,[1,1,1]);
 assert.equal(g.capacity(),24);
});

test('整批不可达、缺水或越界时保留原行军，混合拖选仅接受有效田地',()=>{
 const {g,s,march,farmer,send,pending}=begin({...flat,passable:(x,z)=>z<=5&&Math.abs(x)>.5});
 const blocked=at(2,3.8),valid=at(-3,4);
 assert.equal(g.fieldReason(blocked),'');
 assert.equal(march.send(farmer,-5,1,s),'');
 const before=structuredClone(s);
 for(const list of [[],[undefined],[null,at(NaN,4)],[at(-3,1),at(-12,4)],[blocked]]){
  const result=send(list);
  assert.ok(result.error);assert.equal(result.added,0);assert.equal(result.skipped,list.length);
  assert.deepEqual(s,before);
 }
 assert.deepEqual(send([blocked,valid,valid,at(-2.8,3.8),at(-3,2)]),{error:'',added:1,skipped:4});
 assert.equal(s.ap,3);assert.deepEqual(pending(),[valid]);
 assert.deepEqual(farmer.target,valid);
});

test('排队时通路发生变化，无路地块自动释放，跳至下一块时只结算一次',()=>{
 let closed=false;
 const world={...flat,passable:(x,z)=>z<=5&&(!closed||Math.abs(x)>.5)};
 const {g,s,march,farmer,send,pending,advance}=begin(world);
 const a=at(-3,4),b=at(2,3.8),c=at(-5,4);
 assert.equal(send([a,b,c]).added,3);
 march.tick(farmer,10);closed=true;g.tick(3);
 assert.deepEqual(pending(),[c]);assert.deepEqual(s.fields,[1,0]);
 assert.equal(s.ap,3);assert.equal(g.fieldReason(b),'');
 advance(9);
 assert.deepEqual(s.fields,[1,1]);
 assert.deepEqual(at(farmer.x,farmer.z),c);
});
