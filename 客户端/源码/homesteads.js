import * as T from 'three';
import {gravelMap} from './earth.js';

// 村庄只生成一次，木料、台基与器物、窑烟各用一次绘制。
export function courtyards(lots,sample,scene,centers=[]){
 const shapes=[],colors=[],positions=[],tints=[],palette=new Map(),banners=[];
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
 // 坡面较高时用错缝片石护坡。上沿随台基起伏，下一层向外伸出，末层埋入土中。
 function revetment(c,outline){
  const tones=[0x948571,0x83776a,0xaa946e,0x877668,0x776a53];
  for(let j=0;j<outline.length;j++){
   const a=outline[j],b=outline[(j+1)%outline.length];
   // 西南木梯处让出石墙外层，保留内侧夯土支撑。
   if(c.site==='高岸'&&j===8)continue;
   const spot=(t,raise,level)=>[c.x+(a[0]+t*(b[0]-a[0]))*raise,
     c.elev+level,c.z+(a[1]+t*(b[1]-a[1]))*raise];
   const [x,,z]=spot(.5,1.13,0),depth=c.elev-sample(x,z);
   if(depth<.066)continue;
   const n=Math.min(6,Math.ceil(depth/.074));
   for(let row=0;row<n;row++){
    const offset=.118*Math.sin(j*16+row*3.34),breaks=[0,.31+offset,.69+offset,1];
    for(let i=0;i<3;i++){
     const k=19*j+row*3+i,l=breaks[i],r=breaks[i+1];
     const rim=1.055+.02*row+.016*Math.sin(k*8.1),h=-.043-row*.074;
     const u=spot(l+.02,rim,h+.006*Math.cos(k)),v=spot(r-.026,rim+.01,h-.005);
     const w=spot(r-.022,rim+.02,h-.077),s=spot(l+.018,rim+.01,h-.082);
     const p=spot(l,.99,h+.012),q=spot(r,.99,h+.011),col=tones[k%tones.length];
     const U=spot(l+.035,rim+.014,h-.022),V=spot(r-.035,rim+.028,h-.013);
     const subtle=1-.066*row;
     quad(p,q,v,u,col,1.12*subtle);quad(u,v,V,U,col,subtle);
     quad(U,V,w,s,col,subtle*(.92+.12*Math.cos(k)));
     quad(p,u,U,s,col,.72*subtle);quad(q,w,V,v,col,.71*subtle);
    }
   }
   if(depth>.16&&j%3===0){
    const t=spot(.04,1.13,-.006),b=spot(.04,1.15,-depth-.075);
    timber(b,t,.026,dark);timber(t,spot(.04,1.13,.004),.025,cut);
   }
   // 石缝边成簇生长的细草。
   for(let i=0;i<13;i++){
    const f=Math.sin(j*15+i*7.93),t=.45+.18*f;
    const [X,,Z]=spot(t,1.13+n*.025,0),h=sample(X,Z);
    if(h<.05)continue;
    tri([X-.014,h-.018,Z],[X+.014,h-.018,Z+.012],
      [X+.067*Math.sin(i*5),h+.072+.045*f,Z+.066*Math.cos(i*5)],i%3?0x879342:0xb4a54f);
   }
  }
 }
 // 竹篾筐、圈口和谷堆共用院落网格，在同一批中投影。
 function basket(x,y,z,r,filled=true){
  const pt=(i,f,h)=>[x+r*f*Math.sin(i*tau/12),y+r*h,z+r*f*Math.cos(i*tau/12)];
  for(let i=0;i<12;i++){
   for(let j=0;j<5;j++){
    const f=.71+j*.055,h=.23*j;
    quad(pt(i,f,h),pt(i+1,f,h),pt(i+1,f+.055,h+.23),pt(i,f+.055,h+.23),
     j===4?0x7d4a24:(i+j)%2?0xc18d52:0xa97443,j===0?.67:1);
   }
   quad(pt(i,.985,1.15),pt(i+1,.985,1.15),pt(i+1,.82,1.12),pt(i,.82,1.12),0xdeae69);
   tri(pt(i,.82,1.12),pt(i+1,.82,1.12),pt(0,.032,filled?1.43:.4),filled?0xf2bc53:0x492e19,.9+.15*Math.sin(i));
  }
 }
 function fishery(c){
  const sign=centers.find(p=>p.site==='高岸')?.x>c.x?1:-1;
  // 晒网架沿水线布置，上缘绳索下垂。下缘加沉子，留出泊舟一侧。
  function stake(z){
   let d=.34;
   while(d<2&&sample(c.x+sign*d,z)>.116)d+=.032;
   const x=c.x+sign*d,h=sample(x,z);
   return [x,h,z];
  }
  const a=stake(c.z-.746),b=stake(c.z-1.36);
  if(Math.abs(a[0]-b[0])>.54||Math.min(a[1],b[1])<.065||Math.max(a[1],b[1])>.155)return;
  const point=(t,h,off=0)=>[a[0]+(b[0]-a[0])*t+sign*off,a[1]+(b[1]-a[1])*t+h,a[2]+(b[2]-a[2])*t];
  for(const t of [0,1]){
   timber(point(t,-.15),point(t,.403),.018,dark);
   timber(point(t,.339),point(t,.372),.021,cut);
   timber(point(t,-.09,-.136),point(t,.293),.012,wood);
  }
  const node=(j,k)=>point(j/14,.347-.052*Math.sin(j*Math.PI/14)-k*.034,
    .014+.017*Math.sin(k*.63+j*.68));
  for(let j=0;j<14;j++){
   timber(node(j,0),node(j+1,0),.007,cut);
   timber(node(j,7),node(j+1,7),.005,wood);
   for(let k=0;k<7;k++){
    const a=node(j,k),b=node(j+1,k+1),c=node(j+1,k),d=node(j,k+1);
    const down=p=>[p[0],p[1]-.0045,p[2]];
    quad(a,b,down(b),down(a),0xc5a06b);
    quad(c,d,down(d),down(c),0x896543);
   }
   if(j%3===1)timber(node(j,7),node(j,8),.013,0x6a5c4e);
  }
  for(const [t,r] of [[.19,.067],[.4,.049],[1.14,.071]]){
   const [x,,z]=point(t,0,-.118),y=sample(x,z);
   if(y>.092)basket(x,y-.009,z,r,false);
  }
 }
 for(const c of centers){
  // 高岸和石滩的模型是水平地台，补齐迎水侧的高差。苇湾仍让木栈桥直接伸进水中。
  if(c.site==='苇湾'){fishery(c);continue}
  const at=(x,h,z)=>[c.x+x,c.elev+h,c.z+z];
  const shape=Array.from({length:24},(_,j)=>{
   const t=j*tau/24,r=1.105+.058*Math.cos(j*1.42);
   return [r*Math.cos(t),r*Math.sin(t)];
  });
  terrace(at,c.elev,shape,-.022);
  revetment(c,shape);
  if(c.site==='高岸'){
   // 西南侧留一条下坡木梯，梯脚贴坡，避免粮台外沿成为完整的圆盘。
   const step=(u,h,v)=>at(-.55*v+.835*u,h,.835*v+.55*u);
   const [X,,Z]=step(0,0,1.46),drop=c.elev-sample(X,Z);
   if(drop>.16){
    for(const s of [-1,1]){
     const u=s*.15;
     timber(step(u,-.044,1.06),step(u,-drop-.021,1.46),.022,dark);
     timber(step(u,-.053,1.06),step(u,.135,1.06),.015,wood);
     timber(step(u,-drop-.043,1.46),step(u,.135-drop,1.46),.018,wood);
     timber(step(u,.103,1.06),step(u,.103-drop,1.46),.011,cut);
    }
    for(let j=0;j<7;j++){
     const v=1.075+j*.06,h=-.017-drop*j/7;
     quad(step(-.147,h,v),step(-.147,h,v+.058),step(.147,h,v+.058),step(.147,h,v),cut,j%2?.85:1.1);
     quad(step(-.147,h,v+.058),step(.147,h,v+.058),step(.147,h-.033,v+.058),step(-.147,h-.033,v+.058),wood);
    }
   }
   basket(...at(-.58,-.026,.54),.088);
   basket(...at(-.751,-.026,.48),.072);
   basket(...at(-.594,-.026,.346),.085);
   // 绑扎成束的粟秆斜靠粮筐，茎梢散开，保留谷穗的粗细差。
   for(let i=0;i<3;i++){
    const x=-.895+.066*i,z=.264-.086*i;
    for(let j=0;j<9;j++){
     const dx=Math.sin(j*2.4),dz=Math.cos(j*2.4),h=.171+.021*dx;
     const knot=at(x+.022*dx,.071,z+.012+.022*dz);
     timber(at(x+.046*dx,-.026,z+.046*dz),knot,.01,0xb5883e);
     timber(knot,at(x+.04*dx,h,z+.036+.039*dz),.012,j%2?0xe2ae50:0xcf9136);
    }
    timber(at(x,.062,z+.01),at(x,.082,z+.014),.036,dark);
   }
  }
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
  const broad=p.variant==='farmstead'||p.variant==='weavery';
  const w=broad?.523:house?.362:id==='tower'?.49:.514,d=p.variant==='farmstead'?.392:store?.415:.519;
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
   const lean=.012*Math.cos(j);
   rail(u,h-.038,v,u+lean,h+length,v,.013,wood);
   rail(u+lean,h+length,v,u+lean,h+length+.006,v,.011,cut);
   if(j%3===0)rail(u+.73*lean,h+length*.72,v,u+.84*lean,h+length*.83,v,.016,0xc09961);
   if(prev)for(const k of [.31,.78]){
    rail(prev.u,prev.h+prev.length*k,prev.v,u,h+length*k,v,.009,cut);
   }
   if(prev&&(hall||j%5!==1)){
    // 中间隔栏采用交错编条。网格宽度随坡度变化，保留下方空隙。
    const picket=(t,f,bend)=>{
     const dx=u-prev.u,dz=v-prev.v;
     return at(prev.u+dx*t+dz*bend,prev.h+(h-prev.h)*t+(prev.length+(length-prev.length)*t)*f,
      prev.v+dz*t-dx*bend);
    };
    for(let j=0;j<5;j++){
     const t=j*.2;
     for(let k=0;k<3;k++){
      const f=.35+.123*k,bend=(j+k)%2?.026:-.026;
      quad(picket(t,f,bend),picket(t+.2,f,-bend),picket(t+.2,f+.092,-bend),picket(t,f+.092,bend),
       k===1?0x896036:0xa77a48,.78+.14*Math.cos(j*14+k));
     }
     if(j>0)timber(picket(t,.22,0),picket(t,.84+.066*Math.cos(t*72),0),.006,wood);
    }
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
   const profile=[[0,.041],[.024,.054],[.073,.068],[.079,.068],[.1,.061],[.106,.06],[.112,.057],
    [.129,.034],[.139,.034],[.141,.043],[.151,.043],[.151,.028],[.134,0]];
   for(let j=0;j<10;j++)for(let k=1;k<profile.length;k++){
    const lo=profile[k-1],hi=profile[k],col=k===12?0x321d16:k>=9?0xc58854:k===3||k===5?0x472719:body;
    quad(pt(lo,j),pt(hi,j),pt(hi,j+1),pt(lo,j+1),col,k===1?.68:1);
    if(k===4)tri(pt(lo,j),pt(hi,j+.5),pt(lo,j+1),0x522d1d);
   }
  }
  if(id==='kiln'){
   // 窑口中心来自归一化 kiln 网格最上部的环，烟从窑内升起。
   smokeOrigin=at(.174,.476*r,-.197);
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
    const cloth=(t,h,off=0)=>at(u+.055*t+.012*Math.sin(12*h)*h,H-h,
      .58+.007*Math.sin(h*23+t*3)+off);
    const start=positions.length;
    for(const [A,B,col] of [[.028,.068,0x932d19],[.068,.084,0xf0bd71],[.084,.16,0xb8311c],
      [.16,.225,0xb8311c],[.225,.263,0xb8311c],[.263,.285,0xe8bd73]]){
     for(let j=0;j<6;j++){
      const left=j/3-1,right=(j+1)/3-1;
      quad(cloth(left,A),cloth(left,B),cloth(right,B),cloth(right,A),col,.9+.14*Math.sin(j*5));
     }
    }
    for(const side of [-1,1]){
     for(const h of [.102,.151,.2])
      quad(cloth(0,h,.004),cloth(.79*side,h+.043,.004),cloth(.79*side,h+.056,.004),
       cloth(0,h+.013,.004),0xf7ca78);
     tri(cloth(side,.285),cloth(side,.375),cloth(0,.285),0xb43321);
    }
    banners.push({start,end:positions.length,top:y+H-.028,sign});
    vessel(.219*sign,.587,1.32,0x654133);
    basket(...at(.31*sign,.003,.436),.087);
    basket(...at(.394*sign,.003,.421),.066,false);
   }
  }else{
   vessel(-.217,.585,.92,0xa25731);
   vessel(-.339,.55,.72,0x845537);
   if(store||index%2===0){
    // 立于粮仓或民房外的晒谷架，粟穗绑在横杆上晾干。
    const U=store?0:broad?.59:.494,V=store?.532:0;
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
    const stack=broad?.579:.478,base=ground(stack,0);
    for(let row=0;row<3;row++)for(let j=0;j<4-row;j++){
     const u=stack+(j-1.5+row*.5)*.054,h=base+.024+.045*row;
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
 if(banners.length){
  for(const banner of banners)banner.rest=geom.attributes.position.array.slice(banner.start,banner.end);
  geom.attributes.position.setUsage(T.DynamicDrawUsage);
 }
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
    float flecks=texture2D(claySand,uvClay*.91+vec2(.33,.26)).r;
    diffuseColor.rgb*=clamp(.16+grit*1.41+mineral*.91+flecks*.57,.33,1.53)*stratum;
   `);
 };
 const props=new T.Mesh(geom,baseMat);
 frame.name='村落 · 围栏与晒谷架';props.name='村落 · 台基与陶器';
 for(const obj of [frame,props]){obj.castShadow=obj.receiveShadow=true;scene.add(obj)}
 // 陶窑余烟。每个粒子都面向当前相机，镜像相机也使用自己的视线方向。
 let smoke;
 if(smokeOrigin){
  const material=new T.MeshBasicMaterial({color:0xdcdacb,transparent:true,depthWrite:false});
  material.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 wisp;\n'+shader.vertexShader.replace('#include <project_vertex>',`
    vec4 mvPosition=modelViewMatrix*instanceMatrix[3];
    mvPosition.xy+=position.xy*instanceMatrix[0].x;
    wisp=vec3(position.xy,instanceMatrix[2].z);
    gl_Position=projectionMatrix*mvPosition;
   `);
   shader.fragmentShader='varying vec3 wisp;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    diffuseColor.a*=wisp.z*(1.-smoothstep(.0,.5,length(wisp.xy)));
   `);
  };
  smoke=new T.InstancedMesh(new T.PlaneGeometry(1,1),material,18);
  smoke.name='石滩 · 陶窑余烟';smoke.position.fromArray(smokeOrigin);
  smoke.boundingSphere=new T.Sphere(new T.Vector3(.52,.91,0),1.85);
  smoke.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(smoke);
 }
 return {
  update(sec){
   const pos=geom.attributes.position;
   pos.clearUpdateRanges();
   for(const {start,end,top,sign,rest} of banners){
    for(let i=start;i<end;i+=3){
     const j=i-start,d=top-rest[j+1],wave=Math.sin(4*sec-15*d+.55*sign);
     pos.array[i]=rest[j]+d*d*(.26+.13*wave);
     pos.array[i+2]=rest[j+2]+d*d*.058*wave;
    }
    pos.addUpdateRange(start,end-start);
   }
   if(banners.length)pos.needsUpdate=true;
   if(!smoke)return;
   for(let i=0;i<smoke.count;i++){
    const t=(sec*.116+i/smoke.count)%1;
    const drift=.16*Math.sin(5*t+sec*.52),r=.123+t*.78;
    m.makeScale(r,r,.254*Math.sin(Math.PI*Math.sqrt(t))*(1-t));
    m.setPosition(t*(.91*t+drift),1.82*t,.18*t*Math.cos(6*t+sec*.6));
    smoke.setMatrixAt(i,m);
   }
   smoke.instanceMatrix.needsUpdate=true;
  },
  dispose(){
   if(smoke){smoke.removeFromParent();smoke.dispose();smoke.geometry.dispose();smoke.material.dispose()}
   frame.dispose();
   for(const obj of [frame,props]){obj.removeFromParent();obj.geometry.dispose();obj.material.dispose()}
  }
 };
}
