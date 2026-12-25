import test from 'node:test';
import assert from 'node:assert/strict';
import {mountainHeight,crestRocks,ridgeKind,ridgeTitles} from '../源码/homeland-ridges.js';
import {generateHomeland} from '../源码/homeland-terrain.js';

const land=generateHomeland('15WW9EP');

test('山脊褶皱保持通行线两侧的分类，低地与浅滩高度完全不变',()=>{
 for(let i=-40;i<=395;i++){
  const y=i/100;
  for(const [x,z] of [[112,68],[20,-21],[15,68],[-110,-52]]){
   const h=mountainHeight(x+i/7,z,y);
   if(y<=1.56)assert.equal(h,y);
   else assert.ok(h>1.56&&h<4.5);
  }
 }
 assert.equal(crestRocks(land,-8,0).length,0);
 for(const p of land.fords)assert.ok(land.passable(p.x,p.z));
});

test('三条山系的模型按种子留在山内，平移回来不重排',()=>{
 for(const [x,z,id] of [[112,68,'songwall'],[20,-21,'mangbluff'],[15,68,'wananridge']]){
  assert.equal(ridgeKind(x,z),id);
  const ids=new Set();
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const a=(Math.floor(x/8)+i)*8,b=(Math.floor(z/8)+j)*8;
   const peaks=crestRocks(land,a,b);
   assert.deepEqual(peaks,crestRocks(land,a,b));
   for(const p of peaks){
    ids.add(p.id);
    assert.ok(!land.passable(p.x,p.z));
    assert.ok(p.y<land.ground(p.x,p.z)&&p.r>1);
    for(let k=0;k<12;k++){
     const t=k*Math.PI/6;
     assert.ok(!land.passable(p.x+.5*p.r*Math.cos(t),p.z+.5*p.r*Math.sin(t)));
    }
   }
  }
  assert.ok(ids.has(id),id);
 }
});

test('近景和未探明山头不显示山名，拉远后只给已探明的山岭题名',()=>{
 const ink=[],draw=ridgeTitles(land);
 const noop=()=>{};
 const ctx={save:noop,restore:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop,
  strokeText:noop,fillText:text=>ink.push(text.replace(/\s/g,'')),canvas:{clientWidth:1280,clientHeight:720}};
 const camp={view:{w:20},screen:()=>({x:300,y:300})};
 draw(ctx,camp,true,()=>false);
 assert.deepEqual(ink,[]);
 camp.view.w=10;draw(ctx,camp,false,()=>true);
 assert.deepEqual(ink,[]);
 camp.view.w=20;draw(ctx,camp,true,p=>p.name==='万安山');
 assert.deepEqual(ink,['万安山']);
});
