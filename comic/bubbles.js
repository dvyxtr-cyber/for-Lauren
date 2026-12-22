// Solid 3D speech bubbles: an extruded comic balloon with raised lettering, hung in front of the camera and laid out in CSS pixels.
// The matching DOM bubble stays in the page (transparent) for layout and screen readers.
import * as THREE from 'three';
import {TextGeometry} from 'three/addons/geometries/TextGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {clamp,lerp,Spring} from './kit.js';
const D=5;
const std=(c,o={})=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.7},o));
export function createBubble({el,font,camera,size,maxW,side,ink=0x0b0220,edge,depth=16}){
 const text=el.textContent.replace(/’/g,"'").trim(),gl=font.data.glyphs,sp=.24,ls=.045,adv=c=>c===' '?sp:gl[c].ha/font.data.resolution+ls,width=s=>[...s].reduce((a,c)=>a+adv(c),0)-ls;
 // balance the lines: try narrower wraps while the line count stays the same, so no word is left on its own
 const wrap=w=>{const L=[];let cur='';for(const word of text.split(' ')){const nx=cur?cur+' '+word:word;if(cur&&width(nx)*size>w){L.push(cur);cur=word}else cur=nx}L.push(cur);return L};
 let lines=wrap(maxW);for(let w=maxW;w>50;w-=4){const L=wrap(w);if(L.length>lines.length||L.some(l=>width(l)*size>maxW))break;lines=L}
 const lh=size*1.06,tw=Math.max(...lines.map(l=>width(l)))*size,w=tw*1.16+size*1.5,h=lines.length*lh*1.12+size*1.35;
 el.style.width=w+'px';el.style.height=h+'px';el.style.maxWidth='none';el.style.padding='0';el.classList.add('d3');
 const root=new THREE.Group(),tilt=new THREE.Group();root.add(tilt);root.visible=false;camera.add(root);
 const face=std(0xffffff,{emissive:0xffffff,emissiveIntensity:.55}),sideM=std(side,{emissive:side,emissiveIntensity:.25}),body=new THREE.Mesh(new THREE.BufferGeometry(),[face,sideM]);tilt.add(body);
 // raised letters, merged into one mesh per bubble
 const parts=[];lines.forEach((l,li)=>{let x=-width(l)*size/2;for(const c of l){if(c!==' '){const g=new TextGeometry(c,{font,size,depth:size*.26,curveSegments:3,bevelEnabled:true,bevelThickness:size*.035,bevelSize:size*.012,bevelSegments:1});g.translate(x,(lines.length/2-li-1)*lh+lh*.17,depth/2+2.5);parts.push(g)}x+=adv(c)*size}});
 const capG=[],sideG=[];parts.forEach(g=>{const ng=g.index?g.toNonIndexed():g;g.groups.forEach(q=>{const s=new THREE.BufferGeometry();for(const a of['position','normal','uv'])s.setAttribute(a,new THREE.BufferAttribute(ng.attributes[a].array.slice(q.start*ng.attributes[a].itemSize,(q.start+q.count)*ng.attributes[a].itemSize),ng.attributes[a].itemSize));(q.materialIndex?sideG:capG).push(s)})});
 tilt.add(new THREE.Mesh(mergeGeometries(capG),new THREE.MeshBasicMaterial({color:ink})),new THREE.Mesh(mergeGeometries(sideG),new THREE.MeshBasicMaterial({color:edge})));
 // balloon outline with the tail grown out of it; rebuilt only when the tail has to move
 const cache=new Map();function shape(tx,below){const q=Math.round(tx*25)/25,key=q+(below?'b':'a');if(cache.has(key))return cache.get(key);
  const a=w/2,b=h/2,n=2.55,pt=an=>{const c=Math.cos(an),s=Math.sin(an);return[a*Math.sign(c)*Math.pow(Math.abs(c),2/n),b*Math.sign(s)*Math.pow(Math.abs(s),2/n)]},tX=clamp((q-.5)*w,-a*.62,a*.62),hw=size*.42,P=[];let done=false;
  for(let i=0;i<72;i++){const p=pt(-Math.PI+i/72*Math.PI*2);if(p[1]<-b*.4&&Math.abs(p[0]-tX)<hw){if(!done){done=true;const lean=clamp((q-.5)*2,-1,1)*size*.35,y=-b*.96;P.push([tX-hw,y],[tX+lean*.4-size*.05,-b-size*.62],[tX+lean,-b-size*1.05],[tX+hw*.62+lean*.3,-b-size*.45],[tX+hw,y])}continue}P.push(p)}
  const sh=new THREE.Shape(P.map(p=>new THREE.Vector2(p[0],below?-p[1]:p[1])));const g=new THREE.ExtrudeGeometry(sh,{depth,bevelEnabled:true,bevelThickness:3,bevelSize:2.4,bevelSegments:3,curveSegments:1});g.translate(0,0,-depth/2);cache.set(key,g);return g}
 const pop=new Spring(0,230,15),spin=new Spring(-1.5,120,11);let last=0,shown=false,bumpAt=-9;
 return {root,hide(){root.visible=false;shown=false},bump(t){bumpAt=t},
  // x,y = top-left of the DOM box in CSS px; k = 0..1 presence (used to shrink out); t = stepped time
  place(x,y,k,tx,below,t){const W=innerWidth,H=innerHeight,u=2*D*Math.tan(THREE.MathUtils.degToRad(camera.fov/2))/H,dt=clamp(t-last,0,.1);last=t;if(!shown){shown=true;pop.x=pop.v=0;spin.x=-1.5;spin.v=0}
   root.visible=k>.02;if(!root.visible)return;body.geometry=shape(tx,below);const cx=x+w/2,cy=y+h/2,sx=(cx/W-.5)*2,b=t-bumpAt<.5?Math.sin((t-bumpAt)/.5*Math.PI)*.1:0;
   root.position.set((cx-W/2)*u,(H/2-cy)*u,-D);root.scale.setScalar(u*Math.max(.001,pop.to(1,dt)*k+b));
   const turn=-sx*.34+(sx>=0?-.12:.12);tilt.rotation.set((below?.3:-.34)+Math.sin(t*1.5+sx)*.06,turn+spin.to(0,dt)+Math.sin(t*1.15+sx*2)*.11,Math.sin(t*1.6+sx)*.025)}}}
