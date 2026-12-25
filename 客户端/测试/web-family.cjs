// 仅在本次桌面 Chrome 页面按帧推进 performance.now，所有指令仍通过游戏界面发出。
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
 const data=()=>page.locator('#homeland').evaluate(el=>({...el.dataset}));
 const click=selector=>page.locator(selector).click();
 const shot=async name=>{
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'family-'+name+'.png')});
 };
 const advance=seconds=>page.evaluate(async milliseconds=>{
  const now=performance.now()+milliseconds;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },seconds*1000);
 const check=async expected=>{
  const current=await data();
  for(const [key,value] of Object.entries(expected))assert.equal(current[key],String(value),key);
 };
 const children=page.locator('#camp-children-list [data-child]');
 const family=async (births,ages,men=5,women=5)=>{
  const population=men+women+ages.length;
  await check({births,children:ages.length,men,women,population,used:population,capacity:17});
  const gender=(await page.innerText('#camp-gender')).replace(/\s/g,'');
  assert.ok(gender.includes('男'+men)&&gender.includes('女'+women)&&gender.includes('童'+ages.length),gender);
  const rows=await children.allInnerTexts();
  assert.deepEqual(rows.map(row=>Number(row.match(/(\d+)\s*岁/)?.[1])).sort((a,b)=>b-a),ages);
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
  await check({founded:0,children:0,births:0});
  await click('#founder');await click('[data-order=found]');
  await check({job:'found'});
  await advance(45);
  // 没有落成的居民屋，游戏运行超过一个出生周期也不会新增人口。
  await check({founded:1,workers:1,houses:0,men:5,women:5,population:10,capacity:12,births:0});
  await click('[data-map="6"]');await click('[data-order=house]');
  await click('#camp-home');await advance(.1);
  await page.mouse.click(770,510);
  assert.ok(await page.isEnabled('#camp-construct'));
  await click('#camp-construct');
  await check({job:'house',houses:0});
  await advance(6);
  // 逐半秒找到竣工时刻，随后每次断言都距下一次临界时刻至少半秒。
  for(let i=0;i<20&&(await data()).houses==='0';i++)await advance(.5);
  await check({job:'',houses:1,capacity:17,population:10,births:0});
  await click('#camp-census');await click('#camp-family');
  await page.locator('#camp-roster').waitFor();
  await advance(.1);
  await family(0,[]);
  assert.match(await page.innerText('#camp-roster'),/男孩、女孩各\s*50%/);
  assert.match(await page.innerText('#camp-family-next'),/30\s*秒/);
  await advance(29);await family(0,[]);
  assert.match(await page.innerText('#camp-family-next'),/1\s*秒/);
  await advance(1);await family(1,[0]);
  const first=page.locator('#camp-children-list [data-child="1"]');
  assert.match(await first.innerText(),/男孩[\s\S]*0\s*岁[\s\S]*婴儿/);
  await first.click();await advance(.1);
  await shot('newborn');
  await advance(4);await family(1,[0]);
  await advance(1);await family(1,[1]);

  await click('#homeland [data-cmd=pause]');
  const resume='#pause [data-cmd=close]';
  await page.locator(resume).waitFor();
  await advance(120);
  await check({children:1,births:1,population:11});
  await click(resume);await advance(0);
  await family(1,[1]);

  await advance(24);await family(1,[5]);
  await advance(1);await family(2,[6,0]);
  assert.match(await first.innerText(),/儿童/);
  assert.match(await page.innerText('[data-child="2"]'),/女孩/);
  await shot('child');
  await advance(30);await family(3,[12,6,0]);
  assert.match(await first.innerText(),/少年/);
  await advance(29);await family(3,[17,11,5]);
  await shot('growing');
  // 渭水种子的前两名孩子依次为男、女。成年和下一胎恰好同时发生。
  await advance(1);await family(4,[12,6,0],6,5);
  assert.equal(await first.count(),0);
  await advance(30);await family(5,[12,6,0],6,6);
  await shot('adults');
  await advance(60);await check({births:7,children:3,population:17,used:17});
  assert.match(await page.innerText('#camp-family-next'),/人口已满/);
  await advance(120);await family(7,[],10,7);
  await shot('full');
  await click('#camp-reset');await click('#camp-reset');
  await advance(1);
  await check({founded:0,houses:0,units:0,children:0,births:0,population:0,used:0,capacity:0});
  assert.ok(await page.isHidden('#camp-roster'));
  assert.deepEqual(errors,[]);
  console.log('通过居民屋竣工、出生间隔、年龄和性别、暂停恢复、18 岁成年、满员停育与重开。');
 }catch(e){
  await shot('error');
  if(await page.locator('#homeland').count())console.error(await data(),await children.allInnerTexts(),errors);
  throw e;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
