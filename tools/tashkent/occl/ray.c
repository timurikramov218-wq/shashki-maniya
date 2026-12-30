// лучи по треугольникам: сетка 4 м в плане
#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#define C 4.0f
static float *T; static int nT, nx, nz; static float x0, z0; static int *st, *it; static int *mark; static int stamp;
static int ix(float x){int i=(int)floorf((x-x0)/C);return i<0?0:i>=nx?nx-1:i;} static int iz(float z){int i=(int)floorf((z-z0)/C);return i<0?0:i>=nz?nz-1:i;}
void init(float*t,int n,float ax,float az,float bx,float bz){T=t;nT=n;x0=ax;z0=az;nx=(int)((bx-ax)/C)+1;nz=(int)((bz-az)/C)+1;st=calloc(nx*nz+1,4);mark=calloc(n,4);stamp=0;
 for(int pass=0;pass<2;pass++){ if(pass){int s=0;for(int i=0;i<=nx*nz;i++){int k=st[i];st[i]=s;s+=k;}it=malloc(4L*s);}
  for(int k=0;k<n;k++){float*p=t+k*9;float a=fminf(p[0],fminf(p[3],p[6])),b=fmaxf(p[0],fmaxf(p[3],p[6])),c=fminf(p[2],fminf(p[5],p[8])),d=fmaxf(p[2],fmaxf(p[5],p[8]));
   int i0=ix(a),i1=ix(b),j0=iz(c),j1=iz(d);for(int j=j0;j<=j1;j++)for(int i=i0;i<=i1;i++){ if(!pass)st[j*nx+i]++; else it[st[j*nx+i]++]=k; }}
  if(pass){for(int i=nx*nz;i>0;i--)st[i]=st[i-1];st[0]=0;} } }
// первый удар о лицевую сторону в пределах длины 1 (o + d*t, t 0..1), или 2
static float one(const float*o,const float*d){ float best=2; stamp++; float L=hypotf(d[0],d[2]); int n=(int)(L/(C*0.12f))+2; int li=-1;
 for(int s=0;s<=n;s++){float t=(float)s/n;int i=ix(o[0]+d[0]*t),j=iz(o[2]+d[2]*t),c=j*nx+i; if(c==li)continue; li=c; for(int q=st[c];q<st[c+1];q++){int k=it[q]; if(mark[k]==stamp)continue; mark[k]=stamp; float*p=T+k*9;
   float e1x=p[3]-p[0],e1y=p[4]-p[1],e1z=p[5]-p[2],e2x=p[6]-p[0],e2y=p[7]-p[1],e2z=p[8]-p[2]; float hx=d[1]*e2z-d[2]*e2y,hy=d[2]*e2x-d[0]*e2z,hz=d[0]*e2y-d[1]*e2x; float a=e1x*hx+e1y*hy+e1z*hz; if(a<1e-7f)continue; float sx=o[0]-p[0],sy=o[1]-p[1],sz=o[2]-p[2]; float u=(sx*hx+sy*hy+sz*hz)/a; if(u<-1e-4f||u>1.0001f)continue; float qx=sy*e1z-sz*e1y,qy=sz*e1x-sx*e1z,qz=sx*e1y-sy*e1x; float v=(d[0]*qx+d[1]*qy+d[2]*qz)/a; if(v<-1e-4f||u+v>1.0001f)continue; float w=(e2x*qx+e2y*qy+e2z*qz)/a; if(w>=0&&w<best)best=w; } } return best; }
void cast(const float*O,const float*D,int n,float*out){for(int i=0;i<n;i++)out[i]=one(O+i*3,D+i*3);}
// карта высот: верх любой поверхности, шаг g
void hmap(float*H,int w,int h,float ax,float az,float g){ for(int k=0;k<nT;k++){float*p=T+k*9; float ny=(p[5]-p[2])*(p[6]-p[0])-(p[3]-p[0])*(p[8]-p[2]); if(ny<=1e-4f)continue; float a=fminf(p[0],fminf(p[3],p[6])),b=fmaxf(p[0],fmaxf(p[3],p[6])),c=fminf(p[2],fminf(p[5],p[8])),d=fmaxf(p[2],fmaxf(p[5],p[8])); int i0=(int)ceilf((a-ax)/g-0.5f),i1=(int)floorf((b-ax)/g-0.5f),j0=(int)ceilf((c-az)/g-0.5f),j1=(int)floorf((d-az)/g-0.5f); float D=(p[5]-p[8])*(p[0]-p[6])+(p[6]-p[3])*(p[2]-p[8]);
  for(int j=j0<0?0:j0;j<=j1&&j<h;j++)for(int i=i0<0?0:i0;i<=i1&&i<w;i++){float x=ax+(i+0.5f)*g,z=az+(j+0.5f)*g; float l=((p[5]-p[8])*(x-p[6])+(p[6]-p[3])*(z-p[8]))/D,m=((p[8]-p[2])*(x-p[6])+(p[0]-p[6])*(z-p[8]))/D,n=1-l-m; if(l<-1e-4f||m<-1e-4f||n<-1e-4f)continue; float y=l*p[1]+m*p[4]+n*p[7]; if(y>H[j*w+i])H[j*w+i]=y; } } }
