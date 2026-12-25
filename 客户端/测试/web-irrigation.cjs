// 桌面实测。只推进浏览器时钟，全部选地和派工都通过可见控件完成。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const viewport=process.env.CAMP_SHOTS?{width:1920,height:1080}:{width:1280,height:720};
 const page=await browser.newPage({viewport});
 const root=page.locator('#homeland'),confirm=page.locator('#water-confirm');
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const click=selector=>page.locator(selector).click();
 const read=()=>root.evaluate(el=>({...el.dataset}));
 const check=async expected=>{
  const state=await read();
  for(const [key,value] of Object.entries(expected))assert.equal(state[key],String(value),key);
 };
 const advance=seconds=>page.evaluate(async ms=>{
  const now=performance.now()+ms;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },seconds*1000);
 const shot=async name=>{
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'irrigation-'+name+'.png')});
 };
 const supply=()=>page.evaluate(()=>['wood','stone','grain'].map(name=>
  document.querySelector('[data-resource='+name+'] b').innerText));
 const harvest=async(fields,capacity,net)=>{
  await check({fields,localFields:fields,capacity});
  const rate=(net>0?'+':'')+net+'/分';
  assert.equal(await page.innerText('[data-resource=grain] em'),rate,'粮食净产量');
 };
 async function inProgress(){
  // 到达工地前后分帧推进，避免一帧跨过整个施工期。
  for(let i=0;i<20;i++){
   await advance(.5);
   const progress=await page.locator('#camp-progress').evaluate(el=>parseFloat(el.style.width));
   if(progress>0&&progress<100)return;
  }
  assert.fail('行军与施工期间应显示进度');
 }
 try{
  const {generateHomeland}=await import('../源码/homeland-terrain.js');
  const land=generateHomeland('0PX7P42');
  const bank={x:.41,z:-1.65},start={x:.46,z:3.38},end={x:-2.72,z:3.53};
  const irrigated={x:-2.38,z:2.81},legacy={x:-6.09,z:.9};
  // 按当前相机和地表高度投影，右键取消也落在实际地图上。
  async function pick({x,z},button='left'){
   const {camera,scale}=await root.evaluate(el=>({
    camera:el.dataset.camera.split(',').map(Number),scale:parseFloat(el.style.getPropertyValue('--scale'))
   }));
   const px=viewport.width/2+(x-camera[0])*scale;
   const py=viewport.height/2+((z-camera[1])*Math.sin(.88)-land.ground(x,z)*Math.cos(.88))*scale;
   await page.mouse.click(px,py,{button});
  }
  async function open(mode){
   const id=mode==='field'?5:6;
   await click('[data-locate=unit-'+id+']');
   await click(mode==='field'?'#camp-special':'#camp-canal');
   await click('#camp-home');await click('#camp-out');await advance(.1);
   await check({selected:id,waterMode:mode,ap:5,marching:0});
   assert.ok(await confirm.isVisible()&&await confirm.isDisabled());
  }
  async function cancel(method,stock){
   if(method==='right')await pick(end,'right');
   else if(method==='escape')await page.keyboard.press('Escape');
   else await click('#camp-close');
   assert.ok(await confirm.isHidden());
   await check({ap:5,marching:0,canals:0,job:'',waterMode:''});
   assert.deepEqual(await supply(),stock,'预览和取消不应消耗物资');
  }
  await page.addInitScript(quality=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality,fps:30})),
   process.env.CAMP_SHOTS?2:0);
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');url.searchParams.set('seed',land.seed);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor();await advance(1);
  await click('#founder');await click('[data-order=found]');await advance(16);
  await check({founded:1,workers:1,units:1,drain:0,canals:0});
  await click('[data-recruit="5"]');await advance(8);
  await check({units:2,used:10,deployed:1,production:''});
  await harvest(0,12,-8);

  // 主政厅不能开田。有效河畔田可以改选或取消，确认后才动身。
  await open('field');
  let stock=await supply();
  await pick(land.hub);
  assert.ok(await confirm.isDisabled(),'建筑占地不应允许开田');
  await pick(bank);
  assert.ok(await confirm.isEnabled(),'河边空地应能开田');
  assert.match(await page.innerText('#water-actions small'),/河畔田.*\+12.*\+4/);
  await click('#water-reset');
  assert.ok(await confirm.isDisabled());
  await click('#water-suggest');
  assert.ok(await confirm.isEnabled(),'推荐田地只显示预览');
  await cancel('button',stock);
  await open('field');await pick(bank);await shot('bank-preview');
  await confirm.click();
  await check({selected:5,ap:3,fields:0,canals:0});
  assert.ok(await confirm.isHidden());
  await inProgress();await harvest(0,12,-8);
  await advance(20);await harvest(1,16,4);
  await shot('bank');

  // 同一块旱地先验证缺水，再于新沟竣工后重新点选。
  await open('field');stock=await supply();
  await pick(irrigated);
  assert.ok(await confirm.isDisabled(),'沟渠建成前不能在内陆旱地开田');
  assert.match(await page.innerText('#camp-message'),/河岸|通水/);
  await cancel('right',stock);
  await open('canal');stock=await supply();
  await pick(land.hub);assert.ok(await confirm.isDisabled());
  await pick(start);
  assert.match(await page.innerText('#camp-message'),/探索/);
  await cancel('button',stock);
  // 先让劳作队到沟线中段探明两端，关掉迷雾不能代替行军。
  await pick({x:-1.1,z:3.36},'right');
  await check({marching:1,canals:0});
  await advance(15);
  await open('canal');stock=await supply();
  await pick(start);assert.ok(await confirm.isDisabled(),'只有起点不能派工');
  await pick(end);assert.ok(await confirm.isEnabled(),'起终点有效才可开渠');
  assert.match(await page.innerText('#water-actions small'),/沟长/);
  await cancel('escape',stock);
  await open('canal');await pick(start);await pick(end);
  await check({ap:5,canals:0,marching:0});
  await shot('canal-preview');await confirm.click();
  await check({selected:6,ap:1,canals:0,drain:0,job:'canal'});
  assert.ok(await confirm.isHidden());
  await inProgress();await check({canals:0});await harvest(1,16,4);
  await shot('canal-work');
  await advance(30);await check({canals:1,drain:0,ap:5});
  await open('field');await pick(irrigated);
  assert.ok(await confirm.isEnabled(),'新沟通水后同一地块应可开田');
  assert.match(await page.innerText('#water-actions small'),/灌溉田.*\+18.*\+6/);
  await shot('field-preview');await confirm.click();
  await check({ap:3,canals:1,fields:1});
  await inProgress();await harvest(1,16,4);await shot('field-work');
  await advance(20);await harvest(2,22,22);
  await shot('harvest');

  // 旧沟仍支持一键疏浚。不得重复计入自建沟渠。
  await click('[data-locate=unit-6]');await click('[data-order=drain]');
  await check({job:'drain',ap:1,drain:0,canals:1});
  await advance(30);await check({drain:1,canals:1,fields:2,job:''});
  await open('field');await pick(legacy);
  assert.ok(await confirm.isEnabled(),'旧沟疏通后应支持在沟边另开一块田');
  await confirm.click();await advance(20);
  await harvest(3,28,40);
  await click('#camp-census');await advance(.1);
  assert.equal(await page.innerText('[data-town-stat=grain] b'),'+40');
  await shot('town');
  await click('#camp-reset');await click('#camp-reset');await advance(1);
  await check({founded:0,fields:0,canals:0,drain:0,units:0});
  assert.ok(await confirm.isHidden());
  assert.deepEqual(errors,[]);
  console.log('已验证河畔开田、缺水禁建、取消不扣费、沟渠起终点与施工、渠边灌溉增产、疏通旧沟及重开。');
 }catch(error){
  await shot('error');
  if(await root.count())console.error(await read(),await page.locator('#camp-message').textContent({timeout:1500}).catch(()=>''),errors);
  throw error;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
