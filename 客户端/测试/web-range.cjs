// 种子 2 的近木材产地落在半径 6 与 7 之间。由勘河人实地探明，建一栋屋后即可使用。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');
const {discover}=require('./discover.cjs');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1512,height:780}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const root=page.locator('#homeland');
 const click=s=>page.locator(s).click();
 const check=async expected=>{
  const data=await root.evaluate(el=>({...el.dataset}));
  for(const [key,value] of Object.entries(expected))assert.equal(data[key],String(value),key);
 };
 const advance=ms=>page.evaluate(async ms=>{
  const now=performance.now()+ms;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },ms*1000);
 const shot=async name=>{
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'range-'+name+'.png')});
 };
 try{
  await page.addInitScript(()=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:0,fps:30})));
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');url.searchParams.set('seed','2');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await click('#founder');await click('[data-order=found]');await advance(16);
  await click('[data-recruit="1"]');await advance(8);
  await discover(page,'wood',advance);
  const site=page.locator('[data-deposit=wood]:visible').filter({hasText:'圈外'}).first();
  assert.match(await site.innerText({timeout:3000}),/圈外/);
  await site.click();await advance(.1);
  assert.match(await page.innerText('#camp-message'),/建设范围/);
  await check({radius:6,ap:5,constructing:0,buildingSite:0});
  await click('[data-locate=unit-6]');await click('[data-order=build]');
  const find=page.locator('[data-find=wood]');
  assert.ok(await find.isDisabled());
  assert.match(await find.innerText(),/建设范围/);
  await click('#camp-close');await click('#camp-census');
  const build=page.locator('[data-town-build=wood]');
  assert.ok(await build.isDisabled());
  assert.match(await build.innerText(),/建设范围/);
  await click('#camp-range');await advance(.1);await shot('before');
  await click('#camp-range');
  await click('[data-town-build=house]');await click('#camp-suggest');await click('#camp-construct');
  await check({radius:6,ap:2,constructing:1});
  await advance(30);
  await check({radius:7,houses:1,constructing:0});
  assert.ok(await build.isEnabled());
  await click('#camp-range');await advance(.1);await shot('after');
  await build.click();
  await check({radius:7,ap:2,constructing:1});
  await advance(120);
  await check({radius:8,lumber:1,constructing:0});
  assert.deepEqual(errors,[]);
  console.log('通过圈外木材点禁建，地图、劳作队与聚点三处校验，居民屋竣工后原产地可建，伐木场完工再次扩圈。');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
