// Roses. Every petal is a profile curve (out of the heart, up, then rolled back at the lip) wrapped round the flower's axis,
// so petals hug each other like a real garden rose. Each ring carries a closed (bud) shape and an open shape as morph 0.
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {PI,TAU,clamp,lerp,smooth,fbm,texFromFn,normalFromFn,rim} from './kit.js';

// shape: r0 base radius, L length, a base lean, b mid lean, c lip lean (radians from vertical), w half-width, roll edge roll, ruf ruffle
function petalPoint(S,u,v,seed,out){
 const au=Math.abs(u),L=S.L*(1-.06*Math.pow(au,2.6)*v)*(1-.035*Math.exp(-u*u*22)*Math.pow(v,5));
 let rho=S.r0,y=0;const N=10,vv=v;for(let i=0;i<N;i++){const s=(i+.5)/N*vv,ph=S.a*Math.pow(1-s,2.2)+S.b*(1-Math.pow(1-s,2.2))+S.c*Math.pow(smooth((s-.62)/.38),1.5);rho+=L*vv/N*Math.sin(ph);y+=L*vv/N*Math.cos(ph)}
 const ph=S.a*Math.pow(1-v,2.2)+S.b*(1-Math.pow(1-v,2.2))+S.c*Math.pow(smooth((v-.62)/.38),1.5);
 const wid=S.w*lerp(.5,1,smooth(v/.55))*Math.pow(Math.max(0,1-Math.pow(Math.max(0,(v-.56)/.44),3)),.5);
 const roll=S.roll*Math.pow(au,3.2)*Math.pow(v,1.6)*wid+S.ruf*wid*Math.sin(u*5.3+seed*3.1)*Math.sin(v*4+seed)*v*v*.5;
 rho+=roll*Math.cos(ph);y-=roll*Math.sin(ph);
 const th=u*wid/Math.max(.09*S.w+.02,Math.max(rho,S.wrap||0));
 out[0]=Math.sin(th)*rho;out[1]=y;out[2]=Math.cos(th)*rho;return out}

export function petalGeo(ring,su,sv,seed=0){const {A,B}=ring,n=(su+1)*(sv+1),p0=new Float32Array(n*3),p1=new Float32Array(n*3),col=new Float32Array(n*3),uv=new Float32Array(n*2),idx=[],o=[0,0,0];
 for(let j=0;j<=sv;j++)for(let i=0;i<=su;i++){const u=i/su*2-1,v=1-Math.pow(1-j/sv,1.35),k=j*(su+1)+i;p0.set(petalPoint(A,u,v,seed,o),k*3);p1.set(petalPoint(B,u,v,seed,o),k*3);uv.set([u*.5+.5,v],k*2);
  const d=ring.d??0,ao=lerp(lerp(.2,.42,d),1,Math.pow(v,.85)),lip=1+.16*smooth((v-.84)/.16)+.1*Math.pow(Math.abs(u),6)*v,s=ao*lip*lerp(.8,1.04,d);col.set([s,s*lerp(.8,1,v),s*lerp(.86,1,v)],k*3)}
 for(let j=0;j<sv;j++)for(let i=0;i<su;i++){const a=j*(su+1)+i,b=a+su+1;idx.push(a,a+1,b,b,a+1,b+1)}
 const g=new THREE.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new THREE.BufferAttribute(p0,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.computeVertexNormals();
 const t=new THREE.BufferGeometry();t.setIndex(g.index);t.setAttribute('position',new THREE.BufferAttribute(p1,3));t.computeVertexNormals();
 g.morphAttributes.position=[t.attributes.position];g.morphAttributes.normal=[t.attributes.normal];return g}

// whole ring (or rose) merged into one geometry, morph preserved
export function ringGeo(ring,ri,su,sv,jit=1){const parts=[];for(let i=0;i<ring.n;i++){const s=ri*7.3+i*2.1,g=petalGeo(ring,su,sv,s),a=i/ring.n*TAU+ri*2.39996+Math.sin(s*5.1)*.13*jit,sc=1+Math.sin(s*3.3)*.05*jit,tl=Math.sin(s*2.2)*.05*jit;
  const M=new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationX(tl)).multiply(new THREE.Matrix4().makeScale(sc,sc*(1+Math.sin(s*1.7)*.05*jit),sc)),N=new THREE.Matrix3().getNormalMatrix(M);
  [g.attributes.position,g.morphAttributes.position[0]].forEach(x=>x.applyMatrix4(M));[g.attributes.normal,g.morphAttributes.normal[0]].forEach(x=>x.applyNormalMatrix(N));
  const c=g.attributes.color,k=1+Math.sin(s*4.7)*.06;for(let q=0;q<c.count;q++)c.setXYZ(q,c.getX(q)*k,c.getY(q)*k,c.getZ(q)*k);parts.push(g)}
 return merge(parts)}
function merge(parts){const g=mergeGeometries(parts);g.morphTargetsRelative=false;return g}
export const roseGeo=(rings,su,sv)=>merge(rings.map((R,i)=>ringGeo(R,i,su,sv)));

const P=(r0,L,a,b,c,w,roll=.25,ruf=.12,wrap=0)=>({r0,L,a,b,c,w,roll,ruf,wrap});
// garden rose, about .55 radius when open. A = bud, B = open
export const GARDEN=[
 {n:2,d:0,  A:P(.012,.30,.3,-.10,.0,.15,.05,.0),B:P(.018,.33,.35,-.10,.25,.17,.08,.02)},
 {n:3,d:.2, A:P(.02,.31,.5,-.14,.0,.18,.05,.0),B:P(.035,.36,.62,-.04,.5,.21,.14,.05)},
 {n:3,d:.42,A:P(.03,.33,.7,-.18,.0,.22,.05,.0),B:P(.05,.39,.92,.03,.75,.26,.2,.08)},
 {n:4,d:.62,A:P(.035,.35,.85,-.22,.02,.24,.05,.0),B:P(.06,.43,1.12,.2,1.0,.3,.26,.1)},
 {n:5,d:.82,A:P(.04,.37,.95,-.24,.04,.26,.05,.0),B:P(.07,.47,1.28,.5,1.15,.33,.3,.12)},
 {n:6,d:1,  A:P(.045,.38,1.05,-.25,.08,.28,.05,.0),B:P(.075,.5,1.42,.92,1.2,.36,.32,.12)}];
// hero rose the cat sits in: hollow heart, deep cup, five generous layers (world units)
export const HERO=[
 {n:7,d:.42,A:P(.30,.95,.8,-.42,.1,.5,.05,0,.3),B:P(.5,.6,.95,.0,.95,.5,.2,.1,.5)},
 {n:8,d:.6,A:P(.31,1.0,.9,-.42,.1,.52,.05,0,.3),B:P(.52,.76,1.15,.2,1.15,.54,.26,.12,.5)},
 {n:9,d:.76,A:P(.32,1.04,1.0,-.42,.1,.54,.05,0,.3),B:P(.54,.92,1.3,.48,1.25,.57,.3,.13,.5)},
 {n:10,d:.9,A:P(.33,1.08,1.1,-.42,.1,.56,.05,0,.3),B:P(.56,1.06,1.42,.85,1.25,.6,.32,.14,.5)},
 {n:11,d:1,A:P(.34,1.1,1.2,-.42,.12,.58,.05,0,.3),B:P(.58,1.16,1.55,1.2,1.05,.62,.32,.15,.5)}];
// intro rose: tight pointed bud -> full bloom; the last three rings are the huge petals that fill the screen
export const INTRO=[
 {n:2,d:0,  A:P(.008,.34,.3,-.08,.05,.13,.04,.0),B:P(.02,.34,.35,-.1,.3,.17,.1,.03)},
 {n:3,d:.12,A:P(.018,.36,.55,-.13,.06,.18,.05,.0),B:P(.04,.38,.65,-.02,.55,.22,.16,.05)},
 {n:3,d:.28,A:P(.028,.38,.8,-.17,.08,.23,.06,.0),B:P(.06,.42,.95,.08,.8,.28,.2,.08)},
 {n:4,d:.45,A:P(.036,.40,.98,-.2,.12,.27,.08,.02),B:P(.075,.47,1.15,.26,1.0,.33,.26,.1)},
 {n:5,d:.62,A:P(.042,.42,1.12,-.2,.22,.3,.1,.03),B:P(.09,.52,1.3,.55,1.1,.38,.3,.12)},
 {n:5,d:.8, A:P(.048,.43,1.25,-.17,.5,.33,.16,.05),B:P(.1,.57,1.42,.92,1.05,.44,.32,.12)},
 {n:7,d:.86,A:P(.05,.4,1.3,-.1,.4,.3,.1,.03),B:P(.12,.95,1.5,1.12,.8,.62,.26,.1)},
 {n:8,d:.94,A:P(.05,.4,1.3,-.1,.4,.3,.1,.03),B:P(.14,1.4,1.55,1.28,.6,.86,.22,.09)},
 {n:9,d:1,  A:P(.05,.4,1.3,-.1,.4,.3,.1,.03),B:P(.16,2.0,1.58,1.42,.4,1.15,.18,.08)}];

// ---- petal surface: fine branching veins, soft mottling, paler lip. Neutral so one texture tints to any rose colour ----
let T=null;export function petalTextures(){if(T)return T;
 const fan=(u,v)=>(u-.5)/(.34+.66*v)+.5;
 const h=(u,v)=>{const w=fan(u,v),r=Math.pow(Math.abs(Math.sin((w-.5)*PI*11+(fbm(u*3,v*3,3,3)-.5)*4.2)),14);return r*.16*Math.pow(v,.4)+fbm(u*10,v*6,10,4)*.5};
 T={map:texFromFn(256,(u,v)=>{const m=.86+.16*(fbm(u*4,v*4,4,4)-.5)-.06*h(u,v),lip=.1*smooth((v-.8)/.2);return[m+lip*.6,m*.965+lip,m*.97+lip]}),normal:normalFromFn(256,h,2.2)};
 T.map.wrapS=T.map.wrapT=T.normal.wrapS=T.normal.wrapT=THREE.ClampToEdgeWrapping;return T}
// velvet shading: light bleeding through thin lips, deeper inner face, soft rim
export function petalMaterial(color,{physical=true,key='',fade=false,rimCol=0xffc4d2,n=.45}={}){const {map,normal}=petalTextures(),o={color,map,normalMap:normal,normalScale:new THREE.Vector2(n,n),vertexColors:true,roughness:.62,side:THREE.DoubleSide,envMapIntensity:.7};
 const m=physical?new THREE.MeshPhysicalMaterial(Object.assign(o,{sheen:.55,sheenColor:new THREE.Color(color).lerp(new THREE.Color(0xff9ab0),.5),sheenRoughness:.45})):new THREE.MeshStandardMaterial(o);
 return rim(m,rimCol,2.4,.26,{key:'petal'+(physical?1:0)+key,color:'if(!gl_FrontFacing)diffuseColor.rgb*=vec3(1.05,.98,1.);',
  light:'float ed=max(smoothstep(.6,1.,vMapUv.y),smoothstep(.36,.5,abs(vMapUv.x-.5)));outgoingLight+=diffuseColor.rgb*vec3(1.,.5,.52)*ed*(.12+.5*pow(1.-nv,1.4));'})}
