// 先启动生成目录的静态服务，使用独立浏览器上下文，不读写玩家存档。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({
  executablePath:process.env.CHROME_PATH,
  args:['--enable-unsafe-swiftshader']
 });
 try{
  // 固定种子和视口。暂停时河卫、开拓者和对岸空地的屏幕坐标保持不变。
  const page=await browser.newPage({viewport:{width:1340,height:814},hasTouch:true});
  const guardPoint=[442,400],settlerPoint=[974,400],destination=[1194,480],empty=[760,310];
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   localStorage.setItem('valley-v2',JSON.stringify({seed:'河洛'}));
   localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:1,fps:60}));
  });
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','valley');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const active=page.locator('.w-unit[aria-pressed=true]'),guard=page.locator('.w-unit[data-squad="0"] small');
  const halt=page.locator('#halt'),find=page.locator('#find');
  const rightClick=point=>page.mouse.click(...point,{button:'right'});
  async function selected(id){
   assert.equal(await active.count(),1,'应恰好选中一支队伍');
   assert.equal(await active.getAttribute('data-squad'),String(id));
   assert.ok(await find.isEnabled());
  }
  async function cleared(){
   assert.equal(await active.count(),0,'应取消选中');
   assert.equal(await page.locator('#orders').evaluate(e=>getComputedStyle(e).cursor),'default');
   assert.ok(await halt.isDisabled()&&await find.isDisabled());
  }
  async function guardStatus(status){
   await guard.filter({hasText:status}).waitFor();
  }

  await guardStatus('待命');
  assert.equal(await page.getAttribute('#mist','aria-pressed'),'true');
  await page.click('#hold');
  await cleared();
  await rightClick(guardPoint);
  assert.equal(await active.count(),0,'未选队时右击队伍不能选中');
  await rightClick(destination);
  await cleared();

  // 在行军地图中直接改键，验证旧键不再生效、提示文字和新键同步更新。
  const setup=async()=>{
   await page.click('#world [data-cmd=settings]');
   await page.click('#bindings-tab');
  };
  const apply=()=>page.click('#settings [type=submit]');
  await setup();
  for(const [slot,key] of [['select','q'],['march','r'],['clear','c'],['alternate','b']]){
   await page.click('[data-binding="'+slot+'"]');
   await page.keyboard.press(key);
  }
  await apply();
  assert.match(await page.innerText('#orderHint'),/Q选队.*R行军.*C \/ B取消/);
  await page.mouse.click(...guardPoint);
  // 此刻鼠标还悬停在可选人物上，悬停手形与是否选中无关。
  assert.equal(await active.count(),0,'改绑后原左键不得选队');
  assert.ok(await halt.isDisabled()&&await find.isDisabled());
  await page.keyboard.press('q');
  await selected(0);
  await rightClick(destination);
  await guardStatus('待命');
  await page.keyboard.press('r');
  await guardStatus('行军');
  await page.keyboard.press('b');
  await cleared();
  await page.mouse.move(...guardPoint);
  await page.keyboard.press('q');
  await selected(0);
  await halt.click();
  await page.keyboard.press('c');
  await cleared();
  await setup();
  await page.click('#defaults');
  await apply();
  assert.match(await page.innerText('#orderHint'),/左键选队.*右键行军/);

  // 触屏没有右键，单点空地仍可下令。驻足清除任务后再独立验证鼠标。
  await page.touchscreen.tap(...guardPoint);
  await selected(0);
  await page.touchscreen.tap(...destination);
  await guardStatus('行军');
  await selected(0);
  await halt.click();
  await guardStatus('待命');
  await selected(0);

  await page.mouse.click(...settlerPoint);
  await selected(2);
  await page.mouse.click(...guardPoint);
  await selected(0);
  await rightClick(destination);
  await guardStatus('行军');
  await selected(0);
  assert.ok(await halt.isEnabled());
  await page.click('#mist');
  assert.equal(await page.getAttribute('#mist','aria-pressed'),'false');
  await page.click('#mist');
  await selected(0);
  assert.equal(await page.getAttribute('#mist','aria-pressed'),'true');

  // 重新选中后仍可驻足，说明取消选择没有删掉之前的行军命令。
  for(const cancel of [
   ()=>page.mouse.click(...empty),
   ()=>page.mouse.click(...empty,{button:'middle'}),
   ()=>page.keyboard.press('Escape')
  ]){
   await cancel();
   await cleared();
   assert.equal(await page.locator('dialog[open]').count(),0,'取消选中不应同时打开菜单');
   await page.mouse.click(...guardPoint);
   await selected(0);
   assert.ok(await halt.isEnabled(),'原命令应保留');
   assert.match(await guard.innerText(),/行军/);
  }
  await page.mouse.click(...empty);
  await cleared();
  await page.click('#hold');
  await guardStatus(/行军\s+[0-7](?:\.\d)?\s*\/\s*8/);
  await cleared();
  await page.keyboard.press('2');
  await selected(1);
  await page.locator('#chart').click();
  await selected(1);
  assert.deepEqual(errors,[]);
  console.log('已通过左键选队换队、右键行军、触屏下令、三种取消操作、保留原命令、迷雾与小地图检查。');
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
