# Клумбы: python3 tools/flora/beds.py <папка veg> — снимки кустов (twigs.mjs) → pack/clump_{c,n}.webp (4 × 4 ячейки), плитки сверху → pack/bed_{c,n}.webp (слоями сверху вниз)
import sys, json
sys.path=[p for p in sys.path if p not in ('','.')]
from PIL import Image
import numpy as np
S=sys.argv[1].rstrip('/')+'/'; CL=S+'cl/'; C=320; B=384; N0=512
PL=['petunia','daisy','aster','salvia','gold','juniper']; PETAL={'petunia','aster','salvia'}
rd=lambda n,k:np.frombuffer(open(f'{CL}{n}{k}.rgba','rb').read(),np.uint8).reshape(N0,N0,4)[::-1]
lin=lambda v:np.where(v<0.04045,v/12.92,((v+0.055)/1.055)**2.4); srg=lambda v:np.where(v<0.0031308,v*12.92,1.055*np.maximum(v,1e-6)**(1/2.4)-0.055)
def box(v,r): p=np.pad(v.astype(np.float64),r+1,mode='edge').cumsum(0).cumsum(1); k=2*r+1; return ((p[k:,k:]-p[:-k,k:]-p[k:,:-k]+p[:-k,:-k])/(k*k))[:v.shape[0],:v.shape[1]].astype(np.float32)
def bleed(c,a):
    c=c.astype(np.float32); m=(a>12).astype(np.float32); X=c*m[...,None]; W=m.copy(); out=c.copy()
    for r in (1,2,4,8,16,32):
        w=box(W,r); x=np.stack([box(X[...,i],r) for i in range(3)],-1); q=(m==0)&(w>1e-3); out[q]=(x/np.maximum(w,1e-3)[...,None])[q]; m=np.where(q,1,m); X=out*m[...,None]; W=m.copy()
    return out
def small(c,a,n,w,h):                      # уменьшение с учётом прозрачности; нормали заново нормируются
    f=lambda v:np.asarray(Image.fromarray(v.astype(np.float32),'F').resize((w,h),Image.BOX if v.shape[0]%h==0 else Image.LANCZOS)); A=a.astype(np.float32)/255; k=np.maximum(f(A),1e-4); L=lin(c.astype(np.float32)/255)
    C2=np.stack([f(L[...,i]*A)/k for i in range(3)],-1); M=np.stack([f((n[...,i]/127.5-1.)*A)/k for i in range(3)],-1); M/=np.maximum(np.linalg.norm(M,axis=-1,keepdims=True),1e-4)
    return np.clip(srg(np.clip(C2,0,1))*255,0,255),np.clip(f(A)*255,0,255),np.clip((M+1)*127.5,0,255)
A=np.zeros((C*4,C*4,4),np.uint8); N=np.full((C*4,C*4,3),128,np.uint8); N[...,2]=255; meta={'order':PL,'dim':{},'lum':{}}
def cell(i,c,a,n,y0=0):                    # снимок в ячейку i, со сдвигом вниз y0; прозрачное залито соседним цветом
    y,x=i//4*C+y0,i%4*C; h,w=a.shape; A[y:y+h,x:x+w,:3]=np.clip(bleed(c,a),0,255); A[y:y+h,x:x+w,3]=a; N[y:y+h,x:x+w]=np.clip(bleed(np.where(a[...,None]>12,n,[128,128,255]),a),0,255)
for i,n in enumerate(PL):
    w,H,_=json.load(open(CL+n+'.json')); meta['dim'][n]=[w,H]
    cell(i*2,*small(rd(n,'_0c')[...,:3],rd(n,'_0a')[...,0],rd(n,'_0n')[...,:3],C,C))
    for j in (1,2):                        # вид сбоку: кадр вдвое шире своей высоты, снят в квадрат
        c,a,q=rd(n,f'_{j}c'),rd(n,f'_{j}a'),rd(n,f'_{j}n'); cell(i*2+1,*small(c[...,:3],a[...,0],q[...,:3],C,C//2),(j-1)*C//2)
w,H,_=json.load(open(CL+'fountain.json')); meta['dim']['fountain']=[w,H]; cell(12,*small(rd('fountain','_0c')[...,:3],rd('fountain','_0a')[...,0],rd('fountain','_0n')[...,:3],C,C))
w,H,_=json.load(open(CL+'turfA.json')); h=int(round(N0*.25)); meta['dim']['turf']=[w,round(H*.25,3)]
for j,n in enumerate(('turfA','turfB')): cell(13,*small(rd(n,'_0c')[N0-h:,:,:3],rd(n,'_0a')[N0-h:,:,0],rd(n,'_0n')[N0-h:,:,:3],C,C//4),j*C//4)
P=S+'pack/'; Image.fromarray(A).save(P+'clump_c.webp',quality=82,alpha_quality=90,method=6,exact=True); Image.fromarray(np.asarray(Image.fromarray(N).resize((C*2,C*2),Image.BOX))).save(P+'clump_n.webp',quality=74,method=6)
L=PL+['lawn']; bc=np.zeros((B*len(L),B,3),np.uint8); bn=bc.copy()
for i,n in enumerate(L):
    c,a,q=rd('tile_'+n,'_c')[...,:3],rd('tile_'+n,'_a')[...,0],rd('tile_'+n,'_n')[...,:3]
    if n!='lawn': c=np.where(a[...,None]>12,c,[16,22,10])
    k=np.full_like(a,255); x,_,m=small(c,k,np.where(a[...,None]>12,q,[128,128,255]),B,B); bc[i*B:i*B+B]=x; bn[i*B:i*B+B]=m
    v=lin(x/255.); mx=np.maximum(v[...,0],v[...,2]); g=(mx-v[...,1])/(mx+v[...,1]+1e-4); lu=(v*[.3,.45,.25]).sum(-1); meta['lum'][n]=[round(float(lu[g>.2].mean()) if n in PETAL and (g>.2).any() else 0,4),*[round(float(t),4) for t in v.mean((0,1))]]
Image.fromarray(bc).save(P+'bed_c.webp',quality=80,method=6); Image.fromarray(bn).save(P+'bed_n.webp',quality=66,method=6); json.dump(meta,open(P+'beds.json','w')); import os
print(meta); print({f:os.path.getsize(P+f)//1024 for f in ('clump_c.webp','clump_n.webp','bed_c.webp','bed_n.webp')})
