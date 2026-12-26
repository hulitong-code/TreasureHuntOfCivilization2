// 在真正的地图上按住左键改变田界，放开下令。仅加速时钟，不写游戏状态。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const shots=process.env.CAMP_SHOTS;
 const viewport=shots?{width:1920,height:1080}:{width:1280,height:720};
 const page=await browser.newPage({viewport});
 const root=page.locator('#homeland'),errors=[],farmerAssets=[];
 page.on('pageerror',error=>errors.push(error.message));
 page.on('response',r=>{
  const file=new URL(r.url()).pathname.split('/').at(-1);
  if(r.ok()&&['farmer.glb','farmer.webp'].includes(file))farmerAssets.push(file);
 });
 page.on('console',m=>{
  if(/农耕者模型暂不可用|THREE.WebGLProgram|CONTEXT_LOST/.test(m.text()))errors.push(m.text());
 });
 const click=selector=>page.locator(selector).click({timeout:10000});
 const read=()=>root.evaluate(el=>({...el.dataset}));
 async function check(expected){
  const state=await read();
  for(const [k,v] of Object.entries(expected))assert.equal(state[k],String(v),k);
 }
 const advance=seconds=>page.evaluate(async ms=>{
  const now=performance.now()+ms;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
 },seconds*1000);
 async function shot(name){
  if(shots)await page.screenshot({path:resolve(shots,'field-area-'+name+'.png')});
 }
 async function finished(count){
  for(let i=0;i<40&&+(await read()).fields<count;i++)await advance(.5);
  await check({fields:count,localFields:count,capacity:12+4*count});
  assert.equal(await page.innerText('[data-resource=grain] em'),'+'+(12*count-8)+'/分');
 }
 try{
  const {generateHomeland}=await import('../源码/homeland-terrain.js');
  const land=generateHomeland('0PX7P42');
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');url.searchParams.set('seed',land.seed);
  await page.addInitScript(quality=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality,fps:30})),shots?2:0);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor({timeout:90000});await advance(1);
  await click('#founder');await click('[data-order=found]');await advance(16);
  assert.ok(farmerAssets.includes('farmer.glb'),'开局前应备好农耕者的 4K 模型');
  assert.equal(await page.locator('[data-locate=unit-5]').count(),0);
  await click('[data-recruit="5"]');await advance(8);
  await click('[data-locate=unit-5]');await click('#camp-home');
  await advance(.1);
  await check({founded:1,selected:5,waterMode:'',ap:5,fields:0,fieldQueue:0});
  const {camera,scale}=await root.evaluate(el=>({
   camera:el.dataset.camera,scale:parseFloat(el.style.getPropertyValue('--scale'))
  }));
  const [cx,cz]=camera.split(',').map(Number);
  const point=(x,z)=>[
   viewport.width/2+(x-cx)*scale,
   viewport.height/2+((z-cz)*Math.sin(.88)-land.ground(x,z)*Math.cos(.88))*scale
  ];
  const north=point(-.48,.45),south=point(-.48,2.17),river=point(.68,1.31);
  const move=p=>page.mouse.move(...p,{steps:5});
  const down=async p=>{await move(p);await page.mouse.down()};
  const preview=async (p,pattern)=>{
   await move(p);await advance(.1);
   await check({fieldDrag:1,waterMode:'field',camera});
   assert.match(await page.innerText('#water-actions strong'),pattern);
  };

  // 南端起初在雾区内，先让农耕者到河岸探路。退回操作栏松手不派工。
  await page.mouse.click(...point(-1.4,2.2),{button:'right'});await advance(8);
  await check({marching:0,camera});
  await click('#camp-special');
  await down(north);await move(south);
  const panel=await page.locator('#water-actions').boundingBox();
  await move([panel.x+panel.width/2,panel.y+panel.height/2]);await page.mouse.up();await advance(.1);
  await check({waterMode:'field',ap:5,fieldDrag:0,fieldQueue:0,marching:0,camera});

  // 按住不放先选三块，再往河面拖。只有岸上两块有效，松手前不扣费、不行军。
  await down(north);
  await preview(south,/1\s*×\s*3.*可开 3 块.*6 点/);
  await check({ap:5,fields:0,fieldQueue:0,marching:0});await shot('drag');
  await preview(river,/2\s*×\s*2.*可开 2 块.*4 点/);
  assert.match(await page.innerText('#camp-lot-tip'),/跳过 2 块/);
  await check({ap:5,fields:0,fieldQueue:0,marching:0});await shot('mixed');
  await page.mouse.up();
  await check({fieldDrag:0,waterMode:'field',camera,ap:3,fieldQueue:2,marching:1,fields:0});

  // 农耕者仍在路上时单击追加。重选已安排的田地不能重复扣点。
  await page.mouse.click(...south);await advance(.1);
  await check({waterMode:'field',camera,ap:3,fieldQueue:3,fields:0});
  assert.match(await page.innerText('#water-jobs'),/余 3 块/);
  await shot('queue');
  await page.mouse.click(...south);
  await check({ap:3,fieldQueue:3,fields:0});
  await page.mouse.click(...north,{button:'right'});
  await check({fieldDrag:0,waterMode:'',selected:5,camera,fieldQueue:3,marching:1});
  if(shots){
   for(let i=0;i<20&&+(await read()).marching;i++)await advance(.25);
   await advance(.5);await check({marching:0,fieldQueue:3,fields:0});
   await shot('working');
  }
  await finished(1);
  await check({fieldQueue:2});
  assert.equal(await page.innerText('#camp-stop'),'停止开田');
  await page.keyboard.press('KeyX');
  await check({fieldQueue:0,marching:0,fields:1});
  await advance(8);await finished(1);

  // 从南向北反拖，保留已完工的北田。用面板停工后再次下令，同一批田应可重新开垦。
  await click('#camp-special');
  async function resume(){
   await down(south);
   await preview(north,/1\s*×\s*3.*可开 2 块.*4 点/);
   await page.mouse.up();
   await check({waterMode:'field',fieldDrag:0,fieldQueue:2,fields:1,camera});
  }
  await resume();await click('#water-stop');
  await check({fieldQueue:0,marching:0,fields:1});
  await advance(5);
  if(!(await read()).waterMode)await click('#camp-special');
  await resume();
  await finished(3);await check({fieldQueue:0,marching:0,waterMode:'field',camera});
  await page.mouse.click(...north,{button:'right'});
  await check({waterMode:'',selected:5,fields:3});
  await advance(.1);await shot('complete');
  await down(north);await move(south);await page.mouse.up();await advance(.1);
  assert.notEqual((await read()).camera,camera,'退出开田后，左键拖动应恢复平移地图');
  assert.equal(farmerAssets.filter(f=>f==='farmer.glb').length,1);
  assert.ok(farmerAssets.includes('farmer.webp'));
  assert.deepEqual(errors,[]);
  console.log('通过拖选田界、跳过水面、连续追加、重复占地、右键退出、停工保留、反向框选、逐块计产和恢复平移。');
 }catch(error){
  await shot('error');
  if(await root.count())console.error(await read(),await page.locator('#water-actions').textContent({timeout:1000}).catch(()=>''),errors);
  throw error;
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
