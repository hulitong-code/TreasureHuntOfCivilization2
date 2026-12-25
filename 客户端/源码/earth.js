import * as T from 'three';

// 共享实拍底色与 OpenGL 法线，地形变动仅重建混合权重。
// 将地貌、海拔、坡度作为混合依据，避免重复的纹理边缘。
const layers=['aerial_grass_rock','gravelly_sand','rocky_terrain_02'];
const library=new Map();
function field(id,normal){
 const name=id+(normal?'_nor_gl':'_diff')+'_2k.jpg';
 if(!library.has(name)){
  const map=new T.TextureLoader().load('assets/ground/'+name);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  if(!normal)map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  library.set(name,map);
 }
 return library.get(name);
}

export function terrainSurface(){
 const [grass,sand,rock]=layers.map(id=>field(id,false));
 const [grassN,sandN,rockN]=layers.map(id=>field(id,true));
 const mat=new T.MeshStandardMaterial({vertexColors:true,map:grass,normalMap:grassN,roughness:.92});
 mat.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,{grit:{value:sand},scree:{value:rock},gritN:{value:sandN},screeN:{value:rockN}});
  sh.vertexShader='varying vec3 surfacePoint;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsurfacePoint=position;');
  sh.fragmentShader='varying vec3 surfacePoint;\nuniform sampler2D grit, scree, gritN, screeN;\n'+sh.fragmentShader
   .replace('#include <map_fragment>',`
    vec2 xz=surfacePoint.xz;
    vec2 p=xz*.125;
    vec2 p2=mat2(.84,.54,-.54,.84)*xz*.247;
    vec2 p3=xz*.415;
    vec3 herb=texture2D(map,p).rgb;
    vec3 stones=texture2D(scree,p2).rgb;
    vec3 gritColor=texture2D(grit,p3).rgb;
    float detail=texture2D(map,xz*.61).g;
    float H=surfacePoint.y+.23*(detail-.17)+.09*(gritColor.r-.28);
    float bank=1.-smoothstep(.078,.212,H);
    float ridge=smoothstep(.32,.78,H);
    float sandPatch=smoothstep(.12,.28,herb.r-herb.g+(stones.r-stones.g)*.63);
    float soil=max(bank,sandPatch*.72);
    vec3 bush=vec3(.8,1.04,1.16)*herb;
    vec3 ground=mix(bush,mix(stones*vec3(1.05,1.21,1.52),vec3(dot(stones,vec3(.36,.47,.17)))*1.72,ridge),.41+.51*ridge);
    vec3 pigment=mix(ground,gritColor*vec3(.80,1.12,1.57),soil);
    float luma=dot(pigment,vec3(.31,.56,.13));
    vec3 flecks=mix(vec3(luma),pigment,.62);
    vec3 colorMask=mix(vec3(1.),vColor.rgb*2.85,.53);
    colorMask=mix(colorMask,vec3(1.04,1.08,.99),bank);
    vec3 terrainRGB=(flecks*colorMask+vColor.rgb*.12)*(.8+detail*1.32);
    terrainRGB*=.64+.36*smoothstep(.012,.105,H);
    diffuseColor.rgb*=terrainRGB;
   `)
   .replace('#include <color_fragment>','')
   .replace('#include <normal_fragment_maps>',`
    vec3 tangentN=texture2D(normalMap,p).xyz*2.-1.;
    vec3 shale=texture2D(screeN,p2).xyz*2.-1.;
    shale.xy=mat2(.84,-.54,.54,.84)*shale.xy;
    tangentN=mix(tangentN,shale,.36+ridge*.58);
    tangentN=mix(tangentN,texture2D(gritN,p3).xyz*2.-1.,soil);
    tangentN.xy*=.84;
    normal=normalize(tbn*tangentN);
   `);
 };
 return mat;
}
export function gravelMap(){return field('gravelly_sand',false)}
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
