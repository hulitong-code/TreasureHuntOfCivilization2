const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('client',{
 model:name=>ipcRenderer.invoke('asset',name),
 fullscreen:state=>ipcRenderer.invoke('display',state),
 onFullscreen:fn=>ipcRenderer.on('fullscreen-state',(_event,state)=>fn(state)),
 quit:()=>ipcRenderer.invoke('quit')
});
