import React from "react";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";
import { buildAspectSections } from "../src/renderers/deck/astroAspectSource";

vi.mock("../src/ai/original/astro/astroSnapshotPersist", () => ({ saveAstroSnapshotForChart: vi.fn() }));

const buckets = (targets: string[]) => ({
  Applicative: targets.map((id, index) => ({ id, asp: 60, orb: index + 1 })),
  Exact: [], Separative: [], None: [], Obvious: [],
});
const result = {
  chart: {
    objects: ["Sun", "Moon", "Mercury", "Jupiter", "Pars Fortuna"].map(id => ({ id, lon: 0, signlon: 0 })),
    houses: [],
    antiscias: { antiscia: [["Sun", "Jupiter", 0.1], ["Mercury", "Jupiter", 0.2]], cantiscia: [] },
  },
  aspects: {
    // Deliberately reverse the reference's fixed source-star order.
    normalAsp: { Jupiter: buckets(["Sun"]), Moon: buckets(["Sun"]), Sun: buckets(["Moon", "Mercury", "Pars Fortuna"]) },
    immediateAsp: {
      Sun: [{ id: "Moon", asp: 60, orb: 1 }, { id: "Mercury", asp: 90, orb: 2 }],
      Moon: [{ id: "Sun", asp: 60, orb: 1 }, { id: "Moon", asp: 0, orb: 0 }],
    },
    signAsp: { Jupiter: [{ id: "Sun", asp: 60 }], Moon: [{ id: "Sun", asp: 60 }], Sun: [
      { id: "Moon", asp: 60 }, { id: "Mercury", asp: 90 }, { id: "Pars Fortuna", asp: 0 },
    ] },
  },
};
const globals = { onlyApplying: false, separatingOrbCap: 0, partileDef: "same_degree" };
afterEach(cleanup);

describe("相位页随星体显示选项变化", () => {
  it("按参考端顺序过滤双方、立即相位整行及映点任一端", () => {
    const vm = buildAspectSections(result, { ...globals, visibleStars: ["Sun", "Moon", "Pars Fortuna"], visibleLots: [] });
    expect(vm.standard.map(group => group.body)).toEqual(["Sun", "Moon"]);
    expect(vm.standard[0].rows.map(row => row.target)).toEqual(["Moon"]);
    expect(vm.immediate.map(row => row.body)).toEqual(["Moon"]);
    expect(vm.sign.map(group => group.body)).toEqual(["Sun", "Moon"]);
    expect(vm.sign[0].rows.map(row => row.target)).toEqual(["Moon"]);
    expect(vm.antiscia.antiscia.map(row => [row.source, row.target])).toEqual([["Sun", "Jupiter"]]);

    const withFortuna = buildAspectSections(result, { ...globals, visibleStars: ["Sun", "Moon", "Pars Fortuna"], visibleLots: ["Pars Fortuna"] });
    expect(withFortuna.standard[0].rows.map(row => row.target)).toEqual(["Moon", "Pars Fortuna"]);
    expect(withFortuna.sign[0].rows.map(row => row.target)).toEqual(["Moon", "Pars Fortuna"]);

    const none = buildAspectSections(result, { ...globals, visibleStars: [], visibleLots: [] });
    expect(none.standard).toEqual([]);
    expect(none.immediate).toEqual([]);
    expect(none.sign).toEqual([]);
    // Reference mapping points show all when both display sets are empty.
    expect(none.antiscia.antiscia).toHaveLength(2);
  });

  it("信息栏随星体选项变更立即更新相位表", () => {
    const chartData = { kind: "astrology", result };
    const { container, rerender } = render(<AstroInfoDeck chartData={chartData}
      settings={{ visibleStars: ["Sun", "Moon"], visibleLots: [] }} />);
    fireEvent.click(within(container).getByRole("tab", { name: "相位" }));
    const standard = () => within(container.querySelector('[aria-label="标准相位"]') as HTMLElement);
    expect(standard().getAllByText("月亮")).not.toHaveLength(0);
    expect(standard().queryByText("水星")).toBeNull();
    rerender(<AstroInfoDeck chartData={chartData}
      settings={{ visibleStars: ["Sun", "Mercury"], visibleLots: [] }} />);
    expect(standard().queryByText("月亮")).toBeNull();
    expect(standard().getByText("水星")).toBeVisible();
  });
});
