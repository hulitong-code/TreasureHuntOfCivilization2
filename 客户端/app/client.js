'use strict';
const $=id=>document.getElementById(id);
const menu=[...document.querySelectorAll('#menu button')];
const defaults={quality:2,display:'window',fps:60};
function restore(){
 let saved={};
 try{saved=JSON.parse(localStorage.getItem('graphics-v1')||'{}')||{}}catch{}
 return {quality:[0,1,2,3].includes(saved.quality)?saved.quality:2,display:saved.display==='full'?'full':'window',fps:[0,30,60].includes(saved.fps)?saved.fps:60};
}
let prefs=restore(),selected=0,sceneReady,toastID;
function store(){try{localStorage.setItem('graphics-v1',JSON.stringify(prefs))}catch{toast('无法保存设置')}}
function toast(msg){clearTimeout(toastID);$('toast').textContent=msg;$('toast').hidden=false;toastID=setTimeout(()=>$('toast').hidden=true,1550)}
function mark(n,focus=false){
 selected=(n+menu.length)%menu.length;
 menu.forEach((el,i)=>el.classList.toggle('selected',i===selected));
 if(focus)menu[selected].focus({preventScroll:true})
}
menu.forEach((el,i)=>{el.onmouseenter=el.onfocus=()=>mark(i)});
const levels=[{dpr:.85,shadow:0,aniso:2},{dpr:1,shadow:1024,aniso:4},{dpr:1.5,shadow:2048,aniso:8},{dpr:2,shadow:4096,aniso:16}];
function hint(){
 const level=levels[Number($('quality').value)];
 $('hint').textContent='模型渲染倍率 '+level.dpr+'×　·　'+(level.shadow?level.shadow+' 像素阴影':'关闭动态阴影')+'　·　'+level.aniso+'× 纹理过滤';
}
function form(o){for(const id of ['quality','display','fps'])$(id).value=String(o[id]);hint()}
$('defaults').onclick=()=>form(defaults);
$('quality').onchange=hint;
function modal(){return document.querySelector('dialog[open]')}
function notifySettings(){window.setRenderSettings?.({...levels[prefs.quality],fps:prefs.fps})}
function onScreen(enabled){prefs.display=enabled?'full':'window';store();if($('settings').open)$('display').value=prefs.display}
async function setScreen(flag){
 if(window.client){await client.fullscreen(flag)}
 else if(flag&&!document.fullscreenElement){await document.documentElement.requestFullscreen()}
 else if(!flag&&document.fullscreenElement){await document.exitFullscreen()}
}
if(window.client){client.onFullscreen(onScreen);if(prefs.display==='full')setScreen(true)}
else document.addEventListener('fullscreenchange',()=>onScreen(!!document.fullscreenElement));
$('settings').querySelector('form').onsubmit=async e=>{
 e.preventDefault();
 const old=prefs.display;prefs={quality:+$('quality').value,fps:+$('fps').value,display:$('display').value};store();
 $('settings').close();
 notifySettings();
 try{if(old!==prefs.display)await setScreen(prefs.display==='full');toast('画面设置已应用')}catch{prefs.display=old;store();toast('显示模式切换失败')}
};
$('quit').onclick=()=>window.client?client.quit():window.close();
function enableControls(enabled){
 for(const button of document.querySelectorAll('#angles button, #clay'))button.disabled=!enabled;
}
enableControls(false);
const loadApp=async()=>{
 const qualityAtStart=prefs.quality,fpsAtStart=prefs.fps;
 if(!sceneReady)sceneReady=window.showDayu({...levels[prefs.quality],fps:prefs.fps});
 try{await sceneReady;
 if(qualityAtStart!==prefs.quality || fpsAtStart!==prefs.fps)notifySettings();
 enableControls(true);window.refreshModel?.()}catch(err){console.error(err);$('msg').hidden=false;$('msg').textContent='模型载入失败，请检查本地文件与显卡驱动。'}
};
function command(cmd){
 if(cmd==='gallery'){
  $('home').hidden=true;$('gallery').hidden=false;
  loadApp();
 }else if(cmd==='home'){
  $('home').hidden=false;$('gallery').hidden=true;mark(0)
 }else if(cmd==='close'){modal()?.close()}
 else if(['exit','about','settings'].includes(cmd)){
  if(cmd==='settings')form(prefs);
  $(cmd).showModal()
 }
}
for(const btn of document.querySelectorAll('[data-cmd]'))btn.onclick=()=>command(btn.dataset.cmd);
for(const b of document.querySelectorAll('[data-view]'))b.addEventListener('click',()=>{
 const tool=b.dataset.view==='tool';$('name').textContent=tool?'木耒':'大禹';
 $('bio').hidden=tool;$('artifact').hidden=!tool;
});
window.addEventListener('keydown',e=>{
 if(e.key==='F11'){e.preventDefault();if(!e.repeat)setScreen(prefs.display!=='full').catch(()=>toast('显示模式切换失败'));return}
 if(modal())return;
 if(e.key==='Escape'){command($('home').hidden?'home':'exit');e.preventDefault();return}
 if(!$('home').hidden){
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();mark(selected+(e.key==='ArrowDown'?1:-1),true)}
  if(e.key==='Enter'){e.preventDefault();if(!e.repeat)menu[selected].click()}
 }else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
  const arr=[...document.querySelectorAll('[data-view]')],idx=arr.findIndex(b=>b.getAttribute('aria-pressed')==='true');
  arr[(idx+(e.key==='ArrowRight'?1:-1)+arr.length)%arr.length].click();e.preventDefault()
 }
});
