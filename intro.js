// Intro: a rose stem grows up the screen, its calyx swells and red petals emerge into a
// tight spiral bud; on tap the bud turns to the viewer, blooms to fill the screen, then
// rushes through the camera to reveal the page.
// v2: high-poly petals with painted velvet texture + normal map, translucent edges,
// inner-face darkening, veined two-tone leaves, textured stem, curved thorns, fuzzy sepals.
import * as THREE from 'three';

const PI=Math.PI,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
const outCubic=t=>{t=clamp(t);return 1-Math.pow(1-t,3)};
const inCubic=t=>{t=clamp(t);return t*t*t};
const backOut=t=>{t=clamp(t);const c=1.9;return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2)};
const elastic=t=>t<=0?0:t>=1?1:Math.pow(2,-10*t)*Math.sin((t*10-.75)*2.0944)+1;
const rng=seed=>{let s=seed;return()=>{s=(s*16807)%2147483647;return (s-1)/2147483646}};
const v3s=c=>`vec3(${c.r.toFixed(3)},${c.g.toFixed(3)},${c.b.toFixed(3)})`;

// ================= procedural textures (shared, 512px max) =================
function mkCanvas(n){const c=document.createElement('canvas');c.width=c.height=n;return c}
function normalFromHeight(hc,str){const n=hc.width,src=hc.getContext('2d').getImageData(0,0,n,n).data,out=mkCanvas(n),oc=out.getContext('2d'),img=oc.createImageData(n,n),d=img.data;
 const H=(x,y)=>src[((((y%n)+n)%n)*n+(((x%n)+n)%n))*4];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const dx=(H(x+1,y-1)+2*H(x+1,y)+H(x+1,y+1)-H(x-1,y-1)-2*H(x-1,y)-H(x-1,y+1))/255,dy=(H(x-1,y+1)+2*H(x,y+1)+H(x+1,y+1)-H(x-1,y-1)-2*H(x,y-1)-H(x+1,y-1))/255;
  let nx=-dx*str,ny=dy*str,nz=1;const l=Math.hypot(nx,ny,nz);const k=(y*n+x)*4;d[k]=(nx/l*.5+.5)*255;d[k+1]=(ny/l*.5+.5)*255;d[k+2]=(nz/l*.5+.5)*255;d[k+3]=255}
 oc.putImageData(img,0,0);const t=new THREE.CanvasTexture(out);t.colorSpace=THREE.NoColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;return t}
function blob(x,cx,cy,r,col){const g=x.createRadialGradient(cx,cy,0,cx,cy,r);g.addColorStop(0,col);g.addColorStop(1,col.replace(/[\d.]+\)$/,'0)'));x.fillStyle=g;x.fillRect(cx-r,cy-r,r*2,r*2)}

function petalTextures(){
 const N=512,R=rng(7);
 // vein paths fan out from the petal base (canvas bottom = petal base, top = tip)
 const veins=[];for(let i=0;i<110;i++){const f=(i+R()*.6)/110,ex=f*N,sx=N*.5+(f-.5)*N*.22;veins.push({sx,ex,cx:lerp(sx,ex,.35)+(R()-.5)*30,ey:R()*N*.12,w:.6+R()*1.6,a:.4+R()*.6})}
 const c=mkCanvas(N),x=c.getContext('2d');
 const g=x.createLinearGradient(0,0,0,N);
 [[0,'#ff9aa0'],[.08,'#ff6b7c'],[.24,'#ef3149'],[.48,'#c9142f'],[.72,'#8e0a20'],[.9,'#52040f'],[1,'#2c0208']].forEach(([s,cl])=>g.addColorStop(s,cl));
 x.fillStyle=g;x.fillRect(0,0,N,N);
 // soft mottling
 for(let i=0;i<260;i++){const cx=R()*N,cy=R()*N,r=12+R()*60;x.globalCompositeOperation=R()<.55?'multiply':'screen';
  blob(x,cx,cy,r,R()<.55?`rgba(110,0,25,${.05+R()*.08})`:`rgba(255,150,165,${.04+R()*.07})`)}
 // light catching the rolled edges and the lip
 x.globalCompositeOperation='screen';
 const eg=x.createLinearGradient(0,0,N,0);eg.addColorStop(0,'rgba(255,140,150,.55)');eg.addColorStop(.16,'rgba(255,140,150,0)');eg.addColorStop(.84,'rgba(255,140,150,0)');eg.addColorStop(1,'rgba(255,140,150,.55)');
 x.fillStyle=eg;x.fillRect(0,0,N,N*.75);
 const tg=x.createLinearGradient(0,0,0,N*.25);tg.addColorStop(0,'rgba(255,190,190,.45)');tg.addColorStop(1,'rgba(255,190,190,0)');x.fillStyle=tg;x.fillRect(0,0,N,N*.25);
 // veins: dark streaks with a faint light shoulder
 veins.forEach(v=>{x.globalCompositeOperation='multiply';x.strokeStyle=`rgba(95,0,24,${.22*v.a})`;x.lineWidth=v.w;x.beginPath();x.moveTo(v.sx,N);x.quadraticCurveTo(v.cx,N*.45,v.ex,v.ey);x.stroke();
  x.globalCompositeOperation='screen';x.strokeStyle=`rgba(255,160,170,${.1*v.a})`;x.lineWidth=v.w*.8;x.beginPath();x.moveTo(v.sx+2,N);x.quadraticCurveTo(v.cx+2.5,N*.45,v.ex+2.5,v.ey);x.stroke()});
 x.globalCompositeOperation='source-over';
 const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
 // height: veins as soft ridges + fine velvet grain
 const h=mkCanvas(N),hx=h.getContext('2d');hx.fillStyle='#808080';hx.fillRect(0,0,N,N);
 for(let i=0;i<9000;i++){const v=R()<.5?0:255;hx.fillStyle=`rgba(${v},${v},${v},.07)`;hx.fillRect(R()*N,R()*N,1+R()*2,1+R()*2)}
 veins.forEach(v=>{[[v.w*4,.1],[v.w*1.8,.22]].forEach(([w,a])=>{hx.strokeStyle=`rgba(255,255,255,${a*v.a})`;hx.lineWidth=w;hx.beginPath();hx.moveTo(v.sx,N);hx.quadraticCurveTo(v.cx,N*.45,v.ex,v.ey);hx.stroke()})});
 return {map,normal:normalFromHeight(h,2.2)};
}
function leafTextures(){
 const N=512,R=rng(19),c=mkCanvas(N),x=c.getContext('2d');
 const g=x.createLinearGradient(0,N,0,0);g.addColorStop(0,'#1d5e2a');g.addColorStop(.5,'#2f8a3c');g.addColorStop(1,'#4aa553');x.fillStyle=g;x.fillRect(0,0,N,N);
 for(let i=0;i<200;i++){x.globalCompositeOperation=R()<.5?'multiply':'screen';blob(x,R()*N,R()*N,10+R()*50,R()<.5?`rgba(20,60,25,${.06+R()*.08})`:`rgba(170,230,140,${.04+R()*.06})`)}
 x.globalCompositeOperation='source-over';
 const h=mkCanvas(N),hx=h.getContext('2d');hx.fillStyle='#808080';hx.fillRect(0,0,N,N);
 for(let i=0;i<6000;i++){const v=R()<.5?60:200;hx.fillStyle=`rgba(${v},${v},${v},.08)`;hx.fillRect(R()*N,R()*N,1+R()*2,1+R()*2)}
 const stroke=(ctx,col,w,path)=>{ctx.strokeStyle=col;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();path(ctx);ctx.stroke()};
 // midrib
 const mid=ctx=>{ctx.moveTo(N/2,N);ctx.lineTo(N/2,0)};
 stroke(x,'rgba(190,235,150,.75)',7,mid);stroke(x,'rgba(225,250,190,.6)',2.5,mid);stroke(hx,'rgba(0,0,0,.55)',10,mid);stroke(hx,'rgba(255,255,255,.35)',3,mid);
 // side veins, curving up towards the margin, with finer branches
 for(let k=0;k<11;k++){const y0=N*(.95-k*.083);[-1,1].forEach(s=>{const p=ctx=>{ctx.moveTo(N/2,y0);ctx.quadraticCurveTo(N/2+s*N*.22,y0-N*.05,N/2+s*N*.49,y0-N*.16)};
  stroke(x,'rgba(175,225,140,.55)',2.6,p);stroke(hx,'rgba(0,0,0,.45)',5,p);
  for(let b=0;b<3;b++){const bx=N/2+s*N*(.12+b*.11),by=y0-N*(.03+b*.04),q=ctx=>{ctx.moveTo(bx,by);ctx.lineTo(bx+s*N*.03,by-N*.07);};stroke(x,'rgba(160,215,130,.3)',1.2,q);stroke(hx,'rgba(0,0,0,.25)',2,q)}})}
 const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
 return {map,normal:normalFromHeight(h,2.6)};
}
function radialTex(inner,outer){const c=mkCanvas(256),x=c.getContext('2d');
 const g=x.createRadialGradient(128,128,0,128,128,128);g.addColorStop(0,inner);g.addColorStop(.55,inner);g.addColorStop(1,outer);x.fillStyle=g;x.fillRect(0,0,256,256);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}

// ================= shading =================
// velvet petals: fresnel rim + sheen, darker inner face, light bleeding through thin edges
function petalShader(mat,rimCol,key){mat.onBeforeCompile=s=>{
 s.fragmentShader=s.fragmentShader
  .replace('#include <color_fragment>','#include <color_fragment>\n if(!gl_FrontFacing){diffuseColor.rgb*=vec3(.93,.85,.88);}')
  .replace('#include <opaque_fragment>',`{vec3 V=normalize(vViewPosition);float nv=clamp(abs(dot(normal,V)),0.,1.);
   float fr=pow(1.-nv,2.2);outgoingLight+=mix(diffuseColor.rgb,${v3s(rimCol)},.5)*fr*.32;
   #ifdef USE_MAP
   vec2 uvp=vMapUv;float edge=max(smoothstep(.55,1.,uvp.y),smoothstep(.3,.5,abs(uvp.x-.5)));
   #else
   float edge=.5;
   #endif
   float thin=pow(1.-nv,1.3)*edge;outgoingLight+=diffuseColor.rgb*vec3(1.,.42,.40)*thin*.55;}
   #include <opaque_fragment>`)};mat.customProgramCacheKey=()=>'petal2'+key;return mat}
// leaves: glossier darker top, lighter matte underside, soft rim
function leafShader(mat,key){mat.onBeforeCompile=s=>{
 s.fragmentShader=s.fragmentShader
  .replace('#include <color_fragment>','#include <color_fragment>\n if(!gl_FrontFacing){float l=dot(diffuseColor.rgb,vec3(.3,.59,.11));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(l),.35)*1.45+vec3(.02,.05,.0);}')
  .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=gl_FrontFacing?roughnessFactor*.55:min(1.,roughnessFactor*1.2);')
  .replace('#include <opaque_fragment>',`{float fr=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.4);outgoingLight+=mix(diffuseColor.rgb,vec3(.8,1.,.65),.5)*fr*.28;}
   #include <opaque_fragment>`)};mat.customProgramCacheKey=()=>'leaf2'+key;return mat}
function fuzzShader(mat,key){mat.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
 `{float fr=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),1.5);outgoingLight+=mix(diffuseColor.rgb,vec3(.85,1.,.75),.6)*fr*.5;}
 #include <opaque_fragment>`)};mat.customProgramCacheKey=()=>'fuzz2'+key;return mat}

// ================= geometry =================
// petal: plane bent into a cupped petal with rounded rolled lip; morph 0 = opened/curled-back
function petalGeo(w,h,seg,ri){
 const g=new THREE.PlaneGeometry(1,1,seg,seg),pos=g.attributes.position,n=pos.count;
 const A=new Float32Array(n*3),B=new Float32Array(n*3),C=new Float32Array(n*3);
 const f=(u,v,cup,curl,roll,lip,o,i)=>{const au=Math.abs(2*u);
  const wid=w*((ri<6?.1:.38)+(ri<6?.9:.62)*Math.pow(Math.sin(PI*(.07+.86*v)),ri<6?.5:.38));
  o[i]=u*wid;
  o[i+1]=v*h*(1-.16*Math.pow(au,2.4)*Math.pow(v,3.5))-h*.025*Math.pow(1-u*u*4,6)*Math.pow(v,10);
  o[i+2]=-cup*4*u*u*wid*.5*(.25+.75*v)+curl*h*Math.pow(v,2.6)+roll*Math.pow(au,2.6)*Math.pow(v,1.3)*wid*.7+lip*h*Math.pow(smooth((v-.72)/.28),2)*(.7+.3*au)};
 const rr=Math.min(ri,5),inner=ri<6?.5+ri*.1:1;
 for(let i=0;i<n;i++){const u=pos.getX(i),v=pos.getY(i)+.5;
  if(ri<6){f(u,v,1.1,.0+rr*.035,.05+rr*.05,.02+rr*.012,A,i*3);f(u,v,.42,.24+rr*.02,.48+rr*.04,.1+rr*.02,B,i*3)}
  else{f(u,v,.85,.12,.25,.06,A,i*3);f(u,v,.32,.08,.22,.07,B,i*3)}
  // fake AO toward the heart of the flower + brighter rolled edges
  const ao=(.32+.68*Math.pow(v,.5))*inner,edge=1+.14*Math.pow(Math.abs(2*u),5)*v+.08*smooth((v-.8)/.2);
  const s=Math.min(1.1,ao*edge);C[i*3]=s;C[i*3+1]=s*.97;C[i*3+2]=s*.97}
 g.setAttribute('position',new THREE.BufferAttribute(A,3));g.setAttribute('color',new THREE.BufferAttribute(C,3));g.computeVertexNormals();
 const t=new THREE.BufferGeometry();t.setIndex(g.index);t.setAttribute('position',new THREE.BufferAttribute(B,3));t.computeVertexNormals();
 g.morphAttributes.position=[t.attributes.position];g.morphAttributes.normal=[t.attributes.normal];return g}

// leaf: serrated outline, folded at the midrib, curled and drooping tip
function leafGeo(w,h,su=20,sv=64,fold=.42,droop=.16,curl=.12,teeth=13){
 const g=new THREE.PlaneGeometry(1,1,su,sv),pos=g.attributes.position,n=pos.count,C=new Float32Array(n*3);
 for(let i=0;i<n;i++){const u=pos.getX(i),v=pos.getY(i)+.5,au=Math.abs(2*u);
  const ph=(v*teeth)%1,saw=1+.075*(Math.pow(1-ph,1.6)-.4)*smooth(v*4)*smooth((1-v)*6);
  const wid=w*Math.pow(Math.sin(PI*Math.min(1,v*1.02)),.8)*(1+.15*Math.sin(PI*v))*saw;
  pos.setXYZ(i,u*wid+Math.sin(v*PI)*.03*h*curl,v*h,-fold*Math.abs(u)*wid+droop*h*v*v+curl*u*u*wid*2.2);
  const s=.68+.32*v+.2*Math.pow(1-au,14)-.12*Math.pow(au,4);C[i*3]=s;C[i*3+1]=s;C[i*3+2]=s}
 g.setAttribute('color',new THREE.BufferAttribute(C,3));g.computeVertexNormals();return g}

// curved, tapered thorn with a reddish tip
function thornGeo(){const g=new THREE.ConeGeometry(.032,.12,18,10),p=g.attributes.position,C=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++){const y=p.getY(i)+.06,k=y/.12;p.setX(i,p.getX(i)+.035*k*k);
  const c=new THREE.Color().lerpColors(new THREE.Color(0x4f7d33),new THREE.Color(0x8a2418),smooth(k*1.2));C.set([c.r,c.g,c.b],i*3)}
 g.setAttribute('color',new THREE.BufferAttribute(C,3));g.translate(0,.05,0);g.computeVertexNormals();return g}

// tube rebuilt in place every frame (stem) — with uvs and node colouring
function dynTube(segs,radial,mat,nodes){
 const n=(segs+1)*(radial+1),pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),uv=new Float32Array(n*2),idx=[];
 for(let i=0;i<segs;i++)for(let j=0;j<radial;j++){const a=i*(radial+1)+j,b=a+radial+1;idx.push(a,b,a+1,b,b+1,a+1)}
 const base=new THREE.Color(),node=new THREE.Color(0x7a3550),c=new THREE.Color();
 for(let i=0;i<=segs;i++){const u=i/segs;let nd=0;nodes.forEach(q=>{nd=Math.max(nd,Math.exp(-Math.pow((u-q)/.018,2)))});
  base.setRGB(.55+.3*u,.62+.38*u,.55+.3*u);
  for(let j=0;j<=radial;j++){const a=j/radial,str=.9+.1*Math.sin(a*PI*2*7),side=.86+.14*Math.cos(a*PI*2);
   c.copy(base).multiplyScalar(str*side).lerp(node,nd*.55);const k=i*(radial+1)+j;col.set([c.r,c.g,c.b],k*3);uv.set([a,u*7],k*2)}}
 const g=new THREE.BufferGeometry();g.setIndex(idx);
 g.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('normal',new THREE.BufferAttribute(nor,3).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;
 const T=new THREE.Vector3(),N=new THREE.Vector3(),B=new THREE.Vector3(),d=new THREE.Vector3(),nn=new THREE.Vector3();
 mesh.update=(pts,rad)=>{N.set(0,0,1);
  for(let i=0;i<=segs;i++){const p=pts[i];T.subVectors(pts[Math.min(segs,i+1)],pts[Math.max(0,i-1)]);if(T.lengthSq()<1e-12)T.set(0,1,0);T.normalize();
   N.addScaledVector(T,-N.dot(T));if(N.lengthSq()<1e-6)N.set(1,0,0);N.normalize();B.crossVectors(T,N);const r=rad(i/segs);
   for(let j=0;j<=radial;j++){const a=j/radial*PI*2,ca=Math.cos(a),sa=Math.sin(a),k=(i*(radial+1)+j)*3;
    d.copy(N).multiplyScalar(ca*r).addScaledVector(B,sa*r);pos[k]=p.x+d.x;pos[k+1]=p.y+d.y;pos[k+2]=p.z+d.z;
    nn.copy(N).multiplyScalar(ca).addScaledVector(B,sa);nor[k]=nn.x;nor[k+1]=nn.y;nor[k+2]=nn.z}}
  g.attributes.position.needsUpdate=true;g.attributes.normal.needsUpdate=true};
 return mesh}

// rings: 0-5 form the bud; 6-8 are the large outer petals that appear on tap and cover the screen
const RINGS=[{n:3,w:.2,h:.34,r:.03,c:-.46,o:.15},{n:5,w:.27,h:.38,r:.07,c:-.4,o:.45},{n:6,w:.33,h:.41,r:.11,c:-.33,o:.72},
 {n:8,w:.39,h:.43,r:.15,c:-.25,o:1.0},{n:9,w:.45,h:.45,r:.19,c:-.16,o:1.22},{n:11,w:.5,h:.46,r:.23,c:-.06,o:1.42},
 {n:9,w:.85,h:1.0,r:.27,c:.5,o:1.5},{n:11,w:1.15,h:1.4,r:.32,c:.6,o:1.55},{n:13,w:1.5,h:1.9,r:.37,c:.7,o:1.6}];
const BUD_RINGS=6;
// per-ring tint over the painted texture: deep in the heart, brighter outside
const RING_TINT=[0x9a3a48,0xb04a58,0xc85a68,0xdc7480,0xec8a94,0xf7a0a8,0xffc4c8,0xffd0d2,0xffdcdc];

export function createIntro({camera,scene}){
 const D=5;
 const root=new THREE.Group();root.position.set(0,0,-D);camera.add(root);

 // ---------- textures ----------
 const PT=petalTextures(),LT=leafTextures();
 const stemNormal=PT.normal.clone();stemNormal.repeat.set(2,1);stemNormal.needsUpdate=true;

 // ---------- materials (matte velvet, rich detail) ----------
 const stemMat=fuzzShader(new THREE.MeshStandardMaterial({color:0x3f9a4a,vertexColors:true,roughness:.6,normalMap:stemNormal,normalScale:new THREE.Vector2(.5,.5),transparent:true}),'stem');
 const leafMat=leafShader(new THREE.MeshStandardMaterial({color:0xd8f0d0,map:LT.map,normalMap:LT.normal,normalScale:new THREE.Vector2(.9,.9),vertexColors:true,roughness:.62,side:THREE.DoubleSide,transparent:true}),'leaf');
 const sepalMat=fuzzShader(new THREE.MeshStandardMaterial({color:0xa8d0a0,map:LT.map,normalMap:LT.normal,normalScale:new THREE.Vector2(1.4,1.4),vertexColors:true,roughness:.8,side:THREE.DoubleSide,transparent:true}),'sepal');
 const petioleMat=new THREE.MeshStandardMaterial({color:0x3a8f45,roughness:.65,transparent:true});
 const thornMat=new THREE.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.5,transparent:true});
 const ringMats=RINGS.map((R,i)=>[0,1,2].map(k=>{const c=new THREE.Color(RING_TINT[i]).offsetHSL((k-1)*.008,0,(k-1)*.035);
  return petalShader(new THREE.MeshPhysicalMaterial({color:c,map:PT.map,normalMap:PT.normal,normalScale:new THREE.Vector2(.55,.55),vertexColors:true,roughness:.68,
   sheen:.9,sheenColor:new THREE.Color(0xff7d90),sheenRoughness:.5,clearcoat:0,envMapIntensity:.45,side:THREE.DoubleSide}),new THREE.Color(0xffc7d0),'r')}));
 const petalMats=ringMats.flat();
 const fadeMats=[stemMat,leafMat,sepalMat,thornMat,petioleMat];

 // ---------- stem ----------
 const stemG=new THREE.Group();root.add(stemG);
 const THORNS=[.2,.36,.5,.64,.8],LEAVES=[{u:.3,side:1,s:1},{u:.5,side:-1,s:1.12},{u:.7,side:1,s:.9}];
 const SEG=110,stem=dynTube(SEG,26,stemMat,[...THORNS,...LEAVES.map(l=>l.u)]);stemG.add(stem);
 const pts=Array.from({length:SEG+1},()=>new THREE.Vector3());
 const geom={baseY:-3,tipY:.55,amp:.32};
 const curve=(u,t,out)=>{const y=lerp(geom.baseY,geom.tipY,u);
  const x=geom.amp*Math.sin(u*PI*2)*(1-.55*u)+Math.sin(t*1.25+u*2.2)*.045*u;
  return out.set(x,y,-.12*Math.sin(u*PI))};
 const tG=thornGeo();
 const thorns=THORNS.map((u,i)=>{const m=new THREE.Mesh(tG,thornMat);m.userData={u,side:i%2?1:-1};stemG.add(m);return m});
 const leafG=leafGeo(.2,.46);
 const petG=new THREE.CylinderGeometry(.011,.017,.11,14,4);
 const leaves=LEAVES.map(L=>{
  const piv=new THREE.Group(),m=new THREE.Mesh(leafG,leafMat);
  const pet=new THREE.Mesh(petG,petioleMat);pet.position.y=.03;piv.add(pet);m.position.y=.07;piv.add(m);
  // a smaller pair of leaflets lower on the petiole, like a real rose leaf
  [-1,1].forEach(s=>{const lf=new THREE.Mesh(leafG,leafMat);lf.scale.setScalar(.55);lf.position.set(s*.015,.02,0);lf.rotation.set(0,0,s*1.05);piv.add(lf)});
  piv.userData=L;stemG.add(piv);return piv});

 // ---------- head: calyx + sepals + rose ----------
 const head=new THREE.Group();root.add(head);
 const glowT=radialTex('rgba(255,236,214,.55)','rgba(255,236,214,0)');
 const glow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:glowT,transparent:true,depthWrite:false,opacity:0,toneMapped:false}));
 glow.position.z=-.6;glow.visible=false;root.add(glow);
 const rose=new THREE.Group();head.add(rose);
 const calyxG=new THREE.SphereGeometry(.088,48,32);
 {const p=calyxG.attributes.position,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const y=p.getY(i)/.088,s=.62+.3*(y*.5+.5)+.05*Math.sin(Math.atan2(p.getZ(i),p.getX(i))*5);c.set([s,s,s],i*3)}calyxG.setAttribute('color',new THREE.BufferAttribute(c,3))}
 const calyx=new THREE.Mesh(calyxG,sepalMat);calyx.scale.set(1,.82,1);rose.add(calyx);
 const sepGeo=leafGeo(.1,.46,12,40,.55,.35,.2,0);
 const sepals=Array.from({length:5},(_,k)=>{const p=new THREE.Group();p.rotation.y=k/5*PI*2+.3;const m=new THREE.Mesh(sepGeo,sepalMat);m.position.set(0,-.02,.05);p.add(m);rose.add(p);return m});
 const bloom=new THREE.Group();rose.add(bloom);
 const backdrop=new THREE.Mesh(new THREE.CircleGeometry(1,96),new THREE.MeshBasicMaterial({map:radialTex('#5c0412','#a20e26'),transparent:true,depthWrite:true}));
 backdrop.rotation.x=-PI/2;backdrop.position.y=-.02;backdrop.scale.setScalar(.001);bloom.add(backdrop);
 let gidx=0;
 const rings=RINGS.map((R,ri)=>{const grp=new THREE.Group();bloom.add(grp);const geo=petalGeo(R.w,R.h,ri<BUD_RINGS?42:34,ri);const ps=[];
  for(let i=0;i<R.n;i++){const jit=Math.sin(i*12.9+ri*7.3),jit2=Math.sin(i*4.1+ri*2.7);
   const piv=new THREE.Group();piv.rotation.y=i/R.n*PI*2+ri*2.39996+jit*.12;piv.position.y=ri<BUD_RINGS?(BUD_RINGS-ri)*.026:(8-ri)*.03+i*.012;
   const m=new THREE.Mesh(geo,ringMats[ri][(gidx++)%3]);m.position.z=R.r*(1+.2*i/R.n);m.rotation.x=R.c+(ri<BUD_RINGS?.05:.12)*i/R.n;m.rotation.z=jit2*.05;m.scale.set(1+jit*.05,1+jit2*.05,1);
   piv.add(m);grp.add(piv);ps.push({m,j:jit*.04+jit2*.03,sh:(ri<BUD_RINGS?.05:.12)*i/R.n})}
  return {grp,R,ri,ps}});

 // ---------- scratch (no per-frame allocation) ----------
 const v1=new THREE.Vector3(),v2=new THREE.Vector3(),v3=new THREE.Vector3(),tip=new THREE.Vector3(),tan=new THREE.Vector3();
 const Y=new THREE.Vector3(0,1,0),q1=new THREE.Quaternion(),q2=new THREE.Quaternion(),qFace=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),PI/2),qr=new THREE.Quaternion(),e=new THREE.Euler();
 let faded=false;

 const api={ready:false,covered:false,done:false,group:root,
  reset(){api.ready=false;api.covered=false;api.done=false;root.visible=true;faded=false;
   fadeMats.concat(petalMats).forEach(m=>{m.opacity=1;m.transparent=fadeMats.includes(m);m.needsUpdate=true});
   backdrop.material.opacity=1;glow.material.opacity=0},
  update(t,G,H,dt){
   if(api.done)return;
   const tapped=H>=0;if(tapped)G=Math.max(G,3);
   const halfH=D*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),halfW=halfH*camera.aspect;
   const portrait=camera.aspect<1;
   geom.baseY=-halfH-.35;geom.tipY=halfH*(portrait?.2:.12);geom.amp=Math.min(.34,halfW*.42);
   const budScale=(portrait?1.05:1.15)*Math.min(1,halfH/1.82);

   // ---- stem growth (0–1.7s) ----
   const g=Math.max(.001,outCubic(G/1.7));
   for(let i=0;i<=SEG;i++)curve(g*i/SEG,t,pts[i]);
   stem.update(pts,s=>{const u=s*g;const r=lerp(.085,.052,u);const tipT=g<.999?clamp((1-s)/.05):1;return r*(.25+.75*Math.sqrt(tipT))});
   thorns.forEach(m=>{const u=m.userData.u,k=backOut((g-u)/.12);m.visible=k>.01;if(!m.visible)return;
    curve(u,t,v1);curve(u+.01,t,v2);tan.subVectors(v2,v1).normalize();
    v3.set(-tan.y*m.userData.side,tan.x*m.userData.side,.25).normalize().addScaledVector(tan,.7).normalize();
    m.quaternion.setFromUnitVectors(Y,v3);m.position.copy(v1).addScaledVector(v3,.045);m.scale.setScalar(k)});
   leaves.forEach(p=>{const L=p.userData;const un=backOut(clamp((G-L.u*1.6-.15)/.9));
    p.visible=un>.01;if(!p.visible)return;curve(L.u,t,v1);curve(L.u+.01,t,v2);tan.subVectors(v2,v1).normalize();
    v3.set(-tan.y*L.side,tan.x*L.side,.35).normalize().addScaledVector(tan,.55).normalize();
    q1.setFromUnitVectors(Y,v3);e.set(0,L.side*lerp(1.4,.35,un)+Math.sin(t*1.6+L.u*9)*.06,0);qr.setFromEuler(e);
    p.quaternion.copy(q1).multiply(qr);p.position.copy(v1);p.scale.setScalar(un*L.s);});

   // ---- head on the tip ----
   curve(1,t,tip);curve(.98,t,v1);tan.subVectors(tip,v1).normalize();
   q1.setFromUnitVectors(Y,tan);q2.setFromAxisAngle(v2.set(1,0,0),.22);q1.multiply(q2); // lean a touch toward viewer
   const calK=backOut(clamp((G-1.25)/.6));            // calyx forms
   const emerge=clamp((G-1.85)/.85);                   // petals push out of the calyx
   const breathe=G>2.7&&!tapped?1+Math.sin(t*1.9)*.025:1;
   calyx.scale.set(calK,calK*.82,calK);calyx.visible=calK>.01;
   sepals.forEach((m,k)=>{m.visible=calK>.01;m.scale.setScalar(calK*(1+.25*emerge));m.position.z=.085+.16*smooth(emerge);m.rotation.x=lerp(.02,1.95,smooth((emerge-.25)/.75))+Math.sin(t*1.4+k)*.03});

   // ---- tap: turn to viewer, grow, bloom, fly through ----
   const turn=smooth(H/.45),grow=tapped?backOut(H/.5):0,fly=tapped?inCubic((H-.8)/1.05):0;
   const cover=Math.hypot(halfW,halfH)*1.12;
   const bigScale=cover/1.85;
   head.position.set(lerp(tip.x,0,turn),lerp(tip.y,0,turn),lerp(tip.z,0,turn)+fly*(D-.35));
   head.quaternion.slerpQuaternions(q1,qFace,turn);
   const sc=lerp(budScale*breathe,bigScale,grow)*(1+2.4*fly);head.scale.setScalar(sc);
   rose.rotation.y=t*.08+(tapped?H*.5:0);
   glow.material.opacity=tapped?.5*(1-clamp(H/.4)):.5*smooth((G-1.9)/.8)*(.85+.15*Math.sin(t*1.9));
   glow.position.set(tip.x,tip.y,-.6);glow.scale.setScalar(budScale*2.6);

   rings.forEach(({grp,R,ri,ps})=>{
    let k,open;
    if(ri<BUD_RINGS){const d=(BUD_RINGS-1-ri)*.05;k=calK*lerp(.22,1,smooth((emerge-d)/(1-d)));grp.position.y=lerp(.03,0,smooth((emerge-d)/(1-d)));
     open=tapped?elastic(clamp((H-(BUD_RINGS-1-ri)*.035)/.95)):0}
    else{k=tapped?backOut(clamp((H-.03-(ri-BUD_RINGS)*.06)/.42)):0;open=tapped?elastic(clamp((H-(8-ri)*.035)/.95)):0}
    grp.visible=k>.005;grp.scale.setScalar(Math.max(.001,k));
    ps.forEach(p=>{p.m.rotation.x=R.c+p.sh+(R.o-R.c+p.j-(ri<BUD_RINGS?0:p.sh*1.6))*open+(tapped?0:Math.sin(t*1.9+ri)*.012);p.m.morphTargetInfluences[0]=clamp(open*1.05,0,1.1)})});
   backdrop.scale.setScalar(Math.max(.001,1.7*smooth((H-.12)/.35)));backdrop.visible=tapped;

   // ---- stem falls away ----
   stemG.position.y=tapped?-inCubic(H/.6)*halfH*1.4:0;
   const so=tapped?1-clamp(H/.5):1;stemMat.opacity=leafMat.opacity=thornMat.opacity=petioleMat.opacity=so;stemG.visible=so>0;
   sepalMat.opacity=tapped?1-clamp((H-.15)/.3):1;

   api.ready=G>=2.6;api.covered=tapped&&H>=.5;
   // ---- fade out after flying through ----
   if(tapped&&H>1.3){const o=1-clamp((H-1.3)/.6);
    if(!faded){faded=true;petalMats.forEach(m=>{m.transparent=true;m.needsUpdate=true})}
    petalMats.forEach(m=>m.opacity=o);backdrop.material.opacity=o}
   if(tapped&&H>=1.95){api.done=true;root.visible=false}
  }};
 return api;
}
