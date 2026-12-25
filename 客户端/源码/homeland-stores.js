import {facilities} from './homeland-deposits.js';
import {harvest} from './homeland-irrigation.js';
import {passengerCount} from './homeland-towns.js';

export const adultRation=2,childRation=adultRation/2;

// 各邑的详情与全局结算使用同一套产量公式，已竣工的工场归建造队所属聚点。
const woodRate=(n,crew)=>6*n+3*crew;
const stoneRate=(n,artisans)=>6*n+6*artisans;
const grainRate=(n,fields,watered)=>12*n+12*fields+6*watered;
export function townYield(s,t){
 const {men,women}=t.population,children=t.children.length;
 const {fields,watered}=harvest(s,t);
 let crew=0,artisans=0,adults=men+women,woodSites=0,stoneSites=0;
 for(const u of s.units)if(u.origin===t.index){
  if(!u.initial)adults++;
  adults+=passengerCount(u);
  if(u.id===6)crew++;
  if(u.id===4)artisans++;
 }
 for(const f of s.facilities)if(f.origin===t.index&&f.progress===1){
  if(f.site.kind==='wood')woodSites++;
  if(f.site.kind==='stone')stoneSites++;
 }
 const grain=grainRate(1,fields,watered);
 return {fields,watered,adults,woodSites,stoneSites,grain,net:grain-adults*adultRation-children*childRation,
  wood:woodRate(1,crew)+woodSites*facilities.wood.rate,
  stone:stoneRate(1,artisans)+stoneSites*facilities.stone.rate};
}

// 所有聚点共用物资。整份入仓，未满一份的余量也可以抵扣口粮。
export function createStores(){
 const stock={wood:60,stone:40,grain:80};
 const rates={wood:0,stone:0,grain:0};
 const partial={...rates};
 const food={
  adults:0,children:0,
  get consumption(){return this.adults*adultRation+this.children*childRation},
  get net(){return rates.grain-this.consumption},
  get hasGrain(){return stock.grain>0||partial.grain>1e-9},
  get shortage(){return this.adults+this.children>0&&!this.hasGrain&&this.net<=0}
 };
 // 海贝按枚单独记账，不随时间生产，也不受物资仓容限制。
 const ledger={shell:10,craft:0,rites:0,influence:0};
 const stores={stock,rates,food,ledger,limit:300};
 function depletion(){
  return food.net<0&&food.hasGrain?(stock.grain+partial.grain)*60/-food.net:Infinity;
 }
 function collect(dt){
  for(const key in stock){
   const rate=key==='grain'?food.net:rates[key];
   const value=partial[key]+rate*dt/60;
   const whole=Math.floor(value+1e-9);
   const total=stock[key]+whole;
   stock[key]=Math.max(0,Math.min(stores.limit,total));
   // 缺粮不追欠，满仓不累积溢出。
   partial[key]=total<0||total>=stores.limit?0:Math.max(0,value-whole);
  }
 }
 function update(s){
  const towns=s.founded?[s,...s.outposts]:[];
  const n=towns.length;
  let adults=0,children=0,fields=0,watered=0,crew=0,artisans=0;
  for(const town of towns){
   adults+=town.population.men+town.population.women;
   children+=town.children.length;
   const crops=harvest(s,town);
   fields+=crops.fields;watered+=crops.watered;
  }
  for(const u of s.units){
   // 转任后继续领一份成年口粮。每个聚点的首支赠队不占人口。
   if(!u.initial)adults++;
   adults+=passengerCount(u);
   if(u.id===6)crew++;
   if(u.id===4)artisans++;
  }
  const roads=s.roads.filter(r=>r.progress===1).length;
  stores.limit=300*(1+n);
  rates.wood=woodRate(n,crew);
  rates.stone=stoneRate(n,artisans);
  rates.grain=grainRate(n,fields,watered);
  food.adults=adults;
  food.children=children;
  for(const {site,progress} of s.facilities){
   if(progress===1)rates[site.kind]+=facilities[site.kind].rate;
  }
  ledger.craft=fields+roads+artisans+Number(s.drain===1)+s.canals.filter(c=>c.progress===1).length;
  ledger.rites=n+s.moved;
  ledger.influence=adults+children+5*n+Number(s.trail===1);
 }
 return {stores,collect,update,depletion};
}
