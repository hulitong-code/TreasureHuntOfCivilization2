// 使用与网页相同的种子和地形投影，按钮和行军都由真实鼠标触发。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const viewport=process.env.CAMP_SHOTS?{width:1920,height:1080}:{width:1280,height:720};
 const page=await browser.newPage({viewport});
 const root=page.locator('#homeland'),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const click=selector=>page.locator(selector).click({timeout:10000});
 const read=()=>root.evaluate(el=>({...el.dataset}));
 const check=async expected=>{
  const s=await read();
  for(const [k,v] of Object.entries(expected))assert.equal(s[k],String(v),k);
 };
 const step=seconds=>page.evaluate(async ms=>{
  const now=performance.now()+ms;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },seconds*1000);
 const shot=async name=>{
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'expansion-'+name+'.png')});
 };
 const locate=id=>click('[data-locate=unit-'+id+']');
 const grain=()=>page.locator('[data-resource=grain] em').innerText();
 try{
  const {generateHomeland}=await import('../源码/homeland-terrain.js');
  const land=generateHomeland('0PX7P42');
  const url=new URL(process.argv[2]||'http://127.0.0.1:49336/');
  url.searchParams.set('view','play');url.searchParams.set('seed',land.seed);
  async function lookSouth(){
   const {width:w,height:h}=viewport;
   await page.mouse.move(w*.48,h*.55);
   await page.mouse.down();await page.mouse.move(w*.48,h*.36,{steps:4});await page.mouse.up();
   await step(.1);
  }
  async function march(x,z){
   const {camera,scale}=await root.evaluate(el=>({
    camera:el.dataset.camera.split(',').map(Number),scale:parseFloat(el.style.getPropertyValue('--scale'))
   }));
   const px=viewport.width/2+(x-camera[0])*scale;
   const py=viewport.height/2+((z-camera[1])*Math.sin(.88)-land.ground(x,z)*Math.cos(.88))*scale;
   assert.equal(await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.id,[px,py]),'camp-map');
   await page.mouse.click(px,py,{button:'right'});
  }
  await page.addInitScript(quality=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality,fps:30})),
   process.env.CAMP_SHOTS?2:0);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor({timeout:90000});await step(1);
  await click('#founder');await click('[data-order=found]');await step(16);
  for(const id of [1,2]){await click('[data-recruit="'+id+'"]');await step(9)}
  await check({units:3,men:4,women:4,travelling:0,used:10,exploring:0});
  const discovery=+(await read()).discovered;
  await locate(1);await click('#camp-auto');await step(.3);
  await check({exploring:1,marching:1});
  await click('#camp-auto');await check({exploring:0,marching:0});
  await click('#camp-auto');
  await locate(2);
  assert.match(await page.innerText('#camp-person'),/开拓者/);
  await click('[data-more=men]');
  await click('[data-less=women]');
  await check({travelling:0,men:4,women:4,exploring:1});
  assert.ok(await page.isDisabled('[data-more=men]')&&await page.isDisabled('[data-less=women]'));
  assert.match(await page.innerText('#camp-migration'),/含开拓者共 5 人落户/);
  await step(.1);await shot('choices');
  await click('#camp-load');
  await check({partyMen:3,partyWomen:1,travelling:4,men:1,women:3,used:10});
  assert.equal(await grain(),'-8/分');
  assert.ok(await page.isDisabled('#camp-outpost'),'离原邑太近不可定居');
  await click('#camp-drop');await check({travelling:0,men:4,women:4,used:10});
  await click('[data-more=women]');await click('#camp-load');
  await check({travelling:5,partyMen:3,partyWomen:2,used:10});
  await locate(6);await check({travelling:5,exploring:1});
  for(let i=0;i<25;i++)await step(2);
  const now=await read();
  assert.ok(+now.discovered>discovery,'自动探路应探明新地标');
  await locate(1);await check({exploring:1});
  await step(.1);await shot('explore');
  await click('#camp-home');await step(.1);
  await march(-3.3,1.08);await check({exploring:0,marching:1});
  await step(120);await check({exploring:0,marching:0});
  await locate(2);await check({partyMen:3,partyWomen:2,travelling:5});
  await click('#camp-home');
  for(let i=0;i<6;i++)await click('#camp-out');
  await lookSouth();
  await march(-.25,8.5);await step(1.85);await check({marching:1,towns:1,travelling:5});
  await click('#camp-focus');await click('#camp-in');await click('#camp-in');await step(.1);
  await shot('travel');
  await step(40);await check({marching:0,travelling:5});
  await click('#camp-focus');await step(.1);
  assert.ok(await page.isEnabled('#camp-outpost'),await page.innerText('#camp-migration'));
  await click('#camp-drop');await step(40);
  await check({marching:0,travelling:5});
  await click('#camp-drop');await check({travelling:0,men:4,women:4});
  await click('#camp-load');
  await click('#camp-recommend');await step(.1);
  assert.equal(await page.innerText('#camp-recommend'),'前往新址');
  await check({marching:0,towns:1,travelling:5});
  await shot('recommend');
  await click('#camp-recommend');await check({marching:1,travelling:5});
  await step(60);await check({marching:0});
  assert.ok(await page.isEnabled('#camp-outpost'),'推荐的新址应适宜定居');
  await click('#camp-drop');await step(60);
  await click('#camp-home');
  for(let i=0;i<6;i++)await click('#camp-out');
  await lookSouth();await march(-.25,8.5);await step(40);
  await click('#camp-focus');for(let i=0;i<5;i++)await click('#camp-in');
  await step(.1);await shot('site');await click('#camp-outpost');
  await check({towns:2,origin:1,men:3,women:3,used:6,travelling:0,units:3,workers:1,ap:2});
  await step(1);
  assert.equal(await grain(),'+4/分','迁出与定居不改变人口，新聚点提供 12 粮');
  assert.equal(await page.locator('[data-map="2"],[data-locate=unit-2]').count(),0,'开拓者定居后移除地图和队伍入口');
  await shot('town');
  await click('#camp-switch');await check({origin:0,men:1,women:2,used:4,travelling:0});
  await click('#camp-switch');await step(4);await click('[data-recruit="1"]');await step(7);
  await check({origin:1,men:2,women:3,used:6,units:4});
  await locate(8);await click('#camp-auto');await step(.5);await check({exploring:1});
  await click('#camp-census');await click('#camp-switch');await step(5);
  await click('[data-recruit="2"]');await step(8);
  await check({origin:0,men:1,women:1,used:4,units:5});
  await locate(2);await check({selected:2,travelling:0,partyMen:0,partyWomen:0});
  assert.equal(await page.locator('[data-map="2"]').count(),1,'再次生产开拓者时不应出现重叠标签');
  await click('#camp-reset');await click('#camp-reset');await step(.3);
  await check({founded:0,towns:0,exploring:0,travelling:0,units:0});
  assert.deepEqual(errors,[]);
  console.log('通过自动探路、停止与手动接管、选择随行男女、返乡归户、野外建邑、开拓者落户与再次生产、人口口粮守恒、分邑生产和重开。');
 }catch(error){
  await shot('error');
  if(await root.count())console.error(await read(),await page.locator('#camp-message').textContent({timeout:800}).catch(()=>''),errors);
  throw error;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
