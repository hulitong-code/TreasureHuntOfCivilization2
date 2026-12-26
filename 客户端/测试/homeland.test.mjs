import {hallWidth,hallDepth,hallDoor} from '../源码/homeland-dimensions.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeland, orders, residents} from '../源码/homeland-rules.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {generateHomeland} from '../源码/homeland-terrain.js';

const point = (x,z) => ({x,z});
const land = {
  founder: point(0,0),
  bounds:{minX:-12,maxX:12,minZ:-12,maxZ:12},
  trail: [point(-.5,0),point(-2,0),point(-2,-1),point(-4,-1)],
  homes: [point(-.2,-1),point(-.6,-1),point(-1,-1)],
  shelters: [point(-4,-2),point(-4,-3),point(-5,-2)]
};
const camp={...land,hub:point(-2.48,-1.7),ground:()=>.2,shore:(x,z)=>5-z,passable:()=>true};
const campMarch=createLocalMarch(camp,camp.ground);
const ditch=[point(.2,4.6),point(.2,.35)];
function startCanal(game){
  const crew=game.state.units[0];
  assert.equal(game.issue('canal',ditch,campMarch,crew),'');
  return crew.job;
}
// 多个种子的河岸上都可人工选取这处水口与沿渠两块地。
const channel=[point(.5,3.4),point(-2.72,3.53)];
const firstSite=point(-2.4,2.5),secondSite=point(-.6,2.5);

function established(terrain=camp){
  const game=createHomeland(terrain);
  assert.equal(game.issue('found'),'');
  game.tick(game.state.job.remaining);
  assert.ok(game.state.founded);
  return game;
}

test('时间流逝不会自行开田，必须指定空地并付费',()=>{
  const game=established(),{state,tick,cultivate}=game;
  const farmer=train(game,5);
  tick(120);
  assert.deepEqual(state.fields,[]);
  for (const i of [undefined,-1,.5,3,null])assert.ok(cultivate(farmer,i,campMarch));
  assert.ok(game.issue('other'));
  assert.equal(state.ap,5);
  assert.equal(state.job,null);
  for (const x of [-1,-3,-5]) {
    const i=state.plots.length,site=point(x,4);
    assert.equal(cultivate(farmer,site,campMarch),'');
    assert.equal(state.ap,3);
    tick(2);
    assert.equal(state.fields[i],0);
    campMarch.tick(farmer,30);
    assert.deepEqual(position(farmer),site);
    tick(2);
    assert.ok(state.fields[i]>0 && state.fields[i]<1);
    tick(1);
    assert.equal(state.fields[i],1);
    assert.ok(cultivate(farmer,site,campMarch));
  }
  assert.deepEqual(state.fields,[1,1,1]);
});

test('每秒回复一点，上限五点，施工中即使满点也不能派同一队伍',()=>{
  const game=established(),{state,tick,issue}=game;
  const job=startCanal(game),crew=state.units[0];
  assert.equal(state.ap,1);
  tick(.25);
  assert.equal(state.ap,1.25);
  tick(2.75);
  assert.equal(state.ap,4);
  assert.ok(state.canals[0].progress>0 && state.canals[0].progress<1);
  tick(job.remaining-.1);
  assert.equal(state.ap,5);
  assert.equal(crew.job.phase,'work');
  for (const kind of ['canal','road','house']) {
    assert.match(issue(kind,undefined,campMarch,crew),/正在执行/);
    assert.equal(state.ap,5);
  }
  tick(10);
  assert.equal(crew.job,null);
  assert.equal(state.canals[0].progress,1);
  assert.equal(issue('canal',[ditch[1],point(2,.35)],campMarch,crew),'');
  assert.equal(state.ap,1);
});

test('先勘察再逐户转移，路径连续、无涉水和瞬移',()=>{
  const original = structuredClone(land);
  const {state,tick,issue} = createHomeland(land);
  assert.match(issue('move'),/勘察/);
  for (const kind of ['survey','move','move','move']) {
    const initial = state.moved;
    assert.equal(issue(kind,2),'');
    const phases = new Set();
    const positions = [];
    let last = land.founder, progress = 0;
    while (state.job) {
      const {party,job} = state;
      assert.equal(party.phase,job.phase);
      phases.add(job.phase);
      assert.ok(party.x<=.65 && Number.isFinite(party.yaw));
      assert.ok(Math.hypot(party.x-last.x,party.z-last.z)<.03);
      assert.ok(job.progress>=progress && job.progress<1);
      progress = job.progress;
      last = {x:party.x,z:party.z};
      if (job.phase==='work') positions.push(last);
      tick(.01);
    }
    assert.deepEqual([...phases],['out','work','back']);
    assert.ok(Math.hypot(last.x,last.z)<.03);
    const visited = p => positions.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<.03);
    if (kind==='move') {
      assert.ok([land.homes[initial],...land.trail,land.shelters[initial]].every(visited));
      assert.equal(state.moved,initial+1);
    }
    if (kind==='survey') {
      assert.ok(land.trail.every(visited));
      assert.equal(state.trail,1);
      assert.ok(issue('survey'));
    }
  }
  assert.equal(state.moved,3);
  assert.ok(issue('move'));
  assert.deepEqual(land,original);
});

test('整帧越过任务与小步推进结果一致',()=>{
  const deposit={kind:'wood',x:-3.7,z:.84};
  const map={...camp,features:[deposit],ground:()=>.2,passable:()=>true};
  const a=createHomeland(map,()=>true),b=createHomeland(map,()=>true);
  for (const kind of Object.keys(orders)) {
    for(const game of [a,b]){
      const sites={canal:ditch,road:point(-3.2,1.8),build:deposit,house:point(-6.6,0)};
      const args=sites[kind]?[sites[kind],createLocalMarch(map,map.ground),game.state.units[0]]:[0];
      assert.equal(game.issue(kind,...args),'');
    }
    a.tick(12);
    for (let i=0;i<120;i++) b.tick(.1);
    assert.ok(Math.abs(a.state.time-b.state.time)<1e-8);
    assert.deepEqual({...b.state,time:a.state.time},a.state);
    assert.equal(a.state.job,null);
  }
});

test('奠基者只可建立聚点，误发派工指令不会扣点、占用队伍或改变任务进度',()=>{
  const {state,issue,reason}=createHomeland(generateHomeland('0DTX3DR'));
  const before=structuredClone(state);
  for(const kind of Object.keys(orders)){
    if(kind==='found')continue;
    assert.match(reason(kind,0),/先建立聚点/);
    assert.match(issue(kind,0),/先建立聚点/);
  }
  assert.deepEqual(state,before);
  assert.equal(issue('found'),'');
  assert.equal(state.ap,2);
});

test('建立聚点需三点，竣工后即可生产，不能重复建立',()=>{
  const {state,issue,tick,produce}=createHomeland(camp);
  assert.ok(createHomeland(land).issue('found'));
  assert.ok(produce(0));
  assert.equal(state.production,null);
  assert.equal(state.ap,5);
  state.ap=2.75;
  assert.ok(issue('found'));
  assert.equal(state.building,false);
  assert.equal(state.job,null);
  tick(.25);
  assert.equal(issue('found'),'');
  assert.equal(state.ap,0);
  assert.equal(state.job.phase,'out');
  assert.ok(state.building);
  assert.equal(state.foundation,0);
  tick(2);
  assert.equal(state.job.phase,'work');
  assert.ok(state.foundation>0&&state.foundation<1);
  assert.equal(state.founded,false);
  assert.ok(issue('found'));
  assert.ok(issue('canal',ditch));
  assert.ok(produce(1));
  assert.equal(state.ap,2);
  tick(state.job.remaining-.2);
  assert.equal(state.job.phase,'back');
  assert.equal(state.foundation,1);
  assert.ok(state.founded&&!state.building);
  assert.ok(issue('survey'));
  assert.equal(produce(1),'');
  tick(.25);
  assert.equal(state.job,null);
  assert.ok(issue('found'));
  assert.deepEqual(state.units.map(u=>u.id),[6]);
  assert.deepEqual(state.population,{men:5,women:5});
  assert.equal(state.production.id,1);
});

test('生产和劳作共享行动点但可以并行，生产槽唯一，取消只退实付点数',()=>{
  const game=established(),{state,issue,tick,produce,cancelProduction,productionReason}=game;
  for(const id of [-1,residents.length,1.5,'0',undefined,null])assert.ok(produce(id));
  assert.equal(state.ap,5);
  startCanal(game);
  tick(.99);
  assert.ok(productionReason(1));
  assert.ok(produce(1));
  assert.equal(state.production,null);
  tick(.01);
  assert.equal(produce(1),'');
  assert.equal(state.ap,0);
  tick(3);
  assert.equal(state.production.progress,.75);
  assert.equal(state.production.remaining,1);
  assert.equal(state.units[0].job.kind,'canal');
  const before=structuredClone(state);
  assert.ok(produce(1));
  assert.ok(produce(2));
  assert.deepEqual(state,before);
  cancelProduction();
  assert.equal(state.ap,5);
  assert.equal(state.production,null);
  assert.deepEqual(state.units[0].job,before.units[0].job);
  tick(12);
  assert.equal(state.canals[0].progress,1);
  assert.deepEqual(state.units.map(u=>u.id),[6]);
  assert.equal(produce(3),'');
  tick(residents[3].seconds);
  assert.equal(produce(1),'');
  assert.equal(state.ap,4);
  assert.equal(issue('house',point(-6.6,0),campMarch,state.units[0]),'');
  cancelProduction();
  cancelProduction();
  assert.equal(state.ap,2);
  tick(12);
  assert.deepEqual(state.units.map(u=>u.id),[6,3]);
  assert.equal(produce(4),'');
  tick(3);
  cancelProduction();
  assert.equal(state.ap,5);
});

test('六类人物陆续到任后仍可继续生产，专长影响后续费用与工期',()=>{
  const trained=established(),basic=established();
  const {state,produce,tick,has,price}=trained;
  assert.equal(residents.length,7);
  assert.ok(has(6));
  for(const id of [3,1,0,2,4,5]){
    const {cost,seconds}=residents[id];
    const paid=cost-(has(3)?1:0);
    assert.equal(price(id),paid);
    assert.equal(produce(id),'');
    assert.equal(state.ap,5-paid);
    tick(seconds-.01);
    assert.equal(has(id),false);
    tick(.01);
    assert.equal(state.production,null);
    assert.equal(has(id),true);
    if(state.population[residents[id].sex]===1)assert.match(trained.productionReason(id),/需留/);
    else assert.equal(trained.productionReason(id),'');
    assert.equal(state.ap,5);
    const unit=state.units.at(-1);
    assert.equal(unit.id,id);
    assert.equal(unit.ap,5);
    assert.ok(!unit.moving&&!unit.resting&&!unit.target);
    for(const other of state.units.slice(0,-1))assert.ok(Math.hypot(unit.x-other.x,unit.z-other.z)>.51);
  }
  assert.equal(state.units.length,7);
  assert.deepEqual(state.population,{men:1,women:3});
  assert.deepEqual([trained.count(),trained.deployed(),trained.used()],[4,6,10]);
  for(const kind of ['survey','move']){
    assert.equal(basic.issue(kind,0),'');
    assert.equal(trained.issue(kind,0),'');
    assert.equal(state.ap,basic.state.ap+(kind==='move'?1:0));
    assert.equal(state.job.remaining*2,basic.state.job.remaining);
    basic.tick(30);trained.tick(30);
  }
  assert.equal(startCanal(trained).remaining*2,startCanal(basic).remaining);
  basic.tick(20);trained.tick(20);
  const farmers=[train(basic,5),state.units.find(u=>u.id===5)];
  for(const [i,game] of [basic,trained].entries()){
    assert.equal(game.cultivate(farmers[i],point(-1,4),campMarch),'');
  }
  assert.equal(farmers[0].tilling.seconds,2*farmers[1].tilling.seconds);
});

test('重复生产同职业不叠加生产优惠、迁居减耗或劳作加速',()=>{
  for(const [id,commands] of [[0,['move']],[1,['survey']],[2,['move']],[3,[]],[4,[]]]){
    const one=established(),two=established();
    for(const game of [one,two]){
      for(let n=0;n<(game===one?1:2);n++){
        assert.equal(game.produce(id),'');
        game.tick(residents[id].seconds);
      }
      assert.ok(game.has(id,0));
      if(commands.includes('move')){
        assert.equal(game.issue('survey'),'');
        game.tick(20);
      }
    }
    if(id===4)assert.equal(startCanal(one).remaining,startCanal(two).remaining);
    for(const other of residents.keys())assert.equal(one.price(other),two.price(other));
    for(const kind of commands){
      assert.equal(one.issue(kind,0),'');
      assert.equal(two.issue(kind,0),'');
      assert.equal(one.state.ap,two.state.ap);
      assert.equal(one.state.job.remaining,two.state.job.remaining);
      one.tick(30);two.tick(30);
    }
  }
});

test('长帧与逐帧结算的生产和劳作一致，中途到任不改变已派工期',()=>{
  const a=established(),b=established();
  for(const game of [a,b]){
    assert.equal(game.produce(4),'');
    game.tick(2);
    startCanal(game);
  }
  const duration=a.state.units[0].job.remaining;
  a.tick(12);
  for(let i=0;i<32;i++)b.tick(.125);
  assert.ok(b.has(4));
  assert.equal(b.state.units[0].job.remaining,duration-4);
  for(let i=0;i<64;i++)b.tick(.125);
  assert.deepEqual({...b.state,time:a.state.time},a.state);
  assert.equal(a.state.canals[0].progress,1);
  assert.deepEqual(a.state.units.map(u=>u.id),[6,4]);
  assert.equal(a.state.production,null);
  assert.equal(a.state.job,null);
});

test('苇湾仅在奠基竣工时安置五男五女，没有居民屋就不会自动增加人口',()=>{
 const game=createHomeland(camp),{state}=game;
 assert.equal(game.count(),0);
 assert.equal(game.issue('found'),'');game.tick(1);
 assert.equal(game.count(),0);
 game.tick(3.5);
 assert.ok(state.founded);
 assert.deepEqual(state.population,{men:5,women:5});
 assert.equal(game.capacity(),12);
 assert.equal(game.admit,undefined);
 assert.ok(game.produce('household'));
 assert.ok(game.issue('household'));
 assert.equal(state.production,null);
 assert.equal(state.ap,5);
 assert.equal(game.produce(1),'');
 game.tick(1);
 game.cancelProduction();
 assert.equal(state.ap,5);assert.equal(game.count(),10);
 assert.equal(game.produce(1),'');
 game.tick(5);assert.equal(game.count(),9);
 assert.deepEqual(state.population,{men:4,women:5});
 assert.equal(game.deployed(),1);assert.equal(game.used(),10);
 game.tick(300);
 assert.equal(game.used(),10);
 assert.equal(state.births,0);
 assert.equal(game.family().pairs,0);
});

test('开田疏沟和迁居只扩大容量，劳作效率由成年人数量决定',()=>{
 const g=createHomeland(camp);
 function finish(command,i){
  assert.equal(g.issue(command,i),'');
  g.tick(60);
 }
 finish('found');
 const farmer=train(g,5);
 function farm(z){
  assert.equal(g.cultivate(farmer,point(-1,z),campMarch),'');
  campMarch.tick(farmer,30);
  g.tick(5);
 }
 farm(4);
 assert.equal(g.capacity(),16);
 assert.equal(g.used(),10);
 finish('survey');startCanal(g);g.tick(20);
 assert.equal(g.capacity(),18);
 farm(3);farm(2);
 assert.equal(g.capacity(),30);
 for(let i=0;i<3;i++)finish('move');
 assert.equal(g.capacity(),36);
 assert.equal(g.used(),10);
 assert.equal(g.bonus(),0);
 // 对照相同聚点的成年人口档位与工期。
 const base=established();
 base.issue('survey');
 for(const [adults,bonus] of [[13,0],[14,5],[36,30]]){
  const sample=established();
  sample.state.population.men=adults-5;
  sample.state.moved=3;
  assert.equal(sample.bonus(),bonus);
  assert.equal(sample.issue('survey'),'');
  assert.ok(Math.abs(base.state.job.remaining/sample.state.job.remaining-(1+bonus/100))<1e-8);
 }
});

const position=u=>point(u.x,u.z);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function twoCrews(seed){
  const terrain=generateHomeland(seed),game=established(terrain);
  const march=createLocalMarch(terrain,terrain.ground);
  assert.equal(game.produce(6),'');
  game.tick(residents[6].seconds);
  const [a,b]=game.state.units;
  assert.notEqual(a.key,b.key);
  return {game,march,terrain,a,b};
}

function train(game,id){
  assert.equal(game.produce(id),'');
  game.tick(residents[id].seconds);
  const unit=game.state.units.at(-1);
  assert.equal(unit.id,id);
  return unit;
}

function specialists(seed){
  const terrain=generateHomeland(seed),game=established(terrain);
  const march=createLocalMarch(terrain,terrain.ground);
  const [crew]=game.state.units;
  return {game,march,terrain,crew,scout:train(game,1),settler:train(game,2),farmer:train(game,5)};
}

test('聚点成立后劳作队不能代替专职人物，选错人物不会扣点或中断原来的行军',()=>{
  const {game:g,march,terrain,crew,scout,settler,farmer}=specialists('渭水'),{state}=g;
  const plot=firstSite;
  assert.equal(march.send(crew,plot.x,plot.z,state),'');
  const before=structuredClone(state);
  for(const unit of [crew,settler,farmer])assert.match(g.issue('survey',undefined,march,unit),/勘河人/);
  for(const unit of [scout,settler,farmer])assert.match(g.issue('canal',channel,march,unit),/劳作队/);
  for(const unit of [crew,scout,settler])assert.match(g.cultivate(unit,firstSite,march),/农耕者/);
  assert.deepEqual(state,before);
  assert.equal(g.issue('survey',undefined,march,scout),'');
  g.tick(30);
  // 新址已勘察，排除勘察前置条件造成的误判。
  const surveyed=structuredClone(state);
  for(const unit of [crew,scout,farmer])assert.match(g.issue('move',undefined,march,unit),/开拓者/);
  assert.deepEqual(state,surveyed);
  march.tick(crew,30);
  assert.deepEqual(position(crew),position(plot));
});

test('勘河人与开拓者各自往返，劳作队留在沟尾，农耕者抵达田地后开垦，沿途避开深水、峭壁和聚点院墙',()=>{
  for(const seed of ['苇湾','河洛']){
    const {game:g,march,terrain,crew,scout,settler,farmer}=specialists(seed),{state}=g;
    function checkPath(unit,last){
      assert.ok(terrain.passable(unit.x,unit.z,true));
      assert.ok(Math.abs(unit.x-terrain.hub.x)>=hallWidth||Math.abs(unit.z-terrain.hub.z)>=hallDepth);
      assert.ok(distance(last,unit)<.03);
    }
    assert.match(g.issue('move',undefined,march,settler),/勘察/);
    for(const [kind,unit] of [['survey',scout],['canal',crew],['move',settler],['move',settler],['move',settler]]){
      const start=position(unit),moved=state.moved;
      assert.equal(g.issue(kind,kind==='canal'?channel:undefined,march,unit),'',seed+' '+kind);
      assert.equal(state.job,null);
      assert.equal(state.party,null);
      const stages=new Set();
      for(let i=0;i<10000&&unit.job;i++){
        const last=position(unit);
        stages.add(unit.job.phase);
        g.tick(.005);
        checkPath(unit,last);
      }
      assert.deepEqual([...stages],kind==='canal'?['out','work']:['out','work','back']);
      assert.equal(unit.job,null);
      assert.equal(unit.moving,false);
      assert.ok(distance(unit,kind==='canal'?channel[1]:start)<1e-8);
      if(kind==='move')assert.equal(state.moved,moved+1);
    }
    assert.equal(g.cultivate(farmer,firstSite,march),'');
    for(let i=0;i<5000&&farmer.tilling;i++){
      const last=position(farmer);
      march.tick(farmer,.01);
      g.tick(.01);
      checkPath(farmer,last);
      if(farmer.target)assert.equal(state.fields[0],0);
    }
    assert.equal(farmer.tilling,null);
    assert.deepEqual(position(farmer),firstSite);
    assert.equal(state.trail,1);assert.equal(state.canals[0].progress,1);
    assert.equal(state.moved,3);assert.deepEqual(state.fields,[1]);
    assert.match(g.issue('move',undefined,march,settler),/全部转移/);
  }
});

test('勘察和疏沟可与生产并行，迁居和开田可同时推进，重复派同一任务不扣点',()=>{
  const {game:g,march,terrain,crew,scout,settler,farmer}=specialists('上游'),{state}=g;
  const otherScout=train(g,1),otherSettler=train(g,2),otherFarmer=train(g,5),otherCrew=train(g,6);
  assert.equal(march.send(scout,firstSite.x,firstSite.z,state),'');
  march.tick(scout,.35);
  assert.ok(scout.target);
  const ends=[position(scout),channel[1]];
  assert.equal(g.issue('survey',undefined,march,scout),'');
  assert.equal(scout.target,null);
  assert.deepEqual(position(scout),ends[0]);
  assert.match(g.issue('survey',undefined,march,otherScout),/已有队伍/);
  assert.ok(g.issue('survey',undefined,march,scout));
  assert.match(g.issue('canal',channel,march,crew),/行动点/);
  assert.equal(state.ap,3);
  g.tick(1);
  assert.equal(g.issue('canal',channel,march,crew),'');
  assert.equal(scout.job.kind,'survey');
  assert.equal(crew.job.kind,'canal');
  assert.match(g.issue('canal',channel,march,otherCrew),/沟渠/);
  assert.equal(state.ap,0);
  g.tick(2);
  assert.equal(g.produce(1),'');
  assert.equal(state.production.id,1);
  assert.equal(scout.job.kind,'survey');
  assert.equal(crew.job.kind,'canal');
  g.tick(30);
  assert.equal(state.units.filter(u=>u.id===1).length,3);
  assert.equal(state.trail,1);assert.equal(state.canals[0].progress,1);
  for(const [i,u] of [scout,crew].entries()){
    assert.equal(u.job,null);
    assert.ok(distance(ends[i],u)<1e-8);
  }
  assert.equal(g.issue('move',undefined,march,settler),'');
  assert.match(g.issue('move',undefined,march,otherSettler),/已有队伍/);
  assert.equal(state.ap,2);
  assert.equal(g.cultivate(farmer,firstSite,march),'');
  assert.equal(state.ap,0);
  g.tick(2);
  assert.equal(settler.job.kind,'move');
  assert.ok(g.cultivate(otherFarmer,firstSite,march));
  assert.equal(state.ap,2);
  assert.equal(g.cultivate(otherFarmer,secondSite,march),'');
  for(const u of [farmer,otherFarmer])march.tick(u,30);
  g.tick(30);
  assert.equal(state.moved,1);
  assert.deepEqual(state.fields,[1,1]);
});

test('铺路从队伍脚下延伸到选定地点，跨河经浅滩，竣工后留在终点并可接着铺路',()=>{
  const {game:g,march,terrain,a,b}=twoCrews('渭水'),{state}=g;
  const water=point((terrain.west(0)+terrain.east(0))/2,0);
  const target=terrain.features.filter(p=>p.x>terrain.east(p.z)+1)
    .reduce((best,p)=>distance(p,a)<distance(best,a)?p:best);
  const start=position(a);
  assert.ok(createHomeland(terrain).issue('road',target,march));
  for(const dest of [undefined,water,point(a.x+.1,a.z)]){
    assert.ok(g.issue('road',dest,march,a));
    assert.equal(state.ap,5);assert.equal(state.roads.length,0);
    assert.ok(!a.job);
  }
  assert.equal(g.issue('road',target,march,a),'');
  assert.equal(state.ap,2);assert.equal(state.roads.length,1);
  const [road]=state.roads;
  assert.equal(road.progress,0);
  assert.deepEqual(road.path[0],{...start,length:0});
  assert.deepEqual(road.path.at(-1),{...position(target),length:road.length});
  for(let i=1;i<road.path.length;i++)assert.ok(road.path[i].length>road.path[i-1].length);
  g.tick(1);
  assert.equal(g.roadPlan(b,target,march).error,undefined);
  assert.equal(state.ap,3);assert.equal(state.roads.length,1);
  assert.equal(g.issue('road',firstSite,march,b),'');
  assert.equal(state.ap,0);
  let crossed=false;
  for(let i=0;i<10000&&a.job;i++){
    const before=road.progress;
    assert.ok(terrain.passable(a.x,a.z,false));
    if(a.x>terrain.west(a.z)&&a.x<terrain.east(a.z))crossed=true;
    g.tick(.025);
    assert.ok(road.progress>=before);
  }
  assert.ok(crossed);
  assert.equal(a.job,null);assert.equal(b.job,null);
  assert.deepEqual(state.roads.map(r=>r.progress),[1,1]);
  assert.ok(distance(a,target)<1e-8);
  assert.ok(distance(b,firstSite)<1e-8);
  assert.match(g.issue('road',start,march,a),/已有道路/);
  assert.equal(g.issue('road',terrain.hub,march,a),'');
  assert.ok(distance(state.roads[2].path[0],target)<1e-8);
  // 落在结算容差内时，任务和道路必须同时标记完工，行军加成才能生效。
  g.tick(a.job.remaining-5e-10);
  assert.equal(a.job,null);
  assert.equal(state.roads[2].progress,1);
  assert.ok(distance(a,{x:terrain.hub.x,z:terrain.hub.z+hallDoor})<1e-8);
});
