// 只推进页面时钟。生产、建屋、寻找产地及滚轮定位均通过实际的电脑网页操作。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');
const {discover}=require('./discover.cjs');

async function exercise(browser,url,width,height){
 const page=await browser.newPage({viewport:{width,height}});
 page.setDefaultTimeout(45000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const data=()=>page.locator('#homeland').evaluate(el=>({...el.dataset}));
 const click=selector=>page.locator(selector).click();
 const list=page.locator('#camp-entries'),rows=list.locator('button');
 const shot=async name=>{
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'directory-'+width+'-'+name+'.png')});
 };
 const advance=seconds=>page.evaluate(async milliseconds=>{
  const now=performance.now()+milliseconds;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },seconds*1000);
 const measure=()=>list.evaluate(el=>{
  const {top,bottom}=el.getBoundingClientRect();
  const buttons=[...el.querySelectorAll('button')];
  const visible=buttons.flatMap((b,i)=>{
   const r=b.getBoundingClientRect();
   if(r.bottom<=top+1||r.top>=bottom-1)return [];
   return [r.top>=top-1&&r.bottom<=bottom+1?i+1:'截断第'+(i+1)+'行'];
  });
  return {visible,offset:el.scrollTop,overflow:el.scrollHeight-el.clientHeight,
   horizontal:el.scrollWidth-el.clientWidth,gap:document.querySelector('#camp-compass').getBoundingClientRect().top-bottom};
 });
 async function check(total,first=1){
  const state=await measure();
  assert.equal(await rows.count(),total);
  assert.equal(Number(await page.innerText('[data-list][aria-pressed=true] b')),total);
  assert.deepEqual(state.visible,Array.from({length:Math.min(total,5)},(_,i)=>first+i));
  assert.equal(state.overflow>0,total>5);
  assert.equal(state.horizontal,0);
  assert.ok(state.gap>=0,'名册与小地图重叠 '+(-state.gap)+' 像素');
  return state.offset;
 }
 async function wheel(bottom){
  const camera=(await data()).camera;
  await list.hover();
  await page.mouse.wheel(0,bottom?520:-520);
  await page.waitForFunction(bottom=>{
   const el=document.querySelector('#camp-entries');
   return Math.abs(el.scrollTop-(bottom?el.scrollHeight-el.clientHeight:0))<=1;
  },bottom);
  await advance(.1);
  assert.equal((await data()).camera,camera,'列表内滚轮不应移动或缩放地图');
 }
 try{
  await page.addInitScript(quality=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality,fps:30})),
   process.env.CAMP_SHOTS?2:0);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor();await advance(1);
  assert.match(await page.innerText('#camp-size'),/240 × 149/);
  await click('[data-locate=chief]');await click('[data-order=found]');await advance(18);
  for(const id of [0,1,2,3,4]){
   await click('[data-recruit="'+id+'"]');await advance(7);
   await check(id+2);
  }
  await wheel(true);await check(6,2);
  await rows.nth(5).click();
  assert.equal((await data()).selected,'4');
  await shot('units');
  await wheel(false);await check(6);

  // 一座聚点、两栋居民屋、两处产地，最后由迁居队寻访第六个地标。
  await click('[data-locate=unit-6]');await click('[data-list=sites]');
  for(let i=0;i<2;i++){
   await click('[data-order=house]');await click('#camp-suggest');
   await click('#camp-construct');await advance(21);
  }
  for(const kind of ['wood','stone']){
   const option=page.locator('[data-find='+kind+']');
   await click('[data-order=build]');
   assert.ok(await option.isDisabled());
   await discover(page,kind,advance);
   await click('[data-locate=unit-6]');await click('[data-list=sites]');
   await click('[data-order=build]');await option.click();
   await click('#camp-build');await advance(45);
   assert.equal((await data())[kind==='wood'?'lumber':'quarries'],'1');
  }
  await check(5);
  await click('[data-list=units]');await click('[data-locate=unit-2]');await click('#camp-special');
  await click('[data-list=sites]');await advance(80);
  await check(6);await wheel(true);
  const siteOffset=await check(6,2);
  const before=(await data()).camera;
  await rows.nth(5).click();await advance(.1);
  assert.notEqual((await data()).camera,before,'第六处地标应可定位');
  await shot('sites');

  // 两个标签滚动到不同位置，防止共用滚动区时把一边的偏移带给另一边。
  await click('[data-list=units]');await check(6);
  await click('#camp-census');await click('[data-recruit="5"]');await advance(7);
  await check(7);await wheel(true);
  const unitOffset=await check(7,3);
  assert.ok(unitOffset>siteOffset);
  await click('[data-list=sites]');assert.equal(await check(6,2),siteOffset);
  await click('#camp-fold');assert.ok(await list.isHidden());
  await click('#camp-fold');assert.equal(await check(6,2),siteOffset);
  await click('[data-list=units]');assert.equal(await check(7,3),unitOffset);

  const zoom=async()=>Number((await data()).camera.split(',')[2]);
  const start=await zoom();
  await page.mouse.move(width*.43,height*.43);await page.mouse.wheel(0,-120);
  await advance(.1);
  assert.ok(await zoom()>start,'名册外地图滚轮仍可放大');
  await click('#camp-fold');
  await click('#camp-reset');await click('#camp-reset');await advance(1);
  assert.equal(await check(1),0);
  assert.equal(await rows.first().getAttribute('data-locate'),'chief');
  assert.deepEqual(errors,[]);
  console.log(width+' × '+height+' 通过队伍及地标五行显示、滚动定位、切换记忆、收起展开和重开。');
 }catch(e){
  await shot('error');
  if(await list.count())console.error(await data(),await measure(),await rows.allInnerTexts(),errors);
  else console.error(errors);
  throw e;
 }finally{await page.close()}
}

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
 url.searchParams.set('view','play');url.searchParams.set('seed','渭水');
 try{
  for(const [w,h] of [[1512,764],[1920,1080]])await exercise(browser,url,w,h);
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
