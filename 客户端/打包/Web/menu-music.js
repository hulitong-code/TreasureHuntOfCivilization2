// 直达地图的入口也在 DOMContentLoaded 切页，等它们执行后再决定是否播放。
window.addEventListener('DOMContentLoaded',()=>{
 const $=id=>document.getElementById(id);
 const music=$('menu-music'),toggle=$('music-toggle');
 if(!music||!toggle)return;
 const slider=$('music-volume'),level=$('music-level'),dialog=$('settings');
 const leaders=$('leaders');
 const games=[$('homeland'),$('world')];
 const inStory=()=>!leaders.hidden&&leaders.dataset.phase==='loading';
 const inMenu=()=>!inStory()&&games.every(page=>page.hidden);
 const storage='wmqs2-menu-volume';
 let saved=Number(slider.defaultValue);
 try{
  const value=localStorage.getItem(storage);
  if(value!==null&&/^\d+$/.test(value)&&Number(value)<=100)saved=Number(value);
 }catch{}
 let stopped=false,preview=false,fade=0;
 slider.value=saved;

 // 部分移动浏览器锁定了媒体元素的音量，改用同源音轨的增益控制。
 music.volume=.5;
 let context,gain;
 if(music.volume!==.5&&window.AudioContext){
  context=new AudioContext();
  gain=context.createGain();
  context.createMediaElementSource(music).connect(gain).connect(context.destination);
 }
 function volume(value){
  if(gain)gain.gain.value=value;
  else music.volume=value;
 }
 function render(){
  const action=music.paused?'播放':'暂停';
  toggle.dataset.playing=String(!music.paused);
  toggle.title=action+'《山河千秋》';
  toggle.setAttribute('aria-label',toggle.title);
 }
 function sync(){
  cancelAnimationFrame(fade);
  const value=slider.valueAsNumber;
  level.value=value+'%';
  toggle.hidden=value===0;
  if(document.hidden||inStory()||!value||(stopped&&!preview)){
   music.pause();
   volume(value/100);
  }else if(!inMenu()){
   if(music.paused)return;
   const start=performance.now(),initial=gain?gain.gain.value:music.volume;
   function step(now){
    const remaining=Math.max(0,Math.min(1,1-(now-start)/450));
    volume(initial*remaining);
    if(remaining)fade=requestAnimationFrame(step);
    else music.pause();
   }
   fade=requestAnimationFrame(step);
  }else{
   volume(value/100);
   if(context?.state==='suspended')context.resume().catch(render);
   if(music.paused)music.play().catch(render);
  }
  render();
 }
 music.addEventListener('play',render);
 music.addEventListener('pause',render);
 toggle.addEventListener('click',()=>{
  stopped=!music.paused;
  if(music.error)music.load();
  sync();
 });
 toggle.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key===' ')e.stopPropagation();
 });

 // 自动播放被拦截时，在主菜单的首次操作中重试。页面导航先处理，避免进游戏时抢播。
 function unlock(e){
  if(e.target===toggle||!inMenu()||stopped||!slider.valueAsNumber)return;
  if(music.paused||context?.state==='suspended')sync();
 }
 window.addEventListener('click',unlock);
 window.addEventListener('keydown',unlock);
 const observer=new MutationObserver(sync);
 for(const page of games)observer.observe(page,{attributes:true,attributeFilter:['hidden']});
 observer.observe(leaders,{attributes:true,attributeFilter:['data-phase']});
 document.addEventListener('visibilitychange',sync);

 function audition(){
  preview=true;
  sync();
 }
 slider.addEventListener('input',audition);
 $('defaults').addEventListener('click',e=>{
  if($('sound-panel').hidden)return;
  e.stopImmediatePropagation();
  slider.value=slider.defaultValue;
  audition();
 },true);
 dialog.querySelector('form').addEventListener('submit',()=>{
  if(!preview)return;
  saved=slider.valueAsNumber;
  stopped=false;
  try{localStorage.setItem(storage,String(saved))}catch{}
 });
 dialog.addEventListener('close',()=>{
  preview=false;
  slider.value=saved;
  sync();
 });
 sync();
},{once:true});
