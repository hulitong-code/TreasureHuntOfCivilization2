// 桌面浏览器实测舆图，验证筛选、等比缩放、随机重排和正式游戏的探索记录。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1512,height:764}});
 page.setDefaultTimeout(45000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const data=()=>page.locator('#homeland').evaluate(el=>({...el.dataset}));
 const atlas=page.locator('#camp-atlas'),canvas=page.locator('#atlas-land');
 const info=()=>atlas.evaluate(el=>({...el.dataset}));
 const click=s=>page.locator(s).click();
 const shot=async name=>{
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'yiluo-'+name+'.png')});
 };
 const waitZoom=value=>page.waitForFunction(z=>Number(document.querySelector('#camp-atlas').dataset.zoom)===z,value);
 try{
  await page.addInitScript(quality=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality,fps:30})),
    process.env.CAMP_SHOTS?2:0);
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','atlas');url.searchParams.set('seed','伊洛');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await atlas.waitFor();await waitZoom(1);
  assert.equal(await page.innerText('#atlas-title'),'伊洛河谷');
  assert.equal(await page.innerText('#atlas-seed'),'伊洛');
  assert.match(await page.innerText('#atlas-info'),/240 × 149.*465 米/);
  assert.equal((await info()).scope,'all');
  assert.ok(Number((await info()).sites)>200);
  const layers=await page.locator('[data-layer] button[data-layer]').evaluateAll(els=>els.map(el=>el.dataset));
  assert.equal(layers.length,9);
  assert.ok(layers.every(t=>Number(t.count)>0));
  for(const [width,height] of [[1280,720],[1512,764],[1920,1080],[1546,1133]]){
   await page.setViewportSize({width,height});
   const box=await canvas.boundingBox();
   assert.ok(Math.abs(box.width/box.height-240/149)<.006);
   assert.ok(await atlas.evaluate(el=>el.scrollWidth===el.clientWidth&&el.scrollHeight===el.clientHeight));
  }
  await page.mouse.move(8,8);await shot('full');
  const digest=()=>canvas.evaluate(el=>{
   const bytes=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
   let sum=0;
   for(let i=0;i<bytes.length;i+=401)sum=Math.imul(sum,31)+bytes[i]|0;
   return sum;
  });
  const first=await digest();
  await click('button[data-layer=jade]');
  assert.equal((await info()).layer,'jade');
  assert.match(await page.innerText('#atlas-info'),/玉石/);
  assert.notEqual(await digest(),first);
  await click('button[data-layer=jade]');
  assert.equal((await info()).layer,'');
  assert.equal(await digest(),first);
  await canvas.hover();await page.mouse.wheel(0,-330);
  await page.waitForFunction(()=>Number(document.getElementById('camp-atlas').dataset.zoom)>1.5);
  const zoomed=await digest(),b=await canvas.boundingBox();
  await page.mouse.down();await page.mouse.move(b.x+b.width*.68,b.y+b.height*.6,{steps:6});await page.mouse.up();
  await page.waitForFunction(()=>document.querySelector('#camp-atlas').open);
  assert.notEqual(await digest(),zoomed);
  await click('#atlas-reset');await waitZoom(1);
  assert.equal(await digest(),first);
  await click('#atlas-roll');
  const next=await page.innerText('#atlas-seed');
  assert.notEqual(next,'伊洛');
  assert.equal(next,(await data()).seed);
  assert.notEqual(await digest(),first);
  assert.equal(new URL(page.url()).searchParams.get('seed'),next);
  await click('#atlas-close');await atlas.waitFor({state:'hidden'});
  await page.waitForFunction(()=>new URL(location.href).searchParams.get('view')==='play');
  const start=await data();
  assert.equal(start.mist,'1');assert.equal(start.founded,'0');
  assert.match(await page.innerText('#camp-size'),/240 × 149/);
  await click('#camp-atlas-open');
  assert.equal((await info()).scope,'known');
  assert.ok(Number((await info()).sites)<10);
  assert.ok(await page.isHidden('#atlas-roll'));
  // 大舆图始终显示山川，只有地标受探索记录控制。右下小地图仍须遮住未探明的山脊。
  const northwest=el=>{
   const bytes=el.getContext('2d').getImageData(el.width*.12,el.height*.14,el.width*.14,el.height*.14).data;
   let sum=0;
   for(let i=0;i<bytes.length;i+=4)sum+=bytes[i];
   return sum*4/bytes.length;
  };
  const known=await digest();
  assert.ok((await canvas.evaluate(northwest))>95);
  assert.ok((await page.locator('#camp-chart').evaluate(northwest))<80);
  await shot('known');
  await click('#atlas-scope');
  assert.equal((await info()).scope,'all');
  assert.ok(Number((await info()).sites)>200);
  await click('#atlas-scope');
  assert.equal(await digest(),known);
  assert.equal((await data()).discovered,start.discovered);
  await click('#atlas-scope');
  await canvas.click({position:{x:b.width*.26,y:b.height*.52}});
  await atlas.waitFor({state:'hidden'});
  await page.waitForFunction(before=>document.getElementById('homeland').dataset.camera!==before,start.camera);
  assert.equal((await data()).mist,'1');
  assert.equal((await data()).discovered,start.discovered);
  await click('#camp-home');await click('#camp-atlas-open');
  assert.equal((await info()).scope,'known');
  await page.keyboard.press('Escape');await atlas.waitFor({state:'hidden'});
  assert.ok(await page.isHidden('#pause'));
  await click('#founder');await click('[data-order=found]');
  await page.waitForFunction(()=>document.querySelector('#homeland').dataset.founded==='1');
  await shot('camp');await click('#camp-atlas-open');await click('#atlas-scope');
  assert.equal(await page.innerText('button[data-layer=home]'),'我方聚点');
  assert.equal((await data()).seed,next);
  assert.deepEqual(errors,[]);
  console.log('通过伊洛全图等比显示、六类资源、部落分布、缩放拖动、重排复用种子、点击定位及迷雾隔离。');
 }catch(error){
  await shot('error');
  console.error(errors,await data(),await info());throw error;
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
