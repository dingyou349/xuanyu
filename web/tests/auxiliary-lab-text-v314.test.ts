import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import { transformSnapshotChart, transformSnapshotLines } from "../src/renderers/auxiliary/transform/transformText";
import { zodiacSnapshotLines } from "../src/renderers/auxiliary/zodiac/zodiacText";
import { readTransformSettings } from "../src/renderers/auxiliary/transform/transformSettings";
import { validateTransformResult, validateZodiacResult } from "../src/renderers/auxiliary/labResults";
import { projectAuxiliaryLabMountText } from "../src/ai/auxiliaryLabMountComputation";
import { buildTransformSnapshotContent } from "../src/renderers/auxiliary/labSnapshot";
import oracle from "./fixtures/ai-derived-lab-mount-text-v314.json";
import transformations from "../../rust/horosa-western/test-data/transform-v314.json";
import zodiacSystems from "../../rust/horosa-western/test-data/zodiac-systems-v314.json";

it("exports real north-node cusps without mutating drawing segment heads", () => {
  const raw:any = {kind:"nodeHouses",positions:[],rulers:[],golden:[],chart:{chart:{objects:[{id:"Sun",lon:4}],houses:[{id:"House1",lon:349,sign:"Pisces",signlon:19}]}}};
  const fixed = transformSnapshotChart(raw)!;
  expect(fixed.chart.houses[0]).toMatchObject({lon:19,sign:"Aries",signlon:19});
  expect(raw.chart.chart.houses[0]).toMatchObject({lon:349,sign:"Pisces",signlon:19});
  expect(transformSnapshotChart({...raw,kind:"inverted"})).toBe(raw.chart);
});

it("keeps every result table and relevant option in shared transform text", () => {
  const value:any = {kind:"vertical",chart:{chart:{objects:[],houses:[]}},coordinatesMoved:false,natalHorizon:true,
    positions:[{id:"Sun",natalLon:4,lon:180}],vertical:[{id:"Sun",declination:15,first:40,second:140,outside:false},{id:"Moon",outside:true}],
    rulers:[{house:1,ruler:"Mars",rulerRetro:null,coRuler:"Pluto",coRulerRetro:"Mars",nextRuler:null,inside:["Sun"],nearCusp:["Moon"]}],
    golden:[{lon:90,ratio:0.618,extra:0,near:["Sun"]}]};
  const text = transformSnapshotLines(value,readTransformSettings()).join("\n");
  for (const marker of ["[变换盘]","黄经是换算","出生时","两解 40.00° / 140.00°","出黄道带:月亮","宫头前 3° 月亮","黄金分割点 90.00°"]) expect(text).toContain(marker);
  expect(text).not.toContain("基准星:");
  expect(transformSnapshotLines({kind:"epoch",momentFailed:true} as any,readTransformSettings())).toEqual([]);
});

it("keeps the recorded reference latitude-aspect order through the complete transform snapshot", () => {
  const sample = transformations.cases.find(item => item.name === 'north-inverted')!;
  const original = validateTransformResult(sample.result);
  const reordered = structuredClone(original);
  const latitude = reordered.chart!.declParallel as { contraParallel: Record<string, string[]> };
  latitude.contraParallel = Object.fromEntries(Object.entries(latitude.contraParallel).reverse());
  const settings = { ...readTransformSettings(), kind: 'inverted' as const };

  const reference = buildTransformSnapshotContent(original, settings, sample.params);
  expect(reference.split('\n').filter(line => line.startsWith('相对 ')).length).toBeGreaterThan(5);
  expect(buildTransformSnapshotContent(reordered, settings, sample.params)).toBe(reference);
});

it("keeps constellation crossings, thirteen houses and the full year in the export text", () => {
  const raw:any = {version:"z13a",galacticCenter:266.5,wheel:[],houses13Cusps:[10],
    rows:[{id:"Moon",lon:10,conName:"猎户",onZodiac:false,versions:{z13a:{sign:"白羊",deg:1,equalDeg:2}},
      galactic:{sign:"巨蟹",deg:3},houses13:{house:2,fraction:0.5,deg:5}}],
    around:[{id:"Moon",last:{date:"-0044-03-01 00:00:00",fromName:"金牛"},next:{date:"-0044-03-03 00:00:00",toName:"双子"}}],
    year:[{id:"Sun",date:"-0044-04-01 00:00:00",fromName:"双鱼",toName:"白羊"}]};
  const text = zodiacSnapshotLines(raw).join("\n");
  for (const marker of ["十三星座 · 甲本","猎户(黄道外)","上次换星座:","下次换星座:","十三宫","2 宫","15.0°","一年跨界","-0044-04-01"]) expect(text).toContain(marker);
});

it("matches the pinned reference text for every recorded successful transform", () => {
  const cases = transformations.cases.filter(item => 'chart' in item.result);
  expect(cases.map(item => item.name).sort()).toEqual(Object.keys(oracle.transform).sort());
  for (const { name, params, result } of cases) {
    const chart = validateTransformResult(result);
    const defaults = readTransformSettings();
    const settings = {
      ...defaults,
      kind: chart.kind as typeof defaults.kind,
      planet: (params.transformPlanet ?? defaults.planet) as typeof defaults.planet,
      shift: Boolean(Number(params.transformShift)),
      house: Number(params.transformHouse ?? defaults.house),
      variant: (params.transformVariant ?? defaults.variant) as typeof defaults.variant,
    };
    const text = transformSnapshotLines(chart, settings).join("\n");
    const projected = projectAuxiliaryLabMountText("transformchart", text);
    let comparable = projected;
    if (chart.kind === "analogDeclinationBack") {
      // The reference description says to add. The reference calculation subtracts.
      const corrected = "按黄经所在象限的基底减去 |赤纬|；基底依次为 180°、90°、360°、270°。";
      expect(projected).toContain(corrected);
      comparable = projected.replace(corrected, "按黄经所在象限的基底加 |赤纬|:基底依次是 180°、90°、360°、270°。");
    }
    expect(createHash("sha256").update(comparable).digest("hex"), name).toBe(oracle.transform[name as keyof typeof oracle.transform]);
  }
});

it("matches the pinned reference text for all recorded zodiac versions and boundary cases", () => {
  expect(zodiacSystems.cases.map(item => item.name).sort()).toEqual(Object.keys(oracle.zodiac).sort());
  for (const { name, result } of zodiacSystems.cases) {
    const text = zodiacSnapshotLines(validateZodiacResult(result)).join("\n");
    const projected = projectAuxiliaryLabMountText("zodiacsystems", text);
    expect(createHash("sha256").update(projected).digest("hex"), name).toBe(oracle.zodiac[name as keyof typeof oracle.zodiac]);
  }
});

it("accepts explicit unsolved moments but rejects incomplete or non-finite successful results", () => {
  expect(validateTransformResult({kind:"epoch",momentFailed:true})).toMatchObject({momentFailed:true});
  expect(() => validateTransformResult({kind:"inverted",chart:{chart:{objects:[],houses:[]}},positions:[],rulers:[],golden:[]})).toThrow();
  expect(() => validateZodiacResult({version:"z13a",wheel:[{sign:"白羊",start:0,length:NaN}],rows:[],around:[],year:[],houses13Cusps:[],galacticCenter:266})).toThrow();
});
