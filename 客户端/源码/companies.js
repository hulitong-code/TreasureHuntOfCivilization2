import * as T from 'three';
import {companyModels} from './company-models.js';

const names = ['河卫', '勘河人', '迁居队', '渡口行商', '治水工匠'];
const squads = [
  [[-.17,.14],[.17,.14],[-.17,-.16],[.17,-.16]],
  [[-.14,.12],[.13,-.13]],
  [[-.18,.16],[.16,.14,.75],[.18,-.14],[-.16,-.16]],
  [[-.155,.08],[.155,-.08]],
  [[0,.195],[-.18,-.14],[.18,-.14]],
];

// Static equipment belongs to a single mesh. Each foot pivots at the hip so
// the caller only changes group position and heading along the route.
export function buildCompany(id, color, solo=false) {
  const root = new T.Group();
  const formation=solo?[[0,0]]:squads[id];
  root.name = names[id];
  const mat = new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide});
  const leather=0x513425, timber=0x86502a, edge=0xc2854b, braid=0xe1af5e, flax=0xffe4a2;
  const hair=0x261c18, skin=0xca8655, clay=0xa84e31, charcoal=0x303c3b;
  const garments=[0x495e60,0x54725b,0xc08359,0x794a36,0x9a713c];
  const legs=[], colors=new Map();
  const torso={vertices:[],tints:[]};
  let batch=torso;
  let origin=[0,0,0],scale=1;
  function vertex(point,col,shade) {
    if(!colors.has(col))colors.set(col,new T.Color(col));
    const c=colors.get(col);
    for(let i=0;i<3;i++)batch.vertices.push(origin[i]+scale*point[i]);
    batch.tints.push(c.r*shade,c.g*shade,c.b*shade);
  }
  function tri(a,b,c,col,s=1){vertex(a,col,s);vertex(b,col,s);vertex(c,col,s)}
  function quad(a,b,c,d,col,s=1){tri(a,b,c,col,s);tri(a,c,d,col,s)}
  function shell(lo,hi,col){
    for(let i=0;i<lo.length;i++){
      const j=(i+1)%lo.length;
      quad(lo[i],hi[i],hi[j],lo[j],col,i%2?.89:1);
    }
    for(let i=1;i<lo.length-1;i++){
      tri(lo[0],lo[i],lo[i+1],col,.71);
      tri(hi[0],hi[i+1],hi[i],col);
    }
  }
  function rod(a,b,r,col,top=r,n=6){
    const axis=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
    const u=new T.Vector3(0,1,0);
    if(Math.abs(axis.y)>.89)u.set(1,0,0);
    u.cross(axis).normalize();
    const v=new T.Vector3().crossVectors(axis,u);
    const ring=(p,rad)=>Array.from({length:n},(_,i)=>{
      const angle=-i*2*Math.PI/n;
      return p.map((x,k)=>x+rad*(Math.cos(angle)*u.getComponent(k)+Math.sin(angle)*v.getComponent(k)));
    });
    shell(ring(a,r),ring(b,top),col);
  }
  function post(x,y,z,h,r,col,r2=r,n=6){rod([x,y,z],[x,y+h,z],r,col,r2,n)}
  function box(x,y,z,w,h,d,col){
    const rect=v=>[[x-w/2,v,z-d/2],[x+w/2,v,z-d/2],[x+w/2,v,z+d/2],[x-w/2,v,z+d/2]];
    shell(rect(y-h/2),rect(y+h/2),col);
  }
  function complete(data,label){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(data.vertices,3));
    g.setAttribute('color',new T.Float32BufferAttribute(data.tints,3));
    g.computeVertexNormals();
    const mesh=new T.Mesh(g,mat);
    mesh.name=label;mesh.castShadow=true;mesh.receiveShadow=true;
    root.add(mesh);
    return mesh;
  }
  function basket(x,y,z,r,h,full){
    post(x,y,z,h,r*.68,edge,r,8);
    for(const a of [.09,.48,.94])post(x,y+a*h,z,.008,(.72+a*.32)*r,braid,undefined,8);
    if(full){
      post(x,y+h,z,.034,r*.91,flax,.012,8);
      post(x,y+h+.024,z,.018,.012,timber,.019);
    }else post(x,y+h,z,.002,r*.85,leather,undefined,8);
  }
  function arm(s,to,tint){
    const elbow=[s*.078,.244,.018];
    rod([s*.044,.29,0],elbow,.026,tint,.022);
    rod(elbow,to,.018,skin,.013);
    post(to[0],to[1]-.013,to[2],.028,.018,skin);
  }
  function uniform(j){
    const cloth=j%2?garments[id]:color;
    post(0,.115,0,.107,.074,cloth,.048,8);
    post(0,.214,0,.089,.051,cloth,.068,8);
    post(0,.122,0,.01,.074,j%2?color:braid,.073,8);
    post(0,.206,0,.021,.055,leather,undefined,8);
    box(0,.216,.054,.03,.019,.007,braid);
    rod([-.045,.307,.028],[.015,.254,.053],.009,flax);
    rod([.045,.307,.028],[-.032,.239,.046],.009,flax);
    post(0,.294,0,.038,.029,skin);
    post(0,.316,.003,.072,.039,skin,.054,8);
    post(0,.374,-.004,.038,.056,hair,.038,8);
    post(0,.395,-.01,.023,.03,color);
    post(0,.412,-.011,.026,.024,hair,.016);
    box(0,.348,.049,.014,.013,.013,skin);
    for(const s of [-1,1])box(.02*s,.358,.044,.009,.006,.006,hair);
    if(id===0){
      post(0,.374,0,.018,.057,color,.059,8);
      box(0,.265,-.059,.102,.094,.016,leather);
      for(const s of [-1,1])post(s*.052,.278,0,.028,.031,leather);
    }else if((id===1&&j===0)||id===3||(id===2&&j===3)){
      post(0,.389,0,.062,.104,braid,.008,10);
      post(0,.384,0,.011,.106,edge,.103,10);
    }else if(id===4) {
      post(0,.377,0,.018,.058,color,.06,8);
      box(0,.171,.06,.079,.098,.014,leather);
    }
  }
  function equipment(j){
    if(id===0){
      arm(-1,[-.067,.23,.077],leather);arm(1,[.09,.243,.043],leather);
      const x=-.056,z=.112;
      // Planked hide shield with a boss and a pair of painted bands.
      rod([x,.212,z-.022],[x,.212,z],.104,leather,.104,10);
      rod([x,.212,z],[x,.212,z+.006],.09,edge,.09,10);
      box(x,.212,z+.012,.041,.181,.01,color);
      box(x,.212,z+.013,.17,.022,.009,color);
      rod([x,.212,z+.014],[x,.212,z+.037],.032,flax,.011,8);
      rod([.09,.015,.016],[.09,.528,.076],.008,timber);
      rod([.09,.515,.074],[.09,.60,.083],.023,0x8c897d,.001,4);
      post(.09,.496,.074,.023,.013,clay);
    } else if(id===1){
      arm(-1,[-.058,.176,.036],garments[id]);arm(1,[.09,.259,.049],color);
      rod([.11,.005,.078],[.066,.548,.009],.01,edge,.008);
      for(const t of [.1,.18,.26,.34,.42,.5])post(.11-.081*t,t,.079-.126*t,.013,.012,leather);
      post(.064,.514,.008,.035,.012,flax);
      box(0,.258,-.074,.094,.117,.056,leather);
      rod([-.06,.318,-.079],[.06,.318,-.079],.025,braid);
    } else if(id===2){
      for(const s of [-1,1]){
        arm(s,[s*.043,.253,.055],color);
        rod([s*.036,.302,.037],[s*.042,.315,-.065],.009,flax);
      }
      basket(0,.165,-.116,.081,.156,true);
      rod([-.097,.313,-.13],[.097,.313,-.13],.039,j%2?braid:clay);
      for(const s of [-1,1])rod([s*.055,.313,-.13],[s*.068,.313,-.13],.042,flax);
    } else if(id===3){
      arm(1,[.082,.285,.091],color);arm(-1,[-.066,.168,.015],garments[id]);
      // Shoulder pole and paired suspended wicker panniers.
      for(const s of [-1,1]){
        rod([.071,.306,0],[.071,.289,.23*s],.009,braid);
        for(const t of [-1,1])rod([.071,.29,.212*s],[.071+t*.063,.172,.212*s],.004,leather);
        basket(.071,.072,.212*s,.068,.104,s>0);
      }
    } else {
      arm(1,[.083,.243,.079],garments[id]);arm(-1,[-.044,.207,.084],color);
      rod([-.128,.181,.09],[.16,.272,.081],.012,edge);
      if(j!==2){
        rod([.127,.302,.005],[.127,.237,.156],.04,leather,.043,8);
        box(.127,.271,.079,.084,.087,.027,timber);
      }else{
        box(.128,.286,.081,.035,.082,.117,0x8e8676);
        box(.128,.269,.081,.04,.018,.121,flax);
      }
      box(0,.251,-.071,.081,.082,.035,leather);
      for(let i=0;i<3;i++)post(-.022+.022*i,.269,-.07,.078+i*.016,.008,edge);
    }
  }

  for(const [j,[x,z,size=1]] of formation.entries()){
    scale=size;origin=[x,0,z];batch=torso;
    uniform(j);equipment(j);
    for(const s of [-1,1]){
      batch={vertices:[],tints:[]};origin=[0,0,0];
      post(0,-.118,0,.125,.021,charcoal,.023);
      post(0,-.101,0,.045,.022,j%2?0x926e4d:0xae8961,.023);
      box(0,-.123,.011,.047,.029,.071,leather);
      const leg=complete(batch,'步履');
      leg.position.set(x+s*.032*size,.1375*size,z);
      legs.push({leg,s,size,phase:j*.46});
    }
  }
  const web=typeof document!=='undefined' && !!document.documentElement.dataset.models;
  // 近景队员和远景简模共用同一面旗，切换时保留队色和旗手位置。
  const low=web?complete(torso,root.name+' · 远景'):null;
  scale=1;origin=[0,0,0];batch=web?{vertices:[],tints:[]}:torso;
  // Lash the staff to one member's pack, keeping the route marker in the same
  // frame as the unit even when the group turns between hexes.
  const bearer=solo?0:[2,1,3,0,1][id], [bearerX,bearerZ]=formation[bearer];
  const px=bearerX-.052,pz=bearerZ-.056;
  post(px,.19,pz,.568,.011,timber,.008);
  for(const y of [.218,.284])rod([bearerX,y,bearerZ],[px,y,pz],.012,edge);
  post(px,.735,pz,.05,.019,flax,.002);
  const clothStart=batch.vertices.length/3;
  const at=(t,v)=>[px+.305*t,.72-.158*v-.023*Math.sin(t*4),pz+.042*Math.sin(7*t)];
  for(let j=0;j<12;j++){
    const a=j/12,b=(j+1)/12,tip=t=>.38*Math.pow(t,7);
    for(const [u,v,tint] of [[0,.08,flax],[.08,.47,color],[.47,.56,flax],[.56,1,color]]){
      const uv=(t,h)=>at(t,h+(.5-h)*tip(t));
      quad(uv(a,u),uv(b,u),uv(b,v),uv(a,v),tint,1+.16*Math.sin(a*7));
    }
  }
  const upper=complete(batch,root.name+(web?' · 队旗':' · 行装'));
  const detail=web?companyModels(root,id,formation,upper,bearer):null;
  let walking=false,windTime=-1;
  root.userData.walk=(time,moving,span,ground,selected)=>{
    if(detail){
      if(time!==windTime){
        windTime=time;
        const p=upper.geometry.attributes.position;
        for(let i=clothStart;i<p.count;i++){
          const t=(p.getX(i)-px)/.305;
          const gust=Math.sin(t*7-time*3.7+id)*.036+Math.sin(t*13-time*6.1)*.009;
          p.setZ(i,pz+gust*t);
        }
        p.needsUpdate=true;
        upper.geometry.computeVertexNormals();
      }
      const showLow=!detail(time,moving,span,ground,selected);
      if(low.visible!==showLow){
        low.visible=showLow;
        for(const {leg} of legs)leg.visible=showLow;
        if(showLow){upper.position.set(0,0,0);walking=true}
      }
      if(!showLow)return;
    }
    if(!walking&&!moving)return;
    walking=!!moving;
    const t=time*11;
    for(const {leg,s,size,phase} of legs) {
      const angle=walking?s*.55*Math.sin(t+phase):0;
      leg.rotation.x=angle;
      const heel=angle>=0?.0465:-.0245;
      leg.position.y=size*Math.max(.1375,.1375*Math.cos(angle)+heel*Math.sin(angle));
    }
    upper.position.y=walking?.008*Math.abs(Math.sin(t)):0;
    if(low)low.position.y=upper.position.y;
  };
  return root;
}
