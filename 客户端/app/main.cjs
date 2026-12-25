const {app, BrowserWindow, Menu, ipcMain, session, screen} = require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');
const models=new Set([
 'Dayu.glb','Dayu_Leisi.glb','houyi.glb','mi.glb','zhu.glb','ai.glb','tushan.glb','yi.glb',
 'weiwan.glb','gaoan.glb','shitan.glb',
 'cliff.glb','bank.glb','oak.glb','pine.glb','reed.glb','millet.glb','canoe.glb','landing.glb','outcrop.glb','willow.glb',
 'cottage.glb','granary.glb','kiln.glb','tower.glb'
]);
app.setName('文明求索2');
app.setAppUserModelId('com.ligert.wenmingqiusuo2');
let win;
const create=()=>{
 const {width,height}=screen.getPrimaryDisplay().workAreaSize;
 win=new BrowserWindow({
   title:'利葛特的文明求索2',width:Math.min(1536,Math.floor(width*.92)),height:Math.min(940,Math.floor(height*.91)),
   minWidth:900,minHeight:540,center:true,backgroundColor:'#0b1a1b',icon:path.join(__dirname,'icon.png'),
   autoHideMenuBar:true,show:false,
   webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,webSecurity:true,preload:path.join(__dirname,'preload.cjs'),devTools:false}
 });
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 win.webContents.on('will-navigate',evt=>evt.preventDefault());
 win.webContents.on('will-attach-webview',evt=>evt.preventDefault());
 win.once('ready-to-show',()=>win.show());
 for(const ev of ['enter-full-screen','leave-full-screen'])win.on(ev,()=>win.webContents.send('fullscreen-state',win.isFullScreen()));
 win.on('closed',()=>{win=null});
 win.loadFile('index.html');
};
if(!app.requestSingleInstanceLock())app.quit();
else {
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}});
 app.whenReady().then(()=>{
  Menu.setApplicationMenu(process.platform==='darwin'?Menu.buildFromTemplate([
    {label:'文明求索2',submenu:[{role:'hide',label:'隐藏文明求索2'},{role:'quit',label:'退出文明求索2'}]},
    {label:'窗口',submenu:[{role:'minimize',label:'最小化'},{role:'close',label:'关闭'}]}
  ]):null);
  session.defaultSession.setPermissionRequestHandler((_c,_p,callback)=>callback(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  session.defaultSession.webRequest.onBeforeRequest({urls:['*://*/*']},(_d,cb)=>cb({cancel:true}));
  const local=(name,fn)=>ipcMain.handle(name,(event,...args)=>{
    if(!win || event.sender!==win.webContents || event.senderFrame!==win.webContents.mainFrame)throw new Error('Invalid frame');
    return fn(...args);
  });
  local('asset',name=>{
   if(!models.has(name))throw new Error('Unknown model');
   return fs.readFile(path.join(__dirname,'assets',name))
  });
  local('display',flag=>{if(typeof flag==='boolean' && flag!==win.isFullScreen())win.setFullScreen(flag);return win.isFullScreen()});
  local('quit',()=>app.quit());
  create()
 });
 app.on('window-all-closed',()=>app.quit());
}
