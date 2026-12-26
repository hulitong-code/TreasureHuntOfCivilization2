import * as T from 'three';

// 树干沿多段生长线变细。末梢的叶簇用起伏、下垂的三角面扇搭出有体积的树冠。
// 支干、树冠主体和细枝分三段写入索引，缩放时仅切换可见区间，不重建林带。
const tau=2*Math.PI;
const axis=new T.Vector3(0,1,0);

// 两种树冠都以朝上的簇法线为基准。叶尖薄，透出暖光，密集处保留深绿。
// 脱离叶簇的枝干沿纵向纹理起伏，不接受透光项。
export function leafLight(shader,atlasWithBark=false){
 shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`
  #include <normal_fragment_begin>
  ${atlasWithBark?'if (vMapUv.y>.75 || vMapUv.x<.5) {':''}
   normal*=faceDirection;
   float thin=smoothstep(.067,.34,diffuseColor.g);
   vec3 sunlight=normalize(mat3(viewMatrix)*vec3(-.68,.67,.32));
   float wrap=1.-smoothstep(.04,.77,dot(normal,sunlight));
   diffuseColor.rgb*=mix(vec3(.83,.9,.98),vec3(1.085,1.03,.95),thin);
   totalEmissiveRadiance+=diffuseColor.rgb*(.054+thin*wrap*.24)*vec3(1.14,1.,.72);
  ${atlasWithBark?'}':''}
 `);
}
function treeGeometry(pine,variant,rand){
 const positions=[],normals=[],colors=[],coords=[],weight=[],indices=[[],[],[]];
 const v=(x,y,z)=>new T.Vector3(x,y,z);
 const polar=(r,a,y)=>v(r*Math.cos(a),y,r*Math.sin(a));
 const wood=new T.Color().setRGB(1.1,1.04,.99);
 const leaf=new T.Color().setRGB(1,1,1);
 const light=v(-.56,.72,.41);
 const next=()=>positions.length/3;
 const wind=(p,flutter)=>Math.max(0,p.y-.12)**1.72*(.53+flutter*.73);
 function add(p,N,tint,bright,tile,u,w,flutter=0){
  positions.push(p.x,p.y,p.z);
  normals.push(N.x,N.y,N.z);
  colors.push(tint.r*bright,tint.g*bright,tint.b*bright);
  coords.push((tile%4+.019+u*.962)*.25,(3-Math.floor(tile/4)+.019+w*.962)*.25);
  weight.push(wind(p,flutter));
 }
 function branch(a,b,r1,r2,level=0,sides=4){
  const dir=b.clone().sub(a).normalize();
  const u=v(0,0,1).cross(dir).normalize(),w=dir.clone().cross(u);
  const start=next();
  for(let j=0;j<=sides;j++){
   const theta=(j%sides)/sides*tau;
   const n=u.clone().multiplyScalar(Math.cos(theta)).addScaledVector(w,Math.sin(theta)).normalize();
   const flute=.965+.081*Math.sin(theta*2+variant*1.62);
   add(a.clone().addScaledVector(n,r1*flute),n,wood,(a.y<=0?.45:.69)*flute,6,j/sides,0);
   add(b.clone().addScaledVector(n,r2*flute),n,wood,.86*flute,6,j/sides,1);
   if(j){
    const i=start+j*2;
    indices[level].push(i-2,i,i+1,i-2,i+1,i-1);
   }
  }
 }
 function plume(center,angle,width,length,rake,tile,lum,level=0){
  const n=level===2?5:pine?8:6;
  const start=next(),radius=pine?.39:.36;
  const radial=polar(1,angle,0),tangent=polar(1,angle+Math.PI/2,0);
  const crown=center.clone();crown.y+=width*radius;
  const skyNormal=radial.clone().multiplyScalar(.28);skyNormal.y=.96;
  add(crown,skyNormal,leaf,lum*1.12,tile,.5,.5,.23);
  for(let j=0;j<n;j++){
   const a=tau*j/n,dx=Math.cos(a),dz=Math.sin(a);
   const arc=.8+rand()*.42;
   const p=center.clone().addScaledVector(radial,dx*length*arc).addScaledVector(tangent,dz*width*arc);
   p.y+=length*(dx*rake+(rand()-.55)*.64);
   const N=radial.clone().multiplyScalar(dx*.58+.28).addScaledVector(tangent,dz*.52);
   N.y=.64-rake*.28;N.normalize();
   const side=.8+.21*dx+.17*N.dot(light);
   add(p,N,leaf,lum*side*(.86+.24*rand()),tile,.5+.49*dz,.5+.49*dx,.62+.33*dx);
   indices[level].push(start,start+1+(j+1)%n,start+1+j);
  }
 }
 // 阔叶树的冠层由多个不对称冠团搭接。中间冠团负责远景轮廓，外侧枝叶
 // 从顶面绕至背光的下缘，近景再穿插独立的细枝叶片，避免横向的薄片感。
 function clump(center,a,R,vertical,tile,brightness){
  const n=7,first=next(),turn=rand()*tau;
  const u=polar(1,a,0),v=polar(1,a+Math.PI/2,0);
  const rx=R*(.88+.36*rand()),rz=R*(.79+.33*rand()),ry=R*vertical;
  const pos=(x,y,z)=>{
   const p=center.clone().addScaledVector(u,x*rx).addScaledVector(v,z*rz);
   p.y+=y*ry;
   return p;
  };
  const normal=(x,y,z)=>{
   const N=u.clone().multiplyScalar(x+.26).addScaledVector(v,z);
   N.y=y+.65;return N.normalize();
  };
  const leafAt=(x,y,z,h,l,k,scale)=>{
   add(pos(x,y,z),normal(x,h,z),leaf,brightness*l,tile,.5+scale*z,.5+scale*x,k);
  };
  leafAt(.08,.63,-.07,1,.96,.39,.45);
  for(let j=0;j<n;j++){
   const b=turn+tau*j/n,r=.83+rand()*.19;
   leafAt(Math.cos(b)*r,-.33+.8*rand(),Math.sin(b)*r,.13,.58+.37*rand(),.62,.49);
   const i=first+1+j,k=first+1+(j+1)%n;
   indices[0].push(first,k,i);
  }
  // 沿每个冠团分叉，独立映射贴图，近景下保持叶片形状。
  for(let j=0;j<7;j++){
   const theta=a+turn+j*2.39996;
   const elevation=[-.28,.19,-.16,.15,-.25,.44,.04][j]+rand()*.22;
   const c=center.clone().add(polar(R*((j===5?.17:.51)+.23*rand()),theta,elevation*ry));
   const size=R*(j<3?.70:.54)*(rand()*.39+.79);
   const tilt=rand()*1.25-.96+(j===5?.58:0);
   plume(c,theta+rand()-.5,size,size*(.99+rand()*.26),tilt,
     (tile+j)%4,brightness*(.78+elevation*.36),j<3?1:2);
  }
 }
 const lean=polar(.02+.047*rand(),rand()*tau,0);
 const trunk=t=>lean.clone().multiplyScalar(t).add(v(.014*Math.sin(6*t),t,.019*Math.sin(t*4.2)));
 const width=pine?[.98,1.1,.81][variant]:[.94,1.08,.8][variant];
 const height=pine?[1.05,.97,1.14][variant]:[1,.91,1.09][variant];
 const foot=trunk(-.095),knee=trunk(.17),fork=trunk(.34),top=trunk(.964*height);
 branch(foot,knee,.053,.03,0,6);
 branch(knee,fork,.031,.025,0,6);
 branch(fork,top,.025,.005,0,5);
 const joint=y=>y<=fork.y?knee.clone().lerp(fork,(y-knee.y)/(fork.y-knee.y)):
   fork.clone().lerp(top,(y-fork.y)/(top.y-fork.y));
 for(let j=0;j<5;j++){
  const a=tau*(j+.2*rand())/5;
  branch(trunk(.086),polar(.084+rand()*.043,a,-.026),.021,.006,2,4);
 }
 if(!pine){
  const turn=rand()*tau;
  const stems=[5,6,5][variant],base=[.43,.37,.51][variant];
  for(let i=0;i<stems;i++){
   const a=turn+2.39996*i+(rand()-.5)*.82;
   const lift=base+.26*rand();
   const root=joint(.21+.15*rand());
   const d=width*(.17+.13*rand());
   const elbow=root.clone().add(polar(d*.59,a+.38*rand(),(lift-root.y)*.54));
   const end=elbow.clone().add(polar(d*.41,a,lift-elbow.y));
   branch(root,elbow,.018,.012,0,4);
   branch(elbow,end,.013,.005,0,3);
   const s=(.83+.3*rand())*width;
   clump(end,a,.219*s,.76+rand()*.46,i%4,.38+.96*lift);
   const fork=end.clone().add(polar(.129*s,a+1.47,.09+.13*rand()));
   branch(elbow,fork,.01,.005,1,3);
   clump(fork,a+1.12,.174*s,.81+rand()*.35,(i+1)%4,.55+.87*lift);
   const lower=end.clone().add(polar(.161*s,a-1.24,.087-.15*rand()));
   branch(elbow,lower,.009,.004,2,3);
   plume(lower,a-.85,s*.141,s*.129,-.88+rand()*.96,(i+2)%4,.44+.71*lift,2);
  }
  clump(joint(height*.85),turn,.215*width,1.04,variant,1.13);
  clump(joint(height*.73),turn+2,.21*width,.94,1,.89);
 }else{
  const lower=.25;
  const count=[18,19,16][variant];
  const angle=rand()*tau;
  for(let i=0;i<count;i++){
   const t=(i+rand()*.87)/count;
   const a=angle+2.39996*i+rand()*.5;
   const y=(lower+(.959-lower)*t)*height;
   const d=width*(.73+.46*rand())*.239*(1-t*.88);
   const root=joint(y+(.059-.118*t));
   const arm=root.clone().add(polar(d*.5,a+.19,(y-root.y)*.55));
   const tip=root.clone().add(polar(d,a,y-root.y));
   const scale=width*(.81+.42*rand())*(.206-.139*t);
   const brightness=.6+.63*t;
   const tile=4+i%2;
   const tilt=-.79+rand()*.42+.71*t;
   branch(root,arm,.011,.0085,i%2?1:0,3);
   branch(arm,tip,.009,.0035,1,3);
   plume(tip,a,scale*.95,scale*1.19,tilt,tile,brightness);
   const side=i%2?1:-1;
   const fork=tip.clone().add(polar(scale*.72,a+side*1.63,(rand()-.47)*scale));
   branch(arm,fork,.008,.0028,2,3);
   plume(fork,a+side*.86,scale*.66,scale*.74,tilt-.43,tile,brightness*.95,1);
   const outer=tip.clone().add(polar(scale*.55,a-.67*side,scale*.23));
   plume(outer,a-side*.77,scale*.63,scale*.71,tilt+.58,tile,brightness*1.06,2);
  }
  const leader=joint(.934*height);
  for(let i=0;i<3;i++){
   const a=angle+i*2.1;
   const p=leader.clone().add(polar(.033,a,.03*rand()));
   plume(p,a,.084,.13,.3-.65*rand(),4,1.17,i===2?1:0);
  }
 }
 const g=new T.BufferGeometry();
 for(const [name,data,size] of [['position',positions,3],['normal',normals,3],['color',colors,3],['uv',coords,2],['sway',weight,1]])
  g.setAttribute(name,new T.Float32BufferAttribute(data,size));
 g.setIndex(indices.flat());
 g.userData.ranges=[indices[0].length,indices[0].length+indices[1].length,g.index.count];
 g.computeBoundingSphere();g.boundingSphere.radius+=.05;
 return g;
}

export function createForest(texture,breeze,seeded){
 const shapes=Array.from({length:6},(_,i)=>treeGeometry(i>2,i%3,seeded('枝叶'+i)));
 const opts={map:texture,side:T.DoubleSide,alphaTest:.34};
 const material=new T.MeshLambertMaterial({...opts,vertexColors:true});
 material.shadowSide=T.DoubleSide;
 const depth=new T.MeshDepthMaterial({...opts,depthPacking:T.RGBADepthPacking});
 const wind=shader=>{
  shader.uniforms.gust=breeze;
  shader.vertexShader='attribute float sway;\nuniform float gust;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 root=instanceMatrix[3].xyz;
   float beat=dot(root.xz,vec2(1.46,.74)) + gust*1.67;
   float curl=dot(position,vec3(6.,9.,3.)) + gust*3.07 + beat;
   vec2 push=(vec2(.021,.008)*sin(beat)+vec2(.006,-.004)*cos(beat*2.39)+vec2(.003,.005)*sin(curl))*sway;
   transformed.xz+=push * mat2(instanceMatrix[0].xz,instanceMatrix[2].xz);
  `);
 };
 material.onBeforeCompile=shader=>{
  wind(shader);
  leafLight(shader,true);
 };
 depth.onBeforeCompile=wind;
 const rot=new T.Quaternion(),scale=new T.Vector3(),base=new T.Vector3();
 const matrix=new T.Matrix4(),tone=new T.Color(),cam=new T.Vector3(),here=new T.Vector3();
 function choose(renderer,mesh,camera,g){
  const ranges=g.userData.ranges;
  const d=camera.isPerspectiveCamera?cam.setFromMatrixPosition(camera.matrixWorld).distanceTo(here.copy(mesh.boundingSphere.center).applyMatrix4(mesh.matrixWorld)):1;
  const pixelSpan=renderer.domElement.height*camera.projectionMatrix.elements[5]*.5/d;
  g.setDrawRange(0,ranges[pixelSpan>90?2:pixelSpan>36?1:0]);
 }
 function grow(group,trees,sample,seed){
  if(!trees.length)return;
  const rand=seeded(seed+'-forest');
  const bins=shapes.map(()=>[]);
  for(const p of trees){
   const y=sample(p.x,p.z);
   if(y<.116)continue;
   bins[(p.pine?3:0)+Math.floor(rand()*3)].push({...p,y});
  }
  for(const [k,items] of bins.entries()){
   if(!items.length)continue;
   const mesh=new T.InstancedMesh(shapes[k],material,items.length);
   mesh.name=k>=3?'松柏':'阔叶林';
   // 保留每个实例原生的树根坐标。读取 GPU 矩阵会损失精度，和铺路时查询的树对不上。
   if(!group.userData.trees)mesh.userData.treeRoots=items;
   for(let i=0;i<items.length;i++){
    const {x,y,z,r,pine}=items[i];
    const autumn=T.MathUtils.clamp(.44+.29*Math.sin(.84*x+.71*z)+.26*Math.cos(1.5*z-.39*x),0,1);
    const type=rand();
    if(pine)tone.setRGB(.62+.27*rand()+.2*autumn,.73+.31*rand(),.79+.35*rand());
    else if(type<.064*autumn)tone.setRGB(1.31,.4,.24);
    else if(type<.34*autumn)tone.setRGB(1.17,.77,.5);
    else if(type<.58)tone.setRGB(.46+.21*autumn,.73+.21*rand(),.74+.26*rand());
    else tone.setRGB(.71+.36*autumn,.78+rand()*.28,.61+.29*rand());
    tone.multiplyScalar(.77+.41*rand());
    const girth=r*(.85+.39*rand());
    scale.set(girth,r*(.85+.29*rand()),girth*(.75+.44*rand()));
    matrix.compose(base.set(x,y,z),rot.setFromAxisAngle(axis,tau*rand()),scale);
    // 沿树干高度产生轻微的偏冠，根部位置与接触阴影保持一致。
    const lean=pine?.055:.109;
    matrix.elements[4]+=r*lean*Math.sin(36*x-47*z);
    matrix.elements[6]+=r*lean*Math.cos(23*x+31*z);
    mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tone);
   }
   mesh.computeBoundingSphere();
   mesh.castShadow=mesh.receiveShadow=true;
   mesh.customDepthMaterial=depth;
   mesh.onBeforeShadow=(renderer,obj,camera,shadowCamera,g)=>choose(renderer,obj,camera,g);
   mesh.onBeforeRender=(renderer,scene,camera,g)=>choose(renderer,mesh,camera,g);
   group.add(mesh);
  }
 }
 return {grow,dispose(){for(const s of shapes)s.dispose();material.dispose();depth.dispose()}};
}
