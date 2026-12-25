// 只通过桌面网页版的可见控件操作。可选的截图目录用于对比施工前后。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');
const {discover}=require('./discover.cjs');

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
  await click('#founder');await click('[data-order=found]');
  await wait({founded:1,job:'',workers:1});
  await click('[data-map="6"]');await shot('orders');
  await click('[data-order=road]');
  await page.mouse.move(686,559);await page.waitForSelector('#camp-road-tip');
  assert.match(await page.innerText('#camp-road-tip'),/秒/);
  await page.keyboard.down('Shift');
  await page.mouse.click(686,559);
  await page.keyboard.up('Shift');
  await wait({waypoints:1,ap:5,roads:0});
  await page.mouse.move(865,618);
  await page.waitForFunction(()=>document.querySelector('#camp-road-tip').innerText.includes('秒'));
  await shot('road');
  await page.mouse.click(865,618,{button:'right'});
  await wait({waypoints:0,paving:1,ap:5,roads:0});
  await page.keyboard.press('Escape');
  await wait({selected:6,paving:0,ap:5,roads:0});
  // 未亲自探明前，关雾只供预览。点灰色按钮和地图标签都不能派队或扣款。
  await click('[data-order=build]');
  const known=(await data()).discovered;
  for(let i=0;i<4;i++)await click('#camp-out');
  for(const mist of [1,0]){
   if(!mist)await click('#camp-mist');
   await wait({mist,buildingSite:1});
   for(const kind of ['wood','stone']){
    const option=page.locator('[data-find='+kind+']');
    assert.ok(await option.isDisabled());
    const r=await option.boundingBox();
    await page.mouse.click(r.x+r.width/2,r.y+r.height/2);
    if(!mist){
     const pin=page.locator('[data-deposit='+kind+']:visible').first();
     assert.match(await pin.innerText(),/未探明/);
     await pin.click();
    }
    assert.ok(await page.isHidden('#camp-build'));
    await wait({selected:6,ap:5,job:'',marching:0,constructing:0,discovered:known});
   }
  }
  await click('#camp-mist');await click('#camp-census');
  await click('[data-recruit="1"]');await wait({production:'',units:2,ap:5});
  for(const [kind,building,counter,rate] of [['wood','伐木场','lumber',27],['stone','采石厂','quarries',18]]){
   await discover(page,kind);
   await click('[data-locate=unit-6]');
   await click('[data-order=build]');await wait({buildingSite:1});
   if(kind==='wood')assert.ok(await page.isDisabled('[data-find=stone]'));
   await click('[data-find="'+kind+'"]');
   await wait({selected:6,marching:0,job:'',ap:5});
   await page.waitForSelector('#camp-build');
   assert.ok((await page.innerText('#camp-build')).includes(building));
   const before=Number((await data()).felled);
   await shot(kind+'-before');
   await click('#camp-build');
   await wait({job:'build',buildingSite:0});
   await wait({job:'',[counter]:1,ap:5});
   assert.equal(Number((await data()).felled)-before,2,building+' 应只清理遮挡工地的两棵树');
   assert.equal(await page.innerText('[data-resource="'+kind+'"] em'),'+'+rate+'/分');
   await shot(kind);
   await click('[data-deposit="'+kind+'"].finished');
   assert.ok((await page.innerText('#camp-message')).includes(building));
  }
  assert.equal((await data()).lumber,'1');
  const cleared=Number((await data()).felled);
  // 连接木石两座场，进度抵达树干时才砍树，规划预览不会改变地图。
  await click('[data-order=road]');
  // 伊洛河南北两处场址离得较远，归营后缩远镜头让两地都进入视野。
  await click("#camp-home");
  for(let i=0;i<4;i++)await click("#camp-out");
  // 北侧原路点的树已被采石厂清理，改从南侧林缘穿过，核对铺路额外砍伐的棵数。
  const {generateHomeland}=await import('../源码/homeland-terrain.js');
  const {ground}=generateHomeland('渭水');
  const {x,z,scale}=await page.locator('#homeland').evaluate(el=>{
   const [x,z]=el.dataset.camera.split(',').map(Number);
   return {x,z,scale:parseFloat(el.style.getPropertyValue('--scale'))};
  });
  const px=-4.09,pz=5.48;
  await page.keyboard.down('Shift');
  await page.mouse.click(720+(px-x)*scale,440+((pz-z)*Math.sin(.88)-ground(px,pz)*Math.cos(.88))*scale);
  await page.keyboard.up('Shift');
  await wait({waypoints:1});
  const lumber=page.locator('[data-deposit="wood"].finished');
  await lumber.hover();
  await page.waitForFunction(()=>/已吸附.*伐木 [1-9]\d* 棵/.test(document.querySelector('#camp-road-tip').innerText));
  const expectedTrees=Number((await page.innerText('#camp-road-tip')).match(/伐木 (\d+) 棵/)[1]);
  await wait({paving:1,felled:cleared,roads:0});
  await shot('preview');
  await lumber.click();await wait({job:'road',paving:0});
  await wait({job:'',roads:1,felled:cleared+expectedTrees});
  await page.waitForTimeout(800);await shot('cleared');
  await click('#camp-reset');await click('#camp-reset');
  await wait({quarries:0,lumber:0,roads:0,felled:0,founded:0,units:0});
  assert.deepEqual(errors,[]);
  console.log('通过三种物资、道路预览与撤回、关雾预览不解锁、勘河人探明木石后建场砍树与投产、铺路砍树、重开。');
 }catch(e){
  console.error(e,errors);
  if(await page.locator('#camp-message').count())console.error(await data(),await page.innerText('#camp-message'),await page.innerText('#camp-road-tip'));
  throw e;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
