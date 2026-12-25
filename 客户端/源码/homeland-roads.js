import * as T from 'three';
import {gravelMap} from './earth.js';
import {roadHalfWidth} from './homeland-march.js';

const {sin,cos}=Math,smooth=T.MathUtils.smoothstep;
// 半幅断面依次为路脊、轮辙、土肩和融入草皮的边沿。
// 每一行分别是横向位置、离地高度、泥土明度和覆盖率。
const half=[
 [0,.019,1,.94],[.28,.018,1.08,.97],[.39,.018,1.12,.99],
 [.47,.010,.71,1],[.56,.009,.75,1],[.65,.017,1.06,.96],
 [.79,.015,.92,.86],[.94,.011,.83,.57],[1.09,.007,.73,0]
];
const profile=[...half.slice(1).reverse().map(([u,...rest])=>[-u,...rest]),...half];
const stride=profile.length,indicesPerRow=6*(stride-1);

// 与 homeland-landscape 每块宽 8、分 80 段的地表采用同一三角形插值。
// 在折坡处贴合可见地表，避免低洼的车辙被山坡盖住。
function surfaceY(ground,x,z){
 const a=Math.floor(x*10)/10,b=Math.floor(z*10)/10,u=(x-a)*10,v=(z-b)*10;
 const east=ground(a+.1,b),south=ground(a,b+.1);
 if(u+v<=1)return (1-u-v)*ground(a,b)+u*east+v*south;
 return (u+v-1)*ground(a+.1,b+.1)+(1-v)*east+(1-u)*south;
}

function buildRibbon({path,length},ground){
 // 沿实际里程均匀采样。只用弯道前后很短的一段平滑转角，长直路不会切进水里。
 const steps=Math.ceil(length*19),points=[];
 for(let i=0,j=1;i<=steps;i++){
  const s=length*i/steps;
  while(j<path.length-1&&s>path[j].length)j++;
  const a=path[j-1],b=path[j],t=(s-a.length)/(b.length-a.length);
  points.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
 }
 const vertices=(steps+1)*stride;
 const positions=new Float32Array(vertices*3),uv=new Float32Array(vertices*2);
 const colors=new Float32Array(vertices*4);
 const indices=vertices>65535?new Uint32Array(steps*indicesPerRow):new Uint16Array(steps*indicesPerRow);
 for(let i=0;i<=steps;i++){
  const s=length*i/steps,p=points[i],a=points[Math.max(i-4,0)],b=points[Math.min(i+4,steps)];
  const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz)||1;
  const edge=smooth(Math.min(s,length-s),0,.19);
  const cx=p.x+.22*edge*(a.x+b.x-2*p.x),cz=p.z+.22*edge*(a.z+b.z-2*p.z);
  const width=roadHalfWidth*(1+.05*sin(3.7*s)+.035*cos(11.8*s));
  const shift=.009*sin(4*s)+.004*cos(19*s);
  for(let j=0;j<stride;j++){
   const [u,h,light,cover]=profile[j],k=i*stride+j;
   const verge=u*u*(.011*sin(18*s+3*u)+.008*cos(37*s-u));
   const offset=shift+width*u+verge;
   const x=cx+dz*offset/d,z=cz-dx*offset/d,y=surfaceY(ground,x,z);
   positions.set([x,y+h+.0015*sin(24*s+5*u),z],3*k);
   uv.set([1.37*x,-1.37*z],2*k);
   const c=light*(.98+.09*cos(5.6*s+u)+.07*sin(26*s+7*u));
   colors.set([1.48*c,1.21*c,.83*c,cover*edge*smooth(y,.018,.064)],4*k);
   if(i&&j<stride-1){
    const prev=k-stride;
    indices.set([prev,k,prev+1,prev+1,k,k+1],(i-1)*indicesPerRow+6*j);
   }
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.BufferAttribute(positions,3));
 geo.setAttribute('color',new T.BufferAttribute(colors,4));
 geo.setAttribute('uv',new T.BufferAttribute(uv,2));
 geo.setIndex(new T.BufferAttribute(indices,1));
 geo.computeVertexNormals();
 return geo;
}

export function createRoads(region,{ground}){
 const material=new T.MeshStandardMaterial({
  map:typeof document==='undefined'?null:gravelMap(),vertexColors:true,
  roughness:.96,transparent:true,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
 });
 const surfaces=[];
 return (roads=[])=>{
  // 每条路只建一次网格。施工时只更新可见里程，重开时随地形一起回收。
  // 提前收工时保留实际铺成的部分，释放已经截去的长路几何体。
  while(surfaces.length>roads.length){
   const old=surfaces.pop();old.removeFromParent();old.geometry.dispose();
  }
  for(const [i,road] of roads.entries()){
   let mesh=surfaces[i];
   if(mesh&&mesh.userData.road!==road){
    mesh.removeFromParent();mesh.geometry.dispose();mesh=null;
   }
   if(!mesh){
    mesh=new T.Mesh(buildRibbon(road,ground),material);
    mesh.userData.road=road;mesh.name='夯土路';mesh.receiveShadow=true;
    surfaces.push(mesh);region.add(mesh);
   }
   if(mesh.userData.progress===road.progress)continue;
   const geo=mesh.geometry,steps=geo.index.count/indicesPerRow;
   const done=Math.floor(T.MathUtils.clamp(road.progress,0,1)*steps);
   geo.setDrawRange(0,done*indicesPerRow);
   mesh.visible=done>0;mesh.userData.progress=road.progress;
  }
 };
}
