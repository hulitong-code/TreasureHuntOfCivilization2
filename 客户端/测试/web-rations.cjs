// 桌面 Chrome 只推进页面时钟。正常下令并等到库存耗尽，验证出生与耗粮在同一时间轴上结算。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:880}});
 page.setDefaultTimeout(45000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 const click=selector=>page.locator(selector).click();
 const data=()=>page.locator('#homeland').evaluate(el=>({...el.dataset}));
 const check=async expected=>{
  const current=await data();
  for(const [key,value] of Object.entries(expected))assert.equal(current[key],String(value),key);
 };
 const advance=seconds=>page.evaluate(async milliseconds=>{
  const now=performance.now()+milliseconds;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },seconds*1000);
 const shot=async name=>{
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'rations-'+name+'.png')});
 };
 const grain=page.locator('[data-resource=grain]');
 const rate=async value=>assert.equal(await grain.locator('em').first().innerText(),value+'/分');
 const stock=()=>grain.locator('b').first().innerText();
 const detail=async (production,adults,children,net)=>{
  await grain.hover();
  await page.locator('#camp-grain-detail').waitFor();
  for(const [id,value] of Object.entries({yield:production,adults,children,net})){
   assert.equal(await page.innerText('#camp-grain-'+id),value,id);
  }
 };
 try{
  await page.addInitScript(quality=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality,fps:30})),
   process.env.CAMP_SHOTS?2:0);
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');url.searchParams.set('seed','渭水');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor();
  await advance(1);
  assert.match(await page.innerText('#camp-size'),/240 × 149/);
  assert.equal(await stock(),'80');
  await click('#founder');await click('[data-order=found]');
  // 先消耗约 73 份存粮，剩余粮食够生下第一胎，还能推进一部分第二胎的进度。
  await advance(552);
  await check({founded:1,workers:1,used:10,births:0});
  await rate('-8');
  assert.ok([6,7].includes(Number(await stock())));
  await click('[data-map="6"]');await click('[data-order=house]');
  await click('#camp-home');await advance(.1);
  await page.mouse.click(770,510);
  assert.ok(await page.isEnabled('#camp-construct'),await page.innerText('#camp-message'));
  await click('#camp-construct');
  await advance(42);
  await check({houses:1,children:1,births:1,used:11});
  await click('#camp-census');await click('#camp-family');await advance(.1);
  await rate('-9');
  await detail('+12','-20','-1','-9');
  assert.ok(await page.isHidden('#camp-grain-alert'));
  await shot('child');

  await advance(40);
  await check({births:1,children:1,used:11});
  assert.equal(await stock(),'0');
  assert.match(await page.innerText('#camp-family-next'),/缺粮停育/);
  assert.ok(await page.isVisible('#camp-grain-alert'));
  await shot('shortage');
  // 缺粮后仍照常长大，成年起口粮从每分钟 1 份升至 2 份。
  await advance(80);
  await check({births:1,children:0,used:11,men:6,women:5});
  await rate('-10');
  await detail('+12','-22','0','-10');
  assert.equal(await stock(),'0');
  assert.match(await page.innerText('#camp-family-next'),/缺粮停育/);

  // 一名在村成人转任农耕者后仍吃口粮。开田恢复正结余后，第二胎接着计时。
  await click('#camp-book-close');await click('[data-recruit="5"]');await advance(5);
  await check({deployed:1,used:11,women:4});
  await rate('-10');
  await click('#camp-home');await advance(.1);
  await click('[data-map="5"]');await click('#camp-special');
  await click('#camp-home');
  assert.equal(await page.locator('[data-plot],#water-suggest,#water-confirm').count(),0);
  await page.mouse.click(968,518); // 河畔空地，约 (-0.29, 1)
  await check({waterMode:'field',selected:5,ap:3,fieldQueue:1,fields:0});
  await page.mouse.click(968,518,{button:'right'});
  await check({waterMode:'',selected:5,fieldQueue:1});
  await advance(6);
  await check({fields:1,marching:0,births:1});
  await click('#camp-census');await click('#camp-family');await advance(.1);
  await rate('+2');
  await detail('+24','-22','0','+2');
  assert.ok(await page.isHidden('#camp-grain-alert'));
  const next=await page.innerText('#camp-family-next');
  const remaining=Number(next.match(/(\d+)\s*秒/)?.[1]);
  assert.ok(remaining>4&&remaining<25,next);
  await advance(remaining-1);
  await check({births:1,children:0});
  await advance(1);
  await check({births:2,children:1,used:12});
  await rate('+1');
  await detail('+24','-22','-1','+1');
  await shot('resumed');
  await click('#camp-reset');await click('#camp-reset');await advance(1);
  await check({founded:0,births:0,children:0,used:0});
  assert.equal(await stock(),'80');
  assert.ok(await page.isHidden('#camp-grain-alert'));
  assert.deepEqual(errors,[]);
  console.log('通过成人和孩童耗粮、缺粮停育、缺粮期间成年、开田续育与重开。');
 }catch(error){
  await shot('error');
  if(await grain.count())console.error(await data(),await grain.innerText(),errors);
  else console.error(errors);
  throw error;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
