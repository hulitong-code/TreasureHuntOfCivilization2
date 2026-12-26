import * as T from 'three';
import {gravelMap,gravelNormal} from './earth.js';
import {makePlot,cropMaterials,cropAge} from './homeland-crops.js';

// 与地图每 0.1 世界单位一个采样点的地表三角形贴合，避免坡折处沟底被土坡盖住。
function terrainHeight(sample,x,z){
 const a=Math.floor(x*10)/10,b=Math.floor(z*10)/10,u=(x-a)*10,v=(z-b)*10;
 const east=sample(a+.1,b),south=sample(a,b+.1);
 if(u+v<=1)return (1-u-v)*sample(a,b)+u*east+v*south;
 return (u+v-1)*sample(a+.1,b+.1)+(1-v)*east+(1-u)*south;
}

// 每块田、每道沟只生成一次顶点。按锄地、挖沟顺序排列索引，施工中只改绘制范围。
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

function makeDitch(root,ground,canal,mud,water){
 const points=canal.path.map(p=>new T.Vector3(p.x,0,p.z));
 const inlet=canal.inlet;
 if(inlet)points.unshift(new T.Vector3(inlet.x,0,inlet.z));
 // 严格沿劳作队的折线按里程挖掘，不在拐角抄近道。
 const path=new T.CurvePath();
 for(let i=1;i<points.length;i++){
  if(!points[i].equals(points[i-1]))path.add(new T.LineCurve3(points[i-1],points[i]));
 }
 if(!path.curves.length)return null;
 const distance=path.getLength(),steps=Math.ceil(distance/.035);
 if(!steps)return null;
 const head=inlet?points[0].distanceTo(points[1])/distance:0;
 const bank=surface(),stream=surface();
 const wet=new T.Color(0x392113),dry=new T.Color(0x946944);
 const deep=new T.Color(0x396464),shallow=new T.Color(0x78968a);
 // 两侧堆起湿泥，沟底与水面紧贴实际地表。
 const section=[[-.113,-.003],[-.096,.024],[-.079,.043],[-.055,.036],[-.04,.012],[0,.007],
                [.04,.012],[.055,.036],[.079,.043],[.096,.024],[.113,-.003]];
 for(let i=0;i<=steps;i++){
  const t=i/steps,s=t*distance;
  const p=path.getPoint(t),dir=path.getTangent(t);
  const width=1+.055*Math.sin(13*s)+.071*Math.cos(22*s);
  for(const [side,h] of section){
   const offset=side*width;
   const x=p.x+dir.z*offset,z=p.z-dir.x*offset;
   const height=h*(1+.16*Math.cos(s*43+side*29)+.1*Math.sin(s*79+side*101));
   bank.point(x,ground(x,z)+height+.003,z,wet.clone().lerp(dry,Math.max(0,height*18)));
  }
  for(const side of [-1,0,1]){
   const offset=side*.047*width;
   const x=p.x+dir.z*offset,z=p.z-dir.x*offset;
   stream.point(x,ground(x,z)+.022,z,side?shallow:deep,side,s);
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
 levees.name='沟岸';flow.name='渠水';
 return p=>{
  reveal(levees,head+(1-head)*p,6*(section.length-1));
  reveal(flow,p<1?0:p,12);
 };
}

export function createFarm(scene,sample){
 const ground=(x,z)=>terrainHeight(sample,x,z);
 const root=new T.Group();
 root.name='河畔田垄';
 const mud=new T.MeshStandardMaterial({
  map:typeof document==='undefined'?null:gravelMap(),
  normalMap:typeof document==='undefined'?null:gravelNormal(),
  normalScale:new T.Vector2(.84,-.84),vertexColors:true,roughness:.97
 });
 if(mud.map) mud.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 grit=texture2D(map,vMapUv).rgb;
   float damp=1.-smoothstep(.054,.182,vColor.r);
   vec3 clods=texture2D(map,vMapUv*.43).rgb;
   diffuseColor.rgb*=clamp(.24+dot(grit,vec3(1.15,2.,.59)),.37,1.84);
   diffuseColor.rgb*=clamp(.63+2.17*clods.g,.71,1.43);
   diffuseColor.rgb+=vec3(.06,.051,.044)*smoothstep(.21,.38,clods.g);
  `).replace('#include <roughnessmap_fragment>',`
   float roughnessFactor=mix(.94,.42+.33*grit.g,damp);
  `);
 };
 const water=new T.MeshStandardMaterial({vertexColors:true,roughness:.28});
 const clock={value:0},crops=cropMaterials(mud.map,clock,mud.normalMap);
 water.onBeforeCompile=shader=>{
  shader.uniforms.flowTime=clock;
  shader.uniforms.channelBed={value:mud.map};
  shader.vertexShader='varying vec2 channel;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n channel=uv;');
  shader.fragmentShader='varying vec2 channel;\nuniform float flowTime;\nuniform sampler2D channelBed;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float along=channel.y-.21*flowTime;
   float across=channel.x+.13*sin(14.*channel.y+flowTime);
   float edge=smoothstep(.45,1.,abs(channel.x));
   float phase=97.*along+sin(31.*along+across*3.)+1.5*sin(7.*across+5.*along);
   float fine=1.-smoothstep(.84,2.87,fwidth(phase));
   float wave=cos(phase)*.37*fine+.34*sin(39.*along+6.*across)+.29*cos(6.*across-17.*along);
   vec2 bedUV=vec2(.047*channel.x,channel.y)+.009*vec2(wave,fine*sin(phase));
   vec3 sand=texture2D(channelBed,bedUV*.84).rgb;
   float glint=smoothstep(.39,.88,wave);
   diffuseColor.rgb*=vec3(.65,1.03,1.12)*(.98+.2*wave);
   diffuseColor.rgb=mix(diffuseColor.rgb,sand*vec3(.73,.98,1.17),.14+.48*edge);
   diffuseColor.rgb+=vec3(.28,.32,.3)*glint*(1.-.72*edge);
  `).replace('#include <roughnessmap_fragment>',`
   float roughnessFactor=.24+.17*edge+.14*(1.-fine);
  `);
 };
 const live=new Map();
 let frame=0,lod=2;
 // 正在行军的农耕者尚未破土。取消并移除中间田块时，其余田按对象复用网格。
 function show(item,progress,view){
  let entry=live.get(item),age=0;
  if(!item.path){
   age=cropAge(item,progress,clock.value);
   if(view){
    if(Math.abs(item.x-view.x)>view.w/2+.85)return;
    const z=item.z-(view.depth?view.rise/view.depth*sample(item.x,item.z):0);
    if(Math.abs(z-view.z)>view.h/2+1.12)return;
   }
   if(entry&&entry.lod!==lod){remove(item,entry);entry=null}
  }
  if(!(progress>0))return;
  if(!entry){
   const group=new T.Group();
   group.name=item.path?'引水沟':'农田';
   const draw=item.path?makeDitch(group,ground,item,mud,water)
    :makePlot(group,ground,item,crops,lod,surface);
   if(!draw)return;
   root.add(group);
   entry={group,draw,lod};live.set(item,entry);
  }
  entry.frame=frame;
  if(entry.progress!==progress||entry.age!==age){
   entry.draw(progress,age);entry.progress=progress;entry.age=age;
  }
 }
 function remove(item,{group}){
  group.removeFromParent();
  for(const mesh of group.children)mesh.geometry.dispose();
  live.delete(item);
 }
 scene.add(root);
 return {
  update(layout,view){
   clock.value=layout.time??0;
   // 视野变化跨过缓冲区才切换细节，远离视野的田块立即释放几何体。
   const span=view?.w??0;
   lod=span<(lod===2?7.5:6.5)?2:span<(lod===0?16:18)?1:0;
   frame++;
   for(const t of [layout,...(layout.outposts??[])]){
    for(let i=0;i<t.plots.length;i++)show(t.plots[i],t.fields[i],view);
   }
   for(const canal of layout.canals??[])show(canal,canal.progress);
   for(const [item,entry] of live)if(entry.frame!==frame)remove(item,entry);
  },
  dispose(){
   root.removeFromParent();
   for(const [item,entry] of live)remove(item,entry);
   mud.dispose();crops.soil.dispose();crops.leaf.dispose();crops.depth.dispose();water.dispose();
  }
 };
}
