// 配合构建后的静态服务。覆盖建聚点、生产、行军、探索、暂停和重开。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1360,height:800}});
  page.setDefaultTimeout(60000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:0,fps:30})));
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');
  url.searchParams.set('seed','大河向东流');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  const click=s=>page.locator(s).click();
  const wait=async expected=>{
   try{
    await page.waitForFunction(expected=>{
     const data=document.getElementById('homeland').dataset;
     return Object.entries(expected).every(([key,v])=>data[key]===String(v));
    },expected);
   }catch(error){
    console.error('预期',expected,'实际',await page.locator('#homeland').evaluate(el=>({...el.dataset})),
     await page.innerText('#camp-message'),errors);
    throw error;
   }
  };
  const actions=()=>page.locator('#camp-orders [data-order]:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.order));
  // 以像素透明度量化揭雾面积，关闭迷雾不应把整张图永久点亮。
  const clearArea=()=>page.locator('#camp-clouds').evaluate(el=>{
   const pixels=el.getContext('2d').getImageData(0,0,el.width,el.height).data;
   let visible=0;
   for(let i=3;i<pixels.length;i+=4)if(pixels[i]<50)visible++;
   return visible/(el.width*el.height);
  });
  await wait({founded:0,mist:1,units:0,job:'',selected:''});
  const initial=await clearArea();
  assert.ok(initial>.04&&initial<.65);
  assert.ok(await page.isHidden('#camp-hub')&&await page.isHidden('#camp-production'));
  await click('[data-locate=chief]');
  assert.deepEqual(await actions(),['found']);
  await click('[data-order=found]');
  await wait({job:'found',founded:0});
  assert.equal(await page.locator('[data-order=farm]').count(),0);
  assert.equal(await page.locator('[data-order]:visible:enabled').count(),0);
  await wait({founded:1,selected:'hub',job:''});
  assert.equal(await page.locator('[data-recruit]:visible').count(),7);
  await click('[data-recruit="0"]');
  await wait({production:0});
  assert.ok(await page.isDisabled('[data-recruit="1"]'));
  await click('#camp-cancel-training');
  await wait({production:'',ap:5,units:1,population:10});
  await click('#camp-close');
  await click('#camp-hub');
  await click('[data-recruit="1"]');
  await wait({production:1});
  await click('#homeland [data-cmd=pause]');
  const bar=page.locator('#camp-hub i');
  const progress=await bar.getAttribute('style');
  await page.waitForTimeout(900);
  assert.equal(await bar.getAttribute('style'),progress);
  await click('#pause [data-cmd=close]');
  await wait({units:2,production:'',population:9,men:4,women:5});
  const before=await clearArea();
  assert.ok(before>initial);
  await click('[data-map="1"]');
  await page.mouse.click(257,483,{button:'right'});
  await wait({selected:1,marching:1});
  await page.keyboard.press('Escape');
  await wait({selected:'',marching:0});
  const after=await clearArea();
  assert.ok(after>before);
  await click('#camp-mist');
  await wait({mist:0});
  await click('#camp-mist');
  await wait({mist:1});
  assert.equal(await clearArea(),after);

  await click('#camp-census');
  await click('[data-recruit="4"]');
  await click('[data-locate=unit-6]');
  assert.deepEqual(await actions(),['canal','build','house','road']);
  await click('[data-locate=unit-1]');
  assert.match(await page.innerText('#camp-task'),/勘察/);
  await click('#camp-task');
  await wait({job:'survey',production:4});
  await wait({units:3,production:'',job:'',trail:1});
  await click('#camp-census');
  await click('[data-cycle="4"]');
  await wait({selected:4});
  await page.mouse.click(722,585,{button:'right'});
  await wait({marching:1});
  await click('#camp-stop');
  await wait({marching:0});
  await click('#camp-return');
  await click('[data-recruit="1"]');
  await wait({units:4,population:7,used:10,deployed:3});
  assert.equal(await page.innerText('[data-cycle="1"]'),'×2');
  await click('[data-cycle="1"]');await wait({selected:1});
  await page.keyboard.press('2');await wait({selected:1001});
  await page.keyboard.press('2');await wait({selected:1});
  await click('#camp-return');await click('[data-recruit="2"]');await wait({units:5,production:''});
  await click('[data-locate=unit-2]');
  assert.match(await page.innerText('#camp-task'),/转移住户/);
  await click('#camp-task');await wait({job:'move'});
  assert.ok(await page.isDisabled('#camp-special'));
  await wait({job:'',moved:1});
  assert.ok(await page.isEnabled('#camp-special'));
  await click('#camp-mist');
  await click('#camp-reset');
  await click('#camp-reset');
  await wait({units:0,founded:0,job:'',production:'',mist:1,selected:'',trail:0});
  assert.ok(await page.isHidden('#camp-hub'));
  await click('#founder');
  assert.deepEqual(await actions(),['found']);
  assert.deepEqual(errors,[]);
  console.log('建聚点、生产取消与恢复、行军、揭雾、劳作队分工、勘河人勘察、开拓者转移住户和重开已通过。');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
