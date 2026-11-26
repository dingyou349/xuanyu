import React from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { VedicStudio } from "../src/renderers/vedic/VedicStudio";
import { buildIndiaSnapshot } from "../src/renderers/vedic/vedicAiSnapshot";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import moduleResults from "./fixtures/module-results.json";

// 印占本命盘是 AI 解读的主盘之一（原版 IndiaChartMain 的 build*SnapshotText 对应物）。
// 快照只能来自 Rust JyotishEngine 的原生结果字段；缺块必须显式「未取数」。
const fixture = (moduleResults as any).india;

beforeEach(() => {
  __resetAiSnapshots();
});

describe("印占本命盘 AI 快照（原生 jyotish 实算）", () => {
  it("快照取原生五支 / 当前大运 / 星曜宿位 / 岁差标注", () => {
    const snap = buildIndiaSnapshot(fixture);
    expect(snap?.id).toBe("india.chart");
    expect(snap!.text).toContain("星期一"); // panchanga.vara.label
    expect(snap!.text).toContain("Dhanishta"); // panchanga.nakshatra.name
    expect(snap!.text).toContain("土星"); // dasha.vimshottari.current.lord.label
    expect(snap!.text).toContain("2024-11-03"); // current.start
    expect(snap!.text).toContain("Gemini"); // chart.objects Jupiter 的原始宫位名
    expect(snap!.text).toContain("Lahiri"); // params.ayanamsaLabel
  });

  it("原生缺块如实标注未取数，不以任何估算补齐", () => {
    const partial = {
      chart: { objects: [{ id: "Jupiter", sign: "Gemini", signlon: 11.472948034769104 }], houses: [] },
      jyotish: {
        dasha: {
          vimshottari: {
            current: { lord: { label: "土星" }, start: "2024-11-03", end: "2043-11-04" },
          },
        },
      },
    };
    const snap = buildIndiaSnapshot(partial);
    expect(snap).not.toBeNull();
    expect(snap!.text).not.toContain("星期一");
    expect(snap!.text).toMatch(/五支：未取数/);
    expect(snap!.text).toMatch(/八分（SAV）：未取数/);
    expect(snap!.text).toContain("土星");
  });

  it("没有任何原生结果时不注册空快照", () => {
    expect(buildIndiaSnapshot({})).toBeNull();
    expect(buildIndiaSnapshot(null)).toBeNull();
    expect(buildIndiaSnapshot({ chart: {}, jyotish: {} })).toBeNull();
  });

  it("VedicStudio 挂载注册 india.chart、卸载注销", () => {
    const { unmount } = render(
      <VedicStudio
        chart={
          {
            params: { date: "2003-11-28", time: "16:30:25", cityName: "黄浦区" },
            result: { india: fixture },
          } as any
        }
      />,
    );
    const ids = collectAiSnapshots().map((s) => s.id);
    expect(ids).toContain("india.chart");
    const snap = collectAiSnapshots().find((s) => s.id === "india.chart")!;
    expect(snap.text).toContain("土星");
    unmount();
    expect(collectAiSnapshots().map((s) => s.id)).not.toContain("india.chart");
  });
});
