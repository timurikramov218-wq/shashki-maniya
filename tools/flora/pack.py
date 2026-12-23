# Общие текстуры зелени: python3 tools/flora/pack.py <папка veg> — карточки веток → atlas_c/atlas_n, кора → bark_c/bark_n (webp)
import sys, json, os
sys.path=[p for p in sys.path if p not in ('','.')]
from PIL import Image, ImageFilter
import numpy as np
S=sys.argv[1].rstrip('/')+'/'; C=512
ORDER=['lindenA','lindenB','elmA','elmB','mapleA','mapleB','oakA','birchA','plumA','blossom','thujaA','pineA','spruceA','boxA','privetA','barberA']
# средний цвет листвы (sRGB) и насыщенность — приводим сканы к тому, как листва выглядит на улице
TONE={'lindenA':((76,99,44),.86),'lindenB':((72,96,44),.86),'elmA':((66,88,43),.92),'elmB':((63,84,42),.92),'mapleA':((76,97,40),.86),'mapleB':((72,94,40),.86),'oakA':((68,88,42),.88),'birchA':((80,100,48),.9),'plumA':((70,36,38),1),'blossom':None,'thujaA':((62,86,42),.85),'pineA':((66,82,44),.95),'spruceA':((86,108,102),.95),'boxA':((66,88,40),.9),'privetA':((118,134,44),.92),'barberA':((92,38,44),1)}
rd=lambda n,k:np.frombuffer(open(f'{S}cards/{n}_{k}.rgba','rb').read(),np.uint8).reshape(C,C,4)[::-1]
def box(v,r):                              # среднее по квадрату (2r+1)²
    p=np.pad(v.astype(np.float64),r+1,mode='edge').cumsum(0).cumsum(1); k=2*r+1; return ((p[k:,k:]-p[:-k,k:]-p[k:,:-k]+p[:-k,:-k])/(k*k))[:v.shape[0],:v.shape[1]].astype(np.float32)
def bleed(c,a,n=48):                       # цвет растекается под прозрачные места: на уменьшенных копиях нет светлой каймы
    c=c.astype(np.float32); m=(a>12).astype(np.float32); X=c*m[...,None]; W=m.copy(); out=c.copy()
    for r in (1,2,4,8,16,32):
        f=lambda v:box(v,r)
        w=f(W); x=np.stack([f(X[...,i]) for i in range(3)],-1); q=(m==0)&(w>1e-3); out[q]=(x/np.maximum(w,1e-3)[...,None])[q]; m=np.where(q,1,m); X=out*m[...,None]; W=m.copy()
    return out
lin=lambda v:np.where(v<0.04045,v/12.92,((v+0.055)/1.055)**2.4); srg=lambda v:np.where(v<0.0031308,v*12.92,1.055*np.maximum(v,1e-6)**(1/2.4)-0.055)
G=4; A=np.zeros((C*G,C*G,4),np.uint8); N=np.zeros((C*G,C*G,3),np.uint8); meta={}
for i,n in enumerate(ORDER):
    c=rd(n,'c')[...,:3].astype(np.float32)/255; a=rd(n,'a')[...,0]; q=rd(n,'n')[...,:3].astype(np.float32); L=lin(c); w=a/255.
    if TONE[n]:
        t,s=TONE[n]; g=(L*[.2126,.7152,.0722]).sum(-1,keepdims=True); L=g+(L-g)*s; m=(L*w[...,None]).sum((0,1))/w.sum(); L=L*np.clip(lin(np.array(t)/255.)/m,0.3,2.2)
    c=np.clip(srg(np.clip(L,0,1))*255,0,255); y,x=i//G*C,i%G*C; A[y:y+C,x:x+C,:3]=bleed(c,a); A[y:y+C,x:x+C,3]=a; a2=np.where(a[...,None]>12,q,[128,128,255]); N[y:y+C,x:x+C]=np.clip(bleed(a2,a),0,255); meta[n]=[i,*json.load(open(f'{S}cards/{n}.json'))]
os.makedirs(S+'pack',exist_ok=True); Image.fromarray(A).save(S+'pack/atlas_c.webp',quality=84,alpha_quality=92,method=6,exact=True)
n=N.astype(np.float32)/127.5-1; n=n.reshape(C*G//2,2,C*G//2,2,3).mean((1,3)); n/=np.linalg.norm(n,axis=-1,keepdims=True); Image.fromarray(np.clip((n+1)*127.5,0,255).astype(np.uint8)).save(S+'pack/atlas_n.webp',quality=84,method=6)
B=[('src/Bark012_1K-JPG/Bark012_1K-JPG_Color.jpg','src/Bark012_1K-JPG/Bark012_1K-JPG_NormalGL.jpg',(104,94,80),.45),('ph/bark/bark_brown_02_d.jpg','ph/bark/bark_brown_02_n.jpg',(96,84,70),.5),('src/Bark009_1K-JPG/Bark009_1K-JPG_Color.jpg','src/Bark009_1K-JPG/Bark009_1K-JPG_NormalGL.jpg',(156,152,126),.75),('src/Bark001_1K-JPG/Bark001_1K-JPG_Color.jpg','src/Bark001_1K-JPG/Bark001_1K-JPG_NormalGL.jpg',(98,90,80),.8),('w/ez4.png','w/ez5.png',(170,166,158),1),('ph/bark/sakura_bark_d.jpg','ph/bark/sakura_bark_n.jpg',(100,82,72),.9),('ph/bark/chinese_cedar_bark_d.jpg','ph/bark/chinese_cedar_bark_n.jpg',(92,70,56),.85),('ph/bark/pine_bark_d.jpg','ph/bark/pine_bark_n.jpg',(116,86,66),.9)]
bc=np.zeros((C*len(B),C,3),np.uint8); bn=bc.copy()
for i,(c,q,t,s) in enumerate(B):
    c=np.asarray(Image.open(S+c).convert('RGB').resize((C,C),Image.LANCZOS)).astype(np.float32)/255; L=lin(c); g=(L*[.2126,.7152,.0722]).sum(-1,keepdims=True); L=g+(L-g)*s; L*=lin(np.array(t)/255.)/L.mean((0,1)); bc[i*C:i*C+C]=np.clip(srg(np.clip(L,0,1))*255,0,255); bn[i*C:i*C+C]=np.asarray(Image.open(S+q).convert('RGB').resize((C,C),Image.LANCZOS))
Image.fromarray(bc).save(S+'pack/bark_c.webp',quality=80,method=6); Image.fromarray(bn).save(S+'pack/bark_n.webp',quality=80,method=6)
json.dump(meta,open(S+'pack/cards.json','w')); print({f:os.path.getsize(S+'pack/'+f)//1024 for f in os.listdir(S+'pack')})
