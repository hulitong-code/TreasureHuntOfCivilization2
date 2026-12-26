// 本地静态站模拟官网目录，所有登录和存档请求均由内存服务接管，禁止联系外站。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');
const base=new URL(process.argv[2]||'http://127.0.0.1:49340/');
assert.ok(base.protocol==='http:'&&base.hostname==='127.0.0.1','只接受本机回环测试站');
const home=new URL('/wenming2/',base);
const seed='0PX7P42';

function mockSite(){
 const accounts=[{id:'11',name:'河畔'},{id:'22',name:'湖畔'}];
 const errors=[],requests=[],sessions=new Map(),cloud=new Map();
 let serial=0;
 async function attach(context){
  let challenge,delay;
  await context.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url()),path=url.pathname,method=request.method();
   if(url.origin!==base.origin)return route.abort();
   if(!path.includes('/api/')){
    if(!path.startsWith(home.pathname))return route.abort();
    const file=new URL(path.slice(home.pathname.length)+url.search,base);
    if(file.origin!==base.origin||file.pathname.includes('/api/'))return route.abort();
    if(request.isNavigationRequest()){
     const response=await route.fetch({url:file.href,maxRedirects:0});
     return route.fulfill({response});
    }
    return route.continue({url:file.href});
   }
   const reply=(json,status=200)=>route.fulfill({status,json});
   function login(user){
    const token='mock-session-'+(++serial);
    sessions.set('Bearer '+token,user);
    return reply({ok:true,user,token});
   }
   const auth=request.headers().authorization,user=sessions.get(auth);
   requests.push({method,path,owner:user?.id});
   const body=request.postDataJSON();
   if(path==='/api/site/login'&&method==='POST'&&!auth&&body?.password==='only-for-local-tests'){
    if(body.name===accounts[1].name)return login(accounts[1]);
    if(body.name===accounts[0].name){
     challenge='mock-challenge-'+(++serial);
     return reply({ok:true,twoFactorRequired:true,challengeToken:challenge,emailHint:'测试邮箱'});
    }
   }
   if(path==='/api/site/login/2fa'&&method==='POST'&&!auth&&challenge&&
      body?.challengeToken===challenge&&body.code==='416250'){
    challenge=null;
    return login(accounts[0]);
   }
   if(path==='/api/logout'&&method==='POST'&&user){
    sessions.delete(auth);return reply({ok:true});
   }
   if(path==='/wenming2/api/save'&&user){
    const record=cloud.get(user.id)||{revision:0,savedAt:0,save:null};
    if(method==='GET'){
     if(delay){const gate=delay;delay=null;await gate}
     return reply({user,...record});
    }
    if(method==='PUT'&&body?.save?.version===1&&body.save.seed===body.save.game?.seed&&
        body.save.chart?.seed===body.save.seed&&!request.postData().includes('mock-session-')){
     requests.at(-1).revision=body.revision;
     if(record.revision!==body.revision){
      requests.at(-1).conflict=true;
      return reply({code:'CONFLICT',error:'版本冲突'},409);
     }
     const revision=record.revision+1,savedAt=Date.now();
     cloud.set(user.id,{revision,savedAt,save:body.save});
     return reply({revision,savedAt});
    }
   }
   errors.push('未预期的接口或载荷 '+method+' '+path);
   return reply({ok:false,error:'测试接口拒绝请求'},400);
  });
  return gate=>{delay=gate};
 }
 return {attach,cloud,requests,errors};
}

async function device(browser,site){
 const context=await browser.newContext({viewport:{width:1440,height:880},serviceWorkers:'block'});
 const delayRead=await site.attach(context);
 const page=await context.newPage();
 page.setDefaultTimeout(90000);
 page.on('pageerror',e=>site.errors.push(e.message));
 page.on('dialog',async dialog=>{
  if(dialog.type()==='confirm'&&/用当前游戏替换已有存档/.test(dialog.message()))
   return dialog.dismiss();
  if(dialog.type()==='confirm'&&/转入当前账号|退出三剑客|保留云端进度|替换云端进度/.test(dialog.message()))
   await dialog.accept();
  else{site.errors.push('意外对话框 '+dialog.message());await dialog.dismiss()}
 });
 await page.addInitScript(()=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:0,fps:30})));
 const click=selector=>page.locator(selector).click();
 const visible=selector=>page.locator(selector).waitFor();
 const text=(selector,value)=>page.locator(selector).filter({hasText:value}).waitFor();
 const close=()=>click('#archive-back');
 const pause=()=>click('#homeland [data-cmd=pause]');
 const advance=seconds=>page.evaluate(async ms=>{
  const now=performance.now()+ms;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },seconds*1000);
 async function enter(query=''){
  await page.goto(home.href+query,{waitUntil:'domcontentloaded'});
  assert.equal(new URL(page.url()).pathname,home.pathname);
 }
 async function check(units,expectedSeed=seed){
  await visible('#homeland');
  await advance(.1);
  const data=await page.locator('#homeland').evaluate(el=>({...el.dataset}));
  assert.equal(data.seed,expectedSeed);
  assert.equal(data.founded,'1');
  assert.equal(data.units,String(units));
  assert.equal(data.workers,'1');
  assert.equal(data.capacity,'12');
 }
 async function resume(units,expectedSeed=seed){
  await click('#archive-continue:enabled');
  await click('#leader-start:enabled');
  await check(units,expectedSeed);
 }
 async function found(map){
  await enter('?view=play&seed='+map);
  await visible('#founder');await advance(1);
  await click('#founder');await click('[data-order=found]');await advance(16);
  await check(1,map);
 }
 async function menu(){
  await click('#pause [data-cmd=home]');
  await visible('#archive-continue:enabled');
 }
 async function login(name='河畔'){
  const form=page.locator('#archive-login');
  await form.locator('[name=name]').fill(name);
  await form.locator('[name=password]').fill('only-for-local-tests');
  await form.locator('button').click();
  if(name==='河畔'){
   await text('#archive-note',/验证码已发送/);
   assert.equal(await form.locator('[name=password]').inputValue(),'');
   await form.locator('[name=code]').fill('416250');
   await form.locator('button').click();
  }
  await text('#archive-note',/登录成功/);
  await text('#archive-owner',name);
 }
 return {page,click,visible,text,close,pause,advance,enter,check,resume,menu,login,found,delayRead};
}

// 在菜单切回前台，让读取云档的响应晚于玩家进入旧进度。保留原有本机路由和鉴权。
async function resumeDuringRefresh(c,site){
 const latest=site.cloud.get('11'),before=site.requests.length;
 let release;
 c.delayRead(new Promise(resolve=>{release=resolve}));
 try{
  const request=c.page.waitForRequest(new URL('api/save',home).href);
  await c.page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await request;
  await c.click('#archive-continue:enabled');
 }finally{release()}
 await c.click('#leader-start:enabled');
 await c.check(2);
 await c.pause();await c.click('#archive-save');await c.visible('#archive-conflict');
 const writes=site.requests.slice(before).filter(r=>r.method==='PUT');
 assert.equal(writes.length,1);
 assert.equal(writes[0].revision,1,'迟到的菜单刷新不能更改已进入存档的版本号');
 assert.ok(writes[0].conflict);
 assert.equal(site.cloud.get('11'),latest,'旧进度续玩不能覆盖其他设备的新进度');
 await c.click('#archive-there');await c.text('#archive-owner',/云端已同步/);
 await c.close();
}

async function protectedLink(c,site){
 const latest=site.cloud.get('11'),before=site.requests.length;
 await c.found('DIRECT');
 await c.pause();await c.text('#archive-status',/已有存档/);
 const prompt=c.page.waitForEvent('dialog');
 await c.click('#archive-save');
 assert.match((await prompt).message(),/替换已有存档/);
 // 取消手动替换后，离开页面和返回主菜单均不得触发覆盖。
 await c.page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide')));
 await c.menu();await c.resume(3);
 assert.equal(site.cloud.get('11'),latest);
 assert.ok(!site.requests.slice(before).some(r=>r.method==='PUT'),'直达新局不能自动写入已有云档');
}

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const site=mockSite();
 try{
  // 第一台设备的游客档在完整重新载入之后仍能恢复同一局，且没有上传。
  const a=await device(browser,site);
  await a.found(seed);
  await a.click('[data-recruit="5"]');await a.advance(8);await a.check(2);
  await a.pause();await a.click('#archive-save');
  await a.text('#archive-status',/保存到本机|已存本机/);await a.menu();
  await a.enter('?seed=OTHER');await a.resume(2);await a.pause();await a.menu();
  assert.deepEqual(site.requests,[],'游客只保存到本机');
  await a.click('#archive-account');await a.login();
  await a.text('#archive-owner',/云端暂无存档/);
  assert.equal(site.cloud.size,0,'登录本身不应转入游客档');
  await a.click('#archive-import');await a.text('#archive-owner',/云端已同步/);
  assert.equal(site.cloud.get('11').revision,1);
  assert.equal(site.cloud.get('11').save.seed,seed);
  await a.close();await a.resume(2);

  // 在另一浏览器的游客局里直接登录，不能把这局自动转入已有进度的账号。
  const c=await device(browser,site),initial=site.cloud.get('11'),before=site.requests.length;
  await c.found('GUEST');await c.pause();await c.click('#archive-status');await c.login();
  await c.visible('#archive-import');await c.close();
  await c.visible('#archive-continue:enabled');
  assert.ok(await c.page.isHidden('#homeland'),'登录后必须离开原游客局');
  assert.equal(site.cloud.get('11'),initial);
  assert.ok(!site.requests.slice(before).some(r=>r.method==='PUT'),'登录本身不能上传游客进度');

  // 第二台设备没有第一台的 IndexedDB。读取云端，在本机训练勘河人，保存新版本。
  const b=await device(browser,site);
  await b.enter('?seed=ANOTHER');
  await b.text('#archive-continue',/暂无存档/);
  assert.ok(await b.page.isDisabled('#archive-continue'));
  await b.click('#archive-account');await b.login();
  await b.text('#archive-owner',/云端已同步/);
  assert.ok(await b.page.isHidden('#archive-import'));
  await b.close();await b.resume(2);
  await b.click('#camp-census');await b.click('[data-recruit="1"]');await b.advance(8);await b.check(3);
  await b.pause();await b.click('#archive-save');await b.text('#archive-status',/云端已同步/);
  const latest=site.cloud.get('11');
  assert.equal(latest.revision,2);
  // 两台都从版本 1 开始。第一台仍是两支队伍，提交后必须由玩家选择保留哪一版。
  await a.pause();await a.click('#archive-save');await a.visible('#archive-conflict');
  assert.equal(site.requests.filter(r=>r.conflict).length,1);
  assert.equal(site.cloud.get('11'),latest,'冲突不能覆盖另一台设备的新进度');
  await a.click('#archive-there');await a.text('#archive-owner',/云端已同步/);
  await a.close();await a.resume(3);
  assert.equal(site.cloud.get('11'),latest,'选择云端不应再写入已放弃的本机档');

  // 反向制造一次真实冲突。只有明确选择本机，才允许对刚读到的新版本执行覆盖。
  await a.click('#camp-mist');
  await a.pause();await a.click('#archive-save');await a.text('#archive-status',/云端已同步/);
  const changed=site.cloud.get('11');
  assert.equal(changed.revision,3);
  assert.notEqual(changed.save.shrouded,latest.save.shrouded);
  await b.click('#archive-save');await b.visible('#archive-conflict');
  assert.equal(site.requests.filter(r=>r.conflict).length,2);
  assert.equal(site.cloud.get('11'),changed);
  await b.click('#archive-here');await b.text('#archive-owner',/云端已同步/);
  assert.equal(site.cloud.get('11').revision,4);
  assert.equal(site.cloud.get('11').save.shrouded,latest.save.shrouded);

  // 此时第三台仍在版本 1 的菜单，新版云档已有三支队伍。
  await resumeDuringRefresh(c,site);
  await protectedLink(c,site);

  // 同一浏览器切换账号，新账号不会读到游客档或前一账号的进度。
  await a.menu();await a.click('#archive-account');
  await a.click('#archive-signout');await a.text('#archive-note',/切换至游客/);
  await a.login('湖畔');await a.text('#archive-info',/暂无存档/);
  await a.visible('#archive-import');await a.close();
  assert.ok(await a.page.isDisabled('#archive-continue'));
  assert.equal(site.cloud.has('22'),false);
  assert.ok(site.requests.some(r=>r.path==='/api/logout'&&r.owner==='11'));
  assert.deepEqual(site.errors,[]);
  console.log('通过游客读档与局内登录、CUP 二次验证与转入、跨设备续玩、延迟刷新冲突、直达新局保护及账号隔离。');
 }catch(e){
  console.error(site.errors,site.requests);
  for(const context of browser.contexts())for(const page of context.pages()){
   console.error(await page.evaluate(()=>['archive-owner','archive-note','archive-status','archive-info']
    .map(id=>document.getElementById(id)?.textContent)));
  }
  throw e;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
