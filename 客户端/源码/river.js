import * as T from 'three';
import {gravelMap} from './earth.js';

// 河床、流向与镜像均使用世界坐标；各块共享时间，接缝处的相位连续。
// 直接引用共用地表纹理，避免 UniformsUtils 在 JPEG 到达前复制空贴图。
export function createRiver(){
 return new T.ShaderMaterial({
  lights:true,fog:true,
  uniforms:{
   ...T.UniformsUtils.merge([T.UniformsLib.lights,T.UniformsLib.fog]),
   sec:{value:0},gravel:{value:gravelMap()},landingPose:{value:new T.Vector4(0,0,0,0)},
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
   uniform sampler2D gravel,reflectionMap;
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
    float fine=1.-smoothstep(.012,.052,px);
    float micro=1.-smoothstep(.004,.024,px);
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
    vec3 ripples=wave(mat2(10.2,5.6,-2.45,22.5)*q-vec2(.73,3.18)*t+.67*chop.x);
    vec3 wind=wave(mat2(25.1,-13.4,4.62,42.8)*q+vec2(.72,-5.13)*t-.65*ripples.x);
    float rough=.67+.44*stripe.x+.34*riffle;
    vec2 slope=(.30*swell.yz+.39*chop.yz+.38*fine*ripples.yz+.24*micro*wind.yz)*rough;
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
    vec2 bottom=p+min(.066,depth*.56)*slope;
    vec3 sand=texture2D(gravel,mat2(.42,.17,-.17,.42)*bottom).rgb;
    vec3 grit=texture2D(gravel,bottom*1.25).rgb;
    vec3 sediment=mix(sand,grit,.22);
    float focus=1.-smoothstep(.022,.136,abs(.53*chop.x+.47*ripples.x-.49));
    sediment*=vec3(.97,1.24,1.27)*(.92+.36*fine*focus*sun);
    vec3 turquoise=mix(vec3(.02,.243,.231),vec3(.08,.399,.326),shoal);
    vec3 pool=mix(vec3(.003,.055,.104),vec3(.005,.179,.187),smoothstep(.13,.86,basin.x));
    vec3 water=mix(turquoise,pool,smoothstep(.008,.282,optical));
    water*=.68+.37*stripe.x+.29*high;
    vec3 transmission=exp(-vec3(23.,14.,12.)*optical);
    vec3 color=mix(water,sediment,transmission*.91);
    color*=mix(vec3(.41,.55,.64),vec3(1.),sun);

    // 天空菲涅耳反射和镜像投影分开处理。水面的镜像形变来自世界空间波坡，
    // 转动镜头时方向与码头、树木的倒影一起转，透明底让天空留出位置。
    float fresnel=.042+.8*pow(glance,4.);
    vec3 sky=mix(vec3(.18,.43,.625),vec3(.86,.908,.817),.15+.81*glance);
    color=mix(color,sky,(fresnel+.068*high)*(.38+.62*sun));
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
    vec3 halfWay=normalize(eye+normalize(vec3(-.68,.97,.36)));
    float alignment=dot(slope,normalize(halfWay.xz+vec2(.001)));
    float glint=alignment+.31*(high-.5);
    float light=smoothstep(.26,.84,glint);
    float flash=pow(saturate(dot(halfWay,normal)),160.);
    color+=vec3(1.,.912,.69)*sun*(1.-.63*occluded)*(.31*light*light+.72*flash);
    color+=vec3(.39,.64,.65)*(.12*wake+.095*high*high);
    color*=1.-.34*contact;

    // 碎沫沿浅滩下游成束，近岸碎石附近留出透明间隙。
    float edge=1.-smoothstep(.003,.047,depth);
    float spray=wave(mat2(27.,-18.,13.,34.)*q-vec2(.15,2.12)*t+1.04*ripples.x).x;
    float froth=.24*swell.x+.29*chop.x+.2*mix(.5,ripples.x,fine)+.27*mix(.5,spray,fine);
    float trail=smoothstep(.5,.83,stripe.x+.11*curls.x);
    float foam=(edge*(.27+.35*trail)+.46*riffle+.13*shallow)*smoothstep(.48,.735,froth);
    foam+=.44*riffle*trail*smoothstep(.39,.81,spray)+.086*wake;
    color=mix(color,vec3(.81,.91,.85)*(.58+.42*sun),min(.84,foam));
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
   }`
 });
}
