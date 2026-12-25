'use strict';
(() => {
 const original=new URLSearchParams(location.search).get('models')==='4k';
 document.documentElement.dataset.models=original?'4k':'standard';
 const link=document.getElementById('models-link');
 link.textContent=original?'切换轻量版':'切换 4K 版';
 link.href=original?'./':'?models=4k';
 link.title=original?'加载适合网络的轻量贴图':'按需加载原版模型，建议使用高速网络';
 document.getElementById('delivery').textContent=original?'网页版 · 4K 原版模型':'网页版 · 轻量模型';
 document.querySelector('#menu [data-cmd=site]').onclick=()=>location.assign('https://3swordsmen.com/');
 if(!document.fullscreenEnabled){
  document.getElementById('display').closest('.row').hidden=true;
 }
 if(matchMedia('(pointer:coarse)').matches)document.body.classList.add('touch');
})();
