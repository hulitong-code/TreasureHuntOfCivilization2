// 先启动生成目录的静态服务，使用独立浏览器上下文，不读写玩家存档。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
 try{
  // 固定种子与视口，河卫位于 (442,400)，对岸空地位于 (1194,480)。
  const page=await browser.newPage({viewport:{width:1340,height:814}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   localStorage.setItem('valley-v2',JSON.stringify({seed:'河洛'}));
   localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:1,fps:60}));
  });
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','valley');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.querySelector('.w-unit small')?.textContent.includes('待命'));
  const active=page.locator('.w-unit[aria-pressed=true]'),guard=page.locator('.w-unit small').first();
  const cancel=()=>page.mouse.click(760,310,{button:'right'});
  async function cleared(){
   assert.equal(await active.count(),0);
   assert.equal(await page.locator('#orders').evaluate(e=>getComputedStyle(e).cursor),'default');
   assert.ok(await page.isDisabled('#halt')&&await page.isDisabled('#find'));
  }
  await page.click('#hold');
  await cleared();
  await page.mouse.click(1194,480);
  await page.mouse.click(442,400);
  assert.equal(await active.getAttribute('data-squad'),'0');
  await cancel();
  await cleared();
  assert.match(await guard.innerText(),/待命/);
  await page.mouse.click(442,400);
  await page.mouse.click(1194,480);
  await page.waitForFunction(()=>document.querySelector('.w-unit small').textContent.includes('行军'));
  await cancel();
  await cleared();
  await page.mouse.click(268,279);
  await page.click('#mist');
  await page.click('#hold');
  await page.waitForFunction(()=>!document.querySelector('.w-unit small').textContent.includes('8 / 8'));
  assert.match(await guard.innerText(),/行军/);
  await cleared();
  await page.keyboard.press('2');
  assert.equal(await active.getAttribute('data-squad'),'1');
  await page.locator('#chart').click({button:'right'});
  await cleared();
  assert.deepEqual(errors,[]);
  console.log('通过：空选、左键行军、右键取消、保留原命令、迷雾和小地图。');
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
