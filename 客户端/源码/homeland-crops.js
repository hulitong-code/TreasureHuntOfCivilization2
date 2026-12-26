import * as T from 'three';

const {sin,cos,PI,min,max,abs}=Math;
const {smoothstep}=T.MathUtils;

// 每畦单独取种，不依赖队列顺序、摄像机位置或本帧的可见田块数。
function noise(seed){
 return ()=>{
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return seed/4294967296;
 };
}

const seedOf=({x,z})=>Math.imul(Math.round(x*4096),195679)^Math.imul(Math.round(z*4096),25391);
const plantingTime=new WeakMap(),corners=new WeakMap();
export const maturity=9;

// 只记录仍在生长的田。早期存档未标注苗龄的成田按成熟显示。
export function cropAge(plot,progress,time){
 if(progress!==1){
  plantingTime.set(plot,null);
  return 0;
 }
 if(plantingTime.get(plot)===null)plantingTime.set(plot,time);
 return plantingTime.has(plot)?min(maturity,time-plantingTime.get(plot)):maturity;
}

export function growingCrops(state){
 const seedlings=[];
 [state,...state.outposts].forEach((town,t)=>town.plots.forEach((plot,i)=>{
  if(town.fields[i]!==1)return;
  const age=cropAge(plot,1,state.time);
  if(age<maturity)seedlings.push([t,i,age]);
 }));
 return seedlings;
}

export function restoreCrops(state,seedlings){
 if(!Array.isArray(seedlings))return;
 const towns=[state,...state.outposts];
 for(const entry of seedlings){
  if(!Array.isArray(entry))continue;
  const [t,i,age]=entry;
  if(!Number.isInteger(t)||!Number.isInteger(i)||towns[t]?.fields[i]!==1)continue;
  if(Number.isFinite(age)&&age>=0&&age<maturity)plantingTime.set(towns[t].plots[i],state.time-age);
 }
}

// 谷捆占用畦角的两株位置。种植行和近景模型使用同一局部坐标，转向后一致。
export function harvestCorner(plot){
 if(!corners.has(plot)){
  const rnd=noise(seedOf(plot)^0xbfc32a7);
  const pair=rnd()<.6;
  corners.set(plot,{
   x:(rnd()<.5?1:-1)*plot.w*.381,z:(rnd()<.5?1:-1)*plot.d*.371,
   id:pair?'harvestpair':'milletsheaf',width:pair?.145:.096
  });
 }
 return corners.get(plot);
}

export function cropMaterials(grit,clock,normalMap){
 const soil=new T.MeshStandardMaterial({
  map:grit,normalMap,normalScale:new T.Vector2(.64,.64),vertexColors:true,roughness:.9
 });
 if(grit)soil.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 grit=texture2D(map,vMapUv).rgb;
   vec3 clump=texture2D(map,mat2(.31,.33,-.33,.31)*vMapUv).rgb;
   float grain=clamp(.25+2.2*grit.g+1.37*grit.r,.4,1.63);
   float broken=clamp(.40+2.9*clump.g,.46,1.72);
   float wet=1.-smoothstep(.041,.17,vColor.r+.056*(clump.g-.16));
   diffuseColor.rgb*=grain*broken*mix(vec3(1.09,1.03,.94),vec3(.61,.72,.81),wet);
   diffuseColor.rgb+=vec3(.17,.148,.106)*smoothstep(.26,.5,clump.g)*(1.-wet);
  `).replace('#include <roughnessmap_fragment>',`
   float roughnessFactor=mix(.92,.41+.29*grit.g,wet);
  `);
 };
 const leaf=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.77});
 const depth=new T.MeshDepthMaterial({side:T.DoubleSide,depthPacking:T.RGBADepthPacking});
 // 用同一阵风驱动叶片与阴影。嫩苗较矮，随风幅度随拔节增大。
 const wind=shader=>{
  shader.uniforms.season=clock;
  shader.vertexShader='uniform float season;\n'+shader.vertexShader.replace('#include <morphtarget_vertex>',`
   #include <morphtarget_vertex>
   float gust=sin(2.33*season+uv.x)+.38*sin(4.14*season+3.71*uv.x);
   transformed.xz+=vec2(.009,.003)*uv.y*gust*(.18+.82*morphTargetBaseInfluence);
  `);
 };
 depth.onBeforeCompile=wind;
 leaf.onBeforeCompile=shader=>{
  wind(shader);
  shader.vertexShader='attribute float vein; varying float midrib;\n'+shader.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n midrib=vein*(127./96.);');
  // 有符号的横向坐标从叶缘穿过叶脉，茎和穗单独标记。亚像素时淡出细纹。
  shader.fragmentShader='varying float midrib;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
   #include <emissivemap_fragment>
   float widthPx=fwidth(midrib);
   if(abs(midrib)<1.01){
    float rib=1.-smoothstep(.02,.145+widthPx*.35,abs(midrib));
    float veins=cos(28.*midrib)*(1.-smoothstep(.03,.16,widthPx));
    diffuseColor.rgb*=1.+(.31*rib+.13*veins)*(1.-smoothstep(.26,.84,widthPx));
   }
   float wrap=max(0.,-dot(normal,normalize(mat3(viewMatrix)*vec3(-.68,.67,.32))));
   totalEmissiveRadiance+=diffuseColor.rgb*(.13+.31*wrap)*vec3(1.12,1.,.74);
  `);
 };
 return {soil,leaf,depth};
}

// 近处叶片沿中脉折成两个曲面，穗轴弯垂，叶丛生于土垄而不是沟底。
// 远处同一组根点只画外轮廓，不绘制泥粒、叶脉与细芒。
export function makePlot(root,ground,plot,materials,lod,surface){
 const {x,z,w,d,angle=0}=plot,c=cos(angle),s=sin(angle);
 const seed=seedOf(plot),corner=harvestCorner(plot);
 const rnd=noise(seed),phase=rnd()*6.28;
 const rows=6,across=[4,6,10][lod],cols=[12,24,48][lod],stride=cols+1;
 const earth=surface(),plants=surface(),cuts=[];
 const hollow=new T.Color(0x36241b),crest=new T.Color(0x775035),rim=new T.Color(0x84603e);
 const color=new T.Color();
 const W=w*.49,D=d*.49;
 // 低矮的畦边与田心共用一张连续地表，微曲的排水线在两头收进田埂。
 function bed(u,v){
  const edge=min(W-abs(u),D-abs(v));
  const bend=.008*sin(u*10+phase+v*12)+.005*cos(u*22-v*9)+.002*sin(u*66+v*16);
  const a=u+.006*sin(v*33+phase)+.003*sin(v*122)-Math.sign(u)*.041*
    smoothstep(abs(v),D-.09,D)*smoothstep(abs(u),W-.11,W);
  const b=v+bend*(.49+.51*smoothstep(edge,0,.05));
  const X=x+c*a+s*b,Z=z-s*a+c*b;
  const furrow=1-(.5+.5*cos(PI*rows*(v/D+1)+.18*sin(u*37+v*11)))**3;
  const bank=1-smoothstep(edge,.016,.052);
  const top=smoothstep(edge,0,.021);
  const grain=.0015*sin(a*59+b*11+phase)+.0016*cos(a*21-b*33);
  const y=ground(X,Z)-.001+top*(.006+.0057*furrow+.007*bank+grain);
  return {x:X,y,z:Z,furrow,bank};
 }
 for(let j=0;j<=rows*across;j++)for(let i=0;i<=cols;i++){
  const u=W*(2*i/cols-1),v=D*(2*j/(rows*across)-1);
  const p=bed(u,v);
  color.copy(hollow).lerp(crest,.31+.54*p.furrow).lerp(rim,p.bank*.5)
   .multiplyScalar(.64+.67*rnd()+.14*sin(u*25+v*33+phase));
  earth.point(p.x,p.y+(rnd()-.5)*.0038,p.z,color,p.x*.69,-p.z*.69);
 }
 // 泥块和零星碎石并入田面网格，按实际锄地顺序一起显现。
 let count=0;
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
  const i=row%2?cols-1-col:col;
  for(let j=0;j<across;j++){
   const k=(row*across+j)*stride+i;
   earth.quad(k,k+stride,k+1,k+stride+1);count+=6;
  }
  if(lod&&rnd()<(lod===2?.64:.24)){
   const p=bed(W*(2*(i+.5)/cols-1),D*(2*(row+.08+.84*rnd())/rows-1));
   const r=.0028+rnd()**2*.007,h=.001+r*.59;
   color.set(rnd()<.1?0xb09471:0x744c30).multiplyScalar(.63+.68*rnd());
   const tip=earth.point(p.x+.32*r,p.y+h,p.z,color);
   for(let n=0;n<5;n++){
    const a=1.257*n+i;
    earth.point(p.x+cos(a)*r,p.y-.001,p.z+sin(a)*r*.74,color);
    earth.triangle(tip,tip+1+(n+1)%5,tip+1+n);
   }
   count+=15;
  }
  cuts.push(count);
 }
 const young=[],spring=[],veins=[];
 const rootColor=new T.Color(0x344121),green=new T.Color(0x738d33),fresh=new T.Color(0x96b747);
 const straw=new T.Color(0xd0a442),kernel=new T.Color(0xe7b048),husk=new T.Color(0xffda7b);
 function clump(p,rng,weed=false,tiller=false,edge=false){
  const spin=rng()*PI*2,h=(.153+rng()*.061)*(weed?.22:tiller?.78:1);
  const lean=.028*(rng()-.41),wave=p.x*3.6+p.z*1.7+spin*.27;
  const side=.023*(rng()-.5);
  const ripe=.63+.17*sin(p.x*6.2+p.z*5+phase)+.19*rng();
  const grain=kernel.clone().lerp(husk,rng()*.55).multiplyScalar(.72+.34*ripe);
  function vertex(u,v,t,tint,shade=1,ear=false,vein=127){
   color.copy(tint).multiplyScalar(shade);
   veins.push(vein);
   const height=max(0,v/h);
   const index=plants.point(p.x+u,p.y+v,p.z+t,color,wave,height*height*(weed?.15:1));
   const stretch=weed?1:.58;
   young.push(p.x+stretch*(ear?lean:u),p.y+(ear?.78*h:v)*(weed?1:.31),p.z+stretch*(ear?side:t));
   if(!weed)color.copy(rootColor).lerp(fresh,min(1,height*1.34)).multiplyScalar(shade);
   spring.push(color.r,color.g,color.b);
   return index;
  }
  const blades=weed||tiller?3:[2,4,6][lod],steps=weed||tiller?3:[2,3,5][lod];
  const folded=lod===2&&!weed&&!tiller;
  for(let b=0;b<blades;b++){
   const a=spin+b*2.4+.2*rng(),dx=cos(a),dz=sin(a);
   const base=weed?0:h*(b%3)*.163;
   const reach=min(.072,h*(.26+rng()*.18))*(edge?.65:1);
   const width=(.0048+rng()*.0037)*(weed?.39:lod?1:1.47);
   const arch=h*(.31+rng()*.23);
   const tone=green.clone().lerp(straw,weed?.23:ripe*(.57+rng()*.41));
   let prev;
   for(let j=0;j<=steps;j++){
    const f=j/steps;
    const spread=reach*f*(.21+.79*f),curl=.14*reach*sin(PI*f);
    const u=dx*spread-dz*curl+lean*(base/(.78*h))**2,t=dz*spread+dx*curl+side*base/(.78*h);
    const v=base+arch*sin(f*(2.27+.26*(b%3)))+.017*f*(weed?.26:1);
    const w=width*(.12+.88*sin(PI*f)**.67)*(j===steps?.09:1);
    const hue=rootColor.clone().lerp(tone,.19+.81*f);
    const line=vertex(u-dz*w,v,t+dx*w,hue,.85,false,-96);
    if(folded)vertex(u,v+.39*w,t,hue,1.16,false,0);
    vertex(u+dz*w,v,t-dx*w,hue,.98,false,96);
    if(j){
     plants.quad(prev,line,prev+1,line+1);
     if(folded)plants.quad(prev+1,line+1,prev+2,line+2);
    }
    prev=line;
   }
  }
  if(weed)return;
  // 细茎从根部向上逐段弯曲，穗轴沿同一切线继续伸出。
  const sides=tiller?3:[2,3,5][lod],stepsUp=tiller?2:[1,2,4][lod];
  let last;
  // 穗轴弯垂后截面始终垂直于切线，避免垂下的穗尖像纸片。
  const cosA=cos(spin),sinA=sin(spin);
  function ring(u,v,t,r,tint,ear=false,tilt=0){
   const ct=cos(tilt),st=sin(tilt);
   const start=veins.length;
   for(let i=0;i<sides;i++){
    const a=i*PI*2/sides;
    const x=cos(a)*r,z=sin(a)*r;
    if(ear)vertex(u+cosA*x*ct-sinA*z,v-st*x,t+sinA*x*ct+cosA*z,tint,.62+.32*rng(),true);
    else vertex(u+cosA*x-sinA*z,v,t+sinA*x+cosA*z,tint,.8+.27*rng());
   }
   if(last!==undefined)for(let i=0;i<(sides===2?1:sides);i++){
    const next=(i+1)%sides;
    plants.quad(last+i,start+i,last+next,start+next);
   }
   last=start;
  }
  for(let i=0;i<=stepsUp;i++){
   const f=i/stepsUp;
   ring(lean*f*f,h*f*.78,side*f,lod?.00165:.0035,rootColor.clone().lerp(straw,f));
  }
  // 穗长、垂度和朝向在缩放时不变化，近景再展现穗粒与谷芒。
  const grainSize=(.006+.0024*ripe)*(lod===0?1.37:tiller?.81:1);
  const sections=tiller?4:[3,4,8][lod];
  const bow=1.87+.58*ripe;
  for(let i=1;i<=sections;i++){
   const f=i/sections;
   const tilt=f*bow;
   const bend=.161*h*(1-cos(tilt));
   const u=lean+cosA*bend,t=side+sinA*bend;
   const v=h*(.78+.174*sin(tilt));
   const r=grainSize*(.1+.9*sin(f*PI)**.54);
   ring(u,v,t,r,grain,true,tilt);
   if(lod===2&&i<sections){
    // 沿圆周交错排列的小穗与谷芒共享穗轴上的顶点。
    for(let k=0;k<(tiller?1:3);k++){
     const j=(i+2*k)%sides,a=(j+.5)*PI*2/sides;
     const x=cos(a)*r*1.38,z=sin(a)*r*1.38;
     const xx=cos(tilt)*x,yy=-sin(tilt)*x;
     const floret=vertex(u+cosA*xx-sinA*z,v+yy,t+sinA*xx+cosA*z,grain,.87+.23*rng(),true);
     const left=last+j,right=last+(j+1)%sides;
     plants.triangle(left,right,floret);
     const awn=.004+.006*rng();
     const tip=vertex(u+cosA*(xx+sin(tilt)*awn)-sinA*z,
      v+yy+cos(tilt)*awn,t+sinA*(xx+sin(tilt)*awn)+cosA*z,husk,.89,true);
     plants.triangle(floret,right,tip);
    }
   }
  }
 }
 for(let j=0;j<rows;j++)for(let i=0;i<11;i++){
  const rng=noise(seed^Math.imul(1727+j*11+i,1103515245));
  const u=(W-.083)*((i/5-1)+.083*(rng()-.5));
  const edge=j===0||j===rows-1;
  const v=(D-(edge?.022:0))*(2*(j+.5)/rows-1)+(edge?.016:.023)*(rng()-.5);
  if(abs(corner.x-u)<.086&&abs(corner.z-v)<.07)continue;
  if(rng()>.047){
   clump(bed(u,v),rng,false,false,edge);
   const tiller=noise(seed^Math.imul(5381+j*11+i,2246822519));
   if(lod&&tiller()<.79)clump(bed(u+(i===10?-.023:.023),v+.016*(j%2?-1:1)),tiller,false,true,edge);
  }
 }
 if(lod===2)for(let i=0;i<14;i++){
  const u=(i%2?-1:1)*(W-.027),v=(rnd()-.5)*(d-.11);
  clump(bed(u,v),rnd,true);
 }
 const soil=earth.build(root,materials.soil,false),crop=plants.build(root,materials.leaf,lod>0);
 soil.name='田垄';crop.name='禾苗';
 crop.geometry.setAttribute('vein',new T.Int8BufferAttribute(veins,1,true));
 crop.customDepthMaterial=materials.depth;
 crop.geometry.morphAttributes.position=[new T.Float32BufferAttribute(young,3)];
 crop.geometry.morphAttributes.color=[new T.Float32BufferAttribute(spring,3)];
 crop.updateMorphTargets();
 return (progress,age)=>{
  const count=cuts[min(cuts.length,Math.floor(cuts.length*progress))-1]??0;
  soil.visible=count>0;soil.geometry.setDrawRange(0,count);
  crop.visible=progress>=1;
  crop.morphTargetInfluences[0]=1-smoothstep(age,0,maturity);
 };
}
