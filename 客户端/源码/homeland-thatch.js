import * as T from 'three';

// 从主厅模型的顶点提取苫草层的高度。木脊上不再铺草，原模型的体积、柱檐和门廊保持不动。
export function thatchRoof(roof,frame){
 const {min,max,sin,cos,PI}=Math;
 const p=roof.attributes.position,pt=new T.Vector3();
 const n=128,top=new Float32Array(n*n);
 const bin=v=>max(0,min(n-1,Math.floor(n*(v+.5))));
 for(let i=0;i<p.count;i++){
  pt.fromBufferAttribute(p,i).applyMatrix4(frame);
  if(pt.y<.27||pt.y>.54)continue;
  const k=bin(pt.x)+n*bin(pt.z);
  top[k]=max(top[k],pt.y);
 }
 // 由相邻实际采样点拟合坡面，两侧的落水线及坡度各不相同。
 function profile(sign){
  const samples=[];
  for(let j=0;j<n;j++){
   const z=sign*((j+.5)/n-.5);
   if(z<.073)continue;
   const row=[];
   for(let i=bin(-.25);i<=bin(.25);i++)if(top[i+j*n])row.push(top[i+j*n]);
   if(row.length>6)samples.push({z,y:row.sort((a,b)=>a-b)[Math.floor(row.length*.72)]});
  }
  if(samples.length<8)return null;
  const mean=fn=>samples.reduce((sum,s)=>sum+fn(s),0)/samples.length;
  const x=mean(s=>s.z),y=mean(s=>s.y);
  const slope=mean(s=>(s.z-x)*(s.y-y))/mean(s=>(s.z-x)**2);
  if(slope>-.39||slope<-1.5)return null;
  return {edge:max(...samples.map(s=>s.z)),at:z=>y+(z-x)*slope};
 }
 const pos=[],colors=[],indices=[];
 let seed=417;
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 function vertex(x,y,z,c,k){
  pos.push(x,y,z);colors.push(c.r*k,c.g*k,c.b*k);
  return pos.length/3-1;
 }
 function face(a,b,c,d){indices.push(a,b,c,a,c,d)}
 const straw=new T.Color(),twine=new T.Color(0x805334);
 const tint=(t,row)=>{
  straw.set(rnd()<.48?0xaa783c:0xb68a4b);
  return .67+.43*rnd()+.091*sin(71*t+row)+.11*sin(19*t-row)+.046*cos(133*t);
 };
 for(const sign of [1,-1]){
  const slope=profile(sign);
  if(!slope)continue;
  const {edge,at}=slope,rows=4,run=(edge-.05)/rows;
  const width=z=>min(.493,.267+.224*z/edge);
  for(let j=0;j<rows;j++){
   const start=.05+j*run;
   for(let i=0;i<425;i++){
    const t=(i+rnd())/212.5-1;
    const z0=start-.007*rnd(),z1=start+run+.004+.014*rnd()+.004*sin(61*t+3*j);
    const w=.0009+.0021*rnd(),lean=.009*(rnd()-.5);
    const light=tint(t,j);
    const height=.004+.006*rnd();
    let last;
    for(const u of [0,.68,1]){
     const z=z0+(z1-z0)*u,x=t*width(z)+lean*u;
     const y=at(z)+height+.006*u+.002*sin(t*42+u*1.6)-max(z-edge,0)*.9;
     const k=light*(.59+.45*u);
     const a=vertex(x-w,y,sign*z,straw,k),b=vertex(x+w,y+.001,sign*z,straw,k*.88);
     if(last)face(last[0],a,b,last[1]);
     last=[a,b];
    }
    // 外檐收尖并下垂，打散模型笔直的切边。
    if(j===rows-1){
     const tip=vertex(t*width(z1)+lean,at(z1)-.011-rnd()*.017,sign*(z1+.006),straw,.48*light);
     indices.push(...last,tip);
    }
   }
  }
  // 横压苫草的麻索和两边绑缚的绳股。
  for(const row of [1,3]){
   const z=.05+run*row-.014;
   const length=width(z)-.011;
   let base;
   for(let j=0;j<=112;j++){
    const x=(j/56-1)*length,drop=.004*sin(12*x+row);
    const first=pos.length/3;
    for(let i=0;i<6;i++){
     const a=i*PI/3+j*.25;
     vertex(x,at(z)+.017+drop+.0036*cos(a),sign*(z+.0036*sin(a)),twine,j%2?1.17:.85);
    }
    if(j)for(let i=0;i<6;i++)face(base+i,base+(i+1)%6,first+(i+1)%6,first+i);
    base=first;
   }
  }
 }
 // 两侧斜坡从短脊向两角展开。较短的束尾跨过斜脊，压住前后坡的草梢。
 if(!pos.length)return null;
 for(const sign of [-1,1]){
  for(let j=0;j<4;j++){
   const blades=76+j*51;
   for(let i=0;i<blades;i++){
    const t=(i+rnd())/blades*2-1,light=tint(t,j);
    const start=.295+j*.049-.004*rnd(),end=start+.052+.009*rnd();
    const w=.0017+.0013*rnd(),rise=.004+.007*rnd();
    let previous;
    for(const u of [0,.72,1]){
     const x=start+(end-start)*u;
     const z=-.033+t*(.027+1.41*(x-.276));
     const y=.847-1.113*x+rise+.007*u;
     const a=vertex(sign*x,y,z-w,straw,light*(.63+.41*u));
     const b=vertex(sign*x,y+.001,z+w,straw,light*(.55+.34*u));
     if(previous)face(previous[0],a,b,previous[1]);
     previous=[a,b];
    }
   }
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.93,side:T.DoubleSide});
 return {geometry,material,detail:true,frame:new T.Matrix4()};
}
