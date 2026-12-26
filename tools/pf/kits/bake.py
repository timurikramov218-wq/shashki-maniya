# скан → лёгкая сетка с новой развёрткой и перепечённой картинкой. bake.py вход выход граней размер [x0,y0,z0,x1,y1,z1 — рамка в долях]
import sys,numpy as np,trimesh,xatlas,fast_simplification as fs
from scipy.spatial import cKDTree
from PIL import Image
a,b,nf,sz=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]);box=[float(v) for v in sys.argv[5].split(',')] if len(sys.argv)>5 else None
sc=trimesh.load(a,process=False);M=[]
for n in sc.graph.nodes_geometry:
    T,g=sc.graph[n];m=sc.geometry[g].copy();m.apply_transform(T);M.append(m)
rng=np.random.default_rng(1);A=sum(m.area for m in M);P=[];C=[];V=[];F=[];o=0;N=4000000
for m in M:
    v,f=np.asarray(m.vertices),np.asarray(m.faces);V.append(v);F.append(f+o);o+=len(v);k=max(1000,int(N*m.area/A));ar=m.area_faces;fi=rng.choice(len(f),k,p=ar/ar.sum());r=rng.random((k,2));s=np.sqrt(r[:,0]);w=np.stack([1-s,s*(1-r[:,1]),s*r[:,1]],1);P.append((v[f[fi]]*w[:,:,None]).sum(1).astype(np.float32))
    mt=m.visual.material;im=getattr(mt,'baseColorTexture',None) or getattr(mt,'image',None);uv=m.visual.uv
    if im is not None and uv is not None:
        I=np.asarray(im.convert('RGB'));h,wd=I.shape[:2];q=(uv[f[fi]]*w[:,:,None]).sum(1);C.append(I[np.clip(((1-q[:,1]%1)*h).astype(int),0,h-1),np.clip((q[:,0]%1*wd).astype(int),0,wd-1)])
    else: c=np.asarray(getattr(mt,'baseColorFactor',None) if getattr(mt,'baseColorFactor',None) is not None else [200,200,200,255])[:3];C.append(np.tile(c,(k,1)).astype(np.uint8))
P=np.concatenate(P);C=np.concatenate(C);V=np.concatenate(V);F=np.concatenate(F);lo,hi=V.min(0),V.max(0)
q=trimesh.Trimesh(V,F,process=False);q.merge_vertices(merge_tex=True,merge_norm=True)
if box: L=lo+(hi-lo)*np.array(box[:3]);H=lo+(hi-lo)*np.array(box[3:]);c=q.triangles_center;q.update_faces(((c>=L)&(c<=H)).all(1));q.remove_unreferenced_vertices()

if len(sys.argv)>6:   # убрать землю вокруг: рамка по верхней части
    c=q.triangles_center;h0,h1=c[:,1].min(),c[:,1].max();t=c[c[:,1]>h0+(h1-h0)*.55];e=.015*(hi-lo).max();a0=np.percentile(t,1,0)-e;a1=np.percentile(t,99,0)+e;ob=trimesh.bounds.oriented_bounds_2D(t[:,[0,2]]);RT=ob[0][:2,:2] if ob[1][0]<ob[1][1] else np.array([[0,-1],[1,0]])@ob[0][:2,:2];w=np.abs((np.c_[c[:,[0,2]],np.ones(len(c))]@ob[0].T)[:,:2]);k=(w[:,0]<ob[1][0]/2+e*.4)&(w[:,1]<ob[1][1]/2+e*.4)&(c[:,1]>h0+(h1-h0)*float(sys.argv[6]));q.update_faces(k);q.remove_unreferenced_vertices()
cc=trimesh.graph.connected_components(q.face_adjacency,min_len=60,nodes=np.arange(len(q.faces)));q.update_faces(np.concatenate(cc));q.remove_unreferenced_vertices()
print('было',len(F),'осталось',len(q.faces));v,f=fs.simplify(np.asarray(q.vertices,np.float32),np.asarray(q.faces,np.int32),target_reduction=max(0,1-nf/len(q.faces)),agg=5)
l=trimesh.Trimesh(v,f,process=True);nr=np.asarray(l.vertex_normals,np.float32);at=xatlas.Atlas();at.add_mesh(np.asarray(l.vertices,np.float32),np.asarray(l.faces,np.uint32),nr);co=xatlas.ChartOptions();po=xatlas.PackOptions();po.resolution=sz;po.padding=3;po.bilinear=True;at.generate(co,po);vm,ix,uv=at[0];print('стало',len(ix),'вершин',len(vm),'карт',at.chart_count)
vv=np.asarray(l.vertices)[vm];W=np.zeros((sz,sz,3),np.float32);K=np.zeros((sz,sz),bool)
for t in ix:
    p=uv[t]*sz;x0,y0=np.floor(p.min(0)-1).astype(int);x1,y1=np.ceil(p.max(0)+1).astype(int);x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,sz),min(y1,sz);X,Y=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5);d=(p[1,1]-p[2,1])*(p[0,0]-p[2,0])+(p[2,0]-p[1,0])*(p[0,1]-p[2,1])
    if abs(d)<1e-9: continue
    u=((p[1,1]-p[2,1])*(X-p[2,0])+(p[2,0]-p[1,0])*(Y-p[2,1]))/d;w=((p[2,1]-p[0,1])*(X-p[2,0])+(p[0,0]-p[2,0])*(Y-p[2,1]))/d;z=1-u-w;e=-0.35;k=(u>=e)&(w>=e)&(z>=e)&(~K[y0:y1,x0:x1]|((u>=0)&(w>=0)&(z>=0)))
    if k.any(): g=u[k][:,None]*vv[t[0]]+w[k][:,None]*vv[t[1]]+z[k][:,None]*vv[t[2]];W[y0:y1,x0:x1][k]=g;K[y0:y1,x0:x1]|=k
d,i=cKDTree(P).query(W[K],k=3,workers=4);im=np.zeros((sz,sz,3),np.uint8);im[:]=C.mean(0).astype(np.uint8);im[K]=C[i].astype(np.float32).mean(1).astype(np.uint8)

if len(sys.argv)>6:
    def tr(a): b=a.copy();b[:,[0,2]]=a[:,[0,2]]@RT.T;return b
    vv=tr(np.asarray(vv));nr=tr(nr);print('поворот',np.ptp(vv,0))
uo=uv.copy();uo[:,1]=1-uo[:,1];mt=trimesh.visual.material.PBRMaterial(baseColorTexture=Image.fromarray(im),roughnessFactor=.8,metallicFactor=0,name='scan');o=trimesh.Trimesh(vv,ix,vertex_normals=nr[vm],process=False,visual=trimesh.visual.TextureVisuals(uv=uo,material=mt));o.export(b);print(b)
