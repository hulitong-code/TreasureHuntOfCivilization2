import test from 'node:test';
import assert from 'node:assert/strict';
import {fieldArea,newField} from '../源码/homeland-irrigation.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';

const at=(x,z)=>({x,z});
const start=at(-.48,.45);

test('首块中心跟随按下处，单击开一块，超过半个间距后才扩展',()=>{
 const one={cols:1,rows:1,sites:[start],clipped:false};
 assert.deepEqual(fieldArea(start),one);
 assert.deepEqual(fieldArea(start,at(start.x-.579,start.z+.429)),one);
 const next=fieldArea(start,at(start.x-.58,start.z+.43));
 assert.equal(next.cols,2);
 assert.equal(next.rows,2);
 assert.deepEqual(next.sites[0],start);
});

test('向任意象限拖选都沿长边蛇形行进，覆盖整个矩形且无回头跨行',()=>{
 for(const sx of [-1,1])for(const sz of [-1,1]){
  for(const [cols,rows] of [[1,5],[4,1],[3,3],[4,3],[3,4]]){
   const end=at(start.x+sx*1.16*(cols-1),start.z+sz*.86*(rows-1));
   const area=fieldArea(start,end);
   assert.equal(area.cols,cols);
   assert.equal(area.rows,rows);
   assert.equal(area.clipped,false);
   const path=area.sites.map(p=>[
    Math.round((p.x-start.x)*sx/1.16)||0,Math.round((p.z-start.z)*sz/.86)||0
   ]);
   assert.equal(path.length,cols*rows);
   assert.equal(new Set(path.map(String)).size,cols*rows);
   for(let i=0;i<path.length;i++){
    const [a,b]=path[i];
    assert.ok(a>=0&&a<cols&&b>=0&&b<rows);
    if(i)assert.equal(Math.abs(a-path[i-1][0])+Math.abs(b-path[i-1][1]),1);
    if(i<Math.max(cols,rows))assert.equal(cols>=rows?a:b,i);
   }
  }
 }
});

test('拖至远处仅截断过长的轴，异常坐标不生成候选地',()=>{
 const strip=fieldArea(start,at(-1e6,1.31));
 assert.equal(strip.cols,12);
 assert.equal(strip.rows,2);
 assert.equal(strip.sites.length,24);
 assert.ok(strip.clipped);
 const square=fieldArea(start,at(1e6,-1e6));
 assert.equal(square.sites.length,144);
 assert.ok(square.clipped);
 assert.equal(fieldArea(start,at(start.x+11*1.16,start.z-11*.86)).clipped,false);
 for(const p of [null,at(Infinity,3),at(1,NaN),{}]){
  assert.deepEqual(fieldArea(p,start).sites,[]);
  assert.deepEqual(fieldArea(start,p).sites,[]);
 }
});

test('实景沿河一列三块，通水后可连选两行三列灌溉田，各块互不占地',()=>{
 const land=generateHomeland('0PX7P42'),game=createHomeland(land),s=game.state;
 assert.equal(game.issue('found'),'');game.tick(10);
 const bank=fieldArea(start,at(-.48,2.17));
 assert.equal(bank.sites.length,3);
 for(const p of bank.sites)assert.equal(game.fieldReason(p),'');
 const patch=fieldArea(at(-2.72,1.8),at(-.4,2.66));
 assert.equal(patch.sites.length,6);
 assert.match(game.fieldReason(patch.sites[0]),/河岸/);
 const march=createLocalMarch(land,land.ground);
 const canal=[at(.46,3.38),at(-1.12,3.46),at(-2.72,3.53)];
 assert.equal(game.issue('canal',canal,march,s.units[0]),'');game.tick(20);
 for(const p of patch.sites){
  assert.equal(game.fieldReason(p),'');
  assert.ok(game.watered(p));
  s.plots.push(newField(p));s.fields.push(0);
  assert.match(game.fieldReason(p),/田地/);
 }
});
