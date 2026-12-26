import * as T from 'three';

// 模型仍使用各自的底色、法线和金属粗糙度图。小尺度起伏按材质共用，
// 跟随模型 UV 变形，蒙皮行走、树梢摆动和河面倒影不会出现纹理滑动。
const tiles=new Map(),finished=new WeakSet();
const minerals=new Set('cliff outcrop bank limestone sandbank rivershingle songwall wananridge mangbluff sunrock quarrystone ashlar ochrebank malachite jadeboulder stoneledge griststone'.split(' '));
const foliage=new Set('oak pine willow reed millet waterwillow elm ridgepine vitex wildaster foxtail reedbed hackberry mountainpine riversedge wildpear fieldgrain riveriris goldrush shadefern willowbank'.split(' '));
const textiles=new Set('Dayu ai houyi mi tushan yi zhu guard scout settler trader artisan farmer villagerman villagerwoman villagechild swaddle awning'.split(' '));
const ceramics=new Set(['kilnjars','jarstack','hearth','kiln','clayforge']);
const woodwork=new Set('canoe landing logboat watchhut clanwatch sluice weaverack dryingrack hallframe Dayu_Leisi logpile plankbench cordwood driftroot'.split(' '));
export const surfaceType=id=>ceramics.has(id)?'clay':minerals.has(id)?'rock':foliage.has(id)?'leaf':textiles.has(id)?'linen':'reed';

const {sin,cos,PI,floor,imul}=Math;
function sample(x,y){
 let s=imul(x+1441,374761393)+imul(y+236,668265263);
 s=imul(s^(s>>>13),1274126177);
 return ((s^(s>>>16))>>>0)/2147483648-1;
}
function noise(x,y,n){
 const a=floor(x*n),b=floor(y*n);
 let u=x*n-a,v=y*n-b;
 u*=u*(3-2*u);v*=v*(3-2*v);
 const m=n-1,x0=a&m,y0=b&m,x1=(a+1)&m,y1=(b+1)&m;
 return (1-v)*((1-u)*sample(x0,y0)+u*sample(x1,y0))+v*((1-u)*sample(x0,y1)+u*sample(x1,y1));
}
// 周期性高度场。经纬交织、茅秆纵纹、岩缝和叶脉使用不同频谱。
function relief(type){
 if(tiles.has(type))return tiles.get(type);
 const n=256,h=new Float32Array(n*n),pixels=new Uint8Array(4*n*n);
 const at=(x,y)=>(x&255)+((y&255)<<8),tau=PI*2;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=i/n,y=j/n,p=at(i,j),grain=sample(i,j);
  const warp=noise(x,y,4),fine=noise(x,y,32),dust=noise(x,y,128);
  const u=x*tau,v=y*tau;
  let z;
  if(type==='linen'){
   const a=20*u+warp*.6,b=20*v+fine*.22;
   z=.28*(cos(2*a)+cos(2*b))+.28*cos(a)*cos(b)+.12*dust+.13*grain;
  }else if(type==='rock'){
   const seam=Math.abs(noise(x+fine*.015,y,8)+.2*fine+.05*dust);
   z=.42*warp+.38*noise(x,y,16)+.32*fine+.29*dust+.2*grain-.42*Math.max(0,1-9*seam);
  }else if(type==='clay'){
   z=.48*warp+.17*cos(52*v+warp)+.34*dust+.23*grain;
  }else if(type==='reed'){
   const bend=x+.007*warp+.002*noise(x,y,8);
   z=.64*noise(bend*8,y,16)+.27*noise(bend*2,y,32)+.23*dust+.12*grain;
  }else{
   z=.2*warp+.38*fine+.23*dust+.15*grain+.21*cos(31*u+8*sin(3*v)+warp);
  }
  h[p]=z;
 }
 const byte=v=>Math.max(0,Math.min(255,128+Math.round(v*115)));
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const p=at(x,y),a=h[at(x-1,y)],b=h[at(x+1,y)],c=h[at(x,y-1)],d=h[at(x,y+1)];
  // RG 切线坡度，B 凹处遮蔽，A 局部高度。统一以中性值为中心便于缩小时滤平。
  pixels.set([byte(a-b),byte(c-d),byte(h[p]-(a+b+c+d)*.25),byte(h[p])],4*p);
 }
 const tex=new T.DataTexture(pixels,n,n);
 tex.name='河谷微表面 · '+type;
 tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
 tex.anisotropy=4;tex.needsUpdate=true;
 tiles.set(type,tex);
 return tex;
}

// 不直接覆盖模型自带的法线。背光处的细叶透光与织物边缘散射分别处理。
const recipes={
 clay: {repeat:6,relief:.19,tint:.16,floor:.58,edge:0},
 rock: {repeat:9,relief:.39,tint:.26,floor:.74,edge:0},
 reed: {repeat:13,relief:.27,tint:.21,floor:.69,edge:0},
 leaf: {repeat:11,relief:.19,tint:.14,floor:.57,edge:.065},
 linen:{repeat:15,relief:.18,tint:.12,floor:.52,edge:.038}
};

// 每类材质只计算一张起伏图。分次生成，让低性能设备能继续绘制加载页。
export async function warmSurfaces(signal){
 for(const type of Object.keys(recipes)){
  if(tiles.has(type))continue;
  await new Promise(resolve=>setTimeout(resolve,0));
  if(signal?.aborted)return;
  relief(type);
 }
}

export function finishSurface(material,id,geometry){
 if(!material?.isMeshStandardMaterial||finished.has(material))return;
 finished.add(material);
 const type=surfaceType(id),recipe=recipes[type];
 const baked=!!geometry?.attributes._wmdetail;
 const skin=type==='linen',timber=woodwork.has(id);
 // 原有手绘暗部保留，新增遮蔽只抑制散射光。植物的透光和皮肤软散射减弱暗缝。
 const strength=type==='leaf'?.28:skin?.45:.64;
 const wear=type==='rock'?.18:type==='clay'?.115:skin?.025:timber?.14:type==='leaf'?.026:.081;
 const old=material.onBeforeCompile,key=material.customProgramCacheKey();
 const textured=!!material.map;
 // 无贴图的耒耜等小物件用模型自身坐标取样。
 const coords=textured?'vMapUv':'wmLocal';
 const repeat=textured?recipe.repeat:7;
 if(type!=='linen')material.metalness=0;
 if(material.normalMap)material.normalScale.multiplyScalar(type==='rock'?1.24:type==='leaf'?1.04:1.12);
 for(const map of new Set([material.map,material.normalMap,material.roughnessMap,material.metalnessMap])){
  if(map)map.anisotropy=Math.max(8,map.anisotropy);
 }
 material.customProgramCacheKey=()=>key+'|yiluo:'+type+':'+Number(textured)+':'+Number(baked)+':'+Number(timber);
 material.onBeforeCompile=function(shader,renderer){
  old.call(this,shader,renderer);
  shader.uniforms.wmSurface={value:relief(type)};
  if(baked){
   // _WMDETAIL 是构建期写入的归一化无符号字节。随蒙皮、形变和实例变换插值。
   shader.vertexShader='attribute vec4 _wmdetail; varying vec4 wmCavity;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\n wmCavity=_wmdetail;');
   shader.fragmentShader='varying vec4 wmCavity;\n'+shader.fragmentShader
    .replace('#include <aomap_fragment>',`
     #include <aomap_fragment>
     float wmShelter=clamp(wmCavity.x*.82+wmCavity.y*.34+wmCavity.w*.13,0.,1.);
     reflectedLight.indirectDiffuse*=1.-wmShelter*${strength};
     reflectedLight.indirectSpecular*=1.-wmShelter*.5;
    `);
  }
  if(!textured){
   shader.vertexShader='varying vec2 wmLocal;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n wmLocal=vec2(position.x+.73*position.z,position.y+.21*position.z);');
  }
  shader.fragmentShader='uniform sampler2D wmSurface;\n'+(textured?'':'varying vec2 wmLocal;\n')+shader.fragmentShader
   .replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    vec2 wmUV=${coords}*${repeat}.0;
    vec4 wmRelief=texture2D(wmSurface,wmUV)-vec4(.502);
    float wmWeight=1.-smoothstep(.004,.046,length(fwidth(wmUV)));
    ${type==='linen'?`
     // 面部与手部不叠加粗麻纤维，保留人物自身的皮肤纹理。
     vec3 wmBase=diffuseColor.rgb;
     float wmSkin=smoothstep(.027,.15,wmBase.r-wmBase.b)*smoothstep(.04,.23,wmBase.g)
                 *(1.-smoothstep(.40,.68,wmBase.b/max(.01,wmBase.r)));
     wmWeight*=(1.-.93*wmSkin)*(1.-metalnessFactor);
    `:''}
    ${textured?`
     vec3 wmLow=texture2D(map,vMapUv,1.65).rgb;
     float wmBright=dot(sampledDiffuseColor.rgb,vec3(.299,.587,.114));
     float wmBlur=dot(wmLow,vec3(.299,.587,.114));
     diffuseColor.rgb*=1.+wmWeight*clamp((wmBright-wmBlur)/(.08+wmBlur),-.35,.32)*.33;
    `:''}
    diffuseColor.rgb*=1.+wmWeight*(wmRelief.a+min(wmRelief.b,0.))*${recipe.tint};
    ${baked?`
     float wmRim=wmCavity.z*(1.-wmCavity.x);
     float wmSeam=max(wmCavity.y,wmCavity.w*.54);
     float wmScuff=wmRim*${wear}*(1.+wmRelief.a*wmWeight);
     diffuseColor.rgb*=1.+wmScuff-wmSeam*${skin?.056:.114};
     diffuseColor.rgb+=vec3(.052,.042,.027)*wmScuff;
     roughnessFactor+=wmSeam*.085-wmScuff*.74;
    `:''}
    float wmMatte=mix(${recipe.floor},.23,metalnessFactor);
    roughnessFactor=clamp(max(wmMatte,roughnessFactor)+wmRelief.a*.15*wmWeight,.22,1.);
   `)
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    #ifdef USE_NORMALMAP_TANGENTSPACE
     normal=normalize(normal+tbn*vec3(wmRelief.rg*${recipe.relief}*wmWeight,0.));
    #endif
   `);
  if(recipe.edge)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   float wmEdge=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
   outgoingLight+=diffuseColor.rgb*wmEdge*wmEdge*${recipe.edge}*(1.-metalnessFactor);
   #include <opaque_fragment>
  `);
 };
}
export function finishModel(root,id){
 root.traverse(node=>{
  if(node.isMesh)for(const material of [].concat(node.material))finishSurface(material,id,node.geometry);
 });
}
