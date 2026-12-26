// 先启动网页版静态服务，再运行 node 客户端/测试/web-menu-music.cjs [首页 URL]。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  page.setDefaultTimeout(15000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   // 无论本机浏览器的自动播放许可如何，首次请求都走被拒绝的分支。
   // 后续播放、解码、循环、音量和暂停均使用真实媒体元素。
   window.menuPlayAttempts=0;
   window.narrationAttempts=0;
   window.xiaPlayAttempts=0;
   const play=HTMLMediaElement.prototype.play;
   HTMLMediaElement.prototype.play=function(){
    if(this.id==='leader-narration')++window.narrationAttempts;
    if(this.id==='xia-music')++window.xiaPlayAttempts;
    if(this.id==='menu-music'&&++window.menuPlayAttempts===1){
     return Promise.reject(new DOMException('需要用户操作','NotAllowedError'));
    }
    return play.call(this);
   };
   // 跳过 3D 渲染，保留菜单导航、直达链接和弹窗的正式代码。
   window.addEventListener('DOMContentLoaded',()=>{
    window.startHomeland=()=>{};
    window.startWorld=()=>{};
    window.showDayu=async()=>true;
   },{once:true});
  });
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.delete('view');
  const click=selector=>page.locator(selector).click();
  const audio=page.locator('audio#menu-music');
  const slider=page.locator('input[type=range]#music-volume');
  const xia=page.locator('audio#xia-music');
  const xiaSlider=page.locator('input[type=range]#xia-volume');
  const toggle='#home footer #music-toggle';
  const apply=()=>click('#settings [type=submit]');
  const stored=()=>page.evaluate(()=>localStorage.getItem('wmqs2-menu-volume'));
  const xiaStored=()=>page.evaluate(()=>localStorage.getItem('wmqs2-xia-volume'));
  const paused=()=>page.waitForFunction(()=>document.querySelector('#menu-music').paused);
  const playing=percent=>page.waitForFunction(percent=>{
   const a=document.querySelector('#menu-music');
   return !a.paused&&!a.muted&&a.currentTime>0&&Math.abs(a.volume-percent/100)<.001;
  },percent);
  const xiaPlaying=(percent,track=1)=>page.waitForFunction(({percent,track})=>{
   const a=document.querySelector('#xia-music');
   return !a.paused&&!a.muted&&!a.loop&&a.currentTime>0&&Math.abs(a.volume-percent/100)<.001&&
    new URL(a.currentSrc).pathname.endsWith('/assets/xia-music/0'+track+'.mp3');
  },{percent,track});
  async function sound(from='#menu'){
   await click(from+' [data-cmd=settings]');
   await click('#sound-tab');
   await slider.waitFor();
  }
  async function level(percent){
   assert.equal(await slider.inputValue(),String(percent));
   const label=await page.locator('output#music-level').innerText();
   assert.ok(label.includes(percent+'%')||(!percent&&label.includes('静音')),'音量读数 '+label);
   if(percent)await playing(percent);
   else await paused();
  }
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.menuPlayAttempts>0);
  assert.ok(await audio.evaluate(a=>a.paused&&a.loop),'被拦截后应等待手动播放，启用循环');
  await click(toggle);
  await playing(40);
  await click(toggle);
  await paused();
  await page.locator(toggle).press('Enter');
  await playing(40);
  assert.ok(await page.locator('#home').isVisible(),'按回车播放时不应进入游戏');

  // 从最后半秒自然播过结尾，验证时间确实回到曲首。
  await audio.evaluate(a=>{
   if(!Number.isFinite(a.duration)||a.duration<10)throw Error('音轨时长异常');
   a.currentTime=a.duration-.5;
  });
  await page.waitForFunction(()=>{
   const a=document.querySelector('#menu-music');
   return !a.seeking&&!a.paused&&a.currentTime>.05&&a.currentTime<4;
  });

  await sound();
  await level(40);
  assert.equal(await xiaSlider.inputValue(),'40','夏朝音乐默认音量');
  await slider.press('Home');
  await level(0);
  await click('#settings [data-cmd=close]');
  await playing(40);
  await sound();
  await slider.fill('65');
  await level(65);
  await page.keyboard.press('Escape');
  await page.locator('#settings').waitFor({state:'hidden'});
  await playing(40);

  await sound();
  await slider.fill('55');
  await click('#bindings-tab');
  await click('[data-binding=clear]');
  await page.keyboard.press('c');
  await click('#sound-tab');
  await level(55);
  await apply();
  assert.equal(await stored(),'55');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.menuPlayAttempts>0);
  await click(toggle);
  await playing(55);
  await sound();
  await level(55);
  await click('#defaults');
  await level(40);
  await click('#bindings-tab');
  assert.equal(await page.innerText('[data-binding=clear]'),'C','恢复声音不应重置按键');
  await click('#sound-tab');
  await slider.fill('70');
  await click('#bindings-tab');
  await click('#defaults');
  assert.equal(await page.innerText('[data-binding=clear]'),'Esc');
  await click('#sound-tab');
  await level(70);
  await apply();
  assert.equal(await stored(),'70');

  await click('#menu [data-cmd=about]');
  await playing(70);
  await click('#about [data-cmd=close]');
  await click('#menu [data-cmd=gallery]');
  await page.locator('#gallery').waitFor();
  await playing(70);
  await page.keyboard.press('Escape');
  await page.locator('#roster').waitFor();
  await playing(70);
  await click('#roster [data-cmd=home]');
  await audio.evaluate(a=>{
   a.currentTime=10;
   window.audioOverlap=false;
   document.addEventListener('playing',()=>{
    const tracks=[a,document.getElementById('leader-narration'),document.getElementById('xia-music')];
    if(tracks.filter(el=>!el.paused).length>1)window.audioOverlap=true;
   },true);
  });
  const narration=page.locator('audio#leader-narration');
  const leaders=page.locator('#leaders');
  async function choosing(){
   await leaders.locator('#leader-confirm').waitFor();
   await playing(70);
   assert.ok(await narration.evaluate(a=>a.paused),'浏览领袖时不应播放旁白');
   assert.ok(await xia.evaluate(a=>a.paused),'浏览领袖时不应播放夏朝音乐');
  }
  async function confirmLeader(){
   await click('#leader-confirm');
   await page.locator('#leaders[data-phase=loading]').waitFor();
   await page.waitForFunction(()=>{
    const a=document.getElementById('leader-narration');
    return a&&!a.paused&&!a.muted&&a.volume>0&&a.currentTime>0;
   });
   assert.ok(await narration.evaluate(a=>!a.loop&&a.duration>29&&a.duration<31),'只播放一遍大禹配乐旁白');
   assert.ok(await audio.evaluate(a=>a.paused),'旁白播放时主菜单音乐应停止');
   await page.waitForFunction(()=>!document.querySelector('#leader-start').disabled);
   assert.equal(await page.evaluate(()=>window.xiaPlayAttempts),0,'地图在后台就绪也应等到点击开始游戏才播放夏朝音乐');
  }
  await click('#menu [data-cmd=play]');
  await choosing();
  await click('#leader-yu');
  await choosing();
  assert.equal(await page.evaluate(()=>window.narrationAttempts),0,'确认前重看出场也不应触发旁白');
  await confirmLeader();
  const position=await audio.evaluate(a=>a.currentTime);
  assert.ok(position>=10,'暂停时保留进度');
  await page.keyboard.press('Escape');
  await choosing();
  assert.ok(await audio.evaluate((a,t)=>a.currentTime>=t,position),'退出加载画面后应续播菜单音乐');
  await page.keyboard.press('Escape');
  await page.locator('#home').waitFor();
  await playing(70);
  await click('#menu [data-cmd=play]');
  await choosing();
  await confirmLeader();
  await click('#leader-start');
  await leaders.waitFor({state:'hidden'});
  await page.locator('#homeland').waitFor();
  await paused();
  assert.ok(await narration.evaluate(a=>a.paused),'开始游戏后应停止旁白');
  await xiaPlaying(40);
  // 静态服务器不一定支持 Range。模拟每首的结束事件，再等待下一首实际解码和播放。
  for(const track of [2,3,4,5,1]){
   await xia.dispatchEvent('ended');
   await xiaPlaying(40,track);
  }
  await page.keyboard.press('Escape');
  await sound('#pause');
  await xiaSlider.fill('25');
  await xiaPlaying(25);
  assert.equal(await slider.inputValue(),'70','预览夏朝音乐不改变主菜单音量');
  await click('#settings [data-cmd=close]');
  await xiaPlaying(40);
  await sound('#pause');
  await xiaSlider.fill('0');
  await page.waitForFunction(()=>document.querySelector('#xia-music').paused);
  await xiaSlider.fill('30');
  await xiaPlaying(30);
  await apply();
  assert.equal(await xiaStored(),'30');
  assert.equal(await stored(),'70');
  await click('#pause [data-cmd=home]');
  await playing(70);
  assert.ok(await xia.evaluate(a=>a.paused),'返回菜单后停止夏朝音乐');
  assert.equal(await page.evaluate(()=>window.audioOverlap),false,'菜单音乐、旁白和夏朝音乐不应叠放');
  assert.ok(await audio.evaluate((a,t)=>a.currentTime>=t,position),'回到主菜单应续播');

  await sound();
  await slider.press('Home');
  await apply();
  assert.equal(await stored(),'0');
  await page.reload({waitUntil:'domcontentloaded'});
  await sound();
  await level(0);
  assert.equal(await xiaSlider.inputValue(),'30','主菜单静音后仍独立保存夏朝音量');
  assert.equal(await page.evaluate(()=>window.menuPlayAttempts),0,'保存静音后刷新不应尝试播放');
  await click('#defaults');
  await apply();
  assert.equal(await stored(),'40');
  assert.equal(await xiaStored(),'40','声音默认值也应恢复夏朝音量');

  for(const [view,id] of [['play','homeland'],['valley','world']]){
   url.searchParams.set('view',view);
   await page.goto(url.href,{waitUntil:'load'});
   await page.locator('#'+id).waitFor();
   assert.ok(await leaders.isHidden(),view+' 直达应在加载完毕后自动进入');
   assert.equal(await page.evaluate(()=>window.narrationAttempts),view==='play'?1:0,view+' 仅伊洛河谷直达时播放大禹旁白');
   await page.mouse.click(3,3); // 兼容浏览器要求手势后才能播音的配置。
   await xiaPlaying(40);
   await page.keyboard.press('Escape');
   await page.locator('#pause').waitFor();
   assert.equal(await page.evaluate(()=>window.menuPlayAttempts),0,view+' 直达不应尝试播放');
   assert.ok(await audio.evaluate(a=>a.paused));
  }
  assert.deepEqual(errors,[]);
  console.log('通过主菜单循环、选人和加载旁白、夏朝五曲轮播、独立音量预览与保存、进出游戏及直达链接检查。');
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
