// 检查三种近景植物的网页模型实际传输和着色器渲染，缩放往返后再检查降级和报错。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');
const {meadow}=require('../打包/Web/models.cjs');

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1512,height:820}});
 const errors=[],loaded=new Set();
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{
  if(/地貌模型载入失败|THREE.WebGLProgram|shader error|INVALID_OPERATION|CONTEXT_LOST/i.test(m.text()))errors.push(m.text().slice(0,260));
 });
 page.on('response',r=>{
  const asset=new URL(r.url()).pathname.split('/').at(-1);
  if(asset.endsWith('.glb')&&r.ok())loaded.add(asset.slice(0,-4));
 });
 const click=s=>page.locator(s).click();
 const shot=async name=>{
  if(process.env.CAMP_SHOTS)await page.screenshot({path:resolve(process.env.CAMP_SHOTS,'meadow-'+name+'.png')});
 };
 try{
  await page.addInitScript(()=>localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:2,fps:30})));
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.set('view','play');url.searchParams.set('seed','0PX7P42');
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await page.locator('#founder').waitFor();
  await click('#camp-mist');
  for(let i=0;i<120&&meadow.some(k=>!loaded.has(k));i++)await page.waitForTimeout(500);
  assert.deepEqual(meadow.filter(k=>!loaded.has(k)),[],'有草木模型未下载');
  await page.waitForLoadState('networkidle');await page.waitForTimeout(1000);
  await shot('camp');
  await page.mouse.move(340,412);await page.mouse.down();await page.mouse.move(858,448,{steps:8});await page.mouse.up();
  await click('#camp-in');await click('#camp-in');await page.waitForTimeout(1000);await shot('detail');
  await click('#camp-home');
  for(let i=0;i<4;i++)await click('#camp-out');
  await page.waitForTimeout(1200);await shot('plain');
  await click('#camp-home');await page.waitForTimeout(500);
  assert.deepEqual(errors,[]);
  console.log('三种近景植物已在网页加载，河岸、平原和缩放往返无模型或着色器报错。');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
