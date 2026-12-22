// Original plush-style flying dragon (own design): sculpted meshes from dragon.json. Skinned spine and S-curve neck, hinged jaw,
// wings that fold on the upstroke and fill with air on the downstroke, tail that follows the flight path, heart-puff breath.
import * as THREE from 'three';
import {PI,TAU,clamp,lerp,smooth,env,hx,rim,decode,skinAxis,dynTube,Spring,eyeMaterial} from './kit.js';

// flight path (behind the main cat, ~31 s per lap)
const LAP=31;
function pathAt(s,out){out.set(2.9*Math.sin(s)+.35*Math.sin(3*s),4.0+.65*Math.sin(2*s+.5)+.18*Math.sin(5*s),-7.4+2.7*Math.cos(s));return out}

// ---- fluff: stacked shells grown along the normals. Each shell keeps only the strands long enough to reach it, tapering to soft tips ----
const FUR_V='attribute float aFur;varying vec3 vF;varying float vL;uniform float uT;',
 FUR_F=`varying vec3 vF;varying float vL;
 float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
 float strand(vec3 q,float h){vec3 i=floor(q),f=fract(q)-.5;float r=h31(i),r2=h31(i+17.);f+=(vec3(r,r2,fract(r*7.3))-.5)*.34;float w=.62*pow(max(0.,1.-h/(.5+.5*r)),.62);return 1.-smoothstep(w*.72,w,length(f));}`;
function furMat(h,len,uT,tube,d=1){const m=rim(new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:1,alphaToCoverage:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.ZeroFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor}),0xe6fff0,2.4,.2*h,{key:'fur'+(tube?1:0)+h.toFixed(3)+len+'_'+d,uniforms:{uT},vertPars:FUR_V,pars:FUR_F,
  skin:`{vec3 q=${tube?'vec3(cos(uv.x*6.2832)*1.7,sin(uv.x*6.2832)*1.7,uv.y*18.)':'position*11.5'};vF=q;vL=aFur;vec3 cl=normalize(normal+.5*vec3(sin(q.y*.9+q.z*.6),sin(q.z*.8+q.x*.5),sin(q.x*.9+q.y*.4))+vec3(0.,-.12,-.42)*${h.toFixed(3)}+.07*vec3(sin(uT*3.+q.z),cos(uT*2.6+q.x),0.));transformed+=cl*(${(h*len).toFixed(4)}*aFur);}`,
  color:`{float h=${h.toFixed(3)};if(vL<.06)discard;float s=max(strand(vF*${(3.3*d).toFixed(2)},h),strand(vF*${(4.9*d).toFixed(2)}+5.,h*1.05));if(s<.04)discard;diffuseColor.a=s;diffuseColor.rgb*=mix(${d>1?'.86,1.06':'.6,1.1'},smoothstep(0.,.9,h))*(.93+.14*h31(floor(vF*${(3.3*d).toFixed(2)})))*(1.+.09*sin(vF.x*1.3+sin(vF.z*.9)*2.)*sin(vF.y*1.1+vF.z*.7));}`});return m}

export function createDragon({world,data,onPuff=()=>{}}){
 const MOB=window.__Q==='mobile',SH=MOB?7:18,LEN=.105,uT={value:0},shells=[],furs=Array.from({length:SH},(_,i)=>furMat((i+1)/SH,LEN,uT,false)),
  grow=(mesh,mats=furs)=>mats.forEach(m=>{const s=mesh.isSkinnedMesh?new THREE.SkinnedMesh(mesh.geometry,m):new THREE.Mesh(mesh.geometry,m);if(mesh.isSkinnedMesh)s.bind(mesh.skeleton,mesh.bindMatrix);if(mesh.morphTargetInfluences)s.morphTargetInfluences=mesh.morphTargetInfluences;s.frustumCulled=false;s.receiveShadow=true;mesh.add(s);shells.push(s)});
 const group=new THREE.Group();world.add(group);
 const root=new THREE.Group();group.add(root);root.visible=false;root.scale.setScalar(.95);
 const skin=rim(new THREE.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,roughness:.95,sheen:.3,sheenColor:hx(0xa8ffd0),sheenRoughness:.5}),0xd8ffe4,2.4,.08);
 const wingMat=rim(new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.95,sheen:.8,sheenColor:hx(0xf0e4ff),sheenRoughness:.5,side:THREE.DoubleSide}),0xe8d8ff,1.9,.12,{key:'wing',light:'outgoingLight+=diffuseColor.rgb*.1;'});
 const purple=rim(new THREE.MeshPhysicalMaterial({color:0x8d58d6,roughness:.6,sheen:.6,sheenColor:hx(0xe2d0ff)}),0xe8d8ff,2.2,.32);
 const lidM=rim(new THREE.MeshPhysicalMaterial({color:0x3db06c,roughness:.66}),0xd8ffe4,2.4,.32);
 const add=(m,p,x=0,y=0,z=0)=>{m.position.set(x,y,z);m.castShadow=true;p.add(m);return m};
 // ---- body: hips, chest, neck base, neck mid ----
 const bodyG=new THREE.Group();root.add(bodyG);
 const JP=[[0,0,-.35],[0,.02,.06],[0,.12,.5],[0,.38,.86]],bg=skinAxis(decode(data.body),'z',JP.map(j=>j[2]),.17),body=new THREE.SkinnedMesh(bg,skin);
 const bones=JP.map((j,i)=>{const b=new THREE.Bone(),q=i?JP[i-1]:[0,0,0];b.position.set(j[0]-q[0],j[1]-q[1],j[2]-q[2]);return b});for(let i=1;i<4;i++)bones[i-1].add(bones[i]);
 body.add(bones[0]);body.updateMatrixWorld(true);body.bind(new THREE.Skeleton(bones));body.frustumCulled=false;body.castShadow=true;bodyG.add(body);grow(body);
 const [hips,chest,neckA,neckB]=bones;
 // ---- head ----
 const headG=new THREE.Group();headG.position.set(0,.56-.38,1.2-.86);neckB.add(headG);
 const head=add(new THREE.Mesh(decode(data.head),skin),headG);
 const jawG=new THREE.Group();jawG.position.set(0,-.075,.06);headG.add(jawG);const jaw=add(new THREE.Mesh(decode(data.jaw),skin),jawG,0,.075,-.06);grow(head);grow(jaw,furs.filter((m,i)=>i%2));
 const eyeM=eyeMaterial({top:0x7a3a08,mid:0xf2a21c,low:0xfff07a,iris:1.12}),eu=eyeM.userData.u,lids=[];
 [-1,1].forEach(s=>{const k=new THREE.Group();k.position.set(s*.176,.128,.226);k.rotation.y=s*.42;headG.add(k);k.add(new THREE.Mesh(new THREE.SphereGeometry(.082,28,20),eyeM));
  const lid=new THREE.Mesh(new THREE.SphereGeometry(.0875,28,12,0,TAU,0,PI/2),lidM);k.add(lid);lids.push({lid,s})});
 // ---- wings ----
 const wI=decode(data.wing_inner),wO=decode(data.wing_outer);
 const wings=[-1,1].map(s=>{const r=new THREE.Group();r.position.set(s*.2,.33,.1);r.scale.set(s*1.55,1.55,1.55);chest.add(r);r.position.sub(new THREE.Vector3(...JP[1]));
  const inner=new THREE.Group();r.add(inner);const mi=add(new THREE.Mesh(wI,wingMat),inner),outer=new THREE.Group();outer.position.set(.5,0,.04);inner.add(outer);const mo=add(new THREE.Mesh(wO,wingMat),outer);return {inner,outer,mi,mo}});
 // ---- Christmas scarf, streaming behind it as it flies ----
 const sR=hx(0xcf1226),sGr=hx(0x128a48),sC=hx(0xfff2e2),stripe=u=>{const k=((u%1)+1)%1;return k<.42?sR:k<.5?sC:k<.92?sGr:sC},woolM=rim(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9}),0xffe0d8,2.6,.2);
 const wrap=(()=>{const g=new THREE.TorusGeometry(.245,.072,14,72),p=g.attributes.position,uv=g.attributes.uv,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const u=uv.getX(i),k=1+.03*Math.sin(u*TAU*4+uv.getY(i)*TAU);p.setXYZ(i,p.getX(i)*k,p.getY(i)*k,p.getZ(i)*1.25);const q=stripe(u*7);c.set([q.r,q.g,q.b],i*3)}g.setAttribute('color',new THREE.BufferAttribute(c,3));g.computeVertexNormals();return g})();
 const scarfW=new THREE.Mesh(wrap,woolM);scarfW.position.set(0,.17,.23);scarfW.rotation.x=-.69;neckA.add(scarfW);
 const sEnds=[0,1].map(i=>{const m=dynTube(16,8,woolM,u=>u>.93?sC:stripe(u*2.4+i*.4));root.add(m);return m}),sP=Array.from({length:17},()=>new THREE.Vector3()),sA=new THREE.Vector3();
 // short plush nap on the wings and tail tip
 const nap=Array.from({length:MOB?3:7},(_,i)=>furMat((i+1)/(MOB?3:7),.042,uT,false,2.1)),even=g=>{g.setAttribute('aFur',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1),1));return g};even(wI);even(wO);wings.forEach(w=>{grow(w.mi,nap);grow(w.mo,nap)});
 // ---- tail: smooth tube rebuilt each frame + spikes + leaf tip ----
 const SEG=48,RAD=16,TL=1.6,n=(SEG+1)*(RAD+1),pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),idx=[];
 for(let i=0;i<SEG;i++)for(let j=0;j<RAD;j++){const a=i*(RAD+1)+j,b=a+RAD+1;idx.push(a,a+1,b,b,a+1,b+1)}
 const cG=hx(0x4fc47f),cD=hx(0x34a466),cB=hx(0xfff1cf),cc=new THREE.Color();
 for(let i=0;i<=SEG;i++)for(let j=0;j<=RAD;j++){const top=Math.cos(j/RAD*TAU),u=i/SEG;cc.copy(cG).lerp(cD,clamp(top)*.55);if(top<-.35)cc.lerp(cB,smooth((-top-.35)/.3)*(1-u*.5));if(u>.9)cc.lerp(hx(0x8d58d6),smooth((u-.9)/.1));col.set([cc.r,cc.g,cc.b],(i*(RAD+1)+j)*3)}
 const tg=new THREE.BufferGeometry();tg.setIndex(idx);tg.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));tg.setAttribute('normal',new THREE.BufferAttribute(nor,3).setUsage(THREE.DynamicDrawUsage));tg.setAttribute('color',new THREE.BufferAttribute(col,3));
 {const uv=new Float32Array(n*2),fu=new Float32Array(n);for(let i=0;i<=SEG;i++)for(let j=0;j<=RAD;j++){const k=i*(RAD+1)+j;uv.set([j/RAD,i/SEG],k*2);fu[k]=.95-.45*i/SEG}tg.setAttribute('uv',new THREE.BufferAttribute(uv,2));tg.setAttribute('aFur',new THREE.BufferAttribute(fu,1))}
 const tail=new THREE.Mesh(tg,skin);tail.frustumCulled=false;tail.castShadow=true;root.add(tail);grow(tail,Array.from({length:SH},(_,i)=>furMat((i+1)/SH,LEN,uT,true)));
 const leaf=add(new THREE.Mesh(decode(data.leaf),purple),root);leaf.scale.setScalar(.85);even(leaf.geometry);grow(leaf,nap);
 const NS=7,sg=new THREE.ConeGeometry(.055,.16,10,5);{const p=sg.attributes.position;for(let i=0;i<p.count;i++){const k=(p.getY(i)+.08)/.16;p.setXYZ(i,p.getX(i)*.6,p.getY(i)+.05,p.getZ(i)*1.25-.075*k*k)}sg.computeVertexNormals()}
 const spikes=new THREE.InstancedMesh(sg,purple,NS);spikes.frustumCulled=false;root.add(spikes);
 const tp=Array.from({length:SEG+1},()=>new THREE.Vector3()),V=()=>new THREE.Vector3(),tT=V(),tN=V(),tB=V(),tD=V(),UP=new THREE.Vector3(0,1,0),nM=new THREE.Matrix4(),nQ=new THREE.Quaternion(),nS=V(),BM=new THREE.Matrix4();
 const tailR=u=>.158*Math.pow(1-u,.8)+.026;
 // ---- tap proxy ----
 const prox=new THREE.Mesh(new THREE.SphereGeometry(1.0,10,8),new THREE.MeshBasicMaterial());prox.visible=false;prox.position.set(0,.2,.3);root.add(prox);

 const P=V(),P2=V(),P0=V(),fwd=V(),right=V(),up=V(),acc=V(),Minv=new THREE.Matrix4(),q=new THREE.Quaternion(),wB=V(),off=V(),tmp=V(),START=new THREE.Vector3(-7,10,-18),puffP=V(),puffD=V();
 let lastBlink=0,init=false,tapAt=-9,puffed=-9;const rootQ=new THREE.Quaternion(),tgtQ=new THREE.Quaternion(),smP=V(),look=V(),jawS=new Spring(0,170,13),nod=new Spring(0,60,8);
 function frameAt(s,roll,o){pathAt(s,o);pathAt(s+.004,P2);fwd.subVectors(P2,o).normalize();pathAt(s-.004,P0);acc.copy(P2).add(P0).addScaledVector(o,-2);right.crossVectors(UP,fwd).normalize();up.crossVectors(fwd,right);
  q.setFromAxisAngle(fwd,clamp(-acc.dot(right)*4200,-.7,.7)+roll);right.applyQuaternion(q);up.applyQuaternion(q)}

 function update(t,dt,T){
  if(T<.5){root.visible=false;init=false;return}root.visible=true;
  const s=t/LAP*TAU,tk=t-tapAt,ph=t%26,ease=k=>k*k*k*(k*(k*6-15)+10),roll=(ph<3.4?ease(ph/3.4)*TAU:0)+(tk<1.5?ease(tk/1.5)*TAU:0);
  frameAt(s,roll,P);const sw=smooth((T-.5)/2.6);if(sw<1)P.lerpVectors(START,P,sw);
  // flap: quick downstroke, slower recovery; alternates bursts and glides
  const glide=smooth(.5+.62*Math.sin(t*.42)),f0=t*2.7-Math.sin(t*.42)*1.6,f=f0+.42*Math.sin(f0),amp=lerp(.68,.13,glide),vel=Math.cos(f)*(1+.42*Math.cos(f0));   // vel<0 = pushing down
  P.addScaledVector(up,-.1*Math.sin(f-.5)*(1-glide*.7)+.06*Math.sin(t*1.6));
  BM.makeBasis(right,up,fwd);tgtQ.setFromRotationMatrix(BM);rootQ.slerp(tgtQ,init?1-Math.exp(-dt*(tk<1.6||ph<3.5?14:3.6)):1);root.quaternion.copy(rootQ);
  if(!init)smP.copy(P);smP.lerp(P,init?1-Math.exp(-dt*8):1);root.position.copy(smP);init=true;root.updateMatrixWorld();
  uT.value=t;
  // spine wave: chest lifts on the downstroke, hips and neck answer late
  hips.rotation.set(.07*Math.sin(f-1.3)*(1-glide*.6)+.03*Math.sin(t*.8),.05*Math.sin(t*.7),0);chest.rotation.set(-.1*Math.sin(f-.5)*(1-glide*.6),.04*Math.sin(t*.7-.5),.03*Math.sin(t*.9));
  pathAt(s+.1,look);root.worldToLocal(look.applyMatrix4(group.matrixWorld));const yawL=clamp(Math.atan2(look.x,look.z),-.6,.6),glance=env(t%11,4,7,.8,.8)*.55;
  // heart puff: breathes in, neck draws back, jaw drops
  const cyc=t%13,puff=tk<1.9?tk-.5:cyc-9.2,inh=env(puff,-.7,.05,.5,.2),ex=env(puff,0,.9,.12,.4);
  nod.to(-.3*inh+.26*ex,dt);jawS.to(ex*.52+inh*.08+.03*Math.max(0,Math.sin(t*.8)),dt);
  neckA.rotation.set(nod.x*.6+.05*Math.sin(f-1.6)*(1-glide),yawL*.42+glance*.4+.05*Math.sin(t*.5),0);neckB.rotation.set(nod.x*.5+.07*Math.sin(t*1.1),yawL*.4+glance*.5,-.08*yawL);
  headG.rotation.set(.12-nod.x*.35+.06*Math.sin(t*1.3+1)+.04*Math.sin(f-2.2)*(1-glide),yawL*.2+glance*.4+.08*Math.sin(t*.45),.1*Math.sin(t*.6)+glance*.2);jawG.rotation.x=Math.max(0,jawS.x);
  if(ex>.5&&t-puffed>1.5){puffed=t;headG.localToWorld(puffP.set(0,-.08,.8));headG.localToWorld(puffD.set(0,-.1,1.8)).sub(puffP).normalize();onPuff(puffP,puffD)}
  head.morphTargetInfluences[0]=.8+.2*Math.sin(t*.8);
  if(t-lastBlink>3.2+Math.sin(lastBlink*3)*1.2)lastBlink=t;const bl=t-lastBlink<.18?Math.sin((t-lastBlink)/.18*PI):0;lids.forEach(({lid,s})=>lid.rotation.set(lerp(-.98,1.45,Math.max(bl,inh*.55,ex*.7)),0,s*.12));
  eu.uLook.value.set(yawL*.3+glance*.35,.05*Math.sin(t*.6));
  // wings: inner arm leads, hand lags and folds in on the way up, membrane fills on the way down
  const ff=f-1.05,load=clamp(-vel*.62*(1-glide)+.3,-.35,1.1);
  wings.forEach(w=>{w.inner.rotation.set(.07*Math.cos(f)*(1-glide),.14*Math.sin(f+.7)*(1-glide*.7),.2+amp*Math.sin(f));w.outer.rotation.set(0,-.16*Math.max(0,vel)*(1-glide)+.05*Math.sin(ff),.05+amp*.8*Math.sin(ff)-.38*Math.max(0,vel)*(1-glide)+glide*.05*Math.sin(t*3.1));w.mi.morphTargetInfluences[0]=load;w.mo.morphTargetInfluences[0]=load+.12*Math.sin(t*5)*(1-glide)});
  // scarf ends ripple back in the slipstream
  Minv.copy(root.matrixWorld).invert();sEnds.forEach((m,e)=>{sA.set((e?1:-1)*.07,.36,.12);neckA.updateWorldMatrix(true,false);neckA.localToWorld(sA).applyMatrix4(Minv);for(let i=0;i<=16;i++){const u=i/16,L=.85-e*.18;sP[i].set(sA.x+(e?.16:-.12)*u+Math.sin(t*6.5-u*6+e*1.7)*.1*u,sA.y+.1*Math.sin(u*2.6)+Math.sin(t*7.4-u*7+e)*.085*u,sA.z-L*u)}m.update(sP,u=>.05+.03*u,.28)});
  // tail follows the flight path history with a travelling wave
  Minv.copy(root.matrixWorld).invert();tmp.set(0,.02,-.72);wB.copy(tmp).applyMatrix4(root.matrixWorld);off.subVectors(wB,P);const seg=TL/SEG;
  for(let i=0;i<=SEG;i++){const u=i/SEG,pt=tp[i];tmp.set(0,.02-.02*i*seg,-.72-i*seg);pathAt(s-i*.0067,P2).add(off).applyMatrix4(Minv);pt.copy(tmp).lerp(P2,smooth(u*2.2)*.85*sw*sw*(tk<1.6?.3:1));
   pt.x+=Math.sin(t*1.9-u*4.4)*.18*u*u;pt.y+=Math.sin(f-1.7-u*3.6)*.14*u*u*(1-glide*.5)+.2*u*u*u}
  let k=0;tN.set(0,1,0);let si=0;
  for(let i=0;i<=SEG;i++){const pt=tp[i];tT.subVectors(tp[Math.min(SEG,i+1)],tp[Math.max(0,i-1)]).normalize();tN.addScaledVector(tT,-tN.dot(tT));if(tN.lengthSq()<1e-6)tN.set(0,1,0);tN.normalize();tB.crossVectors(tT,tN);const r=tailR(i/SEG)*(i===SEG?.2:1);
   for(let j=0;j<=RAD;j++){const a=j/RAD*TAU,ca=Math.cos(a),sa=Math.sin(a);tD.copy(tN).multiplyScalar(ca).addScaledVector(tB,sa);pos[k]=pt.x+tD.x*r;pos[k+1]=pt.y+tD.y*r;pos[k+2]=pt.z+tD.z*r;nor[k]=tD.x;nor[k+1]=tD.y;nor[k+2]=tD.z;k+=3}
   if(i>1&&i%6===3&&si<NS){nS.setScalar(1.05-si*.1);tD.copy(tT).negate();tmp.crossVectors(tN,tD);BM.makeBasis(tmp,tN,tD);nQ.setFromRotationMatrix(BM);tmp.copy(pt).addScaledVector(tN,r*.95);nM.compose(tmp,nQ,nS);spikes.setMatrixAt(si++,nM)}}
  tg.attributes.position.needsUpdate=true;tg.attributes.normal.needsUpdate=true;spikes.instanceMatrix.needsUpdate=true;
  tT.subVectors(tp[SEG],tp[SEG-3]).normalize();leaf.position.copy(tp[SEG]);BM.makeBasis(tB,tN,tT.negate());leaf.quaternion.setFromRotationMatrix(BM);
 }
 return {group,update,root,head:headG,tap(ray,t){if(root.visible&&ray.intersectObject(prox,false).length&&t-tapAt>1.8){tapAt=t;return true}return false}}}
