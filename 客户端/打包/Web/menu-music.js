// 直达链接在 DOMContentLoaded 切页，等入口执行后再决定播放哪一首。
window.addEventListener('DOMContentLoaded',()=>{
 const $=id=>document.getElementById(id);
 const music=$('menu-music'),xia=$('xia-music'),toggle=$('music-toggle');
 const dialog=$('settings'),leaders=$('leaders'),games=[$('homeland'),$('world')];
 const playlist=xia.dataset.tracks.split('|');
 const names=['苇湾初渡','松影问途','夜疏旧汊','高岸尝新','三邑之盟'];
 const note=$('xia-note'),hint=note.textContent;
 let track=0,failed=0,stopped=false,preview=false,context;
 // 游戏在加载页背后已经初始化，开始游戏后才能切换到夏朝配乐。
 function current(){
  if(document.hidden||(!leaders.hidden&&leaders.dataset.phase==='loading'))return null;
  return games.some(page=>!page.hidden&&!page.inert)?xia:music;
 }
 function channel(audio,id,key){
  const slider=$(id+'-volume'),level=$(id+'-level');
  let saved=Number(slider.defaultValue),gain;
  try{
   const value=localStorage.getItem(key);
   if(value!==null&&/^\d+$/.test(value)&&Number(value)<=100)saved=Number(value);
  }catch{}
  slider.value=saved;
  // 部分移动浏览器锁定媒体元素音量，改用同源音轨的增益。
  if(audio)audio.volume=.5;
  if(audio&&audio.volume!==.5&&window.AudioContext){
   context??=new AudioContext();
   gain=context.createGain();
   context.createMediaElementSource(audio).connect(gain).connect(context.destination);
  }
  slider.addEventListener('input',()=>{
   if(audio===music)preview=true;
   sync();
   if(!audio)window.xiaSound.preview(id);
  });
  return {
   get value(){return slider.valueAsNumber},
   volume(){
    const value=this.value/100;
    level.value=this.value+'%';
    if(gain)gain.gain.value=value;
    else if(audio)audio.volume=value;
   },
   reset(){slider.value=slider.defaultValue},
   restore(){slider.value=saved},
   save(){
    if(saved===this.value)return;
    saved=this.value;
    try{localStorage.setItem(key,String(saved))}catch{}
   }
  };
 }
 const menu=channel(music,'music','wmqs2-menu-volume');
 const game=channel(xia,'xia','wmqs2-xia-volume');
 const ambience=channel(null,'ambience','wmqs2-ambience-volume');
 const effects=channel(null,'effects','wmqs2-effects-volume');
 const click=channel(null,'click','wmqs2-click-volume');
 const channels=[menu,game,ambience,effects,click];
 // 只预备游戏包内的夏朝音轨，仍由原播放器在正式进入后开始轮播。
 const prepared=new Set();
 window.prepareXiaMusic=async signal=>{
  if(!game.value)return;
  for(const file of playlist){
   if(signal.aborted||prepared.has(file))continue;
   const response=await fetch(file,{cache:'force-cache',signal:AbortSignal.timeout(90000)});
   if(!response.ok||!(await response.blob()).size)throw Error('夏朝配乐未载入');
   prepared.add(file);
  }
 };
 function render(){
  toggle.hidden=menu.value===0;
  toggle.dataset.playing=String(!music.paused);
  toggle.title=(music.paused?'播放':'暂停')+'《山河千秋》';
  toggle.setAttribute('aria-label',toggle.title);
  note.textContent=current()===xia?(game.value===0?'夏朝配乐已静音。':
   !xia.paused?'正在播放《'+names[track]+'》':failed>=playlist.length?'配乐暂时无法载入，请检查网络。':hint):hint;
 }
 function sync(){
  const active=current();
  for(const control of channels)control.volume();
  window.xiaSound.sync(active===xia,{ambience:ambience.value,effects:effects.value,click:click.value});
  const playMenu=active===music&&menu.value>0&&(!stopped||preview);
  const playGame=active===xia&&game.value>0&&failed<playlist.length;
  if(!playMenu)music.pause();
  if(!playGame)xia.pause();
  if(playMenu||playGame){
   if(context?.state==='suspended')context.resume().catch(render);
   if(active===xia&&(!xia.hasAttribute('src')||xia.error))xia.src=playlist[track];
   if(active.paused)active.play().catch(render);
  }
  render();
 }
 function next(){
  track=(track+1)%playlist.length;
  // 同一个播放器播完再换曲，回到菜单时不再提前请求下一首。
  xia.removeAttribute('src');
  sync();
 }
 xia.addEventListener('playing',()=>{failed=0;render()});
 xia.addEventListener('ended',next);
 xia.addEventListener('error',()=>{
  if(!xia.hasAttribute('src'))return;
  if(++failed<playlist.length)next();
  else render();
 });
 for(const el of [music,xia]){
  el.addEventListener('play',render);
  el.addEventListener('pause',render);
 }
 toggle.addEventListener('click',()=>{
  stopped=!music.paused;
  if(music.error)music.load();
  sync();
 });
 toggle.addEventListener('keydown',e=>{
  if(e.key==='Enter'||e.key===' ')e.stopPropagation();
 });
 // 按钮切页后仍在同一次用户手势内，可以在浏览器拦截自动播放后重试。
 function unlock(e){
  const active=current();
  if(e.target!==toggle&&active&&(active.paused||context?.state==='suspended'))sync();
 }
 window.addEventListener('click',unlock);
 window.addEventListener('keydown',unlock);
 const observer=new MutationObserver(sync);
 for(const page of games)observer.observe(page,{attributes:true,attributeFilter:['hidden','inert']});
 observer.observe(leaders,{attributes:true,attributeFilter:['hidden','data-phase']});
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('online',()=>{failed=0;sync()});
 $('defaults').addEventListener('click',e=>{
  if($('sound-panel').hidden)return;
  e.stopImmediatePropagation();
  for(const control of channels)control.reset();
  preview=true;
  sync();
 },true);
 dialog.querySelector('form').addEventListener('submit',()=>{
  for(const control of channels)control.save();
  if(preview)stopped=false;
 });
 dialog.addEventListener('close',()=>{
  preview=false;
  window.xiaSound.stopPreview();
  for(const control of channels)control.restore();
  sync();
 });
 sync();
},{once:true});
