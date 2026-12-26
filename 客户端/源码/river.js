import * as T from 'three';
import {gravelMap,shingleMap} from './earth.js';

// 河床、流向与镜像均使用世界坐标；各块共享时间，接缝处的相位连续。
// 直接引用共用地表纹理，避免 UniformsUtils 在 JPEG 到达前复制空贴图。
export function createRiver(){
 return new T.ShaderMaterial({
  lights:true,fog:true,
  uniforms:{
   ...T.UniformsUtils.merge([T.UniformsLib.lights,T.UniformsLib.fog]),
   sec:{value:0},gravel:{value:gravelMap()},shingle:{value:shingleMap()},landingPose:{value:new T.Vector4(0,0,0,0)},
   reflectionMap:{value:null},reflectionMatrix:{value:new T.Matrix4()},reflectStrength:{value:0}
  },
  vertexShader:`
   #include <common>
   #include <shadowmap_pars_vertex>
   #include <fog_pars_vertex>
   attribute float bed;
   attribute vec2 flow;
   uniform mat4 reflectionMatrix;
   varying vec2 riverXZ;
   varying float waterDepth;
   varying vec2 stream;
   varying vec4 mirrorClip;
   varying vec3 toEye;
   void main(){
    vec4 worldPosition=modelMatrix*vec4(position,1.);
    riverXZ=worldPosition.xz;
    waterDepth=worldPosition.y-bed;
    stream=flow;
    mirrorClip=reflectionMatrix*worldPosition;
    toEye=isOrthographic ? vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z)
                         : cameraPosition-worldPosition.xyz;
    vec3 transformedNormal=normalMatrix*normal;
    #include <shadowmap_vertex>
    vec4 mvPosition=viewMatrix*worldPosition;
    gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
   }`,
  fragmentShader:`
   #include <common>
   #include <packing>
   #include <shadowmap_pars_fragment>
   #include <fog_pars_fragment>
   uniform bool receiveShadow;
   #include <shadowmask_pars_fragment>
   uniform float sec;
   uniform vec4 landingPose;
   uniform sampler2D gravel,reflectionMap,shingle;
   uniform mat4 reflectionMatrix;
   uniform float reflectStrength;
   varying vec2 riverXZ;
   varying float waterDepth;
   varying vec2 stream;
   varying vec4 mirrorClip;
   varying vec3 toEye;

   float hash2(vec2 p){
    vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
    h+=dot(h,h.yzx+19.19);
    return fract((h.x+h.y)*h.z);
   }
   // 返回波高和精确偏导，细波可在缩小时逐级过滤。
   vec3 wave(vec2 p){
    vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
    float a=hash2(i),b=hash2(i+vec2(1.,0.)),c=hash2(i+vec2(0.,1.)),d=hash2(i+1.);
    float k=a-b-c+d;
    return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y,
                6.*f*(1.-f)*(vec2(b-a,c-a)+u.yx*k));
   }
   // 两股相差半周期的水纹按局部流场交替前进，防止长时间后河弯被无限拉伸。
   vec3 current(vec2 p,vec2 velocity,float phase,mat2 basis){
    float u=fract(phase)-.5,v=fract(phase+.5)-.5;
    float w=smoothstep(0.,.5,abs(u));
    return mix(wave(basis*(p-u*velocity)),wave(basis*(p-v*velocity)),w);
   }
   void main(){
    vec2 p=riverXZ;
    float t=sec;
    float px=max(fwidth(p.x),fwidth(p.y));
    float fine=1.-smoothstep(.009,.035,px);
    float micro=1.-smoothstep(.004,.019,px);
    float broad=1.-smoothstep(.021,.064,px);
    float depth=max(waterDepth,0.);
    float shallow=1.-smoothstep(.014,.196,depth);
    float speed=length(stream);
    vec2 flowDir=speed>.25?stream/speed:vec2(0.,1.);
    vec2 velocity=flowDir*clamp(speed,1.,1.65);
    float riffle=shallow*(.38+.62*smoothstep(1.01,1.45,speed));

    // 深槽与坡脚的水色大体固定，随流漂移的明暗带从中穿过。
    vec3 basin=wave(mat2(.56,-.13,.16,.34)*p);
    vec3 curls=wave(mat2(1.62,.7,-.57,.98)*p-vec2(.041,.21)*t);
    vec2 q=p+.165*basin.yz+.053*curls.yz;
    vec3 stripe=current(q,velocity*1.58,t*.168,mat2(4.3,.24,-.17,.76));
    vec3 swell=current(q,velocity*.87,t*.222,mat2(1.84,1.46,-.64,4.38));
    vec3 chop=current(q+.075*swell.x,velocity*.73,t*.398+.34,mat2(5.8,-3.1,1.5,10.6));
    // 远景不计算会小于像素的细波，浅滩的泡沫同样按屏幕尺寸过滤。
    vec3 ripples=vec3(.5,0.,0.),wind=vec3(.5,0.,0.);
    if(fine>0.)ripples=wave(mat2(10.2,5.6,-2.45,22.5)*q-vec2(.73,3.18)*t+.67*chop.x);
    if(micro>0.)wind=wave(mat2(25.1,-13.4,4.62,42.8)*q+vec2(.72,-5.13)*t-.65*ripples.x);
    // 碎波由沿河风场分片调制。每个噪声层的偏导沿采样轴旋回世界方向。
    float rough=.64+.48*stripe.x+.34*riffle;
    ripples.yz=ripples.yz*mat2(.878,.479,-.479,.878);
    wind.yz=wind.yz*mat2(.882,-.471,.471,.882);
    vec2 slope=(.32*swell.yz+.4*broad*chop.yz+.39*fine*ripples.yz+.27*micro*wind.yz)*rough;
    float high=.5*swell.x+.3*chop.x+.2*mix(.5,ripples.x,fine);

    // 船舷沿船身局部轴展开。距船舷越远，环形涟漪越弱，尾端稍向下游拖曳。
    float wake=0.,contact=0.;
    vec2 boat=p-landingPose.xy;
    if(landingPose.w>.5 && dot(boat,boat)<3.){
     boat.x*=landingPose.z;
     vec2 uv=mat2(.986,-.169,.169,.986)*boat;
     vec2 hull=vec2(max(0.,abs(uv.x)-.44),uv.y*1.18);
     float d=max(0.,length(hull)-.135);
     contact=1.-smoothstep(.001,.106,d);
     float phase=71.*d-3.45*t+5.2*swell.x+1.38*chop.y;
     float force=(1.-smoothstep(.0,.39,d))*(.28+.72*fine);
     wake=smoothstep(.57,.99,cos(phase))*force*smoothstep(.23,.82,high);
     slope+=.39*force*sin(phase)*vec2(.34,sign(uv.y));
    }
    vec3 eye=normalize(toEye);
    vec3 normal=normalize(vec3(.31*slope.x,1.,.39*slope.y));
    float glance=1.-saturate(dot(normal,eye));
    float sun=getShadowMask();

    // 水深和河床沉积共同决定透射衰减。折射只扭曲水下纹理，保持岸线稳定。
    float shoal=wave(mat2(1.19,.66,-.42,1.6)*p+.19*basin.yz).x;
    float optical=depth*(.74+.48*basin.x+.4*(shoal-.5)+.1*stripe.x);
    vec2 bottom=p+min(.038,depth*.32)*slope;
    // 折射只偏移取样点，不扩大纹理过滤范围。河床的卵石在细波中仍可辨认。
    mat2 riverBed=mat2(.362,0.,0.,-.362);
    vec2 dx=dFdx(p),dy=dFdy(p);
    vec3 sand=textureGrad(gravel,riverBed*bottom,riverBed*dx,riverBed*dy).rgb;
    vec3 grit=textureGrad(gravel,bottom*1.19,dx*1.19,dy*1.19).rgb;
    float pebbles=smoothstep(.147,.291,sand.g);
    vec3 sediment=mix(sand,grit,.41-.31*pebbles);
    sediment*=mix(vec3(.66,.89,.95),vec3(.95,1.24,1.16),pebbles);
    // 水线附近的砾石延续到浅水，坡面受光与石缝阴影随折射一起偏移。
    const vec2 bankScale=vec2(.485,-.485);
    vec4 stone=textureGrad(shingle,bottom*bankScale,dx*bankScale,dy*bankScale);
    float stoneLight=clamp(.92+dot(stone.rg-.5,vec2(-1.67,-.78)),.32,1.54);
    vec3 riverStone=mix(vec3(.024,.022,.017),vec3(.254,.275,.245),stone.b)*stoneLight;
    sediment=mix(sediment,riverStone,stone.a*shallow*fine);
    float waterline=smoothstep(.0,.063,depth);
    sediment*=mix(vec3(.34,.39,.48),vec3(1.),waterline);
    // 交错水纹产生浅水焦散，水深增加后由透射衰减自然隐去。
    float net=abs(.59*chop.x+.41*ripples.x-.48);
    float crossed=abs(.62*ripples.x+.38*swell.x-.57);
    float focus=1.-smoothstep(.008,.081,min(net,crossed));
    float caustic=focus*micro*sun*smoothstep(.002,.048,depth);
    sediment*=1.+caustic*(.47+.86*high);
    vec3 turquoise=mix(vec3(.02,.243,.231),vec3(.08,.399,.326),shoal);
    vec3 pool=mix(vec3(.003,.055,.104),vec3(.005,.179,.187),smoothstep(.13,.86,basin.x));
    vec3 water=mix(turquoise,pool,smoothstep(.012,.257,optical));
    water*=.55+.41*stripe.x+.36*high+.16*shoal;
    vec3 transmission=exp(-vec3(14.,8.5,7.)*optical);
    vec3 color=mix(water,sediment,transmission*.94);
    color+=vec3(.043,.091,.066)*caustic*shallow;
    color*=mix(vec3(.41,.55,.64),vec3(1.),sun);

    // 天空菲涅耳反射和镜像投影分开处理。水面的镜像形变来自世界空间波坡，
    // 转动镜头时方向与码头、树木的倒影一起转，透明底让天空留出位置。
    float fresnel=.042+.8*pow(glance,4.);
    vec3 sky=mix(vec3(.18,.43,.625),vec3(.86,.908,.817),.15+.81*glance);
    color=mix(color,sky,(fresnel+.068*high)*(.38+.62*sun)*(.24+.76*waterline));
    float occluded=0.;
    if(reflectStrength>.001&&mirrorClip.w>.001){
     vec4 distorted=mirrorClip+reflectionMatrix*vec4(slope.x*.099,0.,slope.y*.155,0.);
     vec2 uv=distorted.xy/max(.001,distorted.w);
     vec2 borders=min(uv,1.-uv);
     float mask=smoothstep(.001,.024,min(borders.x,borders.y));
     vec4 mirrored=texture2D(reflectionMap,clamp(uv,0.,1.));
     occluded=mask*reflectStrength*mirrored.a;
     vec3 reflection=mirrored.rgb/max(.05,mirrored.a);
     reflection=reflection*vec3(.73,.88,.96)+vec3(.002,.014,.017);
     color=mix(color,reflection,occluded*(.35+.38*glance+.11*shallow));
    }

    // 迎光的碎金集中在短小的波峰，远景仅留下较粗的波面起伏。
    vec3 halfWay=normalize(eye+normalize(vec3(-36.,35.,17.)));
    float alignment=dot(slope,normalize(halfWay.xz+vec2(.001)));
    float glint=alignment+.31*(high-.5);
    float light=smoothstep(.23,.83,glint);
    float flash=pow(saturate(dot(halfWay,normal)),mix(76.,148.,micro));
    float sparkle=smoothstep(.37,.82,.55*wind.x+.32*ripples.x+.24*chop.x);
    float broken=mix(.23,.048+.39*sparkle,micro);
    color+=vec3(1.,.912,.69)*sun*(1.-.63*occluded)*(broken*light*light+(.18+.56*fine)*flash);
    color+=vec3(.39,.64,.65)*(.12*wake+.095*high*high);
    color*=1.-.34*contact;

    // 碎沫沿浅滩下游成束，近岸碎石附近留出透明间隙。
    float edge=1.-smoothstep(.003,.047,depth);
    float spray=.5;
    if(micro>0.&&shallow>0.)spray=wave(mat2(27.,-18.,13.,34.)*q-vec2(.15,2.12)*t+1.04*ripples.x).x;
    float froth=.24*swell.x+.29*chop.x+.2*mix(.5,ripples.x,fine)+.27*mix(.5,spray,fine);
    float trail=smoothstep(.5,.83,stripe.x+.11*curls.x);
    float foam=(edge*(.22+.28*trail)+.29*riffle+.08*shallow)*smoothstep(.52,.764,froth);
    foam+=.28*riffle*trail*smoothstep(.47,.81,spray)*micro+.086*wake;
    float wash=abs(depth-.013-.008*chop.x-.004*sin(t*1.65+stripe.x*6.));
    foam+=.28*(1.-smoothstep(.001,.009,wash))*smoothstep(.32,.76,froth)*fine;
    foam*=.25+.75*smoothstep(.0,.014,depth);
    color=mix(color,vec3(.81,.91,.85)*(.58+.42*sun),min(.84,foam));
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
   }`
 });
}
