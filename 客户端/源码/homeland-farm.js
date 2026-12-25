import * as T from 'three';
import {gravelMap} from './earth.js';

// 顶点只在开局时生成。按锄地、挖沟顺序排列索引，施工中只改绘制范围。
function surface(){
 const positions=[],colors=[],uv=[],indices=[];
 return {
  point(x,y,z,color,u=x,v=z){
   positions.push(x,y,z);
   colors.push(color.r,color.g,color.b);
   uv.push(u,v);
   return positions.length/3-1;
  },
  quad(a,b,c,d){indices.push(a,b,c,b,d,c)},
  triangle(a,b,c){indices.push(a,b,c)},
  build(root,material,shadows=true){
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
   geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   geo.setIndex(indices);
   geo.computeVertexNormals();
   const mesh=new T.Mesh(geo,material);
   mesh.receiveShadow=true;
   mesh.castShadow=shadows;
   mesh.visible=false;
   root.add(mesh);
   return mesh;
  }
 };
}

function reveal(mesh,progress,step){
 const geo=mesh.geometry;
 const count=Math.floor(T.MathUtils.clamp(progress,0,1)*geo.index.count/step)*step;
 mesh.visible=count>0;
 geo.setDrawRange(0,count);
}

function makePlot(root,ground,plot,mud,leaf,seed){
 const {x,z,w,d,angle=0}=plot,cos=Math.cos(angle),sin=Math.sin(angle);
 const earth=surface(),plants=surface();
 const rows=Math.max(3,Math.round(d/.2)),across=10;
 const holes=Math.max(4,Math.round(w/.15)),cols=holes*6,stride=cols+1;
 const hollow=new T.Color(0x40281a),crest=new T.Color(0x91663e);
 const stem=new T.Color(0x425320),tip=new T.Color(0xafcf52);
 function random(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 }
 function sprout(px,py,pz){
  const spin=random()*6.28,size=.081+.055*random();
  for(let i=0;i<5;i++){
   const a=spin+i*2.4,c=Math.cos(a),s=Math.sin(a);
   const h=size*(1-i*.1),r=size*(.19+i*.15),b=.012+random()*.008;
   const green=stem.clone().lerp(tip,.3+random()*.42);
   const base=plants.point(px,py-.009,pz,stem);
   const left=plants.point(px+c*r*.37-s*b,py+h*.75,pz+s*r*.37+c*b,green);
   const right=plants.point(px+c*r*.37+s*b,py+h*.75,pz+s*r*.37-c*b,green);
   const end=plants.point(px+c*r,py+h,pz+s*r,green.clone().lerp(tip,.64));
   plants.triangle(base,left,right);
   plants.triangle(right,left,end);
  }
 }
 for(let j=0;j<=rows*across;j++){
  const t=j/(rows*across)-.5;
  const ridge=Math.sin(j*Math.PI/across)**2;
  for(let i=0;i<=cols;i++){
   const s=i/cols-.5;
   const corner=Math.max(0,Math.abs(t)-.4)*(2*s)**3;
   const u=s*(w-.038)-corner*.59+Math.sin(t*32)*.014+(random()-.5)*.012;
   const v=t*(d-.046)+Math.sin(s*12+t*7)*.014+Math.cos(s*25)*.006+(random()-.5)*.01;
   const px=x+cos*u+sin*v,pz=z-sin*u+cos*v;
   const edge=Math.min(i,cols-i,j,rows*across-j);
   const pit=Math.sin(i*Math.PI/6)**6*ridge*ridge;
   const level=edge===1 ? .52 : ridge*(.84+random()*.19)-pit*.72;
   const py=ground(px,pz)+(edge===0 ? -.002 : .011+.041*level+.006*random());
   const soil=hollow.clone().lerp(crest,Math.min(1,.09+level*.98)).multiplyScalar(.57+.8*random());
   earth.point(px,py,pz,soil);
   if(j%across===across/2&&i%6===3&&random()>.085) sprout(px,py,pz);
  }
 }
 // 一垄锄至尽头，掉头接着锄相邻的垄。
 for(let row=0;row<rows;row++){
  for(let col=0;col<cols;col++){
   const i=row%2?cols-1-col:col;
   for(let j=0;j<across;j++){
    const k=(row*across+j)*stride+i;
    earth.quad(k,k+stride,k+1,k+stride+1);
   }
  }
 }
 const soilMesh=earth.build(root,mud),sprouts=plants.build(root,leaf);
 return p=>{
  reveal(soilMesh,p,across*6);
  sprouts.visible=p>=1;
 };
}

function makeDitch(root,ground,ditch,mud,water){
 const path=new T.CatmullRomCurve3(ditch.map(p=>new T.Vector3(p.x,0,p.z)));
 const distance=path.getLength(),steps=Math.ceil(distance/.035);
 if(!steps)return null;
 const bank=surface(),stream=surface();
 const wet=new T.Color(0x392113),dry=new T.Color(0x946944);
 const deep=new T.Color(0x396464),shallow=new T.Color(0x78968a);
 // 两侧堆起湿泥，沟底与水面紧贴实际地表。
 const section=[[-.113,-.003],[-.096,.024],[-.079,.043],[-.055,.036],[-.04,.012],[0,.007],
                [.04,.012],[.055,.036],[.079,.043],[.096,.024],[.113,-.003]];
 for(let i=0;i<=steps;i++){
  const t=i/steps,s=t*distance,p=path.getPointAt(t),dir=path.getTangentAt(t);
  const width=1+.055*Math.sin(13*s)+.071*Math.cos(22*s);
  for(const [side,h] of section){
   const offset=side*width;
   const x=p.x+dir.z*offset,z=p.z-dir.x*offset;
   const height=h*(1+.16*Math.cos(s*43+side*29)+.1*Math.sin(s*79+side*101));
   bank.point(x,ground(x,z)+height,z,wet.clone().lerp(dry,Math.max(0,height*18)));
  }
  for(const side of [-1,0,1]){
   const offset=side*.047*width;
   const x=p.x+dir.z*offset,z=p.z-dir.x*offset;
   stream.point(x,ground(x,z)+.019,z,side?shallow:deep,side,s);
  }
  if(i===0)continue;
  const n=section.length;
  for(let j=0;j<n-1;j++){
   const k=(i-1)*n+j;
   bank.quad(k,k+n,k+1,k+n+1);
  }
  for(let j=0;j<2;j++){
   const k=(i-1)*3+j;
   stream.quad(k,k+3,k+1,k+4);
  }
 }
 const levees=bank.build(root,mud),flow=stream.build(root,water,false);
 return p=>{
  reveal(levees,p,6*(section.length-1));
  reveal(flow,p,12);
 };
}

export function createFarm(scene,ground,plots,ditch){
 const root=new T.Group();
 root.name='河畔田垄';
 const mud=new T.MeshStandardMaterial({
  map:typeof document==='undefined'?null:gravelMap(),vertexColors:true,roughness:.97
 });
 if(mud.map) mud.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 grit=texture2D(map,vMapUv).rgb;
   diffuseColor.rgb*=clamp(.24+dot(grit,vec3(1.15,2.,.59)),.37,1.84);
  `);
 };
 const leaf=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.84});
 const water=new T.MeshStandardMaterial({vertexColors:true,roughness:.28});
 const clock={value:0};
 water.onBeforeCompile=shader=>{
  shader.uniforms.flowTime=clock;
  shader.vertexShader='varying vec2 channel;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n channel=uv;');
  shader.fragmentShader='varying vec2 channel;\nuniform float flowTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float along=channel.y-.29*flowTime;
   float across=channel.x+.18*sin(14.*channel.y+flowTime);
   float phase=127.*along+sin(41.*along+across*3.)+1.5*sin(8.*across+5.*along);
   float wave=cos(phase)*.37+.34*sin(49.*along+11.*across)+.29*cos(7.*across-22.*along);
   float glint=smoothstep(.38,.82,wave);
   diffuseColor.rgb*=.95+.19*wave;
   diffuseColor.rgb+=vec3(.22,.24,.21)*glint*(1.-abs(channel.x));
  `);
 };
 const fields=plots.map((plot,i)=>makePlot(root,ground,plot,mud,leaf,926+i));
 const channel=ditch?.length>1?makeDitch(root,ground,ditch,mud,water):null;
 scene.add(root);
 return {
  update(progress,drain,time){
   clock.value=time;
   for(let i=0;i<fields.length;i++)fields[i](progress[i]??0);
   if(channel)channel(drain);
  },
  dispose(){
   root.removeFromParent();
   root.children.forEach(mesh=>mesh.geometry.dispose());
   mud.dispose();leaf.dispose();water.dispose();
  }
 };
}
