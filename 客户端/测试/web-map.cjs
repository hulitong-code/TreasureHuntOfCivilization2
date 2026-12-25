// 用固定种子验证随机开局、舆图和营建后的完整路径。浏览器使用独立存储。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:880}});
  page.setDefaultTimeout(60000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:0,fps:30})));
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');
  url.searchParams.set('seed','大河向东流');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const click=s=>page.locator(s).click();
  const data=()=>page.locator('#homeland').evaluate(el=>({...el.dataset}));
  const wait=expected=>page.waitForFunction(expected=>{
   const data=document.getElementById('homeland').dataset;
   return Object.entries(expected).every(([key,v])=>data[key]===String(v));
  },expected);
  const drag=async(x,y,dx,dy)=>{
   await page.mouse.move(x,y);
   await page.mouse.down();
   await page.mouse.move(x+dx,y+dy,{steps:5});
   await page.mouse.up();
  };
  const chart=()=>page.locator('#camp-chart').evaluate(el=>el.toDataURL());
  const shifted=from=>page.waitForFunction(from=>document.getElementById('homeland').dataset.camera!==from,from);
  await wait({seed:'大河向东流',population:0,mist:1});
  const start=await data(),outline=await chart();
  const founder=await page.locator('#founder').boundingBox();
  await drag(founder.x+20,founder.y+26,-220,100);
  await shifted(start.camera);
  const after=await data();
  assert.equal(after.selected,'');assert.equal(after.discovered,start.discovered);
  await page.mouse.move(720,430);
  await page.mouse.wheel(0,170);
  await page.waitForFunction(()=>Number(document.getElementById('homeland').dataset.camera.split(',')[2])<1);
  assert.ok(Number((await data()).camera.split(',')[2])<1);
  await click('#camp-home');await wait({camera:start.camera});
  assert.equal(await chart(),outline);
  await page.locator('#camp-chart').click({position:{x:20,y:25}});
  await shifted(start.camera);
  await click('#camp-home');await wait({camera:start.camera});
  assert.equal(await chart(),outline);
  await click('#camp-mist');await wait({mist:0});
  const all=await chart();
  await click('#camp-mist');await wait({mist:1});
  assert.equal(await chart(),outline);
  await click('#founder');
  assert.equal(await page.locator('#camp-high').count(),0);
  assert.doesNotMatch(await page.innerText('#homeland'),/高地|山路/);
  assert.doesNotMatch(await page.getAttribute('#camp-map','aria-label'),/高地|山路/);
  assert.deepEqual(await page.locator('#camp-orders [data-order]:visible').evaluateAll(list=>
   list.map(el=>el.dataset.order)),['found']);
  await click('[data-order=found]');
  await wait({founded:1,selected:'hub',population:10,capacity:12,job:''});
  assert.ok(await page.isHidden('#founder'));
  assert.ok(await page.isVisible('#camp-yu')&&await page.isDisabled('#camp-yu'));
  assert.match(await page.innerText('#camp-size'),/240 × 149/);
  await wait({workers:1,units:1,men:5,women:5});
  assert.match(await page.innerText('#camp-gender'),/男 5\s+女 5/);
  assert.equal(await page.locator('#camp-admit').count(),0);
  await click('[data-recruit="5"]');await wait({units:2,production:''});
  await click('[data-map="5"]');await click('#camp-special');
  await click('#camp-home');
  assert.equal(await page.locator('[data-plot],#water-suggest,#water-confirm').count(),0);
  await page.mouse.click(968,518); // 河畔空地，约 (-0.29, 1)
  await wait({waterMode:'field',selected:5,fieldQueue:1,fields:0});
  await page.mouse.click(968,518,{button:'right'});
  await wait({waterMode:'',selected:5,fieldQueue:1});
  await click('#camp-census');await click('[data-recruit="1"]');
  await wait({job:'',units:3,capacity:16,fields:1,men:4,women:4,used:10,deployed:2});
  await click('[data-map="1"]');
  await drag(723,403,133,48);await shifted(start.camera);
  await wait({selected:1,marching:0});
  await click('#camp-home');await wait({camera:start.camera});
  await page.waitForSelector('#camp-task:enabled');
  assert.match(await page.innerText('#camp-task'),/勘察/);
  assert.match(await page.getAttribute('#camp-task','title'),/新址|迁居|安置/);
  await page.mouse.click(291,460,{button:'right'});
  await wait({marching:1,trail:0});await wait({marching:0,trail:0});
  const scout=await page.locator('[data-map="1"]').boundingBox();
  assert.ok(Math.abs(scout.x+scout.width/2-291)<2);
  await click('#camp-return');
  assert.equal(await page.locator('#camp-admit').count(),0);
  assert.match(await page.innerText('#camp-efficiency'),/100%/);
  await click('#camp-reset');await click('#camp-reset');
  await wait({population:0,founded:0,units:0,mist:1});
  assert.notEqual((await data()).seed,start.seed);
  await click('#camp-mist');assert.notEqual(await chart(),all);
  await click('#camp-seed-open');
  await page.locator('#camp-seed').fill(start.seed);
  await click('#camp-seed-panel [type=submit]');
  await wait({seed:start.seed,mist:1,camera:start.camera});
  await click('#camp-mist');await wait({mist:0});
  assert.equal(await chart(),all);
  assert.deepEqual(errors,[]);
  console.log('通过随机开局、种子复原、拖动与滚轮缩放、农耕者开田和勘河人越野。');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
