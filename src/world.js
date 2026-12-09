// The maquette: one continuous, procedurally built architectural model.
// It is an illustration, never evidence. No image textures, so it also runs from file://.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const C = { sand:0xD9C8AD, ivory:0xF5F1E8, black:0x171B1D, olive:0x687B62, bronze:0xA68A64, blue:0x3C6575 };

// Camera for each shot: position, target, field of view.
export const SHOTS = {
  oil:       { p:[-6,11,34],   t:[2,3,0],     f:34, o:[0,0] },
  overview:  { p:[128,118,178],t:[122,-14,0], f:49, o:[0,150] },
  oasis:     { p:[27,12,33],   t:[42,1,-1],   f:34, o:[380,170] },
  greening:  { p:[55,21,34],   t:[70,0,-2],   f:34, o:[480,60] },
  coast:     { p:[82,18,42],   t:[95,0,-2],   f:34, o:[270,140] },
  masdarFar: { p:[113,9,50],   t:[137,3,-2],  f:32, o:[0,268] },
  masdar:    { p:[110,21,42],  t:[133,2,-1],  f:36, o:[0,150] },
  masdarIn:  { p:[117,13,38],  t:[131,2.5,0], f:34, o:[0,120] },
  masdarEdge:{ p:[154,25,34],  t:[139,0,-1],  f:38, o:[0,165] },
  energy:    { p:[164,20,44],  t:[178,1.5,-3],f:36, o:[0,160] },
  energyUp:  { p:[162,17,62],  t:[178,1.5,-3],f:34, o:[0,62] },
  finance:   { p:[225,20,146], t:[236,4,0],   f:34, o:[180,262] },
  finance2:  { p:[225,27,206], t:[236,4,0],   f:34, o:[180,326] },
  reyAll:    { p:[499,9,88],   t:[499,-1,6],  f:34, o:[0,110] },
  reySteel:  { p:[470,12,56],  t:[480,3,0],   f:38, o:[-30,150] },
  reyWell:   { p:[521,1,48],   t:[526,-4,8],  f:37, o:[0,62] },
  rig:       { p:[-44,6,44],   t:[-12,6,2],   f:40, o:[0,200] },
  whole:     { p:[262,66,118], t:[132,-6,0],  f:42, o:[0,0] },
  wholeLow:  { p:[-42,16,62],  t:[92,-4,0],   f:40, o:[0,165] },
};

export function makeCamera(){ return new THREE.PerspectiveCamera(34, 16/9, .5, 900); }
export function project(cam, a){
  const v = new THREE.Vector3(a[0],a[1],a[2]).project(cam);
  return { x:(v.x*.5+.5)*1600, y:(-v.y*.5+.5)*900 };
}
export function aim(cam, s){
  cam.position.set(...s.p); cam.fov = s.f; cam.up.set(0,1,0);
  cam.updateProjectionMatrix();
  // o shifts the picture on the stage (pixels) so the subject sits inside its window
  cam.projectionMatrix.elements[8] -= s.o[0]/800; cam.projectionMatrix.elements[9] += s.o[1]/450;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  cam.lookAt(...s.t); cam.updateMatrixWorld(true);
}

let seed = 7; const R = () => (seed = (seed*16807)%2147483647)/2147483647;
const rr = (a,b) => a+(b-a)*R();

export class World {
  constructor(canvas){
    this.r = new THREE.WebGLRenderer({ canvas, antialias:true, powerPreference:'high-performance', preserveDrawingBuffer:true });
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.toneMapping = THREE.NoToneMapping;
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false;
    this.s = new THREE.Scene(); this.cam = makeCamera();
    this.bgL = new THREE.Color(0xEFE8DA); this.bgD = new THREE.Color(C.black);
    this.s.background = this.bgL.clone(); this.s.fog = new THREE.Fog(0xEFE8DA, 70, 330);
    const M = (c,o={}) => new THREE.MeshStandardMaterial({ color:c, roughness:.92, metalness:0, flatShading:true, ...o });
    this.m = {
      ground:M(0xDDCDB2), wall:M(0xF3EEE3), wall2:M(0xE4D5BC), terra:M(0xC39A74), olive:M(C.olive), trunk:M(0x8E7757),
      black:M(0x2B3134,{roughness:.6}), steel:M(0x8C9090,{roughness:.5}), blue:M(C.blue,{roughness:.35}), glass:M(0x7FA0AA,{roughness:.2}),
      panel:M(0x28404B,{roughness:.25}), pipe:M(C.bronze,{roughness:.38,metalness:.35,flatShading:false,emissive:0xC98A3A,emissiveIntensity:0}),
      s1:M(0xCDB994), s2:M(0xB79F79), s3:M(0x9A8465), s4:M(0x5C5044), res:M(0x1D2123,{roughness:.4}), line:M(0xA68A64), co2:M(0x8FB4C2,{roughness:.4,flatShading:false,emissive:0x4FA3C4,emissiveIntensity:0}), up:M(C.bronze,{roughness:.38,metalness:.35,flatShading:false,emissive:0xE09A3E,emissiveIntensity:0}), hot:new THREE.MeshBasicMaterial({color:0xE8843C}),
      lamp:new THREE.MeshBasicMaterial({color:0xF2D29B}),
    };
    // a pulse of light runs along each pipe; s is the distance travelled along it
    this.time={value:-1};
    const pulse=(m,s,v,len)=>{ m.customProgramCacheKey=()=>s+len; m.onBeforeCompile=q=>{ q.uniforms.uT=this.time;
      q.vertexShader=q.vertexShader.replace('#include <common>','#include <common>\nvarying float vS;').replace('#include <begin_vertex>','#include <begin_vertex>\nvS='+s+';');
      q.fragmentShader=q.fragmentShader.replace('#include <common>','#include <common>\nvarying float vS; uniform float uT;').replace('#include <emissivemap_fragment>',`if(uT>=0.){ float q=fract((vS-uT*${v})/${len}); totalEmissiveRadiance*=.72+1.15*smoothstep(.62,.97,q)*(1.-smoothstep(.97,1.,q)); }`); }; };
    pulse(this.m.pipe,'position.x','16.','52.'); pulse(this.m.co2,'position.x-position.y','7.','15.'); pulse(this.m.up,'position.x+position.y','7.','15.');
    this.b = {}; this.build(); this.flush();
    this.hemi = new THREE.HemisphereLight(0xffffff,0xcdb894,1.5); this.s.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff3df,2.5); this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera,{left:-62,right:62,top:50,bottom:-50,near:1,far:260});
    this.sun.shadow.mapSize.set(2048,2048); this.sun.shadow.normalBias=.06; this.sun.shadow.radius=3;
    this.s.add(this.sun,this.sun.target);
    this.dark = 0; this.glow = 0; this.sx = 1e9;
  }
  g(mat,geo,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    const q = geo.index ? geo.toNonIndexed() : geo; q.deleteAttribute('uv');
    q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x,y,z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')), new THREE.Vector3(1,1,1)));
    (this.b[mat] ||= []).push(q);
  }
  box(m,x,y,z,w,h,d,ry=0,rx=0){ this.g(m,new THREE.BoxGeometry(w,h,d),x,y+h/2,z,rx,ry); }
  cyl(m,x,y,z,r,h,r2=r,n=14){ this.g(m,new THREE.CylinderGeometry(r2,r,h,n),x,y+h/2,z); }
  tube(m,pts,r,n=8,seg=0){ const c=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)),false,'centripetal'); this.g(m,new THREE.TubeGeometry(c,seg||pts.length*8,r,n,false)); }
  rod(m,a,b,r=.06){ const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),d=B.clone().sub(A),L=d.length();
    const q=new THREE.CylinderGeometry(r,r,L,5); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()));
    const c=A.add(B).multiplyScalar(.5); this.g(m,q,c.x,c.y,c.z); }
  palm(x,z,h=rr(2,3)){ this.cyl('trunk',x,this.h(x,z),z,.1,h,.07,5); const y=this.h(x,z)+h, o=rr(0,3);
    for(let i=0;i<7;i++){ const a=o+i*Math.PI*2/7; const q=new THREE.ConeGeometry(.2,1.5,3); q.translate(0,.7,0); q.rotateZ(-1.75); q.rotateY(-a); this.g('olive',q,x,y,z); } }
  tree(x,z,s=1){ const y=this.h(x,z); this.cyl('trunk',x,y,z,.06,.5*s,.05,4); this.g('olive',new THREE.IcosahedronGeometry(.5*s,0),x,y+.85*s,z,0,R()*3); }
  h(x,z){ // flat stage in front, dunes behind
    const k=THREE.MathUtils.smoothstep(-z,13,30); if(k<=0) return 0;
    const rd=v=>1-Math.abs(Math.sin(v));
    return k*(1.4+5.2*Math.pow(rd(x*.052+z*.06+Math.sin(x*.021)*1.6),1.7)+2.2*rd(x*.13-z*.09)+1.2*Math.sin(x*.03));
  }
  flush(){ for(const k in this.b){ const a=mergeGeometries(this.b[k]); a.computeVertexNormals(); if(k==='pipe'||k==='s1'){} const me=new THREE.Mesh(a,this.m[k]);
      me.castShadow=!/^s\d|ground|res|lamp|hot/.test(k); me.receiveShadow=k!=='lamp'; this.s.add(me); } this.b={}; }

  build(){
    const X0=-34,X1=270,ZB=-46,ZF=13;
    // ground
    const g=new THREE.PlaneGeometry(X1-X0,ZF-ZB,236,44); g.rotateX(-Math.PI/2); g.translate((X0+X1)/2,0,(ZF+ZB)/2);
    const p=g.attributes.position; for(let i=0;i<p.count;i++) p.setY(i,this.h(p.getX(i),p.getZ(i))); this.g('ground',g);
    // cut section: strata exposed along the front edge
    const L=X1-X0,cx=(X0+X1)/2; let y=-.02;
    [['s1',1.1],['s2',2.2],['s1',1.0],['s3',2.6],['s2',1.1],['s4',3.2]].forEach(([m,h],i)=>{ y-=h; this.box(m,cx,y,(ZF+ZB)/2+(i%2?.12:0),L+(i%2?.2:0),h,ZF-ZB); });
    // reservoir lenses in the deepest stratum, below the oil station
    for(const [x,w] of [[14,30]]){ const q=new THREE.CylinderGeometry(1,1,.5,40); q.rotateX(Math.PI/2); q.scale(w/2,1.15,1); this.g('res',q,x,-9.5,ZF+.05); }
    // enhanced oil recovery: carbon dioxide goes down one well, oil comes up the other
    this.tube('co2',[[23,3,ZF+.9],[23,-4,ZF+.9],[23,-9.3,ZF+.9]],.26,10,20); this.box('steel',23,0,ZF-.4,1.6,2.4,1.6);
    this.tube('pipe',[[6,1.4,ZF+.9],[6,-4,ZF+.9],[6,-9.3,ZF+.9]],.26,10,20); this.box('black',6,0,ZF-.4,1.4,1.8,1.4);
    // THE PIPELINE: continuous from the refinery to the towers, and beneath everything between
    const P=[[-22,-9.2,ZF+.35],[-8,-9.2,ZF+.35],[-5,-6,ZF+.35],[-2,-2.6,ZF+.35],[6,-2.3,ZF+.35]]; for(let x=20;x<=250;x+=14) P.push([x,-2.3,ZF+.35]); P.push([264,-2.3,ZF+.35]);
    this.tube('pipe',P,.42,12,420);
    for(let x=12;x<262;x+=12){ const q=new THREE.CylinderGeometry(.56,.56,.28,14); q.rotateZ(Math.PI/2); this.g('pipe',q,x,-2.3,ZF+.35); }
    // risers that tap the line at each station
    for(const [x,z] of [[0,9],[44,9.5],[70,9.5],[92,9],[132,9.5],[173,9.5],[208,9.5],[240,9]]) this.tube('pipe',[[x,-2.3,ZF+.35],[x,-1,ZF+.35],[x,.35,ZF-.1],[x,.35,z]],.2,8,24);
    this.oil(); this.oasis(); this.greening(); this.coast(); this.masdar(); this.energy(); this.expo(); this.finance(); this.reyadah();
    // a road that ties the stations together
    this.box('wall2',118,.02,-12.4,292,.06,1.5); for(let x=-24;x<262;x+=3) this.box('wall',x,.07,-12.4,1.1,.03,.09);
  }
  oil(){
    this.box('blue',-22,.03,4,24,.06,18);
    // jack-up rig
    for(const [a,b] of [[-26,0],[-19.5,0],[-22.7,5.6]]){ for(const d of [-.35,.35]) this.cyl('black',a+d,0,b,.13,13,.13,5); for(let y=1;y<13;y+=1.2) this.rod('black',[a-.35,y,b],[a+.35,y+1.1,b],.06); }
    this.box('steel',-22.7,5.2,1.8,9,1.2,8); this.box('wall',-24.6,6.4,.2,3,2,3); 
    for(let i=0;i<4;i++){ const s=i&1?1:-1,t=i&2?1:-1; this.rod('black',[-21+s*1.1,6.4,3+t*1.1],[-21+s*.25,15,3+t*.25],.09); } for(let y=7.4;y<14.6;y+=1.2){ const k=1.1-(y-6.4)/8.6*.85; this.box('black',-21,y,3,k*2,.07,k*2); }
    this.rod('black',[-26,8.6,2],[-32,12,2],.1);
    // refinery columns
    for(const [x,z,r,h] of [[-4,-5,.8,13],[-.6,-7,.55,9.5],[2.4,-5.2,1,16],[5.2,-7.2,.5,11],[7.4,-4.8,.7,8.6],[9.8,-6.6,.9,13.5],[12.4,-5,.45,10]]){ this.cyl('steel',x,0,z,r,h); this.cyl('black',x,h,z,r*.5,1.4,r*.4); for(let y=2;y<h;y+=2.3) this.cyl('black',x,y,z,r+.28,.14,r+.28); }
    for(let y of [2.2,3.1,4]) for(let z of [-2.6,-1.9]) this.box('pipe',4.5,y,z,24,.24,.24);
    for(let x=-7;x<=16;x+=3.2){ this.box('black',x,0,-2.6,.16,4.4,.16); this.box('black',x,0,-1.9,.16,4.4,.16); }
    for(const [x,z] of [[-3,4],[3.2,4.6],[9.2,4],[15,4.8],[19.5,-5],[19.6,0]]){ this.cyl('wall',x,0,z,2.3,2.3,2.3,30); this.cyl('wall2',x,2.3,z,2.34,.18,2.1,30); }
    this.cyl('black',17.5,0,-9.5,.18,17,.12,8); this.g('lamp',new THREE.ConeGeometry(.5,1.9,7),17.5,18,-9.5);
  }
  oasis(){
    // falaj: channel from the hills to the gardens, with shaft mounds along the buried part
    this.tube('wall',[[33,.1,-20],[35,.1,-10],[38,.1,-3],[43,.1,0],[50,.1,2]],.34,6,40); this.tube('blue',[[33,.34,-20],[35,.34,-10],[38,.34,-3],[43,.34,0],[50,.34,2]],.17,6,40);
    for(const [a,b] of [[40,-1.5],[43,0],[46,1]]) { this.box('wall',a+.2,0,b+3.6,.36,.3,7); this.box('blue',a+.2,.3,b+3.6,.16,.05,7); }
    for(let i=0;i<7;i++){ const z=-12-i*3,x=34.6-i*.28; this.g('wall2',new THREE.TorusGeometry(.7,.28,6,12),x,this.h(x,z)+.2,z,Math.PI/2); }
    for(let i=0;i<64;i++){ const x=rr(36.5,52),z=rr(-9,8); if(Math.abs(z-(x-41)*.3)<.8||(x>47&&z>4)) continue; this.palm(x,z); }
    // palm-frond houses
    for(const [x,z,r] of [[30,3,.2],[32.8,5.6,-.3],[28.4,7.4,.5],[33.4,1.6,.1]]){ this.box('terra',x,0,z,2.6,1.3,1.9,r); const q=new THREE.CylinderGeometry(1.15,1.15,2.9,3); q.rotateZ(Math.PI/2); q.rotateX(Math.PI/6+Math.PI); q.scale(1,.7,1); this.g('trunk',q,x,1.62,z,0,r); }
    // watchtower + wall
    this.cyl('wall2',54,0,-5,1.9,4.6,1.5,20); this.cyl('wall2',54,4.6,-5,1.15,1.8,1.05,20); this.box('wall2',57.4,0,-5,5,1.9,.4); this.box('wall2',59.8,0,-2.4,.4,1.9,5.4);
  }
  greening(){
    // ordered planting: a grid, as against the clustered oasis
    for(let x=62;x<=80;x+=1.35) for(let z=-10;z<=9;z+=1.35) if(Math.abs(z+.65)>1.5) this.tree(x,z,.92);
    this.box('wall2',71,.02,-.6,21,.05,1.5); for(let x=62;x<=80;x+=2.7) this.box('blue',x+.66,.02,-.6,.08,.05,19);
  }
  coast(){
    this.box('blue',92,.03,7.6,20,.06,10.6);
    for(let i=0;i<5;i++){ const q=new THREE.CylinderGeometry(.8,.8,7,14); q.rotateX(Math.PI/2); this.g('steel',q,85+i*2.1,1.5,-3.6); this.box('black',85+i*2.1,0,-5.6,1,.8,.4); this.box('black',85+i*2.1,0,-1.6,1,.8,.4); }
    this.box('wall',90,0,-9,12,3.4,2.6); for(const x of [86,90,94]) { this.cyl('wall',x,3.4,-9,.5,7.4,.4); this.cyl('terra',x,9.8,-9,.46,.6,.43); }
    for(const z of [-7,-1.8]) { this.cyl('wall',99.4,0,z,2,1.9,2,28); this.g('wall2',new THREE.SphereGeometry(2,24,8,0,6.3,0,1.1).scale(1,.4,1),99.4,1.35,z); }
    this.tube('steel',[[86,.5,0],[86,.35,4],[86,.2,9]],.22,8,16); this.tube('black',[[96,.5,0],[96,.35,4],[97,.2,9.5]],.22,8,16);
    // greenhouses
    for(let i=0;i<4;i++){ const q=new THREE.CylinderGeometry(.85,.85,5,12,1,false,0,Math.PI); q.rotateZ(Math.PI/2); q.rotateX(-Math.PI/2); this.g('glass',q,106.2,0,-8+i*2.1); }
  }
  masdar(){
    // the built fragment: tight blocks, shaded lanes
    const B=[[-5,-5],[-1.4,-5],[2.2,-5],[-5,-1.4],[2.2,-1.4],[-5,2.2],[-1.4,2.2],[2.2,2.2]];
    B.forEach(([a,b],i)=>{ const x=134+a,z=-2+b,h=[4.6,5.2,4.4,4.9,5.6,4.2,4.8,4.4][i]; this.box(i%3===1?'wall':'terra',x,1,z,3,h,3); this.box('wall2',x,1+h,z,3.2,.2,3.2); this.box('panel',x,1.45+h,z,3.3,.1,3.3,0,0);
      for(let y=2;y<h;y+=1){ this.box('wall',x,y,z+1.56,2.5,.36,.12); this.box('wall',x-1.56,y,z,.12,.36,2.5);} });
    this.box('wall2',132.7,0,-3.3,12.2,1,12.2);
    // wind tower
    for(let i=0;i<3;i++){ const a=i*2.094; this.rod('steel',[132.6+Math.cos(a)*.9,1,-3.4+Math.sin(a)*.9],[132.6+Math.cos(a)*.55,13,-3.4+Math.sin(a)*.55],.12); } this.cyl('wall',132.6,6,-3.4,.5,6,.5,12); this.cyl('steel',132.6,12.4,-3.4,1,.9,1,12);
    // pod car track to the car park: the single route that operated
    this.box('wall',130.5,.02,7.2,17,.1,.9); this.pods=[125,131.4,135.6].map(x=>{ const g=new THREE.Group(); const a=new THREE.Mesh(new THREE.SphereGeometry(.55,18,10).scale(1.35,.82,.8),this.m.wall), b=new THREE.Mesh(new THREE.SphereGeometry(.48,18,10).scale(1.15,.7,.92),this.m.panel); a.position.y=.5; b.position.y=.56; a.castShadow=true; g.add(a,b); g.position.set(x,0,7.2); g.userData.x=x; this.s.add(g); return g; });
    for(let i=0;i<18;i++) this.box(i%4?'black':'wall',118.4+(i%6)*1.05,.02,5.4+Math.floor(i/6)*1.9,.62,.42,1.2);
    // the unbuilt plan: outlines only
    const O=(x,z,w,d)=>{ for(const s of [-1,1]){ this.box('line',x,.03,z+s*d/2,w,.05,.07); this.box('line',x+s*w/2,.03,z,.07,.05,d);} };
    for(let x=143;x<=155;x+=4) for(let z=-9;z<=9;z+=4) O(x,z,3,3); for(let x=118;x<=126;x+=4) for(let z=-9;z<=1;z+=4) if(x<125) O(x,z,3,3); O(137,0,44,23);
    // PV field
    for(let x=110;x<=115;x+=1.7) for(let z=-9;z<=8;z+=1.5) this.box('panel',x,.5,z,1.4,.07,1,0,.42);
  }
  energy(){
    for(let i=0;i<9;i++){ const z=-9.5+i*2.2; const q=new THREE.CylinderGeometry(.95,.95,15,12,1,true,-1.15,2.3); q.rotateZ(Math.PI/2); q.rotateX(Math.PI*.82);
      const b=q.clone(); this.g('glass',q,168,1.5,z); const ix=b.toNonIndexed(); const a=ix.attributes.position.array; for(let k=0;k<a.length;k+=9) for(let j=0;j<3;j++){const t=a[k+3+j];a[k+3+j]=a[k+6+j];a[k+6+j]=t;} this.g('steel',ix,168,1.48,z);
      this.box('black',168,1.5,z,15,.08,.08); for(let x=161;x<=175;x+=3.5) this.box('black',x,0,z+.2,.12,1.1,.12); }
    for(let i=0;i<4;i++){ const x=180.5+i*4.7,z=-4; this.cyl('wall',x,0,z,1.85,4.2,1.85,32); this.g('wall',new THREE.SphereGeometry(1.85,28,10,0,6.3,0,Math.PI/2),x,4.2,z); this.box('wall2',x,0,z+3,3.6,2.5,2.4); this.box('wall',x-.2,0,z+5.8,4,1.9,2.8); this.cyl('steel',x+1.6,0,z-2.3,.14,7,.12,6); }
  }
  expo(){
    // trellis dome
    const cx=205,cz=-2,r=7.2; const pt=(a,b)=>[cx+Math.cos(a)*Math.cos(b)*r,Math.sin(b)*r*.98,cz+Math.sin(a)*Math.cos(b)*r];
    const N=18,K=6; for(let j=0;j<K;j++) for(let i=0;i<N;i++){ const o=j%2*.5,a=(i+o)/N*6.2832,b=j/K*1.32,b2=(j+1)/K*1.32; const a1=(i+o+.5)/N*6.2832,a0=(i+o-.5)/N*6.2832; this.rod('terra',pt(a,b),pt(a1,b2),.1); this.rod('terra',pt(a,b),pt(a0,b2),.1); if(j) this.rod('terra',pt(a,b),pt(a+6.2832/N,b),.07); }
    this.cyl('wall2',cx,0,cz,8.6,.25,8.6,48);
    // disc canopy on a funnel + energy trees
    const q=new THREE.CylinderGeometry(6.2,5.7,.5,48); this.g('panel',q,221,6.6,-3,.1); this.g('wall',new THREE.CylinderGeometry(4.4,1.5,6.2,28,1,false),221,3.2,-3);
    for(const [x,z] of [[213.6,4],[216.6,6.4],[226.5,5],[229,0]]){ this.cyl('steel',x,0,z,.13,3.2,.1,6); this.g('panel',new THREE.CylinderGeometry(1.5,1.4,.12,20),x,3.3,z,.18); }
    for(let i=0;i<26;i++){ const a=rr(0,6.28),d=rr(9.4,11); const x=cx+Math.cos(a)*d,z=cz+Math.sin(a)*d; if(z<10&&z>-11) this.palm(x,z,2); }
  }
  finance(){
    for(const [x,z,w,h] of [[236,-5,3.4,19],[241,-6,3.4,23],[246,-5,3.4,21],[251,-6,3,17]]){ this.box('glass',x,0,z,w,h,w); for(let y=1;y<h;y+=1.15) this.box('wall',x,y,z,w+.14,.2,w+.14); this.box('steel',x,h,z,w*.7,.7,w*.7); }
    this.box('wall',243.5,0,2,13,1.8,5.4); this.box('wall2',243.5,1.8,2,13.6,.2,6); this.cyl('glass',243.5,0,2,2.2,3.4,2.2,24);
    for(const [x,z,w,h] of [[231,-3,2.6,9],[256,-4,2.8,12],[260,-6,2.4,8],[256.6,3,2.8,5]]){ this.box('wall',x,0,z,w,h,w); for(let y=1;y<h;y+=1.2) this.box('panel',x,y,z,w+.04,.36,w+.04); }
    this.box('blue',243,.03,10.4,36,.06,5);
  }
  // Al Reyadah, on a block of its own: steelworks, capture, buried pipeline, reservoir, recovered oil
  reyadah(){
    const A=456,B=544,ZF=13,ZB=-20,cx=(A+B)/2,w=B-A; this.box('ground',cx,-.3,(ZF+ZB)/2,w,.3,ZF-ZB);
    let y=-.3; [['s1',1.1],['s2',2.2],['s1',1],['s3',2.6],['s2',1.1],['s4',4.2]].forEach(([m,h],i)=>{ y-=h; this.box(m,cx,y,(ZF+ZB)/2+(i%2?.12:0),w+(i%2?.2:0),h,ZF-ZB); });
    // steelworks: long mill halls, reduction tower, stacks, conveyor, hot metal
    for(let i=0;i<3;i++){ const z=-11+i*5.2; this.box('wall',465,0,z,14,4,4.6); for(let x=459.4;x<=471;x+=2.8){ const q=new THREE.CylinderGeometry(1.1,1.1,4.6,3); q.rotateX(-Math.PI/2); this.g('steel',q,x,4.3,z); } for(let x=459.5;x<=471;x+=2.3) this.box('panel',x,1.2,z+2.32,1.3,1.5,.06); }
    this.box('hot',465,.5,1.8,9,.35,.12); this.box('hot',472.1,.6,-5.8,.1,1.6,2.2);
    for(const [a,b] of [[-1.7,-1.7],[1.7,-1.7],[-1.7,1.7],[1.7,1.7]]) this.box('black',476.5+a,0,-5+b,.3,17,.3);
    for(let k=2.5;k<17.5;k+=2.5) this.box('black',476.5,k,-5,3.9,.16,3.9);
    this.cyl('steel',476.5,3,-5,1.35,12.5,1.1,20); this.cyl('terra',476.5,1.2,-5,.4,2,1.3,20); this.rod('steel',[463,1,-15],[476,16.4,-6],.4);
    for(const [x,h] of [[460,13],[464.5,15.5],[469,13]]){ this.cyl('wall',x,0,-15.5,.7,h,.5,16); this.cyl('terra',x,h-1.2,-15.5,.56,.7,.54,16); }
    // capture: gas duct, absorber columns, compressors
    this.tube('co2',[[477.6,14,-4],[480,14.6,-3],[483,13,-2],[484.5,11.6,-2]],.42,10,30);
    for(const [x,z,r,h] of [[484.5,-2,1.25,11.5],[488.4,-3.4,.95,9]]){ this.cyl('wall',x,0,z,r,h,r,24); this.g('wall',new THREE.SphereGeometry(r,20,8,0,6.3,0,1.57),x,h,z); for(let k=2;k<h;k+=2.4) this.cyl('steel',x,k,z,r+.22,.14,r+.22,24); }
    for(let i=0;i<3;i++){ const q=new THREE.CylinderGeometry(.75,.75,3.2,16); q.rotateX(Math.PI/2); this.g('steel',q,484.6+i*2.3,1.1,4.4); this.box('black',484.6+i*2.3,0,4.4,1,.5,2.6); }
    this.tube('co2',[[484.5,.8,-.6],[484.8,.7,2],[486.8,.7,6.4],[490.5,.7,8]],.26,10,30);
    // the buried pipeline, then down the injection well
    this.tube('co2',[[490.5,.7,8],[491.6,.7,11],[492,.4,ZF+.5],[492.3,-1.6,ZF+.55],[494,-2.7,ZF+.55],[500,-2.8,ZF+.55],[508,-2.8,ZF+.55],[515,-2.8,ZF+.55],[517.4,-3.2,ZF+.55],[518,-5,ZF+.55],[518,-8,ZF+.55],[518,-10.4,ZF+.55]],.42,12,240);
    for(let x=496;x<516;x+=4){ const q=new THREE.CylinderGeometry(.56,.56,.28,14); q.rotateZ(Math.PI/2); this.g('steel',q,x,-2.8,ZF+.55); }
    this.box('steel',518,0,ZF-1.6,1.6,1.5,1.6); this.cyl('co2',518,-3.2,ZF+.55,.2,4.2,.2,10);
    for(let i=0;i<9;i++) this.tree(495+i*2.4,-9+(i*37%11),.8);
    // reservoir: dark rock holding oil; carbon dioxide spreads from the left and drives oil to the right
    const lens=(m,x,yy,a,b,z,d=.4)=>{ const q=new THREE.CylinderGeometry(1,1,d,48); q.rotateX(Math.PI/2); q.scale(a,b,1); this.g(m,q,x,yy,z); };
    lens('res',525.5,-10.3,14.5,1.75,ZF+.1); lens('up',531.5,-10.35,5.2,1,ZF+.22);
    const pm=new THREE.Mesh(new THREE.CylinderGeometry(1,1,.4,48).rotateX(Math.PI/2),new THREE.MeshStandardMaterial({color:0x8FB4C2,emissive:0x4FA3C4,emissiveIntensity:.35,roughness:.6})); pm.position.set(518.6,-10.35,ZF+.3); pm.scale.set(6.2,1.12,1); this.s.add(pm); this.plume=pm;
    // the oil comes up, through a wellhead and away to storage
    this.tube('up',[[533.5,-10.3,ZF+.55],[533.5,-6,ZF+.55],[533.5,-2,ZF+.55],[533.5,.5,ZF+.45],[534,1.2,ZF-1],[535,1.2,8],[537,1.2,3]],.42,12,160);
    this.box('black',533.5,0,ZF-2.2,1.5,1.3,1.5);
    // pump jack
    this.rod('black',[527.4,0,4.6],[528.6,4.6,5.5],.16); this.rod('black',[529.8,0,4.6],[528.6,4.6,5.5],.16); this.rod('black',[527.4,0,6.4],[528.6,4.6,5.5],.16); this.rod('black',[529.8,0,6.4],[528.6,4.6,5.5],.16);
    this.rod('terra',[524.6,4,5.5],[532.4,5.4,5.5],.26); this.box('terra',532.5,4,5.5,.7,2.1,.7); this.rod('steel',[532.8,0,5.5],[532.8,4.2,5.5],.06); this.box('steel',524.6,0,5.5,2,1.7,1.6);
    for(const [x,z] of [[538.4,-1.5],[538.4,-7.6],[531.6,-7.6]]){ this.cyl('wall',x,0,z,2.5,2.9,2.5,30); this.cyl('wall2',x,2.9,z,2.54,.18,2.3,30); }
  }
  // the live parts: pod cars shuttle on their only route, and a pulse runs along the pipeline
  get podX(){ return this.pods[0].position.x; }
  tick(t){
    this.time.value=t;
    const g=1-Math.pow(1-Math.min(1,(t%9)/7),2); this.plume.scale.x=2.2+4*g;
    if(!this.glow){ const k=.5-.5*Math.cos(t*.42); for(const p of this.pods) p.position.x=p.userData.x+k*2.6; this.r.shadowMap.needsUpdate=true; }
  }
  size(w,h,dpr){ this.r.setPixelRatio(dpr); this.r.setSize(w,h,false); }
  render(tx){
    const k=this.dark, e=THREE.MathUtils.lerp;
    this.s.background.copy(this.bgL).lerp(this.bgD,k); this.s.fog.color.copy(this.s.background);
    const d=this.cam.position.distanceTo(new THREE.Vector3(tx,0,0)); this.s.fog.near=d*1.15+18; this.s.fog.far=d*2.6+110;
    this.hemi.intensity=e(1.75,.62,k); this.sun.intensity=e(2.15,.95,k); this.sun.color.setHex(0xfff3df).lerp(new THREE.Color(0x9fb8c4),k);
    this.m.pipe.emissiveIntensity=this.glow*1.15; this.m.co2.emissiveIntensity=this.glow*.95; this.m.up.emissiveIntensity=this.glow*1.05;
    const x=Math.round(tx/6)*6, wide=d>90?1:0, key=x+wide*1e4; if(key!==this.sx){ this.sx=key; const c=this.sun.shadow.camera, w=wide?165:62; c.left=-w;c.right=w;c.top=w*.8;c.bottom=-w*.8;c.far=wide?520:260;c.updateProjectionMatrix();
      const K=wide?2.2:1; this.sun.target.position.set(wide?118:x,0,0); this.sun.position.set((wide?118:x)-48*K,58*K,42*K); this.sun.updateMatrixWorld(); this.sun.target.updateMatrixWorld(); this.r.shadowMap.needsUpdate=true; }
    this.r.render(this.s,this.cam);
  }
}
