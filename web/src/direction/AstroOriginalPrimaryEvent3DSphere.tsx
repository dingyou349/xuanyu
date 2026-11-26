import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Button as ShadcnButton } from "@/components/ui/button";
/** Source-equivalent interactive three-dimensional PD event sphere.
 * Geometry from original pdSphereMath.js, real selected natal source points
 * and signed source event arc. Placidus/Topocentric sampled curves are not
 * replaced by great circles, and will show an explicit unavailable status.
 */
import React,{useEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {XQSelect} from "../components/xq-ui/XQSelect";
import {XQToastNotice} from "../components/xq-ui/XQToast";
import * as THREE from "three";
import {OrbitControls} from "three/examples/jsm/controls/OrbitControls.js";
import type {DirectedEventMarker} from "./AstroPrimaryDirectedEventPanel";
import {originalPrimaryPointVisual,originalPrimaryMovingVisual,originalPrimaryBodyGlyph,
 originalPrimaryLiftLuma,originalPrimaryAspectGlyph} from
 "./astroPrimaryPointVisualsOriginal";
import {originalPrimaryFrameScheduler} from "./astroPrimaryFrameScheduler";
import {originalPrimaryGroupVisibility,ORIGINAL_PD_FRAME_DEFAULTS,
 type OriginalPrimaryLayerKey} from "./astroPrimaryLayerVisibilityOriginal";
import {originalPrimaryPickScreen,originalPrimarySourceIdOfBody,
 originalPrimaryFocusStyle,type OriginalPrimaryPickable} from
 "./astroPrimaryOriginalPicking";
import {greatCircle,primaryPositionCircle,originalCircleKind,
 spherical,zenithOf,eastOf,northOf,rotateByArc,originalPromissorSpin,
 originalSignificatorBaseId,
 originalEclipticRing,originalEclipticPoint,originalEclipticZodiacTicks,
 originalEquatorialHourCircles,originalEquatorialDeclinationCircles,
 originalZodiacLabelPositions,originalZodiacGlyphs,
 originalPromissorEq,originalPlayDuration,originalEaseInOutCubic,
 originalPrimaryArcPath,originalAutoResetSpin,originalPrimaryEncounter,
 originalPrimaryPulseLineMix,originalPrimaryPulseEmissive,originalPrimaryScrubFraction,
 originalPrimaryDrawRange,originalPrimaryAnimationEndpoint,
 originalPrimaryEncounterGap,originalPrimaryStarfield,originalPrimaryViewTarget,primaryOuterViewFov,
 originalPrimaryFrameAnnotations,
 ORIGINAL_OUTER_FOV,ORIGINAL_PULSE_MS,ORIGINAL_SCRUB_MS,type Vec3,type PrimaryCircleType,
 type OriginalPrimaryViewMode} from
 "./astroPrimarySphereGeometry";
import {
 sourceTrueMotionEntries,trueMotionPoint,elapsedDaysForArc,
 formatElapsedHM,trueMotionDeltaLon,appendOriginalTrail,
 originalTrailGradient,originalTrailFade,type MotionEntry,type SpeedBody,
 type TrailPoint
} from "./astroPrimaryTrueMotion";
type OriginalFrameKey=OriginalPrimaryLayerKey;
import {houseCusps,cuspSystemOfFrame,eclLonToEq} from "./pdHouseCuspsOriginal";
import {originalPrimaryEventAnnotations} from "./astroPrimaryEventAnnotations";
type Body=SpeedBody&{ra:number;decl:number};
type SphereMarker=Pick<DirectedEventMarker,"id"|"role"|"kind"|"natal">;
type Props={ramc:number;natalRamc:number;latitude:number;obliquity:number;
 eventObliquity?:number;pdFrame?:string;labelTurn?:number;
 arc:number;projection:string;category:string;significatorId:string;
 objects:Body[];markers:SphereMarker[];
 sampled?:Array<Array<{ra:number;decl:number}>>;autoPlayToken?:number;
 sampledSignificatorLatitudeMode?:string;
 circleType?:PrimaryCircleType;
 sourcePoints?:Array<{id:string;kind:string;ra:number;decl:number;raZ?:number;declZ?:number}>;
 onPickSource?:(sourceId:string)=>boolean;staticMode?:boolean;
 controlsInPortal?:boolean;controlsTarget?:HTMLElement|null};
const v=(p:Vec3,r:number)=>new THREE.Vector3(p.x*r,p.y*r,p.z*r);
function hasWebGL(){
 try{
  const c=document.createElement("canvas");
  return Boolean(window.WebGLRenderingContext&&
   (c.getContext("webgl2")||c.getContext("webgl")||
    c.getContext("experimental-webgl")));
 }catch{return false;}
}
export function AstroOriginalPrimaryEvent3DSphere({
 ramc,natalRamc,latitude,obliquity,eventObliquity,pdFrame="alcabitius",labelTurn=0,
 arc,projection,category,significatorId,
 objects,markers,sampled,circleType,autoPlayToken=0,onPickSource,sourcePoints,staticMode=false,
 sampledSignificatorLatitudeMode,controlsInPortal=false,controlsTarget
}:Props){
 // Original frame.eps=true obliquity, frame.epsMean=point geometry.
 const pointEps=eventObliquity??obliquity;
 const root=useRef<HTMLDivElement>(null);
 const [webgl,setWebgl]=useState<boolean|null>(null);
 const [glyphFontReady,setGlyphFontReady]=useState(()=>
  typeof document==="undefined"||!document.fonts?.load||
  document.fonts.check('128px "ywastrochart"'));
 useEffect(()=>{
  if(glyphFontReady)return;
  let active=true;
  document.fonts.load('128px "ywastrochart"').catch(()=>[]).finally(()=>{
   if(active)setGlyphFontReady(true);
  });
  return ()=>{active=false;};
 },[glyphFontReady]);
 const [contextLost,setContextLost]=useState(false);
 const [frameLayers,setFrameLayers]=useState<Record<OriginalFrameKey,boolean>>(()=>{
  const defaults:Record<OriginalFrameKey,boolean>={...ORIGINAL_PD_FRAME_DEFAULTS};
  try{const saved=JSON.parse(localStorage.getItem(
   "horosa.pdsphere.frameLayers")||"null");
   if(saved&&typeof saved==="object"){
    for(const key of Object.keys(defaults) as OriginalFrameKey[])
     if(typeof saved[key]==="boolean")defaults[key]=saved[key];
   }
  }catch{}
  return defaults;
 });
 const changeLayer=(key:OriginalFrameKey,on:boolean)=>{
  const next={...frameLayers,[key]:on};
  setFrameLayers(next);
  try{localStorage.setItem("horosa.pdsphere.frameLayers",
   JSON.stringify(next));}catch{}
  sceneRef.current?.layers(next,showHouses,showStarfield,showPosition);
 };
 const showEcliptic=frameLayers.ecliptic,showGrid=frameLayers.grid;
 const showLabels=frameLayers.labels;
 const [showHouses,setShowHouses]=useState(()=>{
  try{return localStorage.getItem("horosa.pdsphere.showHouses")==="1";}
  catch{return false;}
 });
 const [focusMode,setFocusMode]=useState(()=>{
  try{return localStorage.getItem("horosa.pdsphere.focusMode")!=="all";}
  catch{return true;}
 });
 const [virtualToggles,setVirtualToggles]=useState(()=>{
  const defaults={aspect:true,antiscia:false,term:false};
  try{const stored=JSON.parse(localStorage.getItem(
   "horosa.pdsphere.virtualToggles")||"null");
   if(stored&&typeof stored==="object")for(const key of
    ["aspect","antiscia","term"] as const)
    if(typeof stored[key]==="boolean")defaults[key]=stored[key];
  }catch{}
  return defaults;
 });
 const [pickNotice,setPickNotice]=useState("");
 const pickActionRef=useRef<(id:string)=>void>(()=>{});
 const [showStarfield,setShowStarfield]=useState(()=>{
  try{return localStorage.getItem("horosa.pdsphere.starfield")!=="off";}
  catch{return true;}
 });
 const [viewMode,setViewMode]=useState<OriginalPrimaryViewMode>(()=>{
  try{const saved=localStorage.getItem("horosa.pdsphere.viewMode");
   return saved==="observer"||saved==="center"?saved:"globe";}
  catch{return "globe";}
 });
 const originalHouses=useMemo(()=>houseCusps(cuspSystemOfFrame(pdFrame),
  natalRamc,latitude,pointEps),[pdFrame,natalRamc,latitude,pointEps]);
 const [showPosition,setShowPosition]=useState(true);
 const [showTrueMotion,setShowTrueMotion]=useState(()=>{
  try{return localStorage.getItem("horosa.pdsphere.trueMotion")!=="0";}
  catch{return true;}
 });
 const [playing,setPlaying]=useState(false);
 const [scrubPercent,setScrubPercent]=useState(0);
 const [autoReset,setAutoReset]=useState(()=>{
  try{return localStorage.getItem("horosa.pdsphere.autoResetAfterPlay")==="1";}
  catch{return false;}
 });

 const sceneRef=useRef<{start:()=>void;reset:()=>void;
  seek:(fraction:number)=>void;view:(mode:OriginalPrimaryViewMode)=>void;
  display:(focus:boolean,virtual:typeof virtualToggles)=>void;
  layers:(frame:Record<OriginalFrameKey,boolean>,houses:boolean,
   stars:boolean,position:boolean)=>void}|null>(null);
 const lastAutoPlayTokenRef=useRef(0);
 const significator=markers.find(p=>p.role==="significator");
 const kind=useMemo(()=>significator?
  circleType??originalCircleKind(significator.id,projection):null,
  [significator?.id,projection,circleType]);
 const sampledMissing=kind==="sampled"&&!sampled?.some(s=>s.length>1);
 const promissor=markers.find(p=>p.role==="promittor");
 const pickedBodies=useMemo(()=>sourcePoints?.length?
  sourcePoints.filter(o=>typeof o.id==="string"&&
   Number.isFinite(o.ra)&&Number.isFinite(o.decl)).map(o=>({
    id:o.id,originalId:originalSignificatorBaseId(o.id),
    ra:o.ra,decl:o.decl,kind:o.kind})):objects.filter(o=>
  typeof o.id==="string"&&Number.isFinite(o.ra)&&Number.isFinite(o.decl))
  .map(o=>({id:originalPrimarySourceIdOfBody(o.id),
   originalId:o.id,ra:o.ra,decl:o.decl,kind:"planet"})),
  [objects,sourcePoints]);
 const activatePick=(sourceId:string)=>{
  if(onPickSource){const found=onPickSource(sourceId);
   setPickNotice((found?"已选择真实主限事件：":
    "没有该星点对应的真实应期行，不生成预测：")+sourceId);
  }else if(markers.some(m=>m.id===sourceId)){
   sceneRef.current?.start();setPickNotice("播放当前选中真实事件："+sourceId);
  }else setPickNotice("该原生星点尚无可用事件表，不能合成应期："+sourceId);
 };
 pickActionRef.current=activatePick;
 const motionEntries=useMemo(()=>sourceTrueMotionEntries(objects,
  promissor?{id:promissor.id,kind:promissor.kind,lon:promissor.natal.lon,
   lat:promissor.natal.lat}:undefined,category),
  [objects,promissor,category]);
 const motionDrifts=useMemo(()=>motionEntries
  .map(en=>({...en,dLon:trueMotionDeltaLon(en.mu,arc,1)}))
  .filter(en=>Math.abs(en.dLon)>0.005)
  .sort((a,b)=>Number(b.isProm)-Number(a.isProm)||
   Math.abs(b.dLon)-Math.abs(a.dLon)).slice(0,4),
  [motionEntries,arc]);
 const encounter=useMemo(()=>{
  if(!kind||!significator||!promissor)return null;
  return originalPrimaryEncounter(kind,natalRamc,latitude,pointEps,
   {ra:significator.natal.ra,decl:significator.natal.decl},
   originalPromissorEq(promissor.natal,category),arc,
   significatorId,category,sampled);
 },[kind,significator,promissor,natalRamc,latitude,pointEps,
    arc,significatorId,category,sampled]);
 const eventAnnotations=useMemo(()=>{
  if(!promissor||!significator||!kind)return null;
  const eq=originalPromissorEq(promissor.natal,category);
  return originalPrimaryEventAnnotations({promId:promissor.id,sigId:significator.id,
   category,kind,lon:promissor.natal.lon,lat:promissor.natal.lat,
   ra:eq.ra,decl:eq.decl,labelTurn});
 },[promissor,significator,kind,category,labelTurn]);

 const animationEndpoint=useMemo(()=>promissor?
  originalPrimaryAnimationEndpoint(promissor.natal,arc,
   significatorId,category):null,
  [promissor,arc,significatorId,category]);
 const encounterGap=animationEndpoint?
  originalPrimaryEncounterGap(animationEndpoint,encounter):null;
 // The backend row is genuine: resetting this slider never creates
 // another PD event or rewrites the natal arc.
 useEffect(()=>setScrubPercent(0),[arc,promissor?.id,significatorId]);
 useEffect(()=>{
  const target=root.current;
  if(!target||!glyphFontReady)return;
  if(!hasWebGL()){setWebgl(false);return;}
  let renderer:THREE.WebGLRenderer;
  try{renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});}
  catch{setWebgl(false);return;}
  setWebgl(true);
  const width=target.clientWidth||540,height=target.clientHeight||390;
  const originalRadius=Math.max(60,Math.min(width,height)/2-42);
  renderer.setClearColor(0x000000,1);
  renderer.setSize(width,height);
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  target.appendChild(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(ORIGINAL_OUTER_FOV,width/height,0.01,35);
  camera.position.set(2.4,1.6,2.75);
  const orbit=new OrbitControls(camera,renderer.domElement);
  orbit.enableDamping=true;orbit.minDistance=1.55;orbit.maxDistance=9;
  scene.add(new THREE.AmbientLight(0xffffff,0.9));
  const radius=1.1,all:THREE.Object3D[]=[];
  const spriteBase=new Map<THREE.Sprite,{x:number;y:number}>();
  let activeView=viewMode;
  let viewWidth=width,viewHeight=height;
  // Assigned after the scene is assembled; callbacks keep this stable
  // closure so static toggles do not need a new WebGLRenderer.
  let wake=(frames=2)=>{void frames;};
  let syncSpriteView=()=>{};
  const applyView=(mode:OriginalPrimaryViewMode)=>{
   activeView=mode;
   const target=originalPrimaryViewTarget(mode,natalRamc,latitude,radius);
   orbit.enabled=mode!=="center";
   camera.fov=mode==="center"?target.fov:
    primaryOuterViewFov(target.fov,viewWidth,viewHeight);
   camera.updateProjectionMatrix();
   camera.position.set(target.pos.x,target.pos.y,target.pos.z);
   camera.up.set(target.up.x,target.up.y,target.up.z);
   camera.lookAt(target.look.x,target.look.y,target.look.z);
   if(mode!=="center"){orbit.target.set(0,0,0);orbit.update();}
   syncSpriteView();
   wake(3);
  };
  applyView(viewMode);
  let centerDrag:{x:number;y:number;moved:number}|null=null;
  let suppressCenterClick=false;
  const onCenterDown=(ev:PointerEvent)=>{
   if(activeView==="center")centerDrag={x:ev.clientX,y:ev.clientY,moved:0};
  };
  const onCenterMove=(ev:PointerEvent)=>{
   if(activeView!=="center"||!centerDrag)return;
   const dx=ev.clientX-centerDrag.x,dy=ev.clientY-centerDrag.y;
   centerDrag={x:ev.clientX,y:ev.clientY,
    moved:centerDrag.moved+Math.abs(dx)+Math.abs(dy)};
   const qYaw=new THREE.Quaternion().setFromAxisAngle(camera.up,-dx*.0045);
   const right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
   const qPitch=new THREE.Quaternion().setFromAxisAngle(right,-dy*.0045);
   camera.quaternion.premultiply(qYaw).premultiply(qPitch);
   wake(2);
  };
  const onCenterUp=()=>{
   if(centerDrag&&centerDrag.moved>6)suppressCenterClick=true;
   centerDrag=null;
  };
  const onCenterWheel=(ev:WheelEvent)=>{
   if(activeView!=="center")return;
   ev.preventDefault();
   camera.fov=Math.max(40,Math.min(100,camera.fov+ev.deltaY*.03));
   camera.updateProjectionMatrix();wake(2);
  };
  renderer.domElement.addEventListener("pointerdown",onCenterDown);
  renderer.domElement.addEventListener("pointermove",onCenterMove);
  renderer.domElement.addEventListener("pointerup",onCenterUp);
  renderer.domElement.addEventListener("pointerleave",onCenterUp);
  renderer.domElement.addEventListener("wheel",onCenterWheel,{passive:false});
  const groups={
   ecliptic:new THREE.Group(),eclipticLabels:new THREE.Group(),
   grid:new THREE.Group(),equator:new THREE.Group(),equatorLabels:new THREE.Group(),
   horizon:new THREE.Group(),horizonLabels:new THREE.Group(),
   meridian:new THREE.Group(),meridianLabels:new THREE.Group(),
   primeVertical:new THREE.Group(),primeVerticalLabels:new THREE.Group(),houses:new THREE.Group(),
   houseLabels:new THREE.Group(),starfield:new THREE.Group(),
   position:new THREE.Group()
  };
  Object.values(groups).forEach(g=>scene.add(g));
  let activeGroup:THREE.Group|null=null;
  const withGroup=(group:THREE.Group,create:()=>void)=>{
   const previous=activeGroup;activeGroup=group;
   try{create();}finally{activeGroup=previous;}
  };
  const add=(object:THREE.Object3D)=>{
   (activeGroup??scene).add(object);all.push(object);
   if(object instanceof THREE.Sprite)
    spriteBase.set(object,{x:object.scale.x,y:object.scale.y});
  };
  const setLayerVisibility=(frame:Record<OriginalFrameKey,boolean>,
   houses:boolean,stars:boolean,position:boolean)=>{
   const visible=originalPrimaryGroupVisibility(frame,houses,stars,position);
   for(const key of Object.keys(visible) as Array<keyof typeof visible>)
    groups[key].visible=visible[key];
   wake(3);
  };
  withGroup(groups.starfield,()=>{
   // Windows seeded LCG (260 samples), outside the celestial data sphere.
   // This batched Points material is decorative, not an ephemeris layer.
   const samples=originalPrimaryStarfield();
   const geometry=new THREE.BufferGeometry().setFromPoints(
    samples.map(s=>v(s.position,radius*3.6)));
   const colors=new Float32Array(samples.length*3);
   samples.forEach((star,i)=>{
    const base=new THREE.Color(star.mag<.12?0xffe9bd:0xdfe6f2);
    const k=.35+.65*(1-star.mag);
    colors[i*3]=base.r*k;colors[i*3+1]=base.g*k;
    colors[i*3+2]=base.b*k;
   });
   geometry.setAttribute("color",new THREE.BufferAttribute(colors,3));
   add(new THREE.Points(geometry,new THREE.PointsMaterial({
    size:2.5,sizeAttenuation:false,vertexColors:true,transparent:true,
    opacity:.45,depthWrite:false,blending:THREE.AdditiveBlending})));
  });
   const pulseTargets:Array<
    {mode:"color";material:THREE.LineBasicMaterial|THREE.MeshBasicMaterial;
     original:THREE.Color}|
    {mode:"emissive";material:THREE.MeshStandardMaterial}>=[];
   const line=(points:Vec3[],color:number,opacity:number)=>{
    if(points.length<2)return;
    const geometry=new THREE.BufferGeometry().setFromPoints(
     points.map(p=>v(p,radius)));
    const material=new THREE.LineBasicMaterial({color,transparent:true,opacity});
    add(new THREE.Line(geometry,material));
    return material;
   };
  // Original glyph source uses ywastrochart a-l; fallbacks remain legible.
  // Textures are local canvas glyphs, never request a network font file.
  const label=(p:Vec3,caption:string,color:string,scale=.18,
   font="24px sans-serif",radiusFactor=1.09)=>{
   const canvas=document.createElement("canvas");
   canvas.width=192;canvas.height=64;
   const ctx=canvas.getContext("2d");
   if(!ctx)return;
   ctx.clearRect(0,0,canvas.width,canvas.height);
   ctx.font=font;ctx.textAlign="center";ctx.textBaseline="middle";
   ctx.lineWidth=3;ctx.strokeStyle="#081225";
   ctx.strokeText(caption,96,32);
   ctx.fillStyle=color;ctx.fillText(caption,96,32);
   const texture=new THREE.CanvasTexture(canvas);
   const sprite=new THREE.Sprite(new THREE.SpriteMaterial({
    map:texture,transparent:true,depthTest:false}));
   sprite.position.copy(v(p,radius*radiusFactor));
   sprite.scale.set(scale,scale/3,1);
   add(sprite);
   return sprite;
  };
  // Windows _buildPoints: luminous sky glyph is the point itself. White
  // canvas + original lifted per-body material tint allows highlighting
  // without color-mixing two separate sphere/label objects.
  const pointGlyph=(p:Vec3,txt:string,cssColor:string,size:number,
   astroFont=false,minOriginalSize=0,paintColor?:string)=>{
   const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
   if(!ctx)return null;
   const family=astroFont?"ywastrochart":'-apple-system, "PingFang SC", sans-serif';
   let px=128,pad=Math.ceil(px*.24);ctx.font=`${px}px ${family}`;
   let metrics=ctx.measureText(txt);
   let left=Number.isFinite(metrics.actualBoundingBoxLeft)?metrics.actualBoundingBoxLeft:0;
   let right=Number.isFinite(metrics.actualBoundingBoxRight)?metrics.actualBoundingBoxRight:metrics.width;
   if(Math.ceil(Math.max(metrics.width,left+right))+pad*2>2048){
    px=Math.max(32,Math.floor(px*(2048-pad*2)/Math.max(metrics.width,left+right)));
    pad=Math.ceil(px*.24);ctx.font=`${px}px ${family}`;metrics=ctx.measureText(txt);
    left=Number.isFinite(metrics.actualBoundingBoxLeft)?metrics.actualBoundingBoxLeft:0;
    right=Number.isFinite(metrics.actualBoundingBoxRight)?metrics.actualBoundingBoxRight:metrics.width;
   }
   canvas.width=Math.min(2048,Math.ceil(Math.max(metrics.width,left+right))+pad*2);
   canvas.height=Math.ceil(px*1.3)+pad;
   const ink=paintColor||"#ffffff";
   ctx.font=`${px}px ${family}`;ctx.textBaseline="top";ctx.fillStyle=ink;
   ctx.shadowColor=ink;ctx.shadowBlur=px*.18;
   const x=pad+Math.max(0,left),y=px*.1+pad*.4;
   ctx.fillText(txt,x,y);ctx.shadowBlur=0;ctx.fillText(txt,x,y);ctx.fillText(txt,x,y);
   const texture=new THREE.CanvasTexture(canvas);
   texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=4;
   const mat=new THREE.SpriteMaterial({map:texture,
    color:new THREE.Color(paintColor?"#ffffff":cssColor),transparent:true});
   const sprite=new THREE.Sprite(mat);
   sprite.position.copy(v(p,radius));
   const height=radius*Math.max(size,minOriginalSize/originalRadius);
   sprite.scale.set(height*canvas.width/canvas.height,height,1);
   add(sprite);
   return sprite;
  };
  // Measured canvas text keeps long coordinate and event cards legible
  // instead of squeezing them into a fixed-width label texture.
  const eventLabel=(text:string,color:string,height:number)=>{
   const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
   if(!ctx)return null;
   let px=128,pad=Math.ceil(px*.24);ctx.font=`${px}px sans-serif`;
   let metrics=ctx.measureText(text);
   let left=Number.isFinite(metrics.actualBoundingBoxLeft)?metrics.actualBoundingBoxLeft:0;
   let right=Number.isFinite(metrics.actualBoundingBoxRight)?metrics.actualBoundingBoxRight:metrics.width;
   if(Math.ceil(Math.max(metrics.width,left+right))+pad*2>2048){
    px=Math.max(32,Math.floor(px*(2048-pad*2)/Math.max(metrics.width,left+right)));
    pad=Math.ceil(px*.24);ctx.font=`${px}px sans-serif`;metrics=ctx.measureText(text);
    left=Number.isFinite(metrics.actualBoundingBoxLeft)?metrics.actualBoundingBoxLeft:0;
    right=Number.isFinite(metrics.actualBoundingBoxRight)?metrics.actualBoundingBoxRight:metrics.width;
   }
   canvas.width=Math.min(2048,Math.ceil(Math.max(metrics.width,left+right))+pad*2);
   canvas.height=Math.ceil(px*1.3)+pad;
   ctx.font=`${px}px sans-serif`;ctx.textBaseline="top";ctx.fillStyle=color;
   ctx.shadowColor=color;ctx.shadowBlur=px*.18;
   ctx.fillText(text,pad+Math.max(0,left),px*.1+pad*.4);
   ctx.shadowBlur=0;ctx.fillText(text,pad+Math.max(0,left),px*.1+pad*.4);
   const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
   const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true}));
   sprite.scale.set(height*canvas.width/canvas.height,height,1);add(sprite);
   return sprite;
  };
  // All original frame circles are built once. Switching their groups
  // changes only visibility; it cannot interrupt the current true event
  // playback, reset the observer, or leak a second WebGL context.
  withGroup(groups.ecliptic,()=>{
   line(originalEclipticRing(obliquity),0xd9a94e,.9);
   for(const tick of originalEclipticZodiacTicks(obliquity)){
    const geom=new THREE.BufferGeometry().setFromPoints([
     v(tick,radius*.985),v(tick,radius*1.03)]);
    add(new THREE.Line(geom,new THREE.LineBasicMaterial({
     color:0xd8ab52,transparent:true,opacity:.8})));
   }
  });
  withGroup(groups.eclipticLabels,()=>{
   const equinox=originalEclipticPoint(0,obliquity);
   const vernal=new THREE.Mesh(new THREE.SphereGeometry(radius*.009,10,10),
    new THREE.MeshBasicMaterial({color:0xd9a94e}));
   vernal.position.copy(v(equinox,radius));add(vernal);
   label(originalEclipticPoint(0,obliquity),"春分点","#d9a94e",.26);
   label(originalEclipticPoint(100,obliquity),"黄道","#e7bd75",.22);
   const zodiacGlyphs=originalZodiacGlyphs(labelTurn);
   originalZodiacLabelPositions(obliquity).forEach((point,i)=>{
    label(point,zodiacGlyphs[i],"#d8ab52",.22,
     '32px "ywastrochart", sans-serif');
   });
  });
  withGroup(groups.grid,()=>{
   for(const meridian of originalEquatorialHourCircles())
    line(meridian,0x24405e,.16);
   for(const parallel of originalEquatorialDeclinationCircles())
    line(parallel,0x24405e,.16);
  });
  // House cusps remain fixed to natal RAMC and mean obliquity.
  originalHouses.cusps.forEach((lon,i)=>{
   if(lon===null||!Number.isFinite(lon))return;
   const eq=eclLonToEq(lon,pointEps);
   const point=spherical(eq.ra,eq.decl);
   const axis=[0,3,6,9].includes(i);
   withGroup(groups.houses,()=>{
    const geom=new THREE.BufferGeometry().setFromPoints([
     v(point,radius*.965),v(point,radius*(axis?1.05:1.03))]);
    add(new THREE.Line(geom,new THREE.LineBasicMaterial({
     color:0xb98cff,transparent:true,opacity:axis?.95:.72})));
   });
   withGroup(groups.houseLabels,()=>{
    label(point,String(i+1),"#c9a8ff",axis?.18:.15);
   });
  });
  withGroup(groups.equator,()=>
   line(greatCircle(spherical(0,0),spherical(90,0)),0x3f6f9e,.9));
  const zen=zenithOf(natalRamc,latitude),east=eastOf(natalRamc);
  const north=northOf(natalRamc,latitude);
  if(north)withGroup(groups.horizon,()=>
   line(greatCircle(north,east),0x59a86c,.95));
  withGroup(groups.meridian,()=>
   line(greatCircle(zen,spherical(0,90)),0xa06bc4,.8));
  withGroup(groups.primeVertical,()=>
   line(greatCircle(zen,east),0x3e9d94,.8));
  const beacons:THREE.Sprite[]=[];
  for(const annotation of originalPrimaryFrameAnnotations(natalRamc,latitude)){
   const group=groups[`${annotation.layer}Labels`];
   withGroup(group,()=>{
    if(annotation.mark){
     const marker=new THREE.Mesh(new THREE.SphereGeometry(radius*.008,10,10),
      new THREE.MeshBasicMaterial({color:0xd7e3f4}));
     marker.position.copy(v(annotation.point,radius));add(marker);
    }
    const sprite=label(annotation.point,annotation.text,annotation.color,
     annotation.beacon?.34:annotation.mark?.30:.27,"24px sans-serif",
     annotation.beacon?1.14:annotation.mark?1.07:1.05);
    if(sprite&&annotation.beacon){
     sprite.position.y+=radius*.03;
     sprite.material.opacity=.45;beacons.push(sprite);
    }
   });
  }
  if(kind&&significator)withGroup(groups.position,()=>{
   const s=significator.natal;
   const color=arc<0?0x00e0e0:0xffd700;
   for(const segment of primaryPositionCircle(kind,natalRamc,
      latitude,pointEps,{ra:s.ra,decl:s.decl},sampled)){
    try{
     let curve:THREE.Curve<THREE.Vector3>;
     let segments:number,closed:boolean;
     if(kind==="sampled"){
      const points=segment.map(p=>v(p,radius));
      curve=new THREE.CatmullRomCurve3(points,false,"catmullrom",0);
      segments=Math.max(32,points.length*2);closed=false;
     }else{
      // Great-circle samples start at u and reach w at one quarter-turn.
      const u=v(segment[0],radius),w=v(segment[32],radius);
      curve=new class extends THREE.Curve<THREE.Vector3>{
       constructor(){super();}
       getPoint(t:number,target=new THREE.Vector3()){
        const angle=2*Math.PI*t;
        return target.copy(u).multiplyScalar(Math.cos(angle)).addScaledVector(w,Math.sin(angle));
       }
      }();
      segments=220;closed=true;
     }
     const tubeRadius=radius*Math.max(.42/originalRadius,.0028);
     const geometry=new THREE.TubeGeometry(curve,segments,tubeRadius,8,closed);
     const material=new THREE.MeshStandardMaterial({color:0x000000,
      emissive:new THREE.Color(color),emissiveIntensity:1,transparent:true,opacity:.92});
     add(new THREE.Mesh(geometry,material));
     pulseTargets.push({mode:"emissive",material});
    }catch{
     const material=line(segment,color,.95);
     if(material)pulseTargets.push({mode:"color",material,original:material.color.clone()});
    }
   }
  });
  setLayerVisibility(frameLayers,showHouses,showStarfield,showPosition);
  // The original focus/all display is driven by the selected real row.
  // Prefer the Rust Swiss source-point roster from genuine computed row IDs.
  // When absent only source natal bodies/selected events are available.
  const pickables:OriginalPrimaryPickable[]=[];
  const pickableById=new Map<string,OriginalPrimaryPickable>();
  type DotEntry={dot:THREE.Sprite|THREE.Mesh<THREE.SphereGeometry,THREE.MeshBasicMaterial>;
   role:"promissor"|"significator"|"ambient";
   kind:string;isVirtual:boolean;baseX:number;baseY:number;};
  const pointEntries=new Map<string,DotEntry>();
  const promId=markers.find(m=>m.role==="promittor")?.id||"";
  const sigId=markers.find(m=>m.role==="significator")?.id||"";
  const prom=markers.find(m=>m.role==="promittor");
  const virtualBody=prom&&["aspect","antiscia","term"].includes(prom.kind)?
   sourcePoints?.find(p=>!["aspect","antiscia","term"].includes(p.kind)&&
    originalSignificatorBaseId(p.id)===originalSignificatorBaseId(prom.id)&&
    Number.isFinite(p.ra)&&Number.isFinite(p.decl)):undefined;
  const register=(id:string,kind:string,ra:number,decl:number)=>{
   if(pointEntries.has(id)||!Number.isFinite(ra)||!Number.isFinite(decl))return;
   const role=id===sigId?"significator":id===promId?
    "promissor":"ambient";
   const point=spherical(ra,decl),spec=originalPrimaryPointVisual(id,kind);
   const color=role==="significator"?(arc<0?"#00e0e0":"#ffd700"):
    spec.isVirtual?spec.color:originalPrimaryLiftLuma(spec.color);
   let dot:DotEntry["dot"]|null;
   if(spec.isVirtual&&kind!=="aspect"){
    // The old persisted antiscia/term switches can still enable these:
    // Windows renders a small sphere, not a luminous text billboard.
    dot=new THREE.Mesh(new THREE.SphereGeometry(
     radius*Math.max(.9/originalRadius,.008),10,10),
     new THREE.MeshBasicMaterial({color,transparent:true,opacity:.22}));
    dot.position.copy(v(point,radius));add(dot);
   }else{
    dot=pointGlyph(point,spec.text,color,spec.size,spec.astroFont,
     kind==="aspect"?5.5:kind==="star"?6.5:8);
   }
   if(!dot)return;
   pointEntries.set(id,{dot,role,kind,isVirtual:spec.isVirtual,
    baseX:dot.scale.x,baseY:dot.scale.y});
   if(!spec.isVirtual){const pickable={id,position:point,visible:true};
    pickables.push(pickable);pickableById.set(id,pickable);}
  };
  for(const obj of pickedBodies)register(obj.id,obj.kind,obj.ra,obj.decl);
  // Every selected real significator is guaranteed by the strict backend,
  // even when optional source-point roster was missing / intentionally empty.
  for(const m of markers)if(m.role==="significator")
   register(m.id,m.kind,m.natal.ra,m.natal.decl);
  let hovered:string|null=null;
  let currentFocus=focusMode,currentVirtual=virtualToggles;
  const display=(focus:boolean,vt:typeof virtualToggles)=>{
   pointEntries.forEach((entry,id)=>{
    const sty=staticMode?
     {visible:true,opacity:entry.isVirtual?.34:.82,scale:1}:
     originalPrimaryFocusStyle(entry.role,focus);
    const virtualKey=entry.kind as keyof typeof vt;
    const virtualEnabled=!entry.isVirtual||
     entry.role==="significator"||!!vt[virtualKey];
    // The moving virtual point owns a moving copy of its real body.
    // Keep the original hidden even in all mode, unless it is also the
    // selected significator, which the source highlights first.
    const hiddenBody=!staticMode&&id===virtualBody?.id&&id!==sigId;
    entry.dot.visible=sty.visible&&virtualEnabled&&!hiddenBody;
    entry.dot.material.opacity=entry.isVirtual&&entry.role==="ambient"?
     .22:sty.opacity;
    const scale=sty.scale*(id===hovered&&entry.dot.visible?1.35:1);
    if(entry.dot instanceof THREE.Sprite){
     const viewScale=activeView==="center"?1.35:1;
     entry.dot.scale.set(entry.baseX*scale*viewScale,entry.baseY*scale*viewScale,1);
    }else entry.dot.scale.setScalar(scale);
    const pickable=pickableById.get(id);
    if(pickable)pickable.visible=entry.dot.visible;
   });
   wake(2);
  };
  display(focusMode,virtualToggles);
  // Windows original: Z uses promissor's zero-latitude equatorial ray,
  // M uses the true physical latitude. Significator always remains true.
  const promEq=prom?originalPromissorEq(prom.natal,category):null;
  const motionPath=promEq?originalPrimaryArcPath(
   promEq,arc,significatorId,category):[];
  // The moving promissor is a single original direction-tinted glyph,
  // not a point mesh plus a separate caption (they could visually diverge).
  const movingVisual=prom?originalPrimaryMovingVisual(prom.id,prom.kind):null;
  const moving=promEq&&movingVisual?pointGlyph(
   spherical(promEq.ra,promEq.decl),movingVisual.text,arc<0?"#00e0e0":"#ffd700",
   movingVisual.size,movingVisual.astroFont,movingVisual.minSize,
   prom&&["antiscia","term"].includes(prom.kind)?(arc<0?"#00e0e0":"#ffd700"):undefined):null;
  const cards=eventAnnotations;
  const cardColor=arc<0?"#00e0e0":"#ffd700";
  // A virtual promissor carries its real body's glyph and the aspect chord
  // in the same rotating frame, using the same Z/M coordinates as the event.
  let virtualPromSide:THREE.Group|null=null;
  if(prom&&promEq&&virtualBody){
    const bodyEq=originalPromissorEq(virtualBody,category);
    const a=v(spherical(bodyEq.ra,bodyEq.decl),radius);
    const b=v(spherical(promEq.ra,promEq.decl),radius);
    virtualPromSide=new THREE.Group();add(virtualPromSide);
    withGroup(virtualPromSide,()=>{
     const bodyGlyph=originalPrimaryBodyGlyph(virtualBody.id);
     const bodySprite=pointGlyph(spherical(bodyEq.ra,bodyEq.decl),
      bodyGlyph.text,cardColor,.05,bodyGlyph.astroFont,7);
     bodySprite?.position.copy(a);
     if(a.distanceTo(b)>radius*.004){
      const geometry=new THREE.BufferGeometry().setFromPoints([a,b]);
      add(new THREE.Line(geometry,new THREE.LineBasicMaterial({
       color:arc<0?0x00e0e0:0xffd700,transparent:true,opacity:.55})));
      const aspect=originalPrimaryAspectGlyph(prom.id);
      if(aspect){
       const midpoint=pointGlyph(spherical(0,0),aspect,cardColor,.048,true,6.5);
       midpoint?.position.copy(a.clone().add(b).multiplyScalar(.5));
      }
     }
    });
  }
  const promCard=cards?eventLabel(cards.prom,cardColor,radius*.05):null;
  const coordinateCard=cards?eventLabel(cards.coordinates,cardColor,radius*.036):null;
  if(promEq){
   promCard?.position.copy(v(spherical(promEq.ra,Math.min(84,promEq.decl+10)),radius*1.1));
   coordinateCard?.position.copy(v(spherical(promEq.ra,Math.min(80,promEq.decl+16)),radius*1.1));
  }
  if(cards&&significator){
   const sigCard=eventLabel(cards.sig,cardColor,radius*.05);
   sigCard?.position.copy(v(spherical(significator.natal.ra,
    Math.max(-84,significator.natal.decl-10)),radius*1.1));
   if(encounter){
    const target=v(encounter.point,1).add(v(spherical(significator.natal.ra,
     significator.natal.decl),1));
    if(target.lengthSq()>1e-12){
     const hitCard=eventLabel(cards.encounter,cardColor,radius*.048);
     hitCard?.position.copy(target.normalize().multiplyScalar(radius*1.08));
    }
   }
  }
  const pick= (ev:MouseEvent|PointerEvent)=>{
   const rect=renderer.domElement.getBoundingClientRect();
   const cw=rect.width||width,ch=rect.height||height;
   if(cw<=0||ch<=0)return null;
   return originalPrimaryPickScreen(pickables,{x:camera.position.x/(radius*1.045),
    y:camera.position.y/(radius*1.045),
    z:camera.position.z/(radius*1.045)},(point)=>{
    const q=v(point,radius*1.045).project(camera);
    return {x:q.x,y:q.y,z:q.z};
   },ev.clientX-rect.left,ev.clientY-rect.top,cw,ch,activeView==="center");
  };
  const onPickMove=(ev:PointerEvent)=>{
   if(centerDrag)return;
   const next=pick(ev);
   if(next===hovered)return;
   hovered=next;
   display(currentFocus,currentVirtual);
   renderer.domElement.style.cursor=next?"pointer":"";
   wake(2);
  };
  const onPickClick=(ev:MouseEvent)=>{
   if(suppressCenterClick){suppressCenterClick=false;return;}
   const picked=pick(ev);
   if(picked)pickActionRef.current(picked);
  };
  renderer.domElement.addEventListener("pointermove",onPickMove);
  renderer.domElement.addEventListener("click",onPickClick);
  let progress:THREE.Line|null=null;
  if(motionPath.length&&Math.abs(arc)>1e-9){
   // Match the source path just above the celestial sphere (R * 1.004).
   const coords=motionPath.map(p=>v(p,radius*1.004));
   const guide=new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(coords),
    new THREE.LineDashedMaterial({color:arc<0?0x00e0e0:0xffd700,
     transparent:true,opacity:.5,dashSize:radius*.035,gapSize:radius*.025})
   );
   guide.computeLineDistances();add(guide);
   const endpoint=coords[coords.length-1];
   const tangent=endpoint.clone().sub(coords[coords.length-2]).normalize();
   const arrow=new THREE.Mesh(new THREE.ConeGeometry(
    radius*Math.max(1.4/originalRadius,.014),
    radius*Math.max(3.2/originalRadius,.032),10),
    new THREE.MeshBasicMaterial({color:arc<0?0x00e0e0:0xffd700,
     transparent:true,opacity:.85}));
   arrow.position.copy(endpoint);
   arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),tangent);
   add(arrow);
   const traced=new THREE.BufferGeometry().setFromPoints(coords);
   traced.setDrawRange(0,0);
   progress=new THREE.Line(traced,new THREE.LineBasicMaterial({
    color:arc<0?0x00e0e0:0xffd700,transparent:true,opacity:.95}));
   add(progress);
  }
  if(encounter&&significator){
   const center=v(encounter.point,radius);
   // Windows marks a mundane encounter with a camera-facing luminous ring;
   // the center point remains separate and pulses for either direction type.
   if(category==="M"){
    const canvas=document.createElement("canvas");
    canvas.width=128;canvas.height=128;
    const ctx=canvas.getContext("2d");
    if(ctx){
     ctx.strokeStyle=cardColor;ctx.lineWidth=128*.14;
     ctx.shadowColor=cardColor;ctx.shadowBlur=128*.09;
     ctx.beginPath();ctx.arc(64,64,128*(.5-.14)-2,0,Math.PI*2);ctx.stroke();
     const texture=new THREE.CanvasTexture(canvas);
     texture.colorSpace=THREE.SRGBColorSpace;
     const ring=new THREE.Sprite(new THREE.SpriteMaterial({
      map:texture,transparent:true,depthWrite:false}));
     const size=radius*Math.max(9/originalRadius,.065);
     ring.position.copy(center);ring.scale.set(size,size,1);add(ring);
    }
   }
   const core=new THREE.Mesh(new THREE.SphereGeometry(
    radius*Math.max(1.1/originalRadius,.01),10,10),
    new THREE.MeshBasicMaterial({color:arc<0?0x00e0e0:0xffd700}));
   core.position.copy(center);
   add(core);
   const coreMat=core.material as THREE.MeshBasicMaterial;
   pulseTargets.push({mode:"color",material:coreMat,original:coreMat.color.clone()});
   if(category!=="M"){
    const star=v(spherical(significator.natal.ra,
     significator.natal.decl),radius);
    if(center.distanceTo(star)>radius*.01){
     const join=new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([center,star]),
      new THREE.LineDashedMaterial({color:arc<0?0x00e0e0:0xffd700,
       transparent:true,opacity:.75,dashSize:radius*.03,gapSize:radius*.02}));
     join.computeLineDistances();add(join);
    }
   }
  }
  // C1 true positions: do not mutate the source PD arc or natal bodies.
  const trueModels:{entry:MotionEntry;mesh:THREE.Sprite;
   driftLine?:THREE.Line;frozen?:THREE.Vector3}[]=[];
  if(showTrueMotion){
   for(const entry of motionEntries){
    const visual=originalPrimaryPointVisual(entry.id,
     entry.isProm&&prom?.kind==="aspect"?"aspect":"planet");
    const mesh=pointGlyph(spherical(0,0),visual.text,"#dbe7f5",
     entry.isProm?.054:.05,visual.astroFont,entry.isProm?7.5:7);
    if(!mesh)continue;
    // The source marks true-position billboards as point entries but does
    // not include them in the per-point center-view scaling map.
    mesh.userData.keepTrueMotionSize=true;
    mesh.material.opacity=entry.isProm?.95:.9;
    mesh.visible=false;
    let driftLine:THREE.Line|undefined,frozen:THREE.Vector3|undefined;
    if(entry.isProm&&promEq){
     frozen=v(spherical(promEq.ra,promEq.decl),radius);
     driftLine=new THREE.Line(new THREE.BufferGeometry().setFromPoints(
      [frozen,frozen]),new THREE.LineBasicMaterial({
       color:arc<0?0x00e0e0:0xffd700,transparent:true,opacity:.8}));
     driftLine.visible=false;add(driftLine);
    }
    trueModels.push({entry,mesh,driftLine,frozen});
   }
  }
  const applyTrueMotion=(fraction:number)=>{
   const show=showTrueMotion&&fraction>1e-4;
   for(const en of trueModels){
    en.mesh.visible=show;
    if(!show){if(en.driftLine)en.driftLine.visible=false;continue;}
    const eq=trueMotionPoint(en.entry.lon,en.entry.lat,obliquity,
     en.entry.mu,arc,fraction);
    const location=v(spherical(eq.ra,eq.decl),radius);
    en.mesh.position.copy(location);
    if(en.driftLine&&en.frozen){
     const arr=en.driftLine.geometry.attributes.position as
      THREE.BufferAttribute;
     arr.setXYZ(0,en.frozen.x,en.frozen.y,en.frozen.z);
     arr.setXYZ(1,location.x,location.y,location.z);
     arr.needsUpdate=true;en.driftLine.visible=true;
    }
   }
  };
  // WP-4: ≤420 observational-frame points; old tail dim, new head bright.
  let trailPts:TrailPoint[]=[];
  const trailMaterial=new THREE.LineBasicMaterial({
   vertexColors:true,transparent:true,opacity:.9,
   blending:THREE.AdditiveBlending,depthWrite:false});
  const trailLine=new THREE.Line(new THREE.BufferGeometry(),trailMaterial);
  trailLine.visible=false;add(trailLine);
  let fadeId=0;
  const clearTrail=()=>{
   if(fadeId){cancelAnimationFrame(fadeId);fadeId=0;}
   trailPts=[];trailLine.visible=false;trailMaterial.opacity=.9;
  };
  const appendTrail=()=>{
   if(!moving)return;
   const pos=moving.position;
   trailPts=appendOriginalTrail(trailPts,{
    x:pos.x,y:pos.y,z:pos.z});
   if(trailPts.length<2)return;
   const color=new THREE.Color(arc<0?0x00e0e0:0xffd700);
   const points=trailPts.map(q=>new THREE.Vector3(q.x,q.y,q.z));
   const intensities=originalTrailGradient(points.length);
   const colors=new Float32Array(points.length*3);
   intensities.forEach((k,i)=>{
    colors[i*3]=color.r*k;colors[i*3+1]=color.g*k;
    colors[i*3+2]=color.b*k;
   });
   const newGeom=new THREE.BufferGeometry().setFromPoints(points);
   newGeom.setAttribute("color",new THREE.BufferAttribute(colors,3));
   trailLine.geometry.dispose();trailLine.geometry=newGeom;
   trailLine.visible=true;
  };
  const fadeTrail=(startAt:number)=>{
   const fade=(now:number)=>{
    if(stop)return;
    trailMaterial.opacity=originalTrailFade(now-startAt);
    if(now-startAt<900)fadeId=requestAnimationFrame(fade);
    else{fadeId=0;trailLine.visible=false;}
   wake(1);
   };
   fadeId=requestAnimationFrame(fade);
  };
   let playId=0,pulseId=0,stop=false;
   let currentFraction=0;
   // Original idles without RAF. The scheduler coalesces wake requests and
   // explicitly cancels/resumes on WebGL context loss and cleanup.
   const scheduler=originalPrimaryFrameScheduler(
    cb=>requestAnimationFrame(cb),id=>cancelAnimationFrame(id),()=>{
     if(activeView!=="center")orbit.update();
     renderer.render(scene,camera);
    });
   wake=scheduler.wake;
   const onOrbitChange=()=>wake(3);
   const onOrbitStart=()=>wake(3);
   orbit.addEventListener("change",onOrbitChange);
   orbit.addEventListener("start",onOrbitStart);
   const onContextLost=(ev:Event)=>{
    ev.preventDefault();scheduler.pause();
    setContextLost(true);setWebgl(false);
   };
   const onContextRestored=()=>{
    setContextLost(false);setWebgl(true);scheduler.resume();
   };
   renderer.domElement.addEventListener("webglcontextlost",onContextLost);
   renderer.domElement.addEventListener("webglcontextrestored",onContextRestored);
   const restorePulse=()=>{
    for(const p of pulseTargets){
     if(p.mode==="emissive")p.material.emissiveIntensity=1;
     else p.material.color.copy(p.original);
    }
   };
   const cancelPulse=()=>{
    if(pulseId){cancelAnimationFrame(pulseId);pulseId=0;}
    restorePulse();
   };
   // Original PDSphereEngine._pulseSelection: 1100ms, sin²(2πt),
   // twice-brightening tubes and color-only fallback lines/core.
   const pulseSelection=(at:number)=>{
    cancelPulse();
    if(pulseTargets.length===0)return;
    const pulse=(now:number)=>{
     if(stop)return;
     const dt=Math.max(0,now-at);
     for(const p of pulseTargets){
      if(p.mode==="emissive")p.material.emissiveIntensity=originalPrimaryPulseEmissive(dt);
      else p.material.color.copy(p.original).lerp(new THREE.Color(0xffffff),originalPrimaryPulseLineMix(dt));
     }
     wake(1);
     if(dt<ORIGINAL_PULSE_MS)pulseId=requestAnimationFrame(pulse);
     else{pulseId=0;restorePulse();}
    };
    pulseId=requestAnimationFrame(pulse);
   };
   const applyFraction=(fraction:number)=>{
    currentFraction=Math.max(0,Math.min(1,fraction));
    if(moving&&promEq){
     const spin=originalPromissorSpin(arc,significatorId,category);
     const at=rotateByArc(promEq,currentFraction*spin);
     if(virtualPromSide)virtualPromSide.rotation.y=currentFraction*spin*Math.PI/180;
     moving.position.copy(v(spherical(at.ra,at.decl),radius));
     promCard?.position.copy(v(spherical(at.ra,Math.min(84,at.decl+10)),radius*1.1));
     coordinateCard?.position.copy(v(spherical(at.ra,Math.min(80,at.decl+16)),radius*1.1));
    }
    applyTrueMotion(currentFraction);
    if(progress)progress.geometry.setDrawRange(0,
     currentFraction<1e-9?0:originalPrimaryDrawRange(currentFraction));
    setScrubPercent(Math.round(currentFraction*100));
    wake(1);
   };
   const stopPlay=()=>{
    if(playId){cancelAnimationFrame(playId);playId=0;}
    for(const beacon of beacons)beacon.material.opacity=.45;
    cancelPulse();clearTrail();setPlaying(false);
   };
   const play=()=>{
    if(stop||!moving||!promEq||playId)return;
    stopPlay();
    applyFraction(0);
    const t0=performance.now();
    for(const beacon of beacons)beacon.material.opacity=1;
    setPlaying(true);
    const step=(now:number)=>{
     if(stop)return;
     const elapsed=Math.max(0,now-t0);
     const fraction=originalEaseInOutCubic(
      elapsed/originalPlayDuration(arc));
     applyFraction(fraction);
     appendTrail();
     if(fraction<1)playId=requestAnimationFrame(step);
     else{
      playId=0;
      for(const beacon of beacons)beacon.material.opacity=.45;
      fadeTrail(now);
      pulseSelection(now);
      let autoReset=false;
      try{autoReset=localStorage.getItem(
       "horosa.pdsphere.autoResetAfterPlay")==="1";}catch{}
      if(!autoReset){setPlaying(false);return;}
      const endAt=now;
      const back=(atMs:number)=>{
       if(stop)return;
       const rest=originalAutoResetSpin(1,atMs-endAt);
       applyFraction(rest);
       if(atMs<endAt+1500)playId=requestAnimationFrame(back);
       else{playId=0;applyFraction(0);setPlaying(false);}
      };
      playId=requestAnimationFrame(back);
     }
    };
    playId=requestAnimationFrame(step);
   };
   // The slider is a location WITHIN the currently selected genuine row.
   // Unlike 'play', original rotateToRow uses 600ms without trail or pulse.
   const seek=(to:number)=>{
    if(stop||!moving||!promEq)return;
    const from=currentFraction;
    stopPlay();
    const targetFraction=Math.max(0,Math.min(1,to));
    const t0=performance.now();
    setPlaying(true);
    const step=(now:number)=>{
     if(stop)return;
     const elapsed=Math.max(0,now-t0);
     applyFraction(originalPrimaryScrubFraction(
      from,targetFraction,elapsed));
     if(elapsed<ORIGINAL_SCRUB_MS)playId=requestAnimationFrame(step);
     else{playId=0;applyFraction(targetFraction);setPlaying(false);}
    };
    playId=requestAnimationFrame(step);
   };
   const reset=()=>{
    stopPlay();
    applyFraction(0);
    applyView(activeView);
   };
   // Windows enlarges every billboard in the center view. Preserve each
   // original aspect ratio and reapply focus/hover scaling for point glyphs.
   syncSpriteView=()=>{
    const k=activeView==="center"?1.35:1;
    for(const [sprite,base] of spriteBase)
     sprite.scale.set(base.x*(sprite.userData.keepTrueMotionSize?1:k),
      base.y*(sprite.userData.keepTrueMotionSize?1:k),1);
    display(currentFocus,currentVirtual);
   };
   syncSpriteView();
   sceneRef.current={start:play,reset,seek,view:applyView,
    layers:setLayerVisibility,
    display:(focus,virtual)=>{
     currentFocus=focus;currentVirtual=virtual;
     display(focus,virtual);
    }};
   wake(3);
   // Genuine chapter selection starts playback when native scene is ready.
   // Dragging the age timeline only selects; it does not auto-play.
   if(autoPlayToken===0)lastAutoPlayTokenRef.current=0;
   else if(autoPlayToken!==lastAutoPlayTokenRef.current){
    lastAutoPlayTokenRef.current=autoPlayToken;
    sceneRef.current.start();
   }
  const resize=typeof ResizeObserver==="undefined"?null:new ResizeObserver(entries=>{
   const newWidth=entries[0]?.contentRect.width||width;
   const newHeight=entries[0]?.contentRect.height||height;
   if(newWidth<10||newHeight<10)return;
   viewWidth=newWidth;viewHeight=newHeight;
   renderer.setSize(newWidth,newHeight);
   camera.aspect=newWidth/newHeight;
   if(activeView!=="center")camera.fov=primaryOuterViewFov(ORIGINAL_OUTER_FOV,newWidth,newHeight);
   camera.updateProjectionMatrix();
   wake(3);
  });
  resize?.observe(target);
  return()=>{stop=true;scheduler.dispose();
   if(playId)cancelAnimationFrame(playId);
   if(fadeId)cancelAnimationFrame(fadeId);
   if(pulseId)cancelAnimationFrame(pulseId);
   restorePulse();resize?.disconnect();
   renderer.domElement.removeEventListener("pointermove",onPickMove);
   renderer.domElement.removeEventListener("click",onPickClick);
   renderer.domElement.style.cursor="";
   renderer.domElement.removeEventListener("pointerdown",onCenterDown);
   renderer.domElement.removeEventListener("pointermove",onCenterMove);
   renderer.domElement.removeEventListener("pointerup",onCenterUp);
   renderer.domElement.removeEventListener("pointerleave",onCenterUp);
   renderer.domElement.removeEventListener("wheel",onCenterWheel);
   orbit.removeEventListener("change",onOrbitChange);
   orbit.removeEventListener("start",onOrbitStart);
   renderer.domElement.removeEventListener("webglcontextlost",onContextLost);
   renderer.domElement.removeEventListener("webglcontextrestored",onContextRestored);
   orbit.dispose();sceneRef.current=null;
   for(const obj of all){
    if(obj instanceof THREE.Sprite){
     const mat=obj.material;
     mat.map?.dispose();mat.dispose();
    }else if(obj instanceof THREE.Line || obj instanceof THREE.Mesh ||
     obj instanceof THREE.Points){
     obj.geometry.dispose();
     const mat=obj.material;
     (Array.isArray(mat)?mat:[mat]).forEach(m=>m.dispose());
    }
   }
   renderer.dispose();renderer.forceContextLoss();
   if(target.contains(renderer.domElement))target.removeChild(renderer.domElement);
  };
  },[ramc,natalRamc,latitude,obliquity,pointEps,labelTurn,
     arc,projection,category,significatorId,
     objects,markers,sampled,motionEntries,showTrueMotion,
     originalHouses,pickedBodies,
     kind,significator,encounter,eventAnnotations,staticMode,glyphFontReady,
     autoPlayToken]);
 const controls=<div role="group" aria-label="主限三维控制" className="primary-sky-controls">
   <div className="primary-sky-select primary-sky-view-select"><span>观察视角</span>
    <XQSelect<OriginalPrimaryViewMode> ariaLabel="主限三维观察视角" value={viewMode}
     onChange={mode=>{
      setViewMode(mode);
      try{localStorage.setItem("horosa.pdsphere.viewMode",mode);}catch{}
      sceneRef.current?.view(mode);
     }} options={[
      {value:"globe",label:"天球仪外视"},
      {value:"observer",label:"观测者面南"},
      {value:"center",label:"球心环视"}
     ]}/>
   </div>
   <label><Checkbox aria-label="主限三维聚焦模式"
    checked={focusMode} onCheckedChange={checked =>{
     const yes=checked;setFocusMode(yes);
     sceneRef.current?.display(yes,virtualToggles);
     try{localStorage.setItem("horosa.pdsphere.focusMode",
      yes?"focus":"all");}catch{}
    }}/>{focusMode?"聚焦":"全显"}</label>
   <label><Checkbox aria-label="主限三维相位点显隐"
    checked={virtualToggles.aspect} onCheckedChange={checked =>{
     const next={...virtualToggles,aspect:checked};
     setVirtualToggles(next);
     sceneRef.current?.display(focusMode,next);
     try{localStorage.setItem("horosa.pdsphere.virtualToggles",
      JSON.stringify(next));}catch{}
    }}/>相位点</label>
   <div className="primary-sky-select primary-sky-point-select"><span>星点</span>
    <XQSelect ariaLabel="主限三维从真实星点选应期" value=""
     onChange={value=>{if(value)activatePick(value)}}
     options={[
      {value:"",label:"选择已有真实星点…"},
      ...pickedBodies.filter(p=>!["aspect","antiscia","term"].includes(p.kind))
       .map(p=>({value:p.id,label:p.id}))
     ]}/>
   </div>
   <label><Checkbox aria-label="主限三维程序化星空"
    checked={showStarfield} onCheckedChange={checked =>{
     const enabled=checked;setShowStarfield(enabled);
     sceneRef.current?.layers(frameLayers,showHouses,enabled,showPosition);
     try{localStorage.setItem("horosa.pdsphere.starfield",
      enabled?"on":"off");}catch{}
    }}/>星空</label>
   <label><Checkbox aria-label="主限三维显示真实黄道及12星座刻度"
    checked={showEcliptic} onCheckedChange={checked =>changeLayer("ecliptic",checked)}/>
    黄道</label>
   <label><Checkbox aria-label="主限三维显示赤道网格"
    checked={showGrid} onCheckedChange={checked =>changeLayer("grid",checked)}/>
    网格</label>
   <label><Checkbox aria-label="主限三维显示星座及宫位标签"
    checked={showLabels} onCheckedChange={checked =>changeLayer("labels",checked)}/>
    标注</label>
   <label><Checkbox aria-label="主限三维显示本命定局宫首"
    checked={showHouses} onCheckedChange={checked =>{
     const yes=checked;setShowHouses(yes);
     sceneRef.current?.layers(frameLayers,yes,showStarfield,showPosition);
     try{localStorage.setItem("horosa.pdsphere.showHouses",
      yes?"1":"0");}catch{}
    }}/>
    宫位</label>
   <label><Checkbox aria-label="主限三维显示赤道大圆"
    checked={frameLayers.equator}
    onCheckedChange={checked =>changeLayer("equator",checked)}/>赤道圈</label>
   <label><Checkbox aria-label="主限三维显示地平圈"
    checked={frameLayers.horizon}
    onCheckedChange={checked =>changeLayer("horizon",checked)}/>地平圈</label>
   <label><Checkbox aria-label="主限三维显示子午圈"
    checked={frameLayers.meridian}
    onCheckedChange={checked =>changeLayer("meridian",checked)}/>子午圈</label>
   <label><Checkbox aria-label="主限三维显示卯酉圈"
    checked={frameLayers.primeVertical}
    onCheckedChange={checked =>changeLayer("primeVertical",checked)}/>卯酉圈</label>
   <label><Checkbox checked={showPosition}
    onCheckedChange={checked =>{const yes=checked;setShowPosition(yes);
     sceneRef.current?.layers(frameLayers,showHouses,showStarfield,yes);
    }}/>位置圈</label>
   <label><Checkbox aria-label="星体复合运动真位（本命冻结／自行漂移）" checked={showTrueMotion}
    onCheckedChange={checked =>{
     const yes=checked;setShowTrueMotion(yes);
     try{localStorage.setItem("horosa.pdsphere.trueMotion",
      yes?"1":"0");}catch{}
    }}/>复合运动</label>
   <label><Checkbox aria-label="播放后自动复位" checked={autoReset}
    onCheckedChange={checked =>{
     const yes=checked;setAutoReset(yes);
     try{localStorage.setItem("horosa.pdsphere.autoResetAfterPlay",
      yes?"1":"0");}catch{}
    }}/>播完回位</label>
    <div style={{display:"inline-flex",gap:6,alignItems:"center"}}>
     弧定位
     <Slider thumbLabel="所选真实主限事件弧进度" min={0} max={100} step={1}
      value={scrubPercent} disabled={webgl!==true||!promissor} style={{width:"min(150px, 40vw)",minWidth:60}}
      onValueChange={percent=>{
       setScrubPercent(percent);
       sceneRef.current?.seek(percent/100);
      }}/>
     <output aria-label="主限弧定位百分比">{scrubPercent}%</output>
    </div>
    <ShadcnButton unstyled type="button" aria-label="播放所选主限弧" disabled={!markers.some(p=>p.role==="promittor")||webgl!==true||playing}
    onClick={()=>sceneRef.current?.start()}>播放</ShadcnButton>
   <ShadcnButton unstyled type="button" disabled={webgl!==true}
    onClick={()=>sceneRef.current?.reset()}>复位</ShadcnButton>
  </div>;
 return <section aria-label="真实主限事件三维天球" className="primary-sky-sphere">
  {controlsInPortal?(controlsTarget?createPortal(controls,controlsTarget):null):controls}
  <XQToastNotice message={pickNotice} onConsumed={()=>setPickNotice("")}/>
  <div ref={root} aria-label="主限三维球面画布" className="primary-sky-stage"/>
  {eventAnnotations&&<div className="primary-sky-mobile-event" aria-label="主限天球事件标注">
   <p>{eventAnnotations.prom} → {eventAnnotations.sig}</p>
   <p>{eventAnnotations.coordinates}</p>
   {encounter&&<p>{eventAnnotations.encounter}</p>}
  </div>}
  {webgl===false&&<p role="status" aria-label="主限三维WebGL不可用原因">
   {contextLost?"三维 WebGL 上下文暂时丢失，已暂停动画渲染；恢复后自动重绘。":
    "当前设备没有可用 WebGL；可查看真实天球坐标数据，不生成虚构三维位置。"}</p>}
  {sampledMissing&&showPosition&&<p role="status">
   {projection} 位置圈必须由Swiss 世俗位置等值线逐赤纬采样；
   当前尚无原生采样数据，未使用大圆近似冒充。</p>}
  <details className="primary-sky-diagnostics"><summary>天球几何与运动说明</summary>
  <p aria-label="主限三维点位来源说明">
   {sourcePoints?.length?`已由 Rust Swiss 点位解析器提供 ${sourcePoints.length} 个真实点位；`:
    "当前未提供完整原生点池，仅显示出生盘真实星体及所选事件；"}
   虚点显示仅使用点位计算结果，不根据屏幕坐标合成相位应期。
  </p>
  {showHouses&&<p role="status" aria-label="主限三维本命宫制与宫首完整性">
   定局宫制 {pdFrame} · 本命固定宫首{" "}
   {originalHouses.cusps.filter(n=>n!==null&&Number.isFinite(n)).length} 个
   {!originalHouses.full&&(originalHouses.cusps.filter(n=>n!==null).length===0?
    " · 缺少真实 RAMC／纬度／黄赤交角，宫首未取数":
    " · 极圈内该分宫法无稳定中间宫头，只列四轴；未补造中间宫头")}
  </p>}
  <p aria-label="主限三维双黄赤交角">
   黄道框架真黄赤交角 {obliquity.toFixed(9)}° ·
   事件点／位置圈平均黄赤交角 {pointEps.toFixed(9)}°
  </p>
  <p aria-label="主限三维视角说明">视角：{viewMode==="globe"?"天球仪外视":viewMode==="observer"?
   "观测者面南（天顶向上）":"球心环视（拖拽改变方向、滚轮缩放视场40–100°）"}。
   背景星空仅作装饰。</p>
   {showTrueMotion&&<p aria-label="主限星体自行历时与漂移">
    主限弧等效物理历时 {formatElapsedHM(elapsedDaysForArc(arc))}；
    真位层是出生时刻黄经日行速度的一阶可视化估算，并非重新计算的 Swiss 事件星历。
    {motionDrifts.length>0?" 漂移："+motionDrifts.map(d=>
     `${d.id} ${d.dLon>=0?"+":""}${d.dLon.toFixed(6)}°(${d.speedSource==="instant"?"本命瞬时速":"平均速近似"})`)
     .join("；"):" 当前无超过0.005°的可显示自行。"}
   </p>}
   {animationEndpoint&&<p aria-label="主限三维动画终点及相遇圈残差">
   迫星动画终点：RA {animationEndpoint.ra.toFixed(6)}°，
   Dec {animationEndpoint.decl.toFixed(6)}°。
   {encounterGap!==null&&Number.isFinite(encounterGap)?
    `位置圈命中点与动画终点球面角距 ${encounterGap.toFixed(6)}° · ${encounter?.method==="sample-nearest"?
     "Swiss 采样最近赤纬点，非精确相交":"解析位置圈交点"}`:
     " 当前位置圈未找到有效交点，不绘制虚假相遇标记。"}
   {encounter?.method==="sample-nearest"?
     ` · 采样赤纬残差 ${encounter.declError.toFixed(6)}°`:""}
   {encounterGap!==null&&encounterGap>0.1?
     " 注意：命中圈交点不等于旋转动画终点，画面不宣称完全重合。":""}
  </p>}
  {kind&&<p aria-label="主限位置圈类型">
   应星位置圈：{kind} · 本命 RAMC {natalRamc.toFixed(4)}° ·
   地理纬度 {latitude.toFixed(4)}° · 真实主限弧 {arc.toFixed(4)}°
   {kind==="sampled"?sampledSignificatorLatitudeMode==='source-sky-latitude'
    ?" · 位置圈采用原版点池黄纬"
     :category==="M"?" · 世俗 M 类采用应星真实黄纬"
     :" · 黄道 Z 类采用应星零黄纬":null}
   {kind==="sampled"&&sampled?.length?
    ` · Swiss ${sampled.reduce((n,part)=>n+part.length,0)} 个实测采样点`:
    ""}</p>}
  <p aria-label="主限相遇点几何验收" role="status">
   {encounter?encounter.method==="analytic"
    ? "大圆与迫星等赤纬圈解析交点（精确球面几何）"
    : "Swiss 采样位置圈最近点（近似，赤纬偏差 "+
       encounter.declError.toFixed(6)+"°）"
    : "当前应星位置圈与迫星等赤纬圈无可用几何交点；未绘制虚拟相遇连线。"}
   {category==="M"?" 世俗相位只标记相遇环，不绘制定角连线。":""}
  </p>
  </details>
 </section>;
}
