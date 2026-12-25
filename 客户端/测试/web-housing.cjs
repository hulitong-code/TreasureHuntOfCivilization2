// 只通过桌面网页版的可见控件操作。可选的截图目录用于对比施工前后。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:880}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(45000);
 const data=()=>page.locator('#homeland').evaluate(el=>({...el.dataset}));
 try{
  await page.addInitScript(q=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:q,fps:30})),
   process.env.CAMP_SHOTS?2:0);
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');url.searchParams.set('seed','渭水');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const shot=async name=>{
   if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,name+'.png')});
  };
  const click=selector=>page.locator(selector).click();
  const wait=values=>page.waitForFunction(values=>Object.entries(values).every(([key,x])=>
   document.querySelector('#homeland')?.dataset[key]===String(x)),values);
  await wait({founded:0,mist:1});
  assert.match(await page.innerText('#camp-size'),/240 × 149/);
  assert.deepEqual(await page.locator('[data-resource]').evaluateAll(a=>a.map(el=>el.dataset.resource)),['wood','stone','grain']);
  await click('[data-list=sites]');
  await page.locator('#camp-entries p').waitFor();
  assert.equal(await page.locator('#camp-entries button').count(),0);
  const local=await page.locator('#camp-chart').evaluate(el=>el.toDataURL());
  await click('#camp-global');
  await page.waitForFunction(img=>document.querySelector('#camp-chart').toDataURL()!==img,local);
  await click('#camp-mist');await wait({mist:0});await shot('map');
  assert.equal(await page.locator('#camp-entries button').count(),0);
  await click('#camp-mist');await click('#camp-local');await click('[data-list=units]');
  await click('[data-locate=chief]');await click('[data-order=found]');
  await wait({founded:1,job:'',workers:1,capacity:12});
  await click('[data-locate=unit-6]');await wait({selected:6});
  await click('#camp-home');await wait({camera:'-2.810,-0.190,1.000'});
  const wood=async()=>Number(await page.innerText('[data-resource=wood] b'));
  const stone=async()=>Number(await page.innerText('[data-resource=stone] b'));
  await click('[data-order=house]');await wait({housing:1});
  await page.mouse.click(644,674); // 未探索的屋址不可建造
  assert.ok(await page.isDisabled('#camp-construct'));
  assert.match(await page.innerText('#camp-message'),/探索/);
  await page.mouse.click(770,510);await shot('plot');
  assert.ok(await page.isEnabled('#camp-construct'));
  await page.mouse.click(770,510,{button:'right'});
  await wait({housing:0,selected:6,houses:0,ap:5});
  assert.ok(await wood()>=60&&await stone()>=40);
  await click('[data-order=house]');
  await click('#camp-suggest');
  assert.ok(await page.isEnabled('#camp-construct'));
  await click('#camp-home');
  await page.mouse.click(770,510);
  const w=await wood(),s=await stone();
  await click('#camp-construct');
  await wait({housing:0,job:'house',houses:0,capacity:12});
  assert.ok(await wood()<=w-19&&await stone()<=s-9);
  assert.match(await page.innerText('[data-locate=unit-6]'),/建屋/);
  await page.waitForTimeout(4500);await shot('frame');
  await wait({job:'',houses:1,capacity:17,used:10});
  await click('[data-list=sites]');
  await click('[data-locate=house-0]');
  await page.mouse.move(713,396);await page.waitForTimeout(500);
  await shot('house');
  assert.match(await page.innerText('[data-locate=house-0]'),/居民屋/);
  await click('[data-locate=town-0]');
  assert.equal(await page.locator('#camp-admit').count(),0);
  await click('[data-recruit="1"]');await wait({units:2});
  await click('[data-list=units]');await click('[data-locate=unit-1]');
  await wait({selected:1});await shot('troops');
  await click('#camp-fold');assert.ok(await page.isHidden('#camp-entries'));
  await click('#camp-fold');assert.ok(await page.isVisible('#camp-entries'));
  await click('#camp-reset');await click('#camp-reset');
  await wait({houses:0,founded:0,units:0,capacity:0});
  assert.equal(await page.locator('#camp-entries button').count(),1);
  assert.deepEqual(errors,[]);
  console.log('通过队伍、地标与小地图切换，选址、改选、取消、建屋扣款及人口上限、定位、重开。');
 }catch(e){
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'error.png')});
  console.error(await data(),await page.innerText('#camp-message'),errors);
  throw e;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
