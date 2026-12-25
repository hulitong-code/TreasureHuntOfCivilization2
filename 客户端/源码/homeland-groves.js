// 候选树位的基础概率。林团与地貌决定局部疏密，水面、沙洲、渡口和农田不生树。
const chance={forest:.48,hill:.14,plain:.02,marsh:.03,mountain:.02,canyon:.02};
const {abs,min,max,floor}=Math;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const mix=(a,b,t)=>a+(b-a)*t;

// 预先沿东西向取河道中心线，生成时无需逐点遍历河段。
export function latitude(land,name){
 const line=land.rivers?.find(r=>r.name===name)?.points||[];
 const north=new Map();
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i];
  if(a.x===b.x)continue;
  for(let x=Math.ceil(min(a.x,b.x));x<=max(a.x,b.x);x++){
   north.set(x,mix(a.z,b.z,(x-a.x)/(b.x-a.x)));
  }
 }
 return x=>north.get(Math.round(x));
}

export function createGroves(land){
 const yellow=latitude(land,'黄河'),luo=latitude(land,'洛河'),yi=latitude(land,'伊河');
 const red=land.features.find(p=>p.name==='赤岭部落');
 const random=land.scatter('林带'),samples=Float32Array.from({length:128*128},()=>2*random()-1);
 // 两个尺度都使用世界坐标。相邻区块从同一片林缘接续，重进时无须重排树位。
 function noise(x,z){
  const i=floor(x),j=floor(z),u=smooth(x-i),v=smooth(z-j);
  const a=i&127,b=(i+1)&127,c=(j&127)*128,d=((j+1)&127)*128;
  return mix(mix(samples[c+a],samples[c+b],u),mix(samples[d+a],samples[d+b],u),v);
 }
 return (x,z,kind)=>{
  const base=chance[kind];
  if(!base)return 0;
  const n=.72*noise(x/6.3,z/6.3)+.28*noise(x/1.9+53,z/1.9+19);
  // 西北山地、万安山和嵩山山麓保留连片树林，高海拔岩坡仍按高山概率取样。
  const northwest=smooth((-x-60)/44)*smooth((10-z)/48);
  const south=smooth((z-35)/26)*smooth((x+90)/54);
  const mountains=max(northwest,south);
  const north=yellow(x);
  const plateau=north===undefined?0:smooth((north-z)/9);
  const mang=smooth((108-abs(x-20))/22)*smooth((25-abs(z+23))/15);
  const basin=smooth(1.9-1.9*((x/94)**2+((z-20)/36)**2));
  const fields=z>luo(x)&&z<yi(x);
  const opening=max(.56*plateau,.56*mang,.74*basin,fields?.92:0)*(1-mountains);
  const ridge=red?smooth(1.6-((x-red.x)**2+(z-red.z)**2)/112):0;
  const cover=max(1-opening+.38*mountains,ridge*1.28);
  // 林间留空，平野仅在少数林团中心有小片树木，林缘仍可出现孤树。
  const cluster=kind==='plain'?.04+4.6*smooth((n+.02)/.45):.05+1.43*smooth((n+.53)/.57);
  return min(1,base*cluster*cover);
 };
}
