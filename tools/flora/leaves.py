# вырезать каждый лист из сканов ambientCG (CC0), развернуть черешком вниз, сложить в общие листы: цвет+прозрачность и нормали
import sys
sys.path=[p for p in sys.path if p not in ('','.')]
from PIL import Image
import numpy as np, json
S=sys.argv[1].rstrip('/')+'/'; C=512   # папка: src/<набор>_2K-JPG/… → w/leaf_*.png
# набор: куда смотрит кончик листа (u вверх, r вправо, l влево), какие листья брать (по порядку сверху вниз, слева направо), None — все
SETS={'elm':('LeafSet024','u',None),'heart':('LeafSet023','r',None),'maple':('LeafSet010','u',None),'oak':('LeafSet016','u',None),'red':('LeafSet015','u',[0,1,2]),'thuja':('LeafSet019','l',None),'laurel':('LeafSet022','u',[1,2,4,5]),'box':('LeafSet002','u',None),'horn':('LeafSet014','u',None),'dark':('LeafSet001','u',None),'daisy':('FlowerSet001','u',None),'ivy':('LeafSet029','r',[0,1,2,3,4,5,6])}
def label(m):
    h,w=m.shape; L=np.zeros((h,w),int); n=0; out=[]
    for y0 in range(h):
        for x0 in np.nonzero(m[y0]&(L[y0]==0))[0]:
            if L[y0,x0]: continue
            n+=1; st=[(y0,x0)]; L[y0,x0]=n; ys=[];xs=[]
            while st:
                y,x=st.pop(); ys.append(y); xs.append(x)
                for a,b in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
                    p,q=y+a,x+b
                    if 0<=p<h and 0<=q<w and m[p,q] and not L[p,q]: L[p,q]=n; st.append((p,q))
            out.append((len(ys),min(ys),max(ys)+1,min(xs),max(xs)+1,n))
    return L,out
meta={}; cells=[]; ncell=[]
for name,(src,d,pick) in SETS.items():
    p=S+f'src/{src}_2K-JPG/{src}_2K-JPG_'; c=Image.open(p+'Color.jpg').convert('RGB'); o=Image.open(p+'Opacity.jpg').convert('L'); n=Image.open(p+'NormalGL.jpg').convert('RGB'); W,H=c.size; k=4
    m=np.asarray(o.resize((W//k,H//k),Image.BOX))>40; L,B=label(m); B=[b for b in B if b[0]>(W//k)*(H//k)*0.004]; big=max(b[2]-b[1] for b in B); B.sort(key=lambda b:(round((b[1]+b[2])/2/(big*0.8)),b[3])); 
    if pick: B=[B[i] for i in pick]
    ca=np.asarray(c).astype(np.float32); oa=np.asarray(o).astype(np.float32); na=np.asarray(n).astype(np.float32)/127.5-1; ids=[]
    Lb=np.asarray(Image.fromarray(L.astype(np.int32)).resize((W,H),Image.NEAREST))
    for a,y0,y1,x0,x1,i in B:
        y0,y1,x0,x1=[v*k for v in (y0,y1,x0,x1)]; y0=max(0,y0-6);x0=max(0,x0-6);y1=min(H,y1+6);x1=min(W,x1+6)
        A=oa[y0:y1,x0:x1].copy(); q=Lb[y0:y1,x0:x1]; A[(q!=i)&(q!=0)]=0; R=ca[y0:y1,x0:x1]; N=na[y0:y1,x0:x1].copy()
        if d=='r': R=np.rot90(R,1); A=np.rot90(A,1); N=np.rot90(N,1); N=np.stack([-N[...,1],N[...,0],N[...,2]],-1)      # против часовой: вправо → вверх
        if d=='l': R=np.rot90(R,-1); A=np.rot90(A,-1); N=np.rot90(N,-1); N=np.stack([N[...,1],-N[...,0],N[...,2]],-1)
        h,w=A.shape; s=(C-8)/max(h,w); hh,ww=max(1,round(h*s)),max(1,round(w*s))
        # цвет под краями — от соседних точек листа, чтобы не было тёмной каймы
        al=A/255; X=R*al[...,None]; Ws=al.copy()
        pic=lambda v,mode='F':np.asarray(Image.fromarray(v.astype(np.float32)).resize((ww,hh),Image.LANCZOS if s>1 else Image.BOX))
        a2=np.clip(pic(al),0,1); rgb=np.stack([pic(X[...,j]) for j in range(3)],-1)/np.maximum(a2,1e-3)[...,None]; nn=np.stack([pic(N[...,j]) for j in range(3)],-1)
        mean=(R*al[...,None]).sum((0,1))/al.sum(); rgb=np.where(a2[...,None]>0.03,rgb,mean)
        cell=np.zeros((C,C,4),np.uint8); cell[...,:3]=mean; nc=np.full((C,C,3),(128,128,255),np.uint8); X0=(C-ww)//2; Y0=C-4-hh       # низ листа — у нижнего края
        cell[Y0:Y0+hh,X0:X0+ww,:3]=np.clip(rgb,0,255); cell[Y0:Y0+hh,X0:X0+ww,3]=np.clip(a2*255,0,255); nc[Y0:Y0+hh,X0:X0+ww]=np.clip((nn+1)*127.5,0,255)
        # где черешок: середина непрозрачного в нижних строках
        rows=np.nonzero(cell[...,3].max(1)>100)[0]; yb=rows.max(); bx=np.nonzero(cell[max(0,yb-6):yb+1,:,3].max(0)>100)[0].mean(); ln=lambda v:np.where(v/255<0.04045,v/255/12.92,((v/255+0.055)/1.055)**2.4); ids.append({'i':len(cells),'m':[round(float(q),4) for q in (ln(R)*al[...,None]).sum((0,1))/al.sum()],'bx':round(float(bx)/C,3),'by':round(float(yb)/C,3),'w':round(ww/C,3),'h':round(hh/C,3)}); cells.append(cell); ncell.append(nc)
    meta[name]=ids; print(name,len(ids),[(q['bx'],q['w'],q['h']) for q in ids])
G=10; rows=(len(cells)+G-1)//G; A=np.zeros((rows*C,G*C,4),np.uint8); N=np.zeros((rows*C,G*C,3),np.uint8); N[...]=(128,128,255)
for i,(a,b) in enumerate(zip(cells,ncell)): y,x=i//G*C,i%G*C; A[y:y+C,x:x+C]=a; N[y:y+C,x:x+C]=b
Image.fromarray(A[...,:3]).save(S+'w/leaf_rgb.png'); Image.fromarray(A[...,3]).save(S+'w/leaf_a.png'); Image.fromarray(N).save(S+'w/leaf_n.png'); json.dump({'g':G,'rows':rows,'sets':meta},open(S+'w/leaves.json','w')); print(A.shape)
b=Image.new('RGB',(G*C,rows*C),(50,50,70)); b.paste(Image.fromarray(A[...,:3]),(0,0),Image.fromarray(A[...,3])); b.thumbnail((2000,2000)); b.save(S+'w/leaf.jpg',quality=88)
