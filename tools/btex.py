import subprocess,json,sys,os,concurrent.futures as c
from PIL import Image,ImageStat
M={'wplas':'plastered_wall','wbrick':'red_brick','wstone':'sandstone_blocks_05','wroof':'roof_09','wslate':'grey_roof_tiles_02','wwood':'weathered_brown_planks'}
OUT=sys.argv[1]
def g(u,p): subprocess.run(['curl','-sfL',u,'-o',p],check=True)
def one(kv):
    k,a=kv; f=json.loads(subprocess.run(['curl','-sfL','https://api.polyhaven.com/files/'+a],capture_output=True,check=True).stdout)
    nk=[x for x in f if x.lower() in('nor_gl',)][0]; dk=[x for x in f if x.lower() in('diffuse','diff')][0]
    g(f[dk]['1k']['jpg']['url'],k+'_d.jpg'); g(f[nk]['1k']['jpg']['url'],k+'_n.jpg'); r=[]
    for q,Q in(('d',80),('n',72)):
        im=Image.open(f'{k}_{q}.jpg').convert('RGB'); im.save(f'{OUT}/{k}_{q}.webp',quality=Q,method=6); r.append(os.path.getsize(f'{OUT}/{k}_{q}.webp')//1024)
        if q=='d': st=[round(v) for v in ImageStat.Stat(im).mean]
    return k,a,r,st
with c.ThreadPoolExecutor(6) as p:
    for r in p.map(one,M.items()): print(r)
