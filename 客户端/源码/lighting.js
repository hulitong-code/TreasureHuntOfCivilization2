import * as T from 'three';

// 伊洛秋午。太阳斜照屋坡，天空和黄土二次反射保留背阴面的结构。
const sun=new T.Vector3(-36,35,17);
export function valleyLight(renderer,scene){
 const key=new T.DirectionalLight(0xffe7c9,3.85);
 const sky=new T.HemisphereLight(0xbad8ff,0xe5b87d,1.43);
 const fill=new T.DirectionalLight(0xbcd9ff,.52);
 fill.position.set(12,9,-24);
 scene.add(key,key.target,sky,fill);
 renderer.shadowMap.type=T.PCFSoftShadowMap;
 const lightZ=sun.clone().normalize(),lightX=new T.Vector3().crossVectors(key.up,lightZ).normalize();
 const lightY=new T.Vector3().crossVectors(lightZ,lightX);
 function frame(cx,cz,r){
  const shadow=key.shadow;
  const step=2*r/shadow.mapSize.x;
  const focus=key.target.position.set(cx,0,cz);
  // 平移时将光源中心对齐阴影贴图像素，减少屋檐和细枝边缘的爬动。
  for(const axis of [lightX,lightY]){
   const u=axis.dot(focus);
   focus.addScaledVector(axis,Math.round(u/step)*step-u);
  }
  key.position.copy(focus).add(sun);
  Object.assign(shadow.camera,{left:-r,right:r,top:r,bottom:-r,near:1,far:105});
  shadow.camera.updateProjectionMatrix();
  shadow.bias=-.000026-Math.min(.000085,step*.002);
  shadow.normalBias=Math.min(.024,.0018+step*.9);
 }

 const uniforms={
  image:{value:null},zBuffer:{value:null},texel:{value:new T.Vector2()},
  toView:{value:new T.Matrix4()},toWorld:{value:new T.Matrix4()},
  haze:{value:new T.Vector2()},clock:{value:0}
 };
 const pass=new T.ShaderMaterial({
  uniforms,depthTest:false,depthWrite:false,
  vertexShader:`
   varying vec2 st;
   void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}
  `,
  fragmentShader:`
   varying vec2 st;
   uniform sampler2D image,zBuffer;
   uniform vec2 texel,haze;
   uniform mat4 toView,toWorld;
   uniform float clock;
   vec3 eye(vec2 uv){
    float z=texture2D(zBuffer,uv).r;
    vec4 p=toView*vec4(uv*2.-1.,2.*z-1.,1.);
    return p.xyz/p.w;
   }
   // 使用同一侧连续的深度计算法线，避免背景在房檐轮廓处被错判成暗面。
   vec3 tangentAt(vec3 p,vec2 delta){
    vec3 left=p-eye(st-delta),right=eye(st+delta)-p;
    return abs(left.z)<abs(right.z)?left:right;
   }
   float contact(vec3 p){
    vec3 dx=tangentAt(p,vec2(texel.x,0.));
    vec3 dy=tangentAt(p,vec2(0.,texel.y));
    vec3 n=cross(dx,dy);
    n/=max(length(n),1.e-10);
    float rad=clamp(.195/max(.0001,abs(dy.y)),4.,34.);
    float spin=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*2.4;
    vec2 dir=vec2(cos(spin),sin(spin));
    float sum=0.;
    for(int i=0;i<12;i++){
     float t=(float(i)+.5)/12.;
     vec2 stepUV=round(dir*(1.3+rad*t*t))*texel;
     vec3 v=eye(st+stepUV)-p;
     float d2=dot(v,v);
     float h=dot(v,n)*inversesqrt(max(d2,1.e-9));
     sum+=max(h-.103,0.)*(1.-smoothstep(.003,.062,d2));
     dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    }
    return 1.-min(.46,sum*.132);
   }
   // 沿明暗边界的切线做亚像素采样，保留屋面草纹和石粒等低反差纹理。
   vec3 smoothEdge(){
    vec3 mid=texture2D(image,st).rgb;
    vec2 h=texel*.5;
    const vec3 luma=vec3(.22,.69,.09);
    float a=dot(texture2D(image,st-h).rgb,luma);
    float b=dot(texture2D(image,st+vec2(h.x,-h.y)).rgb,luma);
    float c=dot(texture2D(image,st+h).rgb,luma);
    float d=dot(texture2D(image,st+vec2(-h.x,h.y)).rgb,luma);
    float contrast=max(max(a,b),max(c,d))-min(min(a,b),min(c,d));
    vec2 line=vec2((a+b)-(c+d),(b+c)-(a+d));
    vec2 s=texel*.77*line/max(.001,length(line));
    vec3 aa=.5*(texture2D(image,st-s).rgb+texture2D(image,st+s).rgb);
    // 仅提高面内的局部对比，强轮廓沿切线抗锯齿。亮度增益有界，水面不会产生黑边。
    float lum=dot(mid,luma),delta=lum-.25*(a+b+c+d);
    float detail=clamp(delta/(.035+lum),-.16,.16)*(1.-smoothstep(.066,.21,contrast));
    return mix(mid*(1.+detail*.66),aa,.63*smoothstep(.065,.21,contrast));
   }
   void main(){
    vec3 p=eye(st);
    vec3 rgb=smoothEdge();
    float aerial=smoothstep(haze.x,haze.y,-p.z);
    if(aerial<.999){
     vec3 land=(toWorld*vec4(p,1.)).xyz;
     // 低频云影使用世界坐标，拖动时仍随地形保持相对位置。
     vec2 q=land.xz+land.y*vec2(1.03,-.49)+vec2(.051,.026)*clock;
     float clouds=sin(.58*q.x+.23*q.y+.51*cos(.87*q.y))+
                  .63*sin(.47*q.y-.31*q.x)+.25*cos(1.44*q.x+.65*q.y);
     float shade=smoothstep(.32,1.72,clouds);
     rgb*=mix(vec3(1.),mix(vec3(1.045),vec3(.75,.817,.92),shade)*contact(p),1.-aerial);
    }
    // 雾中朝光方向偏暖，背光方向显出天光的冷色。
    if(aerial>0.){
     vec3 ray=mat3(toWorld)*normalize(p);
     float sunward=smoothstep(.04,1.,dot(ray,normalize(vec3(-36.,35.,17.))));
     rgb+=vec3(.24,.089,.014)*aerial*sunward;
    }
    // 保留苇穗和水面高光的色相，微提深阴影里的蓝光。
    float y=dot(rgb,vec3(.2126,.7152,.0722));
    rgb=mix(vec3(y),rgb,1.025);
    rgb*=mix(vec3(.96,1.035,1.12),vec3(1.04,1.012,.99),smoothstep(.026,.23,y));
    rgb*=mix(.941,1.072,smoothstep(.048,.394,y));
    // 用同一个曝光系数压缩高光，保留暖色稻穗和迎光岩面的色相差异。
    float peak=max(rgb.r,max(rgb.g,rgb.b));
    float hot=max(peak-.67,0.);
    rgb*=(min(peak,.67)+hot/(1.+hot*3.04))/max(peak,.00001);
    gl_FragColor=vec4(rgb,1.);
    #include <colorspace_fragment>
   }
  `
 });
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),pass);
 quad.frustumCulled=false;
 const screen=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const size=new T.Vector2();
 let target;
 function release(){target?.dispose();target=null;uniforms.image.value=uniforms.zBuffer.value=null}
 function draw(camera,quality,time){
  renderer.getDrawingBufferSize(size);
  // 低档位直接绘图。高档位的超采样已由像素倍率完成，只多保留一份颜色和深度。
  if(quality<2||size.x*size.y>9600000||!renderer.extensions.has('EXT_color_buffer_float')){
   release();renderer.render(scene,camera);return;
  }
  if(!target){
   target=new T.WebGLRenderTarget(size.x,size.y,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(size.x,size.y)});
   uniforms.image.value=target.texture;uniforms.zBuffer.value=target.depthTexture;
  }
  target.setSize(size.x,size.y);
  renderer.setRenderTarget(target);
  try{renderer.render(scene,camera)}finally{renderer.setRenderTarget(null)}
  uniforms.toView.value.copy(camera.projectionMatrixInverse);
  uniforms.toWorld.value.copy(camera.matrixWorld);
  uniforms.texel.value.set(1/size.x,1/size.y);
  uniforms.haze.value.set(scene.fog?.near??999,scene.fog?.far??1000);
  uniforms.clock.value=time;
  renderer.render(quad,screen);
 }
 return {key,frame,draw,release};
}
