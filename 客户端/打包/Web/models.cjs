'use strict';
const path=require('node:path');
const fs=require('node:fs');
const grove=['farmstead','weavery','watchhut','waterwillow','elm','ridgepine'];
const meadow=['vitex','wildaster','foxtail'];
const valley=['hallframe',...Object.keys(require('../../美术/伊洛河谷/河谷细节建模提示词.json').prompts)];
const closeups=Object.keys(require('../../美术/伊洛河谷/聚落近景建模提示词.json').models);
const trades=Object.keys(require('../../美术/伊洛河谷/工场器物建模提示词.json').models);
const hamlet=Object.keys(require('../../美术/伊洛河谷/村巷河岸建模提示词.json').models);
const extras=['guard','scout','settler','trader','artisan','council',...grove,...meadow,...valley,...closeups,...trades,...hamlet];
function models(){
  const desktop=path.resolve(__dirname,'../../app/assets');
  const common=fs.readdirSync(desktop).filter(f=>f.endsWith('.glb'));
  if(common.length!==25)throw Error('缺少共用的 25 件模型');
  const files=[...common.map(f=>path.join(desktop,f)),...extras.map(id=>path.join(__dirname,'assets',id+'.glb'))];
  for(const file of files)if(!fs.lstatSync(file).isFile())throw Error('缺少模型 '+file);
  return files;
}
module.exports={extras,grove,meadow,valley,closeups,trades,hamlet,models};
