// 桌面网页版实测。使用独立浏览器上下文和固定种子，只通过游戏界面操作。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const viewport={width:1440,height:880};
  const page=await browser.newPage({viewport});
  page.setDefaultTimeout(60000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:0,fps:30})));
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  const seed='大河向东流';
  const {generateHomeland}=await import('../源码/homeland-terrain.js');
  const land=generateHomeland(seed);
  async function pick(x,z){
   const {camera,scale}=await page.locator('#homeland').evaluate(el=>({
    camera:el.dataset.camera.split(',').map(Number),scale:parseFloat(el.style.getPropertyValue('--scale'))
   }));
   const px=viewport.width/2+(x-camera[0])*scale;
   const py=viewport.height/2+((z-camera[1])*Math.sin(.88)-land.ground(x,z)*Math.cos(.88))*scale;
   await page.mouse.click(px,py);
  }
  url.searchParams.set('view','play');
  url.searchParams.set('seed',seed);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const click=s=>page.locator(s).click();
  const wait=async expected=>{
   try{
    await page.waitForFunction(expected=>{
     const data=document.getElementById('homeland').dataset;
     return Object.entries(expected).every(([key,value])=>data[key]===String(value));
    },expected);
   }catch(error){
    console.error('等待游戏状态',expected,'当前状态',await page.locator('#homeland').evaluate(el=>({...el.dataset})),
     await page.innerText('#camp-message'));
    throw error;
   }
  };

  await wait({seed,founded:0,units:0,towns:0,roads:0});
  const resources=page.locator('#camp-resources [data-resource]');
  assert.deepEqual(await page.locator('#camp-treasury span').evaluateAll(nodes=>nodes.map(n=>n.dataset.value)),
   ['shell','craft','rites','influence']);
  const shell=page.locator('#camp-treasury [data-value=shell]');
  assert.match(await shell.innerText(),/🐚 海贝\s*10 枚/);
  const fame=page.locator('#camp-treasury [data-value=influence]');
  assert.match(await fame.innerText(),/名声\s*0/);
  assert.deepEqual(await resources.evaluateAll(nodes=>nodes.map(n=>n.dataset.resource)),['wood','stone','grain']);
  const boxes=await resources.evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
  assert.ok(boxes.every((b,i)=>b.top<50&&b.top===boxes[0].top&&(!i||b.left>=boxes[i-1].right)));
  await click('#founder');
  await click('[data-order=found]');
  await wait({founded:1,selected:'hub',job:'',towns:1,origin:0,workers:1,units:1,population:10,men:5,women:5});
  assert.ok(await page.isHidden('#founder'));
  assert.ok(await page.isVisible('#camp-yu')&&await page.isDisabled('#camp-yu'));
  assert.ok(await page.isHidden('#camp-switch'));
  assert.match(await fame.innerText(),/名声\s*15/);
  assert.equal(await page.innerText('[data-resource=grain] em'),'-8/分');

  // 第一支劳作队由聚点提供，直接选中人物，点选营地南侧的空地作为道路终点。
  await click('[data-map="6"]');
  await wait({selected:6});
  await click('[data-order=road]');
  assert.match(await page.innerText('#camp-message'),/道路终点/);
  await page.mouse.click(700,630);
  await wait({selected:6,job:'road',roads:0});
  await wait({selected:6,job:'',roads:1});
  await click('#camp-census');
  for(const workers of [2,3]){
   await click('[data-recruit="6"]');
   await wait({production:6,workers:workers-1});
   await wait({production:'',workers,units:workers,used:10,deployed:workers-1,men:6-workers,women:5,population:11-workers});
  }
  assert.equal(await page.locator('.camp-resident.worker').count(),3);
  assert.match(await page.innerText('#camp-workers'),/劳作队 3/);

  await click('[data-recruit="5"]');
  await wait({units:4,production:'',men:3,women:4,population:7});
  await click('[data-map="5"]');
  await wait({selected:5});
  assert.match(await page.innerText('#camp-special'),/开田/);
  await click('#camp-special');
  await wait({waterMode:'field',fields:0});
  assert.equal(await page.locator('#water-confirm,#water-reset').count(),0);
  await pick(-.5,.5);
  await wait({selected:5,waterMode:'field',fieldQueue:0,job:'',marching:0,fields:1,localFields:1,capacity:16,roads:1});
  assert.equal(await page.innerText('[data-resource=grain] em'),'+4/分');
  await click('#camp-close');
  await wait({waterMode:''});

  await click('#camp-census');
  await click('[data-recruit="2"]');
  await wait({units:5,production:'',men:3,women:3,population:6});
  await click('[data-map="2"]');
  await wait({selected:2});
  assert.match(await page.innerText('#camp-special'),/寻访村落/);
  await click('#camp-special');
  await wait({marching:1,towns:1});
  assert.ok(await page.isDisabled('#camp-special'));
  await wait({marching:0,selected:2,towns:1});
  assert.match(await page.innerText('#camp-special'),/设立聚点.*迁出 2 对/);
  await click('#camp-special');
  await wait({origin:1,towns:2,selected:'hub',workers:1,units:5,men:2,women:3,population:5,used:5,capacity:12,localFields:0});
  assert.equal(await page.locator('[data-map="2"],[data-locate=unit-2]').count(),0);
  assert.match(await fame.innerText(),/名声\s*20/);
  assert.match(await shell.innerText(),/🐚 海贝\s*10 枚/);
  assert.match(await page.innerText('[data-resource=grain] small'),/900/);
  assert.equal(await page.innerText('[data-resource=grain] em'),'+16/分');
  const village=await page.innerText('#camp-town-name');
  assert.ok(village&&village!=='苇湾');

  // 分聚点生产勘河人，切换聚点后分别核实男女居民、劳作队和田地。
  await click('[data-recruit="1"]');
  await wait({origin:1,production:1,men:2,women:3});
  const remote={origin:1,workers:1,men:1,women:3,population:4,used:5,capacity:12,localFields:0};
  await wait({...remote,production:'',units:6});
  await click('#camp-switch');
  await wait({origin:0,workers:3,men:1,women:1,population:2,used:5,capacity:16,localFields:1,towns:2,roads:1});
  assert.equal(await page.innerText('#camp-town-name'),'苇湾');
  await click('#camp-switch');
  await wait(remote);
  assert.equal(await page.innerText('#camp-town-name'),village);

  await click('#camp-reset');await click('#camp-reset');
  await wait({founded:0,towns:0,origin:0,workers:0,units:0,population:0,fields:0,roads:0,selected:'',mist:1});
  assert.notEqual(await page.getAttribute('#homeland','data-seed'),seed);
  assert.ok(await page.isVisible('#founder'));
  assert.equal(await page.locator('.camp-resident,[data-map="town-1"]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('通过劳作队铺路与重复生产、农耕者手动开田、开拓者设邑转为平民、分聚点生产、人口切换和重开。');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
