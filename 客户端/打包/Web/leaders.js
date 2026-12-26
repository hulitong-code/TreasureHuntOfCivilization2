// 能力只供预览。后台准备和正式开始使用同一张地图。
(()=>{
 const $=id=>document.getElementById(id);
 const page=$('leaders'),confirm=$('leader-confirm'),yu=$('leader-yu'),back=$('leader-back');
 const voice=$('leader-narration'),button=$('leader-voice'),actor=$('leader-actor');
 const search=$('leader-search'),filter=$('leader-filter'),motion=matchMedia('(prefers-reduced-motion: reduce)');
 const lines=[...page.querySelectorAll('[data-at]')];
 const land=$('homeland'),start=$('leader-start'),bar=$('leader-progress'),status=$('leader-status');
 const tips=[
  '选中河畔的奠基者，花费 3 点行动力建立苇湾。聚点建成后，就能招募第一支队伍。',
  '派勘河人开启自动探路，沿河探索迷雾。先勘察新址，再派开拓者带领住户迁居。',
  '派劳作队从河岸疏沟引水，再让农耕者在水渠旁开田，为聚点补充口粮。',
  '劳作队可以铺设道路。让道路连接聚点与资源产地，队伍沿路行军会更快。',
  '派劳作队在树林边建伐木场，在石料产地建采石厂。积攒木石后，就能营建居民屋。'
 ];
 const dots=tips.map((_,i)=>{
  const dot=document.createElement('button');
  dot.setAttribute('aria-label','第'+(i+1)+'条提示');
  dot.onclick=()=>tip(i);
  $('leader-dots').append(dot);
  return dot;
 });
 let tipIndex=0,requested=false,context,gain,job,source,timer;
 const restoring=()=>source==='paused'||source==='resume';
 function tip(n){
  tipIndex=(n+tips.length)%tips.length;
  $('leader-tip').textContent=tips[tipIndex];
  dots.forEach((b,i)=>b.setAttribute('aria-current',String(i===tipIndex)));
 }
 $('leader-prev').onclick=()=>tip(tipIndex-1);
 $('leader-next').onclick=()=>tip(tipIndex+1);
 function renderVoice(){
  const playing=!voice.paused;
  button.dataset.playing=String(playing);
  button.querySelector('span').textContent=voice.error?'重试旁白':voice.ended?'重播旁白':playing?'暂停旁白':voice.currentTime?'继续旁白':'播放旁白';
  const t=voice.currentTime;
  lines.forEach((line,i)=>line.classList.toggle('reading',!!job&&!voice.ended&&t>=+line.dataset.at&&t<+(lines[i+1]?.dataset.at||28.09)));
 }
 function play(){
  requested=true;
  const level=($('music-volume').valueAsNumber||40)/100;
  voice.volume=level;
  if(voice.volume!==level&&window.AudioContext&&!context){
   context=new AudioContext();
   gain=context.createGain();
   context.createMediaElementSource(voice).connect(gain).connect(context.destination);
  }
  if(gain)gain.gain.value=level;
  if(context?.state==='suspended')context.resume().catch(renderVoice);
  voice.play().catch(renderVoice);
 }
 button.onclick=()=>{
  if(voice.paused){
   if(voice.error)voice.load();
   if(voice.ended)voice.currentTime=0;
   play();
  }else{requested=false;voice.pause()}
 };
 for(const type of ['play','pause','timeupdate','ended','error','emptied'])voice.addEventListener(type,renderVoice);
 voice.addEventListener('ended',()=>{requested=false});
 document.addEventListener('visibilitychange',()=>{
  if(!job)return;
  if(document.hidden)voice.pause();
  else if(requested&&!voice.ended)play();
 });
 function entrance(){
  actor.src=motion.matches?actor.dataset.still:actor.dataset.motion;
  if(motion.matches)window.leaderStage.stop();
  else window.leaderStage.play($('leader-model'));
 }
 motion.addEventListener('change',()=>{if(!page.hidden)entrance()});
 function results(){
  const matches=yu.dataset.attributes.includes(filter.value)&&('大禹 夏朝 夏商周 '+yu.dataset.attributes).includes(search.value.trim());
  yu.hidden=!matches;
  $('leader-empty').hidden=matches;
  confirm.disabled=!matches;
 }
 search.oninput=filter.onchange=results;
 $('leader-reset').onclick=()=>{search.value=filter.value='';results();search.focus()};
 yu.onclick=entrance;
 function phase(loading){
  page.dataset.phase=loading?'loading':'choose';
  $('leader-title').textContent=loading?'伊洛河谷':'领袖选择';
  const choose=loading&&source==='new';
  back.querySelector('span').textContent=choose?'重选':'返回';
  back.setAttribute('aria-label',choose?'重选领袖':source==='paused'?'返回原局':'返回主菜单');
  button.hidden=$('leader-load').hidden=$('leader-foot').hidden=!loading;
  page.querySelector('.ld-list').hidden=loading;
  page.scrollTop=page.querySelector('.ld-story').scrollTop=0;
  (loading?button:confirm).focus({preventScroll:true});
 }
 function progress(value,message){
  bar.value=value;
  status.textContent=value>0&&value<100?message+'　'+value+'%':message;
 }
 // 给浏览器一次绘制加载画面的机会，再创建场景。重选时旧回调不能解锁新一局。
 const paint=()=>new Promise(requestAnimationFrame);
 async function prepare(settings,retry=false){
  const controller=job=new AbortController();
  const {signal}=controller;
  progress(2,restoring()?'正在读取存档':'正在生成地形');
  start.disabled=true;
  start.textContent='载入中…';
  start.onclick=null;
  await paint();await paint();
  if(signal.aborted)return;
  land.inert=true;
  land.hidden=false;
  try{
   await window.startHomeland(settings,{signal,progress,source,retry});
   if(signal.aborted)return;
   progress(100,'伊洛河谷已就绪');
   start.textContent=restoring()?'继续游戏':'开始游戏';
   start.disabled=false;
   if(source==='direct'){start.click();return}
   if(document.activeElement===button&&button.matches(':focus-visible'))start.focus({preventScroll:true});
  }catch(error){
   if(signal.aborted)return;
   console.error(error);
   controller.abort();
   land.hidden=true;
   progress(0,error.archive?'存档无法还原，请返回选择其他进度':'资源载入失败，请检查网络或图形加速后重试');
   start.textContent='重新加载';
   start.disabled=false;
   start.onclick=e=>{e.stopPropagation();prepare(settings,true)};
  }
 }
 function leaveStory(entering,rollback=false){
  if(!job)return;
  job.abort();
  job=null;
  clearInterval(timer);
  requested=false;
  voice.pause();
  if(voice.readyState)voice.currentTime=0;
  renderVoice();
  if(!entering){
   land.hidden=!rollback;
   if(rollback)window.rollbackHomeland();
   else window.leaveHomeland();
  }
  land.inert=false;
 }
 window.openLeaders=()=>{
  search.value=filter.value='';
  results();
  phase(false);
  entrance();
 };
 window.loadLeader=(settings,from='new')=>{
  if(job||page.hidden||confirm.disabled)return;
  source=from;
  $('menu-music').pause();
  $('xia-music').pause();
  tip(0);
  timer=setInterval(()=>{
   if(!motion.matches&&!document.hidden&&!$('leader-load').matches(':hover,:focus-within'))tip(tipIndex+1);
  },9000);
  phase(true);
  window.leaderStage.confirm();
  prepare(settings);
  // 在确认的用户手势内请求播放，音频权限和网络均不阻塞地图。
  if($('music-volume').valueAsNumber)play();
  else renderVoice();
 };
 window.leaderReady=()=>!!job&&!job.signal.aborted&&bar.value===100;
 window.backToLeaders=()=>{
  if(!job)return 'home';
  leaveStory(false,source==='paused');
  if(source==='new'){phase(false);return 'choose'}
  return source==='paused'?'paused':'home';
 };
 window.closeLeaders=entering=>{
  leaveStory(entering);
  window.leaderStage.stop();
  actor.removeAttribute('src');
 };
})();
