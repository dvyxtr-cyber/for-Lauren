// Original plush-style flying dragon (own design): sculpted SDF meshes from dragon.json + JS rig.
import * as THREE from 'three';

const PI=Math.PI,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,smooth=t=>{t=clamp(t);return t*t*(3-2*t)};

function rim(mat,col,pow,str){mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
 `{float fr=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),${pow.toFixed(2)});outgoingLight+=mix(diffuseColor.rgb,vec3(${col.r.toFixed(3)},${col.g.toFixed(3)},${col.b.toFixed(3)}),.5)*fr*${str.toFixed(2)};}
 #include <opaque_fragment>`)};mat.customProgramCacheKey=()=>'drim'+pow+str+col.getHex();return mat}

function decode(d){const b=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;const mn=d.bb[0],mx=d.bb[1],sc=[0,1,2].map(i=>(mx[i]-mn[i])/65535);
 const de=s=>{const q=new Uint16Array(b(s)),f=new Float32Array(q.length);for(let i=0;i<q.length;i++)f[i]=mn[i%3]+q[i]*sc[i%3];return f};
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(de(d.pos),3));
 g.setIndex(new THREE.BufferAttribute(d.i32?new Uint32Array(b(d.idx)):new Uint16Array(b(d.idx)),1));
 const c8=new Uint8Array(b(d.col)),cf=new Float32Array(c8.length);for(let i=0;i<c8.length;i++)cf[i]=Math.pow(c8[i]/255,2.2);g.setAttribute('color',new THREE.BufferAttribute(cf,3));
 g.computeVertexNormals();
 if(d.morph.length){g.morphAttributes.position=[];g.morphAttributes.normal=[];d.morph.forEach(m=>{const t=new THREE.BufferGeometry();t.setIndex(g.index);t.setAttribute('position',new THREE.BufferAttribute(de(m),3));t.computeVertexNormals();g.morphAttributes.position.push(t.attributes.position);g.morphAttributes.normal.push(t.attributes.normal)})}
 return g}

// flight path (behind the main cat, ~31 s per lap)
const LAP=31;
function pathAt(s,out){out.set(2.9*Math.sin(s)+.35*Math.sin(3*s),4.0+.65*Math.sin(2*s+.5)+.18*Math.sin(5*s),-7.4+2.7*Math.cos(s));return out}

export function createDragon({world,data}){
 const group=new THREE.Group();world.add(group);
 const root=new THREE.Group();group.add(root);root.visible=false;
 const bodyG=new THREE.Group();root.add(bodyG);

 const plush=rim(new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.72,sheen:1,sheenColor:new THREE.Color(0xd6ffe2),sheenRoughness:.5}),new THREE.Color(0xe8fff0),2.4,.32);
 const wingMat=rim(new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.6,sheen:.6,sheenColor:new THREE.Color(0xe6d6ff),sheenRoughness:.5,side:THREE.DoubleSide,emissive:new THREE.Color(0x2a1446),emissiveIntensity:.35}),new THREE.Color(0xe8d8ff),1.8,.45);
 const eyeM=new THREE.MeshPhysicalMaterial({color:0x140c18,roughness:.05,clearcoat:1,clearcoatRoughness:.02});
 const irisM=new THREE.MeshPhysicalMaterial({color:0x3b2a1a,roughness:.15,clearcoat:1});
 const hiM=new THREE.MeshBasicMaterial({color:new THREE.Color(1.6,1.6,1.6),toneMapped:false});
 const lidM=rim(new THREE.MeshPhysicalMaterial({color:0x4fc47f,roughness:.72,sheen:1,sheenColor:new THREE.Color(0xd6ffe2)}),new THREE.Color(0xe8fff0),2.4,.32);
 const goldM=rim(new THREE.MeshPhysicalMaterial({color:0x9a6ad8,roughness:.62,sheen:.8,sheenColor:new THREE.Color(0xe2d0ff)}),new THREE.Color(0xe8d8ff),2.2,.32);

 const add=(m,p,x=0,y=0,z=0)=>{m.position.set(x,y,z);m.castShadow=true;p.add(m);return m};
 // body
 const body=add(new THREE.Mesh(decode(data.body),plush),bodyG);
 // head
 const neck=new THREE.Group();neck.position.set(0,.22,.6);bodyG.add(neck);
 const headG=new THREE.Group();headG.position.set(0,.12,.3);neck.add(headG);
 const head=add(new THREE.Mesh(decode(data.head),plush),headG);
 const eyes=[],lids=[];
 [-1,1].forEach(s=>{const sock=new THREE.Group();sock.position.set(s*.16,.13,.228);sock.rotation.y=s*.35;headG.add(sock);
  const ball=new THREE.Group();sock.add(ball);add(new THREE.Mesh(new THREE.SphereGeometry(.068,32,24),eyeM),ball);
  const iris=new THREE.SphereGeometry(.0692,32,12,0,PI*2,0,.5);iris.rotateX(PI/2);add(new THREE.Mesh(iris,irisM),ball);
  add(new THREE.Mesh(new THREE.SphereGeometry(.019,16,12),hiM),sock,-s*.012+.006,.028,.058).castShadow=false;
  add(new THREE.Mesh(new THREE.SphereGeometry(.009,12,8),hiM),sock,s*.022,-.025,.062).castShadow=false;
  const lid=new THREE.Mesh(new THREE.SphereGeometry(.073,32,14,0,PI*2,0,PI/2),lidM);sock.add(lid);lids.push(lid);eyes.push(ball)});
 // wings (inner + outer, fold at the wrist)
 const wInG=decode(data.wing_inner),wOutG=decode(data.wing_outer);
 const wings=[-1,1].map(s=>{const rootW=new THREE.Group();rootW.position.set(s*.2,.34,.12);rootW.scale.set(s<0?-1.5:1.5,1.5,1.5);bodyG.add(rootW);
  const inner=new THREE.Group();rootW.add(inner);add(new THREE.Mesh(wInG,wingMat),inner);
  const outer=new THREE.Group();outer.position.set(.5,0,.04);inner.add(outer);add(new THREE.Mesh(wOutG,wingMat),outer);
  return {inner,outer}});
 // tail: dynamic smooth tube in root space + leaf tip + soft nubs
 const SEG=64,RAD=22,TL=1.45,n=(SEG+1)*(RAD+1),pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),idx=[];
 for(let i=0;i<SEG;i++)for(let j=0;j<RAD;j++){const a=i*(RAD+1)+j,b=a+RAD+1;idx.push(a,b,a+1,b,b+1,a+1)}
 const cG=new THREE.Color(0x4fc47f),cD=new THREE.Color(0x34a466),cB=new THREE.Color(0xfff1cf),cc=new THREE.Color();
 for(let i=0;i<=SEG;i++)for(let j=0;j<=RAD;j++){const a=j/RAD*PI*2,top=Math.cos(a),u=i/SEG;
  cc.copy(cG).lerp(cD,clamp(top)*.55);if(top<-.45)cc.lerp(cB,smooth((-top-.45)/.3)*(1-u*.6));if(u>.93)cc.lerp(new THREE.Color(0xf2c14e),smooth((u-.93)/.07));
  col.set([cc.r,cc.g,cc.b],(i*(RAD+1)+j)*3)}
 const tg=new THREE.BufferGeometry();tg.setIndex(idx);tg.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
 tg.setAttribute('normal',new THREE.BufferAttribute(nor,3).setUsage(THREE.DynamicDrawUsage));tg.setAttribute('color',new THREE.BufferAttribute(col,3));
 const tail=new THREE.Mesh(tg,plush);tail.frustumCulled=false;tail.castShadow=true;root.add(tail);
 const leaf=add(new THREE.Mesh(decode(data.leaf),goldM),root);leaf.scale.setScalar(.72);
 const NUBS=9,nubGeo=new THREE.SphereGeometry(.05,16,12);nubGeo.scale(1,.8,1.25);
 const nubs=new THREE.InstancedMesh(nubGeo,goldM,NUBS);nubs.frustumCulled=false;nubs.castShadow=true;root.add(nubs);
 const tp=Array.from({length:SEG+1},()=>new THREE.Vector3()),tT=new THREE.Vector3(),tN=new THREE.Vector3(),tB=new THREE.Vector3(),tD=new THREE.Vector3(),UP=new THREE.Vector3(0,1,0),nubM=new THREE.Matrix4(),nubQ=new THREE.Quaternion(),nubS=new THREE.Vector3(),basisM=new THREE.Matrix4();
 const tailR=u=>.165*Math.pow(1-u,.75)+.028;

 // scratch
 const P=new THREE.Vector3(),P2=new THREE.Vector3(),P0=new THREE.Vector3(),fwd=new THREE.Vector3(),right=new THREE.Vector3(),up=new THREE.Vector3(),acc=new THREE.Vector3(),
  M=new THREE.Matrix4(),Minv=new THREE.Matrix4(),q=new THREE.Quaternion(),qb=new THREE.Quaternion(),wBase=new THREE.Vector3(),off=new THREE.Vector3(),tmp=new THREE.Vector3(),START=new THREE.Vector3(-7,10,-18);
 let lastBlink=0,init=false;const rootQ=new THREE.Quaternion(),tgtQ=new THREE.Quaternion(),smP=new THREE.Vector3(),look=new THREE.Vector3();

 function frameAt(s,roll,outPos){ // position + orientation basis at path param s
  pathAt(s,outPos);pathAt(s+.004,P2);fwd.subVectors(P2,outPos).normalize();
  pathAt(s-.004,P0);acc.copy(P2).add(P0).addScaledVector(outPos,-2);
  right.crossVectors(UP,fwd).normalize();up.crossVectors(fwd,right);
  const bank=clamp(-acc.dot(right)*4200,-.65,.65)+roll;
  q.setFromAxisAngle(fwd,bank);right.applyQuaternion(q);up.applyQuaternion(q);
 }

 function update(t,dt,T){
  if(T<.5){root.visible=false;return}root.visible=true;
  const s=t/LAP*PI*2;
  const ph=t%26,rk=clamp(ph/3.4),roll=ph<3.4?(rk*rk*rk*(rk*(rk*6-15)+10))*PI*2:0;
  frameAt(s,roll,P);
  const sw=smooth((T-.5)/2.6);if(sw<1){P.lerpVectors(START,P,sw)}
  const glide=smooth(.5+.5*Math.sin(t*.42)),f=t*1.9-Math.sin(t*.42)*1.2,amp=lerp(.62,.14,glide);
  P.addScaledVector(up,-.07*Math.sin(f)+.06*Math.sin(t*1.6));
  basisM.makeBasis(right,up,fwd);tgtQ.setFromRotationMatrix(basisM);const kq=init?1-Math.exp(-dt*3.2):1;rootQ.slerp(tgtQ,kq);root.quaternion.copy(rootQ);
  if(!init)smP.copy(P);smP.lerp(P,init?1-Math.exp(-dt*8):1);root.position.copy(smP);init=true;
  root.updateMatrixWorld();
  // body undulation
  bodyG.rotation.set(Math.sin(f-.9)*.05+Math.sin(t*.8)*.04,Math.sin(t*.7)*.04,Math.sin(t*.9)*.035);
  // head
  pathAt(s+.09,look);root.worldToLocal(look.applyMatrix4(group.matrixWorld));const yawL=clamp(Math.atan2(look.x,look.z),-.5,.5);
  neck.rotation.set(-.1+Math.sin(t*.7)*.06-Math.sin(f-.6)*.04,yawL*.6+Math.sin(t*.5)*.08,Math.sin(t*.45)*.08-yawL*.15);
  headG.rotation.set(Math.sin(t*1.3+1)*.06,Math.sin(t*.45)*.12,0);
  head.morphTargetInfluences[0]=.75+.25*Math.sin(t*.8);
  const roar=(t%13)<1.4?Math.sin((t%13)/1.4*PI):0;head.morphTargetInfluences[1]=roar*.7;
  if(t-lastBlink>3.4+Math.sin(lastBlink*3)*1.2)lastBlink=t;const bl=t-lastBlink<.16?Math.sin((t-lastBlink)/.16*PI):0;
  lids.forEach(l=>l.rotation.x=lerp(-1.25,1.55,Math.max(bl,roar*.6)));
  eyes.forEach(e=>e.rotation.set(Math.sin(t*.6)*.1,Math.sin(t*.4)*.15,0));
  // wings: inner leads, outer lags (fold at wrist) for a flowing flap
  wings.forEach(w=>{w.inner.rotation.set(0,.12*Math.sin(f+.6),.22+amp*Math.sin(f));w.outer.rotation.set(0,.1*Math.sin(f-.4),.05+amp*.85*Math.sin(f-1.05)-.15*Math.max(0,-Math.sin(f-1.05))*0)});
  // tail: follows the flight path history, with a travelling wave
  Minv.copy(root.matrixWorld).invert();
  tmp.set(0,.02,-.62);wBase.copy(tmp).applyMatrix4(root.matrixWorld);off.subVectors(wBase,P);
  const seg=TL/SEG;
  for(let i=0;i<=SEG;i++){const u=i/SEG,pt=tp[i];
   tmp.set(0,.02+(-.02*i*seg),-.62-i*seg);                              // straight continuation (local)
   pathAt(s-i*.0062,P2).add(off).applyMatrix4(Minv);  // path history (local)
   pt.copy(tmp).lerp(P2,smooth(u*2.2)*.85*sw*sw);
   pt.x+=Math.sin(t*1.7-u*4.2)*.14*u*u;pt.y+=Math.sin(f-1.4-u*3.6)*.1*u*u}
  let k=0;tN.set(0,1,0);
  for(let i=0;i<=SEG;i++){const pt=tp[i];tT.subVectors(tp[Math.min(SEG,i+1)],tp[Math.max(0,i-1)]).normalize();
   tN.addScaledVector(tT,-tN.dot(tT));if(tN.lengthSq()<1e-6)tN.set(0,1,0);tN.normalize();tB.crossVectors(tT,tN);const r=tailR(i/SEG)*(i===SEG?.2:1);
   for(let j=0;j<=RAD;j++){const a=j/RAD*PI*2,ca=Math.cos(a),sa=Math.sin(a);
    tD.copy(tN).multiplyScalar(ca).addScaledVector(tB,sa);pos[k]=pt.x+tD.x*r;pos[k+1]=pt.y+tD.y*r;pos[k+2]=pt.z+tD.z*r;nor[k]=tD.x;nor[k+1]=tD.y;nor[k+2]=tD.z;k+=3}
   if(i>0&&i%7===0&&i/7<=NUBS){const ni=i/7-1,rr=tailR(i/SEG);nubS.setScalar(1.15-ni*.09);tD.copy(tB).negate();basisM.makeBasis(tD,tN,tT);nubQ.setFromRotationMatrix(basisM);
    tmp.copy(pt).addScaledVector(tN,rr*.92);nubM.compose(tmp,nubQ,nubS);nubs.setMatrixAt(ni,nubM)}}
  tg.attributes.position.needsUpdate=true;tg.attributes.normal.needsUpdate=true;nubs.instanceMatrix.needsUpdate=true;
  // leaf tip aligned to the last segment
  const e=tp[SEG];tT.subVectors(tp[SEG],tp[SEG-3]).normalize();leaf.position.copy(e);
  basisM.makeBasis(tB,tN,tT.negate());leaf.quaternion.setFromRotationMatrix(basisM);
 }
 return {group,update,root,head:headG}}
