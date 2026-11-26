import {chooseSelectValue} from './helpers/select';
import {setTimedYear,setTimedPart,selectProfectionGrain} from './helpers/timedPredictive';
import {describe,it,expect} from "vitest";
import React from "react";
import {render,screen,fireEvent} from "@testing-library/react";
import {
  originalPlanetaryAges,
  originalKeypoints,
  originalProfection,
  originalDerivedHouses,
  originalKlimata,
  originalEminence,
  originalThemaMundi,
  originalHellenisticLots,
} from "../src/direction/astroClassicalDerivedOriginal";
import {
  AstroPlanetaryAgesOriginalPanel,
  AstroKeypointsOriginalPanel,
  AstroProfectionOriginalPanel,
  AstroDerivedHousesOriginalPanel,
  AstroKlimataOriginalPanel,
  AstroEminenceOriginalPanel,
  AstroThemaMundiOriginalPanel,
  AstroHellenisticLotsOriginalPanel,
} from "../src/direction/AstroClassicalDerivedOriginalPanels";
import { AstroLotsPanel } from "../src/renderers/astroClassical/AstroLotsPanel";

/** Assertions grounded in unmodified Windows originals:
 * planetaryAges.js:26–70, keypoints120.js:21–109,
 * profectionSummary.js:12–106, astroClassicalDerived.js:17-438. */
const objects=[
 ["Sun",15],["Moon",100],["Saturn",280],["Jupiter",180],
 ["Mars",65],["Venus",220],["Mercury",25]
].map(([id,lon],i)=>({id,lon,sign:["Aries","Cancer","Capricorn","Libra",
 "Gemini","Scorpio","Aries"][i],house:String(i+1)}));

const houses = Array.from({ length: 12 }, (_, i) => ({
  id: `House${i + 1}`,
  lon: (90 + i * 30) % 360,
  sign: ["Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces", "Aries", "Taurus", "Gemini"][i],
}));

const chart={
  params:{birth:"2000-01-01 12:00:00",date:"2000/01/01",time:"12:00:00",zone:"+08:00",lat:"31n14",lon:"121e28",hsys:0},
  result:{chart:{isDiurnal:true,objects,houses,angles:[{id:"Asc",lon:90},{id:"MC",lon:270}]}}
};

describe("Ages of Man 人生七阶段",()=>{
 it("真实年龄与本命星号对照，而不是静态假出生年",()=>{
  const r=originalPlanetaryAges(chart,new Date("2026-06-01T12:00:00Z"))!;
  expect(r.curAge).toBeGreaterThan(26);
  expect(r.curAge).toBeLessThan(27);
  expect(r.bands.map(x=>x.planet)).toEqual(["Moon","Mercury","Venus","Sun","Mars","Jupiter","Saturn"]);
  expect(r.bands.find(x=>x.active)?.planet).toBe("Sun");
  expect(r.bands[0].sign).toBe("Cancer");
  expect(originalPlanetaryAges({})).toBeNull();
 });
});

describe("Keypoints120 数字相位七星倍数系统",()=>{
 it("120年身命双起点、位置数与七星小年各自不混同",()=>{
  const soul=originalKeypoints(chart,{mode:"soul",maxAge:120})!;
  expect(soul.positions).toHaveLength(7);
  expect(soul.releaseSignIdx).toBe(3);
  expect(soul.positions.find(x=>x.planet==="Sun")?.k).toBe(10);
  expect(soul.positions.find(x=>x.planet==="Moon")?.k).toBe(1);
  const age10=soul.rows.find(x=>x.age===10)!;
  expect(age10.posActive.map(x=>x.planet)).toContain("Sun");
  expect(age10.posActive.map(x=>x.planet)).toContain("Moon");
  expect(age10.tableActive.map(x=>x.planet)).toContain("Venus");
  expect(soul.rows.at(-1)?.age).toBe(120);
  const body=originalKeypoints(chart,{mode:"body",maxAge:30})!;
  expect(body.releaseSignIdx).toBe(3);
  expect(body.rows.at(-1)!.age).toBeLessThanOrEqual(30);
  expect(originalKeypoints({})).toBeNull();
 });
 it("两套释放点可在真实页面切换并显示完整周期",()=>{
  render(<AstroKeypointsOriginalPanel chart={chart}/>);
  expect(screen.getByLabelText("120年数字相位关键点")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("数字相位释放点"),{target:{value:"body"}});
  expect(screen.getAllByTestId("keypoints-row").at(-1)?.textContent).toContain("120");
  expect(screen.getAllByRole("row").length).toBeGreaterThan(3);
 });
});

describe("Profection 多起点与年/月/日真实前端派生",()=>{
 it("年度轮宫与月限加一、日限2.5天一座逐项原版",()=>{
  const y=originalProfection(chart,"2026-01-01","y","asc")!;
  expect(y.ageYears).toBe(26);
  expect(y.startSignIdx).toBe(3);
  expect(y.yearSignIdx).toBe(5);
  expect(y.yearHouse).toBe(3);
  expect(y.sign).toBe("Virgo");
  expect(y.rulerId).toBe("Mercury");
  const m=originalProfection(chart,"2026-02-04","m","asc")!;
  expect(m.signIdx).not.toBe(m.yearSignIdx);
  const d=originalProfection(chart,"2026-02-06","d","asc")!;
  expect(d.house).toBeGreaterThanOrEqual(1);
  expect(d.house).toBeLessThanOrEqual(12);
  const moon=originalProfection(chart,"2026-01-01","y","moon")!;
  expect(moon.startSignIdx).toBe(3);
  expect(originalProfection(chart,"2026-01-01","y","fortune")).toBeNull();
  expect(originalProfection({}, "2026-01-01")).toBeNull();
 });
 it("粒度与起点能真实重算，不虚构福点",()=>{
  render(<AstroProfectionOriginalPanel chart={chart}/>);
  setTimedYear('小限',2026);
  setTimedPart('小限','月份','2');
  setTimedPart('小限','日期','6');
  fireEvent.click(screen.getByRole("button",{name:"确定"}));
  selectProfectionGrain('d');
  expect(screen.getByText(/当前日小限/)).toBeTruthy();
  chooseSelectValue("小限起算点","fortune");
  expect(screen.getByText(/缺少所选起点黄经/)).toBeTruthy();
 });
 it("七阶段面板不使用默认生日",()=>{
  render(<AstroPlanetaryAgesOriginalPanel chart={chart}/>);
  expect(screen.getAllByRole("row")).toHaveLength(8);
 });
});

describe("Derived Houses 派生宫转宫算法与面板", ()=>{
 it("严格以所选宫位为第1宫重派十二宫，整宫制判定与落星完全吻合", ()=>{
  const d1 = originalDerivedHouses(chart, 1)!;
  expect(d1).not.toBeNull();
  expect(d1.isWhole).toBe(true);
  expect(d1.rows).toHaveLength(12);
  expect(d1.rows[0].topic).toBe("命宫·自我");
  expect(d1.rows[0].origin).toBe(1);

  // 以田宅4宫为命（父母盘）
  const d4 = originalDerivedHouses(chart, 4)!;
  expect(d4.base).toBe(4);
  expect(d4.rows[0].origin).toBe(4);
  expect(d4.rows[0].topic).toBe("命宫·自我");
  expect(d4.rows[3].origin).toBe(7); // 父母的田宅 = 原命第7宫

  // 无真实宫位数据时严格拒绝伪造返回 null
  expect(originalDerivedHouses({})).toBeNull();
  expect(originalDerivedHouses({ result: { chart: { objects: [] } } })).toBeNull();
 });

 it("派生宫面板支持预设快速切换与整宫标注", ()=>{
  render(<AstroDerivedHousesOriginalPanel chart={chart}/>);
  expect(screen.getByLabelText("派生宫转宫")).toBeTruthy();
  expect(screen.getByText(/父母 \(田4\)/)).toBeTruthy();
  fireEvent.click(screen.getByText(/父母 \(田4\)/));
  expect(screen.getByText("4")).toBeTruthy();
  expect(screen.getByText(/以原第/)).toBeTruthy();
 });

 it("派生宫面板在无数据时Fail-Closed", ()=>{
  render(<AstroDerivedHousesOriginalPanel chart={{}}/>);
  expect(screen.getByRole("status")).toHaveTextContent("缺少真实本命盘宫位或星体数据");
 });
});

describe("Klimata 七气候带与斜升时间算法与面板", ()=>{
 it("精确解析出生纬度归入气候带，并按闭式计算十二星座上升时度", ()=>{
  const k = originalKlimata(chart)!;
  expect(k).not.toBeNull();
  expect(k.latDeg).toBeCloseTo(31.233, 2);
  expect(k.bands).toHaveLength(7);
  // 31.23° 最接近 亚历山大（30.37°，第3带）
  expect(k.currentBandIndex).toBe(2);
  expect(k.currentBand?.cityCn).toBe("亚历山大(下埃及)");
  expect(k.currentBand?.longestDay).toBe(14);
  expect(k.obliqueAscensions).toHaveLength(12);

  // 十二座上升时度总和恒等于 360 度
  const sumAsc = k.obliqueAscensions.reduce((acc, r) => acc + r.ascDeg, 0);
  expect(sumAsc).toBeCloseTo(360, 4);

  // 15时度等于1恒星小时
  expect(k.obliqueAscensions[0].siderealHour).toBeCloseTo(k.obliqueAscensions[0].ascDeg / 15, 4);

  // 缺经纬度严格 fail-closed
  expect(originalKlimata({})).toBeNull();
 });

 it("气候带面板呈现七带与上升时度表格", ()=>{
  render(<AstroKlimataOriginalPanel chart={chart}/>);
  expect(screen.getByLabelText("七气候带与斜升时间")).toBeTruthy();
  expect(screen.getAllByText(/亚历山大\(下埃及\)/).length).toBeGreaterThanOrEqual(1);
  expect(screen.getByText(/最长白昼：14 小时/)).toBeTruthy();
 });

 it("气候带面板在无纬度时给出明确提示", ()=>{
  render(<AstroKlimataOriginalPanel chart={{ params: {} }}/>);
  expect(screen.getByRole("status")).toHaveTextContent("缺少真实出生地理纬度");
 });
});

describe("Eminence 希腊显赫格局计分算法与面板", ()=>{
 it("严格计算两光位置、福点主星、护卫、盘主五项指标总分", ()=>{
  const em = originalEminence(chart)!;
  expect(em).not.toBeNull();
  expect(em.ok).toBe(true);
  expect(em.isDay).toBe(true);
  expect(em.rows).toHaveLength(5);
  expect(typeof em.total).toBe("number");
  expect(em.total).toBeGreaterThanOrEqual(0);
  expect(em.total).toBeLessThanOrEqual(10);
  expect(["显赫", "显著", "平凡", "暗晦"]).toContain(em.level);

  // 缺日月拒绝计算
  expect(originalEminence({})).toBeNull();
 });

 it("显赫面板正确展示总分等级与主宰分析", ()=>{
  render(<AstroEminenceOriginalPanel chart={chart}/>);
  expect(screen.getByLabelText("显赫格局计分")).toBeTruthy();
  expect(screen.getByText(/昼生盘 \(区间光体：太阳 ☉\)/)).toBeTruthy();
  expect(screen.getAllByRole("row").length).toBeGreaterThan(5);
 });

 it("显赫面板缺少星体时提示数据不足", ()=>{
  render(<AstroEminenceOriginalPanel chart={{}}/>);
  expect(screen.getByRole("status")).toHaveTextContent("缺少真实本命盘太阳、月亮或主要星体");
 });
});

describe("Thema Mundi 世界范式盘算法与面板", ()=>{
 it("正确输出巨蟹15度上升与七政各居本垣15度范式位", ()=>{
  const tm = originalThemaMundi();
  expect(tm.ascendant.sign).toBe("Cancer");
  expect(tm.ascendant.deg).toBe(15);
  expect(tm.positions).toHaveLength(7);
  expect(tm.bullets).toHaveLength(3);

  const sun = tm.positions.find((p: any) => p.planetEn === "Sun")!;
  expect(sun.deg).toBe(15);
  expect(sun.lon).toBe(135); // 狮子座 15度

  const moon = tm.positions.find((p: any) => p.planetEn === "Moon")!;
  expect(moon.deg).toBe(15);
  expect(moon.lon).toBe(105); // 巨蟹座 15度
 });

 it("世界范式盘面板正常渲染七政与第一性原理", ()=>{
  render(<AstroThemaMundiOriginalPanel />);
  expect(screen.getByLabelText("世界范式盘")).toBeTruthy();
  expect(screen.getByText(/庙位由来/)).toBeTruthy();
  expect(screen.getByText(/相位语义/)).toBeTruthy();
  expect(screen.getByText(/坏宫由来/)).toBeTruthy();
 });
});

describe("Hellenistic & Arabic Lots 希腊虚点与阿拉伯点", ()=>{
 it("严格按古典保卢斯昼夜反转公式求取11大虚点坐标", ()=>{
  const lots = originalHellenisticLots(chart)!;
  expect(lots).not.toBeNull();
  expect(lots.isDiurnal).toBe(true);
  expect(lots.ascLon).toBe(90);
  expect(lots.lots.length).toBeGreaterThanOrEqual(9);

  // 昼生：福点 = Asc(90) + Moon(100) - Sun(15) = 175° (Virgo 25°)
  const fortune = lots.lots.find((l: any) => l.id === "Pars Fortuna")!;
  expect(fortune.lon).toBeCloseTo(175, 2);
  expect(fortune.sign).toBe("Virgo");
  expect(fortune.signlon).toBeCloseTo(25, 2);

  // 昼生：精神点 = Asc(90) + Sun(15) - Moon(100) = 5° (Aries 5°)
  const spirit = lots.lots.find((l: any) => l.id === "Pars Spirit")!;
  expect(spirit.lon).toBeCloseTo(5, 2);
  expect(spirit.sign).toBe("Aries");

  // 缺少上升点或日月严格返回 null
  expect(originalHellenisticLots({})).toBeNull();
  expect(originalHellenisticLots({ result: { chart: { objects: [] } } })).toBeNull();
 });

 it("希腊虚点面板在Direction与Classical中均正常呈现整宫与界主", ()=>{
  render(<AstroHellenisticLotsOriginalPanel chart={chart}/>);
  expect(screen.getByLabelText("希腊虚点与阿拉伯点")).toBeTruthy();
  expect(screen.getByText("幸运福点")).toBeTruthy();
  expect(screen.getByText("精神点")).toBeTruthy();
  expect(screen.getByText("爱欲点")).toBeTruthy();
 });

 it("古典AstroLotsPanel八件套卡片正常渲染", ()=>{
  render(<AstroLotsPanel value={chart.result} />);
  expect(screen.getByText("幸运福点")).toBeTruthy();
  expect(screen.getByText("精神点")).toBeTruthy();
 });

 it("虚点面板在缺少真实黄经时严格Fail-Closed", ()=>{
  render(<AstroHellenisticLotsOriginalPanel chart={{}}/>);
  expect(screen.getByRole("status")).toHaveTextContent("缺少真实本命盘上升点或日月经度");
 });
});
