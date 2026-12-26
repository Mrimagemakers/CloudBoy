/* Cloud Boy: original cinematic environment art direction. Three.js r128.
   Collision, powers, relics and quest logic remain in the existing world engine. */
(function(){
"use strict";
const P={
trotopia:{sky:0x4e789c,horizon:0xcbd8cf,low:0x9aab8c,fog:0xc6d4ce,ground:0x6b7953,rock:0x8e8471,stone:0xa5a295,path:0xb5a996,sun:0xffe1b0,hemi:0xc9e4f6,shadow:0x4a5143,water:0x70b9b2,mode:'ruins',cloud:.66,exposure:1.04},
stratopia:{sky:0x2e75b4,horizon:0xe1e9ed,low:0xa2bccb,fog:0xc6e3f4,ground:0x87a86c,rock:0xc9c6bb,stone:0xe7dfca,path:0xddcfb6,sun:0xffedcc,hemi:0xd5edff,shadow:0x586a73,water:0x67c4dc,mode:'city',cloud:.8,exposure:1.06},
thermesia:{sky:0x776641,horizon:0xe8c48b,low:0x886647,fog:0xc9a980,ground:0xc4a35d,rock:0xbba06d,stone:0xdebb6e,path:0xbca06a,sun:0xffd294,hemi:0xffe0b0,shadow:0x5f4832,water:0xc89a40,mode:'gold',cloud:.45,exposure:1.04},
inesia:{sky:0x3e385a,horizon:0xc0afdc,low:0x5b536d,fog:0x9a91b6,ground:0x8c8794,rock:0x77708b,stone:0xa6a2be,path:0xa8a0b3,sun:0xffe0f0,hemi:0xbcc7f9,shadow:0x51475f,water:0x9ca7d7,mode:'mirage',cloud:.51,exposure:1.03},
magnopia:{sky:0x24465b,horizon:0x94bac3,low:0x4a6b77,fog:0x779da8,ground:0x879ca0,rock:0x647780,stone:0xa4b9bb,path:0x9aa9af,sun:0xd5efff,hemi:0x9dc8e2,shadow:0x354858,water:0x518eac,mode:'science',cloud:.3,exposure:1.06},
mesopia:{sky:0x417d8d,horizon:0xc5e1b0,low:0x547767,fog:0xb0d2aa,ground:0x56884b,rock:0x78805b,stone:0xadb28e,path:0xa3a27a,sun:0xffedb4,hemi:0xd1ebbc,shadow:0x40593e,water:0x66bcb0,mode:'growth',cloud:.64,exposure:1.04},
extopia:{sky:0x293143,horizon:0x75829a,low:0x3c4657,fog:0x667488,ground:0x727986,rock:0x5c6471,stone:0x87909c,path:0x818791,sun:0xccd9fa,hemi:0xa9bce5,shadow:0x373c52,water:0x7793b8,mode:'exile',cloud:.72,exposure:1.17},
core:{sky:0x492b27,horizon:0xbd744d,low:0x592f29,fog:0x9b5e47,ground:0x76625a,rock:0x615958,stone:0x807673,path:0x8b7668,sun:0xffb573,hemi:0xffb48c,shadow:0x3b3038,water:0xff792b,mode:'magma',cloud:.36,exposure:1.04},
heavens:{sky:0x151b3f,horizon:0x586c9f,low:0x293451,fog:0x56658e,ground:0x9ba9b9,rock:0x7c8baf,stone:0xc9c6da,path:0xb5b6cb,sun:0xffeac8,hemi:0xb1c9ff,shadow:0x404366,water:0x99b7e5,mode:'cosmos',cloud:.22,exposure:1.13},
nexus:{sky:0x456ca1,horizon:0xd4d8e6,low:0x9aabc7,fog:0xafc4d8,ground:0x819b85,rock:0xa5a9b2,stone:0xd0cbd2,path:0xc8c6ce,sun:0xffe0bd,hemi:0xc9d9ff,shadow:0x526477,water:0x81b6d4,mode:'nexus',cloud:.72,exposure:1.06}
};
function rng(seed){let x=seed|0;return()=>{x=(Math.imul(x,1664525)+1013904223)|0;return (x>>>0)/4294967296;};}
function create(THREE,id,mobile){
const p=P[id]||P.trotopia, r=rng(id.split('').reduce((a,c)=>a*31+c.charCodeAt(0),7));
const C=x=>new THREE.Color(x);
const mat=(color,metalness=0,roughness=.78,emissive=0)=>new THREE.MeshStandardMaterial({color,metalness,roughness,emissive,emissiveIntensity:emissive?.65:0});
const stone=mat(p.stone,.06,.84),metal=mat(p.mode==='gold'?0xd2a953:0x8c9cae,.72,.32),dark=mat(p.rock,.12,.82),glass=mat(p.mode==='mirage'?0xba9de4:0x7da5bd,.62,.21),accent=mat(p.mode==='magma'?0xff7a30:p.mode==='gold'?0xffce77:0x80ddff,.17,.44,p.mode==='magma'?0xd93b12:0x29477c);
const leafMat=mat(0x417744,0,.86),fruitMatA=mat(0xca9b36,0,.58),fruitMatB=mat(0xd0754d,0,.58),fruitNear=mat(0xc87b45,0,.5),goldLeaves=mat(0xc39b51,.73,.44);
const topMats=[],cliffMats=[],decor=new THREE.Group();decor.name='Original realm-specific scenic detail';
const islands=[];
function m(g,geo,mt,x,y,z,sx=1,sy=1,sz=1){const o=new THREE.Mesh(geo,mt);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.receiveShadow=true;o.castShadow=false;g.add(o);return o;}
const box=new THREE.BoxGeometry(1,1,1),cyl=new THREE.CylinderGeometry(1,1,1,12),spire=new THREE.ConeGeometry(1,1,8),sphere=new THREE.IcosahedronGeometry(1,2),crystal=new THREE.OctahedronGeometry(1,0),ring=new THREE.TorusGeometry(1,.07,8,36);
function reshape(g,cx,cz,y,R){
const ch=g.children.slice(),cap=ch[0],rock=ch[2];if(!cap||!rock)return;
const grass=cap.material,rm=rock.material;topMats.push(grass);cliffMats.push(rm);
for(let i=0;i<6&&i<ch.length;i++){g.remove(ch[i]);if(ch[i].geometry)ch[i].geometry.dispose();}
const count=mobile?44:72,phase=(cx*.17+cz*.063),rad=a=>R*(1+.035*Math.sin(5*a+phase)+.023*Math.cos(9*a-phase));
const positions=[],uv=[],idx=[];
positions.push(0,y,0);uv.push(.5,.5);
for(let i=0;i<=count;i++){const a=i/count*Math.PI*2,q=rad(a);positions.push(Math.cos(a)*q,y,Math.sin(a)*q);uv.push(.5+Math.cos(a)*q/(2*R),.5+Math.sin(a)*q/(2*R));if(i<count)idx.push(0,i+2,i+1);}
function geo(ps,us,is){const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(ps,3));gg.setAttribute('uv',new THREE.Float32BufferAttribute(us,2));gg.setIndex(is);gg.computeVertexNormals();return gg;}
const top=new THREE.Mesh(geo(positions,uv,idx),grass);top.receiveShadow=true;g.add(top);
const v=[],t=[],f=[],bands=[0,.055,.13,.24,.38,.51,.65,.8,.93,1],widths=[1,.96,1.01,.87,.9,.69,.61,.43,.24,.06],depth=R*1.66+7;
for(let j=0;j<bands.length;j++){for(let i=0;i<=count;i++){const a=i/count*Math.PI*2,rr=rad(a)*widths[j]*(1+(j?0.12*Math.sin(a*7+phase+j*.58)+.055*Math.cos(a*13+j):0));const yy=y-depth*bands[j]+(j===0?0:Math.sin(a*5+phase+j)*R*.045);v.push(Math.cos(a)*rr+Math.sin(j*.6+phase)*R*.06*bands[j],yy,Math.sin(a)*rr+Math.cos(j*.5+phase)*R*.07*bands[j]);t.push(i/count*R*1.1,1-bands[j]*depth*.24);if(j<bands.length-1&&i<count){const k=j*(count+1)+i;f.push(k,k+1,k+count+1,k+1,k+count+2,k+count+1);}}}
const cliff=new THREE.Mesh(geo(v,t,f),rm);cliff.castShadow=true;cliff.receiveShadow=true;g.add(cliff);islands.push({cx,cz,y,R});
// Keep all additional vertical silhouettes outside the walkable radius.
const a=phase+2.3,xx=Math.cos(a)*R*.98,zz=Math.sin(a)*R*.98;
const anchor=new THREE.Group();anchor.position.set(cx+xx,y-1,cz+zz);anchor.rotation.y=a;decor.add(anchor);
if(p.mode==='growth'){m(anchor,cyl,dark,0,5,0,1.25,12,1.25);for(let j=0;j<5;j++){const ang=j*2.4;let br=m(anchor,cyl,dark,Math.cos(ang)*1.8,6+j*.75,Math.sin(ang)*1.8,.27,5,.27);br.rotation.z=1.05;let lf=m(anchor,sphere,leafMat,Math.cos(ang)*2.5,9+j*.6,Math.sin(ang)*2.5,3,1.5,2.6); }m(anchor,sphere,fruitNear,2.6,6.5,1,1.1,1.2,1.1);}
else if(p.mode==='science'){m(anchor,box,dark,0,1,0,2.7,4,2.7);m(anchor,cyl,metal,0,4.1,0,1,4,1);for(let i=0;i<3;i++)m(anchor,ring,accent,0,3.5+i*.9,0,1.5,1.5,1.5).rotation.x=Math.PI/2;m(anchor,sphere,glass,0,6.6,0,1.4,1.4,1.4);}
else if(p.mode==='magma'){for(let i=0;i<4;i++){const q=m(anchor,crystal,i%2?accent:dark,(i-1.5)*.8,1.2+i*.37,.35*Math.sin(i),.55,2.4+i*.45,.66);q.rotation.z=(i-1.5)*.13;}}
else if(p.mode==='mirage'){for(let j=0;j<3;j++){const o=m(anchor,crystal,glass,(j-1)*1.1,2+j*.55,0,.46,3.5,.7);o.rotation.z=(j-1)*.17;}}
else if(p.mode==='exile'){for(let j=0;j<3;j++){const o=m(anchor,box,dark,(j-1)*1.0,1.3+j*.3,0,.72,3+j*.9,.75);o.rotation.z=(j-1)*.14;}m(anchor,sphere,accent,0,4.1,0,.24,.24,.24);}
else if(p.mode==='gold'){m(anchor,cyl,metal,0,3.4,0,.42,7,.42);for(let i=0;i<5;i++){const branch=m(anchor,cyl,metal,Math.sin(i*2.4)*.95,4.3+i*.45,Math.cos(i*2.4)*.95,.13,2.6,.13);branch.rotation.z=1.0;m(anchor,sphere,goldLeaves,Math.sin(i*2.4)*1.9,5.2+i*.4,Math.cos(i*2.4)*1.9,1.07,.54,1.3);}}
else if(p.mode==='city'||p.mode==='cosmos'||p.mode==='nexus'){const h=p.mode==='city'?8:5;m(anchor,cyl,stone,0,h*.5,0,.75,h,.75);m(anchor,cyl,metal,0,h*.85,0,.94,.36,.94);m(anchor,spire,metal,0,h+1.15,0,.9,2.6,.9);}
else {for(let j=0;j<3;j++){let o=m(anchor,box,stone,(j-1)*.85,1+j*.24,0,.66,2.8+j*.5,.8);o.rotation.z=(j-1)*.09;}}
}
function scenery(scene){
scene.add(decor);const N=mobile?9:17;
for(let i=0;i<N;i++){
 const a=i/N*Math.PI*2+.17,dist=105+r()*130,g=new THREE.Group();g.position.set(Math.cos(a)*dist,-10-r()*14,52+Math.sin(a)*dist);g.rotation.y=a;decor.add(g);
 const sc=.8+r()*1.3;g.scale.setScalar(sc);
 if(p.mode==='city'||p.mode==='gold'||p.mode==='nexus'){
  const gold=p.mode==='gold',basis=gold?metal:stone;
  m(g,cyl,dark,0,-8,0,10,16,10);
  for(let k=0;k<5;k++){let x=(k-2)*4,h=10+r()*24,z=(k%2)*4; m(g,box,basis,x,h/2,z,3.1,h,3.6);m(g,cyl,basis,x,h, z,2.3,1.2,2.3);m(g,spire,gold?metal:glass,x,h+3.8,z,2.1,8,2.1);for(let l=0;l<3;l++)m(g,box,glass,x,h*(.2+l*.22),z+1.82,.65,2.5,.05);}
 }else if(p.mode==='science'){
  m(g,cyl,dark,0,-5,0,9,10,9);m(g,cyl,metal,0,4,0,6,8,6);m(g,sphere,glass,0,8,0,5,3,5);for(let k=0;k<3;k++){let q=m(g,ring,accent,0,8+k*3,0,8-k*.7,8-k*.7,8-k*.7);q.rotation.x=Math.PI/2;}
  for(let k=0;k<3;k++)m(g,box,metal,(k-1)*5,2,6,2,5,7);
 }else if(p.mode==='growth'){
  m(g,cyl,dark,0,9,0,3,36,3);for(let j=0;j<7;j++){const ang=j*2.4,xx=Math.cos(ang)*7,zz=Math.sin(ang)*7;let b=m(g,cyl,dark,xx*.5,16+j*1.5,zz*.5,.8,17,.8);b.rotation.z=1.02;m(g,sphere,stone,xx,23+j*1.8,zz,8,3.6,7);m(g,sphere,j%2?fruitMatA:fruitMatB,xx,20+j*1.6,zz,2.4,3,2.4);}
 }else if(p.mode==='magma'||p.mode==='mirage'||p.mode==='exile'){
  m(g,cyl,dark,0,-7,0,9,15,9);
  for(let k=0;k<6;k++){let x=(k-2.5)*2.3,h=9+r()*25;let q=m(g,p.mode==='exile'?box:crystal,p.mode==='mirage'?glass:p.mode==='magma'&&k%3===0?accent:dark,x,h*.48,(r()-.5)*5,1.3,h*.55,1.6);q.rotation.z=(r()-.5)*.24;}
 }else if(p.mode==='cosmos'){
  m(g,cyl,stone,0,0,0,9,2,9);for(let k=0;k<6;k++){const u=k/6*Math.PI*2;m(g,cyl,stone,Math.cos(u)*6,5,Math.sin(u)*6,.5,10,.5);}m(g,ring,metal,0,12,0,8,8,8).rotation.x=Math.PI/2;
 }else{
  m(g,cyl,dark,0,-8,0,11,16,11);
  for(let k=0;k<4;k++){const h=7+r()*13;const q=m(g,box,stone,(k-1.5)*4,h/2,0,2.2,h,2.4);q.rotation.z=(r()-.5)*.15;}m(g,sphere,dark,0,9,3,5,2.9,5);
 }
}
if(p.mode==='magma'){
 const lava=mat(0x9a3417,.18,.52,0x64310f);const lavaPlane=m(decor,new THREE.CircleGeometry(900,64),lava,0,-43,40);lavaPlane.rotation.x=-Math.PI/2;
 for(let k=0;k<(mobile?8:18);k++){const a=r()*Math.PI*2,d=45+r()*100;m(decor,spire,accent,Math.sin(a)*d,-33,Math.cos(a)*d+40,1.1,19+r()*16,1.2);}
}
if(p.mode==='cosmos'){
 const starGeo=new THREE.BufferGeometry(),v=[];for(let i=0;i<(mobile?650:1600);i++){const a=r()*Math.PI*2,b=r()*2-1,s=Math.sqrt(1-b*b)*900;v.push(Math.cos(a)*s,b*900,Math.sin(a)*s);}
 starGeo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));const stars=new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xe4edff,size:1.05,sizeAttenuation:false,fog:false}));scene.add(stars);
 for(const [x,y,z,s,color] of [[-240,-70,-370,85,0x8ba8be],[290,150,420,110,0xb5a7c8]]){const o=m(decor,sphere,new THREE.MeshBasicMaterial({color,fog:false}),x,y,z,s,s,s);const q=m(decor,ring,new THREE.MeshBasicMaterial({color:0xc6bde3,transparent:true,opacity:.52,fog:false}),x,y,z,s*1.45,s*1.45,s*1.45);q.rotation.set(.9,.35,0);}
}
}
function apply(ctx){
const {scene,renderer,hemi,sun,fill,skyMat,sunSprite,clouds,terrainMats,waterfalls,waters,composer}=ctx;
renderer.toneMappingExposure=p.exposure;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;sun.shadow.normalBias=.045;sun.shadow.bias=-.00025;sun.shadow.radius=2;sun.shadow.camera.left=-90;sun.shadow.camera.right=90;sun.shadow.camera.top=90;sun.shadow.camera.bottom=-90;sun.shadow.camera.updateProjectionMatrix();
sun.position.set(-42,90,-52);sun.target.position.set(0,0,43);sun.target.updateMatrixWorld();sun.color.set(p.sun);sun.intensity=1.9;hemi.color.set(p.hemi);hemi.groundColor.set(p.shadow);hemi.intensity=.83;fill.intensity=.26;fill.color.set(p.hemi);
scene.fog=new THREE.Fog(p.fog,p.mode==='exile'?43:80,p.mode==='cosmos'?750:p.mode==='magma'?450:620);
skyMat.uniforms.top.value.set(p.sky);skyMat.uniforms.mid.value.set(p.horizon);skyMat.uniforms.bot.value.set(p.low);skyMat.uniforms.cloudAmount={value:p.cloud};
skyMat.fragmentShader='varying vec3 p;uniform vec3 top;uniform vec3 mid;uniform vec3 bot;uniform float cloudAmount;'+
'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}'+
'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}'+
'void main(){vec3 d=normalize(p);float h=d.y;vec3 c=h>0.0?mix(mid,top,pow(h,0.47)):mix(mid,bot,pow(-h,.48));vec2 q=d.xz/(abs(h)+.24)*3.4;float f=n(q)*.52+n(q*2.03)*.26+n(q*4.13)*.14+n(q*8.09)*.08;float ca=smoothstep(.52,.75,f)*smoothstep(.01,.26,h)*cloudAmount;vec3 cloud=mix(mid,vec3(.97,.97,.96),.42);c=mix(c,cloud,ca);gl_FragColor=vec4(c,1.0);}';skyMat.needsUpdate=true;
sunSprite.material.opacity=p.mode==='cosmos'?.35:.68;
for(const [i,g] of clouds.entries()){g.visible=i<(mobile?13:24)&&p.mode!=='cosmos';g.children.forEach(s=>{if(s.material){s.material.opacity=.34*p.cloud;s.material.color.set(p.horizon);}});}
for(const e of terrainMats){if(!e.m)continue;let k=e.kind;const color=k==='grass'?p.ground:k==='stone'?p.stone:k==='path'?p.path:p.rock;e.m.color.set(color);e.m.roughness=p.mode==='gold'?.58:k==='stone'?.8:.92;e.m.metalness=p.mode==='gold'?.32:p.mode==='science'&&k!=='grass'?.18:0;if(e.m.normalScale)e.m.normalScale.set(.5,.5);e.m.needsUpdate=true;}
let paving=null;
if(['city','gold','mirage','science','cosmos','nexus'].includes(p.mode)){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const x=canvas.getContext('2d');const col=C(p.ground);x.fillStyle='#'+col.getHexString();x.fillRect(0,0,256,256);
 for(let i=0;i<1300;i++){const v=100+Math.floor(r()*155);x.fillStyle='rgba('+v+','+v+','+v+','+(r()*.10)+')';x.fillRect(r()*256,r()*256,1+r()*2,1+r()*2);}
 x.strokeStyle='rgba(18,24,36,.27)';x.lineWidth=3;for(let j=0;j<=4;j++){x.beginPath();x.moveTo(j*64,0);x.lineTo(j*64,256);x.stroke();x.beginPath();x.moveTo(0,j*64);x.lineTo(256,j*64);x.stroke();}
 x.strokeStyle='rgba(240,249,255,.18)';x.lineWidth=1;for(let j=0;j<4;j++){x.strokeRect(j*64+4,4,56,248);}
 paving=new THREE.CanvasTexture(canvas);paving.encoding=THREE.sRGBEncoding;paving.wrapS=paving.wrapT=THREE.RepeatWrapping;paving.repeat.set(3,3);paving.anisotropy=4;
}
for(const mt of topMats){mt.color.set(paving?0xffffff:p.ground);mt.roughness=p.mode==='gold'?.48:p.mode==='science'?.42:.81;if(paving){mt.map=paving;mt.normalMap=null;mt.metalness=p.mode==='gold'?.5:p.mode==='science'?.35:.08;}mt.needsUpdate=true;}
for(const mt of cliffMats){mt.color.set(p.rock);}
for(const g of waterfalls){const mt=g.userData.mat;if(mt){mt.color.set(p.water);mt.opacity=p.mode==='gold'?.8:.80;if(p.mode==='gold'&&mt.map)mt.map.repeat.y=1;}}
for(const w of waters){w.color.set(p.water);w.roughness=.20;w.metalness=p.mode==='gold'?.6:.12;w.opacity=.93;}
if(composer&&composer.passes){for(const pass of composer.passes){if(pass.uniforms&&pass.uniforms.uSat){pass.uniforms.uSat.value=1.01;pass.uniforms.uContrast.value=1.01;pass.uniforms.uWarm.value=0.0;}if(pass.isUnrealBloomPass||('strength'in pass&&'threshold'in pass)){pass.strength=.30;pass.threshold=.88;}}}
// A generated low-resolution sky probe supplies physically based reflection to metal and water.
try{const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;const x=canvas.getContext('2d');const grad=x.createLinearGradient(0,0,0,128);const css=n=>'#'+n.toString(16).padStart(6,'0');grad.addColorStop(0,css(p.sky));grad.addColorStop(.48,css(p.horizon));grad.addColorStop(1,css(p.low));x.fillStyle=grad;x.fillRect(0,0,256,128);const glow=x.createRadialGradient(74,34,1,74,34,40);glow.addColorStop(0,'rgba(255,247,225,1)');glow.addColorStop(1,'rgba(255,247,225,0)');x.fillStyle=glow;x.fillRect(0,0,256,128);const tex=new THREE.CanvasTexture(canvas);tex.mapping=THREE.EquirectangularReflectionMapping;tex.encoding=THREE.sRGBEncoding;const pm=new THREE.PMREMGenerator(renderer);const env=pm.fromEquirectangular(tex);scene.environment=env.texture;tex.dispose();pm.dispose();}catch(err){console.warn('Sky probe unavailable',err);}
scenery(scene);
 // Shared static scenic meshes are instanced to avoid hundreds of draw calls.
 decor.updateMatrixWorld(true);const groups=new Map();
 decor.traverse(o=>{if(!o.isMesh||Array.isArray(o.material)||o.material.transparent)return;const k=o.geometry.uuid+'|'+o.material.uuid;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o);});
 for(const list of groups.values()){if(list.length<3)continue;const batch=new THREE.InstancedMesh(list[0].geometry,list[0].material,list.length);batch.name='Scenery batch';batch.frustumCulled=false;batch.receiveShadow=true;list.forEach((o,i)=>{batch.setMatrixAt(i,o.matrixWorld);o.parent.remove(o);});batch.instanceMatrix.needsUpdate=true;decor.add(batch);}
}
return {reshape,apply,p,stats:()=>({realm:id,mode:p.mode,islands:islands.length,scenicObjects:decor.children.length})};
}
window.CBEnvironment={create};
})();