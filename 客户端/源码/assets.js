import {LoadingManager} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {fetchModel,discardModel,validModelBytes} from './homeland-cache.js';

// IPC can return a view into a larger backing buffer. Only pass this GLB to the parser.
export async function readModel(file) {
  if (window.client) {
    const data = await window.client.model(file);
    if (data instanceof ArrayBuffer) return data;
    if (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) return data.buffer;
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  }
  const response=await fetchModel(file);
  if (!response.ok) throw new Error('Model unavailable: ' + file);
  const bytes=await response.arrayBuffer();
  if(!validModelBytes(bytes))throw Error('模型文件不完整 · '+file);
  return bytes;
}

// GLTFLoader 会容忍损坏的内嵌贴图并返回无贴图的材质。加载页需要等待
// 完整模型，因此为每份模型分别检查贴图解码结果，避免误报就绪。
export async function loadModel(file){
  const manager=new LoadingManager();
  let failed=false;
  manager.onError=url=>{
    failed=true;
    if(url.startsWith('blob:'))URL.revokeObjectURL(url);
  };
  try{
    const {scene}=await new GLTFLoader(manager).parseAsync(await readModel(file),'');
    if(failed||!scene.getObjectByProperty('isMesh',true))throw Error('模型或贴图解码失败 · '+file);
    return scene;
  }catch(error){
    if(!window.client)await discardModel(file);
    throw error;
  }
}
