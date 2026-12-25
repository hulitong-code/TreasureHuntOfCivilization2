'use strict';
(() => {
 document.documentElement.dataset.models='4k';
 const view=new URLSearchParams(location.search).get('view');
 document.querySelector('#menu [data-cmd=site]').onclick=()=>location.assign('https://3swordsmen.com/');
 if(!document.fullscreenEnabled)document.getElementById('display').closest('.row').hidden=true;
 if(matchMedia('(pointer:coarse)').matches)document.body.classList.add('touch');
 if(view==='play'||view==='atlas')window.addEventListener('DOMContentLoaded',()=>window.playHomeland(),{once:true});
 if(['valley','river','forest','ford','dock','village','farm','loom','watch','hall'].includes(view)){
  window.addEventListener('DOMContentLoaded',async()=>{
   await window.visitFeature();
   if(view!=='valley')window.openScenery?.(view);
  },{once:true});
 }
})();
