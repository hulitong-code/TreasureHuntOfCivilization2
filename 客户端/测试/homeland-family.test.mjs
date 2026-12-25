import test from 'node:test';
import assert from 'node:assert/strict';
import {createHomeland,residents} from '../源码/homeland-rules.js';
import {createLocalMarch} from '../源码/homeland-march.js';
import {childAge} from '../源码/homeland-family.js';

// 固定地貌和施工距离，只换开局种子。建屋、生产、设邑均走正式指令。
const at=(x,z)=>({x,z});
const map={
 founder:at(0,0),hub:at(-2,-2),homes:[],shelters:[],ditch:[],trail:[],
 plots:[],shore:(x,z)=>Math.abs(x+4.5),features:[{...at(10,0),kind:'village',name:'白沙',r:1.35}],
 bounds:{minX:-18,maxX:18,minZ:-14,maxZ:14},passable:()=>true,ground:()=>.2
};
const march=createLocalMarch(map,map.ground);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);
function home(seed='渭水'){
 const g=createHomeland({...map,seed});
 assert.equal(g.issue('found'),'');
 g.tick(10);
 return g;
}
function startHouse(g,origin=0){
 const {units,houses}=g.state;
 const crew=units.find(u=>u.id===6&&u.origin===origin);
 const site=at(1.25+2.5*houses.length,4);
 assert.equal(g.issue('house',site,march,crew),'');
 return {house:houses.at(-1),duration:crew.job.remaining};
}
function build(g,origin=0){
 const {house,duration}=startHouse(g,origin);
 g.tick(duration);
 assert.equal(house.progress,1);
 return house;
}

test('原有村舍不生育，新屋从竣工起增加五个名额，每满三十秒出生一人',()=>{
 const g=home(),s=g.state;
 g.tick(300);
 assert.deepEqual(s.children,[]);
 assert.equal(g.used(),10);
 const {house,duration}=startHouse(g);
 g.tick(duration-.1);
 assert.ok(house.progress<1);
 assert.equal(g.capacity(),12);
 g.tick(.1);
 const completed=s.time;
 assert.equal(g.capacity(),17);
 assert.equal(g.used(),10);
 g.tick(29.99);
 g.tick(0);g.tick(-1);
 assert.equal(s.children.length,0);
 g.tick(.01);
 assert.equal(s.children.length,1);
 g.tick(60);
 assert.equal(s.children.length,3);
 for(const [i,c] of s.children.entries()){
  assert.ok(c.id!=null&&['men','women'].includes(c.sex));
  assert.equal(c.house,house);
  close(c.born,completed+(i+1)*30);
 }
 assert.equal(new Set(s.children.map(c=>c.id)).size,3);
 assert.deepEqual(s.children.map(c=>childAge(c,s.time)),[12,6,0]);
 g.tick(4.99);
 assert.equal(childAge(s.children[2],s.time),0);
 g.tick(.01);
 assert.equal(childAge(s.children[2],s.time),1);
 assert.deepEqual(s.population,{men:5,women:5});
 assert.deepEqual([g.count(),g.used(),g.capacity()],[13,13,17]);
});

test('先后完工的两栋屋分别计时，后建的房屋不会提前出生或重置前一家的进度',()=>{
 const g=home(),s=g.state;
 const first=build(g),start=s.time;
 g.tick(5);
 const second=build(g),gap=s.time-start;
 assert.ok(gap>0&&gap<30);
 g.tick(30-gap);
 assert.equal(s.children.length,1);
 assert.equal(s.children[0].house,first);
 close(s.children[0].born,start+30);
 g.tick(gap);
 assert.equal(s.children.length,2);
 assert.equal(s.children[1].house,second);
 close(s.children[1].born,start+gap+30);
});

test('每对在村成年人只供一间屋生育，多个家庭同时出生仍不得挤占最后一个名额',()=>{
 for(const [men,women] of [[2,5],[5,2],[0,5],[5,0]]){
  const g=home(),s=g.state;
  // 施工期间没有配对，三栋屋从同一时刻开始计时。
  s.population={men:0,women:5};
  for(let i=0;i<3;i++)build(g);
  s.population={men,women};
  g.tick(30);
  const n=Math.min(men,women);
  assert.equal(s.children.length,n);
  assert.equal(new Set(s.children.map(c=>c.house)).size,n);
  assert.equal(g.capacity(),27);
  s.population={men:13,women:13-n};
  assert.equal(g.used(),26);
  g.tick(30);
  assert.equal(s.children.length,n+1);
  assert.equal(g.used(),27);
  g.tick(300);
  assert.equal(g.used(),27);
  assert.equal(s.children.length,0);
 }
});

test('外派人员不参与配对，配对中断保留原进度，同性别孩子成年后继续',()=>{
 const g=home(),s=g.state;
 build(g);
 g.tick(30);
 const {sex}=s.children[0],id=sex==='men'?1:5;
 g.tick(21-5*residents[id].seconds);
 for(let i=0;i<5;i++){
  assert.equal(g.produce(id),'');
  g.tick(residents[id].seconds);
 }
 assert.equal(s.population[sex],0);
 assert.equal(g.deployed(),5);
 assert.equal(g.family().pairs,0);
 g.tick(90-21);
 assert.equal(s.population[sex],1);
 assert.equal(s.births,1);
 assert.equal(g.used(),11);
 close(g.family().remaining,9);
 g.tick(8.99);
 assert.equal(s.children.length,0);
 g.tick(.01);
 assert.equal(s.children.length,1);
 close(s.children[0].born,s.time);
});

test('生产人物期间最后一个空位可用于出生，满员后转任不腾位，开田才恢复生育',()=>{
 const g=home(),s=g.state;
 build(g);
 g.tick(6*30+28);
 assert.equal(g.family().free,1);
 assert.equal(g.produce(5),'');
 assert.equal(g.family().free,1);
 g.tick(2);
 assert.equal(s.production.id,5);
 assert.deepEqual([g.used(),s.births,g.family().free],[17,7,0]);
 g.tick(60);
 assert.deepEqual([g.used(),g.deployed(),s.births],[17,1,7]);
 const farmer=s.units.at(-1);
 assert.equal(g.cultivate(farmer,at(-3,2),march),'');
 march.tick(farmer,30);
 g.tick(3/(1+g.bonus()/100));
 assert.equal(g.capacity(),21);
 g.tick(29.99);
 assert.equal(s.births,7);
 g.tick(.01);
 assert.deepEqual([g.used(),s.births],[18,8]);
});

test('孩子占人口名额但不能转任，满十八岁才加入对应性别成人，成年不重复计人',()=>{
 const g=home(),s=g.state;
 build(g);
 s.population={men:1,women:1};
 g.tick(30);
 const child=s.children[0],id=child.sex==='men'?1:5;
 assert.equal(g.produce(id),'');
 g.tick(residents[id].seconds);
 assert.equal(s.population[child.sex],0);
 g.tick(18*5-residents[id].seconds-.01);
 assert.equal(s.children.length,1);
 assert.equal(s.children[0].id,child.id);
 assert.deepEqual([g.count(),g.deployed(),g.used()],[2,1,3]);
 assert.ok(g.produce(id));
 assert.equal(s.production,null);
 assert.equal(s.ap,5);
 g.tick(.01);
 close(s.time,child.born+18*5);
 assert.equal(s.children.length,0);
 assert.deepEqual(s.population,{men:1,women:1});
 assert.deepEqual([g.count(),g.deployed(),g.used()],[2,1,3]);
 assert.equal(g.family().pairs,1);
 assert.ok(g.produce(id));
 assert.equal(s.ap,5);
});

test('两地独立配对和生育，孩子留在房屋所属聚点',()=>{
 const g=home(),s=g.state;
 assert.equal(g.produce(2),'');
 g.tick(10);
 const settler=s.units.find(u=>u.id===2),site=g.nearestVillage(settler);
 assert.equal(march.send(settler,site.x,site.z,s),'');
 march.tick(settler,60);
 assert.equal(g.settle(settler),'');
 g.tick(5);
 const remote=g.town(1);
 assert.deepEqual([g.used(),g.used(1)],[5,5]);
 const first=build(g);
 g.tick(30);
 assert.equal(s.children.length,1);
 assert.equal(s.children[0].house,first);
 assert.deepEqual(remote.children,[]);
 const second=build(g,1);
 g.tick(30);
 assert.equal(remote.children.length,1);
 assert.equal(remote.children[0].house,second);
 assert.equal(s.children.length,2);
 assert.deepEqual([g.count(),g.used(),g.capacity()],[7,7,17]);
 assert.deepEqual([g.count(1),g.used(1),g.capacity(1)],[6,6,17]);
 g.tick(90);
 assert.deepEqual([s.births,remote.births],[5,4]);
 assert.equal(g.used()+g.used(1),10+s.births+remote.births);
});

test('长帧跨过完工、出生、成年，结果与逐帧推进和同种子重开一致',()=>{
 function run(split){
  const g=home(),s=g.state;
  assert.deepEqual(s.children,[]);
  const {duration}=startHouse(g);
  if(split){
   g.tick(duration);
   for(let i=0;i<1590;i++)g.tick(.1);
  }else g.tick(duration+159);
  // 第五个孩子已经出生，最早两人已成年。
  assert.equal(g.count(),15);
  assert.equal(s.children.length,3);
  return {adults:s.population,children:s.children.map(({id,sex,born})=>[id,sex,Math.round(born*1e6)])};
 }
 const first=run(false);
 assert.deepEqual(run(true),first);
 assert.deepEqual(run(false),first);
});

function hungryHouse(){
 const g=home();
 g.tick(600);
 build(g);
 assert.equal(g.state.stores.food.shortage,true);
 return g;
}

test('孩童从出生起领半份口粮，余粮不足一份仍可用，断粮时只暂停生育',()=>{
 const g=hungryHouse(),s=g.state,{stock,food}=s.stores;
 stock.grain=7;
 g.tick(30);
 assert.deepEqual([stock.grain,food.adults,food.children,food.consumption,food.net],[3,10,1,21,-9]);
 g.tick(19.9);
 assert.deepEqual([stock.grain,food.hasGrain,food.shortage],[0,true,false]);
 g.tick(.1);
 assert.deepEqual([stock.grain,food.hasGrain,food.shortage],[0,false,true]);
 close(g.family().remaining,10);
 g.tick(69.99);
 assert.equal(food.consumption,21);
 g.tick(.01);
 assert.deepEqual([s.births,food.adults,food.children,food.consumption],[1,11,0,22]);
 close(g.family().remaining,10);
 // 开田耗时三秒。粮仓不追扣断粮时的口粮，下一胎只需再等十秒。
 assert.equal(g.produce(5),'');
 g.tick(5);
 const farmer=s.units.at(-1);
 assert.equal(g.cultivate(farmer,at(-3,2),march),'');
 march.tick(farmer,30);
 g.tick(3);
 assert.deepEqual([stock.grain,food.net,food.shortage],[0,2,false]);
 g.tick(9.99);
 assert.equal(s.births,1);
 g.tick(.01);
 assert.deepEqual([s.births,food.children,food.net],[2,1,1]);
 g.tick(15);
 assert.equal(food.hasGrain,true);
});

test('粮尽与出生同一刻先停育，补粮时立即接续，整段和逐帧结果一致',()=>{
 for(const split of [false,true]){
  const g=hungryHouse(),s=g.state;
  s.stores.stock.grain=4;
  if(split)for(let i=0;i<1600;i++)g.tick(.05);
  else g.tick(80);
  assert.equal(s.births,0);
  close(g.family().remaining,0);
  assert.equal(s.stores.food.shortage,true);
  const now=s.time;
  s.stores.stock.grain=1;
  g.tick(1);
  assert.equal(s.births,1);
  close(s.children[0].born,now);
  close(g.family().remaining,29);
 }
});

test('空仓且产量刚好抵消口粮，没有余粮供养新生儿，保持停育',()=>{
 const g=hungryHouse(),s=g.state;
 // 9 份粮食只够再出生两人，断粮后两名孩子仍会成年。
 s.stores.stock.grain=9;
 g.tick(160);
 assert.deepEqual([s.births,s.children.length,s.stores.food.adults],[2,0,12]);
 assert.equal(g.produce(5),'');
 g.tick(5);
 const farmer=s.units.at(-1);
 assert.equal(g.cultivate(farmer,at(-3,2),march),'');
 march.tick(farmer,30);
 g.tick(120);
 assert.deepEqual([s.stores.rates.grain,s.stores.food.net,s.stores.food.shortage],[24,0,true]);
 assert.equal(s.births,2);
 s.stores.stock.grain=1;
 g.tick(30);
 assert.equal(s.births,3);
 assert.equal(s.stores.food.net,-1);
});

test('各聚点共享余粮，同一时刻暂停，各自从原进度恢复',()=>{
 const g=hungryHouse(),s=g.state;
 s.stores.stock.grain=100;
 g.tick(900);
 assert.deepEqual([s.births,s.children.length,s.stores.food.shortage],[7,0,true]);
 assert.equal(g.produce(2),'');
 g.tick(6);
 const settler=s.units.at(-1);
 const {x,z}=g.nearestVillage(settler);
 Object.assign(settler,{x,z});
 assert.equal(g.settle(settler),'');
 g.tick(5);
 build(g,1);
 assert.equal(s.stores.food.net,-10);
 s.stores.stock.grain=2;
 g.tick(90);
 assert.deepEqual([s.births,g.town(1).births],[7,0]);
 for(const origin of [0,1])close(g.family(origin).remaining,18);
 s.stores.stock.grain=12;
 g.tick(18);
 assert.deepEqual([s.births,g.town(1).births,s.stores.food.net],[8,1,-12]);
 assert.equal(s.stores.stock.grain,9);
});

test('不同种子的男女分布接近各半，允许连续同一性别，也能复现每个孩子的结果',()=>{
 function births(seed){
  const g=home(seed);
  build(g);g.tick(90);
  return g.state.children.map(c=>c.sex==='men'?'男':'女').join('');
 }
 const results=[];
 for(let i=0;i<256;i++){
  const seed='河谷'+i+'·'+Math.imul(i+1,7919);
  const series=births(seed);
  assert.equal(series.length,3);
  assert.equal(births(seed),series);
  results.push(series);
 }
 assert.equal(new Set(results).size,8);
 for(let i=0;i<3;i++){
  const ratio=results.filter(s=>s[i]==='男').length/results.length;
  assert.ok(ratio>.36&&ratio<.64,'第 '+(i+1)+' 胎男性占比 '+ratio);
  const repeat=results.filter(s=>s[i]===s[(i+1)%3]).length/results.length;
  assert.ok(repeat>.36&&repeat<.64,'同一性别重复比例 '+repeat);
 }
});
