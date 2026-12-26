// 每个浏览器的游客档独立。账号键只由 CUP 后端确认，存档本身不含登录凭证。
export const tokenKey='3s_cup_token';
export function siteToken(){
 try{return localStorage.getItem(tokenKey)||''}catch{return ''}
}
export async function request(url,token,body){
 if(!window.isSecureContext)throw Error('请使用 HTTPS 连接官网');
 const headers={Accept:'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 if(body)headers['Content-Type']='application/json';
 const response=await fetch(url,{
  headers,method:url==='/api/logout'?'POST':body?(token?'PUT':'POST'):'GET',mode:'same-origin',redirect:'error',
  body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(12000)
 });
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data||data.ok===false){
  const message=url.startsWith('/api/site/')&&typeof data?.error==='string'?data.error:'请求未完成';
  throw Object.assign(new Error(message),{status:response.status});
 }
 return data;
}

let db;
function open(){
 return db??=new Promise((resolve,reject)=>{
  const req=indexedDB.open('wmqs2-homeland',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('saves');
  req.onsuccess=()=>resolve(req.result);
  req.onblocked=req.onerror=()=>reject(Error('无法打开本机存档'));
 });
}
async function slot(key,record){
 const database=await open();
 return new Promise((resolve,reject)=>{
  const tx=database.transaction('saves',record?'readwrite':'readonly');
  const store=tx.objectStore('saves');
  const query=record?store.put(record,key):store.get(key);
  tx.oncomplete=()=>resolve(query.result);
  tx.onabort=()=>reject(Error('本机存储不可用'));
 });
}
export function validSave(s){
 return s?.version===1&&typeof s.seed==='string'&&s.seed.length>0&&s.seed.length<=32&&
  s.seed===s.game?.seed&&s.seed===s.chart?.seed&&Number.isFinite(s.game?.state?.time)&&
  Array.isArray(s.game.state.outposts)&&Array.isArray(s.game.state.units)&&
  Array.isArray(s.auto)&&typeof s.shrouded==='boolean'&&Number.isInteger(s.origin)&&
  [s.camera?.x,s.camera?.z,s.camera?.zoom,s.savedAt].every(Number.isFinite)&&s.camera.zoom>0;
}

// 手动档与最新进度分开保存，沿用原数据库，已有游客档和 CUP 档无须迁移。
const manualKey=(owner,index)=>'manual:'+owner.key+':'+index;
export function readSlots(owner){
 return Promise.all([1,2,3].map(index=>slot(manualKey(owner,index))));
}
export async function saveSlot(owner,index,previous,save){
 if(![1,2,3].includes(index)||!validSave(save))throw Error('进度异常，已保留原存档');
 const key=manualKey(owner,index),database=await open();
 return new Promise((resolve,reject)=>{
  // 在同一写事务内比对玩家刚刚看到的档案，避免覆盖其他标签页的新进度。
  const tx=database.transaction('saves','readwrite'),store=tx.objectStore('saves');
  const read=store.get(key);
  let changed=false;
  read.onsuccess=()=>{
   const actual=read.result;
   changed=(actual===undefined)!==(previous===undefined)||actual?.id!==previous?.id;
   if(!changed)store.put(save,key);
  };
  tx.oncomplete=()=>resolve(!changed);
  tx.onabort=()=>reject(Error('保存失败，请检查浏览器存储空间和权限'));
 });
}
const empty=()=>({revision:0,pending:false,save:null});
const api='./api/save';
export function createLibrary(render,pinned){
 let current,guest,task=Promise.resolve();
 // 写入按序执行。离线档保留最后确认的 revision，不能凭本机时钟覆盖其他设备。
 function queue(work){
  const result=task.then(work);
  task=result.catch(()=>{});
  return result;
 }
 async function read(key){
  try{return await slot(key)||empty()}catch{return empty()}
 }
 async function cache(p){
  try{await slot(p.key,p.record);p.local=true}
  catch{p.local=false}
 }
 async function upload(p){
  if(!p.user||!p.record.pending||p.conflict||p.token!==siteToken())return;
  p.syncing=true;render();
  try{
   const {save,revision}=p.record;
   const result=await request(api,p.token,{save,revision});
   if(result.revision!==revision+1)throw Error('版本不符');
   p.record={save,revision:result.revision,pending:false};
   p.error='';await cache(p);
  }catch(error){
   p.error=error.status===401?'登录已过期':error.status===413?'存档超出云端容量':'等待同步';
   if(error.status===409){
    p.error='其他设备已有新进度';
    try{p.conflict=await remote(p.token,p.user.id)}catch{}
   }
  }finally{p.syncing=false;render()}
 }
 async function remote(token,id){
  const data=await request(api,token);
  if(!data.user?.id||id&&id!==data.user.id||!Number.isSafeInteger(data.revision)||data.revision<0||
   (data.revision>0&&!validSave(data.save)))throw Error('云端存档无法读取');
  return data;
 }
 function refresh(){
  return queue(async()=>{
   const token=siteToken();
   guest={key:'guest',record:await read('guest'),local:true};
   let next=guest;
   if(token){
    try{
     const cloud=await remote(token);
     const key='cup:'+cloud.user.id;
     const local=await read(key);
     next={key,user:cloud.user,token,record:local,local:true};
     if(local.pending&&cloud.save?.id!==local.save?.id){
      if(local.revision!==cloud.revision)next.conflict=cloud;
     }else{
      next.record={revision:cloud.revision,save:cloud.save,pending:false};
      await cache(next);
     }
    }catch(e){
     if(current?.token===token&&e.status!==401)next=current;
     next.error=e.status===401?'登录已过期':'云端暂不可用';
    }
   }
   if(token!==siteToken()||pinned()&&current)return;
   current=next;render();
   await upload(current);
  });
 }
 // 放入队列前固定存档所有者。令牌失效时只写原账号的本机档，不上传给新账号。
 function write(save,p=current){
  return queue(async()=>{
   if(!p)throw Error('尚未确认存档归属');
   if(!validSave(save))throw Error('进度异常，已保留原存档');
   p.record={save,revision:p.record.revision,pending:!!p.user};
   await cache(p);render();
   await upload(p);
   if(!p.local&&(!p.user||p.record.pending))throw Error('保存失败，请检查存储空间或网络');
  });
 }
 function resolve(useCloud){
  const p=current,c=p.conflict;
  return queue(async()=>{
   if(!c||current!==p||p.conflict!==c||p.token!==siteToken())return;
   p.record={save:useCloud?c.save:p.record.save,revision:c.revision,pending:!useCloud};
   p.conflict=null;p.error='';
   await cache(p);render();
   if(!useCloud)await upload(p);
  });
 }
 return {refresh,write,resolve,get profile(){return current},get guest(){return guest}};
}
