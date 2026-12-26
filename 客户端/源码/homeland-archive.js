import {createLibrary,request,siteToken,tokenKey,validSave} from './homeland-save.js';
import {bindSlots} from './homeland-slots.js';

function stamp(save){
 return new Date(save.savedAt).toLocaleString('zh-CN',{
  month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false
 });
}
function summary(save){
 if(!save)return '暂无存档';
 if(!validSave(save))return '存档不兼容';
 const s=save.game.state;
 return (s.founded?(1+s.outposts.length)+' 个聚点 · '+s.units.length+' 支队伍':s.building?'苇湾 · 营建中':'伊洛河谷 · 奠基')+
  '　'+Math.floor(s.time/60)+' 分 '+Math.floor(s.time%60)+' 秒　'+stamp(save);
}

// 在 client.js 收集键盘菜单项之前安装，沿用主菜单的鼠标与方向键导航。
export function bindArchive(){
 const $=id=>document.getElementById(id);
 const play=$('menu').querySelector('[data-cmd=play]');
 play.insertAdjacentHTML('afterend',`
  <button type="button" id="archive-continue" disabled><span>继续游戏</span><em>读取中</em></button>
  <button type="button" id="archive-load" disabled><span>读取存档</span><em>选择进度</em></button>`);
 document.querySelector('.web-brand').insertAdjacentHTML('beforeend','<button type="button" id="archive-account">CUP 账号</button>');
 $('pause').querySelector('[data-cmd=close]').insertAdjacentHTML('afterend',
  `<button id="archive-manual" hidden>保存游戏</button>
   <button id="archive-read" hidden>读取存档</button>
   <button id="archive-save" hidden>快速保存</button>`);
 $('pause').insertAdjacentHTML('beforeend','<button id="archive-status" aria-live="polite" hidden></button>');
 document.body.insertAdjacentHTML('beforeend',`
  <dialog id="archive-panel" aria-labelledby="archive-title">
   <button type="button" id="archive-back" aria-label="关闭">×</button>
   <h2 id="archive-title">CUP 账号</h2>
   <div id="archive-owner"></div>
   <div id="archive-info"></div>
   <div id="archive-conflict" hidden>
    <p>另一台设备保存了新进度，请选择保留哪一份。</p>
    <button id="archive-here"></button>
    <button id="archive-there"></button>
   </div>
   <form id="archive-login">
    <label>用户名或邮箱<input name="name" autocomplete="username" required maxlength="254"></label>
    <label>密码<input name="password" type="password" autocomplete="current-password" required></label>
    <label hidden>邮箱验证码<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" disabled></label>
    <button class="primary">登录 CUP 账号</button>
   </form>
   <button id="archive-import" hidden>将游客进度同步到此账号</button>
   <button id="archive-sync" hidden>同步存档</button>
   <button id="archive-signout" hidden>退出登录</button>
   <small id="archive-tip">正式游戏每 45 秒自动保存。游客存档只留在此浏览器，登录后可手动转入账号。</small>
   <p id="archive-note" role="status"></p>
  </dialog>`);
 const resume=$('archive-continue'),save=$('archive-save'),account=$('archive-account'),status=$('archive-status');
 const panel=$('archive-panel'),form=$('archive-login'),note=$('archive-note');
 const submit=form.querySelector('button');
 const library=createLibrary(()=>{
  if(session&&!session.owner&&library.profile){
   session.owner=library.profile;
   session.protected=!!session.owner.record.save;
  }
  render();
 },()=>!!session?.owner||!!pending||slots.active);
 let session,approved;
 let capture,pending,challenge='',loginID=0,writing=0,feedback='',last=-1;
 const land=$('homeland');
 const playing=()=>!!capture&&!pending&&!land.hidden&&!land.inert;
 const slots=bindSlots({library,summary,capture:()=>capture(),onLoad:load,
  onSaved:index=>{feedback='已保存到本机存档 '+index;render()}
 });
 $('archive-manual').onclick=()=>slots.open('save');
 $('archive-load').onclick=$('archive-read').onclick=()=>slots.open('load');
 function message(p){
  if(!p)return '正在读取存档';
  if(p.conflict)return '存档冲突 · 选择进度';
  if(p.syncing)return '同步中…';
  if(p.record.pending)return (p.local?'已存本机 · ':'')+(p.error||'等待同步');
  if(p.error)return p.error;
  if(p.user)return p.record.save?'云端已同步':'云端暂无存档';
  return p.record.save?'已存本机':'游客 · 本机存档';
 }
 function render(){
  const p=library.profile,user=p?.user,s=p?.record.save,conflict=p?.conflict;
  resume.disabled=!validSave(s)||writing;
  resume.querySelector('em').textContent=writing?'保存中':conflict?'选择进度':s?stamp(s):p?'暂无存档':'读取中';
  resume.title=summary(s);
  account.textContent=user?'CUP · '+user.name+(conflict?' !':p.record.pending?' · 待同步':''):'登录 CUP 账号';
  $('archive-manual').hidden=$('archive-read').hidden=save.hidden=status.hidden=!capture;
  $('archive-load').disabled=$('archive-manual').disabled=$('archive-read').disabled=save.disabled=!!writing||!p;
  status.textContent=(feedback||(session?.protected?'已有存档 · 快速保存后恢复自动保存':message(p)))+'　›';
  $('archive-owner').textContent=(user?user.name:'游客')+'　·　'+message(p);
  $('archive-info').textContent=summary(s);
  $('archive-conflict').hidden=!conflict;
  if(conflict){
   $('archive-here').textContent='保留本机　'+summary(s);
   $('archive-there').textContent='保留云端　'+summary(conflict.save);
  }
  form.hidden=!!user&&p.error!=='登录已过期';
  $('archive-sync').hidden=!siteToken()||!!conflict;
  $('archive-sync').disabled=!!p?.syncing;
  $('archive-import').hidden=!user||!!conflict||playing()||!validSave(library.guest?.record.save)||library.guest.record.save.id===s?.id;
  $('archive-signout').hidden=!siteToken();
  $('archive-tip').textContent=user?'正式游戏每 45 秒自动保存。请在换设备前确认云端已同步。':
   '游客存档只留在此浏览器。登录三剑客官网的 CUP 账号后，可将游客进度转入云端。';
 }
 function show(text=''){
  note.textContent=text;
  render();
  if(!panel.open)panel.showModal();
 }
 account.onclick=()=>show();
 account.onkeydown=e=>e.stopPropagation();
 status.onclick=()=>show();
 $('archive-back').onclick=()=>panel.close();
 panel.onkeydown=e=>e.stopPropagation();
 function verify(token=''){
  challenge=token;
  for(const input of form.querySelectorAll('input')){
   input.parentElement.hidden=input.disabled=(input.name==='code')!==!!token;
   input.required=!input.disabled;
  }
  submit.textContent=token?'验证并登录':'登录 CUP 账号';
 }
 panel.onclose=()=>{loginID++;verify();form.reset();submit.disabled=false};
 function home(){
  if(playing()){
   capture=null;
   $('pause').querySelector('[data-cmd=home]').click();
  }
 }
 async function changed(){
  slots.close();
  if(pending)$('pause').querySelector('[data-cmd=home]').click();
  if(playing()){
   const saved=persist(false,true);
   home();
   await saved;
  }
  feedback='';
  await library.refresh();
  render();
 }
 form.onsubmit=async e=>{
  e.preventDefault();
  if(submit.disabled)return;
  const id=++loginID;
  submit.disabled=true;note.textContent='正在验证账号…';
  try{
   const data=new FormData(form);
   const body=challenge?{challengeToken:challenge,code:data.get('code')}:
     {name:data.get('name').trim(),password:data.get('password')};
   const result=await request(challenge?'/api/site/login/2fa':'/api/site/login','',body);
   if(id!==loginID)return;
   if(result.twoFactorRequired&&result.challengeToken){
    verify(result.challengeToken);form.elements.password.value='';form.elements.code.focus();
    note.textContent='验证码已发送至 '+(result.emailHint||'你的邮箱');return;
   }
   if(!result.ok||!result.token||!result.user)throw Error();
   const fromGame=playing();
   if(fromGame)await persist(false,true);
   if(id!==loginID)return;
   localStorage.setItem(tokenKey,result.token);
   verify();form.reset();note.textContent='正在读取云端存档…';
   await changed();
   note.textContent=library.profile?.user?'登录成功。'+(fromGame?'已返回主界面，请确认要继续的存档。':''):'云端暂不可用，请稍后重试';
  }catch(error){
   if(id===loginID)note.textContent=error.status?error.message:'登录失败，请检查网络与浏览器存储权限。';
  }finally{if(id===loginID)submit.disabled=false}
 };
 $('archive-signout').onclick=async()=>{
  if(!confirm('退出三剑客官网的 CUP 账号？这台设备将切换至游客存档。'))return;
  const token=siteToken();
  if(playing())await persist(false,true);
  home();
  if(token!==siteToken())return;
  if(token)request('/api/logout',token).catch(()=>{});
  localStorage.removeItem(tokenKey);await changed();note.textContent='已切换至游客存档。';
 };
 $('archive-sync').onclick=async()=>{
  note.textContent='正在同步…';
  if(playing()&&library.profile?.user)await persist(true);
  if(!playing()||!library.profile?.user)await changed();
  note.textContent=message(library.profile);
 };
 $('archive-import').onclick=async()=>{
  const guest=library.guest.record.save;
  if(!confirm('将 '+summary(guest)+' 转入当前账号？'+(library.profile.record.save?'这将替换该账号的现有存档。':'')))return;
  try{await library.write(guest);note.textContent=message(library.profile)}
  catch(e){note.textContent=e.message}
 };
 async function resolve(useCloud){
  if(!confirm(useCloud?'保留云端进度并放弃本机变更？':'用本机进度替换云端进度？'))return;
  if(useCloud)home();
  feedback='';await library.resolve(useCloud);
  note.textContent=message(library.profile);
 }
 $('archive-here').onclick=()=>resolve(false);
 $('archive-there').onclick=()=>resolve(true);
 function load(save,manual=false){
  const p=library.profile;
  if(!p||p.conflict||p.token&&siteToken()!==p.token||!validSave(save))return show('请先确认账号和存档。');
  if(pending||writing)return;
  const inGame=playing();
  if(inGame&&!confirm('读取「'+summary(save)+'」？进入后将放弃当前未保存的进度。'))return;
  // 在离开暂停菜单前固定账号和快照。直到玩家正式进入，返回时仍能恢复原局。
  const backup=inGame?capture():null;
  pending={save,manual,owner:p,backup};
  window.playHomeland(backup?'paused':'resume');
 }
 resume.onclick=()=>load(library.profile?.record.save);
 play.addEventListener('click',e=>{
  const p=library.profile;
  if(p?.conflict){e.stopImmediatePropagation();show();return}
  if(!p||writing){e.stopImmediatePropagation();show('正在读取或保存进度，请稍候。');return}
  if(p.record.save&&!confirm('开始新游戏？自动保存和快速保存会更新最新进度，手动存档仍会保留。')){
   e.stopImmediatePropagation();return;
  }
  approved=p.record.save?.id;
 },true);
 async function persist(force=false,final=false){
  if(!playing()||!final&&writing)return;
  const run=session;
  let enqueued=false;
  try{
   const data=capture();
   if(!force&&(data.game.state.time===last||!data.game.state.founded&&!data.game.state.job))return;
   // 读取旧手动档、直达或切换种子时，先保护已有的最新进度。
   if(!run.owner)return;
   if(run.protected){
    if(!force||!confirm('用当前游戏替换已有存档？'))return;
    run.protected=false;
   }
   enqueued=true;writing++;feedback='正在保存…';render();
   await library.write({...data,savedAt:Date.now(),id:crypto.randomUUID()},run.owner);
   if(session!==run)return;
   last=data.game.state.time;
   const p=library.profile;
   feedback=p.user?message(p):'游戏已保存到本机';
   if(force&&p.conflict)show();
  }catch(e){feedback='保存失败 · '+e.message}
  finally{if(enqueued)writing--;render()}
 }
 save.onclick=()=>persist(true);
 const refresh=()=>{if(!capture&&!pending&&!slots.active)library.refresh()};
 window.addEventListener('storage',e=>{if(e.key===tokenKey||e.key===null)changed()});
 window.addEventListener('online',()=>playing()?persist(false):refresh());
 window.addEventListener('focus',refresh);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)persist()});
 window.addEventListener('pagehide',()=>persist(false,true));
 setInterval(()=>{if(!$('pause').open&&!document.hidden)persist()},45000);
 const ready=library.refresh();
 return {
  ready,
  get pending(){return pending?.save},
  cancel(){
   const backup=pending?.backup;
   pending=null;
   return backup;
  },
  start(read){
   const owner=pending?.owner||library.profile,prior=owner?.record.save;
   session={owner,protected:!!prior&&(pending?pending.manual||pending.save.id!==prior.id:prior.id!==approved)};
   approved=null;pending=null;
   capture=read;feedback='';last=-1;render();
  },
  reset(){
   if(session){session.protected=!!session.owner?.record.save;feedback='';last=-1;render()}
  },
  leave(){persist(false,true);pending=null;capture=null;session=null;render()}
 };
}
