// 正式游戏的文件目录由网页构建器按实际 GLB 生成。只把当前镜头的模型解码进显存。
// 其余模型用浏览器的 Cache Storage 保存，切换镜头和生产新单位时不再等待网络。
export function validModelBytes(buffer){
  if(buffer.byteLength<20)return false;
  const header=new DataView(buffer);
  return header.getUint32(0,true)===0x46546c67&&header.getUint32(4,true)===2&&
    header.getUint32(8,true)===buffer.byteLength&&header.getUint32(16,true)===0x4e4f534a;
}

const catalogue=typeof __HOMELAND_MODELS__==='undefined'?{}:__HOMELAND_MODELS__;
const pending=new Map(),temporary=new Map();
let storage;
function cache(){
 try{return storage??=globalThis.caches?.open('wmqs2-homeland-models').catch(()=>null)}
 catch{return null}
}
function url(file){
 return 'assets/4k/'+file+'?v='+(catalogue[file]||'relief1');
}
export async function discardModel(file){
 temporary.delete(file);
 const store=await cache();
 await store?.delete(url(file)).catch(()=>{});
}
async function download(file,key,store){
 const timeout=AbortSignal.timeout(120000);
 const response=await fetch(key,{signal:timeout});
 if(!response.ok)throw Error('模型下载失败 · '+file);
 const bytes=await response.arrayBuffer();
 if(!validModelBytes(bytes))throw Error('模型文件不完整 · '+file);
 if(globalThis.crypto?.subtle){
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  const stamp=Array.from(hash.subarray(0,6),v=>v.toString(16).padStart(2,'0')).join('');
  if(stamp!==catalogue[file])throw Error('模型版本不符 · '+file);
 }
 const blob=new Blob([bytes],{type:'model/gltf-binary'});
 // 无痕浏览或磁盘空间不足时使用当前标签页的临时文件。
 try{if(store){await store.put(key,new Response(blob));return blob}}catch{}
 temporary.set(file,blob);
 return blob;
}
export async function fetchModel(file){
 const key=url(file);
 if(!catalogue[file])return fetch(key,{signal:AbortSignal.timeout(120000)});
 const store=await cache();
 const cached=await store?.match(key).catch(()=>null);
 if(cached)return cached;
 if(temporary.has(file))return new Response(temporary.get(file));
 let task=pending.get(file);
 if(!task){
  task=download(file,key,store).finally(()=>pending.delete(file));
  pending.set(file,task);
 }
 return new Response(await task);
}

export async function preloadCatalogue(signal,progress){
 const files=Object.keys(catalogue);
 let next=0,done=0,active=true;
 async function worker(){
  while(active&&next<files.length&&!signal.aborted){
   const file=files[next++];
   await fetchModel(file);
   if(active&&!signal.aborted)progress(++done,files.length);
  }
 }
 try{await Promise.all(Array.from({length:4},worker))}
 finally{active=false}
}
