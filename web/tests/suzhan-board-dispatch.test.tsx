import React from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { SuzhanBoard } from "../src/renderers/suzhan/SuzhanBoard";
import { suzhanBoardSupport, su28MansionFacts } from "../src/platform/suzhan/adapters";
import { buildSuzhanFields } from "../src/platform/suzhan/fieldsAdapter";
import { Su28 } from "../src/platform/suzhan/Su28Helper.js";
import { chartTypeName, chartShapeName } from "../src/platform/suzhan/suzhanCore.js";

/**
 * 宿盘盘面分派：原版 SZChart.draw() 的「八种外盘 × 圆/方」全部随包，
 * 可绘的必须真画出 28 宿（svg 中真实落地宿名），缺后端 signsRA 的必须如实拦下。
 */

const BIRTH = { date: "2026-07-18", time: "08:20:00", zone: "+08:00", lon: "116e24", lat: "39n54" };
const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const OPTIONS = { szchart: 0, szshape: 1, doubingSu28: 0, houseStartMode: 0, hsys: 1, zodiacal: 0 };

function chart() {
  const step = 360 / 28;
  const fixedStarSu28 = Su28.map((name: string, i: number) => ({ name, ra: i * step, lon: i * step, sign: "Aries" }));
  const objects = ([["Sun", 100.5], ["Moon", 210.25], ["Mars", 12.25]] as Array<[string, number]>).map(([id, ra]) => ({
    id, name: id, ra, lon: ra, signlon: ra % 30, sign: "Aries", lonspeed: 1,
    su28: fixedStarSu28[Math.min(27, Math.floor(ra / step))].name, house: "House1",
  }));
  const pillar = (ganzi: string) => ({ ganzi, naying: "白蜡金", branch: { cell: ganzi.slice(1) } });
  return {
    objects,
    houses: Array.from({ length: 12 }, (_v, i) => ({ id: `House${i + 1}`, lon: i * 30, ra: i * 30, sign: "Aries" })),
    fixedStarSu28,
    signsRA: SIGNS.map((id, i) => ({ id, ra: i * 30, decl: 0 })),
    aspects: {},
    lots: [],
    nongli: {
      year: "二〇二六", month: "六月", day: "初五", leap: false,
      birth: "2026-07-18 08:20:00", solarTime: "2026-07-18 08:12:33",
      time: "庚辰",
      bazi: {
        year: pillar("丙午"), month: pillar("乙未"), day: pillar("庚辰"), time: pillar("庚辰"),
        guolaoGods: { ziGods: {} },
      },
    },
  };
}

const COMBOS = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((szchart) => [0, 1].map((szshape) => ({ szchart, szshape })));

describe("宿盘盘面 · 八种外盘 × 圆/方分派", () => {
  it("手机预览先按完整尺寸排版，再缩放画布，避免窄屏把文字挤在一起", () => {
    const dimension = function (this: SVGElement) { return this.style.width === "640px" ? 640 : 300; };
    Object.defineProperty(SVGElement.prototype, "clientWidth", { configurable: true, get: dimension });
    Object.defineProperty(SVGElement.prototype, "clientHeight", { configurable: true, get: dimension });
    try {
      const data = chart();
      const { container, unmount } = render(<SuzhanBoard chart={data} fields={buildSuzhanFields(BIRTH, OPTIONS)}
        szchart={1} szshape={1} size={640} fixedDrawSize />);
      const svg = container.querySelector<SVGSVGElement>("svg.suzhan-board-svg")!;
      expect(svg.getAttribute("viewBox")).toBe("0 0 640 640");
      expect(svg.style.width).not.toBe("640px");
      expect(svg.textContent).toContain("角");
      unmount();
    } finally {
      delete (SVGElement.prototype as any).clientWidth;
      delete (SVGElement.prototype as any).clientHeight;
    }
  });

  it("窄容器绘制后以实际坐标范围填满 SVG", () => {
    Object.defineProperty(SVGElement.prototype, "clientWidth", { configurable: true, get: () => 400 });
    Object.defineProperty(SVGElement.prototype, "clientHeight", { configurable: true, get: () => 400 });
    try {
      const data = chart();
      const { container, unmount } = render(
        <SuzhanBoard chart={data} fields={buildSuzhanFields(BIRTH, OPTIONS)} szchart={1} szshape={1} size={640} />,
      );
      expect(container.querySelector("svg.suzhan-board-svg")?.getAttribute("viewBox")).toBe("0 0 400 400");
      unmount();
    } finally {
      delete (SVGElement.prototype as any).clientWidth;
      delete (SVGElement.prototype as any).clientHeight;
    }
  });
  it("十二星座分区齐全时，八种外盘的圆形和方形盘都绘出实际宿名", () => {
    for (const combo of COMBOS) {
      const data = chart();
      const label = `${chartTypeName(combo.szchart)}·${chartShapeName(combo.szshape)}`;
      expect(suzhanBoardSupport(combo.szchart, combo.szshape, data).ok, label).toBe(true);
      const { container, unmount } = render(
        <SuzhanBoard chart={data} fields={buildSuzhanFields(BIRTH, { ...OPTIONS, ...combo })}
          szchart={combo.szchart} szshape={combo.szshape} planetDisplay={null} size={420} />,
      );
      const svg = container.querySelector("svg.suzhan-board-svg");
      expect(svg?.textContent, `${label} 缺少宿名`).toContain("角");
      expect(svg?.textContent, `${label} 缺少宿名`).toContain("轸");
      expect(svg?.innerHTML, `${label} 存在无效绘图坐标`).not.toMatch(/NaN|undefined/);
      unmount();
    }
  });

  it("只拦下依赖不完整十二星座分区的盘型，并保留其他方盘", () => {
    for (const signsRA of [undefined, [], chart().signsRA.slice(0, 11),
      chart().signsRA.map((row, i) => i === 4 ? { ...row, ra: null } : row),
      chart().signsRA.map((row, i) => i === 4 ? { ...row, id: "Aries" } : row),
      chart().signsRA.map((row, i) => i === 4 ? { ...row, ra: 90 } : row)]) {
      const data = { ...chart(), signsRA };
      expect(suzhanBoardSupport(0, 0, data)).toMatchObject({ ok: false, reason: expect.stringMatching(/signsRA/) });
      expect(suzhanBoardSupport(1, 1, data).ok).toBe(false);
      expect(suzhanBoardSupport(0, 1, data).ok).toBe(true);
    }
  });

  it("默认盘实际绘出传统星曜，指定星曜时只绘制所选对象", () => {
    for (const szshape of [0, 1]) {
      for (const planetDisplay of [null, [], ["Moon"]]) {
        const data = chart();
        const { container, unmount } = render(
          <SuzhanBoard chart={data} fields={buildSuzhanFields(BIRTH, { ...OPTIONS, szshape })}
            szchart={0} szshape={szshape} planetDisplay={planetDisplay} chartDisplay={[2]} size={420} />,
        );
        const labels = Array.from(container.querySelectorAll("svg.suzhan-board-svg text"), (node) => node.textContent);
        expect(labels, `盘型 ${szshape} 缺少月亮`).toContain("B");
        if (planetDisplay?.length) expect(labels, `盘型 ${szshape} 不应显示太阳`).not.toContain("A");
        else expect(labels, `盘型 ${szshape} 缺少太阳`).toContain("A");
        unmount();
      }
    }
  });

  it("方形盘按原版口径画入中心四柱/农历与宿名（真实数据驱动）", () => {
    const { container } = render(
      <SuzhanBoard
        chart={chart()}
        fields={buildSuzhanFields(BIRTH, OPTIONS)}
        szchart={0}
        szshape={1}
        size={420}
      />,
    );
    const text = container.querySelector("svg.suzhan-board-svg")?.textContent || "";
    expect(text).toContain("角");
    expect(text).toContain("四柱:丙午,乙未,庚辰,庚辰时");
  });

  it("二十八宿分布表与盘面同源：宿位分派走原版 Su28Chart.setupSuHouses", () => {
    const facts = su28MansionFacts(chart(), null, 0);
    expect(facts.length).toBe(28);
    const withPlanets = facts.filter((f) => f.planets.length > 0);
    expect(withPlanets.length).toBeGreaterThan(0);
    for (const fact of facts) {
      expect(fact.width!).toBeGreaterThan(0);
      for (const p of fact.planets) expect(p.su28).toBe(fact.name);
    }
  });
});
