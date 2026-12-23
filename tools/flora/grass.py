# Трава: python3 tools/flora/grass.py <папка veg> — пучки (twigs.mjs tuft:*) → textures/tuft_d.webp (4 × 2 ячейки: газон, луг; под ними — их прозрачность), плитки сверху → textures/{lawn,meadow}_{d,n}.webp
import sys, os
sys.path=[p for p in sys.path if p not in ('','.')]
from PIL import Image
import numpy as np
S=sys.argv[1].rstrip('/')+'/cl/'; O=sys.argv[2] if len(sys.argv)>2 else 'textures/'; N0=512; C=256
rd=lambda n,k:np.frombuffer(open(f'{S}{n}_{k}.rgba','rb').read(),np.uint8).reshape(N0,N0,4)[::-1]
lin=lambda v:np.where(v<0.04045,v/12.92,((v+0.055)/1.055)**2.4); srg=lambda v:np.where(v<0.0031308,v*12.92,1.055*np.maximum(v,1e-6)**(1/2.4)-0.055)
def box(v,r): p=np.pad(v.astype(np.float64),r+1,mode='edge').cumsum(0).cumsum(1); k=2*r+1; return ((p[k:,k:]-p[:-k,k:]-p[k:,:-k]+p[:-k,:-k])/(k*k))[:v.shape[0],:v.shape[1]].astype(np.float32)
def bleed(c,a):
    c=c.astype(np.float32); m=(a>12).astype(np.float32); X=c*m[...,None]; W=m.copy(); out=c.copy()
    for r in (1,2,4,8,16,32,64):
        w=box(W,r); x=np.stack([box(X[...,i],r) for i in range(3)],-1); q=(m==0)&(w>1e-3); out[q]=(x/np.maximum(w,1e-3)[...,None])[q]; m=np.where(q,1,m); X=out*m[...,None]; W=m.copy()
    return out
def half(c,a):                             # вдвое меньше, цвет — с учётом прозрачности
    A=a.astype(np.float32)/255; L=lin(c.astype(np.float32)/255)*A[...,None]; f=lambda v:(v[::2,::2]+v[1::2,::2]+v[::2,1::2]+v[1::2,1::2])/4; k=f(A); return srg(np.clip(np.stack([f(L[...,i]) for i in range(3)],-1)/np.maximum(k,1e-4)[...,None],0,1))*255,k*255
T=np.zeros((C*2,C*4,4),np.uint8); mean=[]
for i,n in enumerate(('l0','l1','l2','l3','m0','m1','m2','m3')):
    c,a=half(rd('tuft_'+n,'c')[...,:3],rd('tuft_'+n,'a')[...,0]); a[:, :2]=a[:, -2:]=0; a[:2]=0; y,x=i//4*C,i%4*C; T[y:y+C,x:x+C,:3]=np.clip(bleed(c,a),0,255); T[y:y+C,x:x+C,3]=a.astype(np.uint8)
    if n in ('l3','m2'):                   # астры на снимке малиновые — здесь нужны белые ромашки с жёлтой серединой
        v=lin(c/255.); r,g,b=v[...,0],v[...,1],v[...,2]; p=np.clip((np.maximum(r,b)-g*1.15)/(np.maximum(r,b)+1e-3)*2.6,0,1)[...,None]; l=np.clip(np.maximum(r,b)*1.55+0.12,0,0.86)[...,None]; v=v*(1-p)+l*np.array([1,0.985,0.93])*p; c=srg(np.clip(v,0,1))*255; T[y:y+C,x:x+C,:3]=np.clip(bleed(c,a),0,255)
    if n=='m3':                            # одуванчики — жёлтые
        v=lin(c/255.); r,g,b=v[...,0],v[...,1],v[...,2]; p=np.clip((r-g*1.25)/(r+1e-3)*3,0,1)*(r>0.18); v=v.copy(); v[...,1]=g*(1-p)+r*0.74*p; v[...,2]=b*(1-p)+r*0.03*p; c=srg(np.clip(v,0,1))*255; T[y:y+C,x:x+C,:3]=np.clip(bleed(c,a),0,255)
    v=lin(c/255.); m=(a>60)&(v[...,1]>v[...,0]*0.9)&(v.max(-1)<0.33); mean.append([round(float(t),4) for t in v[m].mean(0)]); print(n,'покрытие %.2f'%float((a>110).mean()),mean[-1])
M=np.clip(srg(T[...,3].astype(np.float32)/255)*255+.5,0,255).astype(np.uint8)   # прозрачность — серым под цветом (альфа-канал Safari умножает на цвет)
Image.fromarray(np.concatenate([T[...,:3],np.repeat(M[...,None],3,2)],0)).save(O+'tuft_d.webp',quality=88,method=6)
for n in ('lawn','meadow'):
    c,a,q=rd('tile_'+n,'c')[...,:3],rd('tile_'+n,'a')[...,0],rd('tile_'+n,'n')[...,:3]; c=np.where(a[...,None]>12,c,[26,24,13]); q=np.where(a[...,None]>12,q,[128,128,255]); print(n,[round(float(t),4) for t in lin(c/255.).mean((0,1))],'дыр %.3f'%float((a<12).mean()))
    Image.fromarray(c.astype(np.uint8)).save(O+n+'_d.webp',quality=80,method=6); Image.fromarray(q.astype(np.uint8)).resize((256,256),Image.BOX).save(O+n+'_n.webp',quality=80,method=6)
print({f:os.path.getsize(O+f)//1024 for f in ('tuft_d.webp','lawn_d.webp','lawn_n.webp','meadow_d.webp','meadow_n.webp')})
