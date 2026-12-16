import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as AstroConst from "../src/renderers/astroClassical/astroConst.js";
import { AstroColor as light } from "../src/renderers/astroClassical/astroColor0.js";
import { AstroColor as dark } from "../src/renderers/astroClassical/astroColor8.js";
import { subscribeAppearance } from "../src/platform/acg/appearance.js";
import UranianDial from "../src/renderers/germany/uranian/UranianDial.jsx";
import UranianModulusDial from "../src/renderers/germany/uranian/UranianModulusDial.jsx";
import UranianCosmogram from "../src/renderers/germany/uranian/UranianCosmogram.jsx";
import { SuzhanBoard } from "../src/renderers/suzhan/SuzhanBoard";
import { buildSuzhanFields } from "../src/platform/suzhan/fieldsAdapter";
import { Su28 } from "../src/platform/suzhan/Su28Helper.js";

const root = () => document.documentElement;
beforeEach(() => {
  root().setAttribute("data-horosa-appearance", "light");
  AstroConst.setColorTheme(0);
});
afterEach(() => {
  root().removeAttribute("data-horosa-appearance");
  AstroConst.setColorTheme(0);
});

function fixtureChart() {
  const step = 360 / 28;
  const fixedStarSu28 = Su28.map((name: string, index: number) => ({ name, ra: index * step, lon: index * step, sign: "Aries" }));
  const objects = [["Sun", 100.5], ["Moon", 210.25], ["Mars", 12.25]].map(([id, value]) => {
    const ra = Number(value);
    return { id, name: id, ra, lon: ra, signlon: ra % 30, sign: "Aries", lonspeed: 1,
      su28: fixedStarSu28[Math.min(27, Math.floor(ra / step))].name, house: "House1" };
  });
  const pillar = (ganzi: string) => ({ ganzi, naying: "白蜡金", branch: { cell: ganzi.slice(1) } });
  return { objects, houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, ra: i * 30, sign: "Aries" })),
    fixedStarSu28, aspects: {}, lots: [], nongli: { year: "二〇二六", month: "六月", day: "初五", leap: false,
      birth: "2026-07-18 08:20:00", solarTime: "2026-07-18 08:12:33", time: "庚辰",
      bazi: { year: pillar("丙午"), month: pillar("乙未"), day: pillar("庚辰"), time: pillar("庚辰"), guolaoGods: { ziGods: {} } } } };
}

describe("3.13.2 盘面跟随外观", () => {
  it("根属性被直接修改时，通知绘图前同步盘面调色板", async () => {
    const seen: Array<{ mode: string; stroke: string }> = [];
    const detach = subscribeAppearance((mode: string) => seen.push({ mode, stroke: AstroConst.AstroColor.Stroke }));
    root().setAttribute("data-horosa-appearance", "dark");
    await waitFor(() => expect(seen).toEqual([{ mode: "dark", stroke: dark.Stroke }]));
    root().setAttribute("data-horosa-appearance", "light");
    await waitFor(() => expect(seen).toEqual([{ mode: "dark", stroke: dark.Stroke }, { mode: "light", stroke: light.Stroke }]));
    detach();
  });

  it.each([
    ["量化折叠盘", UranianDial], ["量化模数盘", UranianModulusDial], ["量化宇宙图", UranianCosmogram],
  ])("%s 首次暗色绘制和后续明暗切换均使用对应星座颜色", async (label, Component) => {
    root().setAttribute("data-horosa-appearance", "dark");
    render(<Component base={90} size={420} points={[]} orb={1} />);
    const svg = screen.getByRole("img", { name: label as string });
    expect(svg.querySelector(`[data-zodiac-sign="Aries"] [fill="${dark.Aries}"]`)).not.toBeNull();
    root().setAttribute("data-horosa-appearance", "light");
    await waitFor(() => expect(svg.querySelector(`[data-zodiac-sign="Aries"] [fill="${light.Aries}"]`)).not.toBeNull());
    root().setAttribute("data-horosa-appearance", "dark");
    await waitFor(() => expect(svg.querySelector(`[data-zodiac-sign="Aries"] [fill="${dark.Aries}"]`)).not.toBeNull());
  });

  it("两个不同盘式的宿盘首次绘制与切换主题后均重画，且保留各自盘式", async () => {
    const chart = fixtureChart();
    const birth = { date: "2026-07-18", time: "08:20:00", zone: "+08:00", lon: "116e24", lat: "39n54" };
    const options = { szchart: 0, szshape: 1, doubingSu28: 0, houseStartMode: 0, hsys: 1, zodiacal: 0 };
    const fields = buildSuzhanFields(birth, options);
    root().setAttribute("data-horosa-appearance", "dark");
    render(<><SuzhanBoard chart={chart} fields={fields} szchart={0} szshape={1} size={420} />
      <SuzhanBoard chart={chart} fields={fields} szchart={2} szshape={1} size={420} /></>);
    const boards = screen.getAllByRole("img", { name: "宿盘（二十八宿宿占盘）" });
    const initial = boards.map((board) => board.textContent);
    for (const board of boards) expect(board).toHaveAttribute("stroke", dark.Stroke);
    expect(initial[0]).not.toEqual(initial[1]);
    root().setAttribute("data-horosa-appearance", "light");
    await waitFor(() => boards.forEach((board) => expect(board).toHaveAttribute("stroke", light.Stroke)));
    expect(boards.map((board) => board.textContent)).toEqual(initial);
    root().setAttribute("data-horosa-appearance", "dark");
    await waitFor(() => boards.forEach((board) => expect(board).toHaveAttribute("stroke", dark.Stroke)));
    expect(boards.map((board) => board.textContent)).toEqual(initial);
  });
});
