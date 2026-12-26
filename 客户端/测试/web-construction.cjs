// 只改变时钟，走真实的奠基、施工、转交聚点流程，检查默认画质与材质下载。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:860}});
  const errors=[],models=new Set(),shots=process.env.CAMP_SHOTS;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{
   if(/Shader Error|GL_INVALID|未载入|模型载入失败|CONTEXT_LOST/.test(m.text()))errors.push(m.text());
  });
  page.on('response',response=>{
   if(response.ok())models.add(new URL(response.url()).pathname.split('/').at(-1));
  });
  async function waitForModels(names){
   for(let i=0;i<120&&!names.every(n=>models.has(n+'.glb'))&&!errors.length;i++)await page.waitForTimeout(500);
   assert.deepEqual(errors,[]);
   for(const name of names)assert.ok(models.has(name+'.glb'),name);
   await page.waitForTimeout(1200);
  }
  const read=()=>page.locator('#homeland').evaluate(el=>({...el.dataset}));
  const tick=seconds=>page.evaluate(async ms=>{
   const now=performance.now()+ms;
   Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  },seconds*1000);
  const shot=async name=>{if(shots)await page.screenshot({path:resolve(shots,'construction-'+name+'.png')})};
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');url.searchParams.set('seed',process.env.CAMP_SEED||'12HZABG');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor({timeout:90000});
  await waitForModels(['hallframe','logboat']);
  assert.equal((await read()).foundation,'0');
  assert.ok(models.has('council.glb'),'加载时已缓存主政厅');
  assert.ok(await page.isHidden('#camp-hub'));
  await tick(1);await shot('start');
  await page.click('#founder');await page.click('[data-order=found]');
  for(const stage of [10,34,62,88]){
   for(let i=0;i<22&&+(await read()).foundation<stage;i++)await tick(.15);
   const {foundation,founded}=await read();
   console.log('营建进度',foundation);
   assert.ok(+foundation>=stage&&+foundation<stage+7);
   assert.equal(founded,'0');assert.ok(await page.isDisabled('#camp-hub'));
   await shot(stage);
  }
  await tick(8);
  assert.equal((await read()).founded,'1');
  await waitForModels(['reedhouse','lodge','council','farmstead']);
  await tick(.1);await shot('done');
  assert.deepEqual(errors,[]);
  console.log('施工阶段和完工模型验证通过');
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
