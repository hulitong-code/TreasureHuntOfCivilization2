import * as T from 'three';
import {createForest} from './foliage.js';

const TAU = 2 * Math.PI;
const TILE = 384;
const lerp=(a,b,t)=>a+(b-a)*t;
const saturate=t=>Math.min(1,Math.max(0,t));
// Independent of the order in which the camera reveals patches.
function scatter(i,j,salt){
  let n=Math.imul(i,0x1f1f1f1f)^Math.imul(j,0x6c8e9cf5)^salt;
  n=Math.imul(n^(n>>>16),0x7feb352d);
  n=Math.imul(n^(n>>>15),0x846ca68b);
  return ((n^(n>>>16))>>>0)/4294967296;
}
function seeded(seed){
  let state=2166136261;
  for(const ch of String(seed))state=Math.imul(state^ch.charCodeAt(0),16777619);
  return ()=>((state=Math.imul(1664525,state)+1013904223|0)>>>0)/4294967296;
}

// One locally drawn atlas. Its pixels are reusable across map seeds; each
// landscape owns a GPU texture which is retired together with its materials.
let nursery;
export function drawPlants(){
  if(nursery)return nursery;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=TILE*4;
  const ctx=canvas.getContext('2d'), rnd=seeded('xia-hegu-woodland-2');
  function tile(n,paint){
    ctx.save();ctx.translate(n%4*TILE,Math.floor(n/4)*TILE);
    ctx.beginPath();ctx.rect(5,5,TILE-10,TILE-10);ctx.clip();paint();ctx.restore();
  }
  function line(x,y,X,Y,w,c){
    ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();
  }
  function ellipse(x,y,rx,ry,a,c){
    ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,rx,ry,a,0,TAU);ctx.fill();
  }
  function leaf(x,y,a,size,c){
    const x1=Math.cos(a)*size,y1=Math.sin(a)*size;
    ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(x,y);
    for(const s of [-1,1]){
      for(let j=1;j<8;j++){
        const u=s===1?1-j/8:j/8;
        const v=s*(j%2?.28:.20)*(1-(u-.5)**2*3.1);
        ctx.lineTo(x+u*x1+v*y1,y+u*y1-v*x1);
      }
      if(s===-1)ctx.lineTo(x+x1,y+y1);
    }
    ctx.closePath();ctx.fill();
    if(size>14)line(x,y,x+x1*.85,y+y1*.85,.9,'#ffeaaa66');
  }
  const patina=['#2b3921','#405229','#546433','#6a7b3b','#7f8f49','#95a355','#abba6c','#c8cc83'];
  function broad(n){
    const nodes=[];
    for(let i=0;i<14;i++){
      const angle=TAU*i*.382+n,d=128*Math.sqrt((14-i)/14);
      const x=192+Math.cos(angle)*d,y=192+Math.sin(angle)*d*(.68+rnd()*.25);
      line(190,240,x,y,5,'#645130');
      const rad=29+rnd()*22;
      ellipse(x+3,y+8,rad*.75,rad*.66,angle,patina[0]);
      nodes.push([x,y,angle,rad]);
    }
    for(const [x,y,a,rad] of nodes){
      for(let j=0;j<12;j++){
        const b=a+TAU*j/12+.25*rnd(),r=rad*(.47+.72*rnd());
        const u=Math.cos(b),v=Math.sin(b);
        const x0=x+u*r,y0=y+v*r;
        line(x,y,x0,y0,2,'#5a542d');
        const base=Math.floor(1.4+1.7*rnd()+1.6*(1-v)/2);
        for(let k=0;k<9;k++){
          const t=.1+k/10;
          const angle=b+(k%2?.82:-.82)+rnd()*.5;
          const size=8+9*rnd();
          leaf(x+r*u*t,y+r*v*t,angle,size,patina[Math.min(7,base+Math.floor(rnd()*2.1+t*1.9))]);
        }
        leaf(x0,y0,b,12+6*rnd(),patina[base+2]);
      }
    }
  }
  for(let i=0;i<4;i++)tile(i,()=>broad(i));
  function pine(){
    const conifer=['#1e392b','#30533b','#456f45','#59864e','#7b9654','#9baf6e'];
    for(let n=0;n<11;n++){
      const a=TAU*(n/11+.024*rnd()),r=125+38*rnd(),u=Math.cos(a),v=Math.sin(a);
      const x=192-u*7,y=192-v*7;
      line(x,y,x+u*r,y+v*r,4,'#543e29');
      for(let k=0;k<16;k++){
        const offset=(k%2?1:-1)*(.56+.68*rnd()),b=a+offset,t=k/17;
        const X=x+u*r*t,Y=y+v*r*t;
        const len=r*(.39-.23*t)*(.77+.33*rnd());
        const dx=Math.cos(b)*len,dy=Math.sin(b)*len;
        line(X,Y,X+dx,Y+dy,7,conifer[0]);
        for(let j=0;j<19;j++){
          const side=b+(j%2?.72:-.72)+rnd()*.37;
          const h=j/19,px=X+h*dx,py=Y+h*dy;
          const tone=Math.min(5,Math.floor(.44+h*1.32+1.86*rnd()+.72*(1-v)));
          line(px,py,px+16*Math.cos(side),py+16*Math.sin(side),2.7,conifer[tone]);
        }
      }
    }
  }
  for(let i=4;i<=5;i++)tile(i,pine);
  // Vertically streaked bark. Forked lateral branches are drawn at their real
  // positions in space rather than embedded in a camera-facing canopy.
  tile(6,()=>{
    ctx.fillStyle='#604d38';ctx.fillRect(0,0,TILE,TILE);
    for(let i=0;i<3700;i++){
      let x=rnd()*TILE,y=rnd()*TILE;
      line(x,y,x+7*rnd()-3.5,y-6-81*rnd(),.6+rnd()*4.4,
        ['#281d1688','#af895955','#b88b5944','#33201777'][i%4]);
    }
  });
  tile(7,()=>{
    const g=ctx.createLinearGradient(0,0,0,TILE);
    g.addColorStop(0,'#704827');g.addColorStop(.29,'#b87932');
    g.addColorStop(.54,'#bd883b');g.addColorStop(.8,'#90602e');g.addColorStop(1,'#704827');
    ctx.fillStyle=g;ctx.fillRect(0,0,TILE,TILE);
    for(let i=0;i<5500;i++){
      const x=rnd()*384,y=rnd()*384;
      line(x,y,x+rnd()*5,y-6*rnd(),1+rnd()*4,i%3?'#dfa9624e':'#533e2777');
    }
  });
  function spray(n,reeds) {
    const hues = n===9?['#686330','#827d33','#a49242','#bfad54','#d7c76d','#e5da87']:
      ['#354423','#55672b','#657c35','#8b9c40','#a6b450','#b9c56b'];
    const count=reeds?35:29;
    for(let j=0;j<count;j++){
      const x=192+(rnd()-.5)*129,y=374-rnd()*32;
      const s=(rnd()-.5)*(reeds?135:264),h=(reeds?222:187)+rnd()*125;
      const X=x+s+18,Y=y-h+Math.abs(s)*.52;
      const width=2.5+rnd()*4;
      ctx.fillStyle=hues[Math.floor(rnd()*hues.length)];
      ctx.beginPath();ctx.moveTo(x-width,y);
      ctx.quadraticCurveTo(x+s*.17-width,y-h*.73,X,Y);
      ctx.quadraticCurveTo(x+s*.15+width,y-h*.67,x+width*.55,y);ctx.fill();
      if(reeds&&j%5===0){
        line(x,y,X,Y,2,'#a9aa5b');ellipse(X,Y,5,23,s*.003,'#944e2c');
      } else if(n===10&&j%6===0){
        line(x,y,X,Y,2.5,'#859145');
        for(let k=0;k<6;k++)ellipse(X+8*Math.cos(k),Y+8*Math.sin(k),7,4,k,'#eee6bb');
        ellipse(X,Y,6,6,0,'#edac45');
      }
    }
  }
  function millet(n){
    const straw=ctx.createLinearGradient(0,37,0,371);
    straw.addColorStop(0,'#f7d477');straw.addColorStop(.45,'#d5a438');
    straw.addColorStop(1,'#807330');
    for(let i=0;i<51;i++){
      const x=15+rnd()*350,y=377-rnd()*25,wind=(rnd()-.33)*47;
      const X=x+wind,Y=18+rnd()*102+Math.sin(x*.03+n)*10;
      ctx.strokeStyle=straw;ctx.lineWidth=3+rnd()*2;
      ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x-3,y-191,X,Y);ctx.stroke();
      for(let k=0;k<4;k++){
        const h=y-(y-Y)*(.1+k*.15),w=(k%2===0?-1:1)*(23+rnd()*37);
        const u=x+wind*k*.12;
        ctx.fillStyle=['#98802a','#b6922f','#d3a73a','#dfb844','#e2b94b'][k+(rnd()<.5?1:0)];
        ctx.beginPath();ctx.moveTo(u,h);ctx.quadraticCurveTo(u+w*.32,h-92,u+w,h-37);
        ctx.quadraticCurveTo(u+w*.38,h-57,u,h+16);ctx.fill();
      }
      const dx=8+rnd()*15,fall=48+49*rnd();
      for(let k=0;k<18;k++){
        const t=k/18,px=X+dx*(1-(1-t)**3),py=Y+t*t*fall;
        const r=4.3+3.7*Math.sin(t*3.2);
        ellipse(px,py,r,8,.24,'#b86b21');
        ellipse(px-1.6,py-1.9,r*.88,5.9,.35,['#e7a335','#f4bd49','#fdd064','#ffe094'][i%4]);
        ellipse(px-3.7,py-3,2.3,3.2,.32,'#ffe49d');
      }
    }
  }
  for(let i=8;i<12;i++)tile(i,()=>spray(i,i===11));
  for(let i=12;i<16;i++)tile(i,()=>millet(i));
  nursery=canvas;
  return canvas;
}

export function createBotany() {
  const texture=new T.CanvasTexture(drawPlants());
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  const material=new T.MeshLambertMaterial({
    map:texture,vertexColors:true,side:T.DoubleSide,alphaTest:.38,
  });

  const breeze={value:0};
  const forest=createForest(texture,breeze,seeded);
  material.onBeforeCompile=shader=>{
    shader.uniforms.breeze=breeze;
    shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     float heightWeight=fract(uv.y*4.);
     float phase=position.x*2.37+position.z*3.41+breeze*1.54;
     float air=sin(phase)+.37*sin(3.1*phase+.7*breeze);
     transformed.x+=.012*heightWeight*air;
     transformed.z+=.007*heightWeight*cos(phase);
    `);
  };
  function grow(group,plants,grass,crops,sample,seed,fieldAt,bounds){
    if(!plants.length&&!grass.length&&!crops.length&&!(fieldAt&&bounds))return;
    const rand=seeded(seed);
    const pos=[],normal=[],color=[],uv=[],index=[];
    const tint=new T.Color();
    // Unit quad corners go left to right along the lower edge, then back
    // along the upper edge. Soft upward normals keep flat leaf cards hidden.
    function quad(a,b,c,d,tile,light=1,nx=0,ny=1,nz=0,low=1){
      const i=pos.length/3;
      pos.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],d[0],d[1],d[2]);
      for(let j=0;j<4;j++) {
        const k=(j<2?low:1)*light;
        color.push(tint.r*k,tint.g*k,tint.b*k);
        normal.push(nx,ny,nz);
      }
      const x=(tile%4)*.25,y=1-Math.floor(tile/4)*.25;
      const margin=7/(4*TILE);
      uv.push(x+margin,y-.25+margin,x+.25-margin,y-.25+margin,
              x+.25-margin,y-margin,x+margin,y-margin);
      index.push(i,i+1,i+2,i+2,i+3,i);
    }
    function blade(x,y,z,r,h,a,tile,light) {
      const p=r*Math.abs(Math.cos(a)),q=r*Math.sin(a),vz=h*(.23+rand()*.32),vx=h*(rand()-.4)*.17;
      quad([x-p,y,z+q],[x+p,y,z-q],[x+p+vx,y+h,z-q-vz],[x-p+vx,y+h,z+q-vz],
        tile,light,.04,.95,.31,.75);
    }
    const rich=plants.length<375;
    forest.grow(group,plants,sample,seed);
    for(const {x,z,r,reed} of grass){
      const y=sample(x,z);if(y<.025&&!reed)continue;
      const tile=reed?11:Math.floor(8+2.18*rand());
      const a=(rand()-.5)*1.8;
      tint.setRGB(1.2+.27*rand(),1.12+.22*rand(),1.05+.21*rand());
      blade(x,y-.018,z,r*.73,r*1.25,a,tile,1);
      if(reed||rich)blade(x+.018,y-.016,z+.012,r*.68,r*1.05,a+1.77,tile,.89);
    }
    if((fieldAt&&bounds)||crops.length){
      const mapRand=seeded(String(seed).replace(/#-?\d+_-?\d+$/,''));
      const salt=mapRand()*4294967296|0,phase=mapRand()*TAU;
      const angle=(mapRand()>.5?-1:1)*(.25+.27*mapRand()),u=Math.cos(angle),v=Math.sin(angle);
      // The field is planted in a single curved coordinate system. A patch
      // owns a short piece of a row iff its midpoint is inside the patch.
      const x0=bounds?.x0??Math.min(...crops.map(c=>c.x))-1;
      const z0=bounds?.z0??Math.min(...crops.map(c=>c.z))-1;
      const x1=bounds?x0+bounds.edge:Math.max(...crops.map(c=>c.x))+1;
      const z1=bounds?z0+bounds.edge:Math.max(...crops.map(c=>c.z))+1;
      const weight=fieldAt??((x,z)=>{
        let d2=1;
        for(const c of crops)d2=Math.min(d2,(c.x-x)**2+(c.z-z)**2);
        return saturate(1.6-1.6*d2);
      });
      const dx=(x1-x0)/2,dz=(z1-z0)/2,cx=x0+dx,cz=z0+dz;
      const along=cx*u+cz*v,across=cz*u-cx*v;
      const extentS=dx*u+dz*Math.abs(v)+.32,extentT=dx*Math.abs(v)+dz*u+.57;
      const ds=.223,dt=.147;
      const imin=Math.floor((along-extentS)/ds),imax=Math.ceil((along+extentS)/ds);
      const jmin=Math.floor((across-extentT)/dt),jmax=Math.ceil((across+extentT)/dt);
      const bend=(s,t)=>t+.225*Math.sin(s*.87+t*.47+phase)+.192*Math.sin(s*.47-t*.36)
        +.029*Math.sin(s*2.57+t*1.3+phase);
      const corner=(s,t)=>{
        const q=bend(s,t),X=u*s-v*q,Z=v*s+u*q;
        return [X,sample(X,Z)+.011,Z];
      };
      for(let j=jmin;j<=jmax;j++){
        const lane=scatter(j,11,salt);
        // Unplanted furrows make narrow, irregular access paths.
        if(lane<.066)continue;
        const offset=scatter(j,18,salt),row=(j+.14*lane)*dt;
        const lum=.91+.17*scatter(j,33,salt);
        let left,right;
        for(let i=imin;i<=imax;i++){
          const s=(i+offset)*ds,t=bend(s,row),x=u*s-v*t,z=v*s+u*t;
          if(x<x0||x>=x1||z<z0||z>=z1)continue;
          const w=weight(x,z);
          if(w<.22){left=right=null;continue}
          const a=scatter(i,j,salt),b=scatter(i,j,salt^4181),c=scatter(i,j,salt^7634);
          const path=Math.abs(Math.sin(.36*s+.074*t+.096*Math.sin(1.19*t)+phase));
          const edge=saturate((w-.3)*1.94+.18*Math.sin(4*s+2*t)+.27*(a-.5))
            *saturate((path-.029)*19);
          if(edge<.08||edge<.44*b){left=right=null;continue}
          const y=sample(x,z);
          if(y<.114){left=right=null;continue}
          const spread=.058;
          const lo=s-ds*.5,hi=s+ds*.5;
          left??=corner(lo,row+spread);right??=corner(lo,row-spread);
          const nextLeft=corner(hi,row+spread),nextRight=corner(hi,row-spread);
          tint.setRGB(.9,.93,.87);
          quad(left,nextLeft,nextRight,right,7,lum*(.76+.2*c));
          left=nextLeft;right=nextRight;
          const ripe=saturate(.51+.33*Math.cos(1.71*t-.47*s+phase)+.24*Math.sin(1.72*s+.82*t)
            +.15*Math.sin(4.75*t+2.56*s)+.23*(b-.5));
          // The upper grain catches the light. Leave the lower stalks ochre.
          const h=(.107+.069*a+.035*ripe)*(.38+.62*edge);
          const width=ds*(.645+.117*c)*(.59+.41*edge),d=(c-.5)*.04;
          const yaw=-angle-Math.atan((bend(hi,row)-bend(lo,row))/ds);
          tint.setRGB(lerp(.71,1.41,ripe),lerp(.65,1.29,ripe),lerp(.38,1.14,ripe));
          const p=Math.cos(yaw),q=Math.sin(yaw);
          function sheaf(off,r,H,skew,tile,light){
            const X=x+q*off,Z=z+p*off,dx=p*r+q*skew,dz=-q*r+p*skew;
            const vx=H*(.11+.23*b),vz=-H*(.21+.21*c);
            quad([X-dx,y-.009,Z-dz],[X+dx,y-.009,Z+dz],
              [X+dx+vx,y+H,Z+dz+vz],[X-dx+vx,y+H,Z-dz+vz],tile,light,.13,.974,.18,.63);
          }
          sheaf(d-.022,width,h,.047*(b-.5),12+Math.floor(c*4),lum);
          if(edge>.34){
           sheaf(d+.018,width*.83,h*(.61+.49*b),.063*(a-.38),12+Math.floor(b*4),lum*1.12);
           blade(x,y,z,width*.58,h*.88,yaw+1.55,12+Math.floor(a*4),lum);
          }
        }
      }
    }
    if(!index.length)return;
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
    g.setAttribute('color',new T.Float32BufferAttribute(color,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setIndex(index);
    const mesh=new T.Mesh(g,material);
    mesh.castShadow=true;mesh.receiveShadow=true;
    mesh.name='林木与粟田';
    group.add(mesh);
  }
  return {grow,update(t){breeze.value=t},dispose(){forest.dispose();material.dispose();texture.dispose()}};
}
