import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createHamlet} from '../源码/homeland-hamlet.js';
import {buildSites} from '../源码/homeland-sites.js';
import {buildingScale} from '../源码/homeland-dimensions.js';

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
 assert.equal(region.getObjectByName(site.name).scale.x,buildingScale);
 assert.equal(objects.scale.y,buildingScale);
 assert.equal(hearth.r,.236*buildingScale);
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
test('台基、篱架、门幡和陶器共用同一张细节图，混合器物按面标记材质',()=>{
 const {region,gate}=fixture();
 const {craft,position}=gate.geometry.attributes;
 assert.equal(craft.count,position.count);
 assert.deepEqual([...new Set(craft.array)].sort(),[1,2,3]);
 const wall=region.getObjectByName('村落 · 台基与陶器');
 assert.equal(wall.geometry.attributes.craft.count,wall.geometry.attributes.position.count);
 const rail=region.getObjectByName('村落 · 围栏与晒谷架');
 let texture;
 for(const {material} of [gate,wall,rail]){
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/varying vec3 craftUV;\s+uniform sampler2D craftGrain;/);
  const map=shader.uniforms.craftGrain.value;
  assert.ok(map.isDataTexture&&map.generateMipmaps);
  assert.equal(map.image.data.length,256*256*4);
  texture??=map;
  assert.equal(texture,map);
 }
});
test('陶罐随建村，粮囷随首块田落成。两个模型独立交替，镜头移远立刻恢复替身',()=>{
 const {region,state,tick,gate}=fixture();
 const at=id=>region.userData.objects.find(o=>o.id===id);
 const jars=at('kilnjars'),silo=at('milletbin');
 assert.ok(jars.webOnly&&!jars.cleared&&silo.webOnly&&silo.cleared);
 assert.ok(Math.abs(silo.y-land.ground(silo.x,silo.z))<.05);
 assert.equal(jars.y,land.ground(state.site.x,state.site.z)+.05*buildingScale);
 assert.ok(Math.hypot(jars.x-silo.x,jars.z-silo.z)>(silo.r+jars.r)/2);
 const count=()=>gate.geometry.attributes.position.count;
 const original=count();
 state.fields.push(.99);
 assert.equal(tick(state),false);assert.equal(count(),original);
 state.fields[0]=1;
 assert.equal(tick(state),true);assert.ok(!silo.cleared);
 const complete=count();assert.ok(complete>original);
 const current=gate.geometry;
 assert.equal(tick(state),false);tick.updateFallbacks();
 assert.equal(gate.geometry,current);
 silo.modelReady=true;tick.updateFallbacks();
 assert.equal(count(),original);
 jars.modelReady=true;tick.updateFallbacks();
 const minimum=count();assert.ok(minimum<original);
 silo.modelReady=false;tick.updateFallbacks();
 assert.equal(count(),complete-original+minimum);
 jars.modelReady=false;tick.updateFallbacks();
 assert.equal(count(),complete);
 state.fields.pop();
 assert.equal(tick(state),true);assert.ok(silo.cleared);assert.equal(count(),original);
});
