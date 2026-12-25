import test from 'node:test';
import assert from 'node:assert/strict';
import {generateHomeland} from '../源码/homeland-terrain.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {createHomeland} from '../源码/homeland-rules.js';
import {dispatchBuilding} from '../源码/homeland-dispatch.js';
import {townYield} from '../源码/homeland-stores.js';

const land=generateHomeland('0DTX3DR');
function start(){
 const game=createHomeland(land),march=createLocalMarch(land,land.ground);
 const s=game.state,chart={known:()=>false,explored:()=>true};
 assert.equal(game.issue('found'),'');game.tick(16);
 const build=(kind,index=0)=>dispatchBuilding(game,land,march,chart,index,kind);
 return {game,s,chart,march,build};
}

test('聚点自动选址遇到资源、行动点或用地不足时不扣费、不占地',()=>{
 const {chart,s,build}=start();
 const stock=s.stores.stock;
 stock.wood=19;
 assert.match(build('house'),/木材/);
 stock.wood=20;s.ap=2;
 assert.match(build('house'),/行动点/);
 assert.match(build('stone'),/行动点/);
 s.ap=5;chart.explored=()=>false;
 const before={...stock};
 assert.match(build('house'),/宅地/);
 assert.deepEqual(stock,before);
 assert.equal(s.ap,5);assert.equal(s.houses.length+s.facilities.length,0);
 assert.ok(!s.units[0].job);
});

test('一键派工保留行军命令，不能从其他聚点抽调待命劳作队',()=>{
 const {game,s,march,build}=start();
 const crew=s.units[0];
 assert.equal(march.send(crew,0,0,s),'');
 const before=structuredClone(crew);
 assert.match(build('house'),/空闲/);
 assert.deepEqual(crew,before);
 assert.equal(game.produce(6),'');game.tick(5);
 s.units[1].origin=1;
 assert.match(build('wood'),/空闲/);
 assert.equal(s.ap,5);assert.equal(s.facilities.length,0);
});

test('两支队伍并行施工时各占一处产地，竣工后详情与总账同步增产',()=>{
 const {game,s,build}=start();
 assert.equal(game.produce(6),'');game.tick(5);
 const baseline=townYield(s,s).wood;
 assert.equal(build('wood'),'');game.tick(1);
 assert.equal(build('wood'),'');
 assert.equal(s.ap,0);
 assert.equal(s.facilities.length,2);
 assert.notEqual(s.facilities[0].site,s.facilities[1].site);
 assert.equal(townYield(s,s).wood,baseline);
 game.tick(180);
 assert.equal(townYield(s,s).wood,baseline+36);
 assert.equal(s.stores.rates.wood,baseline+36);
 assert.equal(s.stores.ledger.shell,10);
});
