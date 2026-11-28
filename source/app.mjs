import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {SMAAPass} from 'three/addons/postprocessing/SMAAPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';

/* =====================================================================
   Two-story concept tour. Plan coordinates are in FEET (x east, y south),
   modeled to proportion from a published plan image that has no dimensions.
   ===================================================================== */
const PLAN=window.PLAN;
const F=0.3048, S=F, CX=22, CY=16, H=2.74, LH=3.09, GAR=-0.36, EYE=1.6, GROUND=-0.39, TP=LH+H;
const wx=x=>(x-CX)*F, wz=y=>(y-CY)*F, px=X=>X/F+CX, py=Z=>Z/F+CY;
const DEG=Math.PI/180;
const isTouch = matchMedia('(pointer:coarse)').matches;
const $=id=>document.getElementById(id);
let dirty=2,shadowDirty=true;function invalidate(){dirty=Math.max(dirty,2);}
const setLoad=t=>{const e=$('load');if(e)e.textContent=t;};

/* ---------------- renderer ---------------- */
const canvas=$('gl');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
const LITE=!!window.__lite;
let DPR=Math.min(devicePixelRatio||1, LITE?1:(isTouch?1.5:1.75));
renderer.setPixelRatio(DPR);
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.AgXToneMapping; renderer.toneMappingExposure=1.0;
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate=false;
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(70,1,0.05,1300); camera.rotation.order='YXZ';
const pmrem=new THREE.PMREMGenerator(renderer);
scene.environment=pmrem.fromScene(new RoomEnvironment(),0.04).texture;

/* ---------------- loading ---------------- */
let loaded=0,total=0;
function tick(){loaded++;const pc=Math.round(loaded/total*100);setLoad(`Loading the home… ${pc}%`);const b=$('loadFill');if(b)b.style.width=pc+'%';}
async function blobURL(path){const r=await fetch(path);if(!r.ok)throw new Error(path+' '+r.status);return URL.createObjectURL(await r.blob());}
const tl=new THREE.TextureLoader();
async function loadTex(name,srgb){total++;const url=await blobURL('assets/tex/'+name+'.jpg');const t=await tl.loadAsync(url);URL.revokeObjectURL(url);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());if(srgb)t.colorSpace=THREE.SRGBColorSpace;tick();return t;}
async function loadSky(name){total++;const url=await blobURL('assets/'+name+'.jpg');const t=await tl.loadAsync(url);t.colorSpace=THREE.SRGBColorSpace;t.generateMipmaps=false;t.minFilter=THREE.LinearFilter;tick();return t;}
const gl=new GLTFLoader();
gl.register(parser=>{parser.textureLoader=new THREE.TextureLoader(parser.options.manager);return{name:'useImageElements'};});
async function loadGLB(name){total++;const r=await fetch('assets/models/'+name+'.glb');if(!r.ok)throw new Error(name+' '+r.status);
  const g=await gl.parseAsync(await r.arrayBuffer(),'');tick();return g;}
async function loadVol(name){total++;const url=await blobURL('assets/'+name+'.png');const img=new Image();img.src=url;await img.decode();
  const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);
  const d=g.getImageData(0,0,c.width,c.height).data;URL.revokeObjectURL(url);
  const NX=PLAN.vol.nx,NY=PLAN.vol.ny,NZ=8,out=new Uint8Array(NX*NY*NZ*4);
  for(let z=0;z<NZ;z++)for(let y=0;y<NY;y++){const so=(y*c.width+z*NX)*4;out.set(d.subarray(so,so+NX*4),((z*NY+y)*NX)*4);}
  const t=new THREE.Data3DTexture(out,NX,NY,NZ);t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;t.minFilter=t.magFilter=THREE.LinearFilter;
  t.wrapS=t.wrapT=t.wrapR=THREE.ClampToEdgeWrapping;t.unpackAlignment=1;t.needsUpdate=true;tick();return {tex:t,data:out};}

const TEXN=['oak_floor_col','oak_floor_nrm','oak_floor_rgh','oak_col','oak_nrm','walnut_col','walnut_nrm','marble_col','marble_nrm','weave_col','weave_nrm','linen_col','linen_nrm',
 'carpet_col','carpet_nrm','rug_beni_col','rug_beni_nrm','rug_vintage_col','rug_vintage_nrm','subway_col','subway_nrm','stone_tile_col','stone_tile_nrm','shower_tile_col','shower_tile_nrm',
 'concrete_col','concrete_nrm','paint_nrm','grass_col','grass_nrm','siding_col','siding_nrm','brick_col','brick_nrm','bnb_col','bnb_nrm','shingle_col','shingle_nrm','seam_nrm','art1','art2','art3','art4'];
const MODELS=['sofa','leather','chair','pouf','plant','vase','lamp','dish','avocado','bottle','teacup','lantern'];
const T={};
setLoad('Loading the home…');
const [texList,skyDay,skyNight,G,volList]=await Promise.all([
  Promise.all(TEXN.map(n=>loadTex(n,/_col$|^art/.test(n)))),
  loadSky('sky_day'),loadSky('sky_night'),
  Promise.all(MODELS.map(loadGLB)).then(a=>Object.fromEntries(MODELS.map((n,i)=>[n,a[i]]))),
  Promise.all(['vol_sky_a','vol_sky_b','vol_lamp_a','vol_lamp_b'].map(loadVol))
]);
TEXN.forEach((n,i)=>T[n]=texList[i]);
const VOL={skyA:volList[0],skyB:volList[1],lampA:volList[2],lampB:volList[3]};
function tx(name,tile,rot){const t=T[name].clone();t.needsUpdate=true;t.repeat.set(1/tile,1/tile);if(rot)t.rotation=rot;return t;}


/* ---------------- materials ---------------- */
const ALLMATS=[];
function std(o){const m=new THREE.MeshStandardMaterial(Object.assign({roughness:.85,metalness:0},o));ALLMATS.push(m);return m;}
function phys(o){const m=new THREE.MeshPhysicalMaterial(Object.assign({roughness:.5,metalness:0},o));ALLMATS.push(m);return m;}
const nS=v=>new THREE.Vector2(v,v);
const M={
  wall:  std({color:'#f1eee8',roughness:.92,normalMap:tx('paint_nrm',0.6),normalScale:nS(0.18),side:THREE.DoubleSide}),
  cap:   std({color:'#3d4045',roughness:1}),
  trim:  std({color:'#fbfaf7',roughness:.42}),
  ceil:  std({color:'#fbfaf8',roughness:.95,side:THREE.DoubleSide,emissive:'#fff8ee',emissiveIntensity:0}),
  floor: std({map:tx('oak_floor_col',2.4),normalMap:tx('oak_floor_nrm',2.4),roughnessMap:tx('oak_floor_rgh',2.4),roughness:1,normalScale:nS(0.55),envMapIntensity:0.9}),
  carpet:std({color:'#d9d3c8',map:tx('carpet_col',0.7),normalMap:tx('carpet_nrm',0.35),normalScale:nS(0.7),roughness:1}),
  stone: std({map:tx('stone_tile_col',1.22),normalMap:tx('stone_tile_nrm',1.22),roughness:.38,normalScale:nS(0.6)}),
  subway:phys({map:tx('subway_col',1.22),normalMap:tx('subway_nrm',1.22),roughness:.12,clearcoat:.6,clearcoatRoughness:.15,normalScale:nS(0.9)}),
  shower:phys({map:tx('shower_tile_col',0.81),normalMap:tx('shower_tile_nrm',0.81),roughness:.18,clearcoat:.4,normalScale:nS(0.9)}),
  marble:phys({map:tx('marble_col',1.6),normalMap:tx('marble_nrm',1.6),roughness:.14,clearcoat:.5,clearcoatRoughness:.12,normalScale:nS(0.2)}),
  conc:  std({map:tx('concrete_col',3),normalMap:tx('concrete_nrm',3),roughness:.92,normalScale:nS(0.4)}),
  garFloor:std({color:'#c9c6c0',map:tx('concrete_col',3),normalMap:tx('concrete_nrm',3),roughness:.55,normalScale:nS(0.3)}),
  siding:std({color:'#ecebe7',map:tx('siding_col',1.07),normalMap:tx('siding_nrm',1.07),roughness:.7,normalScale:nS(1.0)}),
  oak:   std({map:tx('oak_col',0.9),normalMap:tx('oak_nrm',0.9),roughness:.55,normalScale:nS(0.35)}),
  walnut:std({map:tx('walnut_col',0.9),normalMap:tx('walnut_nrm',0.9),roughness:.45,normalScale:nS(0.35)}),
  cab:   std({color:'#f4f2ee',roughness:.48}),
  island:std({color:'#2f3a44',roughness:.48}),
  hw:    std({color:'#1d1e20',roughness:.35,metalness:.6}),
  chrome:std({color:'#e6e8ea',roughness:.12,metalness:1}),
  steel: std({color:'#d4d7da',roughness:.3,metalness:.55}),
  blackGlass:phys({color:'#0e0f11',roughness:.06,clearcoat:1}),
  porcelain:phys({color:'#fbfbfa',roughness:.08,clearcoat:1,clearcoatRoughness:.05}),
  basin: phys({color:'#f6f6f5',roughness:.1,clearcoat:1,side:THREE.BackSide}),
  steelBasin:std({color:'#bfc3c7',roughness:.3,metalness:.9,side:THREE.BackSide}),
  glass: phys({color:'#dbe9f0',roughness:.02,metalness:0,transparent:true,opacity:.1,depthWrite:false,side:THREE.DoubleSide,envMapIntensity:1.6}),
  mirror:phys({color:'#cfd9df',roughness:.06,metalness:.35,clearcoat:1,envMapIntensity:1.8}),
  frame: std({color:'#1f2124',roughness:.5,metalness:.2}),
  door:  std({color:'#fbfaf7',roughness:.42}),
  frontDoor:std({color:'#2f3a44',roughness:.4}),
  upholst:std({color:'#c9c1b4',map:tx('weave_col',0.14),normalMap:tx('weave_nrm',0.14),normalScale:nS(0.8),roughness:.95}),
  fabric2:std({color:'#e7e1d6',map:tx('weave_col',0.14),normalMap:tx('weave_nrm',0.14),normalScale:nS(0.8),roughness:.95}),
  sheet: std({color:'#fbfaf7',map:tx('linen_col',0.3),normalMap:tx('linen_nrm',0.3),normalScale:nS(0.6),roughness:.95}),
  duvet: std({color:'#f7f5f0',map:tx('linen_col',0.3),normalMap:tx('linen_nrm',0.3),normalScale:nS(0.7),roughness:.95}),
  throwM:std({color:'#6b7b8c',map:tx('weave_col',0.09),normalMap:tx('weave_nrm',0.09),normalScale:nS(1.2),roughness:1}),
  accent:std({color:'#2f3a44',roughness:.9,normalMap:tx('weave_nrm',0.12),normalScale:nS(0.8)}),
  ceramic:phys({color:'#e9e5dc',roughness:.25,clearcoat:.6}),
  ceramic2:phys({color:'#3b4148',roughness:.3,clearcoat:.5}),
  brass: std({color:'#c9a45c',roughness:.28,metalness:1}),
  shade: std({color:'#f4efe4',map:tx('linen_col',0.2),roughness:1,side:THREE.DoubleSide,emissive:'#ffd9a0',emissiveIntensity:0}),
  bulb:  std({color:'#fff6e8',emissive:'#ffe2b0',emissiveIntensity:0.3}),
  canLight:std({color:'#ffffff',emissive:'#fff1d6',emissiveIntensity:0.15,roughness:.4}),
  screen:phys({color:'#08090a',roughness:.08,clearcoat:1}),
  book1: std({color:'#8b8174',roughness:.9}), book2:std({color:'#3e4a56',roughness:.9}), book3:std({color:'#c8b89c',roughness:.9}), book4:std({color:'#7a4b3a',roughness:.9}),
  rubber:std({color:'#151515',roughness:.9}),
  white: std({color:'#f6f6f4',roughness:.35}),
  appliance:phys({color:'#f3f3f1',roughness:.25,clearcoat:.6}),
  darkGlass:phys({color:'#1b2228',roughness:.05,transparent:true,opacity:.75,clearcoat:1}),
  plant: std({color:'#4b6b3c',roughness:.9}),
  mulch: std({color:'#3a2a1f',roughness:1,map:tx('concrete_col',1.2)}),
  shrub: std({color:'#3f5a31',roughness:.95,normalMap:tx('carpet_nrm',0.25),normalScale:nS(2)}),
  towel: std({color:'#f3efe7',map:tx('carpet_col',0.25),normalMap:tx('carpet_nrm',0.12),normalScale:nS(1),roughness:1}),
  rugFam:std({map:T.rug_vintage_col,normalMap:T.rug_vintage_nrm,roughness:1,normalScale:nS(0.8)}),
  rugBed:std({map:T.rug_beni_col,normalMap:T.rug_beni_nrm,roughness:1,normalScale:nS(0.9)}),
  rugRound:std({map:T.rug_beni_col,normalMap:T.rug_beni_nrm,roughness:1,normalScale:nS(0.9)}),
  art1:std({map:T.art1,roughness:.9}),art2:std({map:T.art2,roughness:.9}),art3:std({map:T.art3,roughness:.9}),art4:std({map:T.art4,roughness:.9}),
  garageDoor:std({color:'#f2f1ed',roughness:.55}),
  winFrame:std({color:'#1f2124',roughness:.45,metalness:.1}),
  curtain:std({color:'#f2eee6',map:tx('linen_col',0.35),normalMap:tx('linen_nrm',0.35),normalScale:nS(0.6),roughness:1,side:THREE.DoubleSide}),
  lantern:std({color:'#f6efe2',emissive:'#ffcf80',emissiveIntensity:0,roughness:.3}),
  grass: std({map:tx('grass_col',2.6),normalMap:tx('grass_nrm',2.6),normalScale:nS(0.8),roughness:1,transparent:true}),
};
/* ---------------- batching builder ---------------- */
const BATCH=new Map();
let XF=new THREE.Matrix4();
const _q=new THREE.Quaternion(),_e=new THREE.Euler(),_v=new THREE.Vector3(),_s=new THREE.Vector3();
function L(x,y,z,ry=0,rx=0,rz=0,sx=1,sy=1,sz=1){_e.set(rx,ry,rz,'YXZ');return new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromEuler(_e),new THREE.Vector3(sx,sy,sz));}
function at(planX,planY,rotDeg,fn,baseY=0){const prev=XF;XF=prev.clone().multiply(L(wx(planX)*(prev===IDENT?1:1),baseY,wz(planY),rotDeg*DEG));fn();XF=prev;}
const IDENT=XF;
function worldUV(g){const p=g.attributes.position,n=g.attributes.normal,uv=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i));let u,v;
    if(ay>=ax&&ay>=az){u=p.getX(i);v=p.getZ(i);}else if(ax>=az){u=p.getZ(i);v=p.getY(i);}else{u=p.getX(i);v=p.getY(i);}uv[i*2]=u;uv[i*2+1]=v;}
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));}
function add(mat,geo,local,o={}){
  let g=geo.index?geo.toNonIndexed():geo;
  g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(XF,local));
  if(!g.attributes.normal)g.computeVertexNormals();
  if(!o.keepUV||!g.attributes.uv)worldUV(g);
  for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);
  const key=mat.uuid+(o.noShadow?'|n':'');
  if(!BATCH.has(key))BATCH.set(key,{mat,geos:[],noShadow:!!o.noShadow});BATCH.get(key).geos.push(g);}
function box(mat,w,h,d,x,y,z,o={}){const r=Math.min(o.r||0,w/2-1e-4,h/2-1e-4,d/2-1e-4);
  const g=r>0.0005?new RoundedBoxGeometry(w,h,d,Math.min(o.seg||1,isTouch?2:3),r):new THREE.BoxGeometry(w,h,d);add(mat,g,L(x,y+h/2,z,o.ry||0,o.rx||0,o.rz||0),o);}
function cyl(mat,rt,rb,h,x,y,z,o={}){add(mat,new THREE.CylinderGeometry(rt,rb,h,o.seg||24,1,!!o.open),L(x,y+h/2,z,o.ry||0,o.rx||0,o.rz||0),o);}
function lathe(mat,pts,x,y,z,o={}){add(mat,new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(p[0],p[1])),o.seg||32),L(x,y,z,o.ry||0,o.rx||0,o.rz||0,o.sx||1,o.sy||1,o.sz||1),o);}
function sph(mat,r,x,y,z,o={}){add(mat,new THREE.SphereGeometry(r,o.ws||20,o.hs||14,0,Math.PI*2,0,o.half?Math.PI/2:Math.PI),L(x,y,z,o.ry||0,o.rx||0,o.rz||0,o.sx||1,o.sy||1,o.sz||1),o);}
function tube(mat,pts,r,o={}){const c=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],p[1],p[2])));add(mat,new THREE.TubeGeometry(c,o.ts||28,r,o.rs||10,false),new THREE.Matrix4(),o);}
function torus(mat,R,r,x,y,z,o={}){add(mat,new THREE.TorusGeometry(R,r,o.rs||10,o.ts||32,o.arc||Math.PI*2),L(x,y,z,o.ry||0,o.rx||0,o.rz||0,o.sx||1,o.sy||1,o.sz||1),o);}
function plane(mat,w,h,x,y,z,o={}){add(mat,new THREE.PlaneGeometry(w,h,o.sw||1,o.sh||1),L(x,y,z,o.ry||0,o.rx||0,o.rz||0),Object.assign({keepUV:!o.worldUV},o));}
// plan-unit helpers (world space)
function PB(mat,x0,y0,x1,y1,h0,h1,o={}){const prev=XF;XF=ROOT;box(mat,Math.abs(x1-x0)*S,h1-h0,Math.abs(y1-y0)*S,wx((x0+x1)/2),h0,wz((y0+y1)/2),o);XF=prev;}
const SOL=[[],[]];let LV=0;
function solid(x0,y0,x1,y1){SOL[LV].push([Math.min(x0,x1),Math.min(y0,y1),Math.max(x0,x1),Math.max(y0,y1)]);}
function flushBatches(parent){for(const {mat,geos,noShadow} of BATCH.values()){if(!geos.length)continue;const g=mergeGeometries(geos,false);
  const m=new THREE.Mesh(g,mat);m.castShadow=!noShadow&&!mat.transparent;m.receiveShadow=true;parent.add(m);}BATCH.clear();}


/* ---------------- extra materials ---------------- */
Object.assign(M,{
  brick:  std({map:tx('brick_col',0.6),normalMap:tx('brick_nrm',0.6),normalScale:nS(1.1),roughness:.82}),
  bnb:    std({map:tx('bnb_col',0.4),normalMap:tx('bnb_nrm',0.4),normalScale:nS(1.3),roughness:.7,side:THREE.DoubleSide}),
  shingle:std({map:tx('shingle_col',1.0),normalMap:tx('shingle_nrm',1.0),normalScale:nS(1.2),roughness:.96}),
  shingleX:std({map:tx('shingle_col',1.0,Math.PI/2),normalMap:tx('shingle_nrm',1.0,Math.PI/2),normalScale:nS(1.2),roughness:.96}),
  metalRoof:std({color:'#4a3426',normalMap:tx('seam_nrm',0.4),normalScale:nS(1.6),roughness:.42,metalness:.65,side:THREE.DoubleSide}),
  epoxy:  phys({color:'#c4c6c8',map:tx('concrete_col',3),roughness:.22,clearcoat:.6,clearcoatRoughness:.2}),
  soot:   std({color:'#0d0c0b',roughness:1}),
  flame:  std({color:'#ffb060',emissive:'#ff7a20',emissiveIntensity:1.5,roughness:1}),
  drive:  std({color:'#d9d6cf',map:tx('concrete_col',3),normalMap:tx('concrete_nrm',3),roughness:.95,normalScale:nS(0.5)}),
  brickG: std({map:tx('brick_col',0.6),normalMap:tx('brick_nrm',0.6),normalScale:nS(1.1),roughness:.82,side:THREE.DoubleSide}),
  lap:    std({map:tx('siding_col',0.55),normalMap:tx('siding_nrm',0.55),normalScale:nS(1.0),roughness:.75}),
  cedar:  std({map:tx('walnut_col',0.7),normalMap:tx('walnut_nrm',0.7),normalScale:nS(0.5),color:'#c8905a',roughness:.6}),
  bark:   std({map:tx('walnut_col',0.5),color:'#6e5743',roughness:1}),
  clay:   std({color:'#9d5a3c',roughness:.9}),
  leafT:  std({color:'#44633a',roughness:1}),
  fallO:  std({color:'#c0671f',roughness:1}),
  fallR:  std({color:'#a63c1d',roughness:1}),
  fallA:  std({color:'#d59a35',roughness:1}),
  fallU:  std({color:'#b55423',roughness:1}),
  burg:   std({color:'#5f2430',roughness:1}),
  mumO:   std({color:'#d2691e',roughness:1}),
  mumR:   std({color:'#b33a28',roughness:1}),
  mumY:   std({color:'#d9a62e',roughness:1}),
  pumpO:  std({color:'#d5641f',roughness:.65}),
  pumpW:  std({color:'#e8e2d2',roughness:.7}),
  joint:  std({color:'#c3c0b8',roughness:.95}),
  gutter: std({color:'#3c3b39',roughness:.6,metalness:.3}),
  stepW:  std({map:tx('walnut_col',0.8),normalMap:tx('walnut_nrm',0.8),normalScale:nS(0.5),color:'#9b6b3f',roughness:.68})
});
M.garageDoor.map=tx('walnut_col',0.9);M.garageDoor.normalMap=tx('walnut_nrm',0.9);M.garageDoor.normalScale=nS(0.5);M.garageDoor.color.set('#bb8b55');M.garageDoor.roughness=.5;
M.garDoorT=std({map:tx('walnut_col',0.9),normalMap:tx('walnut_nrm',0.9),normalScale:nS(0.5),color:'#8a5e33',roughness:.55});

/* ---------------- levels ---------------- */
const GRP=[new THREE.Group(),new THREE.Group()],ceil0=new THREE.Group(),roofGroup=new THREE.Group();scene.add(GRP[0],GRP[1],ceil0,roofGroup);
const ROOTS=[new THREE.Matrix4(),new THREE.Matrix4().makeTranslation(0,LH,0)];
let ROOT=ROOTS[0];
function setLevel(l){LV=l;ROOT=ROOTS[l];XF=ROOT;}
const WTf=0.19, XTf=0.25, IT=0.375;               // half wall thicknesses / interior thickness (ft)
const DOOR_H=2.03; let HT=IT*F/2;
const WRECT=[[],[]];
const R=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];

function buildWalls(l){setLevel(l);
  for(const w of PLAN.walls){if(w.l!==l)continue;const th=w.th;
    const ops=PLAN.open.filter(o=>o.l===l&&o.a===w.a&&Math.abs(o.c-w.c)<0.05&&o.t>w.f&&o.f<w.t).sort((a,b)=>a.f-b.f);
    for(const o of ops){o.th=th;o.out=w.ext||0;o.lout=o.a==='h'?(w.ext||1):-(w.ext||1);o.isExt=!!w.ext;}
    let cur=w.f-th/2;const end=w.t+th/2,ps=[];for(const o of ops){if(o.f>cur+0.01)ps.push([cur,o.f]);cur=o.t;}if(end>cur+0.01)ps.push([cur,end]);
    const bot=l===0?GROUND:-0.02,top=(l===0&&w.ext)?LH:H,t=th*F,hz=w.a==='h';
    for(const [f,e] of ps){const len=(e-f)*F,mid=(f+e)/2;
      box(M.wall,hz?len:t,top-bot,hz?t:len,hz?wx(mid):wx(w.c),bot,hz?wz(w.c):wz(mid));
      for(const sg of [-1,1]){if(w.ext===sg||w.nb===sg)continue;const off=sg*(t/2+0.006),o2=sg*(t/2+0.008);
        box(M.trim,hz?len:0.012,0.115,hz?0.012:len,hz?wx(mid):wx(w.c)+off,0,hz?wz(w.c)+off:wz(mid));
        box(M.trim,hz?len:0.016,0.085,hz?0.016:len,hz?wx(mid):wx(w.c)+o2,H-0.085,hz?wz(w.c)+o2:wz(mid));}
      WRECT[l].push(hz?[f,w.c-th/2,e,w.c+th/2]:[w.c-th/2,f,w.c+th/2,e]);}
  }
}
function slab(outer,holes,h,mat,o={}){const dn=!!o.down,cv=p=>new THREE.Vector2(wx(p[0]),dn?wz(p[1]):-wz(p[1]));
  const sh=new THREE.Shape(outer.map(cv));for(const hl of holes||[])sh.holes.push(new THREE.Path(hl.map(cv)));
  const g=new THREE.ShapeGeometry(sh);const pos=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getX(i),pos.getY(i));
  g.rotateX(dn?Math.PI/2:-Math.PI/2);const m=new THREE.Mesh(g,mat);m.position.y=h;m.receiveShadow=o.receive!==false;m.castShadow=!!o.cast;o.parent.add(m);return m;}

/* exterior cladding: planes just outside each exterior wall, cut around the openings */
function cladding(l,mat){setLevel(l);const off=0.016,y0=l===0?GROUND+0.02:0,y1=l===0?LH:H+0.1;
  for(const w of PLAN.walls){if(w.l!==l||!w.ext)continue;const out=w.ext,ht=w.th*F/2;
    const ops=PLAN.open.filter(o=>o.l===l&&o.a===w.a&&Math.abs(o.c-w.c)<0.05&&o.t>w.f&&o.f<w.t).sort((a,b)=>a.f-b.f)
      .map(o=>[o.f,o.t,o.k==='win'?(o.sill!=null?o.sill:0.85):(o.k==='garage'?y0:0),o.k==='win'?(o.head||2.1):(o.k==='garage'?2.13+GAR:DOOR_H)]);
    const a0=w.f-w.th/2,a1=w.t+w.th/2,cuts=[a0];for(const p of ops)cuts.push(p[0],p[1]);cuts.push(a1);
    const pcs=[];for(let i=0;i<cuts.length;i+=2)pcs.push([cuts[i],cuts[i+1],y0,y1]);for(const p of ops){pcs.push([p[0],p[1],y0,p[2]]);pcs.push([p[0],p[1],p[3],y1]);}
    for(const [f,t,b,u] of pcs){if(t-f<0.02||u-b<0.01)continue;const len=(t-f)*F;
      if(w.a==='h')plane(mat,len,u-b,wx((f+t)/2),(b+u)/2,wz(w.c)+out*(ht+off),{ry:out>0?0:Math.PI,worldUV:true});
      else plane(mat,len,u-b,wx(w.c)+out*(ht+off),(b+u)/2,wz((f+t)/2),{ry:out>0?Math.PI/2:-Math.PI/2,worldUV:true});}
    if(l===1&&mat!==M.brick){const len=(a1-a0)*F+0.06,d=0.05;                                                       // belt course between brick and board-and-batten
      if(w.a==='h')box(M.trim,len,0.16,d,wx((a0+a1)/2),-0.1,wz(w.c)+out*(ht+d/2));else box(M.trim,d,0.16,len,wx(w.c)+out*(ht+d/2),-0.1,wz((a0+a1)/2));}
  }
}

/* stairs: straight flight rising north, between x=21 and x=25.5 */
const ST={x0:PLAN.stair[0],yt:PLAN.stair[1],x1:PLAN.stair[2],yb:PLAN.stair[3],n:16};
function stairH(y){return LH*Math.min(1,Math.max(0,(ST.yb-y)/((ST.yb-ST.yt)*(ST.n-1)/ST.n)));}
function inStair(x,y){return x>ST.x0&&x<ST.x1&&y>ST.yt&&y<ST.yb;}
function floorH(x,y,l){if(inStair(x,y))return stairH(y);if(l===1)return LH;if(x<21&&y>14&&y<34)return GAR;return 0;}
function buildStairs(){setLevel(0);const n=ST.n,r=LH/n,td=(ST.yb-ST.yt)/n,xc=(ST.x0+ST.x1)/2,w=(ST.x1-ST.x0-IT)*F;
  for(let i=0;i<n;i++){const yc=ST.yb-(i+0.5)*td,top=(i+1)*r;
    box(M.trim,w,top-0.04,td*F,wx(xc),0,wz(yc));
    box(M.oak,w,0.04,td*F+0.028,wx(xc),top-0.04,wz(yc)+0.014,{r:0.01});}
  const yl=(ST.yb-ST.yt)*F,ym=(ST.yb+ST.yt)/2;
  box(M.wall,IT*F,LH-H,yl,wx(ST.x0),H,wz(ym));box(M.wall,IT*F,LH-H+0.03,yl,wx(ST.x1),H,wz(ym));box(M.wall,(ST.x1-ST.x0)*F,LH-H,IT*F,wx(xc),H,wz(ST.yb));
  box(M.trim,IT*F+0.03,0.05,yl,wx(ST.x1),LH-0.03,wz(ym));
  tube(M.walnut,[[wx(ST.x0)+0.14,0.95,wz(ST.yb)],[wx(ST.x0)+0.14,0.95+LH*0.5,wz(ym+0.4)],[wx(ST.x0)+0.14,0.95+LH,wz(ST.yt+0.8)]],0.021,{ts:8});
  for(const yy of [ST.yb-1.5,ym,ST.yt+2])box(M.hw,0.1,0.02,0.02,wx(ST.x0)+0.09,0.9+stairH(yy)-0.03,wz(yy));
}
function buildRailing(){setLevel(1);const y0=ST.yt+0.15,y1=ST.yb-0.2,x=wx(ST.x1),len=(y1-y0)*F;
  for(const yy of [y0,(y0+y1)/2,y1])box(M.trim,0.1,1.02,0.1,x,0,wz(yy),{r:0.006});
  box(M.oak,0.07,0.05,len,x,0.93,wz((y0+y1)/2),{r:0.012});box(M.trim,0.05,0.04,len,x,0.08,wz((y0+y1)/2));
  const nb=Math.floor(len/0.115);for(let i=1;i<nb;i++)box(M.hw,0.014,0.81,0.014,x,0.12,wz(y0)+len*i/nb);
  solid(ST.x1-0.2,ST.yt,ST.x1+0.2,ST.yb);
}

/* roof helpers (world space) */
function slopeZ(mat,xa,xb,yE,yR,hE,hR,th=0.14){const dz=(yR-yE)*F,dh=hR-hE,Ls=Math.hypot(dz,dh),ang=Math.atan2(dh,Math.abs(dz))*(dz<0?1:-1);
  add(mat,new THREE.BoxGeometry((xb-xa)*F,th,Ls),L(wx((xa+xb)/2),(hE+hR)/2,wz((yE+yR)/2),0,ang));}
function slopeX(mat,ya,yb,xE,xR,hE,hR,th=0.14){const dx=(xR-xE)*F,dh=hR-hE,Ls=Math.hypot(dx,dh),ang=Math.atan2(dh,Math.abs(dx))*(dx>0?1:-1);
  add(mat,new THREE.BoxGeometry(Ls,th,(yb-ya)*F),L(wx((xE+xR)/2),(hE+hR)/2,wz((ya+yb)/2),0,0,ang));}
function tri(mat,p0,p1,p2){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([...p0,...p1,...p2]),3));g.computeVertexNormals();add(mat,g,new THREE.Matrix4());}


function openFrame(o,fn){
  if(o.a==='h') at(o.f,o.c,0,fn); else at(o.c,o.f,-90,fn);   // v: local x -> world +z (plan +y)
}
function casingSet(len,top,depthSide){ // interior+exterior casings around a gap of length len (m), height top
  const cw=0.075, ct=0.018;
  for(const s of [-1,1]){
    const z=s*(HT+ct/2);
    box(M.trim,cw,top+cw,ct,-cw/2,0,z); box(M.trim,cw,top+cw,ct,len+cw/2,0,z);
    box(M.trim,len+2*cw+0.02,0.09,ct+0.006,len/2,top,z);
  }
}
function shakerPanel(mat,w,h,x,y,z,face){ // raised rails/stiles on a slab face; face=+1/-1 along local z
  const st=0.075,t=0.008;
  box(mat,st,h,t,x-w/2+st/2,y,z+face*t/2); box(mat,st,h,t,x+w/2-st/2,y,z+face*t/2);
  box(mat,w-2*st,st,t,x,y,z+face*t/2); box(mat,w-2*st,st,t,x,y+h-st,z+face*t/2);
}
function lever(x,y,z,face){cyl(M.hw,0.026,0.026,0.012,x,y,z+face*0.006,{rx:Math.PI/2,seg:20});box(M.hw,0.12,0.018,0.016,x-0.05,y-0.009,z+face*0.03,{r:0.007});}
function doorSlab(len,mat,glass){ // slab in local frame: x 0..len, thickness along z, closed position
  const t=0.044; box(mat,len,DOOR_H-0.01,t,len/2,0.005,0);
  for(const f of [-1,1]){
    if(glass){ // craftsman: 3 lites over 2 panels
      const gh=1.3; box(mat,len-0.16,0.03,0.01,len/2,DOOR_H-0.1-gh-0.03,f*(t/2+0.005));
      for(let i=1;i<3;i++)box(mat,0.03,gh,0.014,0.08+(len-0.16)*i/3,DOOR_H-0.1-gh,f*(t/2+0.003),{});
      shakerPanel(mat,len-0.04,0.46,len/2,0.12,f*t/2,f);
    } else { shakerPanel(mat,len-0.02,0.78,len/2,0.1,f*t/2,f); shakerPanel(mat,len-0.02,0.95,len/2,0.98,f*t/2,f); }
    lever(len-0.07,0.92,0,f);
  }
  if(glass){box(M.glass,len-0.18,1.28,0.012,len/2,DOOR_H-0.1-1.3,0,{noShadow:true});}
}
function windowUnit(len,sill,head,o){
  // wall below sill and above head
  box(M.wall,len,sill-GROUND,2*HT,len/2,GROUND,0); box(M.wall,len,H-head,2*HT,len/2,head,0);
  // jamb liners
  box(M.trim,len,0.02,2*HT,len/2,sill,0); box(M.trim,0.02,head-sill,2*HT,0.01,sill,0); box(M.trim,0.02,head-sill,2*HT,len-0.01,sill,0); box(M.trim,len,0.02,2*HT,len/2,head-0.02,0);
  // stool + apron (interior side = -out)
  const inz=-o.lout;
  box(M.trim,len+0.14,0.025,HT+0.07,len/2,sill-0.025,inz*(HT/2+0.035)); box(M.trim,len+0.06,0.08,0.016,len/2,sill-0.105,inz*(HT+0.008));
  casingSet(len,head,0);
  // sashes: frames in style colour, double-hung with 2-over-2 grilles
  const n=Math.max(1,Math.round(len/0.92)); const sw=len/n, fw=0.045, mid=(sill+head)/2;
  for(let i=0;i<n;i++){const x0=i*sw;
    box(M.winFrame,fw,head-sill,0.06,x0+fw/2,sill,0); box(M.winFrame,fw,head-sill,0.06,x0+sw-fw/2,sill,0);
    box(M.winFrame,sw,fw,0.06,x0+sw/2,sill,0); box(M.winFrame,sw,fw,0.06,x0+sw/2,head-fw,0); box(M.winFrame,sw,0.05,0.075,x0+sw/2,mid-0.025,0);
    box(M.winFrame,0.018,mid-sill-0.05,0.02,x0+sw/2,sill+fw,0); box(M.winFrame,0.018,head-mid-0.07,0.02,x0+sw/2,mid+0.025,0);
    box(M.winFrame,sw-2*fw,0.018,0.02,x0+sw/2,mid+(head-mid)/2,0);
  }
  box(M.glass,len-0.02,head-sill-0.02,0.012,len/2,sill+0.01,0,{noShadow:true});
}
function buildOpenings(l){setLevel(l);const OPEN=PLAN.open.filter(o=>o.l===l);
for(const o of OPEN){
  HT=o.th*F/2;const len=(o.t-o.f)*S;
  openFrame(o,()=>{
    box(M.wall,len,LV?0.3:0.4,2*HT,len/2,LV?-0.3:GROUND,0,{}); // footing under thresholds (hidden below floor)
    if(o.k==='win'){windowUnit(len,o.sill!=null?o.sill:0.85,o.head||2.1,o);}
    else if(o.k==='garage'){
      box(M.wall,len,H-(2.13+GAR),2*HT,len/2,2.13+GAR,0);
      const secH=2.13/4,np=4,pw=(len-0.12)/np;
      for(let i=0;i<4;i++){const y=GAR+i*secH;box(M.garageDoor,len-0.02,secH-0.01,0.05,len/2,y+0.005,0);}
      for(let k=0;k<np;k++){const cx=0.06+pw*(k+0.5);
        box(M.darkGlass,pw-0.2,secH-0.3,0.012,cx,GAR+3*secH+0.13,0.032,{noShadow:true});
        for(let m=-1;m<2;m++)box(M.garDoorT,0.04,secH-0.28,0.02,cx+m*(pw-0.24)/3.1,GAR+3*secH+0.12,0.035);
        box(M.garDoorT,pw-0.1,0.06,0.022,cx,GAR+3*secH+0.02,0.035);box(M.garDoorT,pw-0.1,0.06,0.022,cx,GAR+4*secH-0.1,0.035);
        const bh=3*secH-0.14,by=GAR+0.07,ang=Math.atan2(pw-0.27,bh-0.2),dl=Math.hypot(pw-0.27,bh-0.2);
        box(M.garDoorT,0.06,bh,0.022,cx-pw/2+0.09,by,0.035);box(M.garDoorT,0.06,bh,0.022,cx+pw/2-0.09,by,0.035);
        box(M.garDoorT,pw-0.1,0.06,0.022,cx,by,0.035);box(M.garDoorT,pw-0.1,0.06,0.022,cx,by+bh-0.06,0.035);
        box(M.garDoorT,0.075,dl-0.1,0.02,cx,by+bh/2-(dl-0.1)/2,0.037,{rz:ang});
        box(M.garDoorT,0.075,dl-0.1,0.02,cx,by+bh/2-(dl-0.1)/2,0.037,{rz:-ang});}
      box(M.trim,len+0.16,0.12,0.03,len/2,2.13+GAR,HT+0.015); box(M.trim,0.08,2.13,0.03,-0.04,GAR,HT+0.015); box(M.trim,0.08,2.13,0.03,len+0.04,GAR,HT+0.015);
    } else {
      box(M.wall,len,H-DOOR_H,2*HT,len/2,DOOR_H,0);
      box(M.trim,len,0.02,2*HT,len/2,DOOR_H-0.02,0); box(M.trim,0.02,DOOR_H,2*HT,0.01,0,0); box(M.trim,0.02,DOOR_H,2*HT,len-0.01,0,0);
      casingSet(len,DOOR_H,0);
      if(o.k==='closed'||o.k==='bifold'){
        if(o.k==='closed'){doorSlab(len-0.01,M.door,false);}
        else{const h2=(len-0.02)/4;for(let i=0;i<4;i++){box(M.door,h2-0.006,DOOR_H-0.02,0.03,0.01+h2*(i+0.5),0.005,0);shakerPanel(M.door,h2-0.02,DOOR_H-0.25,0.01+h2*(i+0.5),0.12,0.015,1);}
          box(M.hw,0.015,0.12,0.02,len/2-0.03,0.95,0.03);box(M.hw,0.015,0.12,0.02,len/2+0.03,0.95,0.03);}
        solid(...(o.a==='v'?[o.c-0.25,o.f,o.c+0.25,o.t]:[o.f,o.c-0.25,o.t,o.c+1]));
      } else if(o.k==='ext'){
        slider(len);
        solid(...(o.a==='v'?[o.c-0.25,o.f,o.c+0.25,o.t]:[o.f,o.c-0.25,o.t,o.c+1]));
      }
    }
  });
  // swinging doors drawn open, perpendicular to the wall
  if(o.k==='door'||o.k==='front'){
    const hp=o.hinge==='f'?o.f+0.12:o.t-0.12, mat=o.k==='front'?M.frontDoor:M.door;
    // local frame at hinge, local x runs away from the wall
    let rot; if(o.k==='front'){rot=(o.a==='v')?90:0;} else if(o.a==='v'){rot=o.side>0?0:180;} else {rot=o.side>0?-90:90;}
    const hx=o.a==='v'?o.c:hp, hy=o.a==='v'?hp:o.c;
    at(hx,hy,rot,()=>{const flip=(o.a==='v')!==(o.hinge==='f'); XF=XF.clone().multiply(L(0,0,0,0,0,0,1,1,1));
      doorSlab(len-0.03,mat,o.k==='front'); box(M.hw,0.03,0.12,0.03,0.0,0.25,0,{}); box(M.hw,0.03,0.12,0.03,0.0,1.75,0);});
  }
}

}

function rug(mat,x,y,w,d,rot=0,round=false){at(x,y,rot,()=>{if(round){add(mat,new THREE.CircleGeometry(w/2,48).rotateX(-Math.PI/2),L(0,0.009,0),{keepUV:true,noShadow:true});}
  else{plane(mat,w,d,0,0.009,0,{rx:-Math.PI/2,noShadow:true});box(mat,w,0.008,d,0,0,0,{noShadow:true});}});}
function toilet(){box(M.porcelain,0.42,0.38,0.18,0,0.38,-0.25,{r:0.03,seg:3});box(M.porcelain,0.44,0.03,0.2,0,0.76,-0.25,{r:0.012});
  lathe(M.porcelain,[[0,0],[0.11,0],[0.13,0.18],[0.17,0.32],[0.185,0.38],[0,0.38]],0,0,0.02,{seg:36,sz:1.3});torus(M.porcelain,0.165,0.018,0,0.4,0.05,{rx:Math.PI/2,sx:1,sy:1.3});
  box(M.porcelain,0.36,0.02,0.46,0,0.395,0.04,{r:0.01,rx:0}); }
function washer(isW){box(M.appliance,0.68,0.95,0.7,0,0.02,0.37,{r:0.02});
  torus(M.chrome,0.2,0.025,0,0.47,0.725,{ts:40});cyl(M.darkGlass,0.19,0.19,0.03,0,0.47,0.72,{rx:Math.PI/2,seg:36});cyl(M.chrome,0.025,0.025,0.03,0.22,0.86,0.725,{rx:Math.PI/2,seg:16});
  box(M.blackGlass,0.2,0.05,0.012,-0.15,0.84,0.72);}
function curtainsLocal(o){const len=(o.t-o.f)*S, inz=-o.lout*(HT+0.11), top=2.45;
  box(M.hw,len+0.62,0.022,0.022,len/2,top,inz,{r:0.01});for(const e of [-0.31,len+0.31])sph(M.hw,0.032,e,top+0.011,inz);
  for(const e of [-0.15,len+0.15]){const g=new THREE.PlaneGeometry(0.5,top-0.03,30,1);const p=g.attributes.position;
    for(let i=0;i<p.count;i++){const xx=p.getX(i);p.setZ(i,Math.sin((xx+0.25)/0.5*Math.PI*5)*0.04);}g.computeVertexNormals();
    add(M.curtain,g,L(e,(top-0.03)/2,inz-o.lout*0.03));}}
function mulberry(a){return function(){let t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function shrub(x,y,r,rr,mat){add(mat||M.shrub,blobGeo(r,rr,0.82,0.34),L(wx(x),GROUND+r*0.62,wz(y)));}
/* ---------------- furniture library (local metres, front = +z) ---------------- */
function tableLamp(x,y,z,h=0.62){lathe(M.ceramic2,[[0,0],[0.06,0],[0.065,0.015],[0.1,0.09],[0.11,0.18],[0.095,0.27],[0.05,0.33],[0.018,0.36],[0.012,0.4],[0,0.4]],x,y,z,{seg:36});
  cyl(M.brass,0.006,0.006,0.12,x,y+0.4,z,{seg:8});cyl(M.shade,0.12,0.16,0.24,x,y+0.43,z,{open:true,seg:40,noShadow:true});sph(M.bulb,0.028,x,y+0.5,z,{noShadow:true});LAMPS.push([x,y+0.55,z,XF.clone(),0.35]);}
function nightstand(){box(M.walnut,0.56,0.56,0.42,0,0.08,0,{r:0.006});for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]])box(M.walnut,0.035,0.08,0.035,a*0.24,0,b*0.17);
  for(const y of [0.1,0.37]){box(M.walnut,0.52,0.245,0.012,0,y,0.212,{r:0.003});box(M.hw,0.12,0.012,0.02,0,y+0.12,0.225,{r:0.005});}
  tableLamp(-0.08,0.64,-0.02);box(M.book2,0.18,0.03,0.24,0.13,0.64,0.02);box(M.book3,0.17,0.025,0.23,0.13,0.67,0.02);}
function dresser(w){box(M.walnut,w,0.78,0.5,0,0.08,0,{r:0.008});for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]])box(M.walnut,0.04,0.08,0.04,a*(w/2-0.04),0,b*0.2);
  const cols=w>1.2?2:1,cw=(w-0.04)/cols;for(let c=0;c<cols;c++)for(let r=0;r<3;r++){const x=-w/2+0.02+cw*(c+0.5),y=0.1+r*0.25;box(M.walnut,cw-0.012,0.235,0.012,x,y,0.255,{r:0.003});box(M.hw,0.16,0.012,0.02,x,y+0.12,0.27,{r:0.005});}}
function bed(W,Lb){
  box(M.upholst,W+0.1,0.28,Lb+0.04,0,0.08,0.02,{r:0.035,seg:3});
  for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]])box(M.walnut,0.05,0.08,0.05,a*(W/2-0.02),0,b*(Lb/2-0.02));
  const n=Math.max(5,Math.round((W+0.1)/0.17)),cw=(W+0.1)/n;
  for(let i=0;i<n;i++)box(M.upholst,cw-0.004,0.92,0.1,-(W+0.1)/2+cw*(i+0.5),0.36,-Lb/2-0.04,{r:0.04,seg:3});
  box(M.upholst,W+0.14,1.24,0.06,0,0.06,-Lb/2-0.11,{r:0.02});
  box(M.sheet,W,0.26,Lb-0.03,0,0.36,0.0,{r:0.07,seg:4});
  box(M.duvet,W+0.12,0.36,Lb*0.72,0,0.29,Lb*0.14+0.02,{r:0.08,seg:5});
  box(M.duvet,W+0.12,0.11,0.24,0,0.575,-Lb*0.22+0.02,{r:0.05,seg:4});
  box(M.throwM,W+0.16,0.03,0.44,0,0.645,Lb*0.33,{r:0.014,seg:3});
  for(const s of [-1,1])box(M.throwM,0.03,0.3,0.44,s*(W/2+0.075),0.37,Lb*0.33,{r:0.013,seg:3});
  const np=W>1.7?3:2;for(let i=0;i<np;i++){const x=(i-(np-1)/2)*(W/np);box(M.sheet,Math.min(0.64,W/np-0.04),0.6,0.15,x,0.62,-Lb/2+0.1,{r:0.075,seg:4,rx:-0.16});}
  for(const s of [-1,1])box(M.duvet,Math.min(0.68,W/2-0.06),0.16,0.42,s*W/4,0.63,-Lb/2+0.36,{r:0.075,seg:4,rx:-0.38});
  box(M.accent,0.5,0.3,0.12,0,0.66,-Lb/2+0.55,{r:0.055,seg:4,rx:-0.3});
}
function diningChair(){box(M.fabric2,0.46,0.07,0.46,0,0.42,0,{r:0.03,seg:3});box(M.walnut,0.44,0.05,0.44,0,0.38,0,{r:0.01});
  for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]])cyl(M.walnut,0.016,0.012,0.38,a*0.19,0,b*0.19,{seg:12});
  box(M.fabric2,0.44,0.42,0.06,0,0.49,-0.22,{r:0.03,seg:3,rx:-0.12});box(M.walnut,0.03,0.48,0.03,-0.2,0.4,-0.22,{rx:-0.12});box(M.walnut,0.03,0.48,0.03,0.2,0.4,-0.22,{rx:-0.12});}
function stool(){box(M.fabric2,0.4,0.06,0.36,0,0.64,0,{r:0.03,seg:3});box(M.fabric2,0.38,0.2,0.05,0,0.7,-0.16,{r:0.025,rx:-0.15});
  for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]])cyl(M.hw,0.011,0.011,0.65,a*0.15,0,b*0.13,{seg:10});box(M.hw,0.32,0.016,0.016,0,0.24,0.13);box(M.hw,0.32,0.016,0.016,0,0.24,-0.13);}
function shakerFront(w,h,x,y,z,mat,pull,orient){ // door/drawer front on a cabinet face (local +z)
  box(mat,w,h,0.02,x,y,z+0.01,{r:0.002});shakerPanel(mat,w,h,x,y,z+0.02,1);
  if(pull==='v')box(M.hw,0.014,Math.min(0.2,h*0.5),0.014,x+(orient||0)*(w/2-0.06),y+h*0.62,z+0.04,{r:0.006});
  else if(pull==='h')box(M.hw,Math.min(0.24,w*0.5),0.014,0.014,x,y+h-0.07,z+0.04,{r:0.006});}
function segs(len,gaps){let a=[[0,len]];for(const g of gaps||[]){const b=[];for(const [x0,x1] of a){if(g[1]<=x0||g[0]>=x1){b.push([x0,x1]);continue;}if(g[0]>x0)b.push([x0,g[0]]);if(g[1]<x1)b.push([g[1],x1]);}a=b;}return a.filter(q=>q[1]-q[0]>0.02);}
function baseRun(len,opt={}){ // base cabinets along local x 0..len, back on the wall (z=0), front at z=0.61
  const H0=0.1,HB=0.79;
  for(const [x0,x1] of segs(len,opt.gaps)){const L_=x1-x0,cx=(x0+x1)/2;
    box(M.rubber,L_,H0,0.53,cx,0,0.265);box(M.cab,L_,HB,0.59,cx,H0,0.3);
    const n=Math.max(1,Math.round(L_/0.5));const w=L_/n;
    for(let i=0;i<n;i++){const x=x0+w*(i+0.5);shakerFront(w-0.006,0.17,x,H0+HB-0.185,0.595,M.cab,'h');shakerFront(w-0.006,HB-0.21,x,H0+0.005,0.595,M.cab,'v',i%2?-1:1);}
    if(!opt.noTop)box(M.marble,L_,0.03,0.64,cx,H0+HB,0.32,{r:0.004});}}
function upperRun(len,y0=1.42,y1=H-0.1){const n=Math.max(1,Math.round(len/0.45));const w=len/n;box(M.cab,len,y1-y0,0.33,len/2,y0,0.165);
  for(let i=0;i<n;i++)shakerFront(w-0.006,y1-y0-0.006,w*(i+0.5),y0+0.003,0.33,M.cab,'v',i%2?-1:1);
  box(M.cab,len+0.02,H-y1,0.35,len/2,y1,0.175);box(M.trim,len+0.04,0.07,0.38,len/2,y1+0.02,0.19);}
function faucet(x,y,z,mat,ry=0){cyl(mat,0.022,0.026,0.06,x,y,z,{seg:20});const s=Math.sin(ry),c=Math.cos(ry),P=(a,b,d)=>[x+a*c+d*s,y+b,z-a*s+d*c];
  tube(mat,[P(0,0.05,0),P(0,0.28,0),P(0,0.36,0.06),P(0,0.34,0.16),P(0,0.28,0.2)],0.012,{ts:32,rs:12});cyl(mat,0.008,0.008,0.07,P(0.05,0,0)[0],y+0.05,P(0.05,0,0)[2],{rz:Math.PI/2,seg:8});}
function undermount(mat,w,d,depth,x,yTop,z){box(mat,w,depth,d,x,yTop-depth,z,{});}
function counterWithSink(len,dep,cz,sx,sz,sw,sd,y,mat){ // top centred at x=0,z=cz with a sink cut-out centred at (sx,sz)
  const t=0.03,xl=-len/2,xr=len/2,zb=cz-dep/2,zf=cz+dep/2,xs=sx-sw/2,xe=sx+sw/2,zs=sz-sd/2,ze=sz+sd/2;
  box(mat,xs-xl,t,dep,(xl+xs)/2,y,cz);box(mat,xr-xe,t,dep,(xe+xr)/2,y,cz);box(mat,sw,t,zf-ze,sx,y,(ze+zf)/2);box(mat,sw,t,zs-zb,sx,y,(zb+zs)/2);}
function towel(x,y,z,w,c){box(c,w,0.5,0.03,x,y-0.5,z,{r:0.012,seg:2});box(c,w+0.005,0.06,0.07,x,y-0.03,z,{r:0.02});}
function books(x,y,z,n,rot=0){const mats=[M.book1,M.book2,M.book3,M.book4];let yy=y;for(let i=0;i<n;i++){const h=0.025+0.012*(i%2);box(mats[i%4],0.24-0.02*(i%3),h,0.17-0.01*(i%2),x,yy,z,{ry:rot+(i%2?0.08:-0.05)});yy+=h;}}
function art(mat,w,h,x,y,z,ry){box(M.frame,w+0.05,h+0.05,0.03,x,y-0.025,z,{ry});plane(mat,w-0.06,h-0.06,x+Math.sin(ry)*0.016,y+h/2,z+Math.cos(ry)*0.016,{ry});
}
function canLight(x,y){const prev=XF;XF=ROOT;cyl(M.trim,0.085,0.085,0.008,wx(x),H-0.009,wz(y),{seg:28,noShadow:true});cyl(M.canLight,0.06,0.06,0.006,wx(x),H-0.012,wz(y),{seg:28,noShadow:true});XF=prev;}
function ceilingFan(x,y){at(x,y,0,()=>{cyl(M.hw,0.012,0.012,0.3,0,H-0.3,0,{seg:10});lathe(M.hw,[[0,0],[0.11,0],[0.12,0.04],[0.1,0.1],[0.04,0.12],[0,0.12]],0,H-0.42,0,{seg:28});
  for(let i=0;i<5;i++){const a=i*Math.PI*2/5;box(M.walnut,0.12,0.012,0.6,Math.sin(a)*0.42,H-0.35,Math.cos(a)*0.42,{ry:a,r:0.005});}
  lathe(M.ceramic,[[0,0],[0.09,0.0],[0.07,-0.06],[0,-0.08]],0,H-0.42,0,{seg:24});});}
function pendantDome(x,y,drop){at(x,y,0,()=>{cyl(M.hw,0.004,0.004,drop,0,H-drop,0,{seg:6,noShadow:true});
  lathe(M.hw,[[0.02,0],[0.06,-0.02],[0.15,-0.12],[0.2,-0.22],[0.205,-0.23]],0,H-drop,0,{seg:40});lathe(M.white,[[0.2,-0.226],[0.15,-0.118],[0.06,-0.018],[0.02,0.004]],0,H-drop,0,{seg:40});sph(M.bulb,0.035,0,H-drop-0.08,0,{noShadow:true});});}
function pendantGlobe(x,y,drop){at(x,y,0,()=>{cyl(M.hw,0.004,0.004,drop,0,H-drop,0,{seg:6,noShadow:true});cyl(M.hw,0.03,0.03,0.04,0,H-drop-0.04,0,{seg:16});
  sph(M.lantern,0.13,0,H-drop-0.17,0,{ws:28,hs:20,noShadow:true});});}

/* ---------------- GLB props ---------------- */
const GLBV={},LAMPS=[];
for(const k of MODELS){const g=G[k];g.scene.traverse(o=>{if(o.isLight)o.visible=false;if(o.isMesh){o.castShadow=true;o.receiveShadow=true;const ge=o.geometry;if(ge.attributes.uv&&!ge.attributes.uv1)ge.setAttribute('uv1',ge.attributes.uv);
    if(o.material&&(o.material.transmission>0||/glass/i.test(o.material.name||''))){o.material=M.glass;o.castShadow=false;}}});GLBV[k]={g,clones:[]};}
G.pouf.scene.traverse(o=>{if(o.isMesh){const nm=o.material.normalMap;o.material=new THREE.MeshPhysicalMaterial({color:'#e7e1d6',roughness:.9,sheen:1,sheenRoughness:.5,sheenColor:new THREE.Color('#ffffff'),normalMap:nm});M.pouf=o.material;}});
function place(key,x,y,rotDeg,o={}){const c=G[key].scene.clone(true);c.position.set(wx(x),(o.y||0)+LV*LH,wz(y));c.rotation.y=rotDeg*DEG;if(o.s)c.scale.setScalar(o.s);if(o.sv)c.scale.set(...o.sv);GRP[LV].add(c);GLBV[key].clones.push(c);return c;}
async function setVariant(key,name){const {g,clones}=GLBV[key];const ext=g.parser.json.extensions&&g.parser.json.extensions.KHR_materials_variants;if(!ext)return;
  const vi=ext.variants.findIndex(v=>v.name.includes(name));if(vi<0)return;
  for(const c of clones){const jobs=[];c.traverse(o=>{const ve=o.isMesh&&o.userData.gltfExtensions&&o.userData.gltfExtensions.KHR_materials_variants;if(!ve)return;
    const mp=ve.mappings.find(m=>m.variants.includes(vi));if(mp)jobs.push(g.parser.getDependency('material',mp.material).then(mat=>{mat.onBeforeCompile=volPatch;mat.envMapIntensity=ENVK;SCENEMATS.add(mat);o.material=mat;}));});await Promise.all(jobs);}
  invalidate();}
function solR(x,y,rot,xa,za,xb,zb){const r=rot*DEG,c=Math.cos(r),s=Math.sin(r),p=[[xa,za],[xb,za],[xa,zb],[xb,zb]].map(([lx,lz])=>[x+(lx*c+lz*s)/F,y+(-lx*s+lz*c)/F]);
  solid(Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1])));}

/* ---------------- more furniture (local metres; wall items have the wall at z=0 and face +z) ---------------- */
function bedAt(x,y,rot,W){at(x,y,rot,()=>{XF=XF.clone().multiply(L(0,0,1.17));bed(W,2.03);});}
function coffeeTable(){box(M.oak,1.2,0.045,0.65,0,0.38,0,{r:0.012});for(const [a,b] of [[-0.56,-0.28],[0.56,-0.28],[-0.56,0.28],[0.56,0.28]])box(M.hw,0.03,0.38,0.03,a,0,b);
  box(M.hw,1.12,0.02,0.02,0,0.08,-0.28);box(M.hw,1.12,0.02,0.02,0,0.08,0.28);box(M.oak,1.1,0.02,0.58,0,0.1,0,{r:0.006});books(0.3,0.425,-0.05,3,0.3);books(-0.2,0.12,0.05,2,-0.2);}
function floorLamp(){cyl(M.hw,0.16,0.17,0.025,0,0,0,{seg:32});cyl(M.hw,0.012,0.012,1.45,0,0.02,0,{seg:10});cyl(M.shade,0.2,0.22,0.3,0,1.42,0,{open:true,seg:40,noShadow:true});sph(M.bulb,0.03,0,1.55,0,{noShadow:true});}
function sideTable(){cyl(M.walnut,0.24,0.24,0.03,0,0.55,0,{seg:32});cyl(M.hw,0.015,0.015,0.55,0,0,0,{seg:10});cyl(M.hw,0.16,0.16,0.012,0,0,0,{seg:24});}
function consoleTable(w){box(M.walnut,w,0.035,0.36,0,0.78,0.2,{r:0.006});for(const s of[-1,1])for(const b of[-1,1])box(M.hw,0.025,0.78,0.025,s*(w/2-0.03),0,0.2+b*0.15);
  box(M.walnut,w-0.08,0.02,0.3,0,0.18,0.2);box(M.oak,0.3,0.2,0.3,-w/4,0.2,0.2,{r:0.03});box(M.oak,0.3,0.2,0.3,w/4,0.2,0.2,{r:0.03});}
function mediaConsole(){const z=0.25;box(M.walnut,2.0,0.5,0.45,0,0.14,z,{r:0.008});for(const s of[-1,1])for(const b of[-1,1])box(M.hw,0.03,0.14,0.03,s*0.92,0,z+b*0.18);
  for(let i=0;i<4;i++){const x=-0.75+i*0.5;for(let k=0;k<11;k++)box(M.walnut,0.03,0.44,0.012,x-0.21+k*0.042,0.17,z+0.229,{r:0.004});}
  box(M.frame,1.46,0.84,0.035,0,1.08,0.03,{r:0.004});plane(M.screen,1.43,0.81,0,1.5,0.05);
  books(-0.7,0.64,z,3,0.1);lathe(M.ceramic,[[0,0],[0.06,0],[0.09,0.08],[0.07,0.2],[0.035,0.26],[0.04,0.3],[0,0.3]],0.7,0.64,z);}
function island(len){box(M.rubber,len-0.06,0.1,0.78,0,0,0);box(M.island,len,0.79,0.86,0,0.1,0);const n=Math.max(2,Math.round(len/0.5)),w=len/n;
  {const p=XF;XF=XF.clone().multiply(L(0,0,0,Math.PI));for(let i=0;i<n;i++){const x=-len/2+w*(i+0.5);shakerFront(w-0.006,0.17,x,0.705,0.43,M.island,'h');shakerFront(w-0.006,0.58,x,0.105,0.43,M.island,'v',i%2?-1:1);}XF=p;}
  for(let i=0;i<n;i++)shakerFront(w-0.006,0.78,-len/2+w*(i+0.5),0.105,0.43,M.island,null);
  box(M.marble,len+0.08,0.03,1.2,0,0.89,0.15,{r:0.004});}
function range(){box(M.steel,0.76,0.9,0.66,0,0,0.33,{r:0.006});box(M.blackGlass,0.76,0.012,0.58,0,0.9,0.35);
  for(const xx of[-0.19,0.19])for(const zz of[0.2,0.48]){box(M.hw,0.3,0.018,0.018,xx,0.912,zz);box(M.hw,0.018,0.018,0.26,xx,0.912,zz);}
  box(M.steel,0.76,0.13,0.04,0,0.9,0.02);for(let i=0;i<5;i++)cyl(M.hw,0.02,0.02,0.03,-0.28+i*0.14,0.8,0.665,{rx:Math.PI/2,seg:16});
  box(M.darkGlass,0.56,0.3,0.012,0,0.3,0.661);box(M.chrome,0.62,0.024,0.024,0,0.7,0.69,{r:0.011});
  add(M.steel,new THREE.CylinderGeometry(0.17*Math.SQRT2,0.4*Math.SQRT2,0.3,4,1),L(0,1.75,0.27,Math.PI/4,0,0,1,1,0.7));
  box(M.steel,0.34,H-1.9,0.24,0,1.9,0.13);plane(M.subway,0.9,0.98,0,1.39,0.004,{worldUV:true});}
function fridge(){box(M.steel,0.9,1.78,0.68,0,0,0.34,{r:0.01});box(M.steel,0.444,1.06,0.05,-0.226,0.72,0.705,{r:0.006});box(M.steel,0.444,1.06,0.05,0.226,0.72,0.705,{r:0.006});
  box(M.steel,0.895,0.66,0.05,0,0.04,0.705,{r:0.006});for(const sx of[-1,1])box(M.chrome,0.022,0.72,0.03,sx*0.03,0.9,0.75,{r:0.01});box(M.chrome,0.5,0.022,0.03,0,0.58,0.75,{r:0.01});
  {const p=XF;XF=XF.clone().multiply(L(-0.45,0,0));upperRun(0.9,1.86,H-0.1);XF=p;}}
function vanity(len,ns){{const p=XF;XF=XF.clone().multiply(L(-len/2,0,0));baseRun(len,{noTop:true});XF=p;}
  const t=0.03,y=0.89,cz=0.31,dep=0.62,sw=0.5,sd=0.36,sz=0.33,cs=ns===2?[-len/4,len/4]:[0];let x0=-len/2;
  for(const c of cs){box(M.marble,(c-sw/2)-x0,t,dep,(x0+c-sw/2)/2,y,cz);x0=c+sw/2;
    box(M.marble,sw,t,cz+dep/2-(sz+sd/2),c,y,(sz+sd/2+cz+dep/2)/2);box(M.marble,sw,t,(sz-sd/2)-(cz-dep/2),c,y,(cz-dep/2+sz-sd/2)/2);
    box(M.basin,sw-0.02,0.16,sd,c,0.74,sz);faucet(c,0.92,0.07,M.hw,0);
    box(M.frame,0.62,0.86,0.025,c,1.2,0.013,{r:0.01});plane(M.mirror,0.58,0.82,c,1.63,0.027);
    for(const k of[-1,1]){cyl(M.hw,0.035,0.035,0.03,c+k*0.42,1.62,0.015,{rx:Math.PI/2,seg:16});cyl(M.lantern,0.045,0.045,0.18,c+k*0.42,1.55,0.075,{seg:20,noShadow:true});}}
  box(M.marble,len/2-x0,t,dep,(x0+len/2)/2,y,cz);box(M.marble,len,0.1,0.02,0,0.92,0.01);}
function desk(){box(M.oak,1.5,0.035,0.6,0,0.74,0.33,{r:0.006});for(const s of[-1,1])for(const b of[-1,1])box(M.hw,0.03,0.74,0.03,s*0.7,0,0.33+b*0.26);
  box(M.frame,0.6,0.38,0.02,0,0.86,0.15,{r:0.006});plane(M.screen,0.57,0.35,0,1.05,0.162);box(M.hw,0.05,0.09,0.05,0,0.775,0.14);box(M.hw,0.22,0.012,0.16,0,0.775,0.15);books(0.52,0.775,0.33,3);
  box(M.hw,0.42,0.012,0.14,0,0.775,0.42,{r:0.004});}
function bookshelf(w,h){box(M.oak,0.03,h,0.3,-w/2,0,0.15);box(M.oak,0.03,h,0.3,w/2,0,0.15);box(M.oak,w,0.025,0.3,0,h,0.15);box(M.walnut,w,h,0.012,0,0,0.006);
  const rr=mulberry(Math.round(w*100+h*10)),mats=[M.book1,M.book2,M.book3,M.book4,M.fabric2,M.accent];
  for(let s=0;s<5;s++){const y=0.05+s*(h-0.1)/5;box(M.oak,w-0.03,0.022,0.29,0,y,0.15);let x=-w/2+0.05;
    while(x<w/2-0.1){const bw=0.022+rr()*0.03,bh=0.17+rr()*0.1;if(rr()<0.8)box(mats[Math.floor(rr()*mats.length)],bw,bh,0.16+rr()*0.05,x+bw/2,y+0.022,0.16);x+=bw+0.003;if(rr()<0.08){lathe(M.ceramic,[[0,0],[0.04,0],[0.055,0.07],[0.03,0.15],[0,0.15]],x+0.07,y+0.022,0.16);x+=0.15;}}}}
function lockers(w){const d=0.38;box(M.cab,w,0.42,d,0,0,d/2);box(M.oak,w+0.02,0.04,d+0.02,0,0.42,d/2,{r:0.008});box(M.cab,w,1.75,0.02,0,0.46,0.01);
  const n=4,cw=w/n;for(let i=0;i<=n;i++)box(M.cab,0.03,1.75,d*0.8,-w/2+i*cw,0.46,d*0.4);box(M.cab,w,0.03,d*0.8,0,1.72,d*0.4);box(M.cab,w+0.03,0.1,d*0.8+0.02,0,2.21,d*0.4);
  for(let i=0;i<n;i++){const x=-w/2+cw*(i+0.5);box(M.hw,0.02,0.05,0.05,x-0.1,1.5,0.045);box(M.hw,0.02,0.05,0.05,x+0.1,1.5,0.045);box(M.oak,cw-0.1,0.24,d*0.6,x,1.77,d*0.4,{r:0.02});
    if(i%2===0)box(M.throwM,0.07,0.6,0.16,x-0.1,0.9,0.12,{r:0.03});}
  box(M.fabric2,w*0.45,0.06,d-0.05,-w*0.22,0.46,d/2,{r:0.025});box(M.accent,0.4,0.3,0.12,w*0.25,0.5,0.14,{r:0.05,rx:-0.2});}
function fireplace(){const W=1.75,Hh=1.22,D=0.32,ow=0.9,oh=0.72,pw=(W-ow)/2;
  box(M.trim,pw,Hh,D,-(ow+pw)/2,0,D/2);box(M.trim,pw,Hh,D,(ow+pw)/2,0,D/2);box(M.trim,ow,Hh-oh,D,0,oh,D/2);
  box(M.soot,ow,oh,0.03,0,0,0.015);box(M.soot,0.03,oh,D-0.04,-ow/2+0.015,0,D/2);box(M.soot,0.03,oh,D-0.04,ow/2-0.015,0,D/2);box(M.soot,ow,0.02,D,0,0,D/2);
  for(const [x,z,r] of [[-0.15,0.14,0.3],[0.14,0.17,-0.25],[0,0.2,0.1]])cyl(M.walnut,0.045,0.05,0.5,x,0.06+(x===0?0.08:0),z,{rz:Math.PI/2,ry:r,seg:10});
  add(M.flame,new THREE.ConeGeometry(0.1,0.3,10),L(-0.05,0.3,0.16));add(M.flame,new THREE.ConeGeometry(0.07,0.22,10),L(0.12,0.26,0.18));
  for(const s of[-1,1])box(M.marble,0.12,oh+0.12,0.02,s*(ow/2+0.06),0,D+0.01);box(M.marble,ow+0.24,0.12,0.02,0,oh,D+0.01);
  box(M.oak,W+0.2,0.1,D+0.08,0,Hh,(D+0.08)/2,{r:0.01});box(M.marble,W+0.3,0.04,D+0.42,0,0,(D+0.42)/2,{r:0.004});
  box(M.wall,W,H-Hh-0.1,0.16,0,Hh+0.1,0.08);art(M.art1,1.0,0.8,0,1.5,0.16,0);
  lathe(M.ceramic,[[0,0],[0.05,0],[0.08,0.1],[0.05,0.22],[0.03,0.28],[0,0.28]],-0.7,Hh+0.1,0.2);lathe(M.ceramic2,[[0,0],[0.06,0],[0.07,0.12],[0.04,0.18],[0,0.18]],0.72,Hh+0.1,0.2);}
function closetRun(len,rr){box(M.white,len,0.025,0.4,len/2,1.75,0.2);box(M.white,len,0.025,0.4,len/2,2.1,0.2);box(M.chrome,len,0.02,0.02,len/2,1.67,0.28,{r:0.009});
  const mats=[M.book1,M.book2,M.book3,M.book4,M.fabric2,M.accent,M.throwM,M.sheet];let x=0.08;
  while(x<len-0.08){const h=0.6+rr()*0.45;box(mats[Math.floor(rr()*mats.length)],0.04,h,0.46,x,1.66-h,0.28,{r:0.015,ry:(rr()-0.5)*0.25});x+=0.055+rr()*0.03;if(rr()<0.06)x+=0.18;}
  for(let i=0;i<Math.floor(len/0.45);i++)if(rr()<0.7)box(i%2?M.oak:M.fabric2,0.3,0.2,0.3,0.25+i*0.45,1.775,0.2,{r:0.02});}
function tub(){lathe(M.porcelain,[[0,0.03],[0.3,0.03],[0.36,0.1],[0.4,0.5],[0.42,0.58],[0.395,0.585],[0.36,0.5],[0.3,0.15],[0,0.11]],0,0,0,{seg:44,sz:2.05});
  cyl(M.chrome,0.016,0.016,0.9,0.56,0,0.55,{seg:12});tube(M.chrome,[[0.56,0.9,0.55],[0.52,0.98,0.55],[0.42,0.94,0.55]],0.016,{ts:10});}
function roundTable(){cyl(M.oak,0.55,0.55,0.035,0,0.725,0,{seg:56});cyl(M.walnut,0.5,0.5,0.03,0,0.695,0,{seg:48});lathe(M.hw,[[0,0],[0.3,0],[0.3,0.02],[0.08,0.06],[0.06,0.3],[0.09,0.66],[0.2,0.7],[0,0.7]],0,0,0,{seg:40});}
function lanternPendant(x,y){at(x,y,0,()=>{cyl(M.hw,0.004,0.004,0.16,0,H-0.16,0,{seg:6,noShadow:true});const s=0.3,yy=H-0.62;
  for(const a of[[-1,-1],[1,-1],[-1,1],[1,1]])box(M.hw,0.016,0.44,0.016,a[0]*s/2,yy,a[1]*s/2);box(M.hw,s+0.02,0.02,s+0.02,0,yy+0.44,0);for(const q of[-1,1]){box(M.hw,s+0.02,0.016,0.016,0,yy,q*s/2);box(M.hw,0.016,0.016,s+0.02,q*s/2,yy,0);}
  box(M.glass,s,0.42,s,0,yy+0.01,0,{noShadow:true});sph(M.bulb,0.04,0,yy+0.2,0,{noShadow:true});});}
function slider(len){const pw=len/2,fw=0.07;for(let i=0;i<2;i++){const x0=i*pw,z=i?0.025:-0.025;
    box(M.winFrame,fw,DOOR_H-0.02,0.045,x0+fw/2,0.01,z);box(M.winFrame,fw,DOOR_H-0.02,0.045,x0+pw-fw/2,0.01,z);box(M.winFrame,pw,fw,0.045,x0+pw/2,0.01,z);box(M.winFrame,pw,fw,0.045,x0+pw/2,DOOR_H-0.01-fw,z);
    box(M.glass,pw-2*fw,DOOR_H-0.02-2*fw,0.01,x0+pw/2,0.01+fw,z,{noShadow:true});}
  box(M.hw,0.02,0.2,0.03,pw-0.035,0.95,-0.06);}
function sconce(){box(M.hw,0.06,0.12,0.03,0,1.72,0.015);box(M.hw,0.17,0.02,0.17,0,1.6,0.11);box(M.hw,0.19,0.03,0.19,0,1.93,0.11);cyl(M.hw,0.1,0.05,0.06,0,1.96,0.11,{seg:4,ry:Math.PI/4});
  for(const a of[[-1,-1],[1,-1],[-1,1],[1,1]])box(M.hw,0.014,0.31,0.014,a[0]*0.078,1.62,0.11+a[1]*0.078);box(M.lantern,0.15,0.3,0.15,0,1.62,0.11,{noShadow:true});}
function shelfUnit(){for(const h of[0.05,0.6,1.15,1.7])box(M.hw,2.2,0.03,0.5,0,h,0.27);for(const s of[-1,1])for(const z of[0.04,0.5])box(M.hw,0.03,1.8,0.03,s*1.08,0,z);
  const mats=[M.book2,M.book3,M.fabric2,M.rubber];for(let j=0;j<3;j++)for(let i=0;i<4;i++)box(mats[(i+j)%4],0.45,0.3,0.42,-0.8+i*0.53,0.085+j*0.55,0.27,{r:0.03});}

/* ---------------- LEVEL 0 ---------------- */
function stage0(){setLevel(0);
  /* entry + hall */
  rug(M.rugBed,28,21.5,0.9,3.6,0);
  at(25.5+WTf,20.5,90,()=>{art(M.art2,0.7,0.9,-0.55,1.15,0,0);art(M.art3,0.7,0.9,0.55,1.15,0,0);});
  at(30.5-WTf,29.8,-90,()=>{consoleTable(1.0);box(M.frame,0.8,1.0,0.025,0,1.2,0.013,{r:0.01});plane(M.mirror,0.74,0.94,0,1.7,0.027);books(0.25,0.815,0.2,2);});
  place('lamp',29.65,28.9,0,{y:0.815});solR(30.5-WTf,29.8,-90,-0.55,0,0.55,0.42);
  lanternPendant(25.3,29.4);
  /* living room */
  at(37.25,18+WTf,0,()=>fireplace());solR(37.25,18+WTf,0,-1.0,0,1.0,0.75);
  place('leather',37.25,26.7,180);solR(37.25,26.7,0,-1.4,-0.5,1.4,0.5);
  place('chair',33.2,21.7,60);solR(33.2,21.7,0,-0.4,-0.4,0.4,0.4);place('chair',41.4,21.7,-60);solR(41.4,21.7,0,-0.4,-0.4,0.4,0.4);
  rug(M.rugFam,37.25,23.4,3.3,2.7,0);
  at(37.25,23.2,0,()=>coffeeTable());solR(37.25,23.2,0,-0.62,-0.34,0.62,0.34);
  place('dish',36.3,23.1,0,{y:0.425,s:0.5});place('teacup',38.6,23.6,40,{y:0.425});
  at(42.75,26.7,0,()=>sideTable());place('lamp',42.75,26.7,0,{y:0.58});solR(42.75,26.7,0,-0.25,-0.25,0.25,0.25);
  place('plant',42.5,30.1,20,{s:1.15});solR(42.5,30.1,0,-0.35,-0.35,0.35,0.35);
  at(31.7,30.2,0,()=>floorLamp());solR(31.7,30.2,0,-0.2,-0.2,0.2,0.2);
  /* kitchen */
  at(44-XTf,8.45,-90,()=>{const len=(18-WTf-8.45)*F,sx=(12.5-8.45)*F;baseRun(len,{noTop:true});
    {const p=XF;XF=XF.clone().multiply(L(len/2,0,0));counterWithSink(len,0.64,0.32,sx-len/2,0.3,0.76,0.44,0.89,M.marble);XF=p;}
    box(M.steelBasin,0.76,0.24,0.44,sx,0.655,0.3);faucet(sx,0.92,0.05,M.hw,0);upperRun((10.3-8.45)*F);});
  at(44-XTf,14.7,-90,()=>upperRun((18-WTf-14.7)*F));
  const RX=(41.6-37.8)*F,SL=(41.6-34.0)*F;
  at(41.6,18-WTf,180,()=>{baseRun(SL,{gaps:[[RX-0.385,RX+0.385]]});upperRun(RX-0.45);});
  at(41.6-(RX+0.45)/F,18-WTf,180,()=>upperRun(SL-(RX+0.45)));
  at(37.8,18-WTf,180,()=>range());at(32.4,18-WTf,180,()=>fridge());
  {const xe=wx(44-XTf)-0.004,zs=wz(18-WTf)-0.004;
   plane(M.subway,(10.5-8.45)*F,0.5,xe,1.17,wz((8.45+10.5)/2),{ry:-Math.PI/2,worldUV:true});plane(M.subway,(17.8-14.5)*F,0.5,xe,1.17,wz((14.5+17.8)/2),{ry:-Math.PI/2,worldUV:true});
   plane(M.subway,4*F,0.14,xe,0.99,wz(12.5),{ry:-Math.PI/2,worldUV:true});
   plane(M.subway,(41.6-39.3)*F,0.5,wx((41.6+39.3)/2),1.17,zs,{ry:Math.PI,worldUV:true});plane(M.subway,(36.3-34)*F,0.5,wx((36.3+34)/2),1.17,zs,{ry:Math.PI,worldUV:true});}
  solid(41.65,8.4,44,18);solid(30.9,15.55,41.7,18);
  at(36.5,10.2,-90,()=>island(1.75));for(const y of[9.3,11.1])at(34.1,y,90,()=>stool());solid(33.3,7.2,38.05,13.2);
  pendantGlobe(36.5,9.2,0.5);pendantGlobe(36.5,11.2,0.5);
  place('dish',36.1,11.0,0,{y:0.92,s:0.55});place('vase',36.6,8.4,20,{y:0.92,s:1.3});
  place('avocado',37.1,9.6,30,{y:0.92,s:1.7});place('avocado',37.25,9.9,140,{y:0.92,s:1.7});place('avocado',36.95,10.0,250,{y:0.92,s:1.7});
  place('bottle',43.0,16.3,0,{y:1.05});place('teacup',42.9,9.4,0,{y:0.92});
  /* breakfast */
  at(38,3,0,()=>roundTable());for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;at(38+Math.sin(a)*2.95,3+Math.cos(a)*2.95,a/DEG+180,()=>diningChair());}
  solid(35.1,0.1,40.9,5.9);place('vase',38,3,0,{y:0.76,s:1.2});pendantDome(38,3,0.72);
  place('plant',42.6,-0.7,10,{s:1.05});solid(41.6,-1.7,43.6,0.3);
  /* family room */
  at(22,14-WTf,180,()=>mediaConsole());solR(22,14-WTf,180,-1.05,0,1.05,0.52);
  place('sofa',22,3.4,0);solR(22,3.4,0,-1.15,-0.66,1.15,0.45);
  rug(M.rugBed,22,8.0,3.3,2.6,0);
  at(22,8.6,0,()=>coffeeTable());solR(22,8.6,0,-0.62,-0.34,0.62,0.34);place('teacup',20.9,8.5,200,{y:0.425});
  place('chair',26.3,11.9,-115);solR(26.3,11.9,0,-0.4,-0.4,0.4,0.4);
  place('pouf',25.0,9.4,0,{sv:[1.1,1.7,1.1]});solR(25.0,9.4,0,-0.33,-0.33,0.33,0.33);
  place('plant',17.4,1.5,30,{s:1.15});solR(17.4,1.5,0,-0.35,-0.35,0.35,0.35);
  at(17.3,12.9,0,()=>floorLamp());solR(17.3,12.9,0,-0.2,-0.2,0.2,0.2);
  ceilingFan(22,7.5);
  /* pocket office */
  at(XTf,7,90,()=>desk());solR(XTf,7,90,-0.8,0,0.8,0.66);
  place('chair',3.9,7,-90);solR(3.9,7,0,-0.35,-0.4,0.35,0.4);place('teacup',1.5,5.5,0,{y:0.775});
  at(4,14-WTf,180,()=>bookshelf(1.7,2.0));solR(4,14-WTf,180,-0.88,0,0.88,0.34);
  rug(M.rugFam,4.3,7.4,1.5,2.1,0);at(8-WTf,9.5,-90,()=>art(M.art4,0.9,0.6,0,1.3,0,0));
  /* mud room */
  at(12,8.5-WTf,180,()=>lockers(2.0));solR(12,8.5-WTf,180,-1.03,0,1.03,0.4);
  box(M.towel,0.6,0.012,1.3,wx(12),0.008,wz(3.6),{noShadow:true});
  /* powder bath */
  at(8+WTf+1.2,12.6,90,()=>toilet());solR(8+WTf+1.2,12.6,90,-0.25,-0.42,0.25,0.36);
  at(11.6,8.5+WTf,0,()=>vanity(0.8,1));solR(11.6,8.5+WTf,0,-0.42,0,0.42,0.66);
  at(16-WTf,13.2,-90,()=>art(M.art3,0.45,0.6,0,1.25,0,0));
  /* garage */
  at(8,14+WTf,0,()=>shelfUnit(),GAR);solR(8,14+WTf,0,-1.12,0,1.12,0.55);
  cyl(M.white,0.28,0.28,1.5,wx(19.4),GAR,wz(15.6),{seg:28});cyl(M.hw,0.04,0.04,0.3,wx(19.4),GAR+1.5,wz(15.6),{seg:10});solid(18.3,14.4,20.6,16.8);
  box(M.rubber,0.6,1.05,0.65,wx(1.6),GAR,wz(31.6),{r:0.04});box(M.book2,0.6,1.05,0.65,wx(4),GAR,wz(31.6),{r:0.04});solid(0.4,30.3,5.2,33);
  PB(M.conc,19.7,27.7,20.82,31,GAR,-0.02);PB(M.conc,18.7,27.7,19.7,31,GAR,-0.19);
  box(M.hw,0.04,0.04,3.4,wx(10.5),H-0.25,wz(27));box(M.hw,0.4,0.18,0.5,wx(10.5),H-0.32,wz(22),{r:0.02});
}

/* ---------------- LEVEL 1 ---------------- */
function stage1(){setLevel(1);const rr=mulberry(21);
  /* hall + loft nook */
  rug(M.rugBed,27.75,20.5,0.9,3.6,0);
  place('chair',20.4,3.3,110);solR(20.4,3.3,0,-0.4,-0.4,0.4,0.4);
  at(26-WTf,4,-90,()=>bookshelf(1.7,1.95));solR(26-WTf,4,-90,-0.88,0,0.88,0.34);
  add(M.rugRound,new THREE.CircleGeometry(0.95,48).rotateX(-Math.PI/2),L(wx(22),0.009,wz(4)),{keepUV:true,noShadow:true});
  at(19.3,1.6,0,()=>floorLamp());solR(19.3,1.6,0,-0.2,-0.2,0.2,0.2);
  place('plant',24.4,1.4,0,{s:1.1});solR(24.4,1.4,0,-0.33,-0.33,0.33,0.33);
  at(18+WTf,5,90,()=>art(M.art1,0.8,1.0,0,1.1,0,0));at(30-WTf,12.6,-90,()=>art(M.art4,0.5,0.4,0,1.35,0,0));
  /* primary bedroom */
  bedAt(7,14-WTf,180,1.93);solid(3.6,6.5,10.4,13.8);
  at(2.4,13.0,180,()=>nightstand());solR(2.4,13.0,0,-0.3,-0.25,0.3,0.25);at(11.6,13.0,180,()=>nightstand());solR(11.6,13.0,0,-0.3,-0.25,0.3,0.25);
  at(7,5.6,0,()=>{box(M.upholst,1.3,0.4,0.42,0,0.06,0,{r:0.04,seg:3});for(const s of[-1,1])box(M.walnut,0.04,0.06,0.04,s*0.6,0,0);});solR(7,5.6,0,-0.66,-0.22,0.66,0.22);
  rug(M.rugBed,7,8.6,2.9,3.4,0);
  at(16.9,4.6,-90,()=>dresser(1.6));solR(16.9,4.6,-90,-0.82,-0.27,0.82,0.27);at(18-WTf,4.6,-90,()=>art(M.art3,1.0,0.75,0,1.3,0,0));
  place('lamp',16.9,2.9,0,{y:0.86});place('dish',16.9,5.8,0,{y:0.86,s:0.45});
  place('chair',2.7,2.7,135);solR(2.7,2.7,0,-0.4,-0.4,0.4,0.4);place('plant',16.6,1.4,0,{s:1.0});solR(16.6,1.4,0,-0.3,-0.3,0.3,0.3);
  at(7,14-WTf,180,()=>art(M.art2,1.2,0.5,0,1.5,0,0));ceilingFan(9,7);
  /* primary bath */
  box(M.glass,0.012,2.1,(19.5-14.2)*F,wx(5),0.02,wz(16.85),{noShadow:true});box(M.hw,0.03,2.1,0.03,wx(5),0.02,wz(19.5));box(M.hw,0.03,0.03,(22-WTf-14.2)*F,wx(5),2.12,wz((14.2+22-WTf)/2));
  PB(M.shower,XTf,14+WTf,5,22-WTf,0.004,0.016);
  {const xw=wx(XTf)+0.004;plane(M.shower,(8-2*WTf)*F,1.28,xw,0.64,wz(18),{ry:Math.PI/2,worldUV:true});plane(M.shower,(16.5-14.2)*F,1.02,xw,1.79,wz((14.2+16.5)/2),{ry:Math.PI/2,worldUV:true});plane(M.shower,(21.8-19.5)*F,1.02,xw,1.79,wz((19.5+21.8)/2),{ry:Math.PI/2,worldUV:true});
   plane(M.shower,(5-XTf)*F,2.3,wx((5+XTf)/2),1.15,wz(14+WTf)+0.004,{worldUV:true});plane(M.shower,(5-XTf)*F,2.3,wx((5+XTf)/2),1.15,wz(22-WTf)-0.004,{ry:Math.PI,worldUV:true});}
  cyl(M.chrome,0.11,0.11,0.012,wx(2.6),2.12,wz(15.2),{seg:28});cyl(M.chrome,0.01,0.01,0.28,wx(2.6),2.13,wz(14.7),{rx:Math.PI/2,seg:8});cyl(M.chrome,0.04,0.04,0.02,wx(2.6),1.1,wz(14+WTf)+0.01,{rx:Math.PI/2,seg:16});
  solid(4.85,14,5.15,19.5);
  at(9,22-WTf,180,()=>vanity(1.83,2));solR(9,22-WTf,180,-0.95,0,0.95,0.66);
  at(9.5,14+WTf+1.2,0,()=>toilet());solR(9.5,14+WTf+1.2,0,-0.25,-0.42,0.25,0.36);
  at(18.3,18,0,()=>tub());solR(18.3,18,0,-0.45,-0.9,0.6,0.9);
  at(21-WTf,15.3,-90,()=>towel(0,1.35,0.03,0.5,M.towel));box(M.towel,0.6,0.012,0.9,wx(16.2),0.008,wz(18),{noShadow:true});
  /* walk-in closet */
  at(XTf,31.2,90,()=>closetRun((31.2-22.4)*F,rr));solid(0.25,22.3,2.0,31.3);
  at(21-WTf,22.5,-90,()=>closetRun(4.1*F,rr));solid(19.2,22.4,20.8,26.7);
  at(7.9,31.5-XTf,180,()=>closetRun(5.4*F,rr));solid(2.3,29.8,8,31.3);
  at(9.5,26.2,0,()=>{dresser(1.3);books(0.3,0.86,0,2);});solR(9.5,26.2,0,-0.67,-0.27,0.67,0.27);
  rug(M.rugFam,9.5,24.0,1.4,0.8,0);
  /* laundry */
  at(21.8,31.5-XTf,180,()=>washer());at(24.2,31.5-XTf,180,()=>washer());
  at(29.6,31.5-XTf,180,()=>{baseRun(1.0);upperRun(1.0,1.5,H-0.1);});
  box(M.oak,(25.5-20.5)*F,0.035,0.72,wx(23),0.99,wz(31.5-XTf)-0.36,{r:0.005});solid(20.4,29,29.8,31.3);
  box(M.fabric2,0.42,0.55,0.42,wx(17.4),0,wz(30.2),{r:0.05});solid(16.5,29.4,18.3,31.2);
  /* bedroom 3 */
  bedAt(38,11.5-WTf,180,1.52);solid(35.3,4.2,40.7,11.3);
  at(34.1,10.5,180,()=>nightstand());solR(34.1,10.5,0,-0.3,-0.25,0.3,0.25);at(41.9,10.5,180,()=>nightstand());solR(41.9,10.5,0,-0.3,-0.25,0.3,0.25);
  rug(M.rugFam,38,6.4,2.4,2.2,0);at(38,11.5-WTf,180,()=>art(M.art1,0.9,0.6,0,1.5,0,0));
  place('plant',42.6,1.5,0,{s:1.0});solR(42.6,1.5,0,-0.3,-0.3,0.3,0.3);
  at(32,XTf,0,()=>bookshelf(0.9,1.3));solR(32,XTf,0,-0.47,0,0.47,0.34);
  /* bath 2 */
  at(42.55,14.5,0,()=>{box(M.white,0.78,0.5,1.7,0,0,0,{r:0.006});box(M.basin,0.64,0.4,1.52,0,0.12,0);cyl(M.chrome,0.02,0.02,0.16,0,0.6,-0.78,{rx:Math.PI/2,seg:12});});
  {const xe=wx(44-XTf)-0.004;plane(M.shower,(6-2*WTf)*F,0.8,xe,0.9,wz(14.5),{ry:-Math.PI/2,worldUV:true});plane(M.shower,(13-11.7)*F,0.85,xe,1.725,wz((11.7+13)/2),{ry:-Math.PI/2,worldUV:true});plane(M.shower,(17.3-15.5)*F,0.85,xe,1.725,wz((15.5+17.3)/2),{ry:-Math.PI/2,worldUV:true});
   plane(M.shower,(44-XTf-41.2)*F,1.65,wx((44-XTf+41.2)/2),1.325,wz(11.5+WTf)+0.004,{worldUV:true});plane(M.shower,(44-XTf-41.2)*F,1.65,wx((44-XTf+41.2)/2),1.325,wz(17.5-WTf)-0.004,{ry:Math.PI,worldUV:true});
   box(M.chrome,0.02,0.02,(6-2*WTf)*F,wx(41.2),2.05,wz(14.5));
   const g=new THREE.PlaneGeometry(0.9,1.9,30,1);const p=g.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,Math.sin(p.getX(i)*30)*0.03);g.computeVertexNormals();add(M.curtain,g,L(wx(41.2),1.08,wz(12.9),Math.PI/2));}
  solid(41.1,11.7,43.75,17.3);
  at(38.8,11.5+WTf+1.2,0,()=>toilet());solR(38.8,11.5+WTf+1.2,0,-0.25,-0.42,0.25,0.36);
  at(34.2,11.5+WTf,0,()=>vanity(1.0,1));solR(34.2,11.5+WTf,0,-0.52,0,0.52,0.66);
  /* bedroom 2 */
  bedAt(38,17.5+WTf,0,1.52);solid(35.3,17.7,40.7,24.8);
  at(34.1,18.5,0,()=>nightstand());solR(34.1,18.5,0,-0.3,-0.25,0.3,0.25);at(41.9,18.5,0,()=>nightstand());solR(41.9,18.5,0,-0.3,-0.25,0.3,0.25);
  rug(M.rugBed,38,25.2,2.4,2.4,0);at(38,17.5+WTf,0,()=>art(M.art2,0.9,0.6,0,1.5,0,0));
  at(30+WTf+0.9,26.6,90,()=>dresser(1.5));solR(30+WTf+0.9,26.6,90,-0.77,-0.27,0.77,0.27);at(30+WTf,26.6,90,()=>art(M.art3,0.9,0.7,0,1.3,0,0));
  place('lamp',31.1,25.0,0,{y:0.86});place('plant',42.5,30.1,0,{s:1.05});solR(42.5,30.1,0,-0.33,-0.33,0.33,0.33);
  place('chair',32.6,30.0,35);solR(32.6,30.0,0,-0.4,-0.4,0.4,0.4);
}

/* ---------------- exterior ---------------- */
/* ---------------- fall yard kit ---------------- */
function blobGeo(r,rr,squash=0.85,amt=0.16){const g=new THREE.SphereGeometry(r,20,14);const p=g.attributes.position;const s1=rr()*10,s2=rr()*10;
  for(let j=0;j<p.count;j++){_v.fromBufferAttribute(p,j);
    const n=Math.sin(_v.x*3.1/r+s1)*Math.cos(_v.y*2.7/r+s2)+Math.sin(_v.z*3.3/r+s1*0.7)*0.8;
    const k=1+amt*0.55*n;p.setXYZ(j,_v.x*k,_v.y*k*squash,_v.z*k);}
  g.computeVertexNormals();return g;}
function maple(x,y,sc,rr){const mb=[M.fallO,M.fallR,M.fallA,M.fallU];const base=Math.floor(rr()*mb.length);
  at(x,y,0,()=>{cyl(M.bark,0.05*sc,0.13*sc,2.4*sc,0,GROUND,0,{seg:10});
    for(const b of[[-0.5,0.3],[0.45,-0.35],[0.05,0.5]])cyl(M.bark,0.025*sc,0.05*sc,1.5*sc,b[0]*sc*0.4,GROUND+1.9*sc,b[1]*sc*0.4,{rz:b[0]*0.9,rx:b[1]*0.9,seg:8});
    add(mb[base],blobGeo(0.95*sc,rr,0.88,0.13),L(0,GROUND+3.0*sc,0));
    for(let i=0;i<6;i++){const a2=i/6*6.283+rr()*0.7,d=(0.45+rr()*0.3)*sc,m=mb[(base+(rr()<0.35?1:0))%mb.length];
      add(m,blobGeo((0.5+rr()*0.3)*sc,rr,0.85,0.16),L(Math.cos(a2)*d,GROUND+(2.6+rr()*0.9)*sc,Math.sin(a2)*d));}});
  solid(x-0.4,y-0.4,x+0.4,y+0.4);}
function leafFall(cx,cy,rad,n,rr){const mb=[M.fallO,M.fallR,M.fallA];
  for(let i=0;i<n;i++){const a2=rr()*6.283,d=Math.sqrt(rr())*rad;
    plane(mb[Math.floor(rr()*3)],0.06+rr()*0.07,0.05+rr()*0.05,wx(cx+Math.cos(a2)*d),GROUND+0.013+rr()*0.004,wz(cy+Math.sin(a2)*d),{rx:-Math.PI/2,ry:rr()*6.283,noShadow:true});}}
function mum(x,y,col,ph=0.22,r=0.21){at(x,y,0,()=>{const rr=mulberry((x*17+y*31)|0);cyl(M.clay,0.1+ph*0.3,0.09+ph*0.22,ph,0,GROUND,0,{seg:14});
  add(col,blobGeo(r,rr,0.72,0.4),L(0,GROUND+ph+r*0.5,0));});}
function pumpkin(x,y,sc,mat){at(x,y,0,()=>{sph(mat,sc,0,GROUND+sc*0.55,0,{sy:0.68});cyl(M.bark,0.012,0.02,sc*0.4,0,GROUND+sc*1.0,0,{seg:8,rz:0.3});});}
function topiary(x,y){at(x,y,0,()=>{const rr=mulberry(5);cyl(M.bark,0.035,0.06,2.3,0,GROUND,0,{seg:10});
  let k=0;for(const q of [[0.42,0.46],[0.92,0.4],[1.38,0.33],[1.78,0.27],[2.12,0.2],[2.38,0.13]]){const off=0.07*((k++%2)?1:-1);
    add(M.leafT,blobGeo(q[1],rr,0.78,0.14),L(off,GROUND+q[0],-off*0.5));}});
  solid(x-0.5,y-0.5,x+0.5,y+0.5);}
function porchChair(x,y,rot){at(x,y,rot,()=>{const W=M.cedar;
  for(const f of[-1,1]){box(W,0.045,0.42,0.045,f*0.24,0,0.17);box(W,0.05,1.0,0.05,f*0.24,0,-0.21,{rx:-0.1});
    box(W,0.045,0.04,0.44,f*0.24,0.4,-0.02);box(W,0.055,0.04,0.52,f*0.27,0.56,-0.02);}
  box(W,0.46,0.04,0.44,0,0.42,-0.02,{rx:0.05});
  for(const h of[0.66,0.8,0.94])box(W,0.43,0.1,0.028,0,h,-0.235,{rx:-0.1});});}
function cedarTrimFront(){setLevel(1);const Z=wz(31.5)+0.14;
  for(const q of [[9,12,0.6,2.4],[35.5,39,0.6,2.45]]){const xl=wx(q[0]),xr=wx(q[1]),xc=(xl+xr)/2,w=Math.abs(xr-xl),sb=q[2],hd=q[3];
    box(M.cedar,w+0.25,0.17,0.085,xc,hd,Z);box(M.cedar,w+0.33,0.05,0.10,xc,hd+0.17,Z);
    box(M.cedar,0.085,hd-sb+0.1,0.07,xc-w/2-0.065,sb-0.05,Z-0.02);box(M.cedar,0.085,hd-sb+0.1,0.07,xc+w/2+0.065,sb-0.05,Z-0.02);
    box(M.cedar,w+0.25,0.08,0.10,xc,sb-0.13,Z);}}
function lapCenter(){setLevel(1);const Z=wz(31.5)+0.105,y1=H+0.1;
  const seg=(x0,x1,b,u)=>{if(x1-x0<0.05||u-b<0.02)return;plane(M.lap,Math.abs(wx(x1)-wx(x0)),u-b,(wx(x0)+wx(x1))/2,(b+u)/2,Z,{worldUV:true});};
  seg(21.15,21.8,0.02,y1);seg(23.8,26.2,0.02,y1);seg(28.2,30.35,0.02,y1);
  for(const q of [[21.8,23.8],[26.2,28.2]]){seg(q[0],q[1],0.02,0.78);seg(q[0],q[1],2.22,y1);}}
function exterior(){setLevel(0);
  box(M.conc,11*F,-GROUND,5*F,wx(26.5),GROUND,wz(34));
  PB(M.stepW,23,36.5,30,37.3,GROUND,-0.09);PB(M.stepW,23,37.3,30,38.1,GROUND,-0.19);PB(M.stepW,23,38.1,30,38.9,GROUND,-0.29);
  for(const x of[21.7,31.3]){box(M.walnut,0.17,H+0.02,0.17,wx(x),0,wz(36.1),{r:0.008});box(M.brick,0.34,0.5,0.34,wx(x),0,wz(36.1));}
  box(M.walnut,(31.3-21.7)*F+0.3,0.24,0.2,wx(26.5),H-0.1,wz(36.1));
  box(M.rubber,0.9,0.012,0.55,wx(25.3),0.003,wz(32.9));
  for(const x of[22.9,27.7])at(x,31.5+XTf,0,()=>sconce());
  for(const x of[1.2,19.8])at(x,34+XTf,0,()=>sconce(),GAR+0.2);
  mum(22.6,33.1,M.mumO,0.5,0.3);mum(23.2,32.5,M.mumR);pumpkin(21.9,32.8,0.17,M.pumpO);
  porchChair(28.1,33.2,-10);porchChair(29.5,33.4,8);cyl(M.cedar,0.03,0.03,0.4,wx(30.6),0,wz(32.9),{seg:10});cyl(M.cedar,0.17,0.17,0.035,wx(30.6),0.4,wz(32.9),{seg:20});
  pumpkin(22.9,37.5,0.16,M.pumpO);pumpkin(23.25,38.2,0.12,M.pumpW);
  pumpkin(29.6,37.3,0.2,M.pumpO);pumpkin(29.95,38.1,0.13,M.pumpO);pumpkin(29.3,38.7,0.11,M.pumpW);
  mum(22.4,39.2,M.mumO,0.34,0.26);mum(30.4,39.0,M.mumY,0.34,0.26);mum(30.9,32.9,M.mumO,0.5,0.3);
  topiary(32.4,33.1);
  solid(21.7,32.2,23.6,33.8);solid(27.5,32.2,31.3,34.0);
  slab(R(1.5,34.3,19.5,90),null,GROUND+0.012,M.drive,{parent:GRP[0]});slab(R(23.2,38.9,29.8,44),null,GROUND+0.012,M.drive,{parent:GRP[0]});slab(R(19.5,40.5,23.6,44),null,GROUND+0.012,M.drive,{parent:GRP[0]});
  slab(R(32.3,31.8,45,35.4),null,GROUND+0.01,M.mulch,{parent:GRP[0]});slab(R(-1.2,34.3,1.5,37),null,GROUND+0.01,M.mulch,{parent:GRP[0]});
  const rr=mulberry(7);let si=0;for(const p of [[33.6,33.6],[36,33.9],[38.4,33.6],[40.8,33.9],[43.2,33.6],[0.1,35.6]])shrub(p[0],p[1],0.42+rr()*0.16,rr,(si++%3===1)?M.burg:null);
  shrub(30.9,38.1,0.3,rr,M.burg);shrub(22.0,38.0,0.3,rr,null);
  mum(35.2,34.3,M.mumY);mum(41.6,34.2,M.mumO);mum(0.9,35.9,M.mumR);
  const tr=mulberry(23);maple(-8,44,1.15,tr);maple(-11,32,0.9,tr);maple(50,44,1.2,tr);maple(52.5,27,0.95,tr);
  maple(-16,58,1.35,tr);maple(56,60,1.4,tr);maple(-6,6,1.0,tr);maple(49,4,1.0,tr);maple(-14,15,0.9,tr);maple(55,7,0.85,tr);
  at(-1.3,36.3,0,()=>{cyl(M.bark,0.03,0.05,0.9,0,GROUND,0,{seg:8});const r9=mulberry(9);for(let i=0;i<4;i++)add(M.fallR,blobGeo(0.38+r9()*0.12,r9,0.7,0.2),L((r9()-0.5)*0.5,GROUND+0.9+r9()*0.4,(r9()-0.5)*0.5));});solid(-1.8,35.8,-0.8,36.8);
  leafFall(-7,42,4.5,70,tr);leafFall(48.5,40,4.5,70,tr);leafFall(-10,33,3.5,45,tr);leafFall(51,30,3.2,40,tr);
  leafFall(5,44,6,35,tr);leafFall(16,50,6,25,tr);leafFall(33,40,4,30,tr);
  for(const jy of [41,48,55,62,69])PB(M.joint,1.7,jy-0.03,19.3,jy+0.03,GROUND+0.0125,GROUND+0.0165);
  PB(M.joint,10.46,34.5,10.54,69,GROUND+0.0125,GROUND+0.0165);
  solid(20,36.35,33,39.5);solid(19.5,31.9,21.35,37);solid(31.65,31.9,33,37);
}
function buildRoof(){XF=IDENT;LV=0;const p=8/12,oh=1.2,hR=TP+15.75*F*p,hE=TP-oh*F*p;
  slopeZ(M.shingle,-1.2,45.2,31.5+oh,15.75,hE,hR);slopeZ(M.shingle,-1.2,45.2,-oh,15.75,hE,hR);
  box(M.gutter,46.6*F,0.15,0.1,wx(22),hE-0.1,wz(31.5+oh)+0.05);box(M.trim,46.4*F,0.16,0.03,wx(22),hE-0.09,wz(-oh)-0.02);
  for(const x of[0,44]){const X=wx(x)+(x?1:-1)*(XTf*F+0.02);tri(M.brickG,[X,TP+0.08,wz(0)],[X,TP+0.08,wz(31.5)],[X,hR,wz(15.75)]);}
  for(const [xc,hw,yb,p2] of [[10.5,10.5,16,1.0],[37,7,21,0.85]]){const e=TP-0.35,r=e+(hw+1)*F*p2,Z=wz(31.5)+XTf*F+0.03;
    slopeX(M.shingleX,yb,31.5+oh+0.25,xc-hw-1,xc,e,r);slopeX(M.shingleX,yb,31.5+oh+0.25,xc+hw+1,xc,e,r);
    tri(M.brickG,[wx(xc-hw),e+0.04,Z],[wx(xc+hw),e+0.04,Z],[wx(xc),r,Z]);
    tri(M.brickG,[wx(xc-hw),e+0.04,Z-0.02],[wx(xc+hw),e+0.04,Z-0.02],[wx(xc),r,Z-0.02]);
    box(M.walnut,0.5,0.7,0.05,wx(xc),r-1.15,Z+0.01,{r:0.005});}
  slopeZ(M.metalRoof,1.7,19.3,35.15,33.95,2.18,2.82,0.05);
  PB(M.metalRoof,-0.2,31.6,21.2,33.9,LH,LH+0.06);PB(M.trim,-0.25,33.85,21.25,34.2,LH-0.04,LH+0.09);
  slopeZ(M.metalRoof,20.5,32.5,37.4,31.5+XTf,H+0.14,LH+0.5,0.05);
  slopeZ(M.metalRoof,31.3,44.7,-3.1,-XTf,LH+0.04,LH+0.62,0.05);
  box(M.trim,11*F,0.03,4.9*F,wx(26.5),H+0.06,wz(34));
  flushBatches(roofGroup);
  slab(R(0,0,44,31.5),null,LH+H,M.ceil,{parent:roofGroup,cast:true,receive:false,down:true});
}
function cansFor(l){setLevel(l);for(const c of PLAN.cans[l])canLight(c[0],c[1]);}
function curtainsFor(l,list){setLevel(l);for(const o of PLAN.open){if(o.l!==l||o.k!=='win'||!o.isExt)continue;if(!list.some(q=>q[0]===o.a&&q[1]===o.c&&q[2]===o.f))continue;HT=o.th*F/2;openFrame(o,()=>curtainsLocal(o));}}

/* ---------------- build everything ---------------- */
buildWalls(0);buildOpenings(0);cladding(0,M.brick);buildStairs();stage0();exterior();cansFor(0);
curtainsFor(0,[['h',31.5,33.5],['v',44,21.5],['h',0,17.5],['v',0,5]]);flushBatches(GRP[0]);
buildWalls(1);buildOpenings(1);cladding(1,M.brick);lapCenter();cedarTrimFront();buildRailing();stage1();cansFor(1);
curtainsFor(1,[['h',0,6],['v',0,4],['h',0,34],['v',44,3],['h',31.5,35.5],['v',44,21.5],['h',0,19.5]]);flushBatches(GRP[1]);
buildRoof();
const stairHole=[R(ST.x0,ST.yt,ST.x1,ST.yb)];
slab([[0,0],[32,0],[32,-2],[44,-2],[44,31.5],[21,31.5],[21,14],[0,14]],null,0,M.floor,{parent:GRP[0]});
for(const r of [[8,0,16,8.5],[8,8.5,16,14]])slab(R(...r),null,0.004,M.stone,{parent:GRP[0]});
slab(R(0,14,21,34),null,GAR,M.epoxy,{parent:GRP[0]});
slab([[0,0],[32,0],[32,-2],[44,-2],[44,31.5],[21,31.5],[21,34],[0,34]],stairHole,H,M.ceil,{parent:ceil0,cast:true,receive:false,down:true});
slab(R(0,0,44,31.5),stairHole,LH,M.floor,{parent:GRP[1],cast:true});
for(const r of [[0,0,18,14],[0,22,21,27],[0,27,16,31.5],[30,0,44,11.5],[30,17.5,44,31.5],[26,0,30,8]])slab(R(...r),null,LH+0.004,M.carpet,{parent:GRP[1]});
for(const r of [[0,14,21,22],[30,11.5,44,17.5],[16,27,30,31.5]])slab(R(...r),null,LH+0.004,M.stone,{parent:GRP[1]});



/* ---------------- lawn + sky ---------------- */
{const R0=420,g=new THREE.CircleGeometry(R0,128);g.rotateX(-Math.PI/2);
  const p=g.attributes.position,uv=new Float32Array(p.count*2),uv1=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){uv[i*2]=p.getX(i);uv[i*2+1]=p.getZ(i);uv1[i*2]=Math.hypot(p.getX(i),p.getZ(i))/R0;uv1[i*2+1]=0.5;}
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('uv1',new THREE.BufferAttribute(uv1,2));
  const c=document.createElement('canvas');c.width=256;c.height=1;const x=c.getContext('2d');const gr=x.createLinearGradient(0,0,256,0);gr.addColorStop(0,'#fff');gr.addColorStop(0.8,'#fff');gr.addColorStop(1,'#000');x.fillStyle=gr;x.fillRect(0,0,256,1);
  const am=new THREE.CanvasTexture(c);am.channel=1;M.grass.alphaMap=am;
  const m=new THREE.Mesh(g,M.grass);m.position.set(0,GROUND,wz(22));m.receiveShadow=true;scene.add(m);}
const skyMat=new THREE.ShaderMaterial({
  uniforms:{tDay:{value:skyDay},tNight:{value:skyNight},uMix:{value:0},uTint:{value:new THREE.Color(1,1,1)},uExp:{value:1.2},uH:{value:1.8},uG:{value:GROUND},uRot:{value:2.4}},
  vertexShader:`varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:`uniform sampler2D tDay,tNight; uniform float uMix,uExp,uH,uG,uRot; uniform vec3 uTint; varying vec3 vW;
   vec2 eq(vec3 d){ float a=atan(d.z,d.x)+uRot; return vec2(fract(a/6.2831853+0.5), asin(clamp(d.y,-1.,1.))/3.14159265+0.5); }
   void main(){ vec3 rd=normalize(vW-cameraPosition); vec3 d=rd;
     if(rd.y<-0.0005){ float t=(uG-cameraPosition.y)/rd.y; vec3 p=cameraPosition+rd*t; d=normalize(p-vec3(0.,uG+uH,0.)); }
     vec2 uv=eq(d); vec3 c=mix(texture2D(tDay,uv).rgb,texture2D(tNight,uv).rgb,uMix);
     gl_FragColor=vec4(c*uTint*uExp,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
   }`,side:THREE.BackSide,depthWrite:false});
const sky=new THREE.Mesh(new THREE.SphereGeometry(520,48,24),skyMat);sky.renderOrder=-1;scene.add(sky);

/* ---------------- baked light volume (window daylight + lamp light, with one bounce) ---------------- */
const V=PLAN.vol;
const VU={uVolA:{value:VOL.skyA.tex},uVolB:{value:VOL.skyB.tex},uLampA:{value:VOL.lampA.tex},uLampB:{value:VOL.lampB.tex},
  uVolMin:{value:new THREE.Vector3(wx(V.x0),0,wz(V.y0))},uVolInv:{value:new THREE.Vector3(1/(V.nx*V.vs),0,1/(V.ny*V.vs))},
  uSkyCol:{value:new THREE.Color(1,1,1)},uLampCol:{value:new THREE.Color(1,.8,.6)},uAmbAdd:{value:new THREE.Color(0,0,0)},uVolSpec:{value:0.9},uLH:{value:LH}};
const VOL_PARS=`
precision highp sampler3D;
uniform sampler3D uVolA; uniform sampler3D uVolB; uniform sampler3D uLampA; uniform sampler3D uLampB;
uniform vec3 uVolMin; uniform vec3 uVolInv; uniform vec3 uSkyCol; uniform vec3 uLampCol; uniform vec3 uAmbAdd; uniform float uVolSpec; uniform float uLH;
varying vec3 vVolPos;
float volDir(vec3 a, vec3 b, vec3 n){ vec3 s=step(vec3(0.0),n); return dot(n*n, mix(b,a,s)); }
vec3 volIrr(vec3 wp, vec3 n){
  vec3 q=wp+n*0.17;
  float lvl=step(uLH-0.14,q.y);
  float ly=clamp(q.y-lvl*uLH,0.25,2.5);
  vec3 uvw=vec3((q.x-uVolMin.x)*uVolInv.x,(q.z-uVolMin.z)*uVolInv.z,(lvl*4.0+0.5+(ly-0.25)/0.75)/8.0);
  vec3 a=texture(uVolA,uvw).rgb, b=texture(uVolB,uvw).rgb; a*=a; b*=b;
  vec3 la=texture(uLampA,uvw).rgb, lb=texture(uLampB,uvw).rgb; la*=la; lb*=lb;
  return uSkyCol*volDir(a,b,n)+uLampCol*(2.0*volDir(la,lb,n))+uAmbAdd;
}`;
const VOL_MAIN=`
{ vec3 vn=inverseTransformDirection(normal,viewMatrix);
  vec3 vI=volIrr(vVolPos,vn);
  irradiance+=vI;
  #if defined( RE_IndirectSpecular )
    float vO=clamp(dot(vI,vec3(0.3333))*uVolSpec,0.04,1.0);
    radiance*=vO;
    #ifdef USE_CLEARCOAT
      clearcoatRadiance*=vO;
    #endif
  #endif
  #if defined( USE_ENVMAP ) && defined( STANDARD )
    iblIrradiance=vec3(0.0);
  #endif
}`;
function volPatch(sh){Object.assign(sh.uniforms,VU);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vVolPos;').replace('#include <project_vertex>','#include <project_vertex>\nvVolPos=(modelMatrix*vec4(transformed,1.0)).xyz;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+VOL_PARS).replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\n'+VOL_MAIN);}
const SCENEMATS=new Set();
scene.traverse(o=>{if(!o.isMesh)return;for(const m of (Array.isArray(o.material)?o.material:[o.material])){if(m&&m.isMeshStandardMaterial){if(m!==M.mirror)m.onBeforeCompile=volPatch;SCENEMATS.add(m);}}});
function volSample(X,Y,Z){const i=Math.max(0,Math.min(V.nx-1,Math.floor((X-VU.uVolMin.value.x)/V.vs))),j=Math.max(0,Math.min(V.ny-1,Math.floor((Z-VU.uVolMin.value.z)/V.vs)));
  const lvl=Y>LH-0.14?1:0,ly=Math.max(0.25,Math.min(2.5,Y-lvl*LH)),k=lvl*4+Math.round((ly-0.25)/0.75),o=((k*V.ny+j)*V.nx+i)*4;
  const f=d=>{let s=0;for(let c=0;c<3;c++){const q=d[o+c]/255;s+=q*q;}return s/3;};
  return [(f(VOL.skyA.data)+f(VOL.skyB.data))/2,(f(VOL.lampA.data)+f(VOL.lampB.data))];}

/* ---------------- sun + time of day ---------------- */
const sun=new THREE.DirectionalLight('#fff4e2',3.2);sun.castShadow=true;
const SM=LITE?1024:(isTouch?2048:4096);sun.shadow.mapSize.set(SM,SM);const sc=sun.shadow.camera;sc.left=-15;sc.right=15;sc.top=15;sc.bottom=-15;sc.near=2;sc.far=140;
sun.shadow.bias=-0.0004;sun.shadow.normalBias=0.03;scene.add(sun,sun.target);
const TUNE={sky:13,lamp:1.5,expK:2.5,expB:0.45,expMin:0.8,expMax:2.3,extExp:0.82,dollExp:0.95,bounce:0.05,bloom:0.16};
const KEY=[ // t, sun colour, sun I, sky tint, sky exp, night mix, env, window-light colour, window-light scale, lamps, label
 [0.00,'#ffcf9a',2.4,'#ffd8b8',0.9,0.0,0.7,'#ffe6cf',0.75,0.15,'Morning'],
 [0.35,'#fff4e2',3.4,'#ffffff',1.15,0.0,0.9,'#fff7ee',1.0,0.0,'Midday'],
 [0.70,'#ff9a55',2.6,'#ffb27a',0.85,0.0,0.6,'#ffc9a0',0.6,0.6,'Sunset'],
 [0.84,'#6b77a8',0.3,'#8c9bd0',0.35,0.55,0.3,'#8fa0d8',0.14,1.0,'Dusk'],
 [1.00,'#3b4470',0.1,'#9aa6d6',0.5,1.0,0.22,'#6f7fb8',0.035,1.0,'Night']];
let ENVK=0.8,skyLum=1,lampLum=0,curT=0.3;const cA=new THREE.Color(),cB=new THREE.Color();
function setTime(t){curT=t;let i=0;while(i<KEY.length-2&&t>KEY[i+1][0])i++;const a=KEY[i],b=KEY[i+1],k=Math.min(1,Math.max(0,(t-a[0])/(b[0]-a[0])));const Lr=(x,y)=>x+(y-x)*k;
  sun.color.copy(cA.set(a[1])).lerp(cB.set(b[1]),k);sun.intensity=Lr(a[2],b[2]);
  skyMat.uniforms.uTint.value.copy(cA.set(a[3])).lerp(cB.set(b[3]),k);skyMat.uniforms.uExp.value=Lr(a[4],b[4]);skyMat.uniforms.uMix.value=Lr(a[5],b[5]);
  ENVK=Lr(a[6],b[6]);for(const m of SCENEMATS){if(m.envMapIntensity!==undefined)m.envMapIntensity=(m===M.glass?1.6:1)*ENVK;}
  const ws=Lr(a[8],b[8])*TUNE.sky;VU.uSkyCol.value.copy(cA.set(a[7])).lerp(cB.set(b[7]),k).multiplyScalar(ws).add(cB.copy(sun.color).multiplyScalar(sun.intensity*TUNE.bounce));skyLum=ws+sun.intensity*TUNE.bounce;
  const lp=Lr(a[9],b[9]);VU.uLampCol.value.set(1,0.78,0.55).multiplyScalar(lp*TUNE.lamp);lampLum=lp*TUNE.lamp*2.0*0.8;
  M.shade.emissiveIntensity=lp*3.2;M.bulb.emissiveIntensity=0.3+lp*6;M.canLight.emissiveIntensity=0.15+lp*4;M.lantern.emissiveIntensity=lp*5;M.flame.emissiveIntensity=0.6+lp*2.5;
  const day=Math.min(1,t/0.78),ang=Math.PI*(0.12+0.76*day),el=t<0.8?Math.sin(ang)*0.9+0.12:0.75,R0=60;
  sun.position.set(Math.cos(ang)*R0*0.9,el*R0,R0*0.5);sun.target.position.set(0,2.5,0);
  $('todLabel').textContent=(k<0.5?a:b)[10];shadowDirty=true;invalidate();}

/* ---------------- interior styles ---------------- */
const STYLES=[
 {name:'Modern Farmhouse',wall:'#f1eee8',cab:'#f4f2ee',cabWood:false,island:'#2f3a44',hw:['#1d1e20',.35,.6],win:'#1f2124',frontDoor:'#1c2530',
  upholst:'#c9c1b4',fabric2:'#e7e1d6',duvet:'#f7f5f0',throwM:'#6b7b8c',accent:'#2f3a44',floor:'#ffffff',rugFam:'vintage',sofa:'Gray',chair:'Peacock',ceramic2:'#3b4148'},
 {name:'Warm Luxe',wall:'#ebe3d6',cab:'#ffffff',cabWood:true,island:'#1f2224',hw:['#c9a45c',.28,1],win:'#3b3129',frontDoor:'#4a2a1e',
  upholst:'#a88f72',fabric2:'#efe5d3',duvet:'#efe7da',throwM:'#8a4b32',accent:'#6e3f2a',floor:'#a88464',rugFam:'vintageWarm',sofa:'Champagne',chair:'Mango',ceramic2:'#6e3f2a'},
 {name:'Coastal Light',wall:'#f4f6f5',cab:'#f7f7f5',cabWood:false,island:'#9fb2a8',hw:['#d6d8da',.22,1],win:'#f4f4f2',frontDoor:'#3f6a84',
  upholst:'#e2ddd3',fabric2:'#f4f1ea',duvet:'#ffffff',throwM:'#7d9bb0',accent:'#3f6a84',floor:'#fff6ea',rugFam:'beni',sofa:'Navy',chair:'Peacock',ceramic2:'#3f6a84'}];
let styleIdx=0;
function applyStyle(i){styleIdx=i;const s=STYLES[i];
  for(const k of ['wall','island','upholst','fabric2','duvet','throwM','accent','frontDoor','ceramic2'])M[k].color.set(s[k]);
  M.cab.color.set(s.cab);M.cab.map=s.cabWood?tx('walnut_col',0.9):null;M.cab.normalMap=s.cabWood?tx('walnut_nrm',0.9):null;M.cab.roughness=s.cabWood?0.42:0.48;M.cab.needsUpdate=true;
  M.hw.color.set(s.hw[0]);M.hw.roughness=s.hw[1];M.hw.metalness=s.hw[2];M.winFrame.color.set(s.win);M.floor.color.set(s.floor);if(M.pouf)M.pouf.color.set(s.fabric2);
  if(s.rugFam==='beni'){M.rugFam.map=T.rug_beni_col;M.rugFam.normalMap=T.rug_beni_nrm;M.rugFam.color.set('#ffffff');}else{M.rugFam.map=T.rug_vintage_col;M.rugFam.normalMap=T.rug_vintage_nrm;M.rugFam.color.set(s.rugFam==='vintageWarm'?'#f0d6bd':'#ffffff');}
  M.rugFam.needsUpdate=true;setVariant('sofa',s.sofa);setVariant('chair',s.chair);$('styleName').textContent=s.name;invalidate();}

/* ---------------- rooms + labels (sizes are estimates) ---------------- */
const ROOMS=[
 [0,'Covered Porch','Front entry',21,31.5,32,36.6],[0,'Entry','Foyer',21,27,30.5,31.5],[0,'Stairs','',21,14,25.5,27],[0,'Hall','',25.5,14,30.5,27],
 [0,'Living Room','approx. 13′ × 13′',30.5,18,44,31.5],[0,'Kitchen','approx. 12′ × 10′',32,8,44,18],[0,'Breakfast Nook','approx. 12′ × 10′',32,-2,44,8],
 [0,'Family Room','approx. 16′ × 14′',16,0,32,14],[0,'Family Room','approx. 16′ × 14′',30.5,14,32,18],[0,'Pocket Office','approx. 8′ × 14′',0,0,8,14],[0,'Mud Room','Built-in drop zone',8,0,16,8.5],[0,'Powder Bath','Half bath',8,8.5,16,14],
 [0,'Garage','2-car · approx. 21′ × 20′',0,14,21,34],
 [1,'Primary Bedroom','approx. 18′ × 14′',0,0,18,14],[1,'Primary Bath','Double vanity · soaking tub · walk-in shower',0,14,21,22],[1,'Walk-in Closet','Primary suite',0,22,21,27],[1,'Walk-in Closet','Primary suite',0,27,16,31.5],
 [1,'Laundry','Upper level',16,27,30,31.5],[1,'Stairs','',21,14,25.5,27],[1,'Loft Nook','Reading corner',18,0,26,8],[1,'Bedroom 3','approx. 14′ × 11′',30,0,44,11.5],[1,'Bath 2','Full bath',30,11.5,44,17.5],
 [1,'Bedroom 2','approx. 14′ × 14′',30,17.5,44,31.5],[1,'Upper Hall','',18,0,30,27]];
function roomAt(x,y,l){for(const r of ROOMS)if(r[0]===l&&x>=r[3]&&x<=r[5]&&y>=r[4]&&y<=r[6])return r;return null;}
const LABELS=[[0,'Family Room',23,7],[0,'Kitchen',38,13],[0,'Breakfast',38,3],[0,'Living Room',37.3,25],[0,'Office',4,7],[0,'Mud Room',12,4],[0,'Powder',12,11.3],[0,'Garage',10.5,24],[0,'Entry',25.5,29.3],[0,'Porch',26.5,34.3],
 [1,'Primary Bedroom',9,7],[1,'Primary Bath',10,18],[1,'Walk-in Closet',9,26.5],[1,'Laundry',23,29.3],[1,'Loft',22,4],[1,'Bedroom 3',37,6],[1,'Bath 2',37,14.5],[1,'Bedroom 2',37,25]];
const labelEls=LABELS.map(l=>{const s=document.createElement('span');s.textContent=l[1];$('labels').appendChild(s);return s;});

/* ---------------- collision ---------------- */
for(let l=0;l<2;l++)for(const o of PLAN.open){if(o.l!==l)continue;if(o.k==='win'||o.k==='garage'||o.k==='ext'){const h=o.th/2;SOL[l].push(o.a==='v'?[o.c-h,o.f,o.c+h,o.t]:[o.f,o.c-h,o.t,o.c+h]);}}
function solidPt(x,y,l){if(x<-2||x>46||y<-4||y>39)return true;for(const s of WRECT[l])if(x>=s[0]&&x<=s[2]&&y>=s[1]&&y<=s[3])return true;for(const s of SOL[l])if(x>=s[0]&&x<=s[2]&&y>=s[1]&&y<=s[3])return true;return false;}
const RAD=0.75,RING=[[1,0],[.707,.707],[0,1],[-.707,.707],[-1,0],[-.707,-.707],[0,-1],[.707,-.707]];
function blocked(x,y,l){if(solidPt(x,y,l))return true;for(const r of RING)if(solidPt(x+r[0]*RAD,y+r[1]*RAD,l))return true;return false;}

/* ---------------- post-processing ---------------- */
let composer=null,aoPass=null,bloom=null,useAO=true;
function resize(){const w=innerWidth,h=innerHeight;renderer.setPixelRatio(DPR);renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w<h?78:66;camera.updateProjectionMatrix();
  if(composer){composer.setPixelRatio(DPR);composer.setSize(w,h);}invalidate();}
if(!LITE)try{
  const {N8AOPass}=await import('n8ao');
  composer=new EffectComposer(renderer,new THREE.WebGLRenderTarget(innerWidth*DPR,innerHeight*DPR,{type:THREE.HalfFloatType}));
  aoPass=new N8AOPass(scene,camera,innerWidth,innerHeight);
  Object.assign(aoPass.configuration,{aoRadius:0.7,distanceFalloff:0.6,intensity:2.2,color:new THREE.Color(0,0,0),gammaCorrection:false,halfRes:isTouch,depthAwareUpsampling:true,screenSpaceRadius:false});
  aoPass.setQualityMode(isTouch?'Low':'Medium');
  bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),TUNE.bloom,0.7,1.0);
  composer.addPass(aoPass);composer.addPass(bloom);composer.addPass(new SMAAPass(innerWidth*DPR,innerHeight*DPR));composer.addPass(new OutputPass());
}catch(e){console.warn('post-processing unavailable',e);composer=null;}
addEventListener('resize',resize);resize();

/* ---------------- state ---------------- */
const P={x:25.3,y:35.2,yaw:0,pitch:-0.03,h:EYE,level:0};
let mode='walk',dollView='ext',target=null,fly=null;const orbit={th:0.55,ph:1.2,r:30,cx:0,cy:3,cz:wz(18)};const keys={};let joyV={x:0,y:0},lookV={x:0,y:0},padMove={x:0,y:0},padLook={x:0,y:0},locked=false;
function setDollView(v){dollView=v;GRP[1].visible=v!==0;ceil0.visible=v!==0;roofGroup.visible=v==='ext';
  VU.uAmbAdd.value.setScalar(v==='ext'?0:1.1);orbit.cy=v==='ext'?3:v*LH;orbit.r=v==='ext'?31:25;orbit.ph=v==='ext'?1.22:0.7;
  for(const b of document.querySelectorAll('#dollSeg button'))b.classList.toggle('on',String(b.dataset.v)===String(v));
  $('roomName').textContent=v==='ext'?'Exterior':(v?'Upper level':'Main level');$('roomDim').textContent='Drag to orbit · pinch to zoom';shadowDirty=true;invalidate();}
function allVisible(){GRP[1].visible=true;ceil0.visible=true;roofGroup.visible=true;VU.uAmbAdd.value.setScalar(0);shadowDirty=true;}
function setMode(m){if(m===mode&&m!=='tour')return;const prev=mode;mode=m;
  ['mWalk','mDoll','mTour'].forEach(id=>$(id).classList.remove('on'));$({walk:'mWalk',doll:'mDoll',tour:'mTour'}[m]).classList.add('on');
  hideCap();{const sh=(m==='walk'&&HAS_TOUCH)?'block':'none';$('joy').style.display=sh;$('joyL').style.display=sh;}if(m!=='walk'&&document.pointerLockElement)document.exitPointerLock();{const w=m==='walk'?'':'none';$('helpBtn').style.display=w;if(!HAS_TOUCH)$('lockBtn').style.display=w;if(m!=='walk')$('help').classList.add('gone');}$('hint').style.opacity=0;
  $('dollSeg').style.display=m==='doll'?'flex':'none';$('map').style.opacity=m==='doll'?0:1;$('map').style.pointerEvents=m==='doll'?'none':'auto';
  if(m==='doll'){setDollView(P.level);startFly(null,1.4);}else{allVisible();if(prev==='doll')startFly(null,1.2);}
  if(m==='tour')startTour();else tour.active=false;invalidate();}
function walkPose(){return{pos:new THREE.Vector3(wx(P.x),P.h,wz(P.y)),quat:new THREE.Quaternion().setFromEuler(new THREE.Euler(P.pitch,P.yaw,0,'YXZ'))};}
function orbitPose(){const o=orbit,sp=Math.sin(o.ph),pos=new THREE.Vector3(o.cx+o.r*sp*Math.sin(o.th),o.cy+o.r*Math.cos(o.ph),o.cz+o.r*sp*Math.cos(o.th));
  const m=new THREE.Matrix4().lookAt(pos,new THREE.Vector3(o.cx,o.cy,o.cz),new THREE.Vector3(0,1,0));return{pos,quat:new THREE.Quaternion().setFromRotationMatrix(m)};}
function startFly(_,dur){fly={p0:camera.position.clone(),q0:camera.quaternion.clone(),t:0,dur};}
function updateLevel(){if(inStair(P.x,P.y))P.level=stairH(P.y)>LH/2?1:0;}

/* ---------------- guided tour ---------------- */
const TOUR=[
 {p:[25.3,35.2],look:[25.3,30],cap:['Welcome home','Covered front porch','A deep covered porch, brick below and board-and-batten above. Step inside.'],hold:3.2},
 {p:[25.3,33]},{p:[25.3,29.6],look:[28,20],cap:['Entry','Foyer','Stairs straight ahead, the living room to your right, and a door to the garage on your left.'],hold:3.4},
 {p:[28,28.6]},{p:[28,24.6]},
 {p:[32.0,24.2],look:[37.3,19.5],cap:['Living Room','approx. 13′ × 13′','A front room with a fireplace and windows on two sides. Formal living, a den or a playroom.'],hold:4.0},
 {p:[28,24.6]},{p:[28,16]},
 {p:[29.2,11.5],look:[22,7],cap:['Family Room','approx. 16′ × 14′','Open to the kitchen and breakfast nook, with a wall of glass to the back yard.'],hold:4.0},
 {p:[31.5,14.4]},{p:[34.6,14.4],look:[38.5,10.5],cap:['Kitchen','Island seating · window over the sink','A big island with seating, a range wall, and a clear view of everyone in the family room.'],hold:4.0},
 {p:[32.4,14.4]},{p:[32.4,5.5],look:[38,2.5],cap:['Breakfast Nook','approx. 12′ × 10′','A bright bump-out for everyday meals, with windows on two sides.'],hold:3.4},
 {p:[29,9.6]},{p:[26,6.0]},{p:[18.5,6.0]},{p:[12.5,5.6],look:[12,8.4],cap:['Mud Room','Built-in drop zone','Bench, cubbies and hooks right where you need them, with a powder bath next door.'],hold:3.2},
 {p:[10.5,3.35]},{p:[5.2,3.6],look:[2,7.5],cap:['Pocket Office','approx. 8′ × 14′','A quiet office tucked away from the main living space.'],hold:3.4},
 {p:[10.5,3.35]},{p:[12.5,5.6]},{p:[18.5,6.0]},{p:[26,6.0]},{p:[29,9.6]},{p:[29,12.5]},{p:[28,16]},{p:[28,28.6]},{p:[23.25,28.6]},{p:[23.25,26]},{p:[23.25,15]},
 {p:[23.25,11.6],look:[22,3],cap:['Upper Level','Loft nook and hall','Upstairs: three bedrooms, two full baths, laundry and a reading nook at the top of the stairs.'],hold:3.6},
 {p:[20,11.65]},{p:[15.6,11.65]},{p:[13.6,9.4],look:[6,10.5],cap:['Primary Bedroom','approx. 18′ × 14′','A private primary suite with windows on two sides and room for a sitting area.'],hold:4.0},
 {p:[14.35,12.4]},{p:[14.35,16.4],look:[12,20.5],cap:['Primary Bath','Spa-style en-suite','Double vanity, a freestanding soaking tub and a walk-in tile shower.'],hold:3.8},
 {p:[14.3,20.4]},{p:[14.25,24.2],look:[6,27],cap:['Walk-in Closet','Primary suite','A room-sized closet, right off the bath.'],hold:3.0},
 {p:[14.3,20.4]},{p:[14.35,12.4]},{p:[15.6,11.65]},{p:[20,11.65]},{p:[27.9,10.6]},{p:[28.2,9.9]},
 {p:[32.2,9.0],look:[38,7],cap:['Bedroom 3','approx. 14′ × 11′','A bright corner bedroom. Bath 2 is just across the hall.'],hold:3.4},
 {p:[28.2,9.9]},{p:[27.9,13]},{p:[27.9,20.35]},
 {p:[32.3,21.2],look:[38.5,25],cap:['Bedroom 2','approx. 14′ × 14′','The largest secondary bedroom, at the front of the home, steps from the upstairs laundry.'],hold:3.6},
 {p:[27.9,20.35],look:[23,12],hold:0.5}];
const tour={active:false,i:0,hold:0,held:false};
function faceTo(l){return Math.atan2(-(l[0]-P.x),-(l[1]-P.y));}
function startTour(){P.x=TOUR[0].p[0];P.y=TOUR[0].p[1];P.level=0;P.pitch=-0.03;P.yaw=faceTo(TOUR[0].look);P.h=EYE;tour.active=true;tour.i=0;tour.hold=0;tour.held=false;target=null;startFly(null,0.9);}
function showCap(c){$('capDim').textContent=c[1];$('capTitle').textContent=c[0];$('capText').textContent=c[2];$('cap').classList.add('show');}
function hideCap(){$('cap').classList.remove('show');}
function angTo(cur,goal,max){let d=goal-cur;while(d>Math.PI)d-=2*Math.PI;while(d<-Math.PI)d+=2*Math.PI;return cur+Math.max(-max,Math.min(max,d));}
function tourStep(dt){const n=TOUR[tour.i];
  if(tour.hold>0){tour.hold-=dt;if(n.look)P.yaw=angTo(P.yaw,faceTo(n.look),dt*1.5);if(tour.hold<=0){hideCap();tour.i++;tour.held=false;if(tour.i>=TOUR.length)endTour();}return;}
  const dx=n.p[0]-P.x,dy=n.p[1]-P.y,d=Math.hypot(dx,dy),onSt=inStair(P.x,P.y),sp=(onSt?3.2:4.6)*dt;
  if(d<=sp){P.x=n.p[0];P.y=n.p[1];if(n.hold&&!tour.held){tour.hold=n.hold;tour.held=true;if(n.cap)showCap(n.cap);}else{tour.i++;if(tour.i>=TOUR.length)endTour();}}
  else{P.x+=dx/d*sp;P.y+=dy/d*sp;P.yaw=angTo(P.yaw,Math.atan2(-dx,-dy),dt*2.2);}
  P.pitch+=((onSt?0.22:-0.03)-P.pitch)*Math.min(1,dt*3);}
function endTour(){tour.active=false;hideCap();mode='walk';setMode('doll');setDollView('ext');setTimeout(()=>{if(mode==='doll'){$('endcard').classList.remove('hide');$('labels').style.visibility='hidden';}},2800);}

/* ---------------- input ---------------- */
addEventListener('keydown',e=>{const k=e.key.toLowerCase();keys[k]=true;if(mode==='walk'&&!e.repeat&&(k==='f'||k==='pageup'||k==='pagedown'))$('lvlBtn').click();if(k==='h'&&!e.repeat)$('help').classList.toggle('gone');invalidate();});addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;});
const ptrs=new Map();let pinch0=0,r0=0;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,t:performance.now()});
  if(ptrs.size===2){const a=[...ptrs.values()];pinch0=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);r0=orbit.r;}});
canvas.addEventListener('pointermove',e=>{const p=ptrs.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
  if(mode==='doll'){if(ptrs.size===2){const a=[...ptrs.values()];const d=Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y);if(pinch0>0)orbit.r=Math.max(9,Math.min(60,r0*pinch0/d));}
    else{orbit.th-=dx*0.006;orbit.ph=Math.max(0.05,Math.min(1.45,orbit.ph-dy*0.005));}}
  else if(mode==='walk'&&!locked){P.yaw+=dx*0.0052;P.pitch=Math.max(-1.1,Math.min(1.1,P.pitch+dy*0.0042));}invalidate();});
function up(e){const p=ptrs.get(e.pointerId);ptrs.delete(e.pointerId);if(!p)return;if(mode==='walk'&&!locked&&Math.hypot(e.clientX-p.sx,e.clientY-p.sy)<9&&performance.now()-p.t<400)tapMove(e.clientX,e.clientY);}
canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',e=>ptrs.delete(e.pointerId));
canvas.addEventListener('wheel',e=>{if(mode==='doll'){orbit.r=Math.max(9,Math.min(60,orbit.r*(1+Math.sign(e.deltaY)*0.08)));e.preventDefault();invalidate();}},{passive:false});
const ray=new THREE.Raycaster(),ndc=new THREE.Vector2();
function tapMove(cx,cy){ndc.set(cx/innerWidth*2-1,-(cy/innerHeight)*2+1);ray.setFromCamera(ndc,camera);const d=ray.ray.direction,o=ray.ray.origin,fy=floorH(P.x,P.y,P.level);
  const hl=Math.hypot(d.x,d.z)||1;let t=d.y<-0.05?(fy-o.y)/d.y:1e9;
  if(t>9||inStair(P.x,P.y))target={x:P.x+d.x/hl*9,y:P.y+d.z/hl*9};else target={x:px(o.x+d.x*t),y:py(o.z+d.z*t)};$('hint').style.opacity=0;invalidate();}
const HAS_TOUCH=isTouch||(navigator.maxTouchPoints||0)>0||('ontouchstart' in window);
function stick(el,cb){const k=el.querySelector('i');let id=null;
  function set(e){const r=el.getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/(r.width/2),y=(e.clientY-r.top-r.height/2)/(r.height/2);const m=Math.hypot(x,y);if(m>1){x/=m;y/=m;}
    cb(x,y);k.style.transform=`translate(${x*34}px,${y*34}px)`;el.classList.add('on');invalidate();}
  el.addEventListener('pointerdown',e=>{id=e.pointerId;el.setPointerCapture(id);set(e);target=null;$('hint').style.opacity=0;e.stopPropagation();e.preventDefault();});
  el.addEventListener('pointermove',e=>{if(e.pointerId===id)set(e);});
  const end=e=>{if(e.pointerId===id){id=null;cb(0,0);k.style.transform='';el.classList.remove('on');}};el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);}
stick($('joy'),(x,y)=>{joyV={x,y};});
if(HAS_TOUCH)document.body.classList.add('touch');
$('helpBtn').onclick=e=>{e.stopPropagation();$('help').classList.toggle('gone');};
$('helpX').onclick=e=>{e.stopPropagation();$('help').classList.add('gone');};
$('help').addEventListener('pointerdown',e=>e.stopPropagation());
stick($('joyL'),(x,y)=>{lookV={x,y};});
/* desktop: game-style mouse look (pointer lock) */
const lockBtn=$('lockBtn');
if(lockBtn){lockBtn.style.display=HAS_TOUCH?'none':'';lockBtn.onclick=e=>{e.stopPropagation();if(mode!=='walk')setMode('walk');canvas.requestPointerLock&&canvas.requestPointerLock();};}
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===canvas;document.body.classList.toggle('locked',locked);if(lockBtn)lockBtn.textContent=locked?'Esc to free the mouse':'Mouse look';invalidate();});
document.addEventListener('mousemove',e=>{if(!locked||mode!=='walk')return;P.yaw-=e.movementX*0.0024;P.pitch=Math.max(-1.1,Math.min(1.1,P.pitch-e.movementY*0.0022));invalidate();});
/* game controllers: left stick move, right stick look, LB/RB or Y switch floors */
let padBtnPrev=false;
function pads(){try{return navigator.getGamepads?[...navigator.getGamepads()]:[];}catch(e){return [];}}
function pollPad(){const gps=pads();let g=null;for(const q of gps)if(q&&q.connected){g=q;break;}
  if(!g){padMove={x:0,y:0};padLook={x:0,y:0};return false;}
  const dz=v=>Math.abs(v)<0.14?0:(v-Math.sign(v)*0.14)/0.86;
  padMove={x:dz(g.axes[0]||0),y:dz(g.axes[1]||0)};padLook={x:dz(g.axes[2]||0),y:dz(g.axes[3]||0)};
  const b=g.buttons,sw=!!((b[4]&&b[4].pressed)||(b[5]&&b[5].pressed)||(b[3]&&b[3].pressed));
  if(sw&&!padBtnPrev&&mode==='walk')$('lvlBtn').click();padBtnPrev=sw;
  if(b[2]&&b[2].pressed&&mode!=='walk')setMode('walk');
  return !!(padMove.x||padMove.y||padLook.x||padLook.y);}
function tryMove(dx,dy){const l=P.level;if(!blocked(P.x+dx,P.y+dy,l)){P.x+=dx;P.y+=dy;return true;}if(dx&&!blocked(P.x+dx,P.y,l)){P.x+=dx;return true;}if(dy&&!blocked(P.x,P.y+dy,l)){P.y+=dy;return true;}return false;}
function walkStep(dt){const padOn=pollPad();let f=0,s=0;if(keys['w']||keys['arrowup'])f+=1;if(keys['s']||keys['arrowdown'])f-=1;if(keys['a'])s-=1;if(keys['d'])s+=1;
  if(keys['arrowleft']||keys['q'])P.yaw+=dt*1.9;if(keys['arrowright']||keys['e'])P.yaw-=dt*1.9;f-=joyV.y+padMove.y;s+=joyV.x+padMove.x;
  const lx=lookV.x+padLook.x,ly=lookV.y+padLook.y,cv=v=>Math.sign(v)*Math.pow(Math.abs(v),1.6);
  if(lx||ly){P.yaw-=cv(lx)*dt*2.4;P.pitch=Math.max(-1.1,Math.min(1.1,P.pitch-cv(ly)*dt*1.5));}
  const run=keys['shift']?1.7:1;const sp=(inStair(P.x,P.y)?3.4:5)*run*dt;let moving=!!(lx||ly||padOn);
  if(f||s){target=null;const m=Math.max(1,Math.hypot(f,s));f/=m;s/=m;$('help')&&$('help').classList.add('gone');const sn=Math.sin(P.yaw),cs=Math.cos(P.yaw);tryMove((-sn*f+cs*s)*sp,(-cs*f-sn*s)*sp);$('hint').style.opacity=0;moving=true;}
  else if(target){const dx=target.x-P.x,dy=target.y-P.y,d=Math.hypot(dx,dy);if(d<0.3)target=null;else{const st=Math.min(sp,d);if(!tryMove(dx/d*st,dy/d*st))target=null;moving=true;}}
  if(keys['arrowleft']||keys['arrowright']||keys['q']||keys['e'])moving=true;return moving;}

/* ---------------- minimap ---------------- */
const mc=$('mapc'),mg=mc.getContext('2d');const MX=-1.5,MY=-3.5,MS=mc.width/47;
const mapBase=[0,1].map(l=>{const c=document.createElement('canvas');c.width=mc.width;c.height=mc.height;const g=c.getContext('2d');g.fillStyle='rgba(255,255,255,.08)';
  for(const r of PLAN.inside[l])g.fillRect((r[0]-MX)*MS,(r[1]-MY)*MS,(r[2]-r[0])*MS,(r[3]-r[1])*MS);
  g.fillStyle='#f4f1ea';for(const r of WRECT[l])g.fillRect((r[0]-MX)*MS,(r[1]-MY)*MS,Math.max(1.5,(r[2]-r[0])*MS),Math.max(1.5,(r[3]-r[1])*MS));
  g.strokeStyle='rgba(244,241,234,.55)';g.lineWidth=1;for(let i=1;i<ST.n;i+=2){const y=(ST.yb-(ST.yb-ST.yt)*i/ST.n-MY)*MS;g.beginPath();g.moveTo((ST.x0-MX)*MS,y);g.lineTo((ST.x1-MX)*MS,y);g.stroke();}
  return c;});
function drawMap(){mg.clearRect(0,0,mc.width,mc.height);mg.drawImage(mapBase[P.level],0,0);const x=(P.x-MX)*MS,y=(P.y-MY)*MS;
  mg.save();mg.translate(x,y);mg.rotate(-P.yaw);mg.fillStyle='rgba(226,99,42,.4)';mg.beginPath();mg.moveTo(0,0);mg.arc(0,0,34,-Math.PI/2-0.6,-Math.PI/2+0.6);mg.closePath();mg.fill();mg.restore();
  mg.fillStyle='#e2632a';mg.beginPath();mg.arc(x,y,6,0,7);mg.fill();mg.strokeStyle='#fff';mg.lineWidth=2;mg.stroke();
  const lb=P.level?'Upper level':'Main level';if($('mapLbl').textContent!==lb){$('mapLbl').textContent=lb;$('lvlBtn').textContent=P.level?'Go downstairs':'Go upstairs';}}
mc.addEventListener('pointerdown',e=>{const r=mc.getBoundingClientRect();const x=(e.clientX-r.left)/r.width*mc.width/MS+MX,y=(e.clientY-r.top)/r.height*mc.height/MS+MY;
  if(mode==='tour')setMode('walk');if(mode!=='walk')return;let best=null;
  outer:for(let a=0;a<8;a++)for(let k=0;k<16;k++){const xx=x+Math.cos(k/16*6.283)*a*0.5,yy=y+Math.sin(k/16*6.283)*a*0.5;if(roomAt(xx,yy,P.level)&&!inStair(xx,yy)&&!blocked(xx,yy,P.level)){best=[xx,yy];break outer;}if(a===0)break;}
  if(best){P.x=best[0];P.y=best[1];target=null;P.h=EYE+floorH(P.x,P.y,P.level);}invalidate();e.stopPropagation();});
$('lvlBtn').onclick=e=>{e.stopPropagation();if(mode==='tour')setMode('walk');if(mode!=='walk')return;target=null;
  if(P.level===0){P.level=1;P.x=23.25;P.y=12.2;P.yaw=0.5;}else{P.level=0;P.x=25.6;P.y=30.4;P.yaw=Math.atan2(-(36-25.6),-(24-30.4));}fly=null;P.pitch=-0.03;P.h=EYE+floorH(P.x,P.y,P.level);invalidate();};

/* ---------------- UI ---------------- */
$('mWalk').onclick=()=>setMode('walk');$('mDoll').onclick=()=>setMode('doll');$('mTour').onclick=()=>setMode('tour');
for(const b of document.querySelectorAll('#dollSeg button'))b.onclick=()=>{const v=b.dataset.v;setDollView(v==='ext'?'ext':+v);startFly(null,1.0);};
$('tod').addEventListener('input',e=>setTime(e.target.value/100));
$('styleBtn').onclick=()=>applyStyle((styleIdx+1)%STYLES.length);
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();window.__tourTrouble&&window.__tourTrouble('lost');});
window.__tourReady=true;
function begin(m){$('welcome').classList.add('hide');mode='x';if(m==='tour')setMode('tour');else{setMode('walk');startFly(null,1.6);
  $('hint').textContent=HAS_TOUCH?'':'W A S D to walk · drag to look · Shift to run';$('help').classList.remove('gone');$('hint').style.opacity=1;setTimeout(()=>$('hint').style.opacity=0,7000);}}
$('goTour').onclick=()=>begin('tour');$('goWalk').onclick=()=>begin('walk');
$('endWalk').onclick=()=>{$('endcard').classList.add('hide');$('labels').style.visibility='';P.level=0;P.x=25.3;P.y=29.6;P.yaw=0;P.h=EYE;setMode('walk');};
$('endReplay').onclick=()=>{$('endcard').classList.add('hide');$('labels').style.visibility='';setMode('tour');};

/* ---------------- loop ---------------- */
applyStyle(0);setTime(0.3);
P.yaw=0;camera.position.copy(orbitPose().pos);camera.quaternion.copy(orbitPose().quat);
mode='doll';let intro=true;$('map').style.opacity=0;allVisible();renderer.toneMappingExposure=TUNE.extExp;
setLoad('');{const t=$('loadTrack');if(t)t.style.display='none';}$('goTour').disabled=false;$('goWalk').disabled=false;document.body.classList.add('ready');
const v3=new THREE.Vector3();let last=performance.now();let frames=0,fpsT=0,fpsChecked=false;
function targetExposure(){if(mode==='doll'||intro)return (dollView==='ext'||intro)?TUNE.extExp:TUNE.dollExp;
  const r=roomAt(P.x,P.y,P.level);if(!r||r[1]==='Covered Porch')return TUNE.extExp+0.1;
  const [s,l]=volSample(camera.position.x,camera.position.y-0.4,camera.position.z);const e=s*skyLum+l*lampLum;return Math.min(TUNE.expMax,Math.max(TUNE.expMin,TUNE.expK/(e+TUNE.expB)));}
function frame(now){
  const dt=Math.min(0.05,(now-last)/1000);last=now;let active=false;
  if(intro&&!$('welcome').classList.contains('hide')){orbit.th+=dt*0.045;const o=orbitPose();camera.position.copy(o.pos);camera.quaternion.copy(o.quat);active=true;}
  else{if(intro){intro=false;$('map').style.opacity=mode==='doll'?0:1;}
    if(mode==='tour'&&tour.active){tourStep(dt);active=true;}else if(mode==='walk'){if(walkStep(dt))active=true;}
    if(pads().some(g=>g&&g.connected))active=true;
    if(mode!=='doll'){updateLevel();const g=EYE+floorH(P.x,P.y,P.level);if(Math.abs(P.h-g)>0.001){P.h+=(g-P.h)*Math.min(1,dt*(inStair(P.x,P.y)?14:8));active=true;}}
    const goal=mode==='doll'?orbitPose():walkPose();
    if(fly){fly.t+=dt/fly.dur;const k=fly.t>=1?1:fly.t*fly.t*(3-2*fly.t);camera.position.lerpVectors(fly.p0,goal.pos,k);camera.quaternion.slerpQuaternions(fly.q0,goal.quat,k);if(fly.t>=1)fly=null;active=true;}
    else{camera.position.copy(goal.pos);camera.quaternion.copy(goal.quat);}
    if(mode!=='doll'){const r=roomAt(P.x,P.y,P.level);const nm=r?r[1]:'Outside';if($('roomName').textContent!==nm){$('roomName').textContent=nm;$('roomDim').textContent=r&&r[2]?r[2]:'Concept tour';}drawMap();}}
  const showL=mode==='doll'&&!intro&&dollView!=='ext';
  for(let i=0;i<LABELS.length;i++){const l=LABELS[i],s=labelEls[i].style;if(!showL||l[0]!==dollView){if(s.display!=='none')s.display='none';continue;}
    v3.set(wx(l[2]),l[0]*LH+0.3,wz(l[3])).project(camera);if(v3.z>1){s.display='none';}else{s.display='block';s.left=((v3.x+1)/2*innerWidth)+'px';s.top=((1-v3.y)/2*innerHeight)+'px';}}
  const te=targetExposure(),ce=renderer.toneMappingExposure;if(Math.abs(te-ce)>0.004){renderer.toneMappingExposure=ce+(te-ce)*Math.min(1,dt*2.2);active=true;}
  if(bloom)bloom.strength=TUNE.bloom;
  if(active)invalidate();
  if(dirty>0||shadowDirty){if(shadowDirty){renderer.shadowMap.needsUpdate=true;shadowDirty=false;}
    if(composer&&useAO)composer.render(dt);else renderer.render(scene,camera);dirty--;
    if(!fpsChecked&&active&&!intro){frames++;fpsT+=dt;if(fpsT>3){const fps=frames/fpsT;fpsChecked=true;
      if(fps<24){if(DPR>1){DPR=1;resize();}if(bloom)bloom.enabled=false;if(fps<15&&composer){useAO=false;}}}}}
  requestAnimationFrame(frame);}
requestAnimationFrame(frame);

/* ---------------- test hooks ---------------- */
window.__tour={tour,P,TOUR,SOL,WRECT,blocked,roomAt,setMode,setTime,applyStyle,setDollView,orbit,invalidate,TUNE,VU,
  pose(x,y,lx,ly,pitch,level){P.level=level||0;P.x=x;P.y=y;P.yaw=Math.atan2(-(lx-x),-(ly-y));P.pitch=pitch||0;P.h=EYE+floorH(x,y,P.level);fly=null;invalidate();},
  retime(){setTime(curT);},
  validate(){const bad=[];let l=0;for(let i=1;i<TOUR.length;i++){const a=TOUR[i-1].p,b=TOUR[i].p,n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*4);for(let k=0;k<=n;k++){const x=a[0]+(b[0]-a[0])*k/n,y=a[1]+(b[1]-a[1])*k/n;if(inStair(x,y))l=stairH(y)>LH/2?1:0;if(blocked(x,y,l)){bad.push([i,l,+x.toFixed(1),+y.toFixed(1)]);break;}}}return bad;},
  length(){let d=0,h=0;for(let i=1;i<TOUR.length;i++)d+=Math.hypot(TOUR[i].p[0]-TOUR[i-1].p[0],TOUR[i].p[1]-TOUR[i-1].p[1]);TOUR.forEach(t=>h+=(t.hold||0));return [Math.round(d/4.5),Math.round(h)];},
  stats(){renderer.setRenderTarget(null);renderer.render(scene,camera);return {calls:renderer.info.render.calls,tris:renderer.info.render.triangles,geos:renderer.info.memory.geometries,tex:renderer.info.memory.textures,ao:!!composer&&useAO,exp:+renderer.toneMappingExposure.toFixed(2)};}};
window.done=true;
