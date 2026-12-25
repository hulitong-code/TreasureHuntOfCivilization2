// 先构建网页版并启动静态服务，再运行 node 客户端/测试/web-xia-sound.cjs [首页 URL]。
const {createRequire}=require('node:module');
const {resolve}=require('node:path');
const {chromium}=createRequire(resolve(__dirname,'../源码/package.json'))('playwright');
const assert=require('node:assert/strict');

// 跟踪浏览器实际解码、开始及结束的声音，保持网络请求与播放链路不变。
function traceSound(){
 const names=new WeakMap();
 const arrayBuffer=Response.prototype.arrayBuffer;
 Response.prototype.arrayBuffer=async function(...args){
  const bytes=await arrayBuffer.apply(this,args);
  const id=this.url.match(/xia-sound\/(\w+)\.mp3/);
  if(id)names.set(bytes,id[1]);
  return bytes;
 };
 const decode=BaseAudioContext.prototype.decodeAudioData;
 BaseAudioContext.prototype.decodeAudioData=async function(bytes,...args){
  const data=await decode.call(this,bytes,...args);
  if(names.has(bytes))names.set(data,names.get(bytes));
  return data;
 };
 const start=AudioBufferSourceNode.prototype.start;
 window.heard=[];
 AudioBufferSourceNode.prototype.start=function(...args){
  start.apply(this,args);
  if(!names.has(this.buffer))return;
  const item={id:names.get(this.buffer),loop:this.loop,duration:this.buffer.duration,ended:false};
  window.heard.push(item);
  this.addEventListener('ended',()=>item.ended=true);
 };
 localStorage.setItem('wmqs2-graphics',JSON.stringify({quality:0,fps:60}));
}

async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,
  args:['--enable-unsafe-swiftshader','--autoplay-policy=document-user-activation-required','--mute-audio']});
 const page=await browser.newPage({viewport:{width:1366,height:768}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(90000);
 const click=s=>page.locator(s).click();
 const settings=async()=>{
  await click('#menu [data-cmd=settings]');
  await click('#sound-tab');
 };
 const heard=id=>page.waitForFunction(id=>heard.some(s=>s.id===id),id,{timeout:15000});
 const quiet=()=>page.waitForFunction(()=>heard.every(s=>s.ended||s.id==='click'),null,{timeout:5000});
 const fill=(key,n)=>page.locator('#'+key+'-volume').fill(String(n));
 const read=()=>page.evaluate(()=>heard.map(s=>s.id));
 const levels=()=>page.locator('#sound-panel input').evaluateAll(nodes=>nodes.map(n=>n.valueAsNumber));
 try{
  const url=new URL(process.argv[2]||'http://127.0.0.1:8080/');
  url.searchParams.delete('view');
  url.searchParams.set('seed','0DTX3DR');
  await page.addInitScript(traceSound);
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  await settings();
  await heard('click');
  assert.deepEqual(await levels(),[40,40,35,60,35]);
  await fill('ambience',45);
  await heard('river');
  await fill('effects',51);
  await heard('tally');
  await fill('click',0);
  await click('#settings [type=submit]');
  await quiet();
  await page.reload({waitUntil:'domcontentloaded'});
  await settings();
  assert.deepEqual(await levels(),[40,40,45,51,0]);
  assert.deepEqual(await read(),[]);
  await click('#defaults');
  assert.deepEqual(await levels(),[40,40,35,60,35]);
  await click('#settings [data-cmd=close]');
  await settings();
  assert.deepEqual(await levels(),[40,40,45,51,0]);
  await click('#defaults');
  await click('#settings [type=submit]');
  await click('#menu [data-cmd=play]');
  await click('#leader-confirm');
  await page.locator('#leader-start:enabled').waitFor();
  assert.ok((await read()).every(id=>id==='click'),'领袖加载期间应保持地图静音');
  await click('#leader-start');
  await page.waitForFunction(()=>heard.some(s=>s.loop&&!s.ended));
  await click('#founder');
  await click('#homeland [data-order=found]');
  await heard('stake');
  await heard('chime');
  await heard('hearth');
  await click('#homeland [data-cmd=pause]');
  await click('#pause [data-cmd=settings]');
  await click('#sound-tab');
  await fill('ambience',0);
  await fill('effects',0);
  await quiet();
  assert.ok(await page.locator('#xia-music').evaluate(a=>!a.paused),'静音环境和动作不应暂停音乐');
  await click('#settings [data-cmd=close]');
  await page.waitForFunction(()=>heard.some(s=>s.loop&&!s.ended));
  await click('#pause [data-cmd=home]');
  await quiet();
  console.log('正式游戏',await read());
  await page.evaluate(()=>heard.length=0);
  await click('#menu [data-cmd=world]');
  await click('#look');
  for(const [i,[area,cue]] of [
   ['river','dock'],['field','grain'],['hearth','stake'],['rapids','wade'],
   ['field'],['river','paddle'],['forest','branch']
  ].entries()){
   if(i)await click('#nextSpot');
   await page.waitForFunction(id=>heard.filter(s=>s.loop&&!s.ended).at(-1)?.id===id,area,{timeout:15000});
   if(cue)await heard(cue);
  }
  assert.ok(await page.evaluate(()=>heard.filter(s=>s.loop).every(s=>Math.abs(s.duration-24)<.001)));
  await click('#returnOrders');
  await click('#world [data-cmd=pause]');
  await click('#pause [data-cmd=home]');
  await quiet();
  console.log('河谷行军',await read());
  assert.deepEqual(errors,[]);
 }catch(e){
  console.error('已播放',await read(),'错误',errors,await page.locator('#spot').allTextContents());
  throw e;
 }finally{await browser.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1});
