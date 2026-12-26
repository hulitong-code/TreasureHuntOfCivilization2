import {readSlots,saveSlot,siteToken,validSave} from './homeland-save.js';

// 在主菜单或暂停菜单上方打开。关闭时由原生对话框还原焦点，外层仍保持暂停。
export function bindSlots({library,summary,capture,onSaved,onLoad}){
 document.body.insertAdjacentHTML('beforeend',`
  <dialog id="archive-slots" aria-labelledby="slots-title">
   <header>
    <h2 id="slots-title"></h2>
    <span id="slots-owner"></span>
    <button type="button" id="slots-back" aria-label="关闭">×</button>
   </header>
   <div id="slots-list"></div>
   <p id="slots-note" role="status"></p>
   <small id="slots-hint"></small>
  </dialog>`);
 const $=id=>document.getElementById(id);
 const dialog=$('archive-slots'),back=$('slots-back'),list=$('slots-list'),note=$('slots-note');
 let turn=0;
 const close=()=>dialog.close();
 back.onclick=close;
 dialog.oncancel=e=>{if(back.disabled)e.preventDefault()};
 dialog.onclose=()=>{
  if(dialog.open)return;
  list.replaceChildren();
  $('slots-owner').textContent=note.textContent='';
 };
 dialog.onkeydown=e=>{
  e.stopPropagation();
  if(e.repeat&&e.key==='Enter')e.preventDefault();
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
  e.preventDefault();
  const items=[...list.querySelectorAll('button:enabled')];
  if(!items.length)return;
  const i=items.indexOf(document.activeElement);
  const next=e.key==='ArrowDown'?i+1:i<=0?items.length-1:i-1;
  items[next%items.length].focus();
 };
 function open(mode){
  const owner=library.profile;
  if(dialog.open||!owner)return;
  const saving=mode==='save',id=++turn,token=siteToken();
  const active=()=>dialog.open&&id===turn&&library.profile===owner&&token===siteToken()&&(!owner.token||owner.token===token);
  $('slots-title').textContent=saving?'保存游戏':'读取存档';
  $('slots-owner').textContent=owner.user?'CUP · '+owner.user.name:'游客';
  $('slots-hint').textContent=saving?'手动存档只保存在当前浏览器中，自动保存和快速保存不会覆盖它们。':
   owner.record.save?'读取手动档后，原来的最新进度会保留。选择「快速保存」并确认，才会替换它并恢复自动保存。':'手动存档只保存在当前浏览器中。';
  list.replaceChildren();
  back.disabled=false;
  dialog.showModal();
  dialog.scrollTop=0;
  populate();

  function row(index,save,unavailable=false){
   const button=document.createElement('button');
   const occupied=index?save!==undefined:save!=null,valid=validSave(save);
   button.type='button';
   button.dataset.slot=index;
   button.classList.toggle('empty',!occupied);
   button.disabled=unavailable||(!saving&&!valid);
   button.innerHTML='<span><strong></strong><span></span></span><small></small><b></b>';
   button.querySelector('strong').textContent=index?'手动存档 '+index:'最新进度';
   const seed=button.querySelector('span span');
   seed.textContent=seed.title=valid?'种子 '+save.seed:'';
   button.querySelector('small').textContent=unavailable?'本机存储不可用':valid?summary(save):
    occupied?'存档损坏或版本不兼容':index?'空档位':'暂无进度';
   button.querySelector('b').textContent=button.disabled?'—':!saving?'读取':occupied?'覆盖':'保存';
   button.onclick=()=>choose(index,save,occupied);
   list.append(button);
  }
  async function populate(message=''){
   note.textContent='正在读取本机存档…';
   let slots;
   try{slots=await readSlots(owner)}
   catch{message='无法读取本机存档，请检查浏览器的存储权限。'}
   if(!active())return;
   list.replaceChildren();
   if(!saving)row(0,owner.record.save);
   for(let i=1;i<=3;i++)row(i,slots?.[i-1],!slots);
   note.textContent=message;
  }
  async function choose(index,save,occupied){
   if(!active()||back.disabled)return;
   if(!saving){
    close();
    onLoad(save,index!==0);
    return;
   }
   if(occupied&&!confirm('覆盖手动存档 '+index+'？原有进度将被替换。'))return;
   if(!active())return;
   back.disabled=true;
   note.textContent='正在保存…';
   let written;
   try{
    const data={...capture(),id:crypto.randomUUID(),savedAt:Date.now()};
    written=await saveSlot(owner,index,save,data);
    if(!written&&active())await populate('其他页面已更新此存档，请重新选择。');
   }catch{
    if(active())note.textContent='保存失败，已保留原存档。请检查浏览器存储空间和权限。';
   }finally{if(id===turn)back.disabled=false}
   if(written&&active()){
    close();
    onSaved(index);
   }
  }
 }
 return {open,close,get active(){return dialog.open}};
}
