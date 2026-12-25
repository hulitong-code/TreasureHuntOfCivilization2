import * as T from 'three';

// 在水位以下放置镜像相机，使用斜近裁面剔除水底，正交与透视镜头共用。
// 反射低频更新，主画面的水波、泡沫和阴影仍逐帧计算。
export function riverMirror(surface,level){
 const viewPlane=new T.Plane(),surfaceNormal=new T.Vector3(0,1,0);
 const plane=new T.Vector4(),farCorner=new T.Vector4(),target=new T.Vector3(),look=new T.Vector3();
 const savedColor=new T.Color(),cameraMatrix=new T.Matrix4(),projection=new T.Matrix4();
 const ortho=new T.OrthographicCamera(),perspective=new T.PerspectiveCamera();
 const bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
 const size=new T.Vector2(),frustum=new T.Frustum(),vp=new T.Matrix4();
 let buffer=null,last=-Infinity,previousLens;
 const uniforms=surface.uniforms;
 function update(renderer,scene,camera,quality,patches){
  camera.updateMatrixWorld();
  if(!quality){uniforms.reflectStrength.value=0;return}
  vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(vp);
  let visible=false;
  for(const p of patches.values()){
   const water=p.userData.water;
   if(water&&frustum.intersectsObject(water)){visible=true;break}
  }
  if(!visible){uniforms.reflectStrength.value=0;return}
  const now=performance.now(),close=camera.isPerspectiveCamera;
  renderer.getDrawingBufferSize(size);
  const cap=[0,448,768,1664][quality],scale=Math.min(.62,cap/Math.max(size.x,size.y));
  size.multiplyScalar(scale).floor().max(new T.Vector2(1,1));
  if(!buffer){
   buffer=new T.WebGLRenderTarget(size.x,size.y,{depthBuffer:true,generateMipmaps:false});
   buffer.texture.name='渭水 · 岸景反射';
   uniforms.reflectionMap.value=buffer.texture;
  }
  const moved=previousLens!==camera||!cameraMatrix.equals(camera.matrixWorld)||!projection.equals(camera.projectionMatrix);
  const interval=quality===3?80:quality===1?345:close?100:210;
  if(buffer.width!==size.x||buffer.height!==size.y)buffer.setSize(size.x,size.y);
  else if(!moved&&now-last<interval&&uniforms.reflectStrength.value>0)return;
  last=now;previousLens=camera;cameraMatrix.copy(camera.matrixWorld);projection.copy(camera.projectionMatrix);
  const mirror=close?perspective:ortho;
  mirror.copy(camera,false);mirror.layers.set(0);
  camera.getWorldDirection(look);
  mirror.position.y=2*level-camera.position.y;look.y*=-1;
  mirror.up.set(0,1,0).applyQuaternion(camera.quaternion);mirror.up.y*=-1;
  mirror.lookAt(target.copy(mirror.position).add(look));
  mirror.updateMatrixWorld(true);
  // 将世界空间转成反射图坐标，片元着色器再根据水面斜率扰动。
  const M=mirror.projectionMatrix;
  uniforms.reflectionMatrix.value.copy(bias).multiply(M).multiply(mirror.matrixWorldInverse);
  viewPlane.set(surfaceNormal,-level-.002).applyMatrix4(mirror.matrixWorldInverse);
  plane.set(...viewPlane.normal.toArray(),viewPlane.constant);
  farCorner.set(Math.sign(plane.x),Math.sign(plane.y),1,1).applyMatrix4(mirror.projectionMatrixInverse);
  const k=plane.dot(farCorner);
  if(k<=1e-5){uniforms.reflectStrength.value=0;return}
  plane.multiplyScalar(2/k);
  const e=M.elements;
  e[2]=plane.x-e[3];e[6]=plane.y-e[7];e[10]=plane.z-e[11];e[14]=plane.w-e[15];
  mirror.projectionMatrixInverse.copy(M).invert();
  const original=renderer.getRenderTarget(),bg=scene.background;
  const shadow=renderer.shadowMap.autoUpdate,alpha=renderer.getClearAlpha();
  renderer.getClearColor(savedColor);
  try{
   scene.background=null;renderer.setClearColor(0,0);
   renderer.shadowMap.autoUpdate=false;
   renderer.setRenderTarget(buffer);
   renderer.render(scene,mirror);
   uniforms.reflectStrength.value=1;
  }finally{
   renderer.setRenderTarget(original);renderer.setClearColor(savedColor,alpha);
   renderer.shadowMap.autoUpdate=shadow;scene.background=bg;
  }
 }
 return {update,dispose(){buffer?.dispose();buffer=null}};
}
