import * as T from 'three';

// A local frame faces +Z. Reed Bay's main street and landing face the water.
export function buildHamlets({seed, cells, sites, neighbors},lots=[],web=false) {
  const villages=new T.Group(),annexes=new T.Group();
  villages.name = '河谷三邑';
  annexes.name = '村落 · 远景院舍';
  const mat = new T.MeshStandardMaterial({vertexColors:true, roughness:0.92, side:T.DoubleSide});
  const colors = new Map();
  const tau = Math.PI * 2;
  const wood=0x864728, bark=0x59351f, split=0xaf7543, earth=0xc68b52, soil=0x996643;
  const straw=0xdca959, strawLight=0xe7bb76, strawDark=0x95602d, dark=0x341f18;
  const red=0xb9301c, flax=0xffde94;
  const blend = (a,b,t) => a.map((v,i)=>v+(b[i]-v)*t);
  const offset = ([x,y,z],dx,dy,dz)=>[x+dx,y+dy,z+dz];
  const turn = (x,y,z,a)=>[x*Math.cos(a)+z*Math.sin(a),y,z*Math.cos(a)-x*Math.sin(a)];
  const round = (x,y,z,r,a)=>[x+r*Math.cos(a),y,z+r*Math.sin(a)];

  const plans=Object.entries(sites).map(([name,index])=>({name,index}));
  for(const lot of lots)plans.push({name:lot.id,lot});
  for(const {name,index,lot} of plans) {
    const cell = cells[index], bank = !lot&&neighbors[index].map(i=>cells[i]).find(c=>c.kind==='water');
    let state = 1;
    for(const s of String(seed)+name) state = Math.imul(state^s.charCodeAt(0),16777619)>>>0;
    function rnd() {
      state = (Math.imul(state,1664525)+1013904223)>>>0;
      return state/4294967296;
    }
    const p=[], rgb=[];
    let frame = (a)=>a;
    function local(x,y,z,angle,draw) {
      const old=frame;
      frame = a=>old(offset(turn(...a,angle),x,y,z));
      draw();
      frame=old;
    }
    function tri(a,b,c,color,k=1) {
      if(!colors.has(color)) colors.set(color,new T.Color(color));
      const tint=colors.get(color);
      for(const q of [a,b,c]){
        p.push(...frame(q));
        rgb.push(tint.r*k,tint.g*k,tint.b*k);
      }
    }
    function panel(a,b,c,d,col,k=1) {
      tri(a,b,c,col,k);tri(c,d,a,col,k);
    }
    function prism(a,b,col) {
      for(let i=0;i<a.length;i++){
        const j=(i+1)%a.length;
        panel(a[i],b[i],b[j],a[j],col,.90+rnd()*.1);
      }
      for(let i=1;i<a.length-1;i++){
        tri(a[0],a[i],a[i+1],col,.64);
        tri(b[0],b[i+1],b[i],col);
      }
    }
    function box(x,y,z,w,h,d,col) {
      function square(v){return [[x-w/2,v,z-d/2],[x+w/2,v,z-d/2],[x+w/2,v,z+d/2],[x-w/2,v,z+d/2]]}
      prism(square(y-h/2),square(y+h/2),col);
    }
    function pole(a,b,r,col,r2=r,sides=5) {
      const axis=new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
      const u=new T.Vector3(0,1,0);
      if(Math.abs(axis.y)>.92)u.set(1,0,0);
      u.cross(axis).normalize();
      const v=new T.Vector3().crossVectors(u,axis);
      const ring=(pt,rad)=>Array.from({length:sides},(_,i)=>{
        const t=tau*i/sides;
        return offset(pt,...u.clone().multiplyScalar(rad*Math.cos(t)).addScaledVector(v,rad*Math.sin(t)).toArray());
      });
      prism(ring(a,r).reverse(),ring(b,r2).reverse(),col);
    }
    function post(x,y,z,h,r,col=bark,top=r) {
      pole([x,y,z],[x,y+h,z],r,col,top);
    }
    function flag(x,y,z,len,angle=0) {
      local(x,y,z,angle,()=>{
        post(0,0,0,len,.012,wood,.009);
        post(0,len-.045,0,.05,.016,flax,.004);
        const wave=(t,v)=>[.015+t*.281,len-.09-.018*t-.026*Math.sin(t*5)+v*.174,.042*Math.sin(t*7)];
        for(let i=0;i<9;i++){
          const a=i/9,b=(i+1)/9;
          const skirt=t=>-.83+.24*Math.sin(t*45)*Math.pow(t,8);
          panel(wave(a,0),wave(b,0),wave(b,skirt(b)),wave(a,skirt(a)),red,.85+.22*Math.sin(a*6));
          for(const line of [-.23,-.50]){
            const f=(t,v)=>offset(wave(t,line+v),0,0,.0017);
            panel(f(a,0),f(b,0),f(b,.075),f(a,.075),flax);
          }
        }
      });
    }
    // Overlapping thatch courses and painted reed ends. Stems are ribbons, not separate objects.
    function roof(w,d,y,h) {
      const e=w/2+.061,f=d/2+.06;
      for(const s of [-1,1]){
        const at=(x,t,dy=0)=>[x*e,y+h*(1-t)+dy+.027*Math.pow(x,4)*(1-t),s*f*t];
        panel(at(-1,0,-.032),at(1,0,-.032),at(1,1,-.032),at(-1,1,-.032),bark);
        for(let row=0;row<3;row++){
          const n=Math.ceil(w*48);
          for(let i=0;i<n;i++) {
            const x=2*i/n-1,b=x+2/n,t=row/3,u=t+.36+rnd()*.034;
            const high=.017*(1-row),low=high-.007;
            const c=row===0?strawLight:straw,k=.79+rnd()*.33;
            panel(at(x,t,high),at(b,t,high),at(b,u,low),at(x,u,low),c,k);
            panel(at(x,u,low),at(b,u,low),at(b,u,low-.022),at(x,u,low-.022),strawDark,k);
          }
        }
        for(const side of [-1,1]){
          pole(at(side,0,.015),at(side,1.05,-.034),.011,wood);
          pole(at(side*.81,-.185,.014),at(side*.81,.28,.018),.012,bark);
        }
        pole(at(-1.04,.64,-.006),at(1.04,.64,-.006),.006,strawDark);
        tri([s*w/2,y,-d/2],[s*w/2,y,d/2],[s*w/2,y+h,0],soil);
      }
      pole([-e-.04,y+h+.035,0],[e+.04,y+h+.035,0],.021,strawDark);
      for(const x of [-.82,-.22,.22,.82])pole([e*x-.009,y+h+.035,0],[e*x+.009,y+h+.035,0],.024,flax);
    }
    function lodge(x,z,angle,w,d,h,rise,stilts=false) {
      local(x,0,z,angle,()=>{
        const floor=stilts?.173:.062;
        if(stilts){
          for(const dx of [-.42,0,.42])for(const dz of [-.38,.38]) {
            post(w*dx,-.016,d*dz,floor,.023,wood);
            post(w*dx,floor-.065,d*dz,.024,.037,split);
          }
        }else box(0,.015,0,w+.09,.081,d+.09,soil);
        box(0,floor,0,w+.047,.032,d+.062,stilts?split:earth);
        box(0,floor+h/2,0,w,h,d,stilts?0xb07646:earth);
        for(const s of [-1,1]){
          for(const a of [-.49,-.16,.16,.49])post(w*a,floor,d*.5*s,h+.032,.015,wood);
          post(w*.5*s,floor,0,h+.019,.014,wood);
          for(const hy of [.05,.85])box(0,floor+hy*h,d*.5*s,w+.035,.019,.025,bark);
        }
        if(stilts)for(let j=1;j<5;j++)box(0,floor+h*j/5,0,w+.006,.006,d+.006,bark);
        const front=d/2+.008;
        box(0,floor+h*.382,front,w*.247,h*.764,.012,dark);
        box(0,floor+h*.79,front,w*.335,.019,.022,red);
        for(const s of [-1,1]) {
          const q=s*w*.32;
          box(q,floor+h*.49,front,w*.156,h*.345,.01,bark);
          for(const k of [-1,0,1])box(q+k*w*.044,floor+h*.49,front+.006,.007,h*.345,.01,split);
          box(q,floor+h*.31,front+.01,w*.173,.014,.028,split);
        }
        if(w>.62)for(const s of [-1,1]){
          // Split red cloth and a pale stripe on the two outer pillars.
          const x=s*w*.421,y=floor+h*.81,z=front+.018;
          box(x,y-h*.27,z,.048,h*.54,.008,red);
          box(x,y-h*.48,z+.005,.046,.009,.008,flax);
        }
        if(stilts){
          for(const s of [-1,1])pole([s*.052,0,front+.106],[s*.052,floor+.016,front],.008,split);
          for(let j=0;j<4;j++)box(0,floor*j/4+.015,front+.106*(1-j/4),.118,.009,.02,split);
        }else box(0,.022,front+.052,.16,.04,.06,0xb8a487);
        roof(w,d,floor+h+.015,rise);
      });
    }
    function silo(x,z,r) {
      const b=.139,h=.262;
      for(let i=0;i<6;i++) {
        const [px,,pz]=round(x,0,z,r*.7,i*tau/6);
        post(px,-.02,pz,b+.026,.022,wood);
        post(px,b-.056,pz,.02,.039,split);
      }
      const drum=(y,q,u,t,col)=>pole([x,y,z],[x,y+t,z],q,col,u,12);
      drum(b-.022,r*1.05,r*1.05,.03,bark);
      drum(b,r*.9,r,h,earth);
      for(const t of [.1,.46,.86])drum(b+t*h,r*(.944+t*.09),r*(.944+t*.09),.014,wood);
      for(let i=0;i<10;i++){
        const a=tau*i/10;
        pole(round(x,b,z,r*.892,a),round(x,b+h,z,r*.995,a),.008,wood);
      }
      box(x,b+.13,z+r*.965,.085,.1,.015,dark);
      const y=b+h;
      for(let j=0;j<3;j++){
        const R=r*1.32*(1-j*.32);
        drum(y+.065*j-.015,R*.98,R,.021,strawDark);
        drum(y+.065*j,R,R-r*.53,.094,j===2?strawLight:straw);
      }
      for(let i=0;i<11;i++)pole(round(x,y,z,r*1.32,i*tau/11),[x,y+.245,z],.003,strawDark);
      post(x,y+.19,z,.084,.021,wood,.011);
    }
    function watch(x,z,a){
      local(x,0,z,a,()=>{
        for(const s of [-1,1]){
          for(const t of [-1,1])pole([s*.143,-.01,t*.143],[s*.108,.67,t*.108],.018,bark);
          for(const t of [-1,1]){
            pole([s*.142,.023,-t*.14],[s*.12,.423,t*.12],.011,split);
            pole([-t*.14,.023,s*.142],[t*.12,.423,s*.12],.011,split);
          }
          box(.154*s,.54,0,.018,.027,.33,wood);
          box(0,.54,.154*s,.33,.027,.018,wood);
        }
        box(0,.43,0,.334,.049,.334,wood);
        box(0,.458,0,.344,.02,.344,split);
        roof(.304,.29,.67,.148);
        flag(.11,.63,-.116,.46,.32);
      });
    }
    function fence(a,b,n){
      for(let i=0;i<=n;i++){
        const [x,,z]=blend(a,b,i/n);
        const h=.117+rnd()*.035;
        post(x,-.01,z,h,.015,wood);
        post(x,h-.01,z,.028,.015,split,.002);
      }
      for(const h of [.045,.099])pole(offset(a,0,h,0),offset(b,0,h,0),.009,bark);
    }
    function jar(x,z,s,col=0xad552f) {
      post(x,0,z,.064*s,.032*s,col,.051*s);
      post(x,.064*s,z,.04*s,.051*s,col,.027*s);
      post(x,.104*s,z,.014*s,.035*s,earth);
      post(x,.118*s,z,.002*s,.023*s,dark);
    }
    function worker(x,z,col,hat=true) {
      for(const s of [-1,1])post(x+.014*s,0,z,.068,.009,dark);
      post(x,.04,z,.078,.033,col,.023);
      post(x,.117,z,.038,.022,soil);
      post(x,.14,z,.022,.022,dark);
      if(hat)post(x,.146,z,.032,.052,strawLight,.005);
    }
    function landing(level) {
      const a=[0,.038,.514],b=[0,level+.104,1.565];
      for(const u of [-1,1])pole(offset(a,u*.097,-.02,0),offset(b,u*.097,-.02,0),.017,bark);
      for(let j=0;j<17;j++){
        const [x,y,z]=blend(a,b,j/16);
        box(x,y,z,.268+rnd()*.01,.023,.061,j%3?split:0x985f35);
        if(j%4===0){
          for(const s of [-1,1]){
            const hh=y-level+.084;
            post(.128*s,level-.034,z,hh,.018,bark);
            post(.128*s,y+.025,z,.009,.022,flax);
          }
        }
      }
      for(let j=0;j<4;j++){
        const anchor=(t,down)=>offset(blend(a,b,t),-.128,.047-down,0);
        const middle=anchor((j+.5)/4,.03);
        pole(anchor(j/4,0),middle,.005,flax);
        pole(middle,anchor((j+1)/4,0),.005,flax);
      }
      pole(offset(b,.128,.05,0),[.31,level+.087,1.63],.005,flax);
      local(.326,level+.012,1.402,.1,()=>{
        const at=(t,s,h)=>[s*.087*(1-t*t*.955)*(.58+h*.42),.026*t*t+.064*h,.378*t];
        for(let j=0;j<10;j++){
          const t=j*.2-1,u=t+.2;
          for(const s of [-1,1]){
            panel(at(t,s,0),at(t,s,1),at(u,s,1),at(u,s,0),wood);
            pole(at(t,s,1),at(u,s,1),.007,split);
          }
          panel(at(t,-1,0),at(t,1,0),at(u,1,0),at(u,-1,0),dark);
        }
        for(const t of [-.5,.3])box(0,.063,t*.378,.15,.013,.034,split);
        pole([-.052,.086,-.24],[.107,.061,.232],.006,flax);
        pole([-.052,.086,-.24],[-.078,.082,-.307],.01,split,.023);
      });
    }
    function quarry(x,z) {
      for(let i=0;i<18;i++){
        const [px,,pz]=round(x,0,z,.238*Math.sqrt(i/18),i*2.4);
        const y=.102-i*.006,r=.08+rnd()*.042;
        const col=[0x887b67,0xb6a386,0x7b7b73,0x9f9079][i%4];
        pole([px,-.011,pz],[px+.015,y+.045,pz-.023],r,col,r*.81,6);
        pole([px+.015,y+.045,pz-.023],[px+.015,y+.093,pz-.032],r*.81,col,r*.39,6);
      }
      for(const s of [-1,1])pole([x-.1+s*.133,0,z+.183],[x-.12,.473,z+.126],.018,wood);
      pole([x-.244,0,z-.128],[x-.117,.454,z+.14],.016,wood);
      pole([x-.261,.31,z-.047],[x+.039,.53,z+.331],.018,bark);
      post(x+.036,.253,z+.326,.273,.005,flax);
      box(x+.036,.235,z+.326,.121,.078,.084,0x948876);
      for(const dx of [-.04,.04])pole([x+.036,.3,z+.326],[x+.036+dx,.19,z+.326],.005,flax);
    }
    function logs(x,z) {
      for(let j=0;j<5;j++){
        const y=j<3?.028:.071,q=z+(j<3?j-1:j-3.5)*.048;
        pole([x-.128,y,q],[x+.128,y,q],.026,wood);
        pole([x+.128,y,q],[x+.133,y,q],.024,strawLight);
      }
      for(const dx of [-.083,.083])box(x+dx,.055,z,.014,.088,.138,0xbc935b);
    }
    function reeds(x,z) {
      for(let j=0;j<8;j++){
        const a=tau*j/8;
        tri(round(x,.002,z,.024,a-.65),round(x,.002,z,.024,a+.65),
          round(x,.05+rnd()*.06,z,.05+rnd()*.042,a),j%2?0x889545:0x9ca14a);
      }
    }
    if(!lot){
      fence([-.763,0,-.34],[-.483,0,-.516],6);
      fence([-.387,0,-.63],[0,0,-.85],7);
      fence([0,0,-.85],[.396,0,-.63],8);
      for(const [x,z] of [[-.68,-.36],[.612,-.36],[-.707,.29],[.019,-.746],[-.276,-.636]])reeds(x,z);
    }
    if(lot){
      // 与精细模型共用地基、朝向和尺寸。载入前以及远景裁剪时仍保留完整院落。
      if(name==='council'){
        lodge(0,-.055,0,.836,.524,.228,.207);
        box(0,.033,.28,.94,.075,.233,earth);
        for(const u of [-.40,-.16,.16,.40])post(u,.067,.335,.22,.019,bark);
        for(const sign of [-1,1])pole([.45*sign,.273,.35],[.45*sign,.382,.124],.018,wood);
        panel([-.456,.38,.124],[-.456,.28,.375],[.456,.28,.375],[.456,.38,.124],straw);
        pole([-.47,.28,.375],[.47,.28,.375],.02,strawDark);
      }else if(name==='granary'){
        silo(-.214,-.054,.188);silo(.205,.044,.14);
      }else if(name==='tower'){
        watch(0,-.047,0);
      }else if(name==='kiln'){
        post(.147,0,-.118,.28,.317,soil,.265);
        post(.147,.28,-.118,.16,.265,earth,.14);
        post(.147,.44,-.118,.014,.076,dark);
        lodge(-.278,.041,0,.26,.403,.149,.11);
        box(.147,.103,.168,.138,.186,.07,dark);
      }else lodge(0,0,0,.498,.849,.262,.269);
    }else if(name==='苇湾'){
      lodge(-.134,-.334,-.12,.657,.32,.216,.196);
      watch(.496,-.127,.19);
      lodge(-.472,.181,.36,.308,.214,.159,.126);
      fence([-.772,0,.316],[-.335,0,.608],7);
      logs(.397,.337);jar(-.232,.399,.98);jar(-.29,.467,.7);
      for(const [x,z] of [[-.367,.561],[-.261,.656],[.304,.581],[.386,.609]])reeds(x,z);
      worker(.073,.264,red);worker(-.108,.018,0x435656,false);
      if(bank&&!web)landing(bank.elev-cell.elev);
    }else if(name==='高岸'){
      silo(-.441,-.143,.183);silo(.012,-.427,.181);silo(.458,-.198,.151);
      lodge(.241,.263,-.27,.438,.235,.196,.141,true);
      watch(-.391,.339,.17);
      jar(-.067,.085,1);jar(.052,.085,.82);jar(-.023,.169,.67);
      for(let j=0;j<5;j++){
        const x=.526+(j%3)*.063,z=.002+Math.floor(j/3)*.062;
        post(x,0,z,.128,.042,strawLight,.026);
        post(x,.064,z,.014,.037,strawDark);
      }
      worker(-.126,.326,0x54656a);
      fence([.755,0,.271],[.29,0,.67],9);
      fence([-.761,0,.283],[-.48,0,.554],6);
    }else{
      lodge(-.157,-.342,.049,.655,.305,.205,.19);
      lodge(-.469,.171,.347,.314,.203,.15,.114);
      flag(-.683,-.058,.09,.726,.24);
      quarry(.413,-.078);logs(-.182,.497);
      for(let i=0;i<6;i++)box(.191+.118*(i%3),.032+.063*Math.floor(i/3),.414,.113,.06,.104,i%2?0x9e8c78:0xb5aa97);
      worker(.012,.19,0xb55630);worker(.423,.251,0x4a686a,false);
      fence([.741,0,.305],[.315,0,.649],8);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    geo.computeVertexNormals();
    const mesh = new T.Mesh(geo,mat);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    if(lot){
      mesh.position.set(lot.x,lot.y,lot.z);
      mesh.rotation.y=lot.angle;
      mesh.scale.setScalar(lot.r*(lot.id==='tower'?1.52:1));
      annexes.add(mesh);
    }else{
      mesh.position.set(cell.x,cell.elev,cell.z);
      mesh.rotation.y=name==='苇湾'&&bank?Math.atan2(bank.x-cell.x,bank.z-cell.z):0;
      if(web)mesh.scale.set(1.22,1.18,1.22);
      villages.add(mesh);
    }
  }
  return {villages,annexes};
}
