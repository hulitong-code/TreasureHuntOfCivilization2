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

export function cropMaterials(grit,clock){
 const soil=new T.MeshStandardMaterial({
  map:grit,bumpMap:grit,bumpScale:.005,vertexColors:true,roughness:.9
 });
 if(grit)soil.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 grit=texture2D(map,vMapUv).rgb;
   vec3 clump=texture2D(map,vMapUv*.43).rgb;
   float grain=clamp(.25+2.2*grit.g+1.37*grit.r,.4,1.63);
   float broken=clamp(.40+2.9*clump.g,.46,1.72);
   diffuseColor.rgb*=grain*broken;
   diffuseColor.rgb+=vec3(.19,.16,.11)*smoothstep(.26,.5,clump.g);
  `).replace('#include <roughnessmap_fragment>',`
   float roughnessFactor=mix(.43,.95,smoothstep(.042,.23,vColor.r));
  `);
 };
 const leaf=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.77});
 leaf.onBeforeCompile=shader=>{
  shader.uniforms.season=clock;
  shader.vertexShader='uniform float season;\n'+shader.vertexShader.replace('#include <morphtarget_vertex>',`
   #include <morphtarget_vertex>
   float gust=sin(2.33*season+uv.x)+.38*sin(4.14*season+3.71*uv.x);
   transformed.xz+=vec2(.005,.002)*uv.y*gust;
  `);
  // 叶背透光，避免田垄背阴一侧的细叶变成黑线。
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
   #include <emissivemap_fragment>
   totalEmissiveRadiance+=diffuseColor.rgb*.22;
  `);
 };
 return {soil,leaf};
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
 const young=[],spring=[];
 const rootColor=new T.Color(0x344121),green=new T.Color(0x738d33),fresh=new T.Color(0x96b747);
 const straw=new T.Color(0xb89f42),grain=new T.Color(0xd5a74c);
 function clump(p,rng,weed=false,tiller=false,edge=false){
  const spin=rng()*PI*2,h=(.112+rng()*.058)*(weed?.27:tiller?.72:1);
  const lean=.028*(rng()-.41),wave=p.x*3.6+p.z*1.7+spin*.27;
  const side=.023*(rng()-.5);
  function vertex(u,v,t,tint,shade=1,ear=false){
   color.copy(tint).multiplyScalar(shade);
   const height=max(0,v/h);
   const index=plants.point(p.x+u,p.y+v,p.z+t,color,wave,height*height*(weed?.15:1));
   const stretch=weed?1:ear?.085:.71;
   young.push(p.x+u*stretch,p.y+(weed?v:ear?.32*h:.38*v),p.z+t*stretch);
   if(!weed)color.copy(rootColor).lerp(fresh,min(1,height*1.34)).multiplyScalar(shade);
   spring.push(color.r,color.g,color.b);
   return index;
  }
  const blades=weed||tiller?3:[2,4,6][lod],steps=weed||tiller?3:[2,3,5][lod];
  const folded=lod===2&&!weed&&!tiller;
  for(let b=0;b<blades;b++){
   const a=spin+b*2.4+.2*rng(),dx=cos(a),dz=sin(a);
   const base=weed?0:h*(b%3)*.143;
   const reach=h*(.26+rng()*.19)*(edge?.78:1);
   const width=(.0038+rng()*.0027)*(weed?.47:lod?1:1.54);
   const arch=h*(.31+rng()*.23);
   const tone=green.clone().lerp(straw,weed?.23:rng()*.61);
   let prev;
   for(let j=0;j<=steps;j++){
    const f=j/steps;
    const spread=reach*f*(.21+.79*f),curl=.14*reach*sin(PI*f);
    const u=dx*spread-dz*curl+lean*base/h,t=dz*spread+dx*curl+side*base/h;
    const v=base+arch*sin(f*(2.27+.26*(b%3)))+.017*f*(weed?.26:1);
    const w=width*(.12+.88*sin(PI*f)**.67)*(j===steps?.09:1);
    const hue=rootColor.clone().lerp(tone,.19+.81*f);
    const line=vertex(u-dz*w,v,t+dx*w,hue,.8);
    if(folded)vertex(u,v+.39*w,t,hue,1.23);
    vertex(u+dz*w,v,t-dx*w,hue,.98);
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
  function ring(u,v,t,r,tint,ear=false){
   const start=vertex(u+r,v,t,tint,1,ear);
   for(let i=1;i<sides;i++){
    const a=i*PI*2/sides;
    vertex(u+cos(a)*r,v,t+sin(a)*r,tint,.8+.27*rng(),ear);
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
  const turn=spin,grainSize=.0035+.002*rng();
  const sections=tiller?3:[2,3,6][lod];
  for(let i=1;i<=sections;i++){
   const f=i/sections;
   const u=lean+cos(turn)*h*.245*f*f,t=side+sin(turn)*h*.245*f*f;
   const v=h*(.78+.275*sin(f*1.95));
   const r=grainSize*(.1+.9*sin(f*PI)**.54);
   ring(u,v,t,r,grain,true);
   if(lod===2&&i<sections){
    const a=i*2.4+spin;
    const tip=vertex(u+cos(a)*r*1.62,v+.008,t+sin(a)*r*1.62,grain,1.18,true);
    plants.triangle(last+i%sides,last+(i+1)%sides,tip);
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
   if(lod&&rng()<.66)clump(bed(u+(i===10?-.023:.023),v+.016*(j%2?-1:1)),rng,false,true);
  }
 }
 if(lod===2)for(let i=0;i<14;i++){
  const u=(i%2?-1:1)*(W-.027),v=(rnd()-.5)*(d-.11);
  clump(bed(u,v),rnd,true);
 }
 const soil=earth.build(root,materials.soil,false),crop=plants.build(root,materials.leaf,lod>0);
 soil.name='田垄';crop.name='禾苗';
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
