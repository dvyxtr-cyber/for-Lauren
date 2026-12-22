// Background floating islands with small cats in different coats.
// export createIslands({world, catData, sfx}) -> {group, update(t,dt,T), tap(raycaster), cats}
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeVertices,mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {rim,Spring,eyeMaterial,backOut} from './kit.js';
import {EYE} from './cat.js';

const PI=Math.PI,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
const lin=v=>Math.pow(v/255,2.2);

// ---- value noise / fbm (3D) and tileable 2D fbm for the normal map ----
function hash3(x,y,z){let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,1440662683);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296}
function vnoise(x,y,z){const xi=Math.floor(x),yi=Math.floor(y),zi=Math.floor(z),xf=x-xi,yf=y-yi,zf=z-zi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf),w=zf*zf*(3-2*zf),c=(a,b,d)=>hash3(xi+a,yi+b,zi+d);
 return lerp(lerp(lerp(c(0,0,0),c(1,0,0),u),lerp(c(0,1,0),c(1,1,0),u),v),lerp(lerp(c(0,0,1),c(1,0,1),u),lerp(c(0,1,1),c(1,1,1),u),v),w)*2-1}
function fbm(x,y,z,o=4){let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*vnoise(x*f,y*f,z*f);f*=2.03;a*=.5}return s}
function vnoiseT(x,y,P){const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf),m=q=>((q%P)+P)%P,c=(a,b)=>hash3(m(xi+a),m(yi+b),7);
 return lerp(lerp(c(0,0),c(1,0),u),lerp(c(0,1),c(1,1),u),v)*2-1}
function fbmT(x,y,o=4){let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*vnoiseT(x*f,y*f,8*f);f*=2;a*=.5}return s}
const mv=g=>{g.deleteAttribute('uv');g.deleteAttribute('normal');return mergeVertices(g)};

function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}

// ---- decode cat.json part; keeps raw sRGB bytes for recolouring ----
function decode(d){const b=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;const mn=d.bb[0],mx=d.bb[1],sc=[0,1,2].map(i=>(mx[i]-mn[i])/65535);
 const de=s=>{const q=new Uint16Array(b(s)),f=new Float32Array(q.length);for(let i=0;i<q.length;i++)f[i]=mn[i%3]+q[i]*sc[i%3];return f};
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(de(d.pos),3));
 g.setIndex(new THREE.BufferAttribute(d.i32?new Uint32Array(b(d.idx)):new Uint16Array(b(d.idx)),1));
 g.computeVertexNormals();
 if(d.morph.length){g.morphAttributes.position=[];g.morphAttributes.normal=[];d.morph.forEach(m=>{const t=new THREE.BufferGeometry();t.setIndex(g.index);t.setAttribute('position',new THREE.BufferAttribute(de(m),3));t.computeVertexNormals();g.morphAttributes.position.push(t.attributes.position);g.morphAttributes.normal.push(t.attributes.normal)})}
 return {g,raw:new Uint8Array(b(d.col))}}

// ---- coats ----
const noiseP=(x,y,z)=>Math.sin(x*5.1+y*3.3)+Math.sin(z*4.7-x*2.9)+Math.sin(y*6.1+z*2.3+1.3);
const COATS=[
 {name:'grey tabby',base:[148,150,164],stripe:[72,74,88],cream:[234,234,240],pink:[245,160,182],iris:'green',lid:0x9496a4},
 {name:'black socks',base:[44,40,48],stripe:[30,27,34],cream:[248,247,250],pink:[228,122,150],iris:'amber',lid:0x2c2830,
  creamOnly:(p,part)=>part!=='head'||p.y<-.12},
 {name:'white',base:[252,250,247],stripe:[236,232,232],cream:[255,255,255],pink:[255,158,184],iris:'blue',lid:0xfaf8f6},
 {name:'cream',base:[240,212,168],stripe:[218,178,128],cream:[255,247,232],pink:[248,160,176],iris:'copper',lid:0xf0d4a8},
 {name:'tuxedo',base:[36,34,42],stripe:[36,34,42],cream:[250,250,252],pink:[236,130,158],iris:'green',lid:0x24222a,
  white:(p,part)=>part==='body'?(p.z>.18&&Math.abs(p.x)<.34&&p.y<.95)||p.y<.16:part==='arm'?p.y>.36:part==='head'?(p.y<-.06&&p.z>.2&&Math.abs(p.x)<.2):false},
 {name:'calico',base:[255,150,62],stripe:[226,110,40],cream:[255,252,248],pink:[248,150,172],iris:'amber',lid:0xf6efe6,
  patch:(p)=>{const n=noiseP(p.x,p.y,p.z);return n>.9?[255,150,62]:n<-.7?[40,36,40]:[252,250,246]}},
];
function recolour(src,coat,part,off){
 const pos=src.g.attributes.position,raw=src.raw,n=pos.count,out=new Float32Array(n*3),p=new THREE.Vector3();
 for(let i=0;i<n;i++){const r=raw[i*3],g=raw[i*3+1],b=raw[i*3+2],R=Math.max(r,1),gr=g/R,br=b/R;
  p.fromBufferAttribute(pos,i).add(off);
  let base=coat.base,stripe=coat.stripe;
  if(coat.patch){base=coat.patch(p);stripe=base.map(v=>v*.86)}
  let c;
  const wc=smooth((gr-.7)/.22)*smooth((br-.55)/.3);           // cream weight
  const isPink=br>.5&&gr<.72&&r>150, isMouth=r<160&&br>.3&&gr<.6;
  const t=clamp((gr-.44)/(.6-.44));                            // stripe->base
  let expR=lerp(226,255,t);
  c=[0,1,2].map(k=>lerp(stripe[k],base[k],t));
  let cream=coat.cream;if(coat.creamOnly&&!coat.creamOnly(p,part))cream=base;
  c=c.map((v,k)=>lerp(v,cream[k],wc));expR=lerp(expR,255,wc);
  if(coat.white&&coat.white(p,part)&&!isPink&&!isMouth)c=coat.cream.slice();
  if(isPink){c=coat.pink;expR=255}
  if(isMouth){c=coat.name==='black socks'||coat.name==='tuxedo'?[20,16,20]:[92,38,42];expR=92}
  const ao=clamp(r/expR,.4,1);
  for(let k=0;k<3;k++)out[i*3+k]=lin(c[k])*ao}
 const g=src.g.clone();g.setAttribute('color',new THREE.BufferAttribute(out,3));return g}

// ---- dynamic tube (tail) ----
function dynTube(segs,radial,mat,colorFn){
 const n=(segs+1)*(radial+1),pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),idx=[];
 for(let i=0;i<segs;i++)for(let j=0;j<radial;j++){const a=i*(radial+1)+j,b=a+radial+1;idx.push(a,a+1,b,b,a+1,b+1)}
 for(let i=0;i<=segs;i++)for(let j=0;j<=radial;j++){const c=colorFn(i/segs);col.set(c,(i*(radial+1)+j)*3)}
 const g=new THREE.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('normal',new THREE.BufferAttribute(nor,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('color',new THREE.BufferAttribute(col,3));
 const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;mesh.castShadow=true;
 const T=new THREE.Vector3(),N=new THREE.Vector3(),B=new THREE.Vector3(),d=new THREE.Vector3();
 mesh.update=(pts,rad)=>{N.set(0,0,1);
  for(let i=0;i<=segs;i++){const p=pts[i];T.subVectors(pts[Math.min(segs,i+1)],pts[Math.max(0,i-1)]).normalize();
   N.addScaledVector(T,-N.dot(T));if(N.lengthSq()<1e-6)N.set(1,0,0);N.normalize();B.crossVectors(T,N);const r=rad(i/segs);
   for(let j=0;j<=radial;j++){const a=j/radial*PI*2,ca=Math.cos(a),sa=Math.sin(a),k=(i*(radial+1)+j)*3;
    d.copy(N).multiplyScalar(ca).addScaledVector(B,sa);nor[k]=d.x;nor[k+1]=d.y;nor[k+2]=d.z;pos[k]=p.x+d.x*r;pos[k+1]=p.y+d.y*r;pos[k+2]=p.z+d.z*r}}
  g.attributes.position.needsUpdate=true;g.attributes.normal.needsUpdate=true};
 return mesh}

export function createIslands({world,catData,sfx=()=>{}}){
 const group=new THREE.Group();world.add(group);
 const matte=(c,o={})=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.82,metalness:0},o));
 const furMat=rim(new THREE.MeshPhysicalMaterial({color:0xffffff,vertexColors:true,roughness:.72,sheen:.8,sheenColor:new THREE.Color(0xfff0e0),sheenRoughness:.4}),new THREE.Color(0xfff4ea),2.4,.4);

 // ---------- islands (high-detail sculpted floating earth) ----------
 const ISL=[
  {p:[-2.3,1.2,-6.0],s:.84,r:1.05,rock:[196,170,232],top:'snow',cats:[0,5],props:['tree','gift'],seed:1.3},
  {p:[2.6,1.6,-7.4],s:.8,r:1.15,rock:[240,186,160],top:'grass',cats:[1,3],props:['cane','tree'],seed:7.1},
  {p:[-2.9,4.0,-12],s:.85,r:1.25,rock:[172,216,212],top:'snow',cats:[2],props:['tree','bush'],seed:3.7},
  {p:[2.95,4.1,-13],s:.8,r:1.2,rock:[244,212,164],top:'grass',cats:[4],props:['gift','tree'],seed:5.2},
 ];
 const islands=[],hitIsland=[],bulbSets=[],bulbG=new THREE.SphereGeometry(.045,10,8),bulbM=new THREE.MeshBasicMaterial({toneMapped:false}),bc3=new THREE.Color();
 // ---- shared textures (4 new): rock/bark detail, rock/bark normal, gift paper, star glow ----
 const rockTex=canvasTex(256,256,(x,w,h)=>{x.fillStyle='#f2f2f2';x.fillRect(0,0,w,h);
  for(let i=0;i<900;i++){const v=195+Math.floor(fbm(i*.37,i*.11,1.7)*30+Math.random()*45);x.fillStyle=`rgba(${v},${v},${v},.35)`;x.beginPath();x.ellipse(Math.random()*w,Math.random()*h,2+Math.random()*10,1+Math.random()*4,Math.random()*PI,0,PI*2);x.fill()}
  x.strokeStyle='rgba(120,100,130,.3)';for(let i=0;i<26;i++){x.lineWidth=.6+Math.random()*1.4;x.beginPath();let px=Math.random()*w,py=Math.random()*h;x.moveTo(px,py);for(let k=0;k<6;k++){px+=(Math.random()-.5)*40;py+=Math.random()*18;x.lineTo(px,py)}x.stroke()}
  for(let i=0;i<1800;i++){const v=Math.random()<.5?170:250;x.fillStyle=`rgba(${v},${v},${v},.5)`;x.fillRect(Math.random()*w,Math.random()*h,1,1)}});
 rockTex.wrapS=rockTex.wrapT=THREE.RepeatWrapping;rockTex.repeat.set(5,3);
 const rockNrm=(()=>{const N=256,c=document.createElement('canvas');c.width=c.height=N;const x=c.getContext('2d'),img=x.createImageData(N,N),hgt=new Float32Array(N*N);
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const u=i/N*8,v=j/N*8;let hv=fbmT(u,v,5);hv+=.6*Math.abs(Math.sin(v*2.3+fbmT(u*.5,v*.5,2)*3));hgt[j*N+i]=hv}
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const H=(a,b)=>hgt[((b+N)%N)*N+((a+N)%N)];const dx=(H(i+1,j)-H(i-1,j))*2.2,dy=(H(i,j+1)-H(i,j-1))*2.2;const l=Math.hypot(dx,dy,1),k=(j*N+i)*4;
   img.data[k]=(-dx/l*.5+.5)*255;img.data[k+1]=(-dy/l*.5+.5)*255;img.data[k+2]=(1/l*.5+.5)*255;img.data[k+3]=255}
  x.putImageData(img,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(5,3);return t})();
 const giftTex=canvasTex(128,128,(x,w)=>{x.fillStyle='#c9c9c9';x.fillRect(0,0,w,w);
  const star=(cx,cy,r)=>{x.beginPath();for(let i=0;i<10;i++){const a=i/10*PI*2-PI/2,rr=i%2?r*.45:r;x.lineTo(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr)}x.closePath();x.fill()};
  x.fillStyle='#ffffff';for(let j=0;j<4;j++)for(let i=0;i<4;i++){const cx=i*32+(j%2)*16+8,cy=j*32+12;if((i+j)%2)star(cx,cy,7);else{x.beginPath();x.arc(cx,cy,4,0,PI*2);x.fill()}}});
 giftTex.wrapS=giftTex.wrapT=THREE.RepeatWrapping;
 const glowTex=canvasTex(64,64,(x,w)=>{const g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(255,240,180,1)');g.addColorStop(.25,'rgba(255,210,120,.55)');g.addColorStop(1,'rgba(255,200,100,0)');x.fillStyle=g;x.fillRect(0,0,w,w)});
 const blobTex=canvasTex(64,64,(x,w)=>{const g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'rgba(40,20,60,.5)');g.addColorStop(1,'rgba(40,20,60,0)');x.fillStyle=g;x.fillRect(0,0,w,w)});
 const blobM=new THREE.MeshBasicMaterial({map:blobTex,transparent:true,depthWrite:false});const blobG=new THREE.CircleGeometry(.5,24);blobG.rotateX(-PI/2);
 // ---- materials (matte, rim-lit) ----
 const rockM=rim(new THREE.MeshStandardMaterial({vertexColors:true,map:rockTex,normalMap:rockNrm,normalScale:new THREE.Vector2(.42,.42),roughness:.92}),new THREE.Color(0xffc8ea),2.2,.42);
 const snowM=rim(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95}),new THREE.Color(0xdfe4ff),2.2,.3);
 const grassM=rim(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.88}),new THREE.Color(0xe8ffc8),2.4,.22);
 const rootM=new THREE.MeshStandardMaterial({color:0x6b4a3a,map:rockTex,normalMap:rockNrm,roughness:.9});
 const barkM=new THREE.MeshStandardMaterial({color:0x7a5038,map:rockTex,normalMap:rockNrm,normalScale:new THREE.Vector2(1.4,1.4),roughness:.9});
 const needleM=rim(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.85,side:THREE.DoubleSide}),new THREE.Color(0xd8ffd0),2.2,.25);
 const bladeM=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8,side:THREE.DoubleSide});
 const flowerM=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7});
 const pebbleM=new THREE.MeshStandardMaterial({color:0xcfc6d8,roughness:.85,map:rockTex});
 const baubleM=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.28,metalness:.35});
 const starM=new THREE.MeshBasicMaterial({color:new THREE.Color(2.4,1.9,.7),toneMapped:false});
 const glowM=new THREE.SpriteMaterial({map:glowTex,color:0xffffff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
 const wireM=new THREE.MeshStandardMaterial({color:0x2c3a2c,roughness:.6});
 const caneTex=canvasTex(64,64,(x,w,h)=>{x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#e3192b';for(let i=-w;i<w*2;i+=24){x.beginPath();x.moveTo(i,0);x.lineTo(i+12,0);x.lineTo(i+12-h,h);x.lineTo(i-h,h);x.fill()}});
 caneTex.wrapS=caneTex.wrapT=THREE.RepeatWrapping;caneTex.repeat.set(1,10);
 const bulbCols=[0xff4b4b,0xffd23f,0x46e08a,0x4fb0ff];
 const giftCols=[[0xff6f91,0xffe08a],[0x6fb7ff,0xffffff],[0xffd23f,0xe3192b],[0x8fd694,0xff5a7a]];
 const C3=(r,g,b)=>[Math.pow(r,2.2),Math.pow(g,2.2),Math.pow(b,2.2)];
 const setCols=(geo,arr)=>{geo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(arr),3))};

 // tapered tube (static)
 function taperTube(curve,segs,radial,r0,r1){const g=new THREE.TubeGeometry(curve,segs,1,radial,false),p=g.attributes.position,v=new THREE.Vector3(),c=new THREE.Vector3();
  for(let i=0;i<=segs;i++){curve.getPointAt(i/segs,c);const r=lerp(r0,r1,Math.pow(i/segs,.8));for(let j=0;j<=radial;j++){const k=i*(radial+1)+j;v.fromBufferAttribute(p,k).sub(c).multiplyScalar(r).add(c);p.setXYZ(k,v.x,v.y,v.z)}}
  g.computeVertexNormals();return g}

 // ---- island body: lathe-like displaced sphere with lip, strata, crevices ----
 function islandBody(I){const r=I.r,sd=I.seed;let g=mv(new THREE.SphereGeometry(1,window.__Q==='mobile'?72:112,window.__Q==='mobile'?40:64));
  const p=g.attributes.position,col=[],uv=new Float32Array(p.count*2),tint=I.rock.map(v=>v/255);
  for(let i=0;i<p.count;i++){const dx=p.getX(i),dy=p.getY(i),dz=p.getZ(i),v=Math.acos(clamp(dy,-1,1))/PI,az=Math.atan2(dz,dx);
   let rad,y;
   if(v<.42){const k=v/.42;rad=r*Math.sin(k*PI/2);y=.05*r*(1-k*k)}
   else if(v<.52){const k=(v-.42)/.1;rad=r*(1+.05*Math.sin(k*PI));y=-.17*r*k}
   else{const k=(v-.52)/.48;rad=r*1.03*Math.pow(1-k,.82);y=-.17*r-1.28*r*Math.pow(k,1.05)}
   const under=smooth((v-.47)/.08),ny=y/r;
   const n=fbm(dx*2.1+sd,ny*1.7,dz*2.1,5),n2=fbm(dx*5+sd,ny*5,dz*5,3);
   const st=Math.sin(ny*17+n*2.4+sd),ter=smooth((st+.2)/.8);
   rad*=1+under*(.14*n+.04*n2);rad+=under*ter*.04*r;
   const k2=clamp((v-.8)/.2);y+=under*(.06*r*fbm(dx*3,ny*3+sd,dz*3,3))-k2*.12*r*(.5+.5*n);
   p.setXYZ(i,Math.cos(az)*rad,y,Math.sin(az)*rad);
   uv[i*2]=az/(2*PI)+.5;uv[i*2+1]=-y/(r*1.6);
   // colour: soil band under lip, strata rock tinted per island, dark crevices, darker toward the bottom
   const soil=smooth((y+.3*r)/(.14*r)),band=.9+.1*Math.sign(st)*Math.min(1,Math.abs(st)*2.2),crev=.82+.18*clamp(n*1.6+.6),
    deep=.8+.2*smooth((y+1.45*r)/(1.2*r)),lipAO=1-.35*Math.exp(-Math.pow((y+.22*r)/(.1*r),2))*under;
   const rk=[lerp(.8,tint[0],.85)*band*1.08,lerp(.8,tint[1],.85)*band*1.08,lerp(.82,tint[2],.85)*band*1.08],sl=[.66,.45,.36];
   const f=crev*deep*lipAO;col.push(...C3(lerp(rk[0],sl[0],soil)*f,lerp(rk[1],sl[1],soil)*f,lerp(rk[2],sl[2],soil)*f))}
  setCols(g,col);g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.computeVertexNormals();return g}

 // cap height field shared by cap mesh, props and tufts
 const capY=(I,x,z)=>{const r=I.r,d=Math.hypot(x,z)/r;let y=.08*r+.05*r*(1-Math.min(1,d*d));
  if(I.top==='snow')y+=.075*r*smooth((d-.45)/.4)*(.55+.45*fbm(x*2.6+I.seed,0,z*2.6,3))+.012*r*fbm(x*9,1,z*9,2);
  else y+=.018*r*fbm(x*5+I.seed,0,z*5,3);
  if(d>.94)y-=Math.pow((d-.94)/.13,1.6)*.2*r;return y};
 function islandCap(I){const r=I.r,R=window.__Q==='mobile'?24:38,A=window.__Q==='mobile'?84:120,pos=[],col=[],idx=[];
  for(let i=0;i<=R;i++){const s=i/R,rr=s*r*1.075;for(let a=0;a<=A;a++){const an=a/A*PI*2,jit=1+.025*fbm(Math.cos(an)*3+I.seed,s,Math.sin(an)*3,2)*s,x=Math.cos(an)*rr*jit,z=Math.sin(an)*rr*jit;
   const y=capY(I,x,z);pos.push(x,y,z);const d=rr/r,n=fbm(x*4+I.seed,y*4,z*4,3);
   if(I.top==='snow'){const crease=clamp(.5-n*1.4),edge=smooth((d-.92)/.12),c=[lerp(1,.78,crease*.6+edge*.5),lerp(1,.8,crease*.6+edge*.5),lerp(1,.96,crease*.3+edge*.2)];col.push(...C3(...c))}
   else{const e=smooth((d-.9)/.15),c=[lerp(.6,.46,e)+.06*n,lerp(.85,.68,e)+.08*n,lerp(.46,.36,e)+.03*n];col.push(...C3(...c))}}}
  for(let i=0;i<R;i++)for(let a=0;a<A;a++){const k=i*(A+1)+a,k2=k+A+1;idx.push(k,k+1,k2,k2,k+1,k2+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));setCols(g,col);g.setIndex(idx);g.computeVertexNormals();return g}

 // snow drip / icicle-ish drop
 const dripG=(()=>{const pts=[];for(let i=0;i<=14;i++){const v=i/14;pts.push(new THREE.Vector2(Math.max(.002,.06*Math.sin(Math.pow(1-v,.6)*PI*.95)*(1-.5*v)),-v*.22))}const g=new THREE.LatheGeometry(pts,14);
  const c=[];for(let i=0;i<g.attributes.position.count;i++){const yy=-g.attributes.position.getY(i)/.22;c.push(...C3(lerp(1,.82,yy),lerp(1,.84,yy),lerp(1,.97,yy)))}setCols(g,c);return g})();
 // dangling rock
 const hangRockG=(()=>{const g=mv(new THREE.IcosahedronGeometry(1,3)),p=g.attributes.position,c=[];for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=fbm(x*2.3,y*2.3,z*2.3,4);const s=1+.22*n;p.setXYZ(i,x*s,y*s*1.25,z*s);
  const f=.6+.4*clamp(n+.6);c.push(...C3(.8*f,.7*f,.86*f))}setCols(g,c);const uvA=new Float32Array(p.count*2);for(let i=0;i<p.count;i++){uvA[i*2]=Math.atan2(p.getZ(i),p.getX(i))/(2*PI)+.5;uvA[i*2+1]=p.getY(i)*.4+.5}g.setAttribute('uv',new THREE.BufferAttribute(uvA,2));g.computeVertexNormals();return g})();

 // ---- grass tufts / flowers / pebbles (instanced) ----
 const tuftG=(()=>{const parts=[];for(let b=0;b<7;b++){const g=new THREE.PlaneGeometry(.022,.16,1,5),p=g.attributes.position,c=[];const lean=.25+Math.random()*.45,len=.7+Math.random()*.5;
   for(let i=0;i<p.count;i++){const yy=(p.getY(i)+.08)/.16,x=p.getX(i)*(1-yy*.85);p.setXYZ(i,x,yy*.16*len,lean*yy*yy*.12);const s=.45+.55*yy;c.push(...C3(.28*s+.05,.62*s+.1,.25*s+.05))}
   setCols(g,c);g.rotateY(b/7*PI*2+Math.random()*.4);g.translate(Math.cos(b)*.02,0,Math.sin(b)*.02);parts.push(g)}const m=mergeGeometries(parts);m.computeVertexNormals();return m})();
 const flowerG=(()=>{const parts=[];for(let i=0;i<6;i++){const p=new THREE.SphereGeometry(.03,8,6);p.scale(.4,.12,1);p.translate(0,.05,.034);p.rotateY(i/6*PI*2);const g=p.toNonIndexed();setCols(g,new Array(g.attributes.position.count).fill(0).flatMap(()=>[1,1,1]));parts.push(g)}
  const stem=new THREE.CylinderGeometry(.004,.004,.05,4).toNonIndexed();stem.translate(0,.025,0);setCols(stem,new Array(stem.attributes.position.count).fill(0).flatMap(()=>C3(.25,.55,.25)));
  const c=new THREE.SphereGeometry(.018,8,6).toNonIndexed();c.scale(1,.6,1);c.translate(0,.055,0);setCols(c,new Array(c.attributes.position.count).fill(0).flatMap(()=>C3(1,.78,.15)));
  return mergeGeometries([...parts,stem,c].map(g=>{g.deleteAttribute('uv');return g}))})();
 const pebbleG=(()=>{const g=mv(new THREE.IcosahedronGeometry(.04,2)),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),s=1+.25*fbm(x*30,y*30,z*30,2);p.setXYZ(i,x*s*1.3,y*s*.6,z*s)}g.computeVertexNormals();return g})();

 // ---- trees ----
 function tierGeo(R,H,lumps,sd,snowy){const A=window.__Q==='mobile'?60:84,S=window.__Q==='mobile'?10:14,pos=[],col=[],idx=[];
  for(let s=0;s<=S;s++){const k=s/S;for(let a=0;a<=A;a++){const an=a/A*PI*2,ca=Math.cos(an),sa=Math.sin(an);
   const clump=Math.pow(Math.max(0,Math.sin(an*lumps+sd)),2.2),jag=vnoise(ca*7+sd,k*4,sa*7),nd=fbm(ca*3+sd,k*2,sa*3,3);
   const rr=R*k*(1+.2*clump*k+.07*jag*k);let y=-H*Math.pow(k,1.2)-.28*H*clump*k*k+.05*H*nd;
   let c=[lerp(.08,.3,k)+.07*clump*k,lerp(.27,.62,k)+.1*clump*k,lerp(.2,.4,k)+.04*clump*k];
   const shade=.6+.4*k;c=c.map(v=>v*shade);
   if(snowy&&k>.42&&nd+.35*clump>.05){const sn=smooth((nd+.35*clump-.05)/.25)*smooth((k-.42)/.2);c=[lerp(c[0],.95,sn),lerp(c[1],.96,sn),lerp(c[2],1,sn)];y+=.035*H*sn}
   pos.push(ca*rr,y,sa*rr);col.push(...C3(...c))}}
  for(let s=0;s<S;s++)for(let a=0;a<A;a++){const k=s*(A+1)+a,k2=k+A+1;idx.push(k,k+1,k2,k2,k+1,k2+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));setCols(g,col);g.setIndex(idx);g.computeVertexNormals();return g}
 const tierCache={};
 const starG=(()=>{const sh=new THREE.Shape();for(let i=0;i<10;i++){const a=i/10*PI*2+PI/2,rr=i%2?.035:.085;const x=Math.cos(a)*rr,y=Math.sin(a)*rr;i?sh.lineTo(x,y):sh.moveTo(x,y)}sh.closePath();
  const g=new THREE.ExtrudeGeometry(sh,{depth:.02,bevelEnabled:true,bevelThickness:.012,bevelSize:.01,bevelSegments:3});g.center();return g})();
 const baubleG=new THREE.SphereGeometry(.034,10,8);
 function makeTree(snowy,sd){const t=new THREE.Group();
  const trunkCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(0,0,0),new THREE.Vector3(.01,.2,0),new THREE.Vector3(-.01,.5,.01),new THREE.Vector3(0,1.1,0)]);
  const tr=new THREE.Mesh(taperTube(trunkCurve,24,12,.075,.025),barkM);t.add(tr);
  const tiers=6,edges=[];
  for(let j=0;j<tiers;j++){const k=j/(tiers-1),R=lerp(.5,.13,k),H=lerp(.3,.2,k),key=(snowy?'s':'g')+j;
   if(!tierCache[key])tierCache[key]=tierGeo(R,H,lerp(11,6,k)|0,j*1.7,snowy);
   const m=new THREE.Mesh(tierCache[key],needleM);const y=.42+j*.17+H;m.position.y=y;m.rotation.y=sd+j*.9;t.add(m);edges.push({y:y-H*.9,R:R*.92})}
  const tip=new THREE.Mesh(new THREE.ConeGeometry(.05,.16,16),needleM);tip.geometry.setAttribute('color',new THREE.Float32BufferAttribute(Array.from({length:tip.geometry.attributes.position.count},()=>[.015,.09,.03]).flat(),3));tip.position.y=1.485;t.add(tip);
  const star=new THREE.Mesh(starG,starM);star.position.y=tip.position.y+.12;t.add(star);
  const glow=new THREE.Sprite(glowM);glow.scale.setScalar(.42);glow.position.copy(star.position);t.add(glow);t.userData.star=star;t.userData.glow=glow;
  const bb=new THREE.InstancedMesh(baubleG,baubleM,16),o=new THREE.Object3D(),cc=new THREE.Color(),bc=[0xe3192b,0xffd23f,0x4fb0ff,0xff7ac0,0xffffff];
  for(let i=0;i<16;i++){const e=edges[i%5],a=i*2.4+sd;o.position.set(Math.cos(a)*e.R,e.y,Math.sin(a)*e.R);o.updateMatrix();bb.setMatrixAt(i,o.matrix);bb.setColorAt(i,cc.set(bc[i%5]))}
  t.add(bb);t.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true}});star.castShadow=false;return t}
 const bushG=(()=>{const g=mv(new THREE.IcosahedronGeometry(.34,4)),p=g.attributes.position,c=[];
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=fbm(x*7,y*7,z*7,4),cl=Math.pow(Math.abs(vnoise(x*14,y*14,z*14)),.6),s=1+.16*n+.06*cl;p.setXYZ(i,x*s,Math.max(y*s*.85,-.06),z*s);
   const up=y/.34,sn=smooth((up-.15+.3*n)/.25);const sh=.55+.45*clamp(n+.6);c.push(...C3(lerp(.16*sh,.97,sn),lerp(.45*sh,.98,sn),lerp(.25*sh,1,sn)))}
  setCols(g,c);g.computeVertexNormals();return g})();
 function makeGift(a,b){const gb=new THREE.Group(),box=new THREE.Mesh(new RoundedBoxGeometry(.3,.26,.3,5,.045),new THREE.MeshStandardMaterial({color:a,map:giftTex,roughness:.75}));gb.add(box);
  const rb=new THREE.MeshStandardMaterial({color:b,roughness:.45,metalness:.1}),r1=new THREE.Mesh(new RoundedBoxGeometry(.31,.27,.055,3,.02),rb),r2=r1.clone();r2.rotation.y=PI/2;gb.add(r1,r2);
  [-1,1].forEach(s=>{const l=new THREE.Mesh(new THREE.TorusGeometry(.05,.018,12,28),rb);l.position.set(s*.045,.155,0);l.rotation.set(0,PI/2,s*.55);l.scale.set(1,1.15,.55);gb.add(l);
   const tl=new THREE.Mesh(new THREE.PlaneGeometry(.035,.09),rb);tl.material.side=THREE.DoubleSide;tl.position.set(s*.03,.1,.03);tl.rotation.set(-.4,0,s*.5);gb.add(tl)});
  const k=new THREE.Mesh(new THREE.SphereGeometry(.026,12,10),rb);k.position.y=.15;gb.add(k);gb.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true}});return gb}

 ISL.forEach((I,ii)=>{const g=new THREE.Group();g.position.set(...I.p);g.scale.setScalar(I.s);g.userData={x:I.p[0],y:I.p[1],ph:ii*1.9,wob:-9};const r=I.r;
  const body=new THREE.Mesh(islandBody(I),rockM);body.castShadow=body.receiveShadow=true;g.add(body);
  const cap=new THREE.Mesh(islandCap(I),I.top==='snow'?snowM:grassM);cap.castShadow=cap.receiveShadow=true;g.add(cap);
  const topY=capY(I,0,0)-.005;g.userData.top=topY;
  // snow drips around the rim / hanging roots + rocks underneath
  const dripL=[],rootL=[],rockL=[];const bake=(m,L)=>{m.updateMatrix();const gg=m.geometry.clone().applyMatrix4(m.matrix);L.push(gg)};
  if(I.top==='snow')for(let k=0;k<14;k++){const a=k/14*PI*2+I.seed+Math.sin(k*3.1)*.15,d=r*1.04,m=new THREE.Mesh(dripG,snowM);m.position.set(Math.cos(a)*d,capY(I,Math.cos(a)*d,Math.sin(a)*d)+.01,Math.sin(a)*d);m.scale.setScalar(r*(.7+.6*Math.abs(Math.sin(k*2.7))));bake(m,dripL)}
  for(let k=0;k<7;k++){const a=k/7*PI*2+I.seed*.7,rr=r*(.62+.22*Math.sin(k*1.9)),y0=-.35*r-.25*r*Math.abs(Math.sin(k*1.3)),len=(.35+.3*Math.abs(Math.sin(k*2.3)))*r;
   const pts=[];for(let s=0;s<=5;s++){const u=s/5;pts.push(new THREE.Vector3(Math.cos(a)*rr*(1-.15*u)+Math.sin(u*5+k)*.05*r,y0-len*u,Math.sin(a)*rr*(1-.15*u)+Math.cos(u*4+k)*.05*r))}
   rootL.push(taperTube(new THREE.CatmullRomCurve3(pts),32,7,.035*r,.004))}
  for(let k=0;k<3;k++){const a=k*2.1+I.seed,m=new THREE.Mesh(hangRockG,rockM);const s=r*(.09+.05*k);m.scale.setScalar(s);m.position.set(Math.cos(a)*.25*r,-1.42*r-.12*r*k-s,Math.sin(a)*.25*r);bake(m,rockL);
   const tie=new THREE.Mesh(taperTube(new THREE.CatmullRomCurve3([new THREE.Vector3(Math.cos(a)*.18*r,-1.25*r,Math.sin(a)*.18*r),new THREE.Vector3(Math.cos(a)*.25*r,m.position.y+s*.8,Math.sin(a)*.25*r)]),8,5,.012*r,.008*r),rootM);rootL.push(tie.geometry)}
  const strip=gg=>{['uv','uv1'].forEach(a=>gg.hasAttribute(a)&&gg.deleteAttribute(a));return gg};
  if(dripL.length){const m=new THREE.Mesh(mergeGeometries(dripL.map(strip)),snowM);m.castShadow=true;g.add(m)}
  {const m=new THREE.Mesh(mergeGeometries(rootL),rootM);m.castShadow=true;g.add(m)}
  {const m=new THREE.Mesh(mergeGeometries(rockL),rockM);m.castShadow=true;g.add(m)}
  // grass tufts / flowers / pebbles
  const o=new THREE.Object3D(),cc=new THREE.Color();
  if(I.top==='grass'){const N=170,tu=new THREE.InstancedMesh(tuftG,bladeM,N);for(let i=0;i<N;i++){const a=Math.random()*PI*2,d=Math.sqrt(Math.random())*r*.97,x=Math.cos(a)*d,z=Math.sin(a)*d;
    o.position.set(x,capY(I,x,z)-.01,z);o.rotation.set(0,Math.random()*PI*2,0);o.scale.setScalar(.7+Math.random()*.7);o.updateMatrix();tu.setMatrixAt(i,o.matrix)}tu.receiveShadow=true;g.add(tu);
   const F=26,fl=new THREE.InstancedMesh(flowerG,flowerM,F),fc=[0xffffff,0xffd6ec,0xfff3a0,0xd2dcff];for(let i=0;i<F;i++){const a=Math.random()*PI*2,d=(.3+Math.random()*.65)*r,x=Math.cos(a)*d,z=Math.sin(a)*d;
    o.position.set(x,capY(I,x,z)-.005,z);o.rotation.set(0,Math.random()*PI,0);o.scale.setScalar(.8+Math.random()*.6);o.updateMatrix();fl.setMatrixAt(i,o.matrix);fl.setColorAt(i,cc.set(fc[i%4]))}g.add(fl)}
  {const P=14,pb=new THREE.InstancedMesh(pebbleG,pebbleM,P);for(let i=0;i<P;i++){const a=Math.random()*PI*2,d=(.55+Math.random()*.4)*r,x=Math.cos(a)*d,z=Math.sin(a)*d;
    o.position.set(x,capY(I,x,z)-.01,z);o.rotation.set(0,Math.random()*PI,0);o.scale.setScalar(.6+Math.random()*.8);o.updateMatrix();pb.setMatrixAt(i,o.matrix)}pb.castShadow=pb.receiveShadow=true;g.add(pb)}
  // props
  I.props.forEach((pr,k)=>{const side=k?1:-1,x=side*r*.52,z=-r*.35,y=capY(I,x,z);
   if(pr==='tree'){const t=makeTree(I.top==='snow',ii*2.1+k);t.position.set(x,y-.04,z);t.scale.setScalar(.95);g.add(t)}
   if(pr==='bush'){const b=new THREE.Mesh(bushG,needleM);b.position.set(x,y+.05,z);b.castShadow=b.receiveShadow=true;g.add(b);
    const b2=new THREE.Mesh(bushG,needleM);b2.position.set(x+side*-.3,y+.02,z+.2);b2.scale.setScalar(.6);b2.rotation.y=2;b2.castShadow=true;g.add(b2)}
   if(pr==='gift'){const [a,b]=giftCols[ii%4],gb=makeGift(a,b);gb.position.set(x,y+.12,z+.1);gb.rotation.y=.5*side;g.add(gb);
    const g2=makeGift(...giftCols[(ii+1)%4]);g2.scale.setScalar(.6);g2.position.set(x+side*.26,y+.07,z+.22);g2.rotation.y=-.4;g.add(g2)}
   if(pr==='cane'){const path=new THREE.CurvePath();path.add(new THREE.LineCurve3(new THREE.Vector3(0,0,0),new THREE.Vector3(0,.6,0)));
    path.add(new THREE.CubicBezierCurve3(new THREE.Vector3(0,.6,0),new THREE.Vector3(0,.8,0),new THREE.Vector3(.23,.8,0),new THREE.Vector3(.23,.6,0)));
    const c=new THREE.Mesh(new THREE.TubeGeometry(path,90,.04,16),new THREE.MeshStandardMaterial({color:0xffffff,map:caneTex,roughness:.55}));c.position.set(x,y-.05,z);c.rotation.y=.8;c.castShadow=true;g.add(c)}});
  // string lights: sagging wire + bulbs around the rim
  {const N=10,pts=[],rimR=r*1.045;for(let i=0;i<N*6;i++){const a=i/(N*6)*PI*2+ii,ph=(i%6)/6,x=Math.cos(a)*rimR,z=Math.sin(a)*rimR;pts.push(new THREE.Vector3(x,capY(I,x*.97,z*.97)-.02-.045*r*Math.sin(ph*PI),z))}
   const w=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,true),240,.007,5,true),wireM);g.add(w);
   const bs=new THREE.InstancedMesh(bulbG,bulbM,N),bo=new THREE.Object3D(),cols=[];for(let k=0;k<N;k++){const p=pts[k*6+3];bo.position.copy(p);bo.position.y-=.035;bo.scale.set(.85,1.3,.85);bo.updateMatrix();bs.setMatrixAt(k,bo.matrix);cols.push(new THREE.Color(bulbCols[k%4]));bs.setColorAt(k,cols[k])}g.add(bs);bulbSets.push({bs,cols,ph:ii})}
  body.userData.island=g;cap.userData.island=g;hitIsland.push(body,cap);group.add(g);islands.push(g)});

 // ---------- shared cat parts ----------
 const src={head:decode(catData.head_lo||catData.head),body:decode(catData.body_lo||catData.body),ear:decode(catData.ear_lo||catData.ear),arm:decode(catData.arm_lo||catData.arm)};
 const capGeo=(r,ang)=>{const g=new THREE.SphereGeometry(r,32,12,0,PI*2,0,ang);g.rotateX(PI/2);const p=g.attributes.position,uv=g.attributes.uv,R=r*Math.sin(ang);for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/R*.5+.5,p.getY(i)/R*.5+.5);return g};
 const eyeBallG=new THREE.SphereGeometry(EYE.r,22,16),lidG=new THREE.SphereGeometry(EYE.r*1.055,22,10,0,PI*2,0,PI/2);
 const IRIS={green:[0x1f7a3a,0x5fcf4a,0xe6ff9a],blue:[0x1d4f9a,0x4fa8ff,0xd8f8ff],amber:[0x8a4a08,0xf2b631,0xfff6a8],copper:[0x7a3410,0xe88a34,0xffe2ac]};
 const arcG=new THREE.TorusGeometry(.085,.016,6,20,PI),arcM=new THREE.MeshStandardMaterial({color:0x2a1216,roughness:.5});
 const goldM=new THREE.MeshStandardMaterial({color:0xffc93a,roughness:.35,metalness:.6}),redM=matte(0xd8263a,{roughness:.75}),whiteM=matte(0xfffaf2,{roughness:.95}),greenM=matte(0x2f9a5f),pinkM=matte(0xff7fae),blueM=matte(0x4f8fe8);
 const accessories=['hat','bell','scarf','bow','hat','bell'];

 // ---------- cats ----------
 const hatG=(()=>{const c=new THREE.CatmullRomCurve3([[0,0,0],[.05,.24,0],[.17,.42,-.02],[.32,.42,-.04],[.4,.3,-.05]].map(p=>new THREE.Vector3(...p))),g=taperTube(c,16,14,.3,.03);const p=g.attributes.position,v=new THREE.Vector3(),q=new THREE.Vector3();for(let i=0;i<=16;i++){c.getPointAt(i/16,q);const w=.29*Math.pow(1-i/16,.85)+.02;for(let j=0;j<=14;j++){const k=i*15+j;v.fromBufferAttribute(p,k).sub(q).setLength(w).add(q);p.setXYZ(k,v.x,v.y,v.z)}}g.computeVertexNormals();return g})();
 const hatW=(()=>{const b=new THREE.TorusGeometry(.285,.085,10,40),p=b.attributes.position;b.rotateX(PI/2);for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=1+.09*fbm(x*9,y*9,z*9,2);p.setXYZ(i,x*n,y*n*1.1,z*n)}const m=new THREE.IcosahedronGeometry(.1,3);const mm=mv(m);mm.translate(.42,.26,-.05);mm.computeVertexNormals();b.deleteAttribute('uv');b.computeVertexNormals();return mergeGeometries([b,mm])})();
 const cats=[],hitCats=[];
 const SLOTS=[];ISL.forEach((I,ii)=>I.cats.forEach((ci,k)=>SLOTS.push({ii,ci,k,n:I.cats.length})));
 SLOTS.forEach((sl,idx)=>{const coat=COATS[sl.ci],isl=islands[sl.ii],I=ISL[sl.ii];
  const cat=new THREE.Group(),bodyG=new THREE.Group();cat.add(bodyG);
  const din=-Math.sign(I.p[0]),sx=sl.n>1?din*(sl.k?.62:.02)*I.r:din*.3*I.r,sz=sl.n>1?(sl.k?.12:.32)*I.r:.2*I.r;cat.position.set(sx,isl.userData.top-.01,sz);cat.scale.setScalar(.38+(idx%3)*.025);
  cat.rotation.y=din*-.3;
  const body=new THREE.Mesh(recolour(src.body,coat,'body',new THREE.Vector3()),furMat);bodyG.add(body);
  const headG=new THREE.Group();headG.position.set(0,1.32,.04);bodyG.add(headG);
  const head=new THREE.Mesh(recolour(src.head,coat,'head',new THREE.Vector3(0,1.32,.04)),furMat);headG.add(head);
  const earGeo=recolour(src.ear,coat,'ear',new THREE.Vector3(0,1.6,0));
  const ears=[-1,1].map(s=>{const p=new THREE.Group();p.position.set(s*.335,.33,-.04);p.rotation.set(-.1,s*.22,-s*.3);headG.add(p);const m=new THREE.Mesh(earGeo,furMat);m.scale.set(s>0?-1.08:1.08,1.08,1.08);p.add(m);return p});
  const lidM=rim(new THREE.MeshPhysicalMaterial({color:coat.lid,roughness:.72,sheen:.8,sheenColor:new THREE.Color(0xfff0e0)}),new THREE.Color(0xfff4ea),2.4,.4);
  const lids=[],arcs=[],[ct,cm,cl]=IRIS[coat.iris],eyeM=eyeMaterial({top:ct,mid:cm,low:cl}),eu=eyeM.userData.u;
  [-1,1].forEach(s=>{const sock=new THREE.Group();sock.position.set(s*EYE.x,EYE.y,EYE.z);sock.rotation.y=s*.2;sock.scale.z=.84;headG.add(sock);sock.add(new THREE.Mesh(eyeBallG,eyeM));
   const l=new THREE.Mesh(lidG,lidM);sock.add(l);lids.push(l);const a=new THREE.Mesh(arcG,arcM);a.position.set(0,-.045,EYE.r*1.05);a.visible=false;sock.add(a);arcs.push(a)});
  const armG2=recolour(src.arm,coat,'arm',new THREE.Vector3(-.36,.8,.14)),pivs=[-1,1].map(sx=>{const pv=new THREE.Group(),sh=new THREE.Group();sh.position.set(sx*.36,.8,.14);sh.rotation.x=-.5;bodyG.add(sh);sh.add(pv);
   const am=new THREE.Mesh(armG2,furMat);if(sx>0)am.scale.x=-1;am.castShadow=true;pv.add(am);pv.rotation.z=sx<0?PI-.12:-(PI-.12);return pv});const armPiv=pivs[0],armPivR=pivs[1];
  // tail colours from coat
  const tb=coat.patch?[255,150,62]:coat.base,tt=coat.name==='white'||coat.name==='cream'?coat.cream:coat.name==='tuxedo'||coat.name==='black socks'?coat.base:coat.cream;
  const tail=dynTube(18,8,furMat,u=>{const c=u>.85?tt:(coat.name==='grey tabby'&&Math.sin(u*34)>.4&&u<.8?coat.stripe:tb);return c.map(lin)});bodyG.add(tail);
  const pts=Array.from({length:19},()=>new THREE.Vector3());
  // accessory
  const acc=accessories[idx%accessories.length],accG=new THREE.Group();
  if(acc==='hat'){accG.position.set(.05,.43,-.05);accG.rotation.set(-.16,0,-.24);headG.add(accG);accG.add(new THREE.Mesh(hatG,redM),new THREE.Mesh(hatW,whiteM))}
  if(acc==='bell'||acc==='scarf'){accG.position.set(0,.95,0);bodyG.add(accG);
   const t=new THREE.Mesh(new THREE.TorusGeometry(.42,acc==='scarf'?.09:.045,10,40),acc==='scarf'?(idx%2?blueM:greenM):redM);t.rotation.x=PI/2+.06;accG.add(t);
   if(acc==='bell'){const b=new THREE.Mesh(new THREE.SphereGeometry(.085,16,12),goldM);b.position.set(0,-.08,.45);accG.add(b)}
   else{const tl=new THREE.Mesh(new RoundedBoxGeometry(.16,.36,.06,2,.025),t.material);tl.position.set(.2,-.22,.44);tl.rotation.z=.2;accG.add(tl)}}
  if(acc==='bow'){accG.position.set(.26,.42,.02);accG.rotation.z=-.4;headG.add(accG);
   [-1,1].forEach(s=>{const l=new THREE.Mesh(new THREE.SphereGeometry(.1,16,10),pinkM);l.scale.set(1,.65,.45);l.position.x=s*.09;l.rotation.z=s*.3;accG.add(l)});
   accG.add(new THREE.Mesh(new THREE.SphereGeometry(.045,12,8),pinkM))}
  // blob contact shadow
  const blob=new THREE.Mesh(blobG,blobM);blob.position.set(sx,isl.userData.top+.005,sz);blob.scale.setScalar(cat.scale.x*1.7);isl.add(blob);
  cat.traverse(o=>{if(o.isMesh){o.castShadow=true;o.userData.mini=cat}});
  isl.add(cat);
  const role=['waver','sleepy','groomer','looker','hopper','looker'][idx%6];
  cat.userData={arcs,eu,talkAt:-9,talk:0,sq:new Spring(0,240,12),earS:new Spring(0,170,9),wasHop:0,role,coat:coat.name,body,head,headG,ears,lids,armPiv,armPivR,tail,pts,bodyG,baseY:cat.position.y,baseRy:cat.rotation.y,
   ph:idx*1.37,hopAt:-9,spin:0,nextHop:3+idx*1.7,blinkAt:0,nextBlink:1+idx*.7,look:new THREE.Vector2(),lookT:new THREE.Vector2(),nextLook:idx*.9,smile:.4,lid:0,cheerHop:0};
  hitCats.push(body,head);cats.push(cat)});

 function update(t,dt,T){
  const asp=innerWidth/innerHeight,spread=asp>1?lerp(1,1.85,clamp((asp-1)/.9)):1;
  islands.forEach(g=>{const u=g.userData,w=t-u.wob;g.rotation.z=(w<1.4?Math.sin(w*13)*.07*Math.exp(-w*2.4):0)+Math.sin(t*.6+u.ph)*.012;g.position.x=u.x*spread;g.position.y=u.y+Math.sin(t*.8+u.ph)*.18;g.rotation.y=Math.sin(t*.25+u.ph)*.15+(w<1?Math.sin(w*18)*.12*(1-w):0)});
  for(const {bs,cols,ph} of bulbSets){for(let k=0;k<cols.length;k++){const on=.3+.7*Math.pow(.5+.5*Math.sin(t*2.4-k*.8+ph),2);bs.setColorAt(k,bc3.copy(cols[k]).multiplyScalar(.6+on*2.2))}bs.instanceColor.needsUpdate=true}
  const cheer=T>=1&&T<=3.2;
  for(const cat of cats){const u=cat.userData,ph=u.ph;
   // hop scheduling
   if(cheer&&t-u.hopAt>.55)u.hopAt=t;
   else if(!cheer&&t>u.nextHop&&(u.role==='hopper'||u.role==='waver'||u.role==='looker')){u.hopAt=t;u.nextHop=t+6+((ph*7.3)%5)}
   const hk=t-u.hopAt,hp=clamp((hk-.12)/.62),hop=hk>.12&&hk<.74?Math.sin(hp*PI)*(1-.15*hp):0,sq=hk<.12?-.1*Math.sin(hk/.12*PI*.5):hk<.74?.06*Math.sin(hp*PI):hk<1.1?-.08*Math.sin((hk-.74)/.36*PI)*(1-(hk-.74)/.36):0;
   cat.position.y=u.baseY+hop*(cheer?.22:.3);
   if(hop<=0&&u.wasHop>0)u.sq.v=4.2;u.wasHop=hop;u.sq.to(0,dt);const q2=clamp(sq+u.sq.x+Math.sin(t*2+ph)*.01,-.22,.22);u.bodyG.scale.set(1+q2,1-q2,1+q2);u.talk+=((t-u.talkAt<.15?1:0)-u.talk)*(1-Math.pow(.001,dt));const vy=hk>.12&&hk<.74?Math.cos(hp*PI):0,er=u.earS.to(-vy*.4,dt);u.bodyG.rotation.z=Math.sin(t*1.1+ph)*.02+Math.sin(t*7.5+ph)*.05*u.talk;
   u.spin=Math.max(0,u.spin-dt*1.4);{const e=1-u.spin;cat.rotation.y=u.baseRy+(u.spin>0?(e*e*(3-2*e))*PI*2:0)}
   // look around
   if(t>u.nextLook){u.nextLook=t+1.8+((ph*3.1)%2.5);u.lookT.set(Math.sin(t*1.3+ph)*.6,Math.cos(t*.9+ph)*.25)}
   if(u.role==='looker'||u.role==='waver'||u.role==='hopper')u.look.lerp(u.lookT,1-Math.pow(.02,dt));
   u.headG.rotation.set(-u.look.y*.5+(u.role==='groomer'?.35+Math.sin(t*6)*.08*(Math.sin(t*.5+ph)>0?1:0):0),u.look.x*.6+(u.role==='groomer'?-.5:0),Math.sin(t*1.4+ph)*.07+(u.role==='sleepy'&&!u.talk?.25:0)+Math.sin(t*7.5+ph+1)*.07*u.talk);
   u.eu.uLook.value.set(u.look.x*.45,u.look.y*.5);
   // expression
   const happy=cheer||hk<.7||u.talk>.5;
   const smileT=happy?1:.45,lidT=u.talk>.5?.05:u.role==='sleepy'?(cheer?.55:.78+Math.sin(t*.7)*.12):happy?.9:u.role==='groomer'&&Math.sin(t*.5+ph)>0?.6:0;
   u.smile+=(smileT-u.smile)*(1-Math.pow(.01,dt));u.lid+=(lidT-u.lid)*(1-Math.pow(.003,dt));
   if(t>u.nextBlink){u.blinkAt=t;u.nextBlink=t+2.5+((ph*5.7)%2.8)}
   const bk=t-u.blinkAt<.14?Math.sin((t-u.blinkAt)/.14*PI):0,lid=Math.max(u.lid,bk);
   u.lids.forEach(l=>l.rotation.x=lerp(-1.12,1.5,lid));u.head.morphTargetInfluences[3]=Math.max(u.talk*(.35+.65*Math.abs(Math.sin(t*9+ph)*Math.cos(t*3.3))),cheer?.7:0);u.arcs.forEach(a=>{const v=clamp((lid-.7)/.15);a.visible=v>0;a.scale.set(v,.8*v,1)});
   u.head.morphTargetInfluences[0]=u.smile;u.head.morphTargetInfluences[1]=hk<.25?1-hk/.25:0;
   u.body.morphTargetInfluences[0]=.5+.5*Math.sin(t*(u.role==='sleepy'?1.2:2.2)+ph);
   u.ears.forEach((e,i)=>{const s=i?1:-1,tw=.35*Math.pow(Math.max(0,Math.sin(t*1.1+ph*3+i*2)),24);e.rotation.set(-.1+tw-er*.4,s*.22,-s*(.3+er*.5)-s*tw*.3)});
   // arm
   const wave=u.role==='waver'&&(cheer||Math.sin(t*.6+ph)>.3)||(cheer&&u.role==='hopper');
   const targetZ=wave?.55+Math.sin(t*6+ph)*.38:u.role==='groomer'&&Math.sin(t*.5+ph)>0?.9+Math.sin(t*6)*.15:PI-.08;
   u.armPiv.rotation.z+= (targetZ-u.armPiv.rotation.z)*(1-Math.pow(.02,dt));
   {const rz=cheer?-.45+Math.sin(t*6+ph+1)*.3:-(PI-.12)+Math.sin(t*1.1+ph)*.04;u.armPivR.rotation.z+=(rz-u.armPivR.rotation.z)*(1-Math.pow(.02,dt))}
   // tail
   const sw0=u.role==='sleepy'?.8:2.4;
   for(let i=0;i<=18;i++){const v=i/18,sw=Math.sin(t*sw0+ph-v*2.6)*.45*v;u.pts[i].set(.12+.45*v*Math.cos(sw)+.25*v*v*v,.3+.85*v-.2*Math.pow(v,4),-.46-.15*v+.25*Math.sin(sw)*v)}
   u.tail.update(u.pts,v=>.095*(1-v*.35)*(v>.94?Math.sqrt(Math.max(0,(1-v)/.06)):1))}
 }

 function tap(raycaster){
  const h=raycaster.intersectObjects(hitCats,false)[0];
  if(h){const cat=h.object.userData.mini,u=cat.userData;u.hopAt=performance.now()/1000;u.spin=1;u.sq.v=-3;sfx('meow',1.3+Math.random()*.4);return true}
  const hi=raycaster.intersectObjects(hitIsland,false)[0];
  if(hi){hi.object.userData.island.userData.wob=performance.now()/1000;return true}
  return false}

 return {group,update,tap,cats,islands}}
