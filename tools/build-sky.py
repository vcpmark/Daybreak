import io,struct,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
A='/home/claude/daybreak/assets/'
b=open('/home/claude/dl/tex/spruit_sunrise_4k.hdr.jpg','rb').read()
a=np.asarray(Image.open(io.BytesIO(b)).convert('RGB'),np.float32)/255
g=np.asarray(Image.open(io.BytesIO(b[1717415:])).convert('RGB'),np.float32)/255
lin=np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
h=(lin+1/64)*2**(g*15.9993)-1/64; h=np.maximum(h,0)
L=h@[.2126,.7152,.0722]; y,x=np.unravel_index(gaussian_filter(L,2).argmax(),L.shape)
print('max',L.max(),'sun px',x,y,'elev',90-(y+.5)/2048*180,'u',(x+.5)/4096)
print('median sky',np.median(L[:900]),'ground',np.median(L[1100:]))
for r in range(600,1100,40): print(r,round(90-r/2048*180,1),np.round(h[r].mean(0),3),np.round(np.median(h[r],0),3))
np.save('sky.npy',h.astype(np.float32))
# env: 512x256 RGBE .hdr, sun clamped (the sun itself is a real light)
s=h.reshape(256,8,512,8,3).mean((1,3)); lum=s.max(-1,keepdims=True); s=s*np.minimum(1,60/np.maximum(lum,1e-6))
def hdr(p,s):
  m=s.max(-1);e=np.where(m>1e-9,np.floor(np.log2(np.maximum(m,1e-9)))+1,0);sc=np.where(m>1e-9,256/2.0**e,0)
  o=np.dstack([np.clip(s*sc[...,None],0,255).astype(np.uint8),np.where(m>1e-9,e+128,0).astype(np.uint8)])
  open(p,'wb').write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n'%s.shape[:2]+o.tobytes())
hdr(A+'env.hdr',s)
# visible sky band: elev +62..-8 deg, encoded v=sqrt(c/(c+1))
r0=int((90-62)/180*2048);r1=int((90+8)/180*2048);c=h[r0:r1]
e=np.sqrt(c/(c+1));im=Image.fromarray((e*255+.5).astype(np.uint8));im.save(A+'sky.jpg',quality=90,subsampling=0);im.resize((2048,im.height//2)).save('/tmp/s.png');print(im.size,r0,r1)
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter,grey_closing
A='/home/claude/daybreak/assets/'
h=np.load('sky.npy'); r0=318; r1=1070; c=h[r0:r1]; H,W=c.shape[:2]
lg=np.log(c+.002); yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
el=90-(yy+r0+.5)/2048*180; az=((xx+.5)/W-.5992)*2*np.pi
ce,se=np.cos(np.radians(el)),np.sin(np.radians(el)); s=np.radians(8.04)
th=np.degrees(np.arccos(np.clip(ce*np.cos(az)*np.cos(s)+se*np.sin(s),-1,1)))
top=np.full(W,620)
for x0,x1,t in [(240,400,270),(560,770,240),(740,930,265),(905,1025,222),(1000,1205,240),(1205,1240,318),(1240,1340,300),(1340,1420,285),(1300,1910,140),(0,60,300)]: top[x0*2:x1*2]=np.minimum(top[x0*2:x1*2],t*2)
good=(yy<top[None])&(th>.8)
def basis(el,th):
  el=np.maximum(el,5.2);e=el;x1=np.exp(-e/4);x2=np.exp(-e/14);t=[np.exp(-th/q) for q in (1.5,4,10,25,60)]+[np.cos(np.radians(th)),np.cos(np.radians(th))**2]
  return np.stack([np.ones_like(el),el/60,(el/60)**2,x1,x2]+t+[x2*t[2],x2*t[3],x2*t[4],x2*t[5],x1*t[3],x1*t[5],el/60*t[5]],-1)
g=np.zeros_like(good);g[::5,::7]=1;m=good&g; B=basis(el[m],th[m]); wt=1+3*(el[m]<16)
fill=np.zeros_like(c)
lam=np.eye(B.shape[1])*3
for k in range(3):
  co=np.linalg.solve(B.T@(B*wt[:,None])+lam,B.T@(lg[m][:,k]*wt)); 
  for r in range(0,H,100): fill[r:r+100,:,k]=basis(el[r:r+100],th[r:r+100])@co
  print(k,np.abs(B@co-lg[m][:,k]).mean())
b=np.clip((25-el)/7,0,1)
b=np.maximum(b,np.clip((el*0+ (th<60)*0),0,1)); b=np.maximum(b,np.clip((38-el)/6,0,1)*np.clip((xx-2560)/160,0,1)*np.clip((3980-xx)/100,0,1)); b=gaussian_filter(b,(10,40),mode=['nearest','wrap'])[...,None]
res=np.exp(lg*(1-b)+fill*b)
# haze lift near the horizon, warm toward the sun
hz=np.clip(1-(el+1)/11,0,1)[...,None]**1.7; warm=np.exp(-th/45)[...,None]
res=res*(1+hz*(np.array([.45,.36,.26])+warm*np.array([.8,.42,.05])))
# thin high cloud: stretched noise on a flat layer overhead, brightest near the sun
rng=np.random.default_rng(11); n=2048
def fbm(n,sx,sy,o=6):
  t=np.zeros((n,n));a=1
  for i in range(o):
    q=gaussian_filter(rng.standard_normal((n,n)).astype(np.float32),(sy/2**i,sx/2**i),mode='wrap');t+=a*q/q.std();a*=.55
  return t/t.std()
ca=fbm(n,150,26);cb=fbm(n,190,120)
d=1/np.maximum(np.tan(np.radians(np.maximum(el,2.5))),.03); u=(d*np.cos(az+.6)*150); v=(d*np.sin(az+.6)*150)
from scipy.ndimage import map_coordinates as mc
cl=mc(ca,[v,u],order=1,mode='wrap');cc=mc(cb,[v*.7,u*.7],order=1,mode='wrap')
al=np.clip((cl*.55+cc*.75-.35)/2.2,0,1)**1.3*np.clip((el-3.5)/9,0,1)*.62; al=al[...,None]
lit=np.array([.62,.56,.52])*(1+2.2*np.exp(-th/22)[...,None]*np.array([1,.82,.55]))+res*.55
res=res*(1-al)+lit*al
res=np.maximum(res,0); e=np.sqrt(res/(res+1)); e+=rng.uniform(-.5,.5,e.shape)/255
im=Image.fromarray((np.clip(e,0,1)*255+.5).astype(np.uint8)); im.save(A+'sky.jpg',quality=92,subsampling=0); im.resize((2048,H//2)).save('/tmp/s.png')
