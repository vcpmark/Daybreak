import numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter as gf, map_coordinates
from scipy.spatial import cKDTree
A='/home/claude/daybreak/assets/';rng=np.random.default_rng(5)
def nrm(h,k,flat=False):
  dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k
  n=np.dstack([-dx,dy,np.ones_like(h)]);return n/np.linalg.norm(n,axis=-1,keepdims=True)
def noise(n,s,m='wrap'):
  q=gf(rng.standard_normal((n,n)).astype(np.float32),s,mode=m);return q/q.std()
# ---- asphalt: packed stones in tar, 1024px = 3 m
n=1024;P=rng.uniform(0,n,(26000,2));P3=np.concatenate([P+[a*n,b*n] for a in(-1,0,1) for b in(-1,0,1)]);ids=np.tile(np.arange(len(P)),9)
k=((P3>-40)&(P3<n+40)).all(1);t=cKDTree(P3[k]);gy,gx=np.mgrid[0:n,0:n];d,i=t.query(np.dstack([gy,gx]).reshape(-1,2),k=2)
d=d.reshape(n,n,2);i=ids[k][i.reshape(n,n,2)[...,0]]
edge=np.clip((d[...,1]-d[...,0])/3.2,0,1);sz=rng.uniform(0,1,len(P));hgt=(edge**.6)*(.35+.65*sz[i])+.12*noise(n,1)*.3
tone=rng.normal(0,1,len(P));warm=rng.normal(0,1,len(P));bright=(rng.uniform(0,1,len(P))>.93)
stone=.105+.028*tone[i]+.09*bright[i];col=stone*(.42+.58*edge)+.006*noise(n,40)+.007*noise(n,1)
col=np.clip(col,.015,.5);rgb=np.dstack([col*(1+.05*warm[i]),col*1.0,col*(.98-.05*warm[i])])
nn=nrm(hgt,1.5);ro=np.clip(.80-.16*edge*sz[i]+.03*noise(n,30),0,1)
Image.fromarray((np.clip(rgb,0,1)**(1/2.2)*255).astype(np.uint8)).save(A+'asphalt.webp',quality=86)
# normal xy + roughness in blue
Image.fromarray((np.clip(np.dstack([nn[...,0]*.5+.5,nn[...,1]*.5+.5,ro]),0,1)*255).astype(np.uint8)).save(A+'asphalt_nr.webp',quality=90)
# ---- road wear map: across 512 = full road, along 2048 = 60 m.  R tone (.5 = none)  G damp  B cracks/seams (inverted height)
w,L=512,2048;SS=1
def an(sx,sy):
  q=gf(rng.standard_normal((L,w)).astype(np.float32),(sy,sx),mode=('wrap','nearest'));return q/q.std()
tone=.5+.030*an(26,120)+.022*an(8,260)+.02*an(4,30)
x=np.linspace(0,1,w)[None]
for c in(.17,.36,.64,.83): tone=tone-.05*np.exp(-((x-c)/.045)**2)*(1+.25*an(10,80))
for c in(.265,.735): tone-=.03*np.exp(-((x-c)/.03)**2)
im=Image.new('L',(w,L),0);dr=ImageDraw.Draw(im)
def wander(p,ang,steps,st,wd,br):
  for _ in range(steps):
    ang+=rng.normal(0,.35);q=(p[0]+np.cos(ang)*st,p[1]+np.sin(ang)*st)
    for o in(-L,0,L): dr.line([(p[0],p[1]+o),(q[0],q[1]+o)],fill=int(255),width=wd)
    p=q
    if br and rng.random()<.07: wander(p,ang+rng.choice([-1,1])*.9,int(steps*.4),st,max(1,wd-1),0)
for _ in range(7): wander((rng.uniform(40,w-40),rng.uniform(0,L)),rng.choice([1.57,-1.57]),rng.integers(30,90),6,1,1)
tar=Image.new('L',(w,L),0);dt=ImageDraw.Draw(tar)
def tw(p,ang,steps,st,wd):
  for _ in range(steps):
    ang=ang*.92+.08*np.pi/2+rng.normal(0,.16);q=(p[0]+np.cos(ang)*st,p[1]+np.sin(ang)*st)
    for o in(-L,0,L): dt.line([(p[0],p[1]+o),(q[0],q[1]+o)],fill=255,width=wd)
    p=q
for _ in range(6): tw((rng.uniform(40,w-40),rng.uniform(0,L)),1.57,rng.integers(20,70),9,4)
for y0 in(300,1290): 
  pts=[(xx,y0+3*np.sin(xx/40)) for xx in range(0,w+8,8)];dt.line(pts,fill=230,width=3)
cr=gf(np.asarray(im,np.float32)/255,.55);tr=gf(np.asarray(tar,np.float32)/255,.8)
pat=np.zeros((L,w),np.float32)
for (x0,y0,ww,hh,v) in[(20,560,190,330,-.06),(300,1500,150,210,.035),(290,60,100,120,-.04)]: pat[y0:y0+hh,x0:x0+ww]=v
pat=gf(pat,1.2);tone=tone+pat-.30*cr-.24*tr
sk=np.zeros((L,w),np.float32);yy=np.arange(L)[:,None]
for(c,y0,l,b)in[(.33,200,700,.03),(.45,200,700,.03),(.6,1150,520,-.05),(.71,1150,520,-.05)]:
  t=(yy-y0)/l;m=np.clip(t*6,0,1)*np.clip((1-t)*3,0,1)*((t>0)&(t<1));sk+=m*np.exp(-((x-c-b*t*t)/.013)**4)*(.8+.2*an(2,6))
tone-=.15*sk
damp=np.clip(.42+.30*an(38,150)+.12*an(12,30),0,1);damp=np.clip(damp+.25*tr+.12*sk,0,1)
Image.fromarray((np.clip(np.dstack([tone,damp,1-np.clip(cr*1+tr*.3,0,1)]),0,1)*255).astype(np.uint8)).save(A+'wear.webp',quality=88)
# ---- ground: photo grass + dirt, balanced to even tone so they tile without spotting
E='/home/claude/dl/npm/ez/package/src/app/public/'
def even(p,s,name,sat):
  a=np.asarray(Image.open(p).convert('RGB').resize((s,s),Image.LANCZOS),np.float32)/255;m=np.dstack([gf(a[...,k],s/14,mode='wrap') for k in range(3)]);a=np.clip(a/m*a.mean((0,1)),0,1);g=a.mean(-1,keepdims=True);a=g+(a-g)*sat
  Image.fromarray((np.clip(a,0,1)*255).astype(np.uint8)).save(A+name,quality=80);print(name,a.mean((0,1)))
even('/home/claude/dl/tex/grasslight-big.jpg',1024,'grass.webp',.75);even(E+'dirt_color.jpg',1024,'dirt.webp',1)
# general noise for shaders: 4 scales
N=np.dstack([noise(512,s) for s in(24,9,3)]);Image.fromarray((np.clip(N*.18+.5,0,1)*255).astype(np.uint8)).save(A+'noise.webp',quality=92)
# car AO + tyre tread
Image.open('ao.png').convert('L').resize((1024,1024),Image.LANCZOS).save(A+'car_ao.webp',quality=80);Image.open('tread.png').convert('RGB').resize((256,256),Image.LANCZOS).save(A+'tread.webp',quality=88)
# leaves: bleed colour outwards, 512
for k in['aspen','oak','ash','pine']:
  p=Image.open('../npm/ez/package/src/lib/assets/leaves/%s_color.png'%k).convert('RGBA').resize((512,512),Image.LANCZOS);a=np.asarray(p,np.float32)/255;al=a[...,3:];c=a[...,:3]*al;acc=c.copy();ww=al.copy()
  for s in(2,6,20,80): 
    acc+=np.dstack([gf(c[...,j],s) for j in range(3)])*.02;ww+=gf(al[...,0],s)[...,None]*.02
  Image.fromarray((np.clip(np.dstack([acc/np.maximum(ww,1e-5),al]),0,1)*255).astype(np.uint8)).save(A+'leaf_%s.webp'%k,quality=82,exact=True)
B='../npm/ez/package/src/lib/assets/bark/';W=Image.new('RGB',(1024,512));W.paste(Image.open(B+'birch_color_1k.jpg').convert('RGB').resize((512,512)),(0,0));W.paste(Image.open(B+'oak_color_1k.jpg').convert('RGB').resize((512,512)),(512,0));W.crop((0,0,512,512)).save(A+'bark_birch.webp',quality=80);W.crop((512,0,1024,512)).save(A+'bark_oak.webp',quality=80)
Z=Image.new('RGB',(1800,900));Z.paste(Image.open(A+'asphalt.webp').crop((0,0,512,512)),(0,0));Z.paste(Image.open(A+'asphalt_nr.webp').crop((0,0,512,512)),(520,0));Z.paste(Image.open(A+'wear.webp').resize((225,900)),(1040,0));Z.paste(Image.open(A+'grass.webp').resize((380,380)),(0,520));Z.paste(Image.open(A+'dirt.webp').resize((380,380)),(400,520));Z.paste(Image.open('/tmp/s.png').resize((500,92)),(1280,0));Z.paste(Image.open(A+'leaf_aspen.webp').convert('RGB'),(1280,120));Z.save('/tmp/a.png')
