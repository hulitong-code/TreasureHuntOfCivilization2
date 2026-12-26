import {finishSurface} from './surfaces.js';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {readModel} from './assets.js';

const files=['guard','scout','settler','trader','artisan','farmer'];
const {clamp,smoothstep}=T.MathUtils;
const hip=.48, shin=.21, ankle=hip-2*shin;
const loader=new GLTFLoader();
const templates=new Map();

// 同一职业可能同时在河谷和多个聚点出现，连正在下载的请求也共用。
// 只保存姿态无关的网格和材质模板，加载失败后允许下一次进近重试。
function template(id){
  if(!templates.has(id)){
    const pending=readModel(files[id]+'.glb')
      .then(bytes=>loader.parseAsync(bytes,''))
      .then(({scene})=>normalize(scene,id));
    templates.set(id,pending);
    pending.catch(()=>templates.delete(id));
  }
  return templates.get(id);
}

// 统一到足底为原点、人体高约 1 的空间。武器与背篓可能偏在一侧，
// 用头部估计左右中心、小腿估计前后中心，避免误把一条腿当成装备。
function normalize(scene,id){
  // 农耕者的原始朝向是 +X，其余人物为 +Z。
  if(id===5)scene.rotateY(-Math.PI/2);
  scene.updateMatrixWorld(true);
  const parts=[];
  scene.traverse(node=>{
    if(!node.isMesh)return;
    const geometry=node.geometry.clone().applyMatrix4(node.matrixWorld);
    parts.push({geometry,material:node.material});
  });
  const bounds=new T.Box3().setFromObject(scene,true);
  const height=bounds.max.y-bounds.min.y;
  if(!Number.isFinite(height)||height<=0)throw Error('人物模型尺寸无效');
  const x=[],z=[],heights=[];
  for(const {geometry} of parts){
    const p=geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      const h=(p.getY(i)-bounds.min.y)/height;
      heights.push(h);
      if(h>.83&&h<.91)x.push(p.getX(i));
      if(h>.13&&h<.22)z.push(p.getZ(i));
    }
  }
  const quantile=(values,q)=>values.sort((a,b)=>a-b)[Math.floor(values.length*q)]||0;
  const midX=quantile(x,.5),midZ=quantile(z,.5);
  // 顶部极少量的矛尖不参与身高估计。
  const scale=1/(height*clamp(quantile(heights,.986)+.04,.76,1));
  for(const {geometry,material} of parts){
    geometry.translate(-midX,-bounds.min.y,-midZ).scale(scale,scale,scale);
    skin(geometry,id);
    for(const m of [].concat(material)){
      finishSurface(m,files[id],geometry);
    }
  }
  return parts;
}

// 骨序为腰、胸、两侧的髋膝踝。衣摆向腰部逐渐收拢影响范围，
// 队员手中的盾、杖和背负物保持跟随上身。
function skin(geometry,id){
  const p=geometry.attributes.position;
  const indices=new Uint16Array(p.count*4),weights=new Float32Array(p.count*4);
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),z=Math.abs(p.getZ(i)),y=p.getY(i),j=i*4;
    if(id===0&&p.getX(i)<-.145&&p.getZ(i)>.108&&y>.67){
      // 河卫的石矛原本只到耳边。仅拉长握点上方的裸木，
      // 让原有的缠绳和石刃越过后排盾牌的轮廓。
      const edge=.24*smoothstep(y,.76,.78);
      p.setXYZ(i,p.getX(i)+(p.getX(i)+.18)*edge,
        y+.236*smoothstep(y,.67,.715),p.getZ(i)+(p.getZ(i)-.148)*edge);
    }
    const leg=p.getX(i)<0?2:5;
    const equipment=(id<2?1:id===5?0:smoothstep(y,.27,.43))*
      Math.max(smoothstep(x,.153,.173),smoothstep(z,.116,.136));
    const hem=Math.max(smoothstep(y,.2,.285)*(1-smoothstep(x,.006,.088)),
      id===5?smoothstep(y,.29,.39):0);
    const stride=(1-smoothstep(y,.366,hip))*(1-hem)*(1-equipment);
    const upper=equipment+(1-equipment)*smoothstep(y,.445,.62);
    const toe=y<ankle+shin-.044;
    const blend=toe?1-smoothstep(y,ankle*.72,ankle+.046):smoothstep(y,ankle+shin-.044,ankle+shin+.044);
    indices[j]=toe?leg+2:leg;indices[j+1]=leg+1;indices[j+2]=0;indices[j+3]=1;
    weights[j]=stride*blend;
    weights[j+1]=stride*(1-blend);
    weights[j+2]=(1-stride)*(1-upper);
    weights[j+3]=(1-stride)*upper;
    let grip=0;
    if((id===0||(id===1&&y<.81))&&p.getX(i)<-.108){
      // 河卫和勘河人的右手持长杆。行进时连同手腕抬起，
      // 只有贴近长杆的指掌用满权重，向肘部渐变。
      const hand=smoothstep(y,.4,.53);
      grip=smoothstep(x,.143-.035*hand,.154-.002*hand)*
        smoothstep(p.getZ(i),.116-.105*hand,.134-.06*hand);
    }else if(id===5&&y>.33&&y<.72){
      // 农耕者的锄柄横过腰带。沿木柄轴线绑定双手与锄头，
      // 手肘至肩部逐渐交还胸骨，避免锄柄在挥动时折弯。
      const px=p.getX(i),pz=p.getZ(i);
      const radius=px<-.092?.02:.016;
      const shaft=Math.hypot(y-.47+.108*px,pz-.142-.056*px)<radius?1:0;
      const arm=smoothstep(x,.12,.148)*smoothstep(pz,.078,.094)*
        smoothstep(y,.411,.426)*(1-smoothstep(y,.504,.586));
      const sleeve=smoothstep(x,.13,.16)*smoothstep(y,.486,.535)*
        (1-smoothstep(y,.488,.648));
      grip=Math.max(shaft,arm,sleeve,smoothstep(x,.224,.247));
    }
    if(grip>0){
      indices[j]=8;indices[j+1]=1;indices[j+2]=0;indices[j+3]=1;
      weights[j]=grip;weights[j+1]=0;
      const waist=id===5?(1-upper)*(1-grip):0;
      weights[j+2]=waist;weights[j+3]=1-grip-waist;
    }
  }
  if(id===5&&geometry.index){
    // 原模型在腰前将锄柄和衣带焊接在了一起。只断开横跨二者的三角面。
    const faces=[],tri=geometry.index.array;
    const held=i=>indices[4*i]===8&&weights[4*i]>.999;
    const handle=i=>Math.abs(p.getX(i))<.12&&held(i);
    for(let i=0;i<tri.length;i+=3){
      const a=tri[i],b=tri[i+1],c=tri[i+2];
      if((handle(a)||handle(b)||handle(c))&&(!held(a)||!held(b)||!held(c)))continue;
      faces.push(a,b,c);
    }
    geometry.setIndex(faces);
  }
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  geometry.computeBoundingSphere();
}

// 补全木柄后面原来没有建模的衣襟和两条垂带。所有农耕者共用。
let lining;
function tunic(){
  if(!lining){
    const geo=new T.SphereGeometry(1,32,8);
    const p=geo.attributes.position,colors=[];
    for(let i=0;i<p.count;i++){
      const x=p.getX(i);
      const sash=(x>-.23&&x<.17)||(x>.45&&x<.73);
      colors.push(...new T.Color(sash?0x334643:0x862f1b).toArray());
    }
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    lining=new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true}));
    lining.position.set(.044,-.016,.109);lining.scale.set(.085,.058,.013);
  }
  return lining.clone();
}

// 脚边的柔影补足远景阴影贴图的偏移。队员复用一个渐透明椭圆。
function footprint(){
  const geo=new T.CircleGeometry(1,16).rotateX(-Math.PI/2);
  const rgba=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*4),4);
  rgba.setXYZW(0,.016,.009,.003,.56);
  geo.setAttribute('color',rgba);
  return new T.Mesh(geo,new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1
  }));
}

function soldier(parts,id,shadow,j){
  const figure=new T.Group(),bones=[];
  const shade=shadow.clone();
  shade.scale.set(.23,1,.168);shade.position.y=.004;
  figure.add(shade);
  function bone(parent,y,x=0,z=0){
    const b=new T.Bone();
    b.position.set(x,y,z);parent.add(b);bones.push(b);
    return b;
  }
  const hips=bone(figure,hip),chest=bone(hips,.036);
  const legs=[-1,1].map(side=>{
    const thigh=bone(hips,0,side*.054),knee=bone(thigh,-shin);
    return {side,thigh,knee,foot:bone(knee,-shin)};
  });
  const grip=id<2?bone(chest,.111,-.18):null;
  const hoe=id===5?bone(chest,-.046,-.04,.135):null;
  if(hoe)hips.add(tunic());
  figure.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(bones);
  for(const {geometry,material} of parts){
    // 同一队伍内保留衣料和皮革的细微色差，复用原纹理。
    const tint=m=>{
      const copy=m.clone();
      copy.color.multiply(new T.Color([0xffffff,0xf8ecdc,0xebedf6,0xeee7d8][j]));
      return copy;
    };
    const mesh=new T.SkinnedMesh(geometry,Array.isArray(material)?material.map(tint):tint(material));
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.bind(skeleton,new T.Matrix4());
    mesh.boundingSphere=geometry.boundingSphere.clone();
    mesh.boundingSphere.radius+=.2;
    figure.add(mesh);
  }

  // 支撑脚随身体向前匀速后移，另一只脚抬高、前摆。由目标踝位
  // 反求髋膝转角，鞋底随小腿反向旋转，让落地脚保持水平。
  function pose(phase,gait,breath,time,working){
    const t=phase%1,stroke=.157*gait;
    const offset=(1-4*(t%.5))*stroke;
    const dig=hoe&&working?.5-.5*Math.cos(time*4.12):0;
    const drop=Math.sqrt(4*shin*shin-offset*offset)-.004*gait-.018*dig;
    hips.position.y=ankle+drop;
    hips.position.x=.012*gait*Math.sin(t*Math.PI*2);
    chest.rotation.set(.065*gait+breath*.009,.118*gait*Math.cos(t*Math.PI*2),-.018*gait*Math.sin(t*Math.PI*2));
    if(grip)grip.position.y=.111+gait*(.055+.009*Math.sin(2*Math.PI*t));
    if(hoe){
      chest.rotation.x+=.69*dig;
      chest.rotation.y+=.12*dig;
      chest.rotation.z+=.24*dig;
      hoe.rotation.set(-.49*dig,.24*dig,working?-.28+.615*dig:0);
      hoe.position.y=-.046+.026*gait+(working?.06-.086*dig:0);
      hoe.position.z=.135+(working?.041+.10*dig:0);
    }
    for(const {side,thigh,knee,foot} of legs){
      const swing=(t<.5)===(side===1);
      const lift=swing?.091*gait*Math.sin(t*Math.PI*2)**2:0;
      const forward=swing?-offset:offset;
      const down=drop-lift;
      const flex=Math.acos(clamp(Math.hypot(forward,down)/(2*shin),0,1));
      thigh.rotation.x=-Math.atan2(forward,down)-flex;
      knee.rotation.x=2*flex;
      foot.rotation.x=-thigh.rotation.x-knee.rotation.x;
    }
  }
  return {figure,pose};
}

// 同一职业只读一次文件，所有成员复用几何体和贴图，各自保留轻量骨架。
// 地图重绘只更新站位，资源与队伍保持相同生命周期。
export function companyModels(root,id,formation,flag,bearer){
  const group=new T.Group();
  group.name=root.name+' · 近景';group.visible=false;root.add(group);
  let members,loading=false,retry=0;
  async function load(){
    loading=true;
    try{
      const parts=await template(id),shadow=footprint();
      members=formation.map(([x,z,size=1],j)=>{
        const {figure,pose}=soldier(parts,id,shadow,j);
        // 盾矛队后排稍向右错开，避免默认的近观镜头下矛杆正好穿过前排头部。
        const stagger=id===0&&j>=2;
        figure.position.set(x+(stagger?.042:0),0,z);
        figure.scale.setScalar((j===0?.625:.583)*size);
        figure.rotation.y=[-.08,.115,-.102,.07][j]+(stagger?.15:0);
        group.add(figure);
        return {figure,pose};
      });
    }catch{
      retry=performance.now()+60000;
      console.warn(root.name+'模型暂不可用，保留远景队伍');
    }finally{loading=false}
  }
  let gait=0,phase=0,lastTime=0,prevX,prevZ;
  return (time,moving,span=21,ground,selected,working=false)=>{
    const near=span<=(selected?41:group.visible?35:32);
    if(!members&&!loading&&near&&performance.now()>=retry)load();
    group.visible=near&&!!members;
    if(!group.visible){prevX=undefined;return false}
    const p=root.position,angle=root.rotation.y,c=Math.cos(angle),s=Math.sin(angle);
    const dt=clamp(time-lastTime,0,.4);
    if(prevX===undefined||time<lastTime){gait=0;phase=0}
    else if(moving)phase+=Math.min(dt*2.9,Math.hypot(p.x-prevX,p.z-prevZ)/.745);
    gait=T.MathUtils.damp(gait,moving?1:0,19,dt);
    lastTime=time;prevX=p.x;prevZ=p.z;
    members.forEach(({figure,pose},j)=>{
      const {x,z}=figure.position;
      const altitude=ground?ground(p.x+x*c+z*s,p.z+z*c-x*s)-p.y:0;
      figure.position.y=altitude+.001;
      const beat=phase+.167*j;
      pose(beat,gait,Math.sin(time*1.87+j*2.6+id),time,working);
      if(j===bearer){
        flag.position.x=x-formation[j][0];
        flag.position.y=altitude+.117+gait*.009*Math.sin(beat*4*Math.PI);
      }
    });
    return true;
  };
}
