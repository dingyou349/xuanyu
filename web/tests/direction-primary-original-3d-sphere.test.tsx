import {chooseSelectValue} from './helpers/select';
import React from "react";
import {describe,it,expect,beforeEach,vi} from "vitest";
import {render,screen,waitFor,cleanup,fireEvent} from "@testing-library/react";
import {spherical,dot,cross,normalize,greatCircle,northOf,eastOf,
 zenithOf,primaryPositionCircle,originalCircleKind,originalSignificatorBaseId,
 originalEclipticPoint,originalEclipticRing,originalEclipticZodiacTicks,
 originalEquatorialHourCircles,originalEquatorialDeclinationCircles,
 originalZodiacLabelPositions,originalZodiacGlyphs,ORIGINAL_ZODIAC_GLYPHS,
 originalPromissorSpin,originalPromissorEq,originalPrimaryArcPath,rotateByArc,
 originalPrimaryAnimationEndpoint,
 originalPrimaryAngularGap,originalPrimaryEncounterGap,
 originalPrimaryStarfield,originalPrimaryViewTarget,primaryOuterViewFov} from
 "../src/direction/astroPrimarySphereGeometry";
import {AstroOriginalPrimaryEvent3DSphere} from
 "../src/direction/AstroOriginalPrimaryEvent3DSphere";
import {AstroPrimaryDirectedEventPanel} from
 "../src/direction/AstroPrimaryDirectedEventPanel";
import {primaryNatalKey,writePrimaryEvent} from
 "../src/direction/primaryEventSelection";
import {invokeUniversalBackendRpc,isTauri} from "../src/platform/tauriBridge";
import {houseCusps,cuspSystemOfFrame,eclLonToEq} from
 "../src/direction/pdHouseCuspsOriginal";
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(()=>true),invokeUniversalBackendRpc:vi.fn()
}));
const approx=(a:number,b:number,t=1e-9)=>expect(Math.abs(a-b)).toBeLessThan(t);
const natalParams={date:"1990/02/28",time:"23:31:00",zone:"+08:00",
 lat:31.23,lon:121.48,hsys:0,zodiacal:0,siderealAyanamsa:"lahiri"};
const natal={params:natalParams,result:{chart:{objects:[
 {id:"Sun",lon:330.1},{id:"Moon",lon:45.2}],houses:[{id:"House1",lon:10}]}}};
const markers=[{
 id:"FS_Aldebaran_0",role:"promittor" as const,kind:"star",
 natal:{lon:69.01,lat:.34,ra:70.12,decl:21.5,raZ:69.6,declZ:21.4},
 directed:{lon:80.5,lat:.34,ra:82.62,decl:21.5,raZ:82.1,declZ:21.4,lonZ:80.5}
},{
 id:"N_Pars Spirit_0",role:"significator" as const,kind:"lot",
 natal:{lon:350.125,lat:0,ra:345.1,decl:-3.2,raZ:345.1,declZ:-3.2},
 directed:{lon:10.5,lat:0,ra:357.6,decl:-3.2,raZ:357.6,declZ:-3.2,lonZ:10.5}
}];
beforeEach(()=>{vi.mocked(isTauri).mockReturnValue(true);sessionStorage.clear()});
/* These controls expose their checked state to assistive technology and preserve the matching visual layers across remounts. */

describe("主限三维球面几何与三维同步",()=>{
 it("手机可读的事件信息随所选真实事件变化，静态天球不显示",()=>{
  const props={ramc:100,natalRamc:100,latitude:30,obliquity:23.44,
   arc:-.2,projection:"ptolemy",category:"Z",significatorId:"N_North Node_0",objects:[]};
  const selected=[{...markers[0],id:"S_Pluto_90",kind:"aspect",natal:{
   lon:317.083333,lat:15.283333,ra:319.533333,decl:-15.716667,
   raZ:319.533333,declZ:-15.716667}},
   {...markers[1],id:"N_North Node_0",kind:"planet"}];
  const view=render(<AstroOriginalPrimaryEvent3DSphere {...props} markers={selected}/>);
  const details=screen.getByLabelText("主限天球事件标注");
  expect(details.textContent).toContain("迫星·冥王星·90°");
  expect(details.textContent).toContain("应星·北交");
  expect(details.textContent).toContain("λ=317°05′ β=15°17′");
  view.rerender(<AstroOriginalPrimaryEvent3DSphere {...props} markers={[]} staticMode/>);
  expect(screen.queryByLabelText("主限天球事件标注")).toBeNull();
 });
 it("窄屏外视保留球体边距，桌面沿用原版视角",()=>{
  const apparent=Math.tan(Math.asin(1/2.75));
  for(const width of [264,334]){
   const half=primaryOuterViewFov(45,width,width)*Math.PI/360;
   expect(apparent/Math.tan(half)).toBeLessThan(.92);
  }
  // A tall desktop stage can be wider than 390px and still crop the sphere
  // horizontally if the camera only accounts for narrow mobile viewports.
  const width=430,height=680;
  const tallHalf=primaryOuterViewFov(45,width,height)*Math.PI/360;
  expect(apparent/(Math.tan(tallHalf)*width/height)).toBeLessThan(.92);
  expect(primaryOuterViewFov(45,620,390)).toBe(45);
 });
 it("Windows星空固定LCG 20260717 × 260组，复挂载不漂移",()=>{
  const stars=originalPrimaryStarfield();
  expect(stars).toHaveLength(260);
  expect(originalPrimaryStarfield()).toEqual(stars);
  for(const [i,ra,decl,mag] of [
   [0,117.40200318396091,10.996314267076121,.35296889254823327],
   [1,281.4972554985434,14.212429307131366,.8976701672654599],
   [2,241.6447844915092,3.149734507074949,.8595275022089481],
   [3,90.60563600622118,30.463367103806394,.30712513462640345]
  ]){
   approx(stars[i].ra,ra,1e-10);
   approx(stars[i].decl,decl,1e-10);
   approx(stars[i].mag,mag,1e-10);
  }
  for(const star of stars){
   expect(star.mag).toBeGreaterThanOrEqual(0);
   expect(star.mag).toBeLessThan(1);
   approx(Math.hypot(star.position.x,star.position.y,star.position.z),1);
  }
 });
 it("Windows六圈分层和标签独立开关使用持久化key，恢复时逐字段校验",()=>{
  const key="horosa.pdsphere.frameLayers";
  const before=localStorage.getItem(key);
  try{
   localStorage.removeItem(key);
   const props={ramc:112.5,natalRamc:100,latitude:32,
    obliquity:23.44,arc:12.5,projection:"campanus",category:"Z",
    significatorId:"N_Moon_0",objects:[],markers};
   const view=render(<AstroOriginalPrimaryEvent3DSphere {...props}/>);
   const toggles=["主限三维显示真实黄道及12星座刻度",
    "主限三维显示赤道大圆","主限三维显示赤道网格",
    "主限三维显示地平圈","主限三维显示子午圈",
    "主限三维显示卯酉圈","主限三维显示星座及宫位标签"];
   for(const name of toggles){
    const input=screen.getByRole("checkbox",{name:name});
    expect(input,name).toBeChecked();
    fireEvent.click(input);
    expect(input,name).not.toBeChecked();
   }
   expect(JSON.parse(localStorage.getItem(key)!)).toEqual({
    ecliptic:false,equator:false,grid:false,horizon:false,
    meridian:false,primeVertical:false,labels:false});
   view.unmount();
   const again=render(<AstroOriginalPrimaryEvent3DSphere {...props}/>);
   for(const name of toggles)
    expect(screen.getByRole("checkbox",{name:name})).not.toBeChecked();
   again.unmount();
  }finally{
   if(before===null)localStorage.removeItem(key);
   else localStorage.setItem(key,before);
  }
 });
 it("三档视角金标：外视经纬、面南北点20°仰角、球心朝东",()=>{
  const ramc=100,phi=32,R=1.1,D=R*2.75;
  const globe=originalPrimaryViewTarget("globe",ramc,phi,R);
  const g=spherical(-58,24);
  approx(globe.pos.x,g.x*D);approx(globe.pos.y,g.y*D);
  approx(globe.pos.z,g.z*D);expect(globe.fov).toBe(45);
  const obs=originalPrimaryViewTarget("observer",ramc,phi,R);
  const zen=zenithOf(ramc,phi),north=northOf(ramc,phi)!;
  approx(dot(obs.up,zen),1);
  approx(dot(obs.pos,zen)/D,Math.sin(20*Math.PI/180));
  approx(dot(obs.pos,north)/D,Math.cos(20*Math.PI/180));
  expect(obs.fov).toBe(45);
  const center=originalPrimaryViewTarget("center",ramc,phi,R);
  approx(Math.hypot(center.pos.x,center.pos.y,center.pos.z),R*.02);
  approx(dot(center.look,eastOf(ramc))/R,1);
  expect(center.fov).toBe(70);
 });
 it("三维星空与三档视角偏好均可关闭/切换持久化，无WebGL不伪造",()=>{
  localStorage.removeItem("horosa.pdsphere.starfield");
  localStorage.removeItem("horosa.pdsphere.viewMode");
  const {unmount}=render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={32} obliquity={23.44}
   arc={12.5} projection="campanus" category="Z"
   significatorId="N_Moon_0" objects={[]} markers={markers}/>);
  const sky=screen.getByRole("checkbox",{name:"主限三维程序化星空"});
  expect(sky).toBeChecked();
  fireEvent.click(sky);
  expect(sky).not.toBeChecked();
  expect(localStorage.getItem("horosa.pdsphere.starfield")).toBe("off");
  expect(screen.getByRole('combobox',{name:'主限三维观察视角'})).toHaveAttribute('data-slot','select-trigger');
  chooseSelectValue('主限三维观察视角','observer');
  expect(localStorage.getItem("horosa.pdsphere.viewMode")).toBe("observer");
  chooseSelectValue('主限三维观察视角','center');
  expect(screen.getByLabelText("主限三维视角说明").textContent).toContain("球心环视");
  unmount();
  localStorage.removeItem("horosa.pdsphere.starfield");
  localStorage.removeItem("horosa.pdsphere.viewMode");
 });
 it("球面坐标严格采用sph：东点 -Z, 北天极 +Y",()=>{
  const east=spherical(90,0),north=spherical(0,90);
  approx(east.x,0);approx(east.y,0);approx(east.z,-1);
  approx(north.x,0);approx(north.y,1);approx(north.z,0);
  const z=zenithOf(100,32),e=eastOf(100),n=northOf(100,32)!;
  approx(dot(z,e),0);
  approx(dot(z,n),0);
  approx(dot(e,n),0);
  approx(Math.hypot(n.x,n.y,n.z),1);
 });
 it("三维黄道145点+12星座刻度采用真黄赤交角，位置圈用平均角",()=>{
  const trueEps=23.442512497531567,meanEps=23.44055439492448;
  const ring=originalEclipticRing(trueEps);
  const ticks=originalEclipticZodiacTicks(trueEps);
  expect(ring).toHaveLength(145);
  expect(ticks).toHaveLength(12);
  approx(dot(ring[0],ring[144]),1,1e-10);
  approx(dot(ring[0],ticks[0]),1,1e-12);
  for(let i=0;i<12;i++)approx(dot(ticks[i],ring[i*12]),1,1e-12);
  const vernal=originalEclipticPoint(0,trueEps);
  approx(vernal.x,1,1e-12);
  approx(vernal.y,0,1e-12);
  approx(vernal.z,0,1e-12);
  // Independent Windows Swiss/Python ECL_NUT and original JS atan2.
  const p30=originalEclipticPoint(30,trueEps);
  const p90=originalEclipticPoint(90,trueEps);
  approx(p30.y,Math.sin(11.473481518795*Math.PI/180),1e-11);
  approx(p90.y,Math.sin(trueEps*Math.PI/180),1e-12);
  const meanPoint=originalEclipticPoint(90,meanEps);
  expect(Math.abs(p90.y-meanPoint.y)).toBeGreaterThan(.00002);
  const eclipticBasis=primaryPositionCircle("ecliptic-meridian",120,31,
    meanEps,{ra:145,decl:12});
  expect(eclipticBasis).toHaveLength(1);
 });
 it("赤道网格12时圈含24方向、赤纬4纬圈并全是单位真球面",()=>{
  const hours=originalEquatorialHourCircles();
  const decls=originalEquatorialDeclinationCircles();
  expect(hours).toHaveLength(12);
  expect(decls).toHaveLength(4);
  for(let h=0;h<12;h++){
   expect(hours[h]).toHaveLength(97);
   const meridian=hours[h];
   approx(dot(meridian[0],spherical(0,90)),1,1e-12);
   approx(dot(meridian[48],spherical(0,90)),-1,1e-12);
   approx(dot(meridian[24],spherical(h*15,0)),1,1e-12);
   for(const pt of meridian)approx(Math.hypot(pt.x,pt.y,pt.z),1,1e-10);
  }
  for(let i=0;i<decls.length;i++){
   expect(decls[i]).toHaveLength(121);
   const expected=[-60,-30,30,60][i];
   const lat=Math.asin(decls[i][0].y)*180/Math.PI;
   approx(lat,expected,1e-9);
   for(const pt of decls[i])approx(Math.hypot(pt.x,pt.y,pt.z),1,1e-10);
  }
  expect(ORIGINAL_ZODIAC_GLYPHS.join("")).toBe("abcdefghijkl");
  expect(originalZodiacGlyphs(180).join("")).toBe("ghijklabcdef");
  expect(originalZodiacGlyphs(-30).join("")).toBe("labcdefghijk");
  expect(originalZodiacGlyphs(Infinity).join("")).toBe("abcdefghijkl");
  const labels=originalZodiacLabelPositions(23.442512497531567);
  expect(labels).toHaveLength(12);
  for(let i=0;i<12;i++){
   approx(dot(labels[i],originalEclipticPoint(15+i*30,23.442512497531567)),1,1e-12);
  }
 });
 it("pdHouseCusps 数值金标：十种宫制/十二宫原样，对宫严格180度",()=>{
  // Independent Windows original pdHouseCusps.js execution by node/data URL;
  // 1990 Beijing source RAMC=349.8327093250319, phi=39.9,
  // mean eps=23.440626. Compare independently retained numeric fixtures.
  const goldens:[string,number[],boolean][]=[
   ["alcabitius",[99.836100643,121.505026243,144.490410764,168.939809519,
     208.824356227,245.651073587,279.836100643,301.505026243,
     324.490410764,348.939809519,28.824356227,65.651073587],true],
   ["regiomontanus",[99.836100643,124.391074868,148.036405972,168.939809519,
     212.603225137,251.264814923,279.836100643,304.391074868,
     328.036405972,348.939809519,32.603225137,71.264814923],true],
   ["topocentric",[99.836100643,119.536951083,141.536707201,168.939809519,
     204.277891984,244.161273199,279.836100643,299.536951083,
     321.536707201,348.939809519,24.277891984,64.161273199],true],
   ["placidus",[99.836100643,119.630602055,141.562932996,168.939809519,
     204.286990971,244.295974324,279.836100643,299.630602055,
     321.562932996,348.939809519,24.286990971,64.295974324],true],
   ["porphyry",[99.836100643,122.870670269,145.905239894,168.939809519,
     205.905239894,242.870670269,279.836100643,302.870670269,
     325.905239894,348.939809519,25.905239894,62.870670269],true],
   ["meridian",[80.656344720,108.309499075,137.385523101,168.939809519,
     201.460255410,232.244823815,260.656344720,288.309499075,
     317.385523101,348.939809519,21.460255410,52.244823815],true],
   ["wholesign",[90,120,150,180,210,240,270,300,330,0,30,60],true],
   // Campanus / Morinus / Koch: Swiss swe_houses_armc 2.10.03 frozen goldens.
   ["campanus",[99.836100643,127.275539265,147.959587137,168.939809519,
     197.408129397,239.130375744,279.836100643,307.275539265,
     327.959587137,348.939809519,17.408129397,59.130375744],true],
   ["morinus",[78.939809519,111.460255410,142.244823815,170.656344720,
     198.309499075,227.385523101,258.939809519,291.460255410,
     322.244823815,350.656344720,18.309499075,47.385523101],true],
   ["koch",[99.836100643,123.420713418,146.106886230,168.939809519,
     216.285631344,252.576897808,279.836100643,303.420713418,
     326.106886230,348.939809519,36.285631344,72.576897808],true],
  ];
  for(const [frame,expected,full] of goldens){
   const r=houseCusps(cuspSystemOfFrame(frame),349.8327093250319,39.9,23.440626);
   expect(r.full).toBe(full);
   expect(r.cusps).toHaveLength(12);
   for(let i=0;i<12;i++){
    if(Number.isNaN(expected[i])){expect(r.cusps[i],frame).toBeNull();continue;}
    const got=r.cusps[i];
    expect(got,frame).not.toBeNull();
    approx(Math.abs(got!-expected[i]),0,1e-7);
   }
   for(let i=0;i<6;i++){
    if(r.cusps[i]===null)continue;
    const anti=r.cusps[i+6]!;
    approx((anti-r.cusps[i]!+360)%360,180,1e-7);
   }
  }
  expect(cuspSystemOfFrame("equal_hour_circle")).toBe("meridian");
  const lon=houseCusps("placidus",349.8327093250319,39.9,23.440626).cusps[0]!;
  const eq=eclLonToEq(lon,23.440626);
  approx(eq.ra,99.914043313,1); // same true natal cusp, not directed wheel
 });
 it("地平、子午、卯酉及其位置圈都位于真实三维大圆",()=>{
  const frame={armc:100,phi:32,eps:23.4};
  const sig={ra:145,decl:12};
  for(const kind of ["horizon-east","meridian","prime-vertical",
   "position-circle","ecliptic-meridian","hour-circle"] as const){
   const segments=primaryPositionCircle(kind,frame.armc,frame.phi,frame.eps,sig);
   expect(segments).toHaveLength(1);
   expect(segments[0]).toHaveLength(129);
   for(const point of segments[0]){
    approx(Math.hypot(point.x,point.y,point.z),1,1e-8);
   }
  }
  const s=spherical(sig.ra,sig.decl);
  const pos=primaryPositionCircle("position-circle",100,32,23.4,sig)[0];
  const n=normalize(cross(pos[0],pos[32]))!;
  approx(dot(n,s),0,1e-8);
 });
 it("7类位置圈语义完整，Placidus／Topocentric 禁止伪大圆",()=>{
  expect(originalCircleKind("N_Asc_0","placidus")).toBe("horizon-east");
  expect(originalCircleKind("N_MC_0","placidus")).toBe("meridian");
  expect(originalCircleKind("N_Vertex_0","placidus")).toBe("prime-vertical");
  expect(originalCircleKind("N_Spica_0","placidus")).toBe("sampled");
  expect(originalCircleKind("N_Moon_0","topocentric")).toBe("sampled");
  expect(originalCircleKind("N_Moon_0","horizontal")).toBe("sampled");
  expect(originalCircleKind("N_Moon_0","koch")).toBe("sampled");
  expect(originalCircleKind("N_Spica_0","campanus")).toBe("position-circle");
  expect(originalCircleKind("N_Moon_0","regiomontanus")).toBe("position-circle");
  expect(originalCircleKind("N_Moon_0","in_zodiaco_lon")).toBe("ecliptic-meridian");
  expect(originalCircleKind("N_Moon_0","ptolemy")).toBe("hour-circle");
  expect(primaryPositionCircle("sampled",100,32,23.4,{ra:145,decl:12})).toEqual([]);
  expect(primaryPositionCircle("sampled",100,32,23.4,{ra:145,decl:12},
   [[{ra:10,decl:-20},{ra:25,decl:-5}]] )).toHaveLength(1);
 });
 it("3D特殊点本体解析：反映点、界星、恒星、阿点和中间宫头与pdSphereMath精确一致",()=>{
  const ids=[
   ["N_MC_0","MC"],["A_Asc","Asc"],["C_MC","MC"],
   ["T_Jupiter_Aries","Jupiter"],["FS_Aldebaran_0","Aldebaran"],
   ["LT_Pars Spirit_0","Pars Spirit"],["HC_Cusp12_0","Cusp12"],
   ["N_Moon_180","Moon"],["N_Vertex_0","Vertex"],
   ["MC","MC"]
  ];
  for(const [source,expected] of ids){
   expect(originalSignificatorBaseId(source)).toBe(expected);
  }
  expect(originalCircleKind("A_Asc","placidus")).toBe("horizon-east");
  expect(originalCircleKind("C_MC","topocentric")).toBe("meridian");
  expect(originalCircleKind("N_Vertex_0","placidus")).toBe("prime-vertical");
  expect(originalPromissorSpin(12.5,"A_Asc","Z")).toBe(-12.5);
  expect(originalPromissorSpin(12.5,"C_MC","Z")).toBe(-12.5);
  expect(originalPromissorSpin(12.5,"T_Jupiter_Aries","T")).toBe(-12.5);
  expect(originalPromissorSpin(12.5,"N_Moon_180","Z")).toBe(12.5);
 });
 it("主限动态方向按应星族和带符号弧区别，converse不双重翻转",()=>{
  expect(originalPromissorSpin(15,"N_Moon_0","Z")).toBe(15);
  expect(originalPromissorSpin(-15,"N_Moon_0","Z")).toBe(-15);
  expect(originalPromissorSpin(15,"N_MC_0","Z")).toBe(-15);
  expect(originalPromissorSpin(-15,"N_MC_0","Z")).toBe(15);
  expect(originalPromissorSpin(15,"N_Moon_0","M")).toBe(-15);
  expect(originalPromissorSpin(15,"N_Moon_0","T")).toBe(-15);
  expect(rotateByArc({ra:355,decl:20},15)).toEqual({ra:10,decl:20});
 });
 it("Windows5族真实迫星动画目标: Z零黄纬/M真黄纬/轴类-T族负弧及逆向",()=>{
  // Independently executed Windows pdSphereMath.js
  // promRotationRad/effectiveEq under original source (not Rust/TS output).
  const cases=[
   {arc:12.5,sig:"N_Moon_0",cat:"Z",ra:354.3,raZ:350.1,
    decl:-2,declZ:0,wantRa:2.6,wantDecl:0},
   {arc:-23.6,sig:"N_MC_0",cat:"Z",ra:241.28,raZ:244.5,
    decl:-18.9,declZ:-13.2,wantRa:268.1,wantDecl:-13.2},
   {arc:31.125,sig:"N_Vertex_0",cat:"M",ra:241.28172163,
    raZ:244.5,decl:-18.9,declZ:-13.2,
    wantRa:210.15672163,wantDecl:-18.9},
   {arc:15.75,sig:"N_Asc_0",cat:"T",ra:70.25,raZ:71.3,
    decl:10,declZ:11,wantRa:55.55,wantDecl:11},
   {arc:24.3,sig:"N_Pars Fortuna_0",cat:"Z",ra:241.2,
    raZ:244.5,decl:-18.9,declZ:-13.2,wantRa:268.8,wantDecl:-13.2},
  ];
  for(const row of cases){
   const endpoint=originalPrimaryAnimationEndpoint(row,row.arc,row.sig,row.cat)!;
   approx(endpoint.ra,row.wantRa,1e-9);
   approx(endpoint.decl,row.wantDecl,1e-10);
   const path=originalPrimaryArcPath(
    originalPromissorEq(row,row.cat),row.arc,row.sig,row.cat);
   const end=path[path.length-1];
   approx(dot(end,spherical(endpoint.ra,endpoint.decl)),1,1e-10);
  }
  expect(originalPrimaryAnimationEndpoint(cases[0],Infinity,"N_Moon_0","Z"))
   .toBeNull();
 });
 it("相遇圈剩余角距严格由两球面向量而非赤经单变量计算",()=>{
  const end={ra:355,decl:25};
  approx(originalPrimaryAngularGap(end,{ra:-5,decl:25}),0,1e-6);
  approx(originalPrimaryAngularGap(end,{ra:175,decl:-25}),180,1e-6);
  const target=spherical(10,25);
  const encounter={point:target,method:"analytic" as const,declError:0};
  const gap=originalPrimaryEncounterGap(end,encounter)!;
  expect(gap).toBeGreaterThan(13);
  expect(gap).toBeLessThan(15);
  expect(originalPrimaryEncounterGap(end,null)).toBeNull();
  expect(Number.isNaN(originalPrimaryAngularGap(
   {ra:NaN,decl:0},{ra:1,decl:1}))).toBe(true);
 });
 it("无WebGL时仍能核对黄道真角、主限点平均角及十二星座刻度开关",()=>{
  render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={39.9}
   obliquity={23.442512497531567}
   eventObliquity={23.44055439492448}
   arc={12.5} projection="in_zodiaco_lon" category="Z"
   significatorId="N_Moon_0" objects={[]} markers={markers}/>);
  const frame=screen.getByLabelText("主限三维双黄赤交角");
  expect(frame.textContent).toContain("23.442512498");
  expect(frame.textContent).toContain("23.440554395");
  const ecliptic=screen.getByRole("checkbox",{name:"主限三维显示真实黄道及12星座刻度"});
  expect(ecliptic).toBeChecked();
  expect(screen.getByText("黄道")).toBeTruthy();
  cleanup();
 });
 it("三维天球宫位显示跟随pdFrame，三种分宫现出全十二宫首",()=>{
  const {rerender}=render(<AstroOriginalPrimaryEvent3DSphere
   ramc={2} natalRamc={349.8327093250319} latitude={39.9}
   obliquity={23.442512497531567} eventObliquity={23.440626}
   pdFrame="campanus" arc={12.5} projection="campanus" category="Z"
   significatorId="N_Pars Spirit_0" objects={[]} markers={markers}/>);
  const houses=screen.getByRole("checkbox",{name:"主限三维显示本命定局宫首"});
  fireEvent.click(houses);
  expect(screen.getByLabelText("主限三维本命宫制与宫首完整性").textContent)
   .toContain("campanus · 本命固定宫首 12 个");
  expect(screen.getByLabelText("主限三维本命宫制与宫首完整性").textContent)
   .not.toContain("未补造中间宫头");
  rerender(<AstroOriginalPrimaryEvent3DSphere
   ramc={2} natalRamc={349.8327093250319} latitude={39.9}
   obliquity={23.442512497531567} eventObliquity={23.440626}
   pdFrame="placidus" arc={12.5} projection="campanus" category="Z"
   significatorId="N_Pars Spirit_0" objects={[]} markers={markers}/>);
  expect(screen.getByLabelText("主限三维本命宫制与宫首完整性").textContent)
   .toContain("placidus · 本命固定宫首 12 个");
  const grid=screen.getByRole("checkbox",{name:"主限三维显示赤道网格"});
  const labels=screen.getByRole("checkbox",{name:"主限三维显示星座及宫位标签"});
  expect(grid).toBeChecked();
  expect(labels).toBeChecked();
  fireEvent.click(grid);
  fireEvent.click(labels);
  expect(grid).not.toBeChecked();
  expect(labels).not.toBeChecked();
  cleanup();
 });
 it("浏览器无WebGL时不伪造三维画布位置圈，仍有位置类型说明",()=>{
  const {container}=render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={31.23} obliquity={23.44}
   arc={12.5} projection="placidus" category="Z"
   significatorId="N_Pars Spirit_0" objects={[]} markers={markers}/>);
  expect(screen.getByRole("group",{name:"主限三维控制"})).toBeTruthy();
  expect(screen.getAllByRole("status").some(p=>
   p.textContent?.includes("采样数据"))).toBe(true);
  expect(screen.getByLabelText("主限三维球面画布")).toBeTruthy();
  expect(container.querySelector("canvas")).toBeNull();
  cleanup();
 });
 it("原生 Swiss 位置圈采样传入时使用真实线段且不再显示缺失提示",()=>{
  const sampled=[[{ra:10,decl:-30},{ra:15,decl:-20}],
   [{ra:220,decl:35},{ra:225,decl:40}]];
  render(<AstroOriginalPrimaryEvent3DSphere
   ramc={112.5} natalRamc={100} latitude={31.23} obliquity={23.44}
   arc={12.5} projection="topocentric" category="M"
   significatorId="N_Pars Spirit_0" objects={[]}
   markers={markers} sampled={sampled}/>);
  expect(screen.getByText(/sampled/)).toBeTruthy();
  expect(screen.getByText(/世俗 M 类采用应星真实黄纬/)).toBeTruthy();
  expect(screen.getByText(/Swiss 4 个实测采样点/)).toBeTruthy();
  expect(screen.getAllByRole("status").every(p=>
   !p.textContent?.includes("尚无原生采样数据"))).toBe(true);
 });
 it("年表真实选中事件直传三维法盘和数据：不使用伪造周年弧",async()=>{
  writePrimaryEvent({degree:12.5,date:"2002-08-20 08:00:00",
   promittorId:"FS_Aldebaran_0",significatorId:"N_Pars Spirit_0",
   natalKey:primaryNatalKey(natalParams),frame:"alcabitius",
   projection:"regiomontanus",timeKey:"Ptolemy",category:"Z"});
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({arc:12.5,directedArc:12.5,
   natalRamc:100,directedRamc:112.5,obliquity:23.44,
   converse:false,date:"2002-08-20",frame:"alcabitius",
   chart:{objects:[],houses:Array.from({length:12},(_,i)=>({
    id:"House"+(i+1),lon:i*30,ra:i*30,decl:0}))},
   natal:{chart:{objects:[{id:"Sun",ra:120,decl:5,lon:120}],
    houses:[{id:"House1",lon:10}]}},lots:[],eventPoints:markers});
  render(<AstroPrimaryDirectedEventPanel chart={natal} showEventSky/>);
  expect(await screen.findByRole("region",{name:"原生主限事件推进法盘"})).toBeTruthy();
  await waitFor(()=>expect(screen.getByRole("group",{name:"主限三维控制"})).toBeTruthy());
  expect(screen.getByText(/position-circle/)).toBeTruthy();
  expect(screen.getByRole("button",{name:"播放所选主限弧"})).toBeTruthy();
  expect(vi.mocked(invokeUniversalBackendRpc)).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({
    params:expect.objectContaining({eventArc:12.5,
     eventPromittorId:"FS_Aldebaran_0",
     eventSignificatorId:"N_Pars Spirit_0"})}));
 });
});
