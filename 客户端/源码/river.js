import * as T from 'three';

// 各地块共用同一水面。bed 和 position.y 都是世界高程，水深在三角形内插值。
export function createRiver(){
 return new T.ShaderMaterial({
  lights:true,fog:true,
  uniforms:T.UniformsUtils.merge([T.UniformsLib.lights,T.UniformsLib.fog,{sec:{value:0}}]),
  vertexShader:`
   #include <common>
   #include <shadowmap_pars_vertex>
   #include <fog_pars_vertex>
   attribute float bed;
   varying vec2 riverXZ;
   varying float waterDepth;
   void main(){
    vec4 worldPosition=modelMatrix*vec4(position,1.);
    riverXZ=worldPosition.xz;
    waterDepth=worldPosition.y-bed;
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
   varying vec2 riverXZ;
   varying float waterDepth;

   float hash2(vec2 p){
    vec3 h=fract(p.xyx*vec3(.1031,.11369,.13787));
    h+=dot(h,h.yzx+19.19);
    return fract((h.x+h.y)*h.z);
   }
   // 一次采样同时求波高及两个方向的斜率，斜率用于扰动天光与林影。
   vec3 wave(vec2 p){
    vec2 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
    float a=hash2(i),b=hash2(i+vec2(1.,0.)),c=hash2(i+vec2(0.,1.)),d=hash2(i+1.);
    float k=a-b-c+d;
    return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y,
                6.*f*(1.-f)*(vec2(b-a,c-a)+u.yx*k));
   }

   void main(){
    vec2 p=riverXZ;
    float depth=max(waterDepth,0.);
    float px=max(fwidth(p.x),fwidth(p.y));
    float small=1.-smoothstep(.012,.056,px);
    float micro=1.-smoothstep(.004,.024,px);
    float t=sec;
    float pool=wave(p*vec2(.91,.43)).x;
    float drift=wave(p*vec2(1.7,.94)-vec2(.021,.14)*t).x;
    vec2 q=p+vec2(.24,.085)*(drift-.5)+vec2(-.14,.19)*(pool-.5);
    // 斜交的几层波纹随主河向下游漂移，缩小时逐层滤去小于像素的细浪。
    vec3 a=wave(mat2(1.32,1.15,-.46,5.4)*q-vec2(.17,.82)*t);
    vec3 b=wave(mat2(3.25,-2.1,.51,12.)*q+vec2(.12,-1.34)*t+.76*a.x);
    vec3 c=wave(mat2(8.2,3.9,-.88,24.)*q-vec2(.36,2.1)*t+.81*b.x);
    vec3 d=wave(mat2(19.,-8.,2.6,47.)*q+vec2(.3,-3.7)*t+.68*c.x);
    vec2 slope=.3*a.yz+.47*b.yz+.49*small*c.yz+.38*micro*d.yz;
    float ripple=.35*(a.x-.5)+.38*(b.x-.5)+.3*small*(c.x-.5)+.2*micro*(d.x-.5);
    float shallows=1.-smoothstep(.012,.21,depth);
    float edge=1.-smoothstep(.004,.056,depth);

    // 河心为青绿深水；临岸折射的砂砾和浅滩随水深逐渐隐去。
    vec2 bottom=p+slope*min(.044,depth*.42);
    float sand=wave(bottom*vec2(8.,6.)).x-.5;
    float gravel=wave(bottom*34.).x-.5;
    vec3 bedColor=vec3(.445,.427,.246)*(1.+.31*sand+.38*small*gravel);
    vec3 deep=mix(vec3(.01,.065,.079),vec3(.055,.226,.181),smoothstep(.12,.91,.7*pool+.3*drift));
    vec3 color=mix(deep,vec3(.132,.334,.237),shallows);
    color=mix(color,bedColor,.86*exp(-depth*39.));

    // 实际投影由场景阴影贴图提供，近岸再叠加受波面扭曲的树冠倒影。
    float sun=getShadowMask();
    vec2 reflected=p+vec2(.13,.19)*slope;
    float grove=wave(reflected*vec2(1.87,.9)).x;
    float leaves=wave(reflected*vec2(6.2,3.3)).x;
    float canopy=smoothstep(.39,.72,.72*grove+.28*leaves)*(.12+.74*(1.-smoothstep(.062,.25,depth)));
    color=mix(color,vec3(.028,.086,.042),canopy*.64);
    color*=mix(vec3(.54,.67,.75),vec3(1.),sun);
    color*=1.+ripple*.39;
    float sky=smoothstep(-.35,.78,slope.y+.2*slope.x);
    color=mix(color,vec3(.47,.667,.736),(.024+.16*sky*sky)*(1.-canopy));

    // 迎光一侧的碎金，浅水的碎沫只在局部聚集，避免勾出连续白边。
    float light=slope.y*.85-slope.x*.4+.38*ripple+.18*(drift-.5);
    float flicker=smoothstep(.49,.97,light);
    color+=vec3(1.,.914,.66)*sun*(.09*flicker+.77*flicker*flicker);
    float bubbles=wave(mat2(26.,-24.,17.,36.)*q-vec2(.5,2.3)*t+1.23*c.x).x;
    float froth=.28*a.x+.25*b.x+.47*mix(c.x,bubbles,small)+.14*micro*(d.x-.5);
    float foam=(.115+.86*smoothstep(.48,.79,froth))*edge;
    foam+=.39*shallows*smoothstep(.65,.85,froth);
    color=mix(color,vec3(.87,.922,.796)*(.68+.32*sun),min(foam,.92));
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
   }`
 });
}
