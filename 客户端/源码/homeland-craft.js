import * as T from 'three';

// 村落共用一张可平铺的小纹理。四通道依次为夯土、木纹、麻布与陶坯，
// 线性数据图仅占 256 KiB，缩小时由各级 mipmap 收拢细节。
let atlas;
function grain(){
 if(atlas)return atlas;
 const N=256,pixels=new Uint8ClampedArray(N*N*4),turn=2*Math.PI;
 const {sin,cos,floor}=Math;
 let seed=37973;
 function jitter(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296-.5;
 }
 function noise(w,h){
  const grid=Float32Array.from({length:w*h},jitter);
  return (x,y)=>{
   const i=floor(x*w),j=floor(y*h),u=x*w-i,v=y*h-j;
   const a=(i+w)%w,b=(a+1)%w,c=(j+h)%h*w,d=(c+w)%(w*h);
   return (grid[a+c]*(1-u)+grid[b+c]*u)*(1-v)+(grid[a+d]*(1-u)+grid[b+d]*u)*v;
  };
 }
 const mottles=noise(9,9),silt=noise(63,39),fibres=noise(81,5),bands=noise(13,62);
 for(let i=0;i<N*N;i++){
  const x=(i%N)/N,y=floor(i/N)/N,p=4*i;
  const m=mottles(x,y),s=silt(x,y),f=jitter();
  // 夯窝、压层边缘与砂点。
  const seam=cos(turn*6*(y+.026*m+.009*s));
  const pores=f>.43?68:f<-.47?-32:0;
  pixels[p]=137+75*m+85*s+52*f-46*Math.max(seam,0)**6-pores;
  // 木节把周围的髓线挤开。距木节越近，色泽越深，外圈的纹理沿长轴伸展。
  const dx=sin(turn*(x-.18)),dy=sin(turn*(y-.13));
  const knot=dx*dx+.35*dy*dy;
  const u=x+.022*m+.011*sin(turn*y)-.09*dx*Math.exp(-11*knot);
  pixels[p+1]=126+116*fibres(u,y)+30*cos(turn*17*u)+33*f+17*m-91*Math.exp(-57*knot);
  // 拉紧的经线与交替压住的纬线，宽幅色差在远处仍保留。
  const warp=cos(turn*24*x),weft=cos(turn*24*y);
  pixels[p+2]=123+39*warp+29*weft+24*sin(turn*12*x)*sin(turn*12*y)+38*m+37*f;
  // 旋坯的浅沟和经火色差。
  pixels[p+3]=128+58*m+61*bands(x,y+.006*m)+40*f+13*sin(turn*(29*y+.22*m));
 }
 atlas=new T.DataTexture(new Uint8Array(pixels.buffer),N,N);
 atlas.name='伊洛器物 · 土木织陶';
 atlas.wrapS=atlas.wrapT=T.RepeatWrapping;
 atlas.generateMipmaps=true;
 atlas.minFilter=T.LinearMipmapLinearFilter;
 atlas.magFilter=T.LinearFilter;
 atlas.anisotropy=4;
 atlas.needsUpdate=true;
 return atlas;
}

export const soil=0,wood=1,cloth=2,pottery=3;

// 混合网格按面标记用料，仍用一次绘制。实例梁柱采用圆柱展开坐标，
// 其余构件在顶点阶段按局部主平面投影，使飘动的旌旗与纹路一起移动。
export function craftMaterial({marked=false,instanced=false,apron=false,color=0xffffff}={}){
 const mat=new T.MeshStandardMaterial({color,vertexColors:!instanced,roughness:.94,
  side:instanced?T.FrontSide:T.DoubleSide});
 if(marked)mat.defines.CRAFT_MARKED=1;
 if(apron)mat.defines.CRAFT_APRON=1;
 mat.onBeforeCompile=shader=>{
  shader.uniforms.craftGrain={value:grain()};
  shader.vertexShader=`
    varying vec3 craftUV;
    #ifdef USE_INSTANCING
      varying vec3 sawCut;
    #endif
    #ifdef CRAFT_APRON
      attribute float yardEdge;
      varying float vYard;
    #endif
    #ifdef CRAFT_MARKED
      attribute float craft;
    #endif
   `+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    #ifdef CRAFT_APRON
      vYard=yardEdge;
    #endif
    #ifdef USE_INSTANCING
      // 令纵纹随木料粗细与长度变化。端面使用柱的实际局部半径，避免切口随角度跳变。
      vec2 beamUV=uv*vec2(clamp(7.2*length(instanceMatrix[0].xyz),.079,.48),
                         clamp(.91*length(instanceMatrix[1].xyz),.024,1.7));
      sawCut=vec3(position.xz,step(.96,abs(normal.y)));
      craftUV=vec3(mix(beamUV,position.xz*.17,sawCut.z)+instanceMatrix[3].xz,1.);
    #else
      vec3 side=abs(normal);
      vec2 uvWall=vec2(side.x>side.z?position.z:position.x,position.y);
      vec2 planeUV=side.y>.72?position.xz:uvWall;
      #ifdef CRAFT_MARKED
        float layer=craft;
      #else
        // 既有院舍和工棚用固定调色板，色比不受逐面明暗影响。
        float ratio=color.g/max(.001,color.r);
        bool dyed=ratio<.11||ratio>1.45;
        float layer=dyed?2.:(ratio<.252?3.:ratio<.44?1.:0.);
      #endif
      if(layer==1.)planeUV.x+=.27*position.y*step(.72,side.y);
      craftUV=vec3(planeUV,layer);
    #endif
   `);
  shader.fragmentShader=`
   varying vec3 craftUV;
   uniform sampler2D craftGrain;
   #ifdef USE_INSTANCING
    varying vec3 sawCut;
   #endif
   #ifdef CRAFT_APRON
    varying float vYard;
   #endif
  `+shader.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    float layer=craftUV.z;
    bool timber=layer>.5&&layer<1.5;
    bool textile=layer>1.5&&layer<2.5;
    bool fired=layer>2.5;
    vec2 scale=timber?vec2(1.48,.87):textile?vec2(2.27):fired?vec2(1.74):vec2(1.46);
    #ifdef USE_INSTANCING
      scale=vec2(1.);
    #endif
    vec2 grainUV=craftUV.xy*scale;
    vec4 fibres=texture2D(craftGrain,grainUV)-.5;
    float relief=timber?fibres.g:textile?fibres.b:fired?fibres.a:fibres.r;
    float patina=texture2D(craftGrain,grainUV*.283+vec2(.47,.85)).a-.5;
    #ifdef USE_INSTANCING
      float radius=length(sawCut.xy+vec2(.11,.04))+.047*fibres.g;
      float rings=cos(24.*radius)*(1.-smoothstep(.05,.23,fwidth(radius)));
      relief=mix(relief,.12*rings+.64*fibres.r,sawCut.z);
      diffuseColor.rgb*=1.+sawCut.z*vec3(.23,.17,.08);
    #endif
    float pigment=clamp(1.+relief*(timber?1.64:1.26)+.76*patina,.36,1.63);
    diffuseColor.rgb*=pigment*vec3(1.04+.13*patina,1.,.943-.18*patina);
    vec2 microSlope=vec2(dFdx(relief),dFdy(relief));
    float clarity=1.-smoothstep(.026,.11,length(fwidth(grainUV)));
    #ifdef CRAFT_APRON
     // 外圈的踩踏和荒草按地面纹理渐变，最外沿露出下面的真草皮。
     float worn=vYard+.32*patina+.36*fibres.r;
     vec3 weeds=mix(vec3(.061,.085,.041),vec3(.205,.189,.08),smoothstep(-.18,.19,fibres.a+.24*fibres.r));
     float rim=smoothstep(.42,.87,vYard);
     diffuseColor.rgb*=1.-.23*rim;
     diffuseColor.rgb=mix(diffuseColor.rgb,weeds*pigment,.9*smoothstep(.55,.94,worn));
     if(worn>.89)discard;
    #endif
   `).replace('#include <roughnessmap_fragment>',`
    float roughnessFactor=clamp((fired?.72:timber?.83:textile?.9:roughness)-.36*relief+.14*patina,.54,1.);
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec3 bump=vec3(microSlope,0.);
    normal=normalize(normal-(bump-normal*dot(normal,bump))*clarity*(fired?.63:timber?.92:1.12));
   `);
 };
 return mat;
}
