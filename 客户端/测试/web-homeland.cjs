// 先启动网页版静态服务，运行 node 客户端/测试/web-homeland.cjs [首页 URL]。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function checkBindings(page){
 const open=async()=>{
  await page.locator('#menu [data-cmd=settings]').click();
  await page.locator('#bindings-tab').click();
 };
 const bind=slot=>page.locator('[data-binding="'+slot+'"]');
 await open();
 await bind('select').click();
 await page.keyboard.press('w');
 assert.ok(await page.locator('#binding-recorder').isVisible(),'W 保留用于移动视角');
 await page.locator('#binding-recorder strong').click({button:'right'});
 assert.equal(await bind('march').innerText(),'左键','冲突时自动交换');
 await page.locator('#settings [data-cmd=close]').click();
 await open();
 assert.equal(await bind('select').innerText(),'左键','取消后不保存交换');
 await bind('clear').click();
 await page.keyboard.press('c');
 await page.locator('#settings [type=submit]').click();
 await page.reload({waitUntil:'domcontentloaded'});
 await open();
 assert.equal(await bind('clear').innerText(),'C','刷新后保持新键位');
 await page.locator('#settings [data-cmd=close]').click();
}

async function run(){
 const browser=await chromium.launch({
  executablePath:process.env.CHROME_PATH,
  args:['--enable-unsafe-swiftshader']
 });
 try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const page=await context.newPage();
  page.setDefaultTimeout(90000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:0,fps:60}));
  });
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.delete('view');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await checkBindings(page);
  await page.locator('[data-cmd=play]').click();

  const camp=page.locator('#homeland');
  const founder=camp.locator('#founder');
  const order=kind=>camp.locator('[data-order="'+kind+'"]');
  const plot=camp.locator('[data-plot="1"]');
  const cancel=()=>camp.locator('#camp-map').click({button:'middle',position:{x:240,y:300}});
  const read=()=>camp.evaluate(el=>({...el.dataset}));
  async function waitFor(expected){
   try{
    await page.waitForFunction(expected=>{
     const state=document.querySelector('#homeland')?.dataset;
     return state && Object.entries(expected).every(([key,value])=>state[key]===value);
    },expected);
   }catch(error){
    console.error('预期游戏状态',expected,'实际状态',await read(),'页面错误',errors);
    throw error;
   }
  }
  async function select(){
   if(!await order('survey').isVisible()) await founder.click();
   await order('survey').waitFor();
  }

  await founder.waitFor();
  await waitFor({job:'',ap:'5',fields:'0',trail:'0',drain:'0',moved:'0'});
  await founder.click();
  await order('farm').waitFor();
  assert.ok(await order('move').isDisabled(),'未打通小路时不能转移住户');
  await order('farm').click();
  await plot.waitFor();
  await waitFor({job:'',ap:'5',fields:'0'});
  await page.keyboard.press('c');
  await plot.waitFor({state:'hidden'});
  await order('farm').waitFor({state:'hidden'});

  await select();
  await order('farm').click();
  await plot.click();
  await waitFor({job:'farm'});
  assert.ok(Number((await read()).ap)<5,'点选田地才扣除行动点');
  assert.ok(await order('survey').isDisabled(),'劳作队未归来时不可再派遣');
  await cancel();
  await order('farm').waitFor({state:'hidden'});
  assert.equal((await read()).job,'farm','中键取消选择应保留已发出的任务');

  await camp.locator('[data-cmd=pause]').click();
  const resume=page.locator('#pause [data-cmd=close]');
  await resume.waitFor();
  const frozen=await read();
  assert.equal(frozen.job,'farm');
  // 跨过一次完整的回点周期，确认暂停时行动点和工作都不推进。
  await page.locator('#pause [data-cmd=settings]').click();
  await page.locator('#bindings-tab').click();
  await page.locator('#defaults').click();
  assert.equal(await page.locator('[data-binding=clear]').innerText(),'Esc');
  await page.locator('#settings [type=submit]').click();
  await resume.waitFor();
  await page.waitForTimeout(1300);
  assert.deepEqual(await read(),frozen);
  await resume.click();
  await waitFor({job:'',fields:'1',ap:'5'});

  // 以任务完成且队伍归来为准，避免固定延时受软件渲染帧率影响。
  for(const [kind,result] of [['survey','trail'],['move','moved'],['drain','drain']]){
   await select();
   await order(kind).click();
   await waitFor({job:kind});
   await waitFor({job:'',ap:'5',[result]:'1'});
  }
  await waitFor({fields:'1',trail:'1',moved:'1',drain:'1'});
  await page.keyboard.press('Escape');
  await order('farm').waitFor({state:'hidden'});
  assert.equal(await page.locator('dialog[open]').count(),0,'Esc 收起指令时不应触发暂停');
  assert.deepEqual(errors,[]);
  console.log('通过：正式游戏入口、选地开田、改键、取消与保留命令、暂停恢复、勘察、迁户、疏沟。');
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
