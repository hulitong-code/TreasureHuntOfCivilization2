// 用真实浏览器与 IndexedDB 验证存档、回滚和大禹加载页。只在隔离的本机站点注入故障。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const url=new URL(process.argv[2]||'http://127.0.0.1:49340/');
 assert.ok(url.hostname==='127.0.0.1');
 url.searchParams.set('seed','0PX7P42');
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:820}});
 const errors=[],requests=[],shots=process.env.CAMP_SHOTS;
 page.setDefaultTimeout(90000);
 const click=sel=>page.locator(sel).click(),see=sel=>page.locator(sel).waitFor();
 const shot=async name=>{if(shots)await page.screenshot({path:resolve(shots,name+'.png')})};
 const state=()=>page.locator('#homeland').evaluate(el=>({...el.dataset}));
 const slot=i=>'#archive-slots [data-slot="'+i+'"]';
 const start=async()=>{
  await see('#leaders[data-phase=loading]');
  await click('#leader-start:enabled');
  await see('#homeland:not([inert])');
 };
 const pause=()=>click('#homeland [data-cmd=pause]');
 const save=async i=>{
  await click('#archive-manual');await click(slot(i));
  await page.locator('#archive-status').filter({hasText:'本机存档 '+i}).waitFor();
 };
 let answer=true;
 page.on('dialog',async d=>{
  if(!/读取「|覆盖手动存档/.test(d.message()))errors.push(d.message());
  await (answer?d.accept():d.dismiss());
 });
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.url().includes('/assets/4k/'))requests.push(r.url())});
 try{
  await page.addInitScript(()=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:0,fps:30})));
  let release,intercept;
  const intercepted=new Promise(resolve=>{intercept=resolve});
  const wait=new Promise(resolve=>{release=resolve});
  await page.route('**/assets/4k/farmer.glb*',async r=>{intercept();await wait;await r.abort()},{times:1});
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await see('#archive-load:enabled');
  await shot('menu');
  await click('#menu [data-cmd=play]');await click('#leader-confirm');
  await page.waitForFunction(()=>!document.querySelector('#leader-narration').paused&&
   document.querySelector('#leader-narration').currentTime>0&&document.querySelector('#leader-progress').value>=10);
  await intercepted;
  assert.ok(requests.some(s=>s.includes('farmer.glb')));
  assert.ok(await page.isDisabled('#leader-start'));
  assert.ok(await page.isHidden('#homeland'));
  await shot('loading');
  release();
  await page.locator('#leader-start').filter({hasText:'重新加载'}).waitFor();
  assert.ok(!await page.evaluate(()=>window.leaderReady()));
  await click('#leader-start');await see('#leader-start:enabled');
  await shot('ready');
  await start();await see('#founder');
  const total=requests.length;
  assert.ok(total>60);
  await pause();await shot('pause');
  await save(1);
  await click('#archive-manual');await see(slot(1));await shot('save');
  answer=false;await click(slot(1));answer=true;
  assert.ok(await page.isVisible('#archive-slots'));
  await page.keyboard.press('Escape');await see('#pause');
  await click('#pause [data-cmd=close]');
  await click('#camp-mist');await click('#camp-in');
  await page.waitForFunction(()=>document.querySelector('#homeland').dataset.camera.endsWith(',1.250'));
  await click('#founder');await click('[data-order=found]');
  await page.waitForFunction(()=>document.querySelector('#homeland').dataset.founded==='1');
  const altered=await state();
  assert.equal(altered.seed,'0PX7P42','重试不能改变玩家选择的地图');
  await pause();await save(2);
  await click('#archive-save');
  await page.locator('#archive-status').filter({hasText:/保存到本机|已存本机/}).waitFor();
  await click('#archive-read');await see(slot(3));
  assert.ok(await page.isDisabled(slot(3)));
  await shot('slots');
  await click(slot(1));await see('#leader-start:enabled');
  await click('#leader-back');await see('#pause');
  assert.equal((await state()).founded,'1');
  assert.equal((await state()).mist,altered.mist);
  assert.equal((await state()).camera,altered.camera);
  await click('#archive-read');await click(slot(1));await start();
  assert.equal((await state()).founded,'0');
  assert.notEqual((await state()).mist,altered.mist);
  await pause();await click('#pause [data-cmd=home]');
  await page.reload({waitUntil:'domcontentloaded'});await click('#archive-load:enabled');
  await see(slot(2));await click(slot(2));await start();
  assert.equal((await state()).camera,altered.camera);
  assert.equal((await state()).mist,altered.mist);
  assert.equal(requests.length,total,'重入已缓存地图不应再次请求模型');
  assert.equal((await state()).workers,'1');
  await pause();await click('#archive-read');await click(slot(0));await start();
  assert.equal((await state()).mist,altered.mist,'读取手动存档不能顶掉最新进度');
  // 制作一份摘要完整、内部数据损坏的快照，验证失败后可以返回原局。
  await pause();await save(3);
  await page.evaluate(()=>new Promise((resolve,reject)=>{
   const open=indexedDB.open('wmqs2-homeland');
   open.onsuccess=()=>{
    const db=open.result,tx=db.transaction('saves','readwrite');
    const store=tx.objectStore('saves'),key='manual:guest:3',read=store.get(key);
    read.onsuccess=()=>{
     const value=read.result;
     value.game.state.ap=-100;
     store.put(value,key);
    };
    tx.oncomplete=()=>{db.close();resolve()};
    tx.onabort=reject;
   };
  }));
  await click('#archive-read');await click(slot(3));
  await page.locator('#leader-status').filter({hasText:'存档无法还原'}).waitFor();
  assert.ok(!await page.evaluate(()=>window.leaderReady()));
  await click('#leader-back');await see('#pause');
  assert.equal((await state()).workers,'1');
  assert.equal((await state()).camera,altered.camera);
  assert.deepEqual(errors,[]);
  console.log('通过加载拦截、重试、缓存、手动保存、取消覆盖、局内读档与返回原局、刷新读取及最新档保护。');
 }catch(error){
  console.error(errors,await page.locator('#leader-status').textContent(),await state());
  await shot('failed');throw error;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
