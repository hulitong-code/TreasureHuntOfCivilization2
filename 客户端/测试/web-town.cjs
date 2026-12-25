// 单页时钟按需推进。其余操作通过电脑网页的按钮、滚轮、键盘完成。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1280,height:720}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(30000);
 const panel=page.locator('#town-panel'),list=page.locator('#town-list'),details=page.locator('#town-details');
 const click=s=>page.locator(s).click();
 const read=()=>page.locator('#homeland').evaluate(el=>({...el.dataset}));
 const check=async expected=>{
  const state=await read();
  for(const [key,value] of Object.entries(expected))assert.equal(state[key],String(value),key);
 };
 const advance=seconds=>page.evaluate(async ms=>{
  const now=performance.now()+ms;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },seconds*1000);
 const shot=async name=>{
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'town-'+name+'.png')});
 };
 const balance=()=>page.evaluate(()=>['wood','stone'].map(k=>
  Number(document.querySelector('[data-resource='+k+'] b').innerText)));
 const tab=name=>click('[data-town-tab='+name+']');
 const entries=selector=>list.locator('button['+selector+']:visible').evaluateAll((nodes,key)=>
  nodes.map(n=>n.getAttribute(key)).sort(),selector);
 try{
  await page.addInitScript(quality=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality,fps:30})),
   process.env.CAMP_SHOTS?2:0);
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');url.searchParams.set('seed','0DTX3DR');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor();await advance(1);
  assert.ok(await panel.isHidden());
  await click('#founder');await click('[data-order=found]');await advance(16);
  await check({founded:1,selected:'hub',workers:1,population:10,capacity:12});
  await panel.waitFor();await list.waitFor();
  assert.match(await page.innerText('#town-title'),/苇湾/);
  const box=await panel.boundingBox();
  assert.ok(box.x>=0&&box.x+box.width<640&&box.y>=0&&box.y+box.height<=721,'面板应在左侧完整显示');
  assert.deepEqual(await entries('data-recruit'),['0','1','2','3','4','5','6']);
  assert.deepEqual(await entries('data-town-build'),['house','stone','wood']);
  await shot('production');

  // 面板可独立滚动，鼠标停在列表上时不得拖动或缩放地图。
  const camera=(await read()).camera;
  assert.ok(await list.evaluate(el=>el.scrollHeight>el.clientHeight&&el.scrollWidth<=el.clientWidth+1));
  await list.hover();await page.mouse.wheel(0,750);
  await page.waitForFunction(()=>document.querySelector('#town-list').scrollTop>0);
  await advance(.1);await check({camera});
  await shot('scroll');
  for(const [group,key,count] of [['buildings','data-town-build',3],['units','data-recruit',7]]){
   const toggle='[data-town-group='+group+']';
   await click(toggle);assert.equal((await entries(key)).length,0);
   await click(toggle);assert.equal((await entries(key)).length,count);
  }

  await tab('details');await details.waitFor();
  assert.ok(await list.isHidden());
  const initial=await details.innerText();
  await tab('production');await list.waitFor();
  assert.ok(await details.isHidden());
  await click('[data-recruit="1"]');
  await check({production:1});
  await tab('details');await advance(6);
  await check({production:'',population:9,deployed:1,used:10,workers:1,units:2});
  assert.ok(await details.isVisible());
  assert.notEqual(await details.innerText(),initial,'勘河人到任时详情应同步更新');
  assert.match(await page.innerText('#camp-capacity'),/在村\s*9\D+出队\s*1/);
  await shot('details');
  await click('#town-dismiss');
  await check({selected:''});assert.ok(await panel.isHidden());

  // 冻结计时，逐项核对下令当帧的资源和行动点。唯一的劳作队开工后不能接受重复派工。
  await click('#camp-census');await tab('production');
  const built={houses:0,lumber:0,quarries:0};
  const buttons=list.locator('button[data-town-build]');
  for(const [kind,count,name] of [['house','houses','居民屋'],['wood','lumber','伐木场'],['stone','quarries','采石厂']]){
   const button=list.locator('[data-town-build='+kind+']');
   await check({selected:'hub',workers:1,constructing:0,ap:5,...built});
   const [wood,stone]=await balance();
   assert.ok(await button.isEnabled(),name);
   await button.click();
   await check({selected:'hub',constructing:1,housing:0,buildingSite:0,ap:2,...built});
   assert.ok(await panel.isVisible()&&await list.isVisible());
   assert.ok(await page.isHidden('#camp-construct')&&await page.isHidden('#camp-build'));
   assert.deepEqual(await balance(),kind==='house'?[wood-20,stone-10]:[wood,stone]);
   assert.equal(await buttons.evaluateAll(nodes=>nodes.filter(n=>n.disabled).length),3);
   assert.match(await panel.innerText(),/施工|在建|营建中|建造中|建屋中|建场中/);
   await shot(kind+'-building');
   await advance(180);
   built[count]=1;
   await check({selected:'hub',constructing:0,workers:1,capacity:17,ap:5,...built});
   for(const [type,rate] of [['wood',9+18*built.lumber],['stone',6+12*built.quarries]]){
    assert.equal(await page.innerText('[data-town-stat='+type+'] b'),'+'+rate);
    assert.equal(await page.innerText('[data-resource='+type+'] em'),'+'+rate+'/分');
   }
   await tab('details');
   assert.match(await details.innerText(),/人口上限\s*17/);
   assert.equal(await details.locator('section div').filter({hasText:name}).locator('b').innerText(),'1');
   await tab('production');
  }
  await shot('completed');
  await click('#camp-reset');await click('#camp-reset');await advance(1);
  await check({founded:0,selected:'',units:0,workers:0,production:'',constructing:0,houses:0,lumber:0,quarries:0});
  assert.ok(await panel.isHidden()&&await page.isVisible('#founder'));
  assert.deepEqual(errors,[]);
  console.log('已验证聚点面板、滚动与折叠、七种人物、三种建筑一键开工、扣款、劳作队占用、竣工增产、详情更新与重开。');
 }catch(e){
  await shot('error');
  if(await panel.count())console.error(await read(),await panel.innerText(),errors);
  throw e;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
