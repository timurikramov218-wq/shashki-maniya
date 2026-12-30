# Глухие части домов района для js/me/occl.js: какие стены и до какой высоты точно ничего не показывают за собой.
# python3 gen.py треугольники.json (их отдаёт dump.js) → js/tc/occdata.js. Нужны gcc, numpy, opencv.
# Слои по высоте → контуры внутрь на 1 м → тысячи лучей сквозь каждый; где луч прошёл насквозь — вырезаем → ещё внутрь на 3,2 м (запас на движение камеры).
import numpy as np, ctypes as ct, cv2, json, sys, os, base64, subprocess, tempfile
from multiprocessing import Pool
S=tempfile.mkdtemp()+'/'; here=os.path.dirname(os.path.abspath(__file__)); subprocess.check_call(['gcc','-O3','-march=native','-shared','-fPIC','-o',S+'ray.so',here+'/ray.c','-lm']); L=ct.CDLL(S+'ray.so'); f=np.ctypeslib.ndpointer(np.float32); F=ct.c_float
L.init.argtypes=[f,ct.c_int,F,F,F,F]; L.cast.argtypes=[f,f,ct.c_int,f]; L.hmap.argtypes=[f,ct.c_int,ct.c_int,F,F,F]
d=json.loads(open(sys.argv[1]).readline()); d=json.loads(d) if isinstance(d,str) else d; T=[]
for nm,n,p,w,i,near in d['out']:   # только то, что видно на любом расстоянии: ближние детали исчезают вдали и закрывать не могут
    if not near: T.append((np.frombuffer(base64.b64decode(p),np.int16).reshape(-1,3)/20.)[np.frombuffer(base64.b64decode(i),np.uint32 if w==32 else np.uint16).reshape(-1,3)])
T=np.concatenate(T).astype(np.float32).ravel(); n=len(T)//9; P=T.reshape(-1,3); ax,az=P[:,0].min()-10,P[:,2].min()-10; bx,bz=P[:,0].max()+10,P[:,2].max()+10
L.init(T,n,ax,az,bx,bz); g=.5; w,h=int((bx-ax)/g),int((bz-az)/g); H=np.full((h,w),-99,np.float32); L.hmap(H,w,h,ax,az,g)
k3=np.ones((5,5),np.uint8); H=cv2.erode(cv2.dilate(H,k3),k3); G0=3.
rng=np.random.default_rng(5); disk=lambda m: cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(int(2*m/g)+1,)*2)
BASE=None
def test(V,top,N=2500):
    ys,xs=np.nonzero(V); i=rng.integers(0,len(xs),N); px=(xs[i]+rng.random(N)),(ys[i]+rng.random(N)); a=rng.random(N)*2*np.pi; dx,dz=np.cos(a),np.sin(a); global DIRS; DIRS=(dx,dz)
    def march(s,V=V):
        t=np.zeros(N); al=np.ones(N,bool)
        while al.any():
            q=t+1; X=(px[0]+s*dx*q).astype(int); Y=(px[1]+s*dz*q).astype(int); ok=(X>=0)&(Y>=0)&(X<V.shape[1])&(Y<V.shape[0]); ok[ok]=V[Y[ok],X[ok]]>0; al&=ok; t=np.where(al,q,t)
        return t
    t0,t1=march(-1,BASE)+1,march(1)+1; back=1.5/g
    ex=ax+(px[0]+dx*t1)*g; ez=az+(px[1]+dz*t1)*g; sx=ax+(px[0]-dx*(t0+back))*g; sz=az+(px[1]-dz*(t0+back))*g; ln=np.hypot(ex-sx,ez-sz)
    ye=G0+.3+rng.random(N)*(top-G0-.5); sl=np.where(rng.random(N)<.6,rng.random(N)*.5,-rng.random(N)*.15); ys_=np.maximum(ye-sl*ln,G0+.4)
    O=np.stack([sx,ys_,sz],1).astype(np.float32).ravel().copy(); D=np.stack([ex-sx,ye-ys_,ez-sz],1).astype(np.float32).ravel().copy(); out=np.zeros(N,np.float32); L.cast(O,D,N,out); global LAST; LAST=(ye-G0,out>1,sl,px,ln); return (out>1).mean()
R=2.0; EX=3.2
BASEF=cv2.dilate((H>=4.2).astype(np.uint8),disk(1))
def work(a):
    global BASE; th,x,y,ww,hh,m=a; pass
    p=6; C=np.pad(m,p); sl=(slice(max(0,y-p),y+hh+p),slice(max(0,x-p),x+ww+p))
    # всё в полных координатах, но на своём куске с запасом
    X0,Y0=max(0,x-140),max(0,y-140); X1,Y1=min(w,x+ww+140),min(h,y+hh+140); V=np.zeros((Y1-Y0,X1-X0),np.uint8); V[y-Y0:y-Y0+hh,x-X0:x-X0+ww]=m; B=BASEF[Y0:Y1,X0:X1].copy(); B|=V
    global ax,az; o=(ax,az); ax+=X0*g; az+=Y0*g; HV=H[Y0:Y1,X0:X1]; BASE=B; r=None; f=[]
    try:
        for it in range(9):
            nc,lab,st,_=cv2.connectedComponentsWithStats(V,connectivity=4); 
            for c in range(1,nc):
                if st[c][4]*g*g<25: V[lab==c]=0
            if V.sum()*g*g<30: break
            top=float(np.percentile(HV[V>0],4))-.8
            if top<th-2: top=th-1.
            N=min(6000,1500+int(V.sum()*g*g)); fl=test(V,top,N); f.append(round(float(fl),4)); ye,b,s,px,ln=LAST
            if fl<=.0012 and it: r=(V,top); break
            i=np.nonzero(b)[0]
            if fl>.12: V=cv2.erode(V,disk(1.5)); continue
            K=np.zeros_like(V)
            for j in i: 
                a_=DIRS[0][j],DIRS[1][j]; cv2.line(K,(int(px[0][j]-a_[0]*80),int(px[1][j]-a_[1]*80)),(int(px[0][j]+a_[0]*80),int(px[1][j]+a_[1]*80)),1,2)
            # режем только ту часть, через которую луч прошёл подряд
            V=V&(1-K)
        S0=m.sum()*g*g
        if r is None: return (th,x,y,S0,f,None)
        q=cv2.erode(r[0],disk(EX)); return (th,x,y,S0,f,(X0,Y0,q,r[1],r[0].sum()*g*g))
    finally: ax,az=o
J=[]
for th in [7,10,14,20,28,38,50,70,100,140,190,240]:
    E=cv2.erode((H>=th).astype(np.uint8),disk(1)); nc,lab,st,_=cv2.connectedComponentsWithStats(E,connectivity=4)
    for c in range(1,nc):
        x,y,ww,hh,ar=st[c]
        if ar*g*g>=60: J.append((th,x,y,ww,hh,(lab[y:y+hh,x:x+ww]==c).astype(np.uint8)))
J.sort(key=lambda j:-j[5].size)
with Pool(4) as pool: RS=pool.map(work,J,chunksize=1)
tot=np.zeros((h,w),np.float32); O=[]
for r in sorted([r for r in RS if r[5]],key=lambda r:-r[5][3]):
    X0,Y0,q,top,_=r[5]; m=np.zeros((h,w),np.uint8); m[Y0:Y0+q.shape[0],X0:X0+q.shape[1]]=q
    nw=(m>0)&(tot<top-1); 
    if nw.sum()*g*g<12 or nw.sum()<.08*(m>0).sum(): continue
    nc,lab,st,_=cv2.connectedComponentsWithStats(m,connectivity=4); keep=np.zeros_like(m)
    for c in range(1,nc):
        K=(lab==c)
        if st[c][4]*g*g<8 or (K&nw).sum()<.08*K.sum(): continue
        keep|=K.astype(np.uint8)
    cs,_=cv2.findContours(keep,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE); tot=np.maximum(tot,keep*np.float32(top))
    for c in cs:
        q2=cv2.approxPolyDP(c,1.0,True)[:,0,:]
        if len(q2)>=3: O.append([round(top*10)]+[int(v) for a,b in q2 for v in (round(float(ax+(a+.5)*g)*5),round(float(az+(b+.5)*g)*5))])
out=os.path.join(here,'../../../js/tc/occdata.js'); open(out,'w').write("// Глухие части домов района: [высота, дм; x, z контура, по 20 см …]. Посчитано из готовых сеток: tools/tashkent/occl (каждая часть проверена лучами).\n// Изменились дома — пересчитать.\nexport default "+json.dumps(O,separators=(',',':'))+";\n"); print(len(O),'частей,',sum(len(o)//2 for o in O),'точек')
