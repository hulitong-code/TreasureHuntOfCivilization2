// 仅网页版。设置窗口编辑副本，正式游戏始终读取上一次应用的按键。
(() => {
 const storage='wmqs2-bindings';
 const slots=['select','march','clear','alternate'];
 const names=['选中','行军','取消选择','取消选择备用键'];
 const defaults=['Mouse0','Mouse2','Escape','Mouse1'];
 const labels={
  Mouse0:'左键',Mouse1:'中键',Mouse2:'右键',Escape:'Esc',Enter:'回车',Backspace:'退格',
  ArrowUp:'↑',ArrowDown:'↓',Delete:'删除',Insert:'插入',PageUp:'上翻页',PageDown:'下翻页',
  Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",BracketLeft:'[',BracketRight:']',
  Backquote:'`',Backslash:'\\',Minus:'-',Equal:'=',NumpadEnter:'数字回车'
 };
 const reserved=/^(Tab|F11|Space|ArrowLeft|ArrowRight|Key[WASDXV]|Digit[1-7]|Numpad[1-7])$/;
 function label(code){
  if(reserved.test(code))return '';
  if(Object.hasOwn(labels,code))return labels[code];
  if(/^Key[A-Z]$/.test(code))return code.slice(3);
  if(/^Digit\d$/.test(code))return code.slice(5);
  if(/^Numpad\d$/.test(code))return '小键盘 '+code.slice(6);
  return /^(F[1-9]|F10|Home|End)$/.test(code)?code:'';
 }
 function codeOf(e){
  if(e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents||e.isComposing||e.altKey||e.metaKey||e.shiftKey)return '';
  if(e.ctrlKey)return e.button===0||e.button===2?'Mouse2':'';
  if(e.button===0||e.button===1||e.button===2)return 'Mouse'+e.button;
  return e.code||'';
 }
 let saved=defaults;
 try{
  const raw=JSON.parse(localStorage.getItem(storage));
  if(Array.isArray(raw)&&raw.length===slots.length&&new Set(raw).size===slots.length&&
     raw.every(key=>typeof key==='string'&&label(key)))saved=raw;
 }catch{}
 Object.defineProperty(window,'campBindings',{value:Object.freeze({
  match(event){
   const i=saved.indexOf(codeOf(event));
   return i<0?'':i>=2?'clear':slots[i];
  },
  text(action){
   if(action==='clear')return saved.slice(2).map(label).join(' / ');
   return label(saved[slots.indexOf(action)])||'';
  }
 })});

 const dialog=document.getElementById('settings');
 const form=dialog.querySelector('form');
 const rows=form.querySelectorAll('.row, #hint');
 form.querySelector('h2').insertAdjacentHTML('afterend',`
  <div class="binding-tabs" role="tablist" aria-label="设置类别">
   <button type="button" role="tab" id="graphics-tab" aria-controls="graphics-panel">画面</button>
   <button type="button" role="tab" id="bindings-tab" aria-controls="bindings-panel">按键</button>
   <button type="button" role="tab" id="sound-tab" aria-controls="sound-panel">声音</button>
  </div>
  <div id="graphics-panel" role="tabpanel" aria-labelledby="graphics-tab"></div>
  <div id="bindings-panel" role="tabpanel" aria-labelledby="bindings-tab" hidden>
   <div class="binding-rows">
    <div class="row"><span>选中</span><button type="button" data-binding="select"></button></div>
    <div class="row"><span>行军</span><button type="button" data-binding="march"></button></div>
    <div class="row"><span>取消选择</span><div class="binding-pair">
     <button type="button" data-binding="clear"></button>
     <button type="button" data-binding="alternate"></button>
    </div></div>
    <div id="binding-recorder" hidden>
     <strong></strong>
     <span>按下键盘单键或鼠标按键</span>
     <div class="binding-presets">
      <button type="button" data-preset="Mouse0">左键</button>
      <button type="button" data-preset="Mouse1">中键</button>
      <button type="button" data-preset="Mouse2">右键</button>
      <button type="button" data-preset="Escape">Esc</button>
     </div>
     <button type="button" id="cancel-binding">取消录制</button>
    </div>
   </div>
   <p id="binding-note" role="status"></p>
  </div>
  <div id="sound-panel" role="tabpanel" aria-labelledby="sound-tab" hidden>
   <div class="row">
    <label for="music-volume">主菜单音乐</label>
    <input type="range" id="music-volume" min="0" max="100" value="40" aria-describedby="music-note">
    <output id="music-level" for="music-volume"></output>
    <p id="music-note">《山河千秋》在主菜单和领袖选择时循环播放。</p>
   </div>
   <div class="row">
    <label for="xia-volume">夏朝配乐</label>
    <input type="range" id="xia-volume" min="0" max="100" value="40" aria-describedby="xia-note">
    <output id="xia-level" for="xia-volume"></output>
    <p id="xia-note">进入地图后，从《苇湾初渡》起轮播五首配乐。</p>
   </div>
   <div class="row">
    <label for="ambience-volume">环境声</label>
    <input type="range" id="ambience-volume" min="0" max="100" value="35" aria-describedby="ambience-note">
    <output id="ambience-level" for="ambience-volume"></output>
    <p id="ambience-note">随镜头切换河水、林风、急流、虫鸣和火塘声。</p>
   </div>
   <div class="row">
    <label for="effects-volume">动作音效</label>
    <input type="range" id="effects-volume" min="0" max="100" value="60" aria-describedby="effects-note">
    <output id="effects-level" for="effects-volume"></output>
    <p id="effects-note">队伍行进、营建和收粮时的声音。</p>
   </div>
   <div class="row">
    <label for="click-volume">点击音效</label>
    <input type="range" id="click-volume" min="0" max="100" value="35" aria-describedby="click-note">
    <output id="click-level" for="click-volume"></output>
    <p id="click-note">点击按钮、选中人物或下达指令时的木筹声。</p>
   </div>
  </div>`);
 const graphics=form.querySelector('#graphics-panel'), keys=form.querySelector('#bindings-panel');
 graphics.append(...rows);
 const tabs=[...form.querySelectorAll('[role=tab]')];
 const buttons=[...keys.querySelectorAll('[data-binding]')];
 const recorder=keys.querySelector('#binding-recorder'),note=keys.querySelector('#binding-note');
 const tip='点按键位即可更改。重复按键将自动交换，点击应用后生效。';
 let draft=saved.slice(),recording=-1;

 function render(message=tip){
  buttons.forEach((button,i)=>{
   button.textContent=label(draft[i]);
   button.setAttribute('aria-label',names[i]+'，'+button.textContent);
  });
  note.textContent=message;
 }
 function stop(){
  recording=-1;
  recorder.hidden=true;
  for(const button of buttons)button.disabled=false;
 }
 function switchTab(index){
  stop();
  tabs.forEach((button,i)=>{
   document.getElementById(button.getAttribute('aria-controls')).hidden=i!==index;
   button.setAttribute('aria-selected',String(i===index));
   button.tabIndex=i===index?0:-1;
  });
  render();
 }
 tabs.forEach((tab,index)=>{
  tab.onclick=()=>switchTab(index);
  tab.onkeydown=e=>{
   if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
   e.preventDefault();
   const next=(index+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;
   switchTab(next);
   tabs[next].focus();
  };
 });
 buttons.forEach((button,index)=>{
  button.onclick=()=>{
   recording=index;
   for(const other of buttons)other.disabled=true;
   recorder.hidden=false;
   recorder.querySelector('strong').textContent='更改「'+names[index]+'」';
   note.textContent='Esc 可绑定。要放弃本次更改，请点取消录制。';
   recorder.tabIndex=-1;
   recorder.focus({preventScroll:true});
  };
 });
 function assign(code){
  const i=recording;
  if(i<0)return;
  if(!label(code)){
   note.textContent='此键已保留或不支持，请换一个单键。';
   return;
  }
  const other=draft.indexOf(code);
  const swap=other!==-1&&other!==i;
  if(swap)draft[other]=draft[i];
  draft[i]=code;
  stop();
  render(swap?'已交换「'+names[i]+'」与「'+names[other]+'」的按键。点击应用后生效。':tip);
  buttons[i].focus({preventScroll:true});
 }
 keys.querySelector('#cancel-binding').onclick=()=>{
  const i=recording;
  stop();
  render();
  buttons[i]?.focus();
 };
 for(const preset of recorder.querySelectorAll('[data-preset]'))preset.onclick=()=>assign(preset.dataset.preset);

 // 录制时优先于菜单快捷键接收输入，避免 Esc 关窗、空格激活按钮或右键打开浏览器菜单。
 window.addEventListener('keydown',e=>{
  if(!dialog.open||recording<0||e.key==='Tab')return;
  if((e.key==='Enter'||e.key===' ')&&e.target.closest?.('button'))return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if(!e.repeat)assign(codeOf(e));
 },true);
 for(const type of ['pointerdown','click','auxclick'])window.addEventListener(type,e=>{
  if(!dialog.open||recording<0||e.pointerType==='touch')return;
  if(e.button===0&&!e.ctrlKey&&e.target.closest?.('button'))return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if(type!=='pointerdown')assign(codeOf(e));
 },true);
 for(const type of ['contextmenu','auxclick'])dialog.addEventListener(type,e=>{
  if(!keys.hidden)e.preventDefault();
 });

 form.querySelector('#defaults').addEventListener('click',e=>{
  if(keys.hidden)return;
  e.stopImmediatePropagation();
  stop();
  draft=defaults.slice();
  render('已恢复默认按键。点击应用后生效。');
 },true);
 form.addEventListener('submit',e=>{
  stop();
  if(saved.every((code,i)=>code===draft[i]))return;
  try{localStorage.setItem(storage,JSON.stringify(draft))}
  catch{
   e.preventDefault();
   e.stopImmediatePropagation();
   switchTab(1);
   note.textContent='按键未保存，请允许浏览器使用本地存储后重试。';
   return;
  }
  saved=draft.slice();
  window.dispatchEvent(new Event('campbindingschange'));
 },true);
 dialog.addEventListener('close',()=>{
  draft=saved.slice();
  switchTab(0);
 });
 switchTab(0);
})();
