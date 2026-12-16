// @vitest-environment jsdom
import { describe, expect, it, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  countStudioViewModeOverrides,
  readDefaultStudioViewMode,
  readProTableDensity,
  readStudioViewMode,
  resetAllStudioViewModeOverrides,
  resetStudioPreferencesForTest,
  writeDefaultStudioViewMode,
  writeProTableDensity,
  writeStudioViewMode,
} from "../src/hooks/useStudioPreferences";
import { StudioProTable, StudioDeltaBadge } from "../src/components/workbench/StudioProTable";
import {
  buildDicePlainModel,
  buildDraconicPlainModel,
  buildHarmonicPlainModel,
  buildRelocationPlainModel,
} from "../src/renderers/auxiliary/auxPlainInsights";

describe("Phase 0 shared dual-persona preferences & StudioProTable", () => {
  beforeEach(() => {
    resetStudioPreferencesForTest();
  });

  it("inherits global default identity for un-overridden studios and preserves per-module overrides", () => {
    expect(readDefaultStudioViewMode()).toBe("plain");
    expect(readStudioViewMode("auxiliary")).toBe("plain");
    expect(readStudioViewMode("taiyi")).toBe("plain");

    writeDefaultStudioViewMode("pro");
    expect(readStudioViewMode("auxiliary")).toBe("pro");
    expect(readStudioViewMode("taiyi")).toBe("pro");
    expect(readStudioViewMode("space")).toBe("pro");

    // Override auxiliary explicitly to plain; taiyi continues inheriting global pro
    writeStudioViewMode("auxiliary", "plain");
    expect(readStudioViewMode("auxiliary")).toBe("plain");
    expect(readStudioViewMode("taiyi")).toBe("pro");
    expect(countStudioViewModeOverrides()).toBe(1);

    resetAllStudioViewModeOverrides();
    expect(countStudioViewModeOverrides()).toBe(0);
    expect(readStudioViewMode("auxiliary")).toBe("pro");
  });

  it("persists shared pro table density preference", () => {
    expect(readProTableDensity()).toBe("compact");
    writeProTableDensity("dense");
    expect(readProTableDensity()).toBe("dense");
  });

  it("supports filtering, sorting, density toggle, and row cross-highlight selection in StudioProTable", () => {
    const onSelect = vi.fn();
    const rows = [
      { id: "Sun", label: "太阳", deg: 12.5, angular: true },
      { id: "Moon", label: "月亮", deg: 28.4, angular: false },
      { id: "Jupiter", label: "木星", deg: 4.93, angular: true },
    ];
    render(
      <StudioProTable
        title="测试星表"
        rows={rows}
        getRowKey={(r) => r.id}
        getHighlightKey={(r) => r.id}
        selectedKey="Sun"
        onSelectRow={onSelect}
        searchable
        filters={[{ key: "ang", label: "仅看角化", predicate: (r) => r.angular }]}
        columns={[
          { key: "label", header: "星体", nowrap: true, searchValue: (r) => r.label, render: (r) => r.label },
          {
            key: "deg",
            header: "度数",
            numeric: true,
            sortable: true,
            sortValue: (r) => r.deg,
            render: (r) => `${r.deg.toFixed(2)}°`,
          },
          {
            key: "tag",
            header: "状态",
            nowrap: true,
            render: (r) => (r.angular ? <StudioDeltaBadge tone="angular">角化</StudioDeltaBadge> : "—"),
          },
        ]}
        testId="pro-table-test"
      />,
    );

    expect(screen.getByText("3 项")).toBeTruthy();

    // Filter chip narrows rows
    fireEvent.click(screen.getByRole("checkbox", { name: /仅看角化/ }));
    expect(screen.getByText("2 / 3 项")).toBeTruthy();

    // Sort ascending by degree puts 4.93° (木星) before 12.50° (太阳)
    fireEvent.click(screen.getByRole("button", { name: /度数/ }));
    const bodyRows = screen.getAllByRole("row").slice(1);
    expect(bodyRows[0]?.textContent).toContain("木星");
    expect(bodyRows[0]?.textContent).toContain("4.93°");

    // Clicking row fires cross-highlight callback
    fireEvent.click(bodyRows[0]!);
    expect(onSelect).toHaveBeenCalledWith(rows[2], "Jupiter");

    // Density toggle switches compact -> dense
    fireEvent.click(screen.getByRole("button", { name: "标准" }));
    expect(screen.getByTestId("pro-table-test").getAttribute("data-pro-density")).toBe("dense");
  });
});

describe("Batch 1 auxiliary plain-mode insights (data honesty & classical accuracy)", () => {
  it("prompts user honestly when relocation coordinates equal birth coordinates", () => {
    const natal = {
      result: {
        chart: {
          isDiurnal: true,
          objects: [
            { id: "Asc", lon: 124.93, sign: "Leo", signlon: 4.93 },
            { id: "MC", lon: 27.65, sign: "Aries", signlon: 27.65 },
            { id: "Sun", lon: 125.5, sign: "Leo", signlon: 5.5, house: 1 },
          ],
        },
      },
    };
    const model = buildRelocationPlainModel({
      natalChart: natal,
      relocChart: natal.result,
      birthLat: 39.9,
      birthLon: 116.4,
      targetLat: 39.9,
      targetLon: 116.4,
    });
    expect(model.actionHint?.buttonLabel).toBe("选择目标城市");
    expect(model.highlights.some((h) => h.id === "reloc-unmoved")).toBe(true);
  });

  it("detects angularized planets, angle sign shift, and sect flip when relocated", () => {
    const natal = {
      result: {
        chart: {
          isDiurnal: true,
          objects: [
            { id: "Asc", lon: 124.93, sign: "Leo", signlon: 4.93 },
            { id: "MC", lon: 27.65, sign: "Aries", signlon: 27.65 },
            { id: "Jupiter", lon: 271.2, sign: "Capricorn", signlon: 1.2, house: 6 },
          ],
        },
      },
    };
    const reloc = {
      chart: {
        isDiurnal: false,
        objects: [
          { id: "Asc", lon: 182.0, sign: "Libra", signlon: 2.0 },
          { id: "MC", lon: 270.0, sign: "Capricorn", signlon: 0.0 },
          { id: "Jupiter", lon: 271.2, sign: "Capricorn", signlon: 1.2, house: 10 },
        ],
      },
    };
    const model = buildRelocationPlainModel({
      natalChart: natal,
      relocChart: reloc,
      birthLat: 39.9,
      birthLon: 116.4,
      targetLat: 51.5,
      targetLon: -0.12,
      placeName: "伦敦",
    });
    expect(model.actionHint).toBeUndefined();
    expect(model.highlights.some((h) => h.id === "ang-Jupiter-MC")).toBe(true);
    expect(model.highlights.some((h) => h.id === "reloc-sect-flip")).toBe(true);
    expect(model.headline).toContain("伦敦");
  });

  it("builds accurate harmonic H5, draconic, and uncast/cast dice plain models", () => {
    const h5 = buildHarmonicPlainModel({
      harmonic: 5,
      positions: [{ id: "Sun", natalLon: 10, lon: 50, sign: "Taurus", signlon: 20 }],
      conjunctions: [{ a: "Sun", b: "Venus", orb: 0.32 }],
    });
    expect(h5.headline).toContain("H5 创造才华");
    expect(h5.highlights[0]?.badge).toContain("0.32°");

    const drac = buildDraconicPlainModel({
      nodeLon: 15.5,
      isTrueNode: true,
      houseMode: "whole",
      natalChart: { result: { chart: { objects: [{ id: "Sun", lon: 120, sign: "Leo", signlon: 0 }] } } },
      positions: [
        { id: "Sun", natalLon: 120, lon: 104.5, sign: "Cancer", signlon: 14.5 },
        { id: "Moon", natalLon: 200, lon: 184.5, sign: "Libra", signlon: 4.5 },
      ],
      conjunctions: [],
    });
    expect(drac.headline).toContain("巨蟹");
    expect(drac.lead).toContain("真交点");

    const uncastDice = buildDicePlainModel({ rolled: null, question: "" });
    expect(uncastDice.actionHint?.buttonLabel).toBe("立即投掷");

    const castDice = buildDicePlainModel({
      rolled: { planet: "Venus", sign: "Gemini", house: 9, chart: { chart: { objects: [] } } },
      question: "合作进展如何",
    });
    expect(castDice.headline).toContain("金星");
    expect(castDice.headline).toContain("双子");
    expect(castDice.headline).toContain("第 10 宫");
  });
});
