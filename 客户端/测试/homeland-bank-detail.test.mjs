import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {campProps,scatterPatch,treeKey,timberAlong} from '../源码/homeland-trees.js';
import {riverbank,clearMeadow} from '../源码/homeland-meadow.js';

const map=generateHomeland('0PX7P42');
function banks(land){
 return [-8,0].flatMap(z=>{
  const {grass,stones}=scatterPatch(land,0,z);
  return riverbank(land,'0_'+z,grass,stones);
 });
}

test('独木舟随岸线转向，前后两端均在水中，苇湾开局能看到湿石、苔草和芦苇',()=>{
 for(const land of [map,generateHomeland('渭水'),generateHomeland('伊洛')]){
  const boat=campProps(land).find(o=>o.id==='canoe');
  assert.equal(boat.variant,'logboat');
  assert.ok(boat.y+.004<.016&&boat.y-.004+.024>.016);
  for(const t of [-.5,0,.5]){
   const x=boat.x+Math.cos(boat.angle)*boat.r*t,z=boat.z-Math.sin(boat.angle)*boat.r*t;
   assert.ok(land.shore(x,z)<-.15);
   assert.ok(land.ground(x,z)<boat.y);
  }
  const props=banks(land);
  assert.deepEqual(props,banks(land));
  const visible=props.filter(p=>Math.hypot(p.x,p.z)<2.8);
  assert.deepEqual(new Set(visible.map(p=>p.variant)),new Set(['rivershingle','riversedge','reedbed']));
  for(const p of props){
   assert.equal(p.treeKey,undefined);
   assert.ok(p.y<=land.ground(p.x,p.z));
   assert.ok(land.crossing(p.x,p.z)>=.94);
   assert.ok(Math.hypot(p.x,p.z)>=.76);
   if(p.variant==='rivershingle')assert.ok(p.y<.016&&p.stretch<.5);
  }
 }
});

test('岩峰与林木只换近景，树干仍可按原坐标砍伐，山岩不计木材',()=>{
 const variants=new Map();
 for(let x=-160;x<160;x+=16){
  const {props}=scatterPatch(map,x,-96);
  for(const p of props)if(p.variant)variants.set(p.variant,p);
 }
 for(const id of ['limestone','sandbank','hackberry','mountainpine','wildpear']){
  const p=variants.get(id);
  assert.ok(p,id);
  const tree=!['limestone','sandbank'].includes(id);
  assert.equal(p.treeKey,tree?treeKey(p):undefined);
  const log=timberAlong(map,[{x:p.x-.4,z:p.z,length:0},{x:p.x+.4,z:p.z,length:.8}]);
  assert.equal(log.some(item=>item.key===treeKey(p)),tree);
  assert.ok(p.y<map.ground(p.x,p.z));
 }
});

test('河岸小景沿施工进度清理，重载后保留已挖水口',()=>{
 const herbs=banks(map),p=herbs.find(o=>o.variant==='reedbed');
 const inlet={x:p.x-.35,z:p.z},end={x:p.x+.35,z:p.z,length:.7};
 const state={houses:[],roads:[],outposts:[],canals:[{progress:0,path:[{...inlet,length:0},end]}]};
 const tile={userData:{herbs}};
 clearMeadow([tile],state);
 assert.ok(!p.cleared);
 state.canals[0].progress=.5;
 assert.ok(clearMeadow([tile],state));
 assert.ok(p.cleared);
 const replay={userData:{herbs:banks(map)}};
 clearMeadow([replay],state);
 assert.deepEqual(replay.userData.herbs,herbs);
});
