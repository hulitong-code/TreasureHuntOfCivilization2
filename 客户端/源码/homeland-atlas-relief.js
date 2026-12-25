// 舆图和小地图共用一套西北向光照。采样距离按世界坐标换算，缩小后仍能
// 对上山口与分水岭。只处理离屏底图，绘制图标与探索遮罩时不再采样地形。
const {min,max,round,abs}=Math;
function smooth(t){
 return t<=0?0:t>=1?1:t*t*(3-2*t);
}

export function paintRidges(image,heights,scale){
 const {width:w,height:h,data}=image;
 const r=max(1,round(.93*scale)),a=max(2,round(2.37*scale)),b=max(3,round(4.6*scale));
 for(let j=0;j<h;j++){
  const row=j*w,n=max(0,j-r)*w,s=min(h-1,j+r)*w;
  const north=max(0,j-a)*w,south=min(h-1,j+a)*w,distant=max(0,j-b)*w;
  for(let i=0;i<w;i++){
   const k=row+i,y=heights[k];
   if(y<.57)continue;
   const mountain=smooth((y-.57)*.88);
   const west=heights[row+max(0,i-r)],east=heights[row+min(w-1,i+r)];
   const rise=(east-west)*.82+heights[s+i]-heights[n+i];
   const slope=(heights[row+min(w-1,i+a)]-heights[row+max(0,i-a)])*.82+
     heights[south+i]-heights[north+i];
   const normal=rise*.81+slope*.42;
   const light=normal/(.87+abs(normal));
   // 凸脊显岩，凹谷积阴。迎光侧邻峰高出视线时投下渐淡的山影。
   const crest=y-.25*(west+east+heights[n+i]+heights[s+i]);
   const shade=max(0,(heights[n+max(0,i-r)]-y)*.86-.1,
     (heights[north+max(0,i-a)]-y)*.54-.21,
     (heights[distant+max(0,i-b)]-y)*.35-.27);
   const rock=.76*smooth((y-1.68)*.56+crest*.84);
   const contrast=mountain*(light*83+min(.74,max(-.65,crest))*41-min(1,shade)*37);
   const ink=1+min(0,contrast)*.0062,sun=max(0,contrast);
   const p=k*4;
   data[p]=(data[p]*(1-rock)+rock*157)*ink+sun;
   data[p+1]=(data[p+1]*(1-rock)+rock*144)*ink+sun*.94;
   data[p+2]=(data[p+2]*(1-rock)+rock*121)*ink+sun*.76;
  }
 }
}
