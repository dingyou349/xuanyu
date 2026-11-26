import {describe,it,expect} from "vitest";
import {houseCusps,cuspSystemOfFrame} from
 "../src/direction/pdHouseCuspsOriginal";

// Frozen reference output of Swiss Ephemeris 2.10.03
// `swe.houses_armc(armc, lat, eps, hsys)` for hsys C / M / K.
// Generated once from the original C library (not from this module) and
// kept literal so the test cannot drift with the implementation.
type Fixture={armc:number;lat:number;eps:number;c:number[];m:number[];k:number[]};
const FIXTURES:Fixture[]=[
 {armc:349.8327093250319,lat:39.9,eps:23.440626, // 1990 Beijing source frame
  c:[99.836100643,127.275539265,147.959587137,168.939809519,
     197.408129397,239.130375744,279.836100643,307.275539265,
     327.959587137,348.939809519,17.408129397,59.130375744],
  m:[78.939809519,111.460255410,142.244823815,170.656344720,
     198.309499075,227.385523101,258.939809519,291.460255410,
     322.244823815,350.656344720,18.309499075,47.385523101],
  k:[99.836100643,123.420713418,146.106886230,168.939809519,
     216.285631344,252.576897808,279.836100643,303.420713418,
     326.106886230,348.939809519,36.285631344,72.576897808]},
 {armc:100,lat:32,eps:23.4, // northern, MC in the first quadrant
  c:[188.572183325,218.970476322,249.280750705,279.192197088,
     308.798143734,338.488430141,8.572183325,38.970476322,
     69.280750705,99.192197088,128.798143734,158.488430141],
  m:[189.192197088,217.599420786,248.367329960,280.875635617,
     312.436559217,341.528857641,9.192197088,37.599420786,
     68.367329960,100.875635617,132.436559217,161.528857641],
  k:[188.572183325,218.369180867,247.769768207,279.192197088,
     308.982236522,338.501990684,8.572183325,38.369180867,
     67.769768207,99.192197088,128.982236522,158.501990684]},
 {armc:210.5,lat:-33.9,eps:23.4393, // southern hemisphere
  c:[310.386448479,338.373844853,4.738313337,32.701416894,
     64.486494961,98.570713839,130.386448479,158.373844853,
     184.738313337,212.701416894,244.486494961,278.570713839],
  m:[302.701416894,332.566790368,0.458742843,28.388481419,
     58.339601295,90.544967219,122.701416894,152.566790368,
     180.458742843,208.388481419,238.339601295,270.544967219],
  k:[310.386448479,337.569671072,5.205679017,32.701416894,
     72.282319757,102.959066366,130.386448479,157.569671072,
     185.205679017,212.701416894,252.282319757,282.959066366]},
];

const angularDiff=(a:number,b:number)=>{
 const d=Math.abs(a-b)%360;
 return d>180?360-d:d;
};

describe("primary direction house cusps · Campanus / Morinus / Koch",()=>{
 it("matches Swiss swe_houses_armc frozen samples for all 12 cusps",()=>{
  for(const f of FIXTURES){
   for(const [sys,golden] of [
    ["campanus",f.c],["morinus",f.m],["koch",f.k]] as const){
    const r=houseCusps(cuspSystemOfFrame(sys),f.armc,f.lat,f.eps);
    expect(r.full,sys).toBe(true);
    expect(r.cusps,sys).toHaveLength(12);
    r.cusps.forEach((got,i)=>{
     expect(got,sys+"/"+i).not.toBeNull();
     expect(Number.isFinite(got!),sys+"/"+i).toBe(true);
     expect(angularDiff(got!,golden[i]),sys+"/"+i).toBeLessThan(1e-6);
     expect(got!,sys+"/"+i).toBeGreaterThanOrEqual(0);
     expect(got!,sys+"/"+i).toBeLessThan(360);
    });
   }
  }
 });

 it("keeps opposite cusps exactly 180° apart",()=>{
  for(const f of FIXTURES){
   for(const sys of ["campanus","morinus","koch"]){
    const r=houseCusps(sys,f.armc,f.lat,f.eps);
    for(let i=0;i<6;i+=1){
     expect(angularDiff(r.cusps[i+6]!,r.cusps[i]!+180),sys+"/"+i)
      .toBeLessThan(1e-9);
    }
   }
  }
 });

 it("anchors the first cusp to the true ASC except Morinus (equatorial ascendant)",()=>{
  const f=FIXTURES[0];
  for(const sys of ["campanus","koch"]){
   const r=houseCusps(sys,f.armc,f.lat,f.eps);
   expect(angularDiff(r.cusps[0]!,99.836100643),sys).toBeLessThan(1e-6);
  }
  const m=houseCusps("morinus",f.armc,f.lat,f.eps);
  // Morinus house 1 is the ecliptic projection of the equator point
  // RA = RAMC + 90°, not the true Ascendant (99.8361...).
  expect(angularDiff(m.cusps[0]!,78.939809519)).toBeLessThan(1e-6);
  expect(angularDiff(m.cusps[0]!,99.836100643)).toBeGreaterThan(1);
  // ...but its 10th house is NOT the MC: the same equatorial projection
  // uses δ=0, while the MC is the ecliptic point with RA=RAMC.
  expect(angularDiff(m.cusps[9]!,348.939809519)).toBeGreaterThan(1);
 });

 it("maps pdFrame keys to the three systems",()=>{
  expect(cuspSystemOfFrame("campanus")).toBe("campanus");
  expect(cuspSystemOfFrame("morinus")).toBe("morinus");
  expect(cuspSystemOfFrame("koch")).toBe("koch");
 });

 it("fails closed when real RAMC / latitude / obliquity is missing",()=>{
  for(const [sys,armc,lat,eps] of [
   ["campanus",Number.NaN,39.9,23.44],
   ["morinus",100,Number.NaN,23.44],
   ["koch",100,39.9,Number.NaN],
   ["koch",100,91,23.44],
   ["campanus",Number.POSITIVE_INFINITY,39.9,23.44],
  ] as const){
   const r=houseCusps(sys,armc,lat,eps);
   expect(r.full,sys).toBe(false);
   expect(r.cusps).toHaveLength(12);
   expect(r.cusps.every(c=>c===null),sys).toBe(true);
  }
 });

 it("fails closed inside the polar circle instead of faking middle cusps",()=>{
  for(const sys of ["campanus","koch"]){
   const r=houseCusps(sys,100,70,23.44); // 70° ≥ 90° − ε
   expect(r.full,sys).toBe(false);
   expect(r.cusps.filter(c=>c!==null),sys).toHaveLength(4);
   expect(r.cusps.filter(c=>c===null),sys).toHaveLength(8);
  }
 });

 it("still returns four axes for an unknown house system",()=>{
  const r=houseCusps("bogus_system",100,32,23.4);
  expect(r.full).toBe(false);
  expect(r.cusps.filter(c=>c!==null)).toHaveLength(4);
 });
});
