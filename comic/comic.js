// Comic-print look. Import this before any material is compiled.
//  1. every lit material is re-inked: light becomes three flat tones joined by halftone dots, violet shadows with hatching, neon rim light
//  2. alpha carries depth + a hint of the normal, and one post pass turns jumps in it into wobbly ink lines
//  3. that pass also misregisters the colour plates (more in the background, instead of blur) and runs the glitch
//  4. helpers for lettering effects, and a 12 fps "on twos" clock for the characters
import * as THREE from 'three';
const MOB=window.__Q==='mobile'||/iPhone|iPad|Android/i.test(navigator.userAgent),DPR=Math.min(devicePixelRatio,MOB?1.5:2),CELL=(4.6*DPR).toFixed(2);
const DOTS=`float dotCell(vec2 fc,float cs,float c,float s){vec2 g=fract(mat2(c,s,-s,c)*fc/cs)-.5;return length(g)*1.42;}`;

THREE.ShaderChunk.opaque_fragment=`
#ifdef OPAQUE
 diffuseColor.a=1.;
#endif
{float cz=1./gl_FragCoord.w;float cA=diffuseColor.a;vec2 fc=gl_FragCoord.xy;vec2 g1=fract(mat2(.819,.574,-.574,.819)*fc/${CELL})-.5;float dt1=length(g1)*1.42;
#ifdef OPAQUE
 if(opacity<.995&&dt1>opacity*1.25-.1)discard;                          // things dissolve into dots instead of fading
#endif
#ifdef STANDARD
 const vec3 LW=vec3(.3,.55,.15);vec3 alb=diffuseColor.rgb;float la=dot(alb,LW);float cL=dot(outgoingLight,LW)/max(la,.045);
 alb=max(vec3(0.),mix(vec3(la),alb,1.22));
 vec3 sh=alb*vec3(.34,.16,.66)+vec3(.018,.0,.05),md=alb*.9+vec3(.012,.0,.02),li=alb*1.2+vec3(.05,.045,.02);
 float t1=smoothstep(.2,.62,cL),t2=smoothstep(.95,1.75,cL);
 float m1=smoothstep(-.16,.16,t1*1.36-.18-dt1),m2=smoothstep(-.16,.16,t2*1.36-.18-dt1);
 vec3 cc=mix(mix(sh,md,m1),li,m2);
 float ht=abs(fract((fc.x+fc.y*1.25)/(${CELL}*1.5))-.5);cc*=1.-.55*smoothstep(.2,.08,cL)*smoothstep(.2,.12,ht);
 vec3 nn=normalize(normal);float fr=1.-abs(dot(nn,normalize(vViewPosition)));float rb=smoothstep(.66,.72,fr);
 cc=mix(cc,vec3(.05,.86,1.),rb*smoothstep(.22,.3,nn.x)*.7);cc=mix(cc,vec3(1.,.1,.5),rb*smoothstep(-.3,-.4,nn.x)*.6);
 outgoingLight=cc+max(vec3(0.),outgoingLight-alb*3.2)*.35;cz*=1.+.07*dot(nn,vec3(.62,.38,.1));
#endif
#ifdef OPAQUE
 cA=cz;
#endif
 gl_FragColor=vec4(outgoingLight,cA);}
`;

// transparent materials must leave the depth in alpha alone
export function keepDepth(root){root.traverse(o=>{(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{if(!m||m.__kd)return;m.__kd=true;const add=m.blending===THREE.AdditiveBlending;
 Object.assign(m,{blendSrc:THREE.SrcAlphaFactor,blendDst:add?THREE.OneFactor:THREE.OneMinusSrcAlphaFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor});
 Object.defineProperty(m,'blending',{configurable:true,get(){return this.transparent?THREE.CustomBlending:THREE.NormalBlending},set(){}})})})}

export const comicU={tDiffuse:{value:null},px:{value:new THREE.Vector2(1,1)},t:{value:0},g:{value:0},focus:{value:9.5},w:{value:DPR}};
export const comicShader={uniforms:comicU,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform vec2 px;uniform float t,g,focus,w;varying vec2 vUv;
 float h1(float n){return fract(sin(n*127.1)*43758.5453);}float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
 float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+1.),f.x),f.y);}
 void main(){vec2 uv=vUv;float st=floor(t*8.);
  float gx=0.;if(g>.01){float b=floor(uv.y*(9.+floor(h1(st)*14.)));float r=h2(vec2(b,floor(t*18.)));gx=(step(.55,r)*(r-.77)*.32)*g;uv.x+=gx;}
  // ink: second difference of depth, on a line that boils gently
  vec2 q=uv+px*w*1.5*(vec2(ns(uv/px/(26.*w)+st*7.1),ns(uv/px/(26.*w)-st*5.3))-.5);float d=texture2D(tDiffuse,q).a,th=w*mix(1.45,.62,smoothstep(focus*.9,focus*1.7,d))*(.75+.6*ns(uv/px/(38.*w)));vec2 e=px*th;
  float a1=texture2D(tDiffuse,q+vec2(e.x,0.)).a,a2=texture2D(tDiffuse,q-vec2(e.x,0.)).a,a3=texture2D(tDiffuse,q+vec2(0.,e.y)).a,a4=texture2D(tDiffuse,q-vec2(0.,e.y)).a;
  float mn=min(d,min(min(a1,a2),min(a3,a4)));float lp=(abs(a1+a2-2.*d)+abs(a3+a4-2.*d))/max(mn,.2);float ink=smoothstep(.034,.066,lp)*smoothstep(75.,40.,mn);
  // colour plates printed slightly out of register; the background slips further, like a lens losing focus
  float far=smoothstep(focus*1.12,focus*2.1,d);vec2 o=px*w*(vec2(.9,-.55)*mix(.25,1.,smoothstep(focus*.55,focus*.75,d))+vec2(1.5,-.8)*far)+vec2(.02*g+abs(gx)*.25,0.);
  vec3 c;vec4 c0=texture2D(tDiffuse,uv);c.g=c0.g;c.r=texture2D(tDiffuse,uv+o).r;c.b=texture2D(tDiffuse,uv-o).b;
  if(g>.35&&h1(floor(t*18.)+3.)>.6)c=c.brg;
  c=mix(c,vec3(.022,.004,.045),ink*.96);
  c*=.965+.06*ns(uv/px/(1.6*w))-.03*step(.985,h2(floor(uv/px/(2.*w))));gl_FragColor=vec4(c,1.);}`};

// sky: printed dusk in flat bands with giant dots, a burst sun, energy dots and four-point stars
export function comicSky(){const u={t:{value:0}};const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:u,vertexShader:'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 p;uniform float t;float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
 vec3 pal(float i){return i<.5?vec3(1.,.63,.1):i<1.5?vec3(1.,.2,.2):i<2.5?vec3(.95,.045,.34):i<3.5?vec3(.42,.03,.62):i<4.5?vec3(.13,.025,.46):vec3(.035,.012,.2);}
 void main(){vec3 P=normalize(p);float h=P.y;vec2 fc=gl_FragCoord.xy;float dd=length(fract(mat2(.819,.574,-.574,.819)*fc/${(CELL*2.3).toFixed(2)})-.5)*1.42;
  vec2 q=vec2(atan(P.x,-P.z),asin(h));float x=clamp((h+.1)/.62,0.,1.)*5.2+.16*sin(q.x*5.+t*.12)+.1*sin(q.x*11.-t*.1);if(h<-.1)x=1.6*smoothstep(-.1,-.5,h);
  float i=floor(x),f=fract(x);vec3 c=mix(pal(i),pal(i+1.),smoothstep(-.1,.1,f*1.3-.15-dd));
  vec2 s=q-vec2(-.05,.1);float r=length(s),an=atan(s.y,s.x);float ray=step(.5,fract(an*3.342+.02*t+.03*sin(r*20.)));c=mix(c,c*1.28+vec3(.09,.035,.02),ray*step(.16,r)*smoothstep(.75,.16,r)*.8);
  float sun=smoothstep(.139,.134,r);vec3 sc=mix(vec3(1.,.82,.16),vec3(1.,.42,.12),smoothstep(-.1,.1,(.045-s.y)*6.-dd));c=mix(c,sc,sun);c=mix(c,vec3(1.,.95,.75),smoothstep(.006,.0,abs(r-.153)));
  for(int k=0;k<9;k++){float fk=float(k);vec2 o=vec2(cos(fk*2.4+.4),sin(fk*2.4+.4))*(.185+.05*h2(vec2(fk,2.)))*vec2(1.05,1.);float rr=.006+.02*h2(vec2(fk,5.));float dk=length(s-o);c=mix(c,vec3(.03,.008,.09),smoothstep(rr+.003,rr,dk));}
  vec2 gq=q*11.,id=floor(gq);float rn=h2(id);vec2 o=vec2(h2(id+7.),h2(id+19.))*.6+.2;vec2 z=abs(fract(gq)-o);float tw=.6+.4*sin(floor(t*8.)/8.*(2.+rn*3.)+rn*40.);float star=smoothstep(.012,.0,z.x*z.y*3.+max(z.x,z.y)*.05-.0055*tw)*step(max(z.x,z.y),.2);
  c=mix(c,rn>.9?vec3(.1,.9,1.):vec3(1.,.95,.85),star*step(.72,rn)*step(.26,h));gl_FragColor=vec4(c,110.);}`});return {mesh:new THREE.Mesh(new THREE.SphereGeometry(120,32,20),m),u}}

// ---- glitch, lettering, captions ----
let gl=0;export const glitch=(v=1)=>{gl=Math.max(gl,v)};export const tickGlitch=dt=>{gl=Math.max(0,gl-dt*2.4);comicU.g.value=Math.floor(gl*5)/5};
const layer=document.getElementById('fx');
const burstPts=(n,a,b)=>Array.from({length:n*2},(_,i)=>{const an=i/(n*2)*Math.PI*2,r=(i%2?a:b)*(.86+.28*Math.abs(Math.sin(i*7.3)));return `${(100+Math.cos(an)*r*1.25).toFixed(0)},${(70+Math.sin(an)*r*.8).toFixed(0)}`}).join(' ');
export function word(txt,x,y,{fill='#ffe11a',back='#ff1f6b',size=54,rot=-8,burst=true,ms=900}={}){const e=document.createElement('div');e.className='pow';const W=innerWidth,H=innerHeight;
 e.innerHTML=(burst?`<svg viewBox="-60 -20 320 180" aria-hidden="true"><polygon points="${burstPts(13,62,100)}" fill="#0d0420" transform="translate(5 7)"/><polygon points="${burstPts(13,62,100)}" fill="${back}" stroke="#0d0420" stroke-width="5" stroke-linejoin="round"/></svg>`:'')+'<b></b>';
 const b=e.querySelector('b');b.textContent=txt;const s=Math.min(size,W*.16);b.style.fontSize=s+'px';b.style.color=fill;e.style.left=Math.min(W-s*1.75,Math.max(s*1.75,x))+'px';e.style.top=Math.min(H-60,Math.max(60,y))+'px';e.style.setProperty('--r',rot+'deg');e.style.animationDuration=ms+'ms';layer.append(e);e.addEventListener('animationend',()=>e.remove());setTimeout(()=>e.remove(),ms+400)}
export const clearWords=()=>layer.replaceChildren();
