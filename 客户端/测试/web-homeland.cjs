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
  url.searchParams.set('seed','0DTX3DR');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await checkBindings(page);
  await page.locator('#menu [data-cmd=play]').click();
  const leaders=page.locator('#leaders');
  const camp=page.locator('#homeland');
  await leaders.waitFor();
  assert.ok(await camp.isHidden(),'选择领袖前不应进入地图');
  assert.equal(await leaders.locator('[data-leader]').count(),1);
  assert.equal(await leaders.locator('#leader-yu[data-leader]').getAttribute('aria-pressed'),'true');
  await leaders.locator('#leader-confirm').click();
  await page.locator('#leaders[data-phase=loading]').waitFor();
  await camp.locator('#camp-map').waitFor({state:'attached'});
  assert.ok(await leaders.isVisible(),'地图应在领袖加载画面后方准备');
  await leaders.locator('#leader-start').click();
  await leaders.waitFor({state:'hidden'});

  const founder=camp.locator('#founder');
  const order=kind=>camp.locator('[data-order="'+kind+'"]');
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
  const click=selector=>camp.locator(selector).click();
  const unit=id=>click('[data-locate="unit-'+id+'"]');
  async function train(id){
   await click('#camp-census');
   await click('[data-recruit="'+id+'"]');
   await waitFor({production:String(id)});
   await waitFor({production:'',ap:'5'});
   await unit(id);
  }
  await founder.waitFor();
  await waitFor({job:'',ap:'5',fields:'0',trail:'0',canals:'0',moved:'0'});
  await founder.click();
  await order('found').waitFor();
  assert.deepEqual(await camp.locator('[data-order]:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.order)),['found']);
  assert.match(await order('found').innerText(),/建立聚点[\s\S]*3\s*点/);
  await page.keyboard.press('c');
  await waitFor({selected:'',job:'',ap:'5'});
  await order('found').waitFor({state:'hidden'});

  await founder.click();
  await order('found').click();
  await waitFor({job:'found'});
  assert.ok(Number((await read()).ap)<5);
  await cancel();
  await waitFor({selected:'',job:'found'});
  await order('found').waitFor({state:'hidden'});

  await camp.locator('[data-cmd=pause]').click();
  const resume=page.locator('#pause [data-cmd=close]');
  await resume.waitFor();
  const frozen=await read();
  assert.equal(frozen.job,'found');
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
  await waitFor({founded:'1',job:'',workers:'1',population:'10',ap:'5'});
  assert.ok(await founder.isHidden());

  // 悬停和取消不扣行动点。松开鼠标就派工，退出选地后已下达的命令继续执行。
  await train(5);
  await click('#camp-special');
  await waitFor({waterMode:'field',fields:'0',ap:'5'});
  assert.equal(await camp.locator('[data-plot],#water-suggest,#water-confirm,#water-reset').count(),0);
  await page.keyboard.press('Escape');
  await waitFor({waterMode:'',selected:'5',fieldQueue:'0',fields:'0',ap:'5'});
  await click('#camp-special');
  await click('#camp-home');
  await page.mouse.move(972,529); // 河畔空地，约 (-0.3, 1)
  await page.mouse.down();
  await waitFor({waterMode:'field',fieldQueue:'0',fields:'0',ap:'5'});
  await page.mouse.up();
  assert.ok(Number((await read()).ap)<5);
  await waitFor({waterMode:'field',selected:'5',fieldQueue:'1',fields:'0'});
  await page.mouse.click(972,529,{button:'right'});
  await waitFor({waterMode:'',selected:'5',fieldQueue:'1'});
  assert.ok(await camp.locator('#camp-special').isEnabled());
  await cancel();
  await waitFor({selected:'',fields:'1',ap:'5'});

  // 勘察只影响迁居。劳作队、勘河人和开拓者分别接受自己的指令。
  await train(2);
  assert.ok(await camp.locator('#camp-task').isDisabled());
  assert.match(await camp.locator('#camp-task').innerText(),/先勘察/);
  await train(1);
  await click('#camp-task');
  await waitFor({job:'survey'});
  await waitFor({job:'',trail:'1',ap:'5'});
  await unit(2);
  await click('#camp-task');
  await waitFor({job:'move'});
  await waitFor({job:'',moved:'1',ap:'5'});
  await unit(6);
  await order('canal').click();
  await click('#camp-home');
  await page.mouse.click(1068,463); // 河岸取水
  await waitFor({waterMode:'canal',waypoints:'1',ap:'5'});
  await page.mouse.click(902,463); // 田边落点，劳作队直接开工
  await waitFor({job:'canal'});
  await waitFor({job:'',fields:'1',trail:'1',moved:'1',canals:'1',capacity:'20'});
  await page.keyboard.press('Escape');
  await order('canal').waitFor({state:'hidden'});
  assert.equal(await page.locator('dialog[open]').count(),0,'Esc 收起指令时不应触发暂停');
  assert.deepEqual(errors,[]);
  console.log('已验证奠基者单一指令、改键、取消与保留命令、暂停恢复和建成后的开田、勘察、迁居与疏沟。');
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
