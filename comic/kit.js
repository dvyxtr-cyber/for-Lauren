// Shared helpers: easing, noise, procedural textures, rim-lit materials, mesh decoding, dynamic tubes, springs, eye shader.
import * as THREE from 'three';
export const PI=Math.PI,TAU=PI*2,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=t=>{t=clamp(t);return t*t*(3-2*t)},outCubic=t=>1-Math.pow(1-clamp(t),3),inCubic=t=>{t=clamp(t);return t*t*t};
export const elastic=t=>t<=0?0:t>=1?1:Math.pow(2,-10*t)*Math.sin((t*10-.75)*2.0944)+1;
export const backOut=(t,c=2.2)=>{t=clamp(t);return 1+(c+1)*Math.pow(t-1,3)+c*Math.pow(t-1,2)};
export const bump=(t,a,b)=>t<a||t>b?0:Math.sin((t-a)/(b-a)*PI);                 // 0 -> 1 -> 0 between a and b
export const env=(t,a,b,i=.25,o=.3)=>smooth((t-a)/i)*(1-smooth((t-b+o)/o));      // attack / hold / release
export const rnd=(a,b)=>a+Math.random()*(b-a);
export const hx=c=>new THREE.Color(c),glv=c=>{c=hx(c);return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`};
const hsh=(x,y,p)=>{x=((x%p)+p)%p;y=((y%p)+p)%p;let h=(x*374761393+y*668265263)|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295};
export const vn=(x,y,p)=>{const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);return lerp(lerp(hsh(xi,yi,p),hsh(xi+1,yi,p),u),lerp(hsh(xi,yi+1,p),hsh(xi+1,yi+1,p),u),v)};
export const fbm=(x,y,p,o=5)=>{let s=0,a=.5,f=1;for(let i=0;i<o;i++){s+=a*vn(x*f,y*f,p*f);a*=.5;f*=2}return s};
export const noise3=(x,y,z)=>Math.sin(x*1.7+Math.sin(y*2.3))*Math.sin(y*1.9+Math.sin(z*1.3))*Math.sin(z*2.1+Math.sin(x*1.1));
export function texFromFn(size,fn,srgb=true,rep=[1,1]){const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d'),img=x.createImageData(size,size),d=img.data;
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){const r=fn(i/size,1-j/size),k=(j*size+i)*4;d[k]=clamp(r[0])*255;d[k+1]=clamp(r[1])*255;d[k+2]=clamp(r[2])*255;d[k+3]=255}
 x.putImageData(img,0,0);const t=new THREE.CanvasTexture(c);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...rep);t.anisotropy=8;return t}
export function normalFromFn(size,hf,str,rep=[1,1]){const H=new Float32Array(size*size);for(let j=0;j<size;j++)for(let i=0;i<size;i++)H[j*size+i]=hf(i/size,j/size);
 const at=(i,k)=>H[((k+size)%size)*size+((i+size)%size)];
 return texFromFn(size,(u,v)=>{const i=Math.round(u*size),k=Math.round(v*size),dx=(at(i+1,k)-at(i-1,k))*str,dy=(at(i,k+1)-at(i,k-1))*str,l=Math.hypot(dx,dy,1);return[-dx/l*.5+.5,-dy/l*.5+.5,1/l*.5+.5]},false,rep)}
export function canvasTex(w,h,draw,srgb=true){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t}
let _dot;export const dotTex=()=>_dot||(_dot=canvasTex(64,64,(x,w)=>{const g=x.createRadialGradient(32,32,0,32,32,32);g.addColorStop(0,'#fff');g.addColorStop(.35,'rgba(255,255,255,.8)');g.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=g;x.fillRect(0,0,w,w)}));
let _blob;export const blobTex=()=>_blob||(_blob=canvasTex(128,128,(x,w)=>{const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(46,8,40,.6)');g.addColorStop(.55,'rgba(46,8,40,.25)');g.addColorStop(1,'rgba(46,8,40,0)');x.fillStyle=g;x.fillRect(0,0,w,w)}));

// soft fresnel glow tinted by the surface colour. `extra` = {vert, vertPars, pars, color, light} GLSL hooks.
let uid=0;
export function rim(mat,col,pow,str,extra={}){const key='kit'+(extra.key||(extra.color||extra.vert||extra.light?'x'+(uid++):''))+pow+str+hx(col).getHex();
 mat.onBeforeCompile=s=>{if(extra.uniforms)Object.assign(s.uniforms,extra.uniforms);
  if(extra.vertPars)s.vertexShader=extra.vertPars+'\n'+s.vertexShader;
  if(extra.vert)s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+extra.vert);
  if(extra.skin)s.vertexShader=s.vertexShader.replace('#include <skinning_vertex>',extra.skin+'\n#include <skinning_vertex>');
  if(extra.pars)s.fragmentShader=extra.pars+'\n'+s.fragmentShader;
  if(extra.color)s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+extra.color);
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`{float nv=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);float fr=pow(1.-nv,${pow.toFixed(2)});
   outgoingLight+=mix(diffuseColor.rgb,${glv(col)},.5)*fr*${str.toFixed(3)};${extra.light||''}}
   #include <opaque_fragment>`)};mat.customProgramCacheKey=()=>key;return mat}

// packed meshes from sculpt*.py. gamma: 2.2 = sRGB vertex colours, lower = baked AO.
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer;
export function decode(d,gamma=2.2){const mn=d.bb[0],mx=d.bb[1],sc=[0,1,2].map(i=>(mx[i]-mn[i])/65535);
 const de=s=>{const q=new Uint16Array(b64(s)),f=new Float32Array(q.length);for(let i=0;i<q.length;i++)f[i]=mn[i%3]+q[i]*sc[i%3];return f};
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(de(d.pos),3));
 g.setIndex(new THREE.BufferAttribute(d.i32?new Uint32Array(b64(d.idx)):new Uint16Array(b64(d.idx)),1));
 const c8=new Uint8Array(b64(d.col)),cf=new Float32Array(c8.length);for(let i=0;i<c8.length;i++)cf[i]=Math.pow(c8[i]/255,gamma);g.setAttribute('color',new THREE.BufferAttribute(cf,3));g.userData.raw=c8;
 g.computeVertexNormals();if(d.fur){const f=new Uint8Array(b64(d.fur)),a=new Float32Array(f.length);for(let i=0;i<f.length;i++)a[i]=f[i]/255;g.setAttribute('aFur',new THREE.BufferAttribute(a,1))}
 if(d.morph.length){g.morphAttributes.position=[];g.morphAttributes.normal=[];d.morph.forEach(m=>{const t=new THREE.BufferGeometry();t.setIndex(g.index);t.setAttribute('position',new THREE.BufferAttribute(de(m),3));t.computeVertexNormals();g.morphAttributes.position.push(t.attributes.position);g.morphAttributes.normal.push(t.attributes.normal)})}
 return g}

// bones along one axis: joints = positions, blend = half-width of the soft weight zone
export function skinAxis(geo,axis,joints,blend){const p=geo.attributes.position,n=p.count,si=new Uint16Array(n*4),sw=new Float32Array(n*4),get=axis==='x'?'getX':axis==='y'?'getY':'getZ';
 for(let i=0;i<n;i++){const y=p[get](i);let k=0;while(k<joints.length-1&&y>joints[k+1]-blend)k++;               // k = last joint reached
  const w=k===0?1:smooth((y-(joints[k]-blend))/(2*blend));si.set([k,Math.max(0,k-1),0,0],i*4);sw.set([w,1-w,0,0],i*4)}
 geo.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));geo.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4));return geo}
export function skinned(geo,mat,axis,joints){const m=new THREE.SkinnedMesh(geo,mat),bones=joints.map((j,i)=>{const b=new THREE.Bone();b.position[axis]=i?j-joints[i-1]:j;return b});
 for(let i=1;i<bones.length;i++)bones[i-1].add(bones[i]);m.add(bones[0]);m.updateMatrixWorld(true);m.bind(new THREE.Skeleton(bones));m.frustumCulled=false;m.castShadow=true;return {m,bones}}

// tube rebuilt every frame from a point list (tails, hat, ribbons)
export function dynTube(segs,radial,mat,colorFn){
 const n=(segs+1)*(radial+1),pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),uv=new Float32Array(n*2),idx=[];
 for(let i=0;i<segs;i++)for(let j=0;j<radial;j++){const a=i*(radial+1)+j,b=a+radial+1;idx.push(a,a+1,b,b,a+1,b+1)}
 for(let i=0;i<=segs;i++)for(let j=0;j<=radial;j++){const k=i*(radial+1)+j,c=colorFn(i/segs,j/radial);col.set(c.isColor?[c.r,c.g,c.b]:c,k*3);uv.set([j/radial,i/segs],k*2)}
 const g=new THREE.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
 g.setAttribute('normal',new THREE.BufferAttribute(nor,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
 const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;mesh.castShadow=true;
 const T=new THREE.Vector3(),N=new THREE.Vector3(),B=new THREE.Vector3(),d=new THREE.Vector3(),nn=new THREE.Vector3(),cs=Array.from({length:radial+1},(_,j)=>[Math.cos(j/radial*TAU),Math.sin(j/radial*TAU)]);
 mesh.update=(pts,rad,flat=1,nx=0)=>{N.set(nx,0,1-nx);
  for(let i=0;i<=segs;i++){const p=pts[i];T.subVectors(pts[Math.min(segs,i+1)],pts[Math.max(0,i-1)]);if(T.lengthSq()<1e-12)T.set(0,1,0);T.normalize();
   N.addScaledVector(T,-N.dot(T));if(N.lengthSq()<1e-6)N.set(1,0,0);N.normalize();B.crossVectors(T,N);const r=rad(i/segs),dr=(rad(Math.min(1,(i+.5)/segs))-rad(Math.max(0,(i-.5)/segs)))*segs,sl=clamp(-dr*.8,-2,2);
   for(let j=0;j<=radial;j++){const ca=cs[j][0],sa=cs[j][1],k=(i*(radial+1)+j)*3;
    d.copy(N).multiplyScalar(ca*r).addScaledVector(B,sa*r*flat);pos[k]=p.x+d.x;pos[k+1]=p.y+d.y;pos[k+2]=p.z+d.z;
    nn.copy(N).multiplyScalar(ca*flat).addScaledVector(B,sa).normalize().addScaledVector(T,sl).normalize();nor[k]=nn.x;nor[k+1]=nn.y;nor[k+2]=nn.z}}
  g.attributes.position.needsUpdate=true;g.attributes.normal.needsUpdate=true};
 return mesh}

// damped spring (scalar or Vector3) - gives every secondary motion follow-through
export class Spring{constructor(v=0,k=120,c=14){this.x=v;this.v=0;this.k=k;this.c=c}
 to(target,dt){let n=Math.max(1,Math.ceil(dt/.011));const h=dt/n;while(n--){this.v+=((target-this.x)*this.k-this.v*this.c)*h;this.x+=this.v*h}return this.x}}
export class Spring3{constructor(k=120,c=14){this.p=new THREE.Vector3();this.v=new THREE.Vector3();this.k=k;this.c=c;this.init=false}
 to(t,dt){if(!this.init||this.p.distanceToSquared(t)>9){this.p.copy(t);this.v.set(0,0,0);this.init=true}let n=Math.max(1,Math.ceil(dt/.011));const h=dt/n;
  while(n--){this.v.x+=((t.x-this.p.x)*this.k-this.v.x*this.c)*h;this.v.y+=((t.y-this.p.y)*this.k-this.v.y*this.c)*h;this.v.z+=((t.z-this.p.z)*this.k-this.v.z*this.c)*h;this.p.addScaledVector(this.v,h)}return this.p}}

// painted glossy eye on one sphere: iris gradient, fibres, limbal ring, slit-able pupil, lid shadow, catchlights that stay put while it looks around
export function eyeMaterial({top=0x1f7a3a,mid=0x5fcf4a,low=0xe6ff9a,pupil=0x120616,white=0xfffafa,iris=1.02}){
 const u={uLook:{value:new THREE.Vector2()},uPup:{value:1},uShade:{value:0}};
 const m=rim(new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.14,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:1.6}),0xffffff,4,.12,{key:'eye',uniforms:Object.assign(u,{cT:{value:hx(top)},cM:{value:hx(mid)},cL:{value:hx(low)},cP:{value:hx(pupil)},cW:{value:hx(white)},uIr:{value:iris}}),
  vertPars:'varying vec3 vE;',vert:'vE=position;',
  pars:'varying vec3 vE;uniform vec2 uLook;uniform float uPup,uShade,uIr;uniform vec3 cT,cM,cL,cP,cW;float hE;',
  color:`{vec3 n=normalize(vE);vec3 c=normalize(vec3(sin(uLook.x),sin(uLook.y),1.));float a=acos(clamp(dot(n,c),-1.,1.));vec2 q=n.xy-c.xy;float r=a/uIr,an=atan(q.y,q.x);
   float fib=.5+.5*sin(an*37.+sin(an*11.)*3.);vec3 ir=mix(cM,cT,smoothstep(-.1,.62,q.y));ir=mix(ir,cL,smoothstep(.05,-.62,q.y)*.85);ir*=.9+.2*fib*smoothstep(.25,.8,r);ir*=mix(1.,.28,smoothstep(.8,1.,r));
   float pr=length(q*vec2(1.14,1.));float pu=.44*uPup;ir=mix(ir*(1.-.35*smoothstep(pu+.16,pu,pr)),cP,smoothstep(pu+.025,pu-.025,pr));
   vec3 col=mix(ir,cW*(1.-.25*smoothstep(.75,.2,n.z)),smoothstep(.97,1.05,r));col*=1.-(.5+uShade)*smoothstep(.12,.8,n.y);
   float h=smoothstep(.2,.155,length((n.xy-vec2(-.27,.37))*vec2(1.,.92)))+.8*smoothstep(.095,.06,length(n.xy-vec2(.27,-.3)))+.35*smoothstep(.05,.02,length(n.xy-vec2(-.05,.12)));
   diffuseColor.rgb=mix(col,vec3(1.),clamp(h,0.,1.));hE=clamp(h,0.,1.);}`,light:'outgoingLight+=vec3(1.05)*hE;'});m.userData.u=u;return m}
