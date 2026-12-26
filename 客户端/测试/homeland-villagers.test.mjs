import {buildingScale} from '../源码/homeland-dimensions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createVillagers,createOutpostVillagers} from '../源码/homeland-villagers.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {buildSites} from '../源码/homeland-sites.js';
import {createFarmer} from '../源码/homeland-farmer.js';
import {unitScale} from '../源码/homeland-scale.js';
import {createResidents} from '../源码/homeland-residents.js';
import {createHomeland} from '../源码/homeland-rules.js';

const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');

function people(crowd,men,women){
 const positions=mesh=>Array.from({length:mesh.count},(_,i)=>{
  const matrix=new T.Matrix4();
  mesh.getMatrixAt(i,matrix);
  return new T.Vector3().setFromMatrixPosition(matrix).toArray();
 });
 const m=positions(crowd.getObjectByName('村民 · 笠帽短褐'));
 const w=positions(crowd.getObjectByName('村民 · 挽髻长裳'));
 assert.equal(m.length,men);assert.equal(w.length,women);
 return {men:m,women:w};
}

test('苇湾满额时按性别减员，未征用的村民仍留在原处',()=>{
 const land=generateHomeland('苇湾人家'),group=new T.Group();
 const update=createVillagers(group,land);
 const crowd=group.children[0];
 const state={time:10,founded:false,moved:3,units:[]};
 update(state);assert.equal(crowd.visible,false);
 state.founded=true;
 const show=(men,women)=>{
  update({...state,population:{men,women}});
  return people(crowd,men,women);
 };
 show(5,5);
 const all=show(18,18),trained=show(17,18);
 assert.deepEqual(trained.men,all.men.slice(0,-1));
 assert.deepEqual(trained.women,all.women);
 const next=show(17,17);
 assert.deepEqual(next.men,trained.men);
 assert.deepEqual(next.women,all.women.slice(0,-1));
 show(15,21);
});

test('外地聚点分别显示本地男女居民，避开屋舍和军队',()=>{
 const group=new T.Group(),land=generateHomeland('新乡');
 buildSites(group,land);
 const villages=land.features.filter(s=>s.kind==='village');
 const camps=villages.map(site=>{
  const update=createOutpostVillagers(group,land,site);
  const units=[{x:site.x,z:site.z+1.34}];
  const show=(men,women)=>update({men,women},4,units);
  show(5,5);
  return {crowd:group.children.at(-1),show,site,units};
 });
 const [a,b]=camps;
 a.show(5,4);b.show(12,12);
 for(const camp of camps){
  const {site,crowd,units}=camp;
  const {men,women}=people(crowd,camp===b?12:5,camp===a?4:camp===b?12:5);
  for(const [x,,z] of [...men,...women]){
   assert.ok(Math.hypot(site.x-x,site.z-z)<2);
   assert.ok(land.passable(x,z,true));
   assert.ok(units.every(u=>Math.hypot(u.x-x,u.z-z)>.37));
   assert.ok(group.userData.objects.every(p=>Math.hypot(p.x-x,p.z-z)>.48*buildingScale));
  }
 }
});

test('村民只避让玩家选中的田和沟，施工位置改变时重新选位',()=>{
 const land=generateHomeland('苇湾人家'),group=new T.Group();
 const update=createVillagers(group,land),state={time:0,founded:true,units:[],population:{men:1,women:0}};
 const spot=()=>{
  update(state);
  const [x,,z]=people(group.children[0],1,0).men[0];
  return {x,z};
 };
 const plot={...spot(),w:1.1,d:.8,angle:0};
 state.plots=[plot];
 const bank=spot();
 assert.ok(Math.abs(bank.x-plot.x)>.55||Math.abs(bank.z-plot.z)>.4);
 state.canals=[{path:[{x:bank.x-.5,z:bank.z},{x:bank.x+.5,z:bank.z}]}];
 const dry=spot();
 assert.ok(Math.abs(dry.x-bank.x)>.5||Math.abs(dry.z-bank.z)>.2);
 assert.deepEqual(spot(),dry);
});

test('开拓者落户后立即隐藏行军模型，分邑按新户籍人数绘制村民',()=>{
 const land=generateHomeland('新乡'),group=new T.Group(),game=createHomeland(land),state=game.state;
 assert.equal(game.issue('found'),'');game.tick(10);
 assert.equal(game.produce(2),'');game.tick(6);
 const unit=state.units.find(u=>u.id===2),site=game.nearestVillage(unit);
 unit.x=site.x;unit.z=site.z;
 const actors=createResidents(group,land.ground);
 const view={x:site.x,z:site.z,w:5,h:5};
 actors.update(state.time,state.units,unit.key,view);
 const model=group.getObjectByName('开拓者');
 assert.ok(model.visible);
 assert.equal(game.settle(unit),'');
 actors.update(state.time,state.units,null,view);
 assert.equal(model.visible,false);
 const {population}=state.outposts[0];
 const crowd=createOutpostVillagers(group,land,site);
 crowd(population,state.time,state.units,state);
 people(group.children.at(-1),population.men,population.women);
});

test('农耕者站立时脚底着地，行军时提锄，开田时锄刃入土',()=>{
 const farmer=createFarmer();
 const bounds=new T.Box3().setFromObject(farmer,true);
 assert.ok(Math.abs(bounds.min.y)<1e-5);
 assert.ok(bounds.max.y>.83*unitScale&&bounds.max.y<.95*unitScale);
 const hoe=farmer.getObjectByName('农耕者 · 木柄石锄');
 function blade(time,moving){
  farmer.userData.walk(time,moving,!moving);
  farmer.updateMatrixWorld();
  return new T.Box3().setFromObject(hoe,true).min.y;
 }
 for(let i=0;i<25;i++)assert.ok(blade(i/25,true)>0);
 assert.ok(blade(0,false)>.25*unitScale);
 assert.ok(blade(.75,false)<0);
});
