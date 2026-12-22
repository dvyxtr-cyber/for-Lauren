// The main cat: sculpted meshes from cat.json, per-pixel painted coat, two-bone IK arms, bending spine,
// layered acting (peek -> leap -> land -> wave, idles, petting, boop, tickle, blown kiss) and spring-driven hat, ears, scarf and tail.
import * as THREE from 'three';
import {PI,TAU,clamp,lerp,smooth,elastic,backOut,bump,env,rnd,hx,glv,noise3,vn,fbm,texFromFn,normalFromFn,canvasTex,blobTex,rim,decode,skinAxis,skinned,dynTube,Spring,Spring3,eyeMaterial} from './kit.js';

export const EYE={x:.215,y:.025,z:.352,r:.158};
const O=0xff9634,OD=0xd9560f,CR=0xfff0da,PK=0xff8fae,DK=0x4a1a22;

// ---------- coat, painted in the shader from the bind-pose position so markings stay crisp at any zoom ----------
let furT=null;const furTex=()=>furT||(furT=texFromFn(256,(u,v)=>{const s=.55*vn(u*64,v*10,64)+.3*vn(u*128+3,v*20,128)+.25*fbm(u*8,v*4,8,3);return[s,vn(u*32,v*8+5,32),0]},false));
const PARS=`varying vec3 vO;uniform sampler2D furT;uniform float uBl,uCl;
float sg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
float strands(vec2 uv){vec2 d=fwidth(vO.xy)+fwidth(vO.yz);return textureLod(furT,uv,clamp(log2((d.x+d.y)*220.),0.,6.)).r-.52;}`;
const coat={
 head:`{vec3 p=vO;float ax=abs(p.x),cyl=atan(p.y+.09,p.x)/6.28318;float rd=length(vec2(p.x,p.y+.09));
  float f=strands(vec2(cyl*7.,rd*2.2-p.z*.8));float w=f*.05;
  vec3 c=${glv(O)};c=mix(c,${glv(0xffb45a)},smoothstep(.1,.5,ax)*.35);
  float fx=ax/(1.+1.1*(p.y-.2))+w*.35;float m=smoothstep(.28,.62,cos(fx*46.))*smoothstep(.27,.22,fx)*smoothstep(.165+w,.225+w,p.y)*smoothstep(-.32,-.1,p.z);
  float sw=p.y+.1-.42*(ax-.36);float ck=smoothstep(.35,.65,sin(sw*46.+1.2))*smoothstep(.37+w,.43+w,ax)*smoothstep(-.25,-.19,p.y)*smoothstep(.2,.12,p.y);
  float bk=smoothstep(.4,.7,sin(p.y*30.+2.*ax))*smoothstep(-.12,-.24,p.z);
  c=mix(c,${glv(OD)},max(max(m,ck*.85),bk*.8));
  float mz=length(vec3(ax-.075,(p.y+.155)*1.02,(p.z-.42)*.55))+w*.5;float cr=smoothstep(.215,.165,mz)*smoothstep(.12,.26,p.z);
  cr=max(cr,smoothstep(-.2+w,-.27+w,p.y)*smoothstep(-.05,.2,p.z));cr=max(cr,smoothstep(.055,.03,length(vec2((ax-.2)*.75,(p.y-.215)*1.5))+w*.4)*.75*step(0.,p.z));
  c=mix(c,${glv(CR)},cr);
  float ey=length(vec2(ax-.215,(p.y-.03)*.93));c=mix(c,${glv(0x3a1420)},smoothstep(.172,.15,ey+w*.12)*step(.15,p.z)*.92*(1.-.8*uCl));
  c=mix(c,${glv(0xff5f86)},smoothstep(.15,.02,length(vec2((ax-.37)*.85,(p.y+.13)*1.15)))*uBl*.55*step(0.,p.z));
  float ns=length(vec2(p.x*(1.-.35*smoothstep(-.06,-.1,p.y)),(p.y+.066)*1.5));float nose=smoothstep(.058,.05,ns)*step(.48,p.z);
  c=mix(c,${glv(PK)}*(1.+.25*smoothstep(-.07,-.045,p.y)),nose);
  float dt=1.;for(int i=0;i<3;i++){vec2 q=vec2(.09+float(i)*.032,-.12-.018*float(i*(3-i)));dt=min(dt,length(vec2(ax,p.y)-q));}c=mix(c,c*vec3(.62,.42,.36),smoothstep(.0085,.005,dt)*step(.4,p.z));
  vec2 q=vec2(ax,p.y);float g=min(min(sg(q,vec2(0.,-.1),vec2(0.,-.142)),sg(q,vec2(0.,-.142),vec2(.05,-.166))),sg(q,vec2(.05,-.166),vec2(.1,-.137)));
  c=mix(c,${glv(DK)},smoothstep(.0085,.004,g)*step(.38,p.z));
  diffuseColor.rgb=c*(1.+f*.34*(1.-nose))*mix(vec3(.6,.26,.24),vec3(1.),vColor.r);}`,
 body:`{vec3 p=vO;float ax=abs(p.x);float f=strands(vec2(atan(p.x,p.z)/6.28318*9.,p.y*2.4));float w=f*.07;
  vec3 c=${glv(O)};float st=smoothstep(.3,.6,sin(p.y*23.+1.8*sin(ax*5.)+1.))*smoothstep(.3+w,.42+w,ax+max(0.,-p.z)*1.4)*smoothstep(.12,.22,p.y);c=mix(c,${glv(OD)},st*.9);
  float e=length(vec2(ax*1.02,(p.y-.52)*.62))+w;float cr=smoothstep(.36,.29,e)*smoothstep(.05,.2,p.z);
  cr=max(cr,smoothstep(.2,.15,p.y+w*.5)*smoothstep(.3,.42,p.z));cr=max(cr,smoothstep(.62+w,.7+w,p.y)*smoothstep(.31,.23,ax)*smoothstep(.02,.16,p.z));
  c=mix(c,${glv(CR)},cr);diffuseColor.rgb=c*(1.+f*.34)*mix(vec3(.6,.26,.24),vec3(1.),vColor.r);}`,
 arm:`{vec3 p=vO;float f=strands(vec2(atan(p.x,p.z)/6.28318*5.,p.y*2.4));float w=f*.05;
  vec3 c=${glv(O)};c=mix(c,${glv(OD)},smoothstep(.35,.65,sin(p.y*40.+1.5+p.x*6.))*smoothstep(.1,.16,p.y)*smoothstep(.41,.36,p.y)*smoothstep(.1,-.02,p.z)*.9);
  c=mix(c,${glv(CR)},smoothstep(.375+w,.43+w,p.y));
  float pd=smoothstep(1.12,.92,length(vec2(p.x/.06,(p.y-.528-.012*cos(p.x*50.))/.048)))*smoothstep(.09,.105,p.z);
  float tx=abs(p.x);vec2 a=vec2((tx-.031)/.023,(p.y-.625)/.026),b=vec2((tx-.084)/.023,(p.y-.59)/.026);pd=max(pd,smoothstep(1.15,.9,min(length(a),length(b)))*smoothstep(.065,.08,p.z));
  c=mix(c,${glv(PK)},pd);diffuseColor.rgb=c*(1.+f*.32*(1.-pd))*mix(vec3(.6,.26,.24),vec3(1.),vColor.r);}`};
const uBl={value:.35},uCl={value:0};
function furMat(part){return rim(new THREE.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,roughness:.78,sheen:.45,sheenColor:hx(0xffc894),sheenRoughness:.5}),0xffe2bd,2.7,.3,
 {key:'coat'+part,uniforms:{furT:{value:furTex()},uBl,uCl},vertPars:'varying vec3 vO;',vert:'vO=position;',pars:PARS,color:coat[part]})}

export function createCat({data,mobile}){
 const root=new THREE.Group(),bodyG=new THREE.Group();root.add(bodyG);root.visible=false;
 const put=(m,p,x=0,y=0,z=0,sh=true)=>{m.position.set(x,y,z);m.castShadow=sh;p.add(m);return m},v=()=>new THREE.Vector3();
 // ---- spine: hips -> chest ----
 const JB=[.12,.62],body=skinned(skinAxis(decode(data.body,1.5),'y',JB,.26),furMat('body'),'y',JB);bodyG.add(body.m);body.m.receiveShadow=true;const [hip,chest]=body.bones;
 const headG=new THREE.Group();headG.position.set(0,1.32-JB[1],.04);chest.add(headG);
 const headM=put(new THREE.Mesh(decode(data.head,1.5),furMat('head')),headG);headM.receiveShadow=true;
 // ---- ears ----
 const plain=rim(new THREE.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,roughness:.78,sheen:.45,sheenColor:hx(0xffc894),sheenRoughness:.5}),0xffe2bd,2.7,.3);
 const earGeo=decode(data.ear),ears=[-1,1].map(s=>{const p=new THREE.Group();p.position.set(s*.335,.33,-.04);headG.add(p);const m=put(new THREE.Mesh(earGeo,plain),p);m.scale.set(s>0?-1.08:1.08,1.08,1.08);return p});
 // ---- eyes ----
 const eyeM=eyeMaterial({}),eu=eyeM.userData.u,ballG=new THREE.SphereGeometry(EYE.r,mobile?36:48,mobile?26:32),lidM=rim(new THREE.MeshPhysicalMaterial({color:0xf98a2c,roughness:.8,sheen:.4,sheenColor:hx(0xffc894)}),0xffe2bd,2.4,.3),
  lashM=new THREE.MeshStandardMaterial({color:0x34121c,roughness:.5});
 const lidU=new THREE.SphereGeometry(EYE.r*1.055,40,16,0,TAU,0,PI/2),lidL=new THREE.SphereGeometry(EYE.r*1.045,40,14,0,TAU,PI/2,PI/2);
 const lashG=new THREE.TorusGeometry(EYE.r*1.05,.0078,8,36,PI);lashG.rotateX(PI/2);
 const eyes=[-1,1].map(s=>{const g=new THREE.Group();g.position.set(s*EYE.x,EYE.y,EYE.z);g.rotation.y=s*.2;g.scale.z=.84;headG.add(g);put(new THREE.Mesh(ballG,eyeM),g,0,0,0,false);
  const U=new THREE.Group(),L=new THREE.Group();U.add(new THREE.Mesh(lidU,lidM),new THREE.Mesh(lashG,lashM));L.add(new THREE.Mesh(lidL,lidM));U.rotation.order=L.rotation.order='ZXY';g.add(U,L);
  const arc=new THREE.Mesh(new THREE.TorusGeometry(.082,.0125,8,28,PI*.9),lashM);arc.rotation.z=PI*.05;arc.position.set(0,-.045,EYE.r*1.05);const ag=new THREE.Group();ag.add(arc);g.add(ag);return {s,U,L,arc:ag}});
 // ---- brows, mouth, whiskers ----
 const browM=rim(new THREE.MeshPhysicalMaterial({color:0xc2480c,roughness:.8}),0xffd0a0,2.5,.2),browC=new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.062,0,0),new THREE.Vector3(0,.03,.012),new THREE.Vector3(.062,-.006,-.012)),
  browGeo=(()=>{const g=new THREE.TubeGeometry(browC,14,.0165,10),p=g.attributes.position,c=v(),q=v();for(let i=0;i<=14;i++){browC.getPointAt(i/14,c);const k=.25+.75*Math.pow(Math.sin(PI*(.08+.84*i/14)),.7);for(let j=0;j<=10;j++){const a=i*11+j;q.fromBufferAttribute(p,a).sub(c).multiplyScalar(k).add(c);p.setXYZ(a,q.x,q.y,q.z)}}g.computeVertexNormals();return g})(),
  brows=[-1,1].map(s=>{const g=new THREE.Group();headG.add(g);const m=new THREE.Mesh(browGeo,browM);m.scale.x=-s;g.add(m);return g});
 const mouthM=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.45,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-700});
 const mGeo=decode(data.mouth,1);{const c=mGeo.attributes.color,uv=new Float32Array(c.count*2);for(let i=0;i<c.count;i++)uv.set([c.getX(i),c.getY(i)],i*2);mGeo.setAttribute('uv',new THREE.BufferAttribute(uv,2));mGeo.deleteAttribute('color')}
 mouthM.map=canvasTex(256,256,(x,w)=>{const g=x.createLinearGradient(0,0,0,w);g.addColorStop(0,'#3a0714');g.addColorStop(.6,'#7a1428');g.addColorStop(1,'#8f1c33');x.fillStyle=g;x.fillRect(0,0,w,w);
  x.fillStyle='#ff7d9c';x.beginPath();x.ellipse(w/2,w*1.02,w*.34,w*.5,0,0,TAU);x.fill();x.strokeStyle='rgba(190,40,80,.5)';x.lineWidth=7;x.beginPath();x.moveTo(w/2,w*.62);x.lineTo(w/2,w);x.stroke();
  x.fillStyle='#fffdf8';[.2,.8].forEach(k=>{x.beginPath();x.moveTo(w*k-17,0);x.quadraticCurveTo(w*k-6,w*.2,w*k,w*.3);x.quadraticCurveTo(w*k+6,w*.2,w*k+17,0);x.fill()})});
 const mouth=put(new THREE.Mesh(mGeo,mouthM),headG,0,0,0,false);
 const wm=new THREE.MeshStandardMaterial({color:0xfffaf2,roughness:.4}),whisk=[-1,1].map(s=>{const g=new THREE.Group();g.position.set(s*.15,-.13,.47);headG.add(g);
  for(let k=0;k<3;k++){const c=new THREE.QuadraticBezierCurve3(new THREE.Vector3(0,(1-k)*.026,0),new THREE.Vector3(s*.24,(1-k)*.055+.035,.01),new THREE.Vector3(s*.47,(1-k)*.105-.03,-.13)),t=new THREE.TubeGeometry(c,16,.0052,5),p=t.attributes.position,q=v(),cc=v();
   for(let i=0;i<=16;i++){c.getPointAt(i/16,cc);const r=1.15-1.0*i/16;for(let j=0;j<=5;j++){const a=i*6+j;q.fromBufferAttribute(p,a).sub(cc).multiplyScalar(r).add(cc);p.setXYZ(a,q.x,q.y,q.z)}}g.add(new THREE.Mesh(t,wm))}return g});
 // ---- arms: mirrored groups, so both use the same outward / up / forward targets ----
 const JA=[0,.27,.455],L1=.27,L2=.27,SH=[.36,.8,.14],armGeo=skinAxis(decode(data.arm,1.5),'y',JA,.085),armM=furMat('arm');
 const arms=[-1,1].map(s=>{const g=new THREE.Group();g.position.set(s*SH[0],SH[1]-JB[1],SH[2]);g.scale.x=-s;chest.add(g);const pv=new THREE.Group();g.add(pv);const a=skinned(armGeo,armM,'y',JA);pv.add(a.m);
  return {s,pv,el:a.bones[1],wr:a.bones[2],t:new Spring3(130,15),w:new Spring(0,160,14),wz:new Spring(0,160,14),palm:new THREE.Vector3(0,.3,1),goal:v(),pg:new THREE.Vector3(0,.3,1),wg:0,wzg:0}});
 const D=v(),Z=v(),Y=v(),X_=v(),BM=new THREE.Matrix4();
 function solve(a){D.copy(a.t.p);D.x=-(D.x-SH[0]);D.y-=SH[1];D.z-=SH[2];                // mirrored space: outward = -x
  let d=clamp(D.length(),.14,(L1+L2)*.997);D.normalize();Z.copy(a.palm);Z.x*=-1;Z.addScaledVector(D,-Z.dot(D));if(Z.lengthSq()<1e-4)Z.set(0,0,1).addScaledVector(D,-D.z);Z.normalize();
  const ca=clamp((L1*L1+d*d-L2*L2)/(2*L1*d),-1,1),sa=Math.sqrt(1-ca*ca),ce=clamp((L1*L1+L2*L2-d*d)/(2*L1*L2),-1,1);
  Y.copy(D).multiplyScalar(ca).addScaledVector(Z,-sa);Z.multiplyScalar(ca).addScaledVector(D,sa);X_.crossVectors(Y,Z);BM.makeBasis(X_,Y,Z);a.pv.quaternion.setFromRotationMatrix(BM);
  a.el.rotation.x=PI-Math.acos(ce);a.wr.rotation.set(a.w.x,0,a.wz.x)}
 // ---- tail ----
 const cO=hx(O),cD=hx(OD),cC=hx(CR),tail=dynTube(mobile?36:48,mobile?14:18,plain,u=>u>.84?cC:cO.clone().lerp(cD,smooth((Math.sin(u*44)-.25)/.4)*(u<.8?.9:0)));bodyG.add(tail);
 const TS=mobile?36:48,pts=Array.from({length:60},v),tailLag=new Spring3(26,6);
 // ---- scarf: two knitted wraps, a knot and two swinging ends ----
 const knitH=(a,b)=>{const y=b*8,x=a*8,fx=x-Math.floor(x),k=Math.abs(fx-.5)*2,yy=y+k*.55,f=yy-Math.floor(yy);return Math.pow(Math.sin(PI*f),.7)*(.55+.45*Math.sin(PI*clamp(k*.9+.05)))};
 const knitN=normalFromFn(128,knitH,1.6),red=hx(0xcf1226),grn=hx(0x128a48),crm=hx(0xfff2e2);
 const scarfC=u=>{const k=(u*7)%1;return k<.42?red:k<.5?crm:k<.92?grn:crm};
 const knit=(r,n)=>{const t=knitN.clone();t.repeat.set(...r);t.needsUpdate=true;return rim(new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.92,normalMap:t,normalScale:new THREE.Vector2(n,n),sheen:.25,sheenColor:hx(0xffe8e0),sheenRoughness:.8}),0xffe0d8,3,.16)};
 const wrapG=(R,r,sd)=>{const N=128,M=20,g=new THREE.TorusGeometry(R,r,M,N),p=g.attributes.position,uv=g.attributes.uv,c=new Float32Array(p.count*3),q=v(),cc=v();for(let i=0;i<p.count;i++){q.fromBufferAttribute(p,i);const u=uv.getX(i),w=uv.getY(i);cc.set(q.x,q.y,0).setLength(R);q.sub(cc);
   const fold=1+.09*Math.sin(u*TAU*3+w*TAU+sd)+.05*Math.sin(u*TAU*7-w*TAU*2+sd*2);q.multiplyScalar(fold);q.z*=1.12;q.add(cc);q.z+=.03*Math.sin(u*TAU*2+sd);p.setXYZ(i,q.x,q.y,q.z);const k=scarfC((u*2+sd)%1),ao=.62+.38*smooth((q.length()-R+r*.7)/r);c.set([k.r*ao,k.g*ao,k.b*ao],i*3)}
  g.setAttribute('color',new THREE.BufferAttribute(c,3));g.computeVertexNormals();return g};
 const wrapM=knit([14,2.4],.9),sc1=put(new THREE.Mesh(wrapG(.385,.105,0),wrapM),chest,0,.42,.03),sc2=put(new THREE.Mesh(wrapG(.4,.092,.37),wrapM),chest,0,.33,.045);sc1.rotation.set(PI/2+.1,0,0);sc2.rotation.set(PI/2+.16,.05,1.2);sc1.receiveShadow=sc2.receiveShadow=true;
 const knotG=new THREE.SphereGeometry(.105,24,18);{const p=knotG.attributes.position,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const y=p.getY(i)/.105;p.setXYZ(i,p.getX(i)*1.0,p.getY(i)*1.2,p.getZ(i)*.75);c.set([red.r*(.75+.25*y),red.g,red.b],i*3)}knotG.setAttribute('color',new THREE.BufferAttribute(c,3));knotG.computeVertexNormals()}
 put(new THREE.Mesh(knotG,wrapM),chest,.2,.33,.41).rotation.set(-.1,.35,.5);
 const endM=knit([3.2,6],.6),ends=[{x:.17,l:.46,s:1,sp:new Spring3(60,7)},{x:.26,l:.35,s:.88,sp:new Spring3(75,7)}].map((e,i)=>{e.m=dynTube(18,14,endM,u=>(u>.93?crm.clone():scarfC(u*.55+i*.31+.02).clone()).multiplyScalar(.82));bodyG.add(e.m);
  e.fr=new THREE.InstancedMesh(new THREE.CapsuleGeometry(.007,.036,3,6),new THREE.MeshStandardMaterial({color:0xfff2e2,roughness:.9}),7);e.fr.frustumCulled=false;bodyG.add(e.fr);return e});
 // ---- santa hat ----
 const hat=new THREE.Group();hat.position.set(.05,.43,-.05);hat.rotation.set(-.16,0,-.24);headG.add(hat);
 const felt=rim(new THREE.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,roughness:.85,sheen:.35,sheenColor:hx(0xff6a6a),sheenRoughness:.5}),0xff8a8a,2.4,.28),hr=hx(0xc90d22);
 const cone=dynTube(34,26,felt,(u,j)=>hr.clone().multiplyScalar(.66+.34*smooth(u*5)+.07*Math.sin(j*TAU*3+u*9)));hat.add(cone);
 const fluffM=rim(new THREE.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,roughness:.95,sheen:.5,sheenColor:hx(0xffffff),sheenRoughness:.7}),0xffffff,2,.2);
 const wool=(g,ctr,amp)=>{const p=g.attributes.position,c=new Float32Array(p.count*3),q=v(),o=v();for(let i=0;i<p.count;i++){q.fromBufferAttribute(p,i);ctr(q,o);q.sub(o);const l=q.length();q.normalize();const X=q.x*l+o.x,Y=q.y*l+o.y,Zz=q.z*l+o.z;
   const n=Math.pow(Math.abs(Math.sin(X*31+2*Math.sin(Y*17))*Math.sin(Y*33+2*Math.sin(Zz*19))*Math.sin(Zz*29+2*Math.sin(X*23))),.45);const k=l+amp*(n-.4);p.setXYZ(i,o.x+q.x*k,o.y+q.y*k,o.z+q.z*k);const s=.7+.34*n;c.set([Math.min(1,s*1.02),s*.97,s*.95],i*3)}g.setAttribute('color',new THREE.BufferAttribute(c,3));g.computeVertexNormals();return g};
 const brim=put(new THREE.Mesh(wool(new THREE.TorusGeometry(.285,.085,mobile?22:28,mobile?104:140),(q,o)=>o.set(q.x,q.y,0).setLength(.285),.034),fluffM),hat,0,.01,0);brim.rotation.x=PI/2;brim.scale.set(1,1,1.12);
 const pom=put(new THREE.Mesh(wool(new THREE.IcosahedronGeometry(.095,mobile?14:20),(q,o)=>o.set(0,0,0),.03),fluffM),hat);const hatSp=new Spring3(90,8),hatRest=v(),hatOff=v();
 // ---- contact shadow and tap proxies ----
 const cs=new THREE.Mesh(new THREE.PlaneGeometry(1.9,1.9),new THREE.MeshBasicMaterial({map:blobTex(),transparent:true,depthWrite:false}));cs.rotation.x=-PI/2;cs.position.y=.05;cs.renderOrder=2;root.add(cs);
 const pm=new THREE.MeshBasicMaterial(),prox=(r,p,x,y,z,sx,sy,sz,head)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(r,14,10),pm);m.visible=false;m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.userData.head=head;p.add(m);return m};
 const parts=[prox(.6,headG,0,.1,0,1.1,1.05,.95,true),prox(.62,bodyG,0,.5,.08,1,1.05,.95,false)];
 [body.m,headM,...arms.map(a=>a.pv.children[0])].forEach(m=>m.castShadow=true);

 // ================= acting =================
 const X={smile:.4,surprise:0,puff:0,lidU:.1,lidL:.1,mouth:0,pupil:1,earsBack:0,blush:.35,lookX:0,lookY:0,browUp:0,browIn:0,tiltZ:0,tiltX:0,happyArc:0},XT={...X};
 const S={boop:-9,tickle:-9,yawn:-9,kiss:-9,groom:-9,catchT:-9,talk:[-9,-9],next:9,lastBlink:0,blinkDur:.14,dbl:false,pet:false,petAmt:0};
 const y=new Spring(0,210,15),leanX=new Spring(0,70,9),leanZ=new Spring(0,70,9),sq=new Spring(0,260,13),turn=new Spring(0,40,9),earV=new Spring(0,180,10);
 const headW=v(),lookL=v(),tmp=v(),tmp2=v(),kissP=v();let prevY=0,launched=false,landed=false,vy=0,ly=0;
 const api={root,headG,parts,S,X,isPet:()=>S.pet,
  setPet(on){S.pet=on},addPet(a){S.petAmt=Math.min(1,S.petAmt+a)},boop(t){S.boop=t},tickle(t){S.tickle=t},kiss(t){S.kiss=t},talk(t,d){S.talk=[t,t+d]},
  snow(t){S.catchT=t},yawn(t){S.yawn=t},groom(t){S.groom=t},
  pawWorld(out){return parts[0].getWorldPosition(out)},
  reset(){launched=landed=false;root.visible=false;S.boop=S.tickle=S.yawn=S.kiss=S.groom=S.catchT=-9;S.next=9;S.pet=false;S.petAmt=0;hatSp.init=tailLag.init=false;ends.forEach(e=>e.sp.init=false)}};

 // ct: seconds since the cat's cue. look: world point to watch. events: {land(), kissThrow(worldPos)}
 api.update=(t,dt,ct,look,ev={})=>{
  if(ct<0){root.visible=false;return}root.visible=true;
  const bk=t-S.boop,tk=t-S.tickle,yk=t-S.yawn,kk=t-S.kiss,gk=t-S.groom,sk=t-S.catchT,pet=S.pet,talking=t>S.talk[0]&&t<S.talk[1],busy=pet||bk<2.4||tk<1.6||yk<2.6||kk<2.8||gk<3.4||sk<2.6||talking;
  // ---- idle director ----
  if(ct>S.next&&!busy){const r=Math.random();if(r<.27)S.yawn=t;else if(r<.6)S.groom=t;else S.catchT=t;S.next=ct+rnd(7,11)}
  // ---- entrance: peek over the petals, glance both ways, duck, leap ----
  const PEEK=.95,JUMP=1.22,LAND=1.86;let gy;
  if(ct<JUMP){gy=lerp(-1.75,-.62,backOut(ct/.55,1.3))-.3*smooth((ct-PEEK)/.22);y.x=gy;y.v=0}
  else if(ct<LAND){const k=(ct-JUMP)/(LAND-JUMP);gy=lerp(-.92,0,smooth(k*1.6))+Math.sin(PI*clamp(k*1.02))*.78;y.x=gy;y.v=0;if(!launched){launched=true;sq.v=-7}}
  else{if(!landed){landed=true;sq.v=9;y.v=-1.2;ev.land&&ev.land()}
   const j=bk<.62?Math.sin(bk/.62*PI)*.42:0;y.to(j+(kk>1.15&&kk<1.6?.05:0),dt)}
  if(bk<.05)sq.v=-4;if(bk>.62&&bk<.62+dt*1.5)sq.v=6;
  sq.to(0,dt);const idleB=landed?Math.sin(t*2.1)*.012:0,hop=landed&&ct<4.6?Math.abs(Math.sin((ct-LAND)*5.2))*.05*(1-smooth((ct-3.6)/1)):0;
  const tw=tk<1.5?Math.sin(tk*24)*(1-tk/1.5):0,pv=pet?Math.sin(t*38)*.0025:0;
  bodyG.position.set(0,y.x+hop,0);const s=clamp(sq.x+idleB+pv,-.2,.19);bodyG.scale.set(1+s*.8,1-s,1+s*.8);
  vy=lerp(vy,(y.x-prevY)/Math.max(dt,.004),.5);prevY=y.x;

  // ---- expression targets ----
  Object.assign(XT,{smile:.75,surprise:0,puff:0,lidU:.03,lidL:.04,mouth:0,pupil:1,earsBack:0,blush:.45,browUp:.15,browIn:0,tiltZ:0,tiltX:0,happyArc:0});
  if(ct<JUMP){Object.assign(XT,{surprise:.35,pupil:1.28,smile:.4,browUp:.9,lidU:.04,lidL:0,lookX:ct<.55?-.75:.75,lookY:.05})}
  else if(ct<LAND+.15)Object.assign(XT,{smile:1,mouth:1,browUp:1,pupil:1.2,lidU:0,lidL:.25});
  else if(ct<4.7)Object.assign(XT,{smile:1,mouth:.62+.12*Math.sin(t*9),browUp:.7,lidL:.22,blush:.8});
  if(yk<2.6){const a=env(yk,.1,2.4,.7,.5);Object.assign(XT,{mouth:1.12*a,surprise:.5*a,lidU:lerp(.2,.98,a),earsBack:.8*a,smile:.2,browUp:1.1*a,tiltX:-.42*a,happyArc:0})}
  if(gk<3.4){const a=env(gk,.15,3.2,.4,.4);Object.assign(XT,{lidU:lerp(.16,.9,a),lidL:.4*a,mouth:.35*a*Math.max(0,Math.sin(gk*8)),tiltZ:-.2*a,tiltX:.14*a,happyArc:a})}
  if(sk<2.6){const a=env(sk,0,2.4,.3,.4);Object.assign(XT,{pupil:lerp(1,1.35,a),browUp:lerp(.15,1,a),lidU:.02,mouth:.25*a,lookY:.5*a,lookX:-.35*a,tiltX:-.22*a})}
  if(bk<.3)Object.assign(XT,{surprise:1,puff:.7,pupil:1.4,earsBack:-.5,lidU:0,lidL:0,mouth:.75,browUp:1.3});
  else if(bk<2.4)Object.assign(XT,{smile:1,lidU:.92,lidL:.75,mouth:.55,blush:1.35,happyArc:1,tiltZ:.14,browUp:.8});
  if(tk<1.6)Object.assign(XT,{smile:1,lidU:.94,lidL:.7,mouth:.95,puff:.3,blush:1.1,happyArc:1,browUp:.9,tiltX:-.12});
  if(kk<2.8){if(kk<1.15)Object.assign(XT,{lidU:.88,smile:.35,mouth:0,surprise:.35,blush:1.1,happyArc:.9,tiltX:.1});else Object.assign(XT,{smile:1,mouth:.7,lidL:.55,lidU:.1,blush:1.4,browUp:.9,tiltZ:-.12})}
  if(pet)Object.assign(XT,{smile:1,lidU:1,lidL:.45,blush:1.3,earsBack:.4,puff:.2,mouth:.0,happyArc:1,browUp:.5,tiltZ:.13+Math.sin(t*1.5)*.14,tiltX:-.08});
  if(talking&&!pet)Object.assign(XT,{mouth:.22+.62*Math.pow(Math.abs(Math.sin((t-S.talk[0])*8.7)*Math.cos((t-S.talk[0])*3.1)),.7),smile:.9,browUp:.55+.3*Math.sin(t*4),lidL:.3,tiltZ:Math.sin(t*2.4)*.08});
  S.petAmt=Math.max(0,S.petAmt-dt*(pet?.05:.35));
  // ---- look ----
  if(look&&!(ct<JUMP)&&!(sk<2.4)){headG.getWorldPosition(headW);lookL.copy(look);bodyG.worldToLocal(lookL);tmp.copy(headW);bodyG.worldToLocal(tmp);lookL.sub(tmp);XT.lookX=clamp(Math.atan2(lookL.x,lookL.z),-.85,.85);XT.lookY=clamp(Math.atan2(lookL.y,Math.hypot(lookL.x,lookL.z)),-.5,.55)}
  const k=1-Math.pow(.0004,dt);for(const key in XT)X[key]+=(XT[key]-X[key])*(1-Math.pow(1-k,key==='mouth'||key==='surprise'?2.4:key==='lookX'||key==='lookY'?1.5:key==='lidU'?1.7:1));
  if(!pet&&ct>1.9&&t-S.lastBlink>(S.dbl?.3:2.6+Math.sin(S.lastBlink*7)*1.3)){S.lastBlink=t;S.blinkDur=.17;S.dbl=!S.dbl&&Math.random()<.22}
  const b=t-S.lastBlink<S.blinkDur?Math.sin((t-S.lastBlink)/S.blinkDur*PI):0,lu=Math.max(X.lidU,b);
  // ---- spine and head: hips lead, chest follows, head counter-rotates and overlaps ----
  const wav=ct>LAND+.1&&ct<4.7;leanZ.to((wav?.07:0)+Math.sin(t*.9)*.018+(kk<1.15?0:kk<2.6?-.06:0)+tw*.1+(gk<3.2?-.05:0),dt);leanX.to((ct<JUMP?.12:0)+(yk<2.4?-.12*env(yk,.1,2.2):0)+(kk>1.1&&kk<1.9?.17:0)+(tk<1.5?.1:0)+(pet?-.03:0),dt);turn.to(X.lookX*.28,dt);
  hip.rotation.set(leanX.x*.35,turn.x*.35,leanZ.x*.5);chest.rotation.set(leanX.x*.75+Math.sin(t*2.1-.5)*.008,turn.x*.65,leanZ.x+Math.sin(t*.9-.6)*.014);
  headG.rotation.set(-X.lookY*.55+X.tiltX-leanX.x*.7+Math.sin(t*1.05)*.022,X.lookX*.62-turn.x*.4,X.tiltZ-leanZ.x*.75+Math.sin(t*.8+1)*.03+tw*.06);headG.position.y=1.32-JB[1]+clamp(-vy*.012,-.05,.05);
  body.m.morphTargetInfluences[0]=.5+.5*Math.sin(t*(pet?3.6:2.1));
  // ---- face ----
  const mi=headM.morphTargetInfluences;mi[0]=X.smile;mi[1]=X.surprise;mi[2]=X.puff;mi[3]=clamp(X.mouth,0,1.1);const mo=clamp(X.mouth,0,1.1);mouth.morphTargetInfluences[0]=mo;mouth.visible=mo>.04;mouth.position.y=X.smile*.004;mouth.position.z=.002+X.puff*.012;mouth.scale.x=1-.2*X.surprise;
  uBl.value=clamp(X.blush,0,1.5);uCl.value=smooth((X.lidU-.55)/.35);eu.uLook.value.set(clamp(X.lookX*.55,-.42,.42),clamp(X.lookY*.6,-.35,.35));eu.uPup.value=X.pupil;eu.uShade.value=X.lidU*.3;
  eyes.forEach(e=>{const ha=smooth((lu-.72)/.2)*(b>X.lidU?0:1);e.U.rotation.set(lerp(-1.12,1.5,lu),0,e.s*lerp(-.1,.0,lu)+e.s*X.browIn*.2);e.L.rotation.set(lerp(1.02,-.38,X.lidL*(1-ha*.5)),0,e.s*.06);e.arc.visible=ha>.02&&X.happyArc>.3;e.arc.scale.set(ha,ha,1);e.U.children[1].visible=!(e.arc.visible&&ha>.5)});
  brows.forEach((g,i)=>{const s=i?1:-1;g.position.set(s*.212,.222+X.browUp*.036+X.surprise*.03,.43-X.browUp*.013);g.rotation.set(-.45,s*.42,s*(-.1-X.browIn*.4+X.browUp*.12))});
  const ea=earV.to(clamp(-vy*.12,-.6,.6),dt);ears.forEach((p,i)=>{const s=i?1:-1,tq=.4*Math.pow(Math.max(0,Math.sin(t*1.25+i*2.1)),26);p.rotation.set(-.1-X.earsBack*.65+tq*.5-ea*.5,s*(.22+X.earsBack*.45)+s*X.lookX*s*.12,-s*(.3+X.earsBack*.35+ea*.35)-s*tq*.35)});
  whisk.forEach((g,i)=>{const s=i?1:-1;g.rotation.set(0,-s*X.puff*.2,s*(Math.sin(t*2.7+i)*.035+X.smile*.09-X.earsBack*.1+ea*.25))});

  // ---- arms: choose goals (outward, up, forward), then IK ----
  const set=(a,o,yy,z,px,py,pz,w=0,wz=0)=>{a.goal.set(o,yy,z);a.pg.set(px,py,pz);a.wg=w;a.wzg=wz},[AL,AR]=arms;
  const br=Math.sin(t*2.1)*.008;arms.forEach((a,i)=>set(a,.41,.35+br,.44,.1,.35,1,-.12,0));
  if(ct<JUMP)arms.forEach(a=>set(a,.33,1.02,.42,0,-.2,1,.35));                                            // holding on to the petals
  else if(ct<LAND)arms.forEach(a=>set(a,.66,1.28,.2,-.2,.2,1,-.2));
  else if(wav||(ct>8&&ct%13<2.2&&!busy)){const o=Math.sin(t*8.2);set(AL,.62+.07*o,1.24,.3,-.1,.1,1,-.1,-.42*o);if(ct<3.0)set(AR,.55,1.12+.05*o,.36,-.1,.1,1,-.1,.3*o)}
  if(yk<2.4)arms.forEach(a=>{const q=env(yk,.15,2.3,.8,.5);set(a,lerp(.41,.5,q),lerp(.35,1.3,q),lerp(.44,.12,q),0,.2,1,-.5*q)});
  if(gk<3.2){const l=Math.sin(gk*8);set(AR,.09,1.07+.05*l,.62,.6,.2,-1,.35+.2*l,0)}
  if(sk<2.4){const r=smooth((sk-.5)/.35)*(1-smooth((sk-1.6)/.4)),gr=smooth((sk-1.0)/.15);set(AL,lerp(.4,.3,r),lerp(.4,1.34,r),lerp(.48,.42,r),0,.3-.6*gr,1,.6*gr,Math.sin(sk*9)*.15*r)}
  if(talking&&!pet)set(AR,.47,.72+.1*Math.sin(t*5.2),.5,-.2,.5,1,-.3+.25*Math.sin(t*5.2+1),0);
  if(tk<1.5)arms.forEach((a,i)=>set(a,.2,.6+.04*Math.sin(tk*24+i*PI),.6,.2,-.2,-1,.4));                       // guards its tummy
  if(bk<.4)arms.forEach(a=>set(a,.6,1.3,.24,-.2,.2,1,-.3));else if(bk<2.3)arms.forEach(a=>set(a,.32,1.02+.015*Math.sin(t*12),.5,1,.3,-.7,.35));  // paws to its cheeks, bashful
  if(kk<2.7){if(kk<1.15){const q=smooth(kk/.4);arms.forEach(a=>set(a,.07,lerp(.6,1.07,q),.63,.7,.1,-1,.45))}else if(kk<1.9)arms.forEach(a=>set(a,.36,1.0,.68,-.1,.9,.6,-.55));else arms.forEach(a=>set(a,.2,.72,.62,.7,.2,-.9,.3))}
  if(pet)arms.forEach((a,i)=>{const q=Math.sin(t*5.6+i*PI);set(a,.22,.56+.075*q,.6+.03*q,.05,-.9,.5,.3-.45*Math.max(0,q))});
  arms.forEach(a=>{a.t.to(a.goal,dt);a.palm.lerp(a.pg,1-Math.pow(.0006,dt));a.w.to(a.wg,dt);a.wz.to(a.wzg,dt);solve(a)});
  if(kk>1.2&&kk-dt<=1.2&&ev.kiss){headG.localToWorld(kissP.set(0,-.12,.75));ev.kiss(kissP)}

  // ---- secondary motion (world-space springs, so hops, leans and world rotation all drag them) ----
  root.updateMatrixWorld(true);
  hatRest.set(.36,.5,-.06);tmp.copy(hatRest);hat.localToWorld(tmp);hatSp.to(tmp,dt);hatOff.copy(hatSp.p);hat.worldToLocal(hatOff);hatOff.sub(hatRest).clampLength(0,.34);
  for(let i=0;i<=34;i++){const u=i/34,a=1.5*Math.pow(u,1.25),q=u*u;pts[i].set(.36*Math.pow(u,1.7)*1.02+.06*Math.sin(u*PI)+hatOff.x*q,.62*Math.sin(Math.min(1.75,u*1.95))*.94-.13*q*u+hatOff.y*q,-.06*q+hatOff.z*q+Math.sin(t*1.7)*.02*q)}
  cone.update(pts,u=>.292*Math.pow(1-u,.82)*(1+.045*Math.sin(u*17))+.024);pom.position.copy(pts[34]).add(tmp2.set(.035,-.045,0));pom.rotation.set(hatOff.z*2,0,-hatOff.x*3);
  ends.forEach((e,i)=>{tmp.set(e.x,.33,.44);chest.localToWorld(tmp);tmp2.copy(tmp);e.a=e.a||v();e.a.copy(tmp);bodyG.worldToLocal(e.a);                      // anchor in body space
   tmp.set(e.x*1.12+.05+Math.sin(t*1.7+i)*.018,e.a.y-e.l,.5+i*.02+Math.sin(t*1.3+i*2)*.014);bodyG.localToWorld(tmp);e.sp.to(tmp,dt);tmp2.copy(e.sp.p);bodyG.worldToLocal(tmp2);tmp2.z=Math.max(tmp2.z,.46);
   for(let q=0;q<=18;q++){const u=q/18;pts[q].lerpVectors(e.a,tmp2,u);pts[q].z+=.055*Math.sin(u*PI)*(1-u*.3)+.012*Math.sin(u*9-t*2);pts[q].x+=(e.x*1.05-e.a.x*.5-tmp2.x*.5)*Math.sin(u*PI)*.4}
   e.m.update(pts,u=>(.058+.036*u)*e.s*(u>.97?.9:1),.3,1);D.subVectors(pts[18],pts[16]).normalize();for(let f=0;f<7;f++){const x=(f-3)/3*.078*e.s;BM.makeRotationZ(-D.x*.8+Math.sin(t*3+f+i)*.12);BM.setPosition(pts[18].x+x+D.x*.03,pts[18].y-.022,pts[18].z);e.fr.setMatrixAt(f,BM)}e.fr.instanceMatrix.needsUpdate=true});
  const hz=pet?1.1:bk<2?1.6:.62;S.tp=(S.tp||0)+dt*TAU*hz*.55;const amp=(.32+S.petAmt*.3+(bk<2?.2:0));tmp.set(0,0,0);root.localToWorld(tmp);tmp.y+=y.x*1.0;tailLag.to(tmp,dt);tmp2.copy(tailLag.p).sub(tmp).clampLength(0,.4);
  let px=.16,py=.2,pz=-.4,an=-.35,yaw=0;for(let i=0;i<=TS;i++){const u=i/TS;pts[i].set(px+tmp2.x*u*u,py+tmp2.y*u*u,pz);const st=1.62/TS;an=lerp(-.2,1.72,smooth(u*1.35))-.95*smooth((u-.62)/.38);yaw=.62+Math.sin(S.tp-u*2.9)*amp*(.35+u*1.5);px+=Math.cos(an)*Math.sin(yaw)*st;py+=Math.sin(an)*st;pz-=Math.cos(an)*Math.cos(yaw)*st*.45}
  tail.update(pts,u=>.098*(1-u*.12)*(1+.12*Math.sin(clamp((u-.6)/.4)*PI))*(u>.93?Math.sqrt(Math.max(.0004,1-Math.pow((u-.93)/.07,2))):1)*(u<.04?.8+5*u:1));
  cs.material.opacity=clamp(1-Math.abs(y.x)*1.2)*.9;
 };
 return api}
