import * as T from 'three';

// 共享实拍底色与 OpenGL 法线，地形变动仅重建混合权重。
// 将地貌、海拔、坡度作为混合依据，避免重复的纹理边缘。
const layers=['aerial_grass_rock','gravelly_sand','rocky_terrain_02'];
const library=new Map();
let filtering=4;
// 两种地图共用同一组纹理。包括注入着色器的岩屑、沙土等副贴图。
export function groundFiltering(aniso=4){
 if(filtering===aniso)return;
 filtering=aniso;
 for(const tex of library.values()){
  if(tex.isDataTexture||tex.anisotropy===aniso)continue;
  tex.anisotropy=aniso;
  if(tex.image)tex.needsUpdate=true;
 }
}
// 复用地表实际发出的请求。可选高清模型继续按镜头位置流式载入。
const groundLoads=[];
export async function waitForGround(onProgress){
 let completed=0;
 await Promise.all(groundLoads.map(async load=>{
  if(await load())onProgress(++completed,groundLoads.length);
 }));
 if(completed<groundLoads.length)throw new Error('河谷地表未能完整载入');
}

// 每张图共享一次请求。网络短暂断开时重试一次，手动重试只补缺失的图。
function groundTexture(url){
 const map=new T.Texture(),loader=new T.ImageLoader();
 let pending;
 function load(){
  if(pending)return pending;
  pending=loader.loadAsync(url).catch(()=>loader.loadAsync(url)).then(image=>{
   map.image=image;
   map.needsUpdate=true;
   return true;
  },()=>{
   pending=null;
   return false;
  });
  return pending;
 }
 groundLoads.push(load);
 load();
 return map;
}
function field(id,normal){
 const name=id+(normal?'_nor_gl':'_diff')+'_2k.jpg';
 if(!library.has(name)){
  const revision=typeof document!=='undefined'&&document.documentElement.dataset.models?'?v=022':'';
  const map=groundTexture('assets/ground/'+name+revision);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  if(!normal)map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=filtering;
  library.set(name,map);
 }
 return library.get(name);
}

// 生成一张可平铺的多尺度覆盖图。红色控制成片草甸，绿色控制露土，
// 蓝色改变河滩轮廓，透明通道给湿泥和草丛边界加上细小缺口。
// 所有地形块复用它，缩小时借助 mipmap 滤掉屏幕无法分辨的细节。
function coverMap(){
 if(library.has('cover'))return library.get('cover');
 const size=256, pixels=new Uint8Array(size*size*4);
 let seed=72815;
 for(let channel=0;channel<4;channel++){
  const count=[5,13,37,98][channel],values=new Float32Array(count*count);
  for(let i=0;i<values.length;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;
   values[i]=seed/4294967296;
  }
  for(let y=0;y<size;y++){
   const v=y*count/size,j=Math.floor(v),j0=j*count,j1=(j+1)%count*count;
   const t=v-j,b=t*t*(3-2*t);
   for(let x=0;x<size;x++){
    const u=x*count/size,i=Math.floor(u),k=(i+1)%count;
    const s=u-i,a=s*s*(3-2*s);
    const lo=values[j0+i]*(1-a)+values[j0+k]*a;
    const hi=values[j1+i]*(1-a)+values[j1+k]*a;
    pixels[(y*size+x)*4+channel]=Math.round(255*(lo+(hi-lo)*b));
   }
  }
 }
 const noise=new T.DataTexture(pixels,size,size);
 noise.wrapS=noise.wrapT=T.RepeatWrapping;
 noise.minFilter=T.LinearMipmapLinearFilter;noise.magFilter=T.LinearFilter;
 noise.generateMipmaps=true;noise.needsUpdate=true;
 library.set('cover',noise);
 return noise;
}

export function terrainSurface(valley=false){
 const [grass,sand,rock]=layers.map(id=>field(id,false));
 const [grassN,sandN,rockN]=layers.map(id=>field(id,true));
 const mat=new T.MeshStandardMaterial({vertexColors:true,map:grass,normalMap:grassN,roughness:.95});
 if(valley)mat.defines={YILUO_MEADOW:1};
 mat.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,{
   grit:{value:sand},scree:{value:rock},gritN:{value:sandN},screeN:{value:rockN},
   fieldCover:{value:coverMap()}
  });
  sh.vertexShader='varying vec4 terrain;\n'+sh.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nterrain=vec4(position,normal.y);');
  sh.fragmentShader='varying vec4 terrain;\nuniform sampler2D grit, scree, gritN, screeN, fieldCover;\n'+sh.fragmentShader
   .replace('#include <map_fragment>',`
    // 地形块的纹理坐标与切线基一致，正 v 指向世界 -z。
    vec2 groundPos=vec2(terrain.x,-terrain.z);
    float footprint=max(fwidth(groundPos.x),fwidth(groundPos.y));
    float closeUp=1.-smoothstep(.006,.029,footprint);
    const mat2 meadowRot=mat2(.96,.28,-.28,.96);
    const mat2 stoneRot=mat2(.8,-.6,.6,.8);
    vec4 regions=texture2D(fieldCover,meadowRot*groundPos*.053)-.5;
    vec4 local=texture2D(fieldCover,stoneRot*groundPos*.135+.41)-.5;
    vec2 groundWarp=groundPos+regions.rg*.38+local.rg*.082;
    vec2 grassUV=meadowRot*groundWarp*.151;
    // 岩面加入垂直投影分量，让陡坡表面的石层随高差展开。
    vec2 rockUV=stoneRot*(groundWarp+vec2(.32,.48)*terrain.y)*.191;
    vec2 sandUV=groundWarp*.362;
    vec3 herb=texture2D(map,grassUV).rgb;
    vec3 stones=texture2D(scree,rockUV).rgb;
    vec3 dust=texture2D(grit,sandUV).rgb;
    vec2 fleckUV=stoneRot*groundPos*.66;
    vec3 flecks=texture2D(map,fleckUV).rgb;
    vec4 tufts=texture2D(fieldCover,meadowRot*groundPos*.68+regions.gb*.032)-.5;
    float relief=clamp(dot(herb,vec3(2.93,4.13,.87)),.50,1.78);
    float fine=clamp(6.65*(flecks.g-.117),-.46,.91);
    float scuff=.55*regions.b+.26*regions.a+.27*local.b+.23*fine
       +(.17*tufts.b+.12*tufts.a)*closeUp;
    float patches=regions.r+.38*regions.g+.46*local.r+.58*scuff;

    // 草甸边缘与裸土互相穿插。沿陡坡露出岩屑，沿低岸冲出浅色沙砾。
    float heightAbove=terrain.y-.016;
    float grade=smoothstep(.012,.155,1.-terrain.w);
    float drying=smoothstep(-.51,.58,patches);
    float cultivation=smoothstep(.004,.21,vColor.r-vColor.g);
    float screeBand=smoothstep(.31,.78,terrain.y+.24*scuff);
    float chips=smoothstep(.018,.095,stones.r-stones.g+.56*(stones.b-.018));
    float mineral=smoothstep(.030,.086,herb.b-.21*herb.g);
    float crags=smoothstep(.36,.91,.57*screeBand+.56*grade+.7*chips+.44*scuff);
    float bankHeight=heightAbove+.039*scuff+.025*local.g+.046*(dust.g-.157);
    float shore=1.-smoothstep(.069,.149,bankHeight);
    float wet=1.-smoothstep(.009,.052,bankHeight);
    float stain=1.-smoothstep(.019,.092,bankHeight);
    float rocks=max(crags,mix(.26,.93,screeBand)*chips);
    rocks=max(rocks,mineral*(.51+.42*screeBand));
    float bare=smoothstep(.21,.71,.66*regions.g+.61*local.g+.82*scuff+.15*drying+.53*cultivation);
    #ifdef YILUO_MEADOW
      // 连续露土沿草甸边缘渐变。由北岸黄土色与山坡的干燥度共同控制。
      float loess=smoothstep(.008,.18,vColor.r-vColor.g);
      float dryBank=smoothstep(.12,.63,regions.g+.43*local.g+.49*scuff+.38*loess);
      bare=max(bare,dryBank*(.52+.42*loess)*(1.-.56*grade));
    #endif
    float sediment=max(shore,bare*(1.-.84*rocks));

    vec3 meadow=mix(vec3(.050,.130,.048),vec3(.213,.197,.063),drying);
    meadow=mix(meadow,vec3(.108,.201,.055),.45*smoothstep(-.28,.33,local.r));
    // 低矮草丛的深色根部、干茎与地表碎屑。小于两个像素后平滑退回底色。
    float litter=smoothstep(.22,.61,tufts.g+.38*tufts.r+.32*fine);
    meadow=mix(meadow,vec3(.276,.184,.072),litter*closeUp*.59);
    meadow*=1.+closeUp*(.32*tufts.b+.25*tufts.a);
    meadow*=clamp(1.+1.11*(relief-1.)+.29*fine+.20*scuff,.41,1.89);
    vec3 stoneHue=mix(vec3(.132,.115,.096),vec3(.27,.262,.215),clamp(.63*relief-.28*regions.g,0.,1.));
    vec3 exposed=stoneHue*clamp(.48+4.89*stones.g+.22*fine,.52,1.69);
    vec3 loam=dust*mix(vec3(.73,.91,.79),vec3(1.21,1.58,1.74),shore);
    loam*=1.+.28*scuff+.15*fine+closeUp*(.23*tufts.b+.22*tufts.a);
    vec3 pigment=mix(mix(meadow,exposed,rocks),loam,sediment);

    #ifdef YILUO_MEADOW
      // 岩层只出现在山上。黄土陡坎偏暖，石英岩冷灰，山脚保留草甸与林地。
      float upland=smoothstep(1.34,1.93,terrain.y+.17*scuff);
      float crest=smoothstep(1.8,3.75,terrain.y);
      float ochre=smoothstep(-47.,-39.,terrain.z)*(1.-smoothstep(-14.,-8.,terrain.z))
        *smoothstep(-73.,-62.,terrain.x)*(1.-smoothstep(107.,118.,terrain.x));
      float bedding=terrain.y*16.+groundPos.x*2.+regions.r*7.+local.g*3.;
      float band=sin(bedding)+.46*sin(bedding*2.4+stones.g*4.)*(1.-smoothstep(.4,1.5,fwidth(bedding)));
      float face=smoothstep(.02,.32,1.-terrain.w);
      vec3 strata=mix(vec3(.117,.124,.142),vec3(.298,.288,.244),crest);
      strata=mix(strata,vec3(.355,.235,.116),ochre);
      strata*=clamp(.52+3.8*stones.g+.17*fine+.115*band,.45,1.59);
      strata*=1.-.28*face+.21*crest;
      pigment=mix(pigment,strata,upland*(.69+.3*face));
    #endif
    // 顶点色已经包含树根、院墙、田埂周围的接触阴影。
    vec3 biome=mix(vec3(.31,.39,.12),vec3(.32,.29,.21),screeBand);
    vec3 landTint=clamp(vColor.rgb/biome,vec3(.14),vec3(1.65));
    float groundAO=clamp(dot(landTint,vec3(.38,.5,.12)),.19,1.23);
    pigment*=mix(vec3(1.),.46*landTint+.54*groundAO,.79-.31*shore);
    pigment*=mix(vec3(1.),vec3(.61,.66,.72),stain);
    pigment*=mix(vec3(1.),vec3(.52,.57,.73),wet);
    diffuseColor.rgb*=pigment;
   `)
   .replace('#include <color_fragment>','')
   .replace('#include <roughnessmap_fragment>',`
    float roughnessFactor=mix(roughness-.13*rocks-.11*sediment,.29+.32*dust.g,wet);
    roughnessFactor=clamp(roughnessFactor+closeUp*(.12*tufts.g+.1*fine),.28,1.);
   `)
   .replace('#include <normal_fragment_maps>',`
    // 对法线应用采样旋转的逆变换，崎岖的岩屑与湿沙使用不同的粗糙度。
    vec3 turfN=texture2D(normalMap,grassUV).xyz*2.-1.;
    vec3 shaleN=texture2D(screeN,rockUV).xyz*2.-1.;
    vec3 sandN=texture2D(gritN,sandUV).xyz*2.-1.;
    vec2 blades=(texture2D(normalMap,fleckUV).xy*2.-1.)*stoneRot;
    turfN.xy=(turfN.xy*meadowRot)*1.39;
    shaleN.xy=(shaleN.xy*stoneRot)*1.48;
    sandN.xy*=mix(1.06,.62,wet);
    vec3 tangentN=mix(mix(turfN,shaleN,rocks),sandN,sediment);
    tangentN.xy+=blades*closeUp*(.97-.55*rocks-.47*sediment);
    tangentN.xy*=.74+.26*closeUp;
    normal=normalize(tbn*tangentN);
   `);
 };
 return mat;
}
export function gravelMap(){return field('gravelly_sand',false)}
export function gravelNormal(){return field('gravelly_sand',true)}

// 夯土、碎砾共用原有沙砾底图与切线法线。道路网格的顶点色保留车辙和路肩。
export function packedEarth(options={}){
 const web=typeof document!=='undefined';
 const m=new T.MeshStandardMaterial({
  map:web?gravelMap():null,normalMap:web?gravelNormal():null,
  normalScale:new T.Vector2(.89,.89),vertexColors:true,roughness:.89,
  transparent:true,depthWrite:false,...options
 });
 if(m.map)m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 roadUV=vMapUv;
   vec2 lowUV=mat2(.84,.54,-.54,.84)*roadUV*.32+vec2(.03,.27);
   vec3 roadGrain=texture2D(map,roadUV).rgb;
   vec3 stones=texture2D(map,lowUV).rgb;
   float nearby=1.-smoothstep(.008,.043,length(fwidth(roadUV)));
   float specks=smoothstep(.19,.42,stones.g)*nearby;
   vec3 compacted=roadGrain*clamp(.68+1.96*stones.g,.71,1.31);
   diffuseColor.rgb*=mix(compacted,stones.ggg*vec3(1.09,1.01,.94),specks*.66);
   float fringe=1.-smoothstep(.26,.88,vColor.a);
   diffuseColor.a*=mix(1.,smoothstep(.038,.225,roadGrain.g+.28*stones.g),fringe*nearby);
  `).replace('#include <roughnessmap_fragment>',`
   float roughnessFactor=clamp(roughness-.18*specks+.29*(roadGrain.g-.14),.59,1.);
  `);
 };
 return m;
}
export function bedrock(){
 const m=new T.MeshStandardMaterial({
  map:field('cliff_side',false),normalMap:field('cliff_side',true),
  normalScale:new T.Vector2(1.18,1.18),roughness:.93,vertexColors:true,
 });
 m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 sampleStone=texture2D(map,vMapUv).rgb;
   float relief=dot(sampleStone,vec3(.28,.56,.16));
   vec3 fine=texture2D(map,3.*vMapUv+vec2(.43,.15)).rgb;
   float crevices=smoothstep(.023,.128,relief);
   diffuseColor.rgb*=clamp(.06+relief*5.1+fine.g*1.28,.21,1.65)*mix(.71,1.,crevices);
   diffuseColor.rgb+=fine.rrr*.04*crevices;
  `);
 };
 return m;
}
