// CAMP_SHOTS=/tmp/industry node web-industry-close.cjs http://127.0.0.1:49340/
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');
const {discover}=require('./discover.cjs');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1500,height:940}});
 const errors=[],models=new Set(),folder=process.env.CAMP_SHOTS;
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(/Shader Error|GL_INVALID|模型载入失败|CONTEXT_LOST/.test(m.text()))errors.push(m.text())});
 page.on('response',response=>{
  if(response.ok())models.add(new URL(response.url()).pathname.split('/').at(-1));
 });
 const click=s=>page.locator(s).click();
 const root=page.locator('#homeland');
 const tick=seconds=>page.evaluate(async ms=>{
  const now=performance.now()+ms;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },seconds*1000);
 async function inspect(name,...parts){
  for(let i=0;i<100&&!parts.every(id=>models.has(id+'.glb'))&&!errors.length;i++)await page.waitForTimeout(300);
  assert.deepEqual(errors,[]);
  for(const id of parts)assert.ok(models.has(id+'.glb'),id+' 近景模型应成功下载');
  await page.waitForTimeout(900);await tick(.1);
  if(folder)await page.screenshot({path:resolve(folder,'industry-'+name+'.png')});
 }
 try{
  const url=new URL(process.argv[2]||'http://127.0.0.1:49340/');
  url.searchParams.set('view','play');url.searchParams.set('seed',process.env.CAMP_SEED||'1DFNIHI');
  await page.addInitScript(quality=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality,fps:30})),folder?2:0);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor({timeout:90000});
  await tick(1);await click('#founder');await click('[data-order=found]');await tick(16);
  await click('[data-recruit="1"]');await tick(10);
  for(const [kind,name,pile,...parts] of [['stone','采石厂','quarrystone','rockcamp','ashlar','stonehoist'],
   ['wood','伐木场','logpile','logcamp','splitstump']]){
   await discover(page,kind,tick);
   await click('[data-locate=unit-6]');await click('[data-order=build]');await click('[data-find='+kind+']');
   for(let i=0;i<3;i++)await click('#camp-in');
   await tick(.2);
   const label=page.locator('[data-deposit='+kind+']:visible').first();
   assert.doesNotMatch(await label.innerText(),/未探明/);
   await inspect(kind+'-before',pile);
   for(const id of parts)assert.ok(models.has(id+'.glb'),id+' 已预载');
   assert.equal(await label.evaluate(el=>el.classList.contains('finished')),false,'预载模型时不能提前建成工场');
   await click('#camp-build');await tick(36);
   const finished=page.locator('[data-deposit='+kind+'].finished');
   await finished.waitFor();
   for(let i=0;i<2;i++){
    await click('#camp-mist');await tick(.1);
    assert.match(await finished.innerText(),new RegExp(name+' \\+\\d+'));
   }
   await inspect(kind+'-done',...parts);
   console.log(kind,await finished.innerText(),await root.getAttribute('data-camera'));
  }
  assert.deepEqual(errors,[]);
 }catch(error){
  console.error(error,errors);
  console.error(await page.evaluate(()=>[document.querySelector('#homeland')?.dataset,
   document.querySelector('#camp-message')?.textContent]).catch(()=>null));
  if(folder)await page.screenshot({path:resolve(folder,'industry-error.png'),timeout:5000}).catch(()=>{});
  throw error;
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
