import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHamlet} from '../源码/homeland-hamlet.js';
import {buildSites} from '../源码/homeland-sites.js';

const T=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const land=generateHomeland('0DTX3DR');
function fixture(){
 const region=new T.Group();
 const lots=land.homes.map((p,i)=>({...p,id:'cottage',variant:i===1?'farmstead':'cottage',angle:0}));
 const state={site:land.hub,index:0,fields:[],name:'苇湾',houses:[],units:[],moved:0};
 const tick=createHamlet(region,land,state,lots);
 const mesh=name=>region.getObjectByName('村巷 · '+name);
 tick(state);
 return {region,lots,state,tick,track:mesh('夯土'),gate:mesh('门楼与粮囷')};
}
function check(mesh){
 const {position,color,normal}=mesh.geometry.attributes;
 assert.ok(position.count>36&&position.count===color.count&&normal.count===position.count);
 for(const attr of [position,color,normal])assert.ok(attr.array.every(Number.isFinite));
}
test('苇湾建成后连通院舍，三户迁居时村巷随门前位置更新，旧几何释放',()=>{
 const {region,lots,state,tick,track,gate}=fixture();
 check(track);check(gate);
 const old=track.geometry;
 let disposed=false;
 old.addEventListener('dispose',()=>disposed=true);
 tick(state);
 assert.equal(old,track.geometry);
 for(let i=0;i<3;i++){
  Object.assign(lots[i],land.shelters[i]);
  state.moved++;
  tick(state);
  check(track);
  assert.equal(region.children[0].children.length,4);
 }
 assert.ok(disposed);
 assert.ok(track.geometry.boundingSphere.center.x<old.boundingSphere.center.x);
});
test('分聚点仅响应本邑开田、人物到任或居民屋竣工，村路贴合地面且无每帧重建',()=>{
 const {region,state,tick,gate}=fixture(),original=gate.geometry;
 const site=land.features.find(p=>p.kind==='village');
 buildSites(region,{...land,features:[site],fords:[]});
 const town={site,index:1,name:site.name,fields:[.95]};
 const update=createHamlet(region,land,town);
 const hearth=region.userData.objects.find(p=>p.id==='hearth');
 assert.ok(hearth.webOnly&&Math.hypot(hearth.x-site.x,hearth.z-site.z)<1);
 const g=region.getObjectByName(site.name+' · 村巷');
 update(state);
 const [road,objects]=g.children;
 check(road);check(objects);
 const {position}=road.geometry.attributes;
 for(let i=0;i<position.count;i++){
  const y=land.ground(position.getX(i),position.getZ(i));
  assert.ok(Math.abs(position.getY(i)-y-.008)<1e-5);
 }
 let last=objects.geometry;
 state.units.push({origin:1,initial:true});
 state.houses.push({origin:1,progress:.99});
 update(state);
 assert.equal(last,objects.geometry);
 for(const done of [()=>town.fields[0]=1,()=>state.units.push({origin:1}),()=>state.houses[0].progress=1]){
  done();update(state);tick(state);
  check(objects);
  assert.ok(objects.geometry.attributes.position.count>last.attributes.position.count);
  assert.equal(gate.geometry,original);
  last=objects.geometry;
  update(state);
  assert.equal(last,objects.geometry);
 }
});
