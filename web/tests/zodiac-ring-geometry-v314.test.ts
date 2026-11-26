import { expect, it } from "vitest";
import { spreadRingAngles, zodiacRingPoint } from "../src/renderers/auxiliary/zodiac/zodiacRingGeometry";

it("separates a cluster crossing zero without changing input longitudes",()=>{
  const input=[359,0,0.02,1],original=[...input];
  const output=spreadRingAngles(input,10).map(value=>((value%360)+360)%360).sort((a,b)=>a-b);
  const gaps=output.map((value,index)=>index===output.length-1 ? output[0]+360-value : output[index+1]-value);
  expect(Math.min(...gaps)).toBeGreaterThan(9.999);expect(input).toEqual(original);
});
it("puts ascendant at left and increasing longitude counter-clockwise",()=>{
  expect(zodiacRingPoint(75,100,75,80)[0]).toBeCloseTo(20);
  expect(zodiacRingPoint(75,100,75,80)[1]).toBeCloseTo(100);
  expect(zodiacRingPoint(75,100,165,80)[1]).toBeCloseTo(180);
});
