// 夏朝自然声、人物动作和界面木筹声。由网页构建器写入同源文件及版本。
(() => {
 const files=/*SOUND_FILES*/{};
 const scenes={river:'泊舟听水',forest:'林风远鸟',rapids:'汛夜急流',field:'粟田虫鸣',hearth:'火塘余烬'};
 const note=document.getElementById('ambience-note'),hint=note.textContent;
 const levels={ambience:0,effects:0,click:0},bus={},buffers=new Map(),playing=new Set();
 const cooldown={paddle:4000,dock:1800,leaves:2000,branch:1700,stake:2200,wade:3200,
                 grain:4500,lid:1800,tally:900,chime:5500,click:75};
 const leaders=document.getElementById('leaders'),world=document.getElementById('world');
 const ready=new Map(),last=new Map(),sequence={effects:0,click:0};
 let ctx,active=false,scene,loop,wanted,previewTimer;
 function load(id,priority='auto'){
  if(!buffers.has(id)){
   const pending=fetch(files[id],{priority,signal:AbortSignal.timeout(60000)}).then(r=>{
    if(!r.ok)throw Error(r.status);
    return r.arrayBuffer();
   }).then(bytes=>ctx.decodeAudioData(bytes)).then(buffer=>{
    if(!scenes[id])ready.set(id,buffer);
    return buffer;
   }).catch(()=>{
    buffers.delete(id);
    return null;
   });
   buffers.set(id,pending);
  }
  return buffers.get(id);
 }
 function unlock(){
  if(document.hidden)return;
  if(!ctx){
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)return;
   try{
    ctx=new Audio();
    for(const key of Object.keys(levels)){
     bus[key]=ctx.createGain();
     bus[key].gain.value=levels[key];
     bus[key].connect(ctx.destination);
    }
   }catch{ctx=null;return}
   if(levels.click)load('click');
   updateScene();
  }
  if(ctx.state==='suspended'||ctx.state==='interrupted')ctx.resume().catch(()=>{});
 }
 function sound(key,buffer,volume,repeat=false){
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=buffer;
  source.loop=repeat;
  gain.gain.value=volume;
  source.connect(gain).connect(bus[key]);
  const entry={source,gain,key};
  playing.add(entry);
  source.onended=()=>{
   playing.delete(entry);
   source.disconnect();
   gain.disconnect();
  };
  source.start();
  return entry;
 }
 function fade(entry,seconds){
  const gain=entry.gain.gain,now=ctx.currentTime;
  const current=gain.value;
  gain.cancelScheduledValues(now);
  gain.setValueAtTime(current,now);
  gain.linearRampToValueAtTime(0,now+seconds);
  entry.source.stop(now+seconds);
 }
 function updateScene(){
  const id=!document.hidden&&levels.ambience&&(active?scene:previewTimer?'river':null);
  note.textContent=id?'当前环境 · '+scenes[id]:hint;
  if(!ctx||wanted===id)return;
  wanted=id;
  if(!id){
   for(const entry of playing)if(entry.key==='ambience')fade(entry,.12);
   loop=null;
   return;
  }
  if(loop?.id===id)return;
  // 取到下一段再交叉淡入，快速移动时忽略过期的下载。
  load(id).then(buffer=>{
   if(wanted!==id||loop?.id===id)return;
   if(!buffer){wanted=null;note.textContent='环境声暂时无法载入。';return}
   if(loop)fade(loop,1);
   loop=sound('ambience',buffer,0,true);
   loop.id=id;
   loop.gain.gain.linearRampToValueAtTime(1,ctx.currentTime+(active?1:.2));
  });
 }
 function shot(id,volume=1,preview=false){
  const key=id==='click'?'click':'effects';
  if(!ctx||!levels[key]||document.hidden||(!active&&!preview&&key==='effects'))return;
  const now=performance.now(),token=sequence[key];
  if(!cooldown[id]||now-(last.get(id)??-Infinity)<cooldown[id])return;
  last.set(id,now);
  function play(buffer){
   if(key==='effects'&&[...playing].filter(s=>s.key===key).length>=3)return;
   sound(key,buffer,volume);
  }
  if(ready.has(id))return play(ready.get(id));
  // 近景由切镜事件作废。首次渲染模型耗时较长时，同一景内仍应响起。
  const vista=key==='effects'&&world.classList.contains('viewing');
  load(id).then(buffer=>{
   if(!buffer||document.hidden||!levels[key]||token!==sequence[key])return;
   if(!vista&&performance.now()-now>(key==='click'?400:1800))return;
   play(buffer);
  });
 }
 function click(){shot('click')}
 function stopPreview(){
  clearTimeout(previewTimer);
  previewTimer=null;
  if(!active)stopShots('effects');
  updateScene();
 }
 function stopShots(key){
  ++sequence[key];
  for(const entry of playing){
   if(entry.key!==key)continue;
   playing.delete(entry);
   fade(entry,.08);
  }
 }
 function preview(key){
  unlock();
  if(key==='ambience'&&!active){
   clearTimeout(previewTimer);
   previewTimer=setTimeout(stopPreview,3000);
   updateScene();
  }else if(key==='effects')shot('tally',1,true);
  else if(key==='click')click();
 }
 function sync(inGame,values){
  if(active!==inGame){
   stopShots('effects');
   active=inGame;
   if(!active&&!document.hidden)scene=null;
   last.clear();
  }
  for(const key of Object.keys(levels)){
   const level=values[key]/100;
   if(level!==levels[key]){
    if(!level&&key!=='ambience')stopShots(key);
    levels[key]=level;
    if(ctx)bus[key].gain.setTargetAtTime(level,ctx.currentTime,.012);
   }
  }
  // 从直达链接进入时，允许自动播放的浏览器也应启动环境声。
  if(active&&!ctx&&(levels.ambience||levels.effects))unlock();
  // 地图准备时只解码开局需要的短声音，旁白期间不启动播放。
  const loading=!leaders.hidden&&leaders.dataset.phase==='loading';
  if(ctx&&levels.effects&&!document.hidden&&(loading||active)){
   const cues=loading?['leaves','stake','chime']:Object.keys(cooldown).filter(id=>id!=='click');
   for(const id of cues)load(id,'low');
  }
  if(document.hidden){
   stopShots('click');
   stopShots('effects');
  }
  if(document.hidden||active){
   clearTimeout(previewTimer);
   previewTimer=null;
  }
  updateScene();
 }
 window.xiaSound={
  sync,preview,stopPreview,click,
  async prepare(signal){
   unlock();
   if(!ctx)return;
   // 只解码，不在旁白期间开声。按玩家当前的静音设置跳过关闭的声道。
   const ids=Object.keys(files).filter(id=>levels[scenes[id]?'ambience':id==='click'?'click':'effects']);
   await Promise.all(ids.map(async id=>{
    if(!await load(id,'low')&&!signal.aborted)throw Error('音效载入失败 · '+id);
   }));
  },
  // 观景直接切镜，上一景未播完或仍在下载的声音随镜头一起退出。
  cut(){stopShots('effects')},
  ambience(id){if(scenes[id]&&scene!==id){scene=id;updateScene()}},
  effect:shot
 };
 for(const type of ['pointerdown','pointerup','keydown'])window.addEventListener(type,unlock,true);
 window.addEventListener('click',e=>{
  const button=e.target.closest?.('button,a[href],[role=button]');
  if(!button||button.matches(':disabled,[aria-disabled=true]'))return;
  unlock();
  click();
 },true);
})();
