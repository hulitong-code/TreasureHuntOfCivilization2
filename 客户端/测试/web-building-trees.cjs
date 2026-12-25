// 只用桌面版控件勘察、选址、派工。固定游戏时钟以便逐帧检查整地动画。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const seed='15WW9EP',site={x:-10.93,z:-3.15};
 const {generateHomeland}=await import('../源码/homeland-terrain.js');
 const land=generateHomeland(seed);
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:880}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(45000);
 const root=page.locator('#homeland');
 const data=()=>root.evaluate(el=>({...el.dataset}));
 const click=selector=>page.locator(selector).click();
 const wood=async()=>Number(await page.innerText('[data-resource=wood] b'));
 const advance=seconds=>page.evaluate(async ms=>{
  const now=performance.now()+ms;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },seconds*1000);
 async function check(expected){
  const actual=await data();
  for(const [key,value] of Object.entries(expected))assert.equal(actual[key],String(value),key);
 }
 async function project({x,z}){
  const [cx,cz,scale]=await root.evaluate(el=>[
   ...el.dataset.camera.split(',').slice(0,2).map(Number),parseFloat(el.style.getPropertyValue('--scale'))]);
  return {x:720+(x-cx)*scale,y:440+((z-cz)*Math.sin(.88)-land.ground(x,z)*Math.cos(.88))*scale,scale};
 }
 async function shot(name){
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'building-'+name+'.png')});
 }
 // 镜头在确认建屋时自动对准工地。抽检屋脊下方，不让“已伐”的数字掩盖残留的树冠。
 async function checkRoof(){
  const p=await project(site);
  const clip={x:Math.round(p.x-35),y:Math.round(p.y-.32*p.scale-30),width:70,height:60};
  const png=await page.screenshot({clip});
  const thatch=await page.evaluate(async png=>{
   const bytes=Uint8Array.from(atob(png),s=>s.charCodeAt(0));
   const img=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
   const ctx=new OffscreenCanvas(img.width,img.height).getContext('2d');
   ctx.drawImage(img,0,0);
   const pixels=ctx.getImageData(0,0,img.width,img.height).data;
   img.close();
   let warm=0;
   for(let i=0;i<pixels.length;i+=4)if(pixels[i]>pixels[i+1]+10)warm++;
   return warm*4/pixels.length;
  },png.toString('base64'));
  assert.ok(thatch>.55,'屋顶应露出大面积暖色茅草，当前占比 '+thatch);
 }
 try{
  await page.addInitScript(q=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:q,fps:30})),
   process.env.CAMP_SHOTS?2:0);
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');url.searchParams.set('seed',seed);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor();await advance(1);
  await click('#founder');await click('[data-order=found]');await advance(16);
  await check({founded:1,workers:1,houses:0,felled:0,mist:1});
  await click('[data-map="6"]');await click('#camp-home');await click('#camp-out');await advance(.1);
  // 在西侧林地边停下，依靠劳作队的视野解锁树下的屋址。
  const edge=await project({x:-9.8,z:-2.35});
  await page.mouse.click(edge.x,edge.y,{button:'right'});
  await check({marching:1});await advance(30);await check({marching:0,felled:0,ap:5});
  await click('[data-locate=unit-6]');
  for(let i=0;i<4;i++)await click('#camp-in');
  await advance(.1);
  const p=await project(site),initial=await wood();
  await click('[data-order=house]');
  await page.mouse.move(p.x,p.y);await advance(.05);
  assert.match(await page.innerText('#camp-lot-tip'),/将伐 3 棵/);
  await page.mouse.click(p.x,p.y);await advance(.05);
  assert.ok(await page.isEnabled('#camp-construct'));
  await shot('preview');
  await page.mouse.click(p.x,p.y,{button:'right'});
  await check({housing:0,houses:0,felled:0,ap:5});
  assert.equal(await wood(),initial);
  await click('[data-order=house]');await page.mouse.click(p.x,p.y);
  await click('#camp-construct');await page.mouse.move(239,375);await advance(.1);
  await check({job:'house',constructing:1,felled:0,houses:0,capacity:12});
  assert.equal(await wood(),initial-20);
  await shot('before');
  // 施工前不能先清空树木。每棵的倒伏动作持续 0.6 秒，足够同时看到多株斜倒。
  for(let i=0;i<20&&(await data()).felled==='0';i++)await advance(.1);
  await check({felled:1,job:'house'});
  await advance(.32);await shot('falling');
  await advance(.85);await check({felled:3,job:'house',houses:0});
  assert.match(await page.innerText('#camp-message'),/已伐 3 棵/);
  assert.ok(await wood()>=initial-20+3);
  await shot('cleared');
  await advance(7);
  await check({felled:3,job:'',houses:1,capacity:17,constructing:0});
  assert.match(await page.innerText('#camp-message'),/居民屋建成.*伐木 3 棵/);
  await shot('finished');
  await checkRoof();
  await click('[data-list=sites]');await click('[data-locate=house-0]');await advance(1);
  await check({felled:3,houses:1});
  assert.deepEqual(errors,[]);
  console.log('通过林地实勘、居民屋取消选址、抵达后逐棵砍伐、回收木材与完工。');
 }catch(e){
  await shot('error');
  if(await root.count())console.error(await data(),await page.innerText('#camp-message'),errors);
  throw e;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
