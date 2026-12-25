// 山形只改变山体、植被和色彩。相同种子的通行区域、河道和补给费用保持一致。
export const mountainTypes={
 mixed:{label:'自然混合'},
 granite:{label:'花岗石峰',color:0xa19f97,rock:0xb7b5ab,trees:3},
 loess:{label:'黄土塬',color:0xc59957,rock:0xd6a45e,trees:1},
 pine:{label:'秦岭松山',color:0x48644a,rock:0x797d6a,trees:19},
 red:{label:'丹霞赤壁',color:0xae5c3f,rock:0xb86143,trees:2},
};
const choices=['loess','granite','pine','red'];
const tau=Math.PI*2;
export function mountainStyle(value){
 return Object.hasOwn(mountainTypes,value)?value:'mixed';
}
// 对山脊连通分量取样，避免相邻两座山在中间突然变成不同的岩性。
export function ridgeKinds(data,mode){
 const result=new Map();
 const types=mountainStyle(mode);
 let seed=1729;
 for(const s of data.seed)seed=Math.imul(seed,31)+s.codePointAt(0)|0;
 for(const peak of data.cells){
  if(peak.kind!=='mountain'||result.has(peak.i))continue;
  let h=Math.imul(peak.i+seed,0x45d9f3b);
  h=Math.imul(h^(h>>>16),0x45d9f3b);
  const type=types==='mixed'?choices[(h>>>12)%choices.length]:types;
  const stack=[peak.i];result.set(peak.i,type);
  while(stack.length){
   for(const j of data.neighbors[stack.pop()]){
    if(data.cells[j].kind==='mountain'&&!result.has(j)){
     stack.push(j);result.set(j,type);
    }
   }
  }
 }
 return result;
}

// 一块地形使用一个山体网格。水平岩层、沟壑和削壁由不同的截面组成，
// 顶部与坡脚均带有不对称扰动，并将较小的支脊嵌入主峰。
export function ridgeGeometry(T){
 const vertices=[],indices=[],colors=[],uv=[];
 const color=new T.Color();
 function buttress(type,x,y,z,width,height,depth,angle,rand,small){
  const config=mountainTypes[type];
  const ochre=type==='loess',red=type==='red',pine=type==='pine';
  const n=small?32:72;
  const bands=ochre?17:red?20:12;
  const seed=rand()*tau,shift=rand()*.3-.15,tilt=rand()*.16-.08;
  const co=Math.cos(angle),si=Math.sin(angle);
  const cap=new T.Color(ochre?0x999340:red?0xb38255:0xb2ae9d);
  const base=vertices.length/3;
  const hue=.88+rand()*.23;
  for(let k=0;k<=bands;k++){
   const t=k/bands;
   // 平顶黄土与丹霞的陡壁、花岗岩的尖削岩脊、松山饱满的岗顶。
   const slope=ochre?1-.12*t-.16*Math.pow(t,15):red?1-.29*t-.15*Math.pow(t,13)
     :pine?Math.sqrt(Math.max(.02,1-t*t)):.94-.2*t-.43*Math.pow(t,4);
   const layer=red?.055*Math.sin(k*2.4+seed):ochre?.014*Math.cos(k*2.3):.054*Math.sin(k*2.9+seed);
   for(let j=0;j<=n;j++){
    const a=tau*(j%n)/n,cs=Math.cos(a),sn=Math.sin(a);
    const flute=.5+.5*Math.sin(a*11+seed+.8*Math.sin(a*4+t*.81)+.36*t);
    const gully=ochre?.42*Math.pow(flute,3)*(.64+.36*(1-t)):red?.175*flute:.19*flute;
    const grain=.117*Math.sin(a*3+seed)+.097*Math.sin(a*7+seed*2)+.057*Math.sin(a*13+.76*t+seed)+.027*Math.sin(17*a+6*t+seed);
    const p=slope*(1+grain-gully+layer);
    const u=p*cs+shift*t,v=p*sn+tilt*t;
    const spread=(.045*Math.sin(a*3+seed)+.019*Math.cos(a*6+seed));
    const crown=(ochre?.12:red?.42:1)*spread;
    const elev=t+crown*t+(ochre?.012:.044)*Math.sin(a+seed)*t+(red?.015*Math.cos(a*2+t*3):0);
    vertices.push(x+width*u*co-depth*v*si,y+height*elev,z+depth*v*co+width*u*si);
    const weather=.88+.1*Math.cos(a*5+t+seed)+.12*Math.sin(a*11+seed)-gully;
    const band=red?.845+.19*Math.cos(k*2.21+seed)+.1*Math.cos(k*3.1):ochre?.96+.07*Math.sin(k*3.44):1;
    color.setHex(config.rock);
    if(k===bands)color.lerp(cap,ochre?.89:.62);
    color.multiplyScalar(hue*(.64+.39*t)*weather*band);
    colors.push(color.r,color.g,color.b);
    uv.push(j/n*(small?2:3)+seed*.13,(y+height*elev)*(ochre?.43:.62)+.034*Math.sin(a*3+seed));
    if(j&&k){
     const b=base+k*(n+1)+j;
     indices.push(b-n-2,b-1,b,b-n-2,b,b-n-1);
    }
   }
  }
  // 单独的顶盖法线，令断崖上缘保持清晰。
  const head=vertices.length/3;
  const rim=base+bands*(n+1);
  for(let j=0;j<n;j++){
   const at=(rim+j)*3;
   vertices.push(...vertices.slice(at,at+3));
   colors.push(...colors.slice(at,at+3));
   uv.push((vertices[at]-x)*.66,(vertices[at+2]-z)*.66);
   indices.push(head+n,head+(j+1)%n,head+j);
  }
  vertices.push(x+shift*width*co-tilt*depth*si,y+height*(red||ochre?1.01:1.081),z+tilt*depth*co+shift*width*si);
  color.lerp(cap,.68);colors.push(color.r,color.g,color.b);uv.push(0,0);
 }
 return {
  peak(c,type,rand,sample,objects,plants){
   const {x,z}=c,base=sample(x,z),spin=rand()*tau;
   const granite=type==='granite',pine=type==='pine',red=type==='red',loess=type==='loess';
   const rise=(.74+rand()*.39)*(granite?.82:pine?.65:red?1.03:.49);
   const w=granite?.71:loess?1.31:1.12;
   if(!pine){
    buttress(type,x,base-1.26,z,w,1.26+rise,w*(.65+.24*rand()),spin,rand,false);
    if(loess&&rand()<.65)objects.push({id:'oak',x,z,r:.32+rand()*.16,angle:spin,
      y:base+rise-.025,value:.85,stretch:.85});
    const count=granite?3:red?4:2;
    for(let j=0;j<count;j++){
     const a=spin+j*2.4+rand()*.24,d=.42+rand()*.47;
     const X=x+d*Math.sin(a),Z=z+d*Math.cos(a),s=sample(X,Z);
     if(s<.35)continue;
     buttress(type,X,s-.84,Z,.37+rand()*.21,.91+rise*(.23+rand()*.48),.37+rand()*.14,a,rand,true);
    }
   }
   if(granite||pine){
    objects.push({id:granite?'cliff':'outcrop',x,z,r:granite?2.33+rand()*.4:1.52,
     angle:spin,y:base-(granite?.42:.21),value:granite?1.16:.98,stretch:granite?1.17:.83});
   }
   const count=mountainTypes[type].trees;
   for(let j=0;j<count;j++){
    const a=spin+j*2.4,d=pine?.24+rand()*.88:.84+rand()*.36;
    const X=x+Math.cos(a)*d,Z=z+Math.sin(a)*d,ground=sample(X,Z);
    if(ground<.37)continue;
    const size=(pine?.51:.29)+rand()*.44;
    plants.push({x:X,z:Z,r:size,pine:!loess});
    if(pine&&j===2)objects.push({id:'pine',x:X,z:Z,r:size+.42,angle:a,y:ground-.075,value:.97});
   }
  },
  finish(){
   if(!indices.length)return null;
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
   g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);
   g.computeVertexNormals();return g;
  }
 };
}
