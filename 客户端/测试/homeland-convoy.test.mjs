import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {houseRadius} from '../源码/homeland-dimensions.js';
import {createConvoys,createOutpostVillagers} from '../源码/homeland-villagers.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';

const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const view={x:0,z:0,w:30,h:24};
function instances(group,name){
 const result=[];
 group.traverseVisible(mesh=>{
  if(mesh.name!=='村民 · '+name)return;
  for(let i=0;i<mesh.count;i++){
   const matrix=new T.Matrix4();
   mesh.getMatrixAt(i,matrix);result.push(matrix);
  }
 });
 return result;
}
function check(group,men,women){
 const m=instances(group,'笠帽短褐'),w=instances(group,'挽髻长裳');
 assert.equal(m.length,men);assert.equal(w.length,women);
 assert.equal(instances(group,'足履').length,2*(men+women));
 return [...m,...w].map(matrix=>new T.Vector3().setFromMatrixPosition(matrix));
}

test('开拓者携带男女平民、送返、行军、定居，随行者与新邑居民不重复显示',()=>{
 const land=generateHomeland('0PX7P42'),game=createHomeland(land),s=game.state;
 const group=new T.Group(),update=createConvoys(group,land),march=createLocalMarch(land,land.ground);
 assert.equal(game.issue('found'),'');game.tick(10);
 assert.equal(game.produce(2),'');game.tick(10);
 const u=s.units.find(u=>u.id===2);
 const draw=(men,women)=>{
  const n=s.units.length,occupied=update(s,view);
  assert.equal(s.units.length,n);
  assert.equal(occupied.length,n+men+women);
  for(const p of check(group,men,women)){
   assert.ok(land.passable(p.x,p.z));
   assert.ok(Math.hypot(p.x-u.x,p.z-u.z)<2.2);
  }
 };
 draw(0,0);
 assert.equal(game.loadSettlers(u,{men:1,women:2}),'');draw(1,2);
 assert.equal(game.unloadSettlers(u),'');draw(0,0);
 assert.equal(game.loadSettlers(u,{men:3,women:2}),'');draw(3,2);
 assert.equal(march.send(u,-.25,8.5,s),'');
 for(let i=0;i<140&&u.target;i++){
  march.tick(u,.1);game.tick(.1);draw(3,2);
 }
 assert.equal(game.settle(u),'');draw(0,0);
 assert.equal(s.units.includes(u),false);
 const town=s.outposts[0];
 const village=createOutpostVillagers(group,land,town.site);
 village(town.population,s.time,s.units);
 check(group,3,3);
});

test('随行平民遵循朝向与步态，避开河岸、民居，多支满员队可同时显示并回收',()=>{
 const group=new T.Group(),land={passable:(x,z)=>x>=0,ground:(x,z)=>.1+x/15};
 const update=createConvoys(group,land);
 const unit={id:2,x:3,z:0,yaw:Math.PI/2,passengers:{men:6,women:5},moving:true};
 const state={units:[unit],time:0};
 update(state,view);
 const legs=()=>instances(group,'足履')[0].elements;
 const moving=legs();
 for(const {x} of check(group,6,5))assert.ok(x<unit.x);
 state.time=.1;update(state,view);
 assert.notDeepEqual(legs(),moving);
 state.houses=[{site:{x:2,z:.2}}];update(state,view);
 for(const {x,z} of check(group,6,5))assert.ok(Math.hypot(x-2,z-.2)>houseRadius-.01);
 unit.moving=false;unit.x=.1;
 update(state,view);const resting=legs();
 state.time=.5;update(state,view);
 assert.deepEqual(legs(),resting);
 for(const {x} of check(group,6,5))assert.ok(x>=0);
 state.units.push({...unit,x:6},{...unit,x:9});
 update(state,view);check(group,18,15);
 update(state,{...view,x:60});check(group,0,0);
 update(state,view);check(group,18,15);
 state.units.length=0;
 update(state,view);check(group,0,0);
});
