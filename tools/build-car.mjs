import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptSimplifier as S} from 'meshoptimizer';import fs from 'fs';
await S.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc=await io.read('/home/claude/dl/gltf/CarConcept.glb');
// material index name -> group ; "trim" carries a colour per vertex (rgb + roughness)
const mats=doc.getRoot().listMaterials();
const C=(r,g,b,ro)=>[r,g,b,ro];
const MAP={'Mechanical':['trim',C(.05,.05,.055,.45)],'Interior 1':['trim',C(.02,.02,.022,.7)],'Floormat':['trim',C(.01,.01,.01,.9)],'Hardware':['trim',C(.35,.35,.37,.3)],
'Interior 3 Carmine':['trim',C(.32,.02,.015,.5)],'Interior 2':['trim',C(.03,.03,.033,.6)],'Dashboard':['trim',C(.01,.01,.01,.3)],'License':['trim',C(.02,.02,.02,.4)],'Panel Sides':['trim',C(.02,.02,.022,.5)],
'':['trim',C(.012,.012,.013,.55)],'Mirror':['trim',C(.7,.72,.75,.05)],
'Paint 1 Carmine':['paint'],'Paint 2 Carmine':['gloss'],'Glass':['glass'],'Signallight':['signal'],'Brakelight':['brake'],'Headlight':['head'],
'Brake':['wtrim',C(.5,.03,.02,.4)],'Disc':['wtrim',C(.45,.45,.47,.3)],'Tireside':['wtrim',C(.012,.012,.013,.75)],'Tiretread':['tread'],'Rim2':['rim'],'Rim1':['rimdark']};
const body={},wheel={},wpos={};
function xf(m,x,y,z,w){return [m[0]*x+m[4]*y+m[8]*z+m[12]*w,m[1]*x+m[5]*y+m[9]*z+m[13]*w,m[2]*x+m[6]*y+m[10]*z+m[14]*w]}
function wheelOf(n){while(n){const a=n.getName();if(/^Wheel(Front|Rear)[LR]$/.test(a))return a;n=n.getParentNode()}return null}
const drop=/Emblem|Engine$/;
for(const n of doc.getRoot().listNodes()){const me=n.getMesh();const w=wheelOf(n);if(!me)continue;if(drop.test(n.getName()))continue;
 const M=n.getWorldMatrix();
 for(const p of me.listPrimitives()){const mt=p.getMaterial();const g=MAP[mt.getName()||''];if(!g){console.log('??',mt.getName());continue}
  const P=p.getAttribute('POSITION'),N=p.getAttribute('NORMAL'),U=p.getAttribute('TEXCOORD_0'),V=p.getAttribute('TEXCOORD_1'),I=p.getIndices();
  let tgt=body;if(w){wpos[w]=wpos[w]||{mn:[9,9,9],mx:[-9,-9,-9]};tgt=w=='WheelRearL'?wheel:null}
  const q=[],pos=[],nor=[],uv=[],uv2=[];
  const det=M[0]*(M[5]*M[10]-M[6]*M[9])-M[4]*(M[1]*M[10]-M[2]*M[9])+M[8]*(M[1]*M[6]-M[2]*M[5]);
  for(let i=0;i<P.getCount();i++){const a=xf(M,...P.getElement(i,q),1);pos.push(...a);if(w)for(let k=0;k<3;k++){wpos[w].mn[k]=Math.min(wpos[w].mn[k],a[k]);wpos[w].mx[k]=Math.max(wpos[w].mx[k],a[k])}
   let b=xf(M,...N.getElement(i,q),0);const l=Math.hypot(...b);nor.push(b[0]/l,b[1]/l,b[2]/l);
   if(U){U.getElement(i,q);uv.push(q[0],q[1])}else uv.push(0,0); if(V){V.getElement(i,q);uv2.push(q[0],q[1])}else uv2.push(.5,.5)}
  if(!tgt)continue;
  let idx=I?Array.from(I.getArray()):[...Array(P.getCount()).keys()];if(det<0)for(let i=0;i<idx.length;i+=3)[idx[i],idx[i+1]]=[idx[i+1],idx[i]];
  (tgt[g[0]]=tgt[g[0]]||[]).push({name:n.getName(),pos:new Float32Array(pos),nor,uv,uv2,idx:new Uint32Array(idx),col:g[1]||[1,1,1,1]});
 }}
let mn=[9,9,9],mx=[-9,-9,-9];for(const k in body)for(const p of body[k])for(let i=0;i<p.pos.length;i++){mn[i%3]=Math.min(mn[i%3],p.pos[i]);mx[i%3]=Math.max(mx[i%3],p.pos[i])}
console.log('body',mn,mx);const wc={};for(const w in wpos){const a=wpos[w];wc[w]=a.mn.map((v,i)=>(v+a.mx[i])/2);console.log(w,wc[w],a.mx[2]-a.mn[2],a.mx[1]-a.mn[1],a.mx[0]-a.mn[0])}
// weld by position for simplification quality
function simp(p,ratio,err,sloppy){let t=Math.max(3*8,Math.floor(p.idx.length*ratio/3)*3);
 const at=new Float32Array(p.nor);const r=S.simplifyWithAttributes(p.idx,p.pos,3,at,3,[.5,.5,.5],null,t,err,['LockBorder'].slice(0,0));return r[0]}
function build(groups,lod,center){const out={};for(const k in groups){const P=[],N=[],U=[],V=[],Cc=[],I=[];
 for(const p of groups[k]){let r=1,e=.002;
  const inter=/^Interior/.test(p.name),wip=/Wiper/.test(p.name);
  if(lod==0){if(wip){r=.06;e=.05}else if(inter){r=.35;e=.01}else if(/Rim/.test(p.name)){r=.55;e=.003}else if(/Pad/.test(p.name)){r=.12;e=.03}else {r=.7;e=.0006}}
  else{if(wip||/Pedal|Gasket|HoodUnder|HoodInterior|Handle/.test(p.name)&&!/Steer/.test(p.name))continue;if(inter){r=.06;e=.05}else if(/Rim/.test(p.name)){r=.12;e=.03}else if(/Pad/.test(p.name))r=.03,e=.1;else{r=.14;e=.006}}
  const id=simp(p,r,e);const map=new Map();for(const i of id){let m=map.get(i);if(m===undefined){m=P.length/3;map.set(i,m);
   P.push(p.pos[3*i]-center[0],p.pos[3*i+1]-center[1],p.pos[3*i+2]-center[2]);N.push(p.nor[3*i],p.nor[3*i+1],p.nor[3*i+2]);U.push(p.uv[2*i],p.uv[2*i+1]);V.push(p.uv2[2*i],p.uv2[2*i+1]);Cc.push(...p.col)}I.push(m)}}
 out[k]={P,N,U,V,C:Cc,I}}return out}
const chunks=[];let off=0;const head={parts:{},wheels:wc,min:mn,max:mx};
function put(ta){const b=Buffer.from(ta.buffer,ta.byteOffset,ta.byteLength);const pad=(4-b.length%4)%4;const o=off;chunks.push(b,Buffer.alloc(pad));off+=b.length+pad;return [o,ta.length]}
const f16=v=>{let mn=1e9,mx=-1e9;for(const x of v){mn=Math.min(mn,x);mx=Math.max(mx,x)}return[mn,mx]};
function add(name,gr){let T=0;for(const k in gr){const g=gr[k];if(!g.I.length)continue;const s=3.2;
 const h={s};h.p=put(Int16Array.from(g.P,x=>Math.round(x/s*32767)));h.n=put(Int8Array.from(g.N,x=>Math.round(x*127)));
 if(['tread','paint'].includes(k)||0){h.u=put(Float32Array.from(g.U))}
 h.v=put(Uint16Array.from(g.V,x=>Math.round(Math.max(0,Math.min(1,x))*65535)));
 if(k=='trim'||k=='wtrim')h.c=put(Uint8Array.from(g.C,x=>Math.round(Math.sqrt(x)*255)));
 const nv=g.P.length/3;h.i=put(nv<65536?Uint16Array.from(g.I):Uint32Array.from(g.I));h.w=nv<65536?2:4;T+=g.I.length/3;(head.parts[name]=head.parts[name]||{})[k]=h}
 console.log(name,'tris',T)}
add('body0',build(body,0,[0,0,0]));add('wheel0',build(wheel,0,wc.WheelRearL));add('body1',build(body,1,[0,0,0]));add('wheel1',build(wheel,1,wc.WheelRearL));
let J=JSON.stringify(head);J+=' '.repeat((4-(J.length+4)%4)%4);const L=Buffer.alloc(4);L.writeUInt32LE(J.length);
fs.writeFileSync('/home/claude/daybreak/assets/car.bin',Buffer.concat([L,Buffer.from(J),...chunks]));console.log('bytes',off);
fs.writeFileSync('/home/claude/dl/work/ao.png',doc.getRoot().listTextures()[2].getImage());
fs.writeFileSync('/home/claude/dl/work/tread.png',doc.getRoot().listTextures()[13].getImage());
