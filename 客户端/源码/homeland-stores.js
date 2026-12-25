import {facilities} from './homeland-deposits.js';

// 所有聚点共用物资。按秒累计未满一单位的产出，界面只显示整数。
export function createStores(){
 const stock={wood:60,stone:40,grain:80};
 const rates={wood:0,stone:0,grain:0};
 const partial={...rates};
 // 海贝按枚单独记账，不随时间生产，也不受物资仓容限制。
 const ledger={shell:10,craft:0,rites:0,influence:0};
 const stores={stock,rates,ledger,limit:300};
 function collect(dt){
  for(const key in stock){
   const value=partial[key]+rates[key]*dt/60;
   const whole=Math.floor(value+1e-9);
   stock[key]=Math.min(stores.limit,stock[key]+whole);
   partial[key]=stock[key]===stores.limit?0:Math.max(0,value-whole);
  }
 }
 function update(s){
  const towns=s.founded?[s,...s.outposts]:[];
  const n=towns.length;
  let people=0,fields=0,crew=0,artisans=0;
  for(const town of towns){
   people+=town.population.men+town.population.women+town.children.length;
   fields+=town.fields.filter(p=>p===1).length;
  }
  for(const u of s.units){
   if(u.id===6)crew++;
   if(u.id===4)artisans++;
  }
  const watered=s.drain===1?s.fields.filter(p=>p===1).length:0;
  const roads=s.roads.filter(r=>r.progress===1).length;
  stores.limit=300*(1+n);
  rates.wood=6*n+3*crew;
  rates.stone=6*n+6*artisans;
  rates.grain=12*n+12*fields+6*watered;
  for(const {site,progress} of s.facilities){
   if(progress===1)rates[site.kind]+=facilities[site.kind].rate;
  }
  // 已经转任的人物仍计入所属聚点的累计入籍人数。每座聚点自带的劳作队单独剔除。
  const settled=people+s.units.length-n;
  ledger.craft=fields+roads+artisans+Number(s.drain===1);
  ledger.rites=n+s.moved;
  ledger.influence=settled+5*n+Number(s.trail===1);
 }
 return {stores,collect,update};
}
