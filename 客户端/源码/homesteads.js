import * as T from 'three';
import {gravelMap} from './earth.js';

// 村庄只生成一次。木料合用一批实例，其余台基、器物、谷架等合并成一个静态网格。
export function courtyards(lots,sample,scene,centers=[]){
 const shapes=[],colors=[],positions=[],tints=[],palette=new Map();
 const m=new T.Matrix4(),q=new T.Quaternion(),a=new T.Vector3(),b=new T.Vector3(),dir=new T.Vector3();
 const up=new T.Vector3(0,1,0),size=new T.Vector3(),mid=new T.Vector3();
 const tau=2*Math.PI, wood=0x785131, cut=0xb38451, dark=0x4d3220;
 function timber(p,end,r,tone){
  a.fromArray(p);b.fromArray(end);dir.subVectors(b,a);
  size.set(r,dir.length(),r);q.setFromUnitVectors(up,dir.normalize());
  m.compose(mid.addVectors(a,b).multiplyScalar(.5),q,size);
  shapes.push(m.clone());colors.push(new T.Color(tone));
 }
 function tri(a,b,c,tone,k=1){
  if(!palette.has(tone))palette.set(tone,new T.Color(tone));
  const t=palette.get(tone);
  positions.push(...a,...b,...c);
  for(let j=0;j<3;j++)tints.push(t.r*k,t.g*k,t.b*k);
 }
 function quad(a,b,c,d,col,k=1){
  tri(a,b,c,col,k);tri(c,d,a,col,k);
 }
 // 每层向外放脚，台底沿实测坡度沉入地表。位置重合的外墙和地基会有轻微咬合。
 function terrace(at,Y,outline,top){
  const edge=(i,f,h)=>at(outline[i][0]*f,h,outline[i][1]*f);
  for(let i=0;i<outline.length;i++){
   const j=(i+1)%outline.length;
   const low=k=>{const [x,,z]=edge(k,1.09,0);return edge(k,1.09,Math.min(-.06,sample(x,z)-Y-.06))};
   const light=.94+.063*Math.cos(i*13.3);
   tri(at(0,top,0),edge(j,1,top),edge(i,1,top),0xb78b5c,light);
   quad(edge(i,1,top),edge(j,1,top),edge(j,1.018,top-.022),edge(i,1.018,top-.022),0x976742,light);
   quad(edge(i,1.018,top-.022),edge(j,1.018,top-.022),low(j),low(i),0x855737,light);
  }
 }
 for(const c of centers){
  // 高岸和石滩的模型是水平地台，补齐迎水侧的高差。苇湾仍让木栈桥直接伸进水中。
  if(c.site==='苇湾')continue;
  const at=(x,h,z)=>[c.x+x,c.elev+h,c.z+z];
  const shape=Array.from({length:24},(_,j)=>{
   const t=j*tau/24,r=1.105+.058*Math.cos(j*1.42);
   return [r*Math.cos(t),r*Math.sin(t)];
  });
  terrace(at,c.elev,shape,-.022);
 }
 let smokeOrigin;
 for(const [index,p] of lots.entries()){
  const {x,y,z,r,angle,id}=p,s=Math.sin(angle),c=Math.cos(angle);
  // U 表示门前的横向，V 指向村道，高度独立于模型归一化尺寸。
  const at=(u,h,v)=>[x+r*(c*u+s*v),y+h,z+r*(c*v-s*u)];
  const ground=(u,v)=>{
   const [X,,Z]=at(u,0,v);return sample(X,Z)-y;
  };
  const rail=(u,h,v,U,H,V,radius,col)=>timber(at(u,h,v),at(U,H,V),radius,col);
  const hall=id==='council',house=id==='cottage',store=id==='granary';
  const w=house?.362:id==='tower'?.411:.514,d=store?.415:.519;
  const top=.009;
  terrace(at,y,[
   [-w+.08,-d],[w-.08,-d],[w,-d+.08],[w,d-.08],
   [w-.08,d],[-w+.08,d],[-w,d-.08],[-w,-d+.08]
  ],top);
  if(id==='tower')continue;

  // 柴门向内，背巷围成半圈。临水地沿落差断开，不在陡坡架空。
  let prev;
  for(let j=0;j<17;j++){
   const t=.7+j*(tau-1.4)/16,R=.697+.008*Math.sin(j*4);
   const u=R*Math.sin(t),v=R*Math.cos(t),h=ground(u,v);
   if(h+y<.092||Math.abs(h)>.21){prev=null;continue}
   const length=.15+.027*Math.sin(17*u+z)+Number(hall)*.07;
   rail(u,h-.038,v,u+.012*Math.cos(j),h+length,v,.013,wood);
   if(prev)for(const k of [.31,.78]){
    rail(prev.u,prev.h+prev.length*k,prev.v,u,h+length*k,v,.009,cut);
   }
   prev={u,v,h,length};
  }
  // 夯土台阶接入村道。斜坡处的踏面逐级下降。
  const drop=top-ground(0,d+.16),stairs=Math.min(5,Math.ceil(drop/.044));
  if(drop>.034)for(let j=0;j<stairs;j++){
   const near=d+j*.16/stairs,far=d+(j+1)*.16/stairs;
   const width=hall?.143:.097,h=top-drop*(j+.5)/stairs;
   quad(at(-width,h,near),at(-width,h,far),at(width,h,far),at(width,h,near),0xb99064);
   quad(at(-width,h,far),at(-width,h-.065,far),at(width,h-.065,far),at(width,h,far),0x7c5133);
   for(const sign of [-1,1])quad(at(sign*width,h,near),at(sign*width,h,far),at(sign*width,h-.065,far),at(sign*width,h-.065,near),0x90613b);
  }
  function vessel(u,v,scale,body){
   const foot=ground(u,v)-.009;
   const pt=([h,rad],j)=>at(u+Math.cos(j*tau/10)*rad*scale/r,foot+scale*h,v+Math.sin(j*tau/10)*rad*scale/r);
   const profile=[[0,.041],[.077,.068],[.112,.057],[.129,.034],[.139,.034],[.141,.043],[.151,.043],[.151,.028],[.134,0]];
   for(let j=0;j<10;j++)for(let k=1;k<profile.length;k++){
    const lo=profile[k-1],hi=profile[k],col=k===8?0x321d16:k>=5?0xc58854:body;
    quad(pt(lo,j),pt(hi,j),pt(hi,j+1),pt(lo,j+1),col,k===1?.8:1);
   }
  }
  if(id==='kiln'){
   smokeOrigin=at(.147,.44*r,-.118);
   for(const side of [-1,1]){
    vessel(side*.22,.595,1.04,0x9d4527);vessel(side*.347,.568,.82,0x89533b);
    vessel(side*.12,.684,.66,0x553528);
   }
  }else if(hall){
   // 议事屋前的双幡，避开中间的台阶。
   for(const sign of [-1,1]){
    const u=.321*sign,H=.74;
    rail(u,ground(u,.56)-.046,.56,u,H+.026,.56,.016,dark);
    rail(u-.069,H-.024,.56,u+.069,H-.024,.56,.009,cut);
    const cloth=(t,h)=>at(u+.052*t,H-h,.562+.015*Math.sin(h*16+t));
    for(const [A,B,col] of [[.028,.068,0x802c20],[.068,.084,0xf0bd71],[.084,.263,0x99281e],[.263,.285,0xe8bd73]]){
     quad(cloth(-1,A),cloth(-1,B),cloth(1,B),cloth(1,A),col);
    }
    tri(cloth(-1,.285),cloth(0,.368),cloth(1,.285),0xa23920);
    vessel(.219*sign,.587,1.32,0x654133);
   }
  }else{
   vessel(-.217,.585,.92,0xa25731);
   vessel(-.339,.55,.72,0x845537);
   if(store||index%2===0){
    // 立于粮仓或民房外的晒谷架，粟穗绑在横杆上晾干。
    const U=store?0:.494,V=store?.532:0;
    const pos=(t,h,off)=>store?at(U+t,h,V+off):at(U+off,h,V+t);
    const h=store?.283:.25;
    for(const sign of [-1,1]){
     const t=sign*.233;
     for(const off of [-.064,.064])timber(pos(t,-.137,off),pos(t,h+.03,0),.011,wood);
    }
    timber(pos(-.277,h,0),pos(.277,h,0),.013,cut);
    for(let j=0;j<8;j++){
     const t=(j-3.5)*.055;
     for(const side of [-1,1]){
      const dy=h-.165-.019*Math.sin(j*13+side);
      timber(pos(t,dy,side*.048),pos(t,h+.017,0),.024,j%3?0xe1a73f:0xc48729);
      timber(pos(t,dy+.066,side*.031),pos(t,dy+.051,side*.036),.024,0x87501f);
     }
    }
   }else{
    const base=ground(.474,0);
    for(let row=0;row<3;row++)for(let j=0;j<4-row;j++){
     const u=.478+(j-1.5+row*.5)*.054,h=base+.024+.045*row;
     rail(u,h,-.165,u,h,.165,.026,wood);
     rail(u,h,.165,u,h,.17,.024,0xd9ad6f);
    }
   }
  }
 }
 const mat=new T.MeshStandardMaterial({roughness:1});
 const frame=new T.InstancedMesh(new T.CylinderGeometry(.87,1,1,7),mat,shapes.length);
 shapes.forEach((m,i)=>{frame.setMatrixAt(i,m);frame.setColorAt(i,colors[i])});
 const geom=new T.BufferGeometry();
 geom.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geom.setAttribute('color',new T.Float32BufferAttribute(tints,3));geom.computeVertexNormals();
 // 从世界坐标投影细砂，墙面沿高度保留夯筑分层，避免台面和侧壁整块同色。
 const baseMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide});
 baseMat.onBeforeCompile=shader=>{
  shader.uniforms.claySand={value:gravelMap()};
  shader.vertexShader='varying vec3 clayPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\nclayPoint=position;');
  shader.fragmentShader='varying vec3 clayPoint;\nuniform sampler2D claySand;\n'+shader.fragmentShader
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    vec3 clay=clayPoint;
    vec3 slope=abs(normalize(cross(dFdx(clay),dFdy(clay))));
    vec2 uvClay=slope.y>.62?clay.xz:vec2(slope.x>slope.z?clay.z:clay.x,clay.y);
    float grit=texture2D(claySand,uvClay*1.42).r;
    float mineral=texture2D(claySand,uvClay*.44+vec2(.1,.27)).g;
    float seam=fract(clay.y*15.+.1*mineral+.08*grit+.031*sin(11.*uvClay.x));
    float stratum=1.-.24*(1.-smoothstep(.02,.17,seam))*(1.-slope.y);
    diffuseColor.rgb*=clamp(.39+grit*1.14+mineral*.71,.41,1.39)*stratum;
   `);
 };
 const props=new T.Mesh(geom,baseMat);
 frame.name='村落 · 围栏与晒谷架';props.name='村落 · 台基与陶器';
 for(const obj of [frame,props]){obj.castShadow=obj.receiveShadow=true;scene.add(obj)}
 // 陶窑余烟。粒子沿风向飘散，经过一段时间后重复使用。
 const smoke=document.createElement('canvas');smoke.width=smoke.height=96;
 const ctx=smoke.getContext('2d'),g=ctx.createRadialGradient(48,48,2,48,48,48);
 g.addColorStop(0,'#fffffff0');g.addColorStop(.47,'#ffffff88');g.addColorStop(1,'#ffffff00');
 ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
 const haze=new T.CanvasTexture(smoke);
 const sprites=Array.from({length:smokeOrigin?12:0},()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map:haze,color:0xe3dbc4,transparent:true,depthWrite:false}));
  scene.add(sprite);return sprite;
 });
 return {
  update(sec){
   sprites.forEach((s,i)=>{
    const t=(sec*.116+i/sprites.length)%1;
    const drift=.16*Math.sin(5*t+sec*.52);
    s.position.set(smokeOrigin[0]+t*(.91*t+drift),smokeOrigin[1]+1.82*t,smokeOrigin[2]+.18*t*Math.cos(6*t+sec*.6));
    s.scale.setScalar(.16+t*.72);
    s.material.opacity=.31*Math.sin(Math.PI*Math.sqrt(t))*(1-t);
   });
  },
  dispose(){
   for(const s of sprites){s.removeFromParent();s.material.dispose()}
   haze.dispose();frame.dispose();
   for(const obj of [frame,props]){obj.removeFromParent();obj.geometry.dispose();obj.material.dispose()}
  }
 };
}
