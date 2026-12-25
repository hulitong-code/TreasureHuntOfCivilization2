import * as T from 'three';

// 按村庄朝向搭建小院的木栅。所有木料共用几何体和一次实例绘制。
export function courtyards(lots, sample, scene){
 const shapes=[],colors=[];
 const m=new T.Matrix4(),q=new T.Quaternion(),a=new T.Vector3(),b=new T.Vector3(),dir=new T.Vector3();
 const up=new T.Vector3(0,1,0),size=new T.Vector3(),mid=new T.Vector3();
 function timber(x,y,z,X,Y,Z,r,tone){
  a.set(x,y,z);b.set(X,Y,Z);dir.subVectors(b,a);
  size.set(r,dir.length(),r);q.setFromUnitVectors(up,dir.normalize());
  m.compose(mid.addVectors(a,b).multiplyScalar(.5),q,size);
  shapes.push(m.clone());colors.push(new T.Color(tone));
 }
 for(const p of lots){
  if(p.id==='tower')continue;
  let prev;
  for(let j=0;j<12;j++){
   const az=p.angle+1.08+.319*j,r=p.r*(.735+.025*Math.sin(j));
   const x=p.x+r*Math.sin(az),z=p.z+r*Math.cos(az),y=sample(x,z);
   const h=.157+.038*Math.sin(x*31+z*42);
   if(y<.1||Math.abs(y-p.y)>.21){prev=null;continue}
   timber(x,y-.026,z,x+.017*Math.sin(x*12),y+h,z,.016,0x805731);
   if(prev){
    for(const k of [.063,.126])timber(prev.x,prev.y+k,prev.z,x,y+k,z,.011,0xa48256);
   }
   prev={x,y,z};
  }
 }
 const fences=new T.InstancedMesh(new T.CylinderGeometry(.76,1,1,6),new T.MeshStandardMaterial({roughness:1}),shapes.length);
 shapes.forEach((m,i)=>{fences.setMatrixAt(i,m);fences.setColorAt(i,colors[i])});
 fences.receiveShadow=fences.castShadow=true;scene.add(fences);
 // 陶窑余烟。粒子沿风向飘散，经过一段时间后重复使用。
 const kiln=lots.find(l=>l.id==='kiln');
 const smoke=document.createElement('canvas');smoke.width=smoke.height=96;
 const ctx=smoke.getContext('2d'),g=ctx.createRadialGradient(48,48,2,48,48,48);
 g.addColorStop(0,'#fffffff0');g.addColorStop(.47,'#ffffff88');g.addColorStop(1,'#ffffff00');
 ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
 const haze=new T.CanvasTexture(smoke);
 const sprites=Array.from({length:kiln?18:0},()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map:haze,color:0xe3dbc4,transparent:true,depthWrite:false}));
  scene.add(sprite);return sprite;
 });
 return {
  update(sec){
   sprites.forEach((s,i)=>{
    const t=(sec*.116+i/sprites.length)%1;
    const drift=.16*Math.sin(5*t+sec*.52);
    s.position.set(kiln.x+t*(.91*t+drift),kiln.y+.33+1.82*t,kiln.z+.18*t*Math.cos(6*t+sec*.6));
    s.scale.setScalar(.16+t*.72);
    s.material.opacity=.23*Math.sin(Math.PI*Math.sqrt(t))*(1-t);
   });
  },
  dispose(){
   for(const s of sprites){s.removeFromParent();s.material.dispose()}
   haze.dispose();fences.removeFromParent();fences.dispose();fences.geometry.dispose();fences.material.dispose();
  }
 };
}
