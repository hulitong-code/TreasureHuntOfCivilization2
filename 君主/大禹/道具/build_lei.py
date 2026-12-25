"""Rebuild the original forked wooden lei. Python 3 standard library only."""
import math, os, struct, array, zlib, random, json
from math import sin, cos, pi, sqrt, floor, exp, copysign
from pathlib import Path
os.chdir(Path(__file__).resolve().parent)
rng=random.Random(33149)
T=pi*2
def add(a,b): return tuple(x+y for x,y in zip(a,b))
def sub(a,b): return tuple(x-y for x,y in zip(a,b))
def mul(a,v): return tuple(x*v for x in a)
def dot(a,b): return sum(x*y for x,y in zip(a,b))
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def unit(a): return mul(a,1/max(1e-13,sqrt(dot(a,a))))
def mix(a,b,t):return a+(b-a)*t
def by(v): return max(0,min(255,int(v+.5)))
def png(w,h,data):
    def ch(k,d): return struct.pack('>I',len(d))+k+d+struct.pack('>I',zlib.crc32(k+d))
    header=struct.pack('>IIBBBBB',w,h,8,2,0,0,0)
    return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',header)+ch(b'IDAT',zlib.compress(b''.join(b'\0'+data[i:i+3*w] for i in range(0,len(data),3*w)),8))+ch(b'IEND',b'')
def wood(w,h):
    # Periodic grain, annual layers flow around two knots. Grain direction +v.
    tiles=[]
    for a,b in [(7,4),(18,7),(55,16),(134,27),(292,57),(384,210)]:
        r=[rng.random()-.5 for _ in range(a*b)]
        def noise(u,v,a=a,b=b,r=r):
            X,Y=u*a,v*b; i,j=floor(X),floor(Y); tx=X-i;ty=Y-j
            tx=tx*tx*(3-2*tx);ty=ty*ty*(3-2*ty)
            s,t=i%a,(i+1)%a; k,l=(j%b)*a,((j+1)%b)*a
            return mix(mix(r[s+k],r[t+k],tx),mix(r[s+l],r[t+l],tx),ty)
        tiles.append(noise)
    out=bytearray()
    for j in range(h):
        v=j/h
        for i in range(w):
            u=i/w; U=u; stain=0
            for a,b,c in [(.25,.64,.009),(.69,.17,.006)]:
                dx=u-a;dy=(v-b)*2.9; d=dx*dx+dy*dy
                if d<.06:
                    q=d/(c*c)
                    U-=dx*1.58/(1+.095*q)
                    stain+=exp(-.42*q)*63+exp(-.022*q)*10*sin(sqrt(q)*3)
            n=tiles[0](U,v)
            U+=n*.019+.003*tiles[1](u,v)+.0015*sin(T*(v*3+u))
            a,b,c,d,e=(fn(U,v) for fn in tiles[1:])
            g=(U*33+.38*a+.2*b+.06*c)%1
            fibre=18*(g-.5)-29*exp(-((g-.76)*10)**2)
            q=fibre+28*n+30*a+30*b+32*c+27*d+20*e+rng.gauss(0,3.5)-stain-220*max(0,-d-.30)
            out.extend((by(184+q),by(123+q*.81),by(74+q*.57)))
    return out
mats=[];groups={}
def mat(name,rgb,rough=.76,grain=False):
    k=len(mats)
    m={'name':name,'pbrMetallicRoughness':dict(baseColorFactor=list(rgb)+[1],metallicFactor=0.0,roughnessFactor=rough)}
    if grain:m['pbrMetallicRoughness']['baseColorTexture']={'index':0}
    mats.append(m);groups[k]=[[],[],[],[],[]];return k
elm=mat('Elm · honey heartwood',(1,.98,.9),.7,True)
old=mat('Elm · smoke darkened',(.56,.47,.39),.78,True)
leather=mat('Bound hide · oiled',(.102,.041,.018),.63)
red=mat('Earth pigment · red ochre',(.39,.058,.023),.8)
cord=mat('Bast · straw',(.59,.36,.152),.92)
gold=mat('Bast · ochre',(.395,.201,.083),.90)
ink=mat('Bark · charred',(.047,.019,.009))
bone=mat('Bast · bleached',(.762,.558,.31),.84)
def rows(m,rings,vlist,cols,caps=True,ur=1,us=0):
    verts,norms,uv,col,idx=groups[m]; oldn=len(verts); n=len(rings[0]); h=len(rings)
    for j,ring in enumerate(rings):
        for i in range(n+1):
            k=i%n
            verts.append(ring[k]); ds=unit(sub(ring[(k+1)%n],ring[(k-1)%n]))
            before=unit(sub(ring[k],rings[j-1][k])) if j else (0,0,0)
            after=unit(sub(rings[j+1][k],ring[k])) if j+1<h else (0,0,0)
            norms.append(unit(cross(add(before,after),ds)))
            uv.append((us+ur*i/n,vlist[j])); c=cols[j]
            if m in (elm,old):c*=.97+.03*sin(5*T*i/n+vlist[j]*6)
            col.append((by(c*255),)*3+(255,))
            if i<n and j<h-1:
                a=oldn+j*(n+1)+i; b=a+n+1; idx.extend((a,b,a+1,b,b+1,a+1))
    if caps:
        for j in [0,h-1]:
            ring=rings[j]; center=tuple(sum(t)/n for t in zip(*ring));b=len(verts)
            capn=unit(cross(sub(ring[0],center),sub(ring[n//4],center)))
            if j:capn=mul(capn,-1)
            for i,x in enumerate([center]+ring):
                verts.append(x);norms.append(capn)
                uv.append((.44+.085*cos(T*(i-1)/n)*(i>0),.52+.03*sin(T*(i-1)/n)*(i>0)))
                col.append((by(cols[j]*241),)*3+(255,))
            for i in range(n):
                k=b+1+i;l=b+1+(i+1)%n
                idx.extend((b,k,l) if not j else (b,l,k))
def shape(m,P,n=28,power=1,offset=0,vertical=.72,transform=None,raw=False):
    R=[]; C=[];V=[]
    def curve(u):return copysign(abs(u)**power,u)
    for y,x,z,rx,rz,c in P:
        ring=[]
        for i in range(n):
            a=i*T/n
            f=1+.011*cos(a*3+y*2)+.006*cos(5*a+y*9) if raw else 1.
            pt=(x+rx*f*curve(cos(a)),y,z+rz*f*curve(sin(a)))
            ring.append(transform(pt) if transform else pt)
        R.append(ring);C.append(c);V.append(y/vertical+offset)
    rows(m,R,V,C,us=offset)
def tube(m,pts,r,n=6,taper=1):
    rr=[];c=[];N=None
    for i,pt in enumerate(pts):
        s=i/(len(pts)-1); tangent=unit(sub(pts[min(len(pts)-1,i+1)],pts[max(0,i-1)]))
        if N is None:N=(0,1,0) if abs(tangent[1])<.85 else (1,0,0)
        N=unit(sub(N,mul(tangent,dot(tangent,N))))
        B=unit(cross(N,tangent))
        radius=r*mix(1,taper,s);rr.append([add(pt,add(mul(N,radius*cos(T*k/n)),mul(B,radius*sin(T*k/n)))) for k in range(n)])
        c.append(.926+.05*sin(11*s))
    rows(m,rr,[0]*len(rr),c)
def cyl(m,y,Y,r,R=None,a=0,z=0,n=32,br=.00075):
    R=R or r; e=min(br,(Y-y)*.29)
    shape(m,[(y,a,z,r-e,r-e,.65),(y+e,a,z,r,r,1),(Y-e,a,z,R,R,1),(Y,a,z,R-e,R-e,.7)],n)
def bind(y,Y,R,k,x=0,z=0,Z=None,gr=1,slope=0,hue=(cord,gold),repeat=9):
    # two-ply helical lashings with true relief, each strand wound independently
    r=(Y-y)/(k*3.55);Z=Z or R
    for j,m in enumerate(hue):
        P=[];cnt=int(k*repeat*6)
        for i in range(cnt+1):
            s=i/cnt;a=T*(k*s-.25); b=T*k*s*repeat+pi*j
            q=r*.83*cos(b);p=r*.83*sin(b)
            P.append((x+(R+q)*cos(a),mix(y,Y,s)+p,z+(Z+q)*sin(a)+slope*(s-.5)))
        tube(m,P,r,5)
# Split head with curved ash tines and burnished edges.
for f in (-1,1):
    P=[(0,.073,0,.017,.002,.78),(.004,.073,-.001,.019,.004,1),(.022,.0725,-.006,.021,.0075,.87),(.043,.071,-.011,.0215,.010,.61),(.076,.069,-.020,.022,.0116,.6),(.125,.065,-.029,.022,.014,.7),(.192,.058,-.033,.022,.017,.83),(.227,.053,-.035,.025,.019,.84),(.254,.047,-.036,.029,.0195,.73),(.272,.041,-.036,.035,.020,.65),(.286,.038,-.036,.038,.0205,.72),(.315,.036,-.035,.0345,.021,.61),(.328,.036,-.034,.029,.019,.5)]
    shape(elm,[(y,x*f,z,w,d,q) for y,x,z,w,d,q in P],24,.5,.12*f,.61,raw=True)
shape(elm,[(.282,0,-.036,.065,.017,.6),(.293,0,-.035,.074,.022,.72),(.317,0,-.034,.073,.023,.76),(.341,0,-.031,.063,.024,.72),(.366,0,-.027,.047,.024,.86),(.392,0,-.023,.032,.023,.84),(.409,0,-.021,.028,.022,.60),(.435,0,-.017,.022,.020,.6)],28,.64,.1,.56,raw=True)
# A transverse foot step with rounded chamfered ends.
shape(old,[(s,0,0,a,b,c) for s,a,b,c in [(-.156,.011,.012,.65),(-.153,.015,.016,.95),(-.144,.016,.016,.98),(-.091,.015,.016,.85),(-.070,.014,.015,.75),(0,.015,.016,.85),(.066,.014,.015,.8),(.094,.015,.015,.91),(.143,.016,.016,.99),(.151,.015,.016,.85),(.154,.011,.012,.66)]],24,.44,.75,.49,lambda p:(p[1],.318-p[0],p[2]-.007),True)
for sign in [-1,1]:
    bind(.265,.289,.038,4,.038*sign,-.036,.022,slope=0)
    for j in range(4):
        x=sign*(.046+j*.006)
        p=[(x,.316+.034*cos(i*T/44),-.026+.042*sin(i*T/44)) for i in range(45)]
        tube(cord if j%2==0 else gold,p,.0033,8)
    for j in range(3):
        x=sign*(.119+j*.0044)
        tube(red if j==1 else leather,[(x,.318+.018*cos(i*T/28),-.007+.018*sin(i*T/28)) for i in range(29)],.0024,7)
# Continuous shaft, carved knob and darkened base.
shape(elm,[(y,x,z,r,r*.975,v) for y,x,z,r,v in [
(.388,0,-.023,.022,.53),(.410,0,-.021,.025,.67),(.46,-.001,-.014,.023,.68),(.53,-.003,-.008,.020,.88),(.63,-.003,-.003,.018,.93),(.77,0,0,.017,1),(.825,0,0,.016,.67),(.86,0,0,.016,.7),(1.055,0,0,.016,.68),(1.09,0,0,.017,.78),(1.225,.002,.003,.018,1),(1.320,.002,.003,.0175,.88),(1.366,.002,.003,.017,.7),(1.4,.002,.003,.019,.85),(1.417,.002,.003,.022,.85),(1.423,.002,.003,.0235,1),(1.440,.002,.003,.022,.94),(1.447,.002,.003,.018,.98),(1.45,.002,.003,.014,.89)]],32,1,.035,.71,raw=True)
bind(.401,.47,.025,10,-.001,-.017,.023,slope=.009)
bind(.472,.495,.023,5,-.001,-.013,.022,hue=(red,leather))
for f in (-1,1):
    tube(gold,[(0,.433,.007),(.009*f,.419,.009),(.017*f,.404,.008),(.019*f,.392,.007),(.015*f,.377,.006),(.020*f,.362,.005)],.0027,8,.59)
# Warm leather wraps, ochre pigment and alternating woven triangles.
cyl(leather,.841,1.068,.018)
for i in range(14):
    a=.848+.0151*i
    tube(old,[(.01795*cos(t*T),a+t*.0151,.01795*sin(t*T)) for t in (k/32 for k in range(33))],.00085,6)
for y,Y,x,z,R in [(.792,.845,0,0,.0188),(1.065,1.118,0,0,.0188),(1.343,1.396,.002,.003,.0197)]:
    cyl(ink,y,Y,R,a=x,z=z)
    for off in [.003,.038]:cyl(red,y+off,y+off+.012,R+.0008,a=x,z=z)
    for off in [.004,.015,.0375,.049]:
        tube(gold,[(x+R*cos(i*T/40),y+off,z+R*sin(i*T/40)) for i in range(41)],.00115,6)
    for f in [-1,1]:
        pts=[]
        for i in range(49):
            a=T*i/48; b=f*(abs((i%6)-3)-1.5)*.0052
            pts.append((x+(R+.0003)*cos(a),y+.026+b,z+(R+.0003)*sin(a)))
        tube(bone if f==1 else red,pts,.00095,6)
bind(.851,.868,.0182,4,hue=(gold,leather))
bind(1.04,1.057,.0182,4,hue=(gold,leather))
cyl(red,1.422,1.431,.024,a=.002,z=.003)
for y in [1.419,1.434]:cyl(ink,y,y+.002,.0238,a=.002,z=.003)
data=bytearray();views=[];access=[];prims=[]
def view(buf,target=0):
    while len(data)%4:data.append(0)
    a=dict(buffer=0,byteOffset=len(data),byteLength=len(buf))
    if target:a['target']=target
    views.append(a);data.extend(buf);return len(views)-1
def acc(values,s,n,fmt,position=False):
    a=array.array(s,values if n==1 else (x for row in values for x in row))
    v=view(a.tobytes(),34963 if n==1 else 34962)
    e=dict(bufferView=v,componentType=fmt,count=len(values),type=('SCALAR' if n==1 else 'VEC'+str(n)))
    if position:e.update(min=list(map(min,zip(*values))),max=list(map(max,zip(*values))))
    if fmt==5121:e.update(normalized=True)
    access.append(e);return len(access)-1
for i,(v,n,t,c,f) in groups.items():
    assert len(v)>0 and len(v)==len(n)==len(t)==len(c) and min(f)>=0 and max(f)<len(v)
    assert all(abs(dot(a,a)-1)<1e-6 for a in n)
    prims.append(dict(attributes=dict(POSITION=acc(v,'f',3,5126,True),NORMAL=acc(n,'f',3,5126),TEXCOORD_0=acc(t,'f',2,5126),COLOR_0=acc(c,'B',4,5121)),indices=acc(f,'I',1,5125),material=i))
tex=wood(384,1024)
im=view(png(384,1024,tex))
doc=dict(asset=dict(version='2.0',generator='Dayu forked lei, original model'),scene=0,scenes=[dict(nodes=[0])],nodes=[dict(mesh=0,name='Dayu_Leisi',extras={'gripCenter':[0,.955,0],'gripRadius':.0188,'units':'m'})],meshes=[dict(primitives=prims)],materials=mats,images=[dict(bufferView=im,mimeType='image/png')],textures=[dict(source=0)],buffers=[dict(byteLength=len(data))],bufferViews=views,accessors=access)
J=json.dumps(doc,separators=(',',':')).encode()
J+=b' '*(-len(J)%4);data+=bytes(-len(data)%4)
glb=struct.pack('<4sIII4s',b'glTF',2,28+len(J)+len(data),len(J),b'JSON')+J+struct.pack('<I4s',len(data),b'BIN\0')+data
Path('Dayu_Leisi.glb').write_bytes(glb)
print('verts',sum(len(q[0]) for q in groups.values()),'tris',sum(len(q[4])//3 for q in groups.values()),'size',len(glb))
