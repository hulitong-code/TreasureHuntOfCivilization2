// 单页时钟按需推进。其余操作通过电脑网页的按钮、滚轮、键盘完成。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');
const {discover}=require('./discover.cjs');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const viewport=process.env.CAMP_SHOTS?{width:1920,height:1080}:{width:1280,height:720};
 const page=await browser.newPage({viewport});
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
  url.searchParams.set('view','play');url.searchParams.set('seed','0PX7P42');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor();await advance(1);
  assert.ok(await panel.isHidden());
  const hub=page.locator('#camp-hub'),range=page.locator('#camp-range');
  await check({radius:0});
  assert.ok(await hub.isHidden()&&await range.isHidden());
  if(process.env.CAMP_SHOTS){await page.waitForTimeout(1800);await advance(.1)}
  await shot('riverbank');
  await click('#founder');await click('[data-order=found]');await advance(2);
  await check({founded:0,population:0,workers:0,radius:0});
  assert.ok(await panel.isHidden()&&await hub.isDisabled());
  await shot('founding');
  await advance(14);
  await check({founded:1,selected:'hub',workers:1,population:10,capacity:12,radius:6});
  await panel.waitFor();await list.waitFor();
  assert.ok(await hub.isEnabled());
  assert.equal(await page.locator('#camp-admit').count(),0);
  assert.doesNotMatch(await panel.innerText(),/招纳住户/);
  assert.match(await page.innerText('#camp-family-next'),/建屋/);
  assert.match(await page.innerText('#town-title'),/苇湾/);
  const box=await panel.boundingBox();
  assert.ok(box.x>=0&&box.x+box.width<viewport.width/2&&box.y>=0&&box.y+box.height<=viewport.height+1,'面板应在左侧完整显示');
  assert.deepEqual(await entries('data-recruit'),['0','1','2','3','4','5','6']);
  assert.deepEqual(await entries('data-town-build'),['house','stone','wood']);
  const building=kind=>list.locator('[data-town-build='+kind+']');
  if(process.env.CAMP_SHOTS){await page.waitForTimeout(2400);await advance(.2)}
  await shot('production');
  // 查看建设圈时拉远镜头，收起时要准确还原中心和缩放，不改变选中对象。
  async function inspectRange(screenshot=false){
   const {camera,selected,housing,buildingSite}=await read();
   const unchanged={selected,housing,buildingSite,radius:6,constructing:0};
   await range.click();await advance(.1);
   const zoom=value=>Number(value.split(',')[2]);
   assert.ok(zoom((await read()).camera)<zoom(camera),'查看完整建设范围应拉远镜头');
   assert.equal(await range.getAttribute('aria-pressed'),'true');
   await check(unchanged);
   if(screenshot)await shot('range');
   await range.click();await advance(.1);
   assert.equal(await range.getAttribute('aria-pressed'),'false');
   await check({camera,...unchanged});
  }
  await inspectRange(true);
  assert.ok(await panel.isVisible());
  for(const mist of [0,1]){
   await click('#camp-mist');await advance(.1);
   for(const kind of ['wood','stone']){
    assert.ok(await building(kind).isDisabled());
    assert.match(await building(kind).innerText(),/探明/);
   }
   await check({mist,ap:5,marching:0,constructing:0});
  }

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
  await discover(page,'wood',advance);await click('#camp-census');
  assert.ok(await building('wood').isEnabled());
  assert.ok(await building('stone').isDisabled());
  await shot('wood-discovered');
  await discover(page,'stone',advance);await click('#camp-census');await tab('production');
  assert.ok(await building('wood').isEnabled()&&await building('stone').isEnabled());
  await click('[data-locate=unit-6]');await click('[data-order=build]');await click('#camp-home');await advance(.1);
  await check({selected:6,buildingSite:1,ap:5});
  await inspectRange();
  await click('#camp-close');await click('#camp-census');
  const built={houses:0,lumber:0,quarries:0,radius:6};
  const buttons=list.locator('button[data-town-build]');
  const confirm=page.locator('#camp-construct');
  async function preview(active,stock){
   await check({selected:'hub',housing:+active,ap:5,marching:0,constructing:0,...built});
   assert.equal(await panel.isHidden(),active);
   assert.equal(await confirm.isVisible(),active);
   assert.deepEqual(await balance(),stock,'选址、改选或取消时不能扣材料');
  }
  // 推荐只放置预览。按钮、鼠标和键盘取消都应回到原聚点，再次进入时不得沿用上次选点。
  for(const cancel of [
   ()=>click('#camp-close'),
   ()=>page.mouse.click(viewport.width/2,viewport.height/2,{button:'right'}),
   ()=>page.keyboard.press('Escape')
  ]){
   const stock=await balance();
   await building('house').click();await preview(true,stock);
   assert.ok(await confirm.isDisabled());
   await click('#camp-suggest');await preview(true,stock);
   assert.ok(await confirm.isEnabled());
   await cancel();await preview(false,stock);
  }
  // 固定种子上两处不同坐标的平地，点中第二处后对照地标中实际工地的坐标。
  const {generateHomeland}=await import('../源码/homeland-terrain.js');
  const {coordinates}=await import('../源码/valley-size.js');
  const land=generateHomeland(url.searchParams.get('seed'));
  const first={x:-1.5,z:3.26},last={x:-6.08,z:.5};
  const pick=async({x,z})=>{
   const {camera,scale}=await page.locator('#homeland').evaluate(el=>({
    camera:el.dataset.camera.split(',').map(Number),scale:parseFloat(el.style.getPropertyValue('--scale'))
   }));
   await page.mouse.click(viewport.width/2+(x-camera[0])*scale,
    viewport.height/2+((z-camera[1])*Math.sin(.88)-land.ground(x,z)*Math.cos(.88))*scale);
  };
  for(const [kind,count,name] of [['house','houses','居民屋'],['wood','lumber','伐木场'],['stone','quarries','采石厂']]){
   const button=list.locator('[data-town-build='+kind+']');
   await check({selected:'hub',workers:1,constructing:0,ap:5,...built});
   assert.ok(await button.isEnabled(),name);
   if(kind==='house'){
    const stock=await balance();
    await button.click();await preview(true,stock);
    assert.ok(await confirm.isDisabled());
    await click('#camp-home');await click('#camp-out');await advance(.1);
    await inspectRange();
    assert.ok(await confirm.isDisabled());
   }
   const [wood,stone]=await balance();
   if(kind==='house'){
    await pick(land.hub);await preview(true,[wood,stone]);
    assert.ok(await confirm.isDisabled(),'不能在主政厅上建居民屋');
    for(const site of [first,last]){
     await pick(site);await preview(true,[wood,stone]);
     assert.ok(await confirm.isEnabled(),'有效地块应允许确认');
    }
    await shot('house-preview');
    await confirm.click();
    await click('[data-list=sites]');
    const position=await page.innerText('[data-locate=house-0] em');
    assert.equal(position,'('+coordinates(land.bounds,last).join('，')+')','工地必须位于最后一次点选的地块');
    await click('[data-list=units]');
   }else{
    await button.click();
   }
   await check({selected:'hub',constructing:1,housing:0,buildingSite:0,ap:2,...built});
   assert.ok(await panel.isVisible()&&await list.isVisible());
   assert.ok(await page.isHidden('#camp-construct')&&await page.isHidden('#camp-build'));
   assert.deepEqual(await balance(),kind==='house'?[wood-20,stone-10]:[wood,stone]);
   assert.equal(await buttons.evaluateAll(nodes=>nodes.filter(n=>n.disabled).length),3);
   assert.match(await panel.innerText(),/施工|在建|营建中|建造中|建屋中|建场中/);
   await shot(kind+'-building');
   await advance(180);
   built[count]=1;built.radius++;
   await check({selected:'hub',constructing:0,workers:1,capacity:17,ap:5,...built});
   assert.equal(await range.locator('b').innerText(),String(built.radius));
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
  await check({founded:0,selected:'',units:0,workers:0,production:'',constructing:0,houses:0,lumber:0,quarries:0,radius:0});
  assert.ok(await panel.isHidden()&&await page.isVisible('#founder'));
  assert.ok(await hub.isHidden()&&await range.isHidden());
  await shot('reset');
  assert.deepEqual(errors,[]);
  console.log('已验证奠基前后、无招纳入口、聚点面板、七种人物、建设范围与镜头还原、建屋选址、取消、改选和工地坐标、探明后建场、扣款、劳作队占用、竣工扩圈增产、详情更新与重开。');
 }catch(e){
  await shot('error');
  if(await panel.count())console.error(await read(),await panel.innerText(),errors);
  throw e;
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
