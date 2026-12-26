// 只在同步绘制时收集本帧所需资源。下载和解码可以跨越几次重选，
// 但旧镜头的回调不能替新镜头报告就绪，已完成的模板仍可复用。
let required;
export const collectingModels=()=>!!required;

export function modelResource(name,load){
 let pending,retry=0;
 function start(){
  if(!pending){
   request.failed=false;
   pending=load().then(asset=>{
    if(!asset)throw Error(name+' 模型为空');
    request.asset=asset;
   }).catch(error=>{
    request.failed=true;pending=null;retry=performance.now()+60000;
    throw error;
   });
  }
  return pending;
 }
 const background=()=>start().catch(error=>console.warn(name+' 模型暂不可用，保留远景细节',error));
 function request(queue){
  if(!request.asset){
   if(required)required.add(start);
   else if(!pending&&performance.now()>=retry){
    if(queue)queue.push(background);
    else background();
   }
  }
  return request.asset;
 }
 return request;
}

// 模型就绪后重新绘制，直到所有可见实例都已挂载，含后续帧才出现的附属部件。
// 每次最多同时解码三份 4K 贴图组，切换界面后停止取新任务。
export async function preloadModels({signal,progress,draw}){
 let done=0;
 while(!signal.aborted){
  const batch=new Set(),parent=required;
  required=batch;
  try{draw()}finally{required=parent}
  if(!batch.size)return;
  const tasks=batch.values(),total=done+batch.size;
  progress(done,total);
  let active=true;
  async function worker(){
   while(active&&!signal.aborted){
    const {value:load,done:empty}=tasks.next();
    if(empty)return;
    await load();
    if(active&&!signal.aborted)progress(++done,total);
   }
  }
  let cancel;
  const canceled=new Promise(resolve=>{cancel=resolve});
  signal.addEventListener('abort',cancel,{once:true});
  try{await Promise.race([canceled,Promise.all(Array.from({length:Math.min(3,batch.size)},worker))])}
  finally{active=false;signal.removeEventListener('abort',cancel)}
 }
}
