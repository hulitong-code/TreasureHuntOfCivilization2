import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createChildren} from '../源码/homeland-children.js';
import {adultAge,ageSeconds} from '../源码/homeland-family.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {houseRadius} from '../源码/homeland-dimensions.js';

const {Group,Matrix4,Vector3}=createRequire(new URL('../源码/package.json',import.meta.url))('three');
const view={x:0,z:0,w:10,h:8},flat={ground:()=>.2};
function matrix(mesh,index=0){
 const m=new Matrix4();
 mesh.getMatrixAt(index,m);
 return m;
}
function setup(land=flat){
 const group=new Group(),update=createChildren(group,land);
 const crowd=group.getObjectByName('院前孩童');
 const part=name=>crowd.getObjectByName('院前 · '+name);
 return {crowd,part,update};
}

test('从摇篮长到抛球玩耍和挎篓少年，身高随年龄增加，成年后不再绘制',()=>{
 const {crowd,part,update}=setup();
 const house={site:{x:.34,z:-1},origin:0,progress:1};
 const state={time:0,founded:true,children:[],outposts:[],units:[],houses:[house]};
 const draw=age=>{state.time=age*ageSeconds;update(state,view)};
 draw(0);
 assert.ok(!crowd.visible);
 assert.equal(crowd.children.length,0);
 state.children.push({id:1,sex:'women',house,born:0});
 draw(0);
 assert.equal(part('摇篮').count,1);
 const cradle=matrix(part('摇篮'));
 draw(.5);
 assert.notDeepEqual(matrix(part('摇篮')),cradle);
 draw(2);
 assert.equal(part('摇篮').count,0);
 assert.equal(part('女童').count,1);
 assert.equal(part('布球').count,1);
 const ball=matrix(part('布球')),arm=matrix(part('衣袖'));
 draw(2.1);
 assert.notDeepEqual(matrix(part('布球')),ball);
 assert.notDeepEqual(matrix(part('衣袖')),arm);
 let height=0;
 for(const age of [2.5,5,8,11,12,15,adultAge-.01]){
  draw(age);
  const body=part(age<12?'女童':'少女');
  assert.equal(body.count,1);
  const size=new Vector3().setFromMatrixScale(matrix(body)).y;
  assert.ok(height<size&&size<.45);
  height=size;
 }
 assert.equal(part('布球').count,0);
 draw(adultAge);
 assert.equal(crowd.visible,false);
 assert.ok(crowd.children.every(m=>m.count===0));
});

test('不同聚点相同编号的孩子分别出现在自家门前，镜头移远或离开后隐藏并复用模型',()=>{
 const {crowd,part,update}=setup();
 const homes=[0,7].map((x,origin)=>({origin,site:{x,z:0},progress:1}));
 const children=homes.map((house,i)=>[{house,id:1,sex:i?'women':'men',born:0}]);
 const state={time:18,founded:true,children:children[0],outposts:[{children:children[1]}],units:[],houses:homes};
 update(state,view);
 const boy=part('男童');
 assert.equal(boy.count,1);
 assert.equal(part('女童').count,0);
 update(state,{...view,x:3.5});
 assert.equal(boy.count,1);
 assert.equal(part('女童').count,1);
 assert.ok(Math.abs(matrix(part('女童')).elements[12]-7)<1);
 assert.ok(Math.abs(matrix(boy).elements[12])<1);
 assert.equal(part('衣袖').count,4);
 assert.equal(part('布履').count,4);
 const version=boy.instanceMatrix.version;
 update(state,{...view,w:40});
 assert.equal(crowd.visible,false);
 assert.equal(boy.instanceMatrix.version,version);
 update(state,{...view,x:7});
 assert.equal(boy.count,0);
 assert.equal(part('女童').count,1);
 update(state,view);
 assert.equal(part('男童'),boy);
 assert.equal(boy.count,1);
});

test('渭水同一宅地的三名孩子避开门口工人，成年移交后不残留旧模型',()=>{
 const land=generateHomeland('渭水'),march=createLocalMarch(land,land.ground);
 const game=createHomeland(land),{state}=game;
 assert.equal(game.issue('found'),'');
 game.tick(10);
 const crew=state.units[0],site={x:-3.58,z:3.05};
 assert.equal(game.issue('house',site,march,crew),'');
 game.tick(crew.job.remaining);
 const {crowd,part,update}=setup(land);
 game.tick(30);update(state,view);
 // 这处宅地南面的树冠遮住了院门，最先出生的婴儿应在侧院。
 const first=new Vector3().setFromMatrixPosition(matrix(part('摇篮')));
 assert.ok(Math.abs(first.x-site.x)>houseRadius&&Math.abs(first.z-site.z)<.3);
 for(let i=0;i<2;i++){game.tick(30);update(state,view)}
 assert.equal(state.children.length,3);
 const positions=[];
 for(const kind of ['摇篮','男童','女童','少年','少女']){
  const mesh=part(kind);
  for(let j=0;j<mesh.count;j++){
   const {x,y,z}=new Vector3().setFromMatrixPosition(matrix(mesh,j));
   assert.ok(Math.hypot(x-site.x,z-site.z)<1.05);
   assert.ok(Math.hypot(x-crew.x,z-crew.z)>.43);
   assert.ok(y>=land.ground(x,z));
   for(const p of positions)assert.ok(Math.hypot(p.x-x,p.z-z)>.23);
   positions.push({x,z});
  }
 }
 assert.equal(positions.length,3);
 assert.equal(part('摇篮').count,1);
 assert.equal(part('布球').count,1);
 assert.equal(part('少年').count+part('少女').count,1);
 game.tick(300);
 assert.equal(state.children.length,0);
 assert.equal(state.population.men+state.population.women,17);
 update(state,view);
 assert.equal(crowd.visible,false);
});
