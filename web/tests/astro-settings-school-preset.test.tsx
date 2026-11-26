import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  AstroSettingsSidebar,
  DEFAULT_ASTRO_SETTINGS,
} from "../src/renderers/AstroSettingsSidebar";
import {
  SCHOOL_PRESETS,
  SCHOOL_PRESET_OPTIONS,
  SCHOOL_PRESET_DEFAULT,
  SCHOOL_PRESET_CUSTOM,
  presetOf,
  normalizeSchoolPreset,
  currentSchoolPreset,
} from "../src/renderers/astroSettings/astroSchoolPresets";

/**
 * 「流派预设」下拉 —— 星阙原版 `AstroChartMain`「盘制与流派」面板同位同值移植。
 * 表 = `schoolPresets.js`(六档 + 自定)；选档一次性写入黄道/宫制/界/三分/点反转/区分缓冲/相位模型/点公式。
 */

const sample = {
  kind: "astrology",
  params: {
    date: "2000-01-01",
    time: "12:00:00",
    latitude: 39.9,
    longitude: 116.4,
    zone: "+08:00",
    hsys: 1,
    zodiacal: 0,
  },
  result: { chart: { objects: [] } },
};

describe("流派预设表（原版 schoolPresets.js 逐字移植）", () => {
  it("六档 + 自定，首项 Brennan、末项自定", () => {
    expect(SCHOOL_PRESET_OPTIONS.map((o) => o.label)).toEqual([
      "Brennan",
      "Valens",
      "Ptolemy",
      "Dykes",
      "Houlding",
      "Zoller",
      "自定",
    ]);
    expect(SCHOOL_PRESET_OPTIONS[0].value).toBe("brennan");
    expect(SCHOOL_PRESET_OPTIONS[SCHOOL_PRESET_OPTIONS.length - 1].value).toBe("custom");
    expect(SCHOOL_PRESET_DEFAULT).toBe("brennan");
  });

  it("各档八维取值与原版全等（锚定零回归）", () => {
    expect(SCHOOL_PRESETS.brennan).toMatchObject({
      zodiac: "tropical", hsys: 1, termsVariant: 0, tripSystem: "Dorothean",
      lotReversal: 1, sectBuffer: "geo", aspectModel: "whole", lotsDocReverse: 0,
    });
    expect(SCHOOL_PRESETS.valens.hsys).toBe(0);
    expect(SCHOOL_PRESETS.dykes).toMatchObject({ hsys: 0, aspectModel: "degree" });
    expect(SCHOOL_PRESETS.ptolemy).toMatchObject({
      hsys: 9, termsVariant: 1, tripSystem: "Ptolemaic", lotReversal: 0,
      sectBuffer: "ptolemy5", aspectModel: "degree", lotsDocReverse: 1,
    });
    expect(SCHOOL_PRESETS.houlding).toMatchObject({ hsys: 2, termsVariant: 1, aspectModel: "degree" });
    expect(SCHOOL_PRESETS.zoller).toMatchObject({ hsys: 1, aspectModel: "degree" });
  });

  it("presetOf：缺省维度补默认 → brennan；未知档 → brennan；aspectModel 区分 brennan/zoller", () => {
    expect(presetOf({ zodiac: "tropical", hsys: 1 })).toBe("brennan");
    expect(presetOf({ zodiac: "tropical", hsys: 1, aspectModel: "degree" })).toBe("zoller");
    expect(presetOf({ zodiac: "tropical", hsys: 0, aspectModel: "degree" })).toBe("dykes");
    expect(normalizeSchoolPreset("unknown")).toBe("brennan");
    expect(normalizeSchoolPreset(undefined)).toBe("brennan");
    expect(normalizeSchoolPreset(SCHOOL_PRESET_CUSTOM)).toBe(SCHOOL_PRESET_CUSTOM);
  });

  it("currentSchoolPreset：默认设置 → brennan；手动改宫制 → 自定", () => {
    expect(currentSchoolPreset(DEFAULT_ASTRO_SETTINGS)).toBe("brennan");
    expect(currentSchoolPreset({ ...DEFAULT_ASTRO_SETTINGS, hsys: 3 })).toBe(SCHOOL_PRESET_CUSTOM);
  });

  it("实际逐星容许度决定相位口径：默认、完整 moiety 或自定义", () => {
    const base = { hsys: 1, zodiacal: 0 };
    expect(currentSchoolPreset({ ...base, orbs: {} })).toBe("brennan");
    expect(currentSchoolPreset({ ...base, orbs: { Sun: 15, Venus: 8 } })).toBe("brennan");
    expect(currentSchoolPreset({ ...base, aspectModel: "whole", orbs: { Venus: 7 } })).toBe("zoller");
    expect(currentSchoolPreset({ ...base, orbs: { Venus: 6 } })).toBe("custom");
    expect(currentSchoolPreset({ ...base, orbs: { Venus: 7, Sun: 16 } })).toBe("custom");
  });
});

describe("流派预设下拉 · 同位渲染与选档落地", () => {
  it("下拉在「分制与界道」内、界道取值之前渲染，默认回显 Brennan", async () => {
    render(
      <AstroSettingsSidebar chartData={sample} settings={DEFAULT_ASTRO_SETTINGS} />,
    );
    const select = screen.getByRole("combobox", { name: "流派预设" });
    expect(select).toHaveTextContent("Brennan");
    fireEvent.click(select);
    await screen.findByRole("option", { name: "Brennan" });
    expect(screen.getAllByRole("option")).toHaveLength(7);
  });

  it("选「Ptolemy」一次性写入八维并触发原生重算", async () => {
    const onRecalculate = vi.fn();
    const onUpdateSettings = vi.fn();
    render(
      <AstroSettingsSidebar
        chartData={sample}
        settings={DEFAULT_ASTRO_SETTINGS}
        onRecalculate={onRecalculate}
        onUpdateSettings={onUpdateSettings}
      />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "流派预设" }));
    const ptolemy = await screen.findByRole("option", { name: "Ptolemy" });
    fireEvent.pointerDown(ptolemy, { pointerType: "mouse" });
    fireEvent.click(ptolemy);

    expect(onUpdateSettings).toHaveBeenCalledWith(
      expect.objectContaining({
        schoolPreset: "ptolemy",
        zodiacal: 0,
        hsys: 9,
        termsVariant: 1,
        triplicity: "Ptolemaic",
        lotReversal: 0,
        sectBuffer: "ptolemy5",
        lotsDocReverse: 1,
        aspectModel: "degree",
      }),
    );
    expect(onRecalculate).toHaveBeenCalledWith(
      expect.objectContaining({
        hsys: 9,
        zodiacal: 0,
        termsVariant: 1,
        triplicity: "Ptolemaic",
        lotReversal: 0,
        sectBuffer: "ptolemy5",
        lotsDocReverse: 1,
      }),
    );
  });

  it("选「自定」不做动作（派生显示态，无对应取值）", async () => {
    const onUpdateSettings = vi.fn();
    render(
      <AstroSettingsSidebar
        chartData={sample}
        settings={DEFAULT_ASTRO_SETTINGS}
        onUpdateSettings={onUpdateSettings}
      />,
    );
    const select = screen.getByRole("combobox", { name: "流派预设" });
    expect(select).toHaveTextContent("Brennan");
    fireEvent.click(select);
    const custom = await screen.findByRole("option", { name: "自定" });
    fireEvent.pointerDown(custom, { pointerType: "mouse" });
    fireEvent.click(custom);
    expect(onUpdateSettings).not.toHaveBeenCalled();
  });

  it("手动改宫制后回显「自定」（与预设档偏离）", () => {
    render(
      <AstroSettingsSidebar
        chartData={sample}
        settings={{ ...DEFAULT_ASTRO_SETTINGS, hsys: 2 }}
      />,
    );
    // hsys 2 = Houlding，但缺 termsVariant=1 等 → 未命中任何档 → 自定
    const select = screen.getByRole("combobox", { name: "流派预设" });
    expect(select).toHaveTextContent("自定");
  });

  it("非实时模式下选档仅写入设置、不重算", async () => {
    const onRecalculate = vi.fn();
    const onUpdateSettings = vi.fn();
    render(
      <AstroSettingsSidebar
        chartData={sample}
        settings={{ ...DEFAULT_ASTRO_SETTINGS, realtime: false }}
        onRecalculate={onRecalculate}
        onUpdateSettings={onUpdateSettings}
      />,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "流派预设" }));
    const valens = await screen.findByRole("option", { name: "Valens" });
    fireEvent.pointerDown(valens, { pointerType: "mouse" });
    fireEvent.click(valens);
    expect(onUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ schoolPreset: "valens" }));
    expect(onRecalculate).not.toHaveBeenCalled();
  });
});
