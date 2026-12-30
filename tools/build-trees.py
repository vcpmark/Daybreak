# keep every tree light: thin the branches, enlarge fewer leaf cards, pack to a small binary
import json,base64,struct,numpy as np
D=json.load(open('trees.json'));rng=np.random.default_rng(3)
def arr(s,t):return np.frombuffer(base64.b64decode(s),t)
head={};blob=b''
def put(a):
  global blob
  o=len(blob);b=a.tobytes();b+=b'\0'*((4-len(b)%4)%4);blob+=b;return[o,int(a.size)]
CFG={'aspen':(12,1,1.9),'oak':(12,.26,2.0),'ash':(14,.26,2.0),'pine':(18,.34,1.9),'bush':(2.2,.4,1.4),'bush2':(1.7,1,1)}
for k,(H,keep,grow) in CFG.items():
  b,l=D[k]['b'],D[k]['l'];P=arr(b['p'],'f4').reshape(-1,3);N=arr(b['no'],'f4').reshape(-1,3);U=arr(b['u'],'f4').reshape(-1,2);I=arr(b['i'],'u4').reshape(-1,3)
  LP=arr(l['p'],'f4').reshape(-1,3);LU=arr(l['u'],'f4').reshape(-1,2);LI=arr(l['i'],'u4').reshape(-1,3)
  s=H/LP[:,1].max();
  # triangle size filter drops twigs hidden by leaves
  e=np.linalg.norm(np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]),axis=1);T=900 if H>5 else 300
  o=np.argsort(-e)[:T];I=I[np.sort(o)];u,inv=np.unique(I,return_inverse=True);I=inv.reshape(-1,3).astype('u2');P,N,U=P[u],N[u],U[u]
  q=len(LP)//4;sel=np.arange(q) if keep in(0,1) else np.sort(rng.choice(q//2,int(q//2*keep),replace=False))
  if keep not in(0,1): sel=np.concatenate([sel*2,sel*2+1])
  Lp,Lu=[],[]
  for i in sel:
    p=LP[i*4:i*4+4];c=p.mean(0);Lp.append(c+(p-c)*grow);Lu.append(LU[i*4:i*4+4])
  Lp=np.concatenate(Lp);Lu=np.concatenate(Lu);nq=len(sel);base=LI[:2].reshape(-1);Li=(np.arange(nq)[:,None]*4+base[None]).reshape(-1).astype('u2')
  c=np.array([0,Lp[:,1].mean()*.85,0]);Ln=Lp-c;Ln/=np.linalg.norm(Ln,axis=1,keepdims=True)
  r=np.linalg.norm((Lp-c)/np.abs(Lp-c).max(0),axis=1);ao=np.clip(.35+.75*(r/r.max())**1.4,0,1)
  mx=np.abs(np.concatenate([P,Lp])).max()
  q16=lambda a:np.round(a/mx*32767).astype('i2');n8=lambda a:np.round(a*127).astype('i1')
  head[k]={'s':float(mx*s),'h':H,'b':{'p':put(q16(P)),'n':put(n8(N)),'u':put(U.astype('f4')),'i':put(I)},'l':{'p':put(q16(Lp)),'n':put(n8(Ln)),'u':put(np.round(Lu*255).astype('u1')),'a':put((ao*255).astype('u1')),'i':put(Li)}}
  print(k,len(I),nq*2,'w',np.abs(Lp[:,[0,2]]).max()*s)
J=json.dumps(head);J+=' '*((4-(len(J)+4)%4)%4);open('/home/claude/daybreak/assets/trees.bin','wb').write(struct.pack('<I',len(J))+J.encode()+blob);print(len(blob))
