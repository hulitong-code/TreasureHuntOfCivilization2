import {finishModel} from './surfaces.js';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {readModel} from './assets.js';
import {buildCompany} from './companies.js';
import {fitCompany,unitScale} from './homeland-scale.js';

// 部件烘到同一份顶点色网格，模型下载期间也能立即选中河畔的人物。
function sculpture(draw){
  const parts=[];
  function shape(geometry,color,x,y,z,tilt=0){
    const g=geometry.toNonIndexed().rotateZ(tilt).translate(x,y,z);
    const tint=new T.Color(color),count=g.attributes.position.count;
    const colors=new T.BufferAttribute(new Float32Array(3*count),3);
    for(let i=0;i<count;i++)colors.setXYZ(i,tint.r,tint.g,tint.b);
    g.setAttribute('color',colors);
    parts.push(g);
  }
  const rod=(color,x,y,z,top,bottom,height,tilt=0,depth=1)=>
    shape(new T.CylinderGeometry(top,bottom,height,12).scale(1,1,depth),color,x,y,z,tilt);
  const oval=(color,x,y,z,w,h,d)=>shape(new T.SphereGeometry(1,14,10).scale(w,h,d),color,x,y,z);
  draw(rod,oval);
  const mesh=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.89}));
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}

function riverChief(){
  return sculpture((rod,oval)=>{
    const skin=0xb7784d,hair=0x271c19,linen=0xf0d39b,leather=0x603322,robe=0x365956,trim=0xba813e;
    for(const side of [-1,1]){
      oval(leather,side*.069,.034,.023,.054,.035,.092);
      rod(0x836643,side*.069,.17,0,.059,.041,.26);
      for(const h of [.09,.13,.17])rod(linen,side*.069,h,0,.05,.05,.012,.08*side);
      rod(robe,side*.174,.608,.018,.072,.068,.247,.29*side);
      rod(trim,side*.21,.492,.02,.07,.071,.026,.29*side);
      oval(skin,side*.219,.453,.034,.041,.055,.044);
    }
    rod(robe,0,.4,0,.118,.202,.35,0,.71);
    rod(trim,0,.242,0,.2,.205,.026,0,.71);
    rod(robe,0,.648,0,.162,.12,.23,0,.68);
    rod(linen,.034,.7,.089,.022,.02,.152,-.67);
    rod(linen,-.014,.666,.1,.026,.022,.22,.65);
    rod(leather,0,.54,0,.139,.144,.068,0,.77);
    oval(trim,0,.54,.106,.042,.032,.012);
    oval(0x8abe98,0,.54,.118,.023,.023,.009);
    rod(skin,0,.78,0,.06,.068,.096);
    oval(hair,0,.897,-.024,.119,.134,.111);
    oval(skin,0,.874,.031,.098,.123,.099);
    oval(hair,0,.806,.088,.084,.072,.051);
    rod(hair,0,.763,.121,.06,.019,.12,-.05,.6);
    oval(skin,0,.86,.128,.018,.027,.018);
    for(const side of [-1,1])rod(hair,side*.041,.897,.123,.008,.009,.054,-side*1.42);
    rod(leather,0,.957,0,.114,.118,.038);
    rod(trim,0,.977,0,.112,.114,.008);
    oval(hair,0,1.044,-.029,.064,.056,.062);
    rod(trim,0,1.018,-.029,.063,.065,.015);
    rod(0x804a26,.227,.51,.072,.019,.016,1.016,-.025);
    for(const h of [.4,.43,.46,.49,.52,.91,.94])rod(linen,.227+(h-.51)*.025,h,.072,.02,.021,.014);
  });
}

function pack(){
  return sculpture((rod,oval)=>{
    rod(0xb97638,0,.11,0,.109,.072,.22);
    for(let i=0;i<7;i++){
      const r=.078+i*.006;
      rod(0xeabb64,0,.012+i*.033,0,r,r,.011);
    }
    oval(0xf6d593,0,.219,0,.094,.052,.094);
    rod(0xa23e25,0,.258,0,.054,.054,.263,Math.PI/2);
    for(const s of [-1,1])rod(0xffdd93,s*.08,.258,0,.058,.058,.017,Math.PI/2);
  });
}

// 给足底一层顺着河岸坡度渐隐的接触阴影。
function contactShadow(ground,{x,z}){
  const geometry=new T.CircleGeometry(1,24).rotateX(-Math.PI/2).scale(.29*unitScale,1,.175*unitScale);
  const p=geometry.attributes.position,y=ground(x,z);
  const color=new T.BufferAttribute(new Float32Array(p.count*4),4);
  for(let i=0;i<p.count;i++){
    p.setY(i,ground(x+p.getX(i),z+p.getZ(i))-y+.005);
    color.setXYZW(i,.022,.014,.008,i===0?.57:0);
  }
  geometry.setAttribute('color',color);
  return new T.Mesh(geometry,new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1
  }));
}

function release(root){
  const resources=new Set(),images=new Set();
  root.traverse(object=>{
    if(!object.isMesh)return;
    resources.add(object.geometry);
    if(object.skeleton)resources.add(object.skeleton);
    for(const material of [].concat(object.material)){
      resources.add(material);
      for(const value of Object.values(material)){
        if(!value?.isTexture)continue;
        resources.add(value);
        images.add(value.image);
      }
    }
  });
  for(const resource of resources)resource.dispose();
  for(const image of images)image?.close?.();
}

export function createActors(scene,ground,founder){
  const chief=new T.Group(),body=new T.Group(),fallback=riverChief();
  chief.name='奠基者';
  chief.position.set(founder.x,ground(founder.x,founder.z),founder.z);
  body.scale.setScalar(unitScale);
  body.add(fallback);
  let shadow=contactShadow(ground,founder);
  chief.add(body,shadow);
  const crew=fitCompany(buildCompany(4,0xa63a20),1,1.25);
  crew.visible=false;
  scene.add(chief,crew);
  let disposed=false;
  async function dressChief(){
    const bytes=await readModel('Dayu.glb');
    if(disposed)return;
    const {scene:model}=await new GLTFLoader().parseAsync(bytes,'');
    if(disposed){release(model);return}
    const box=new T.Box3().setFromObject(model,true);
    const height=box.max.y-box.min.y;
    if(!(height>0&&Number.isFinite(height))){release(model);return}
    const pivot=new T.Group(),scale=1.1/height;
    pivot.add(model);
    pivot.scale.setScalar(scale);
    pivot.position.set(-(box.min.x+box.max.x)/2,-box.min.y,-(box.min.z+box.max.z)/2).multiplyScalar(scale);
    model.traverse(node=>{
      if(node.isMesh)node.castShadow=node.receiveShadow=true;
    });
    finishModel(model,'Dayu');
    body.add(pivot);
    body.remove(fallback);
    release(fallback);
  }
  dressChief().catch(error=>console.warn('大禹模型载入失败，保留河畔奠基者',error));

  // 对应治水工匠的前排和右后排，搬家途中才背起行装。
  const basket=pack(),packs=[basket,basket.clone()];
  crew.add(...packs);
  const detail=crew.getObjectByName(crew.name+' · 近景');
  function update(time,party,selected,founded){
    if(disposed)return;
    chief.visible=!founded;
    body.rotation.y=.26+.032*Math.sin(.77*time)-(selected ? .16 : 0);
    body.scale.y=body.scale.x*(1+Math.sin(time*2.21)*.005);
    crew.visible=!!party;
    if(!party)return;
    const {x,z,yaw,moving,kind,phase}=party;
    const work=phase==='work',dig=work&&kind==='found';
    crew.position.set(x,ground(x,z),z);
    crew.rotation.y=yaw;
    crew.userData.walk(time,moving,18,ground,false);
    // 复用工匠的步态，步态每帧重置胸骨姿势，劳动只叠加上身俯仰。
    if(detail?.visible){
      for(const [i,figure] of detail.children.entries()){
        const chest=figure.children.find(node=>node.isSkinnedMesh)?.skeleton.bones[1];
        if(!chest)continue;
        if(dig)chest.rotation.x+=.36+.34*Math.sin(5.6*time+i*2.3);
        if(work&&kind==='survey')chest.rotation.y+=.35*Math.sin(2*time+i);
      }
    }else{
      if(dig)crew.scale.y*=.94+.06*Math.sin(5.6*time);
    }
    for(const [i,load] of packs.entries()){
      load.visible=work&&kind==='move';
      if(!load.visible)continue;
      const figure=detail?.visible&&detail.children[i*2];
      const px=i ? .18 : 0,pz=i ? -.14 : .195;
      const height=figure ? figure.position.y+.215 : .16;
      load.position.set(px,height+.011*Math.sin(time*13+i),pz-(figure ? .17 : .123));
      load.scale.setScalar(figure?1:.8);
    }
  }
  return {update,relocate(){
    chief.position.y=ground(founder.x,founder.z);
    chief.remove(shadow);release(shadow);
    shadow=contactShadow(ground,founder);
    chief.add(shadow);
  },dispose(){
    if(disposed)return;
    disposed=true;
    chief.removeFromParent();
    crew.removeFromParent();
    release(chief);
    release(crew);
  }};
}
