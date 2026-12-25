'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const {createRequire}=require('node:module');
const {createHash}=require('node:crypto');
const client=path.resolve(__dirname,'../..');
const requireSource=createRequire(path.join(client,'源码/package.json'));
const sharp=requireSource('sharp');
const app=path.join(client,'app');
const output=path.resolve(client,'../发布/wenming2');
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
 for(const folder of ['assets/4k','assets/xia','assets/ground','licenses']){
  fs.mkdirSync(path.join(output,folder),{recursive:true});
 }
 for(const file of glbs){
  const name=path.basename(file);
  const target=path.join(output,'assets/4k',name),src=fs.statSync(file);
  const existing=fs.statSync(target,{throwIfNoEntry:false});
  if(!existing||existing.size!==src.size||Math.abs(src.mtimeMs-existing.mtimeMs)>1){
   fs.copyFileSync(file,target,fs.constants.COPYFILE_FICLONE);
   fs.utimesSync(target,src.atime,src.mtime);
  }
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
 for(const file of ['world.css','figures.js'])copy(file);
 // 网页直接从场景源码打包，不覆盖离线客户端上一次发布的渲染脚本。
 const source=path.join(client,'源码');
 requireSource('esbuild').buildSync({absWorkingDir:source,entryPoints:['scene.js'],bundle:true,minify:true,
   outfile:path.join(output,'scene.js')});
 for(const file of ['web.css','brand.css','brand.js'])copy(file,file,__dirname);
 for(const file of ['river',...['yu','yi','tushan','houyi','mi','ai','zhu'].map(id=>'xia/'+id)]){
  await encode(path.join(app,'assets',file+'.png'),'assets/'+file+'.webp',{quality:file==='river'?92:88});
 }
 for(const file of fs.readdirSync(path.join(app,'assets/ground')).filter(f=>f.endsWith('.jpg'))){
  await encode(path.join(app,'assets/ground',file),'assets/ground/'+file,{quality:90,chromaSubsampling:'4:4:4'});
 }
 fs.mkdirSync(cacheDir,{recursive:true});
 fs.writeFileSync(cachePath,JSON.stringify(images));
 let html=read('index.html')
  .replace('initial-scale=1','initial-scale=1,viewport-fit=cover')
  .replace('<title>利葛特的文明求索2</title>',`<title>利葛特的文明求索2 · 夏代河谷｜三剑客</title>
<meta name="description" content="在渭河渡口探索夏代传说，指挥五支队伍即时行军，近看七位人物与三座聚落。三剑客网页预览版。">
<link rel="icon" href="./icon.png">
<link rel="canonical" href="https://3swordsmen.com/wenming2/">`)
  .replace('<script defer src="scene.js">','<link rel="stylesheet" href="./web.css">\n<link rel="stylesheet" href="./brand.css">\n<script defer src="brand.js"></script>\n<script defer src="scene.js">')
  .replace('<main id="home">','<main id="home"><div class="web-brand"><a href="https://3swordsmen.com/">三剑客</a><span id="delivery">4K 模型 · 0.2.3</span><a id="river-link" href="?view=village">看新村落</a></div>')
  .replace('data-cmd="exit"><span>退出游戏','data-cmd="site"><span>返回官网')
  .replaceAll('0.2.0','0.2.3').replaceAll('夏代预览版', '夏代网页预览版');
 write('client.js',read('client.js').replace("home:'exit'",'home:null')
  .replace("localStorage.getItem('graphics-v1')","localStorage.getItem('wmqs2-graphics')")
  .replace("localStorage.setItem('graphics-v1'", "localStorage.setItem('wmqs2-graphics'")
  .replace("saved.quality : defaults.quality", "saved.quality : (matchMedia('(pointer:coarse)').matches?1:2)")
  .replace('请检查本地文件与显卡驱动','请检查网络与浏览器图形加速'));
 write('roster.css',read('roster.css').replaceAll('river.png','river.webp'));
 write('roster.js',read('roster.js').replace("'.png'","'.webp'"));
 // 字体裁剪仅用于网页。无 fonttools 环境时保留完整字体，保证可离线构建。
 const chars=[html,read('figures.js'),read('roster.js'),read('client.js'),read('world.css'),read('world.js',source),read('mountains.js',source)].join('');
 const glyphs=[...new Set([...chars].filter(c=>c.codePointAt(0)>127))].join('');
 const font=spawnSync(process.env.PYTHON||'python3',['-m','fontTools.subset',path.join(app,'assets/title.ttf'),
   '--output-file='+path.join(output,'assets/title.woff2'),'--flavor=woff2','--text='+glyphs,'--unicodes=U+0020-007E']);
 if(font.status!==0)copy('assets/title.ttf');
 const fontName=font.status===0?'title.woff2':'title.ttf';
 write('style.css',read('style.css').replace('title.ttf',fontName+'?v='+stamp('assets/'+fontName)).replaceAll('river.png','river.webp').replace('@font-face{','@font-face{font-display:swap;'));
 html=html.replace(/(href|src)="(\.\/)?([\w.-]+\.(?:js|css))"/g,(_,attr,prefix,file)=>attr+'="./'+file+'?v='+stamp(file)+'"');
 write('index.html',html);
 console.log('网页已生成',output,glbs.length,'个原版模型',fontName);
}
run().catch(err=>{console.error(err);process.exitCode=1});
