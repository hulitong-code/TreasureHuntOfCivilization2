'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {buildModel}=require('./bake.cjs');
const {createRequire}=require('node:module');
const {createHash}=require('node:crypto');
const client=path.resolve(__dirname,'../..');
const requireSource=createRequire(path.join(client,'源码/package.json'));
const sharp=requireSource('sharp');
const app=path.join(client,'app');
const output=process.env.WMQS_WEB_OUTPUT?path.resolve(process.env.WMQS_WEB_OUTPUT):path.resolve(client,'../发布/wenming2');
const read=(file,folder=app)=>fs.readFileSync(path.join(folder,file),'utf8');
const write=(file,text)=>fs.writeFileSync(path.join(output,file),text);
const copy=(file,to=file,source=app)=>fs.copyFileSync(path.join(source,file),path.join(output,to));
const stamp=filename=>createHash('sha256').update(fs.readFileSync(path.join(output,filename))).digest('hex').slice(0,12);
// 缓存记录放在站点外。上次输出被清理或修改时，重新生成对应图片。
const cacheDir=path.resolve(output,'../Web构建缓存');
const cachePath=path.join(cacheDir,'网页贴图.json');
let previous={};
try{previous=JSON.parse(fs.readFileSync(cachePath,'utf8'))||{}}catch{}
const images={};
async function encode(input,file,options){
 const source=fs.readFileSync(input),target=path.join(output,file);
 const key=createHash('sha256').update(source).update(JSON.stringify([sharp.versions,options])).digest('hex');
 const record=previous[file];
 if(record?.key===key&&fs.existsSync(target)&&record.stamp===stamp(file)){
  images[file]=record;return;
 }
 await sharp(source).toFormat(path.extname(file).slice(1),options).toFile(target);
 images[file]={key,stamp:stamp(file)};
}
async function run(){
 const glbs=require('./models.cjs').models();
 for(const folder of ['assets/4k','assets/xia','assets/ground','assets/portraits','licenses']){
  fs.mkdirSync(path.join(output,folder),{recursive:true});
 }
 for(const file of glbs){
  const name=path.basename(file);
  buildModel(file,path.join(output,'assets/4k',name));
  // 仅清理旧构建在 assets 根目录生成的同名轻量文件。
  fs.rmSync(path.join(output,'assets',name),{force:true});
 }
 for(const name of ['MaShanZheng-OFL.txt','Three.txt','PolyHaven.txt'])copy('licenses/'+name);
 fs.appendFileSync(path.join(output,'licenses/PolyHaven.txt'),'\nCliff Side  https://polyhaven.com/a/cliff_side  (CC0)\n');
 for(const kind of ['diff','nor_gl']){
  const file='cliff_side_'+kind+'_2k.jpg';
  await encode(path.join(__dirname,'ground',file),'assets/ground/'+file,{quality:89,chromaSubsampling:'4:4:4'});
 }
 copy('icon.png');
 for(const id of ['guard','scout','settler','trader','artisan','farmer','workers']){
  copy('portraits/'+id+'.webp','assets/portraits/'+id+'.webp',__dirname);
 }
 for(const file of ['world.css','figures.js'])copy(file);
 // 网页直接从场景源码打包，不覆盖离线客户端上一次发布的渲染脚本。
 const source=path.join(client,'源码');
 // 只收录正式游戏的资源。图鉴人物和行军观景专用的模型仍在各自页面加载。
 const separate=new Set(['Dayu_Leisi','ai','houyi','mi','tushan','yi','zhu','gaoan','shitan','weiwan',
  'kiln','granary','watchhut','weavery','millet','pine','oak','willow','canoe','cliff','landing','cottage','tower','bank','reed']);
 const models={};
 for(const file of glbs){
  const name=path.basename(file);
  if(!separate.has(path.basename(name,'.glb')))models[name]=stamp('assets/4k/'+name);
 }
 requireSource('esbuild').buildSync({absWorkingDir:source,define:{__HOMELAND_MODELS__:JSON.stringify(models)},
   stdin:{resolveDir:source,contents:"import './scene.js'; import './homeland.js'; import './leader-stage.js';"},bundle:true,minify:true,
   outfile:path.join(output,'scene.js')});
 for(const file of ['web.css','brand.css','brand.js','leaders.css','leaders.js'])copy(file,file,__dirname);
 fs.appendFileSync(path.join(output,'web.css'),'\n'+read('homeland.css',__dirname)+'\n'+read('town.css',__dirname)+'\n'+read('bindings.css',__dirname));
 const sounds={};
 fs.mkdirSync(path.join(output,'assets/xia-sound'),{recursive:true});
 for(const id of ['river','forest','rapids','field','hearth','paddle','dock','leaves',
                  'branch','stake','wade','grain','lid','tally','chime','click']){
  const file='assets/xia-sound/'+id+'.mp3';
  copy(file,file,__dirname);
  sounds[id]='./'+file+'?v='+stamp(file);
 }
 for(const file of ['bindings.js','xia-sound.js','menu-music.js']){
  const script=read(file,__dirname).replace('/*SOUND_FILES*/{}',JSON.stringify(sounds));
  fs.appendFileSync(path.join(output,'brand.js'),'\n'+script);
 }
 const music='assets/shanhe-qianqiu.mp3';
 copy(music,music,__dirname);
 fs.mkdirSync(path.join(output,'assets/xia-music'),{recursive:true});
 const xiaTracks=['01','02','03','04','05'].map(id=>{
  const file='assets/xia-music/'+id+'.mp3';
  copy(file,file,__dirname);
  return './'+file+'?v='+stamp(file);
 });
 const leaders=read('leaders.html',__dirname).trim().replace(/\.\/(assets\/dayu-[\w.-]+)/g,(_,file)=>{
  if(file.endsWith('.glb'))buildModel(path.join(__dirname,file),path.join(output,file));
  else copy(file,file,__dirname);
  return './'+file+'?v='+stamp(file);
 });
 for(const file of ['river',...['yu','yi','tushan','houyi','mi','ai','zhu'].map(id=>'xia/'+id)]){
  await encode(path.join(app,'assets',file+'.png'),'assets/'+file+'.webp',{quality:file==='river'?92:88});
 }
 for(const file of fs.readdirSync(path.join(app,'assets/ground')).filter(f=>f.endsWith('.jpg'))){
  await encode(path.join(app,'assets/ground',file),'assets/ground/'+file,{quality:90,chromaSubsampling:'4:4:4'});
 }
 fs.mkdirSync(cacheDir,{recursive:true});
 fs.writeFileSync(cachePath,JSON.stringify(images));
 let html=read('index.html')
  .replace("object-src 'none'", "media-src 'self'; object-src 'none'")
  .replace('<body>',`<body>\n<audio id="menu-music" loop preload="none" src="./${music}?v=${stamp(music)}"></audio>\n<audio id="xia-music" preload="none" data-tracks="${xiaTracks.join('|')}"></audio>`)
  .replace('<div class="keys">','<button type="button" id="music-toggle" aria-label="播放《山河千秋》">山河千秋</button><div class="keys">')
  .replace('initial-scale=1','initial-scale=1,viewport-fit=cover')
  .replace('<title>利葛特的文明求索2</title>',`<title>利葛特的文明求索2 · 夏代伊洛河谷｜三剑客</title>
<meta name="description" content="在伊洛河谷建立苇湾聚点，生产人物，探索迷雾，派遣劳作队筑路、采石、伐木、营建居民屋。">
<link rel="icon" href="./icon.png">
<link rel="canonical" href="https://3swordsmen.com/wenming2/">`)
  .replace('<script defer src="scene.js">','<link rel="stylesheet" href="./web.css">\n<link rel="stylesheet" href="./brand.css">\n<script defer src="brand.js"></script>\n<script defer src="scene.js">')
  .replace('<main id="home">','<main id="home"><div class="web-brand"><a href="https://3swordsmen.com/">三剑客</a><span id="delivery">4K 模型 · 0.2.23</span><a id="atlas-link" href="?view=atlas">伊洛河谷舆图</a><a id="river-link" href="?view=village">看村落</a></div>')
  .replace('<button data-cmd="world" class="selected">','<button data-cmd="play" class="selected"><span>正式游戏</span><em>伊洛河谷</em></button>\n   <button data-cmd="world">')
  .replace('</head>', '<link rel="stylesheet" href="./leaders.css">\n<script defer src="./leaders.js"></script>\n</head>')
  .replace('<main id="world"', leaders+'\n<main id="homeland" hidden aria-label="正式游戏 · 河畔奠基"></main>\n<main id="world"')
  .replace('行军暂停','游戏暂停').replace('继续行军','继续游戏')
  .replaceAll('画面设置','游戏设置')
  .replace('本版可在随机河谷调动队伍','建成苇湾后，劳作队负责疏沟、建场、建屋和铺路。派勘河人自动探路，农耕者沿河渠开田，开拓者携民定居。还可在随机河谷调动队伍')
  .replace('战役尚未开放。','后续时代尚未开放。')
  .replace('data-cmd="exit"><span>退出游戏','data-cmd="site"><span>返回官网')
  .replaceAll('0.2.0','0.2.23').replaceAll('夏代预览版', '夏代网页版');
 write('client.js',read('client.js').replace("home:'exit'",'home:null')
  .replace("'gallery', 'world']", "'gallery', 'world', 'homeland', 'leaders']")
  .replace('function display(page) {', "function display(page) {\n    if (current === 'leaders' && page !== 'leaders') window.closeLeaders(page === 'homeland');")
  .replace('if (dialog.open) dialog.close();\n    syncPause();', "if (dialog.open) dialog.close();\n    if (current === 'homeland' && page === 'leaders') suspended = false; else syncPause();")
  .replace("current === 'world' && !!modal()", "(current === 'world' || current === 'homeland') && !!modal()")
  .replace('window.suspendWorld?.(suspended);', "if (current === 'homeland') window.suspendHomeland(suspended); else window.suspendWorld?.(suspended);")
  .replace('window.leaveWorld?.();', "window.leaveWorld?.();\n    if (current === 'homeland' && page !== 'homeland' && page !== 'leaders') window.leaveHomeland();")
  .replace('window.applyWorldSettings?.(config());', 'window.applyWorldSettings?.(config());\n    window.applyHomelandSettings(config());')
  .replace('  function command(cmd, id)', `  window.playHomeland = (source = 'direct') => {
    display('leaders');
    window.openLeaders();
    window.loadLeader(config(), source);
  };
  function command(cmd, id)`)
  .replace("case 'world':", `case 'play': display('leaders'); window.openLeaders(); break;
      case 'confirm-leader': window.loadLeader(config()); break;
      case 'leader-back': {
        const target = window.backToLeaders();
        if (target === 'paused') {
          display('homeland');
          showDialog('pause');
        } else if (target !== 'choose') command('home');
        break;
      }
      case 'start-leader':
        if (current === 'leaders' && window.leaderReady()) {
          display('homeland');
          window.suspendHomeland(false);
        }
        break;
      case 'world':`)
  .replace("if (current === 'world') showDialog('pause')", "if (current === 'world' || current === 'homeland') showDialog('pause')")
  .replace("world:'pause'", "world:'pause', homeland:'pause', leaders:'leader-back'")
  .replace('画面设置已应用','游戏设置已应用')
  .replace("localStorage.getItem('graphics-v1')","localStorage.getItem('wmqs2-graphics')")
  .replace("localStorage.setItem('graphics-v1'", "localStorage.setItem('wmqs2-graphics'")
  .replace("saved.quality : defaults.quality", "saved.quality : 3")
  .replace('请检查本地文件与显卡驱动','请检查网络与浏览器图形加速'));
 write('roster.css',read('roster.css').replaceAll('river.png','river.webp'));
 write('roster.js',read('roster.js').replace("'.png'","'.webp'"));
 // 字体裁剪仅用于网页。无 fonttools 环境时保留完整字体，保证可离线构建。
 const chars=[html,read('figures.js'),read('roster.js'),read('client.js'),read('world.css'),read('world.js',source),read('mountains.js',source),
   ...fs.readdirSync(source).filter(file=>/^homeland.*\.js$/.test(file)).map(file=>read(file,source))].join('');
 const glyphs=[...new Set([...chars].filter(c=>c.codePointAt(0)>127))].join('');
 const font=spawnSync(process.env.PYTHON||'python3',['-m','fontTools.subset',path.join(app,'assets/title.ttf'),
   '--output-file='+path.join(output,'assets/title.woff2'),'--flavor=woff2','--text='+glyphs,'--unicodes=U+0020-007E']);
 if(font.status!==0)copy('assets/title.ttf');
 const fontName=font.status===0?'title.woff2':'title.ttf';
 write('style.css',read('style.css').replace('title.ttf',fontName+'?v='+stamp('assets/'+fontName)).replaceAll('river.png','river.webp').replace('@font-face{','@font-face{font-display:swap;'));
 html=html.replace(/(href|src)="(\.\/)?([\w.-]+\.(?:js|css))"/g,(_,attr,prefix,file)=>attr+'="./'+file+'?v='+stamp(file)+'"');
 write('index.html',html);
 console.log('网页已生成',output,glbs.length,'个模型已烘焙',fontName);
}
run().catch(err=>{console.error(err);process.exitCode=1});
