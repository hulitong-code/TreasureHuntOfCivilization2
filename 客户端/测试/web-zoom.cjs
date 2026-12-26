// 用真实的滚轮、左右键和面板按钮验证自由建造。镜头最远和最近时均应可直接点选人物。
const assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const viewport={width:1440,height:880},shots=process.env.CAMP_SHOTS;
  const page=await browser.newPage({viewport,deviceScaleFactor:shots?2:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(/Shader Error|GL_INVALID|CONTEXT_LOST/.test(e.text()))errors.push(e.text())});
  const root=page.locator('#homeland');
  const camera=()=>root.evaluate(el=>{
   const [x,z,zoom]=el.dataset.camera.split(',').map(Number);
   const pixels=name=>parseFloat(el.style.getPropertyValue('--'+name));
   return {x,z,zoom,scale:pixels('scale'),unit:pixels('unit-size'),building:pixels('building-size'),...el.dataset};
  });
  const tick=seconds=>page.evaluate(async delay=>{
   const now=performance.now()+delay;
   Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  },seconds*1000);
  const shot=async name=>{
   if(!shots)return;
   await page.waitForTimeout(1200);await tick(.1);
   await page.screenshot({path:resolve(shots,'zoom-'+name+'.png')});
  };
  const click=async sel=>{await page.click(sel);await tick(.1)};
  const wheel=async value=>{
   await page.evaluate(()=>{window.scrolled=new Promise(done=>window.addEventListener('wheel',()=>done(),{once:true}))});
   await page.mouse.wheel(0,value*(shots?2:1));
   await page.evaluate(()=>window.scrolled);
   await tick(.1);
  };
  await page.addInitScript(q=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:q,fps:30})),shots?3:0);
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');url.searchParams.set('seed','渭水');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor({timeout:90000});await tick(1);
  assert.match(await page.innerText('#camp-size'),/240 × 149/);
  await click('#founder');await click('[data-order=found]');await tick(20);
  assert.equal((await camera()).radius,'6');
  await click('[data-map="6"]');await click('#camp-home');
  const before=await camera();
  assert.ok(Math.abs(before.building/before.scale-.75)<.0001);
  assert.ok(Math.abs(before.unit/before.scale-.60)<.0001);
  const worker=page.locator('[data-map="6"]');
  assert.ok((await worker.boundingBox()).width>=before.scale*.72-.05);
  await page.mouse.move(720,440);
  for(let i=0;i<3;i++)await wheel(480);
  const far=await camera();
  assert.ok(Math.abs(far.scale-24)<.01);
  assert.ok((await worker.boundingBox()).width>=40);
  await click('[data-map="6"]');assert.equal((await camera()).selected,'6');
  await click('#camp-mist');await shot('valley');await click('#camp-mist');
  await click('#camp-zoom');
  assert.equal((await camera()).camera,before.camera);
  // 光标对准非整数位置。滚轮放大后，沿同一条视线选地，微调七个像素再动工。
  await click('[data-order=house]');
  await page.mouse.move(770,510);
  const aim=c=>c.x+50/c.scale;
  for(let i=0;i<4;i++)await wheel(-480);
  const near=await camera();
  assert.ok(Math.abs(near.scale-576)<.01);
  assert.ok(Math.abs(aim(near)-aim(before))<.001);
  await page.mouse.click(770,510);await tick(.1);
  assert.ok(await page.isEnabled('#camp-construct'));
  await page.mouse.click(777,510);await tick(.1);
  assert.ok(await page.isEnabled('#camp-construct'));
  await shot('placement');
  await click('#camp-zoom');
  assert.equal(await page.innerText('#camp-zoom'),'100%');
  assert.deepEqual([(await camera()).x,(await camera()).z],[near.x,near.z]);
  await click('#camp-construct');await tick(45);
  assert.equal((await camera()).radius,'7');
  await click('[data-list=sites]');await click('[data-locate=house-0]');
  assert.ok(Math.abs((await camera()).x-aim(before)-7/near.scale)<.001,'竣工后以最后一次点击的精确横坐标定位');
  await page.keyboard.press('Escape');
  await page.mouse.move(720,440);
  for(let i=0;i<3;i++)await wheel(-480);
  await page.mouse.move(1350,123);
  await shot('residence');
  await click('[data-list=units]');await click('[data-locate=unit-6]');
  await click('[data-map="6"]');
  assert.equal((await camera()).selected,'6');
  assert.deepEqual(errors,[]);
  console.log('通过远近镜头上下限、原地还原、人物点选、光标锚定、七像素改选及建屋扩圈。');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
