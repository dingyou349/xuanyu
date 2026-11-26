import { chooseSelectOption } from "./helpers/select";
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import { APPLE_HIG_CONFIG, TECHNIQUE_HIG_THEMES } from "../src/theme/appleHigConfig";
import {
  XQSwitch,
  XQCheckbox,
  XQSegmentedControl,
  XQFilterPill,
  XQSelect,
} from "../src/components/xq-ui";

import { AstroDateTimeLocationSection } from "../src/renderers/astroSettings/AstroDateTimeLocationSection";
import { AstroDisplayStyleSection } from "../src/renderers/astroSettings/AstroDisplayStyleSection";
import { AstroStarSelectionSection } from "../src/renderers/astroSettings/AstroStarSelectionSection";
import { DEFAULT_ASTRO_SETTINGS } from "../src/renderers/astroSettings/astroSettingsConstants";
import { ShuSuanOptionsPanel } from "../src/renderers/shusuan/ShuSuanOptionsPanel";
import { LingQiSettingsPanel } from "../src/renderers/lingqi/LingQiSettingsPanel";
import { TarotSidebarSettings } from "../src/renderers/tarot/TarotSidebarSettings";

describe("XQ HIG Design Tokens & Configuration", () => {
  it("provides comprehensive XQ HIG design tokens and metrics", () => {
    expect(APPLE_HIG_CONFIG.radii.squircle).toBe("8px");
    expect(APPLE_HIG_CONFIG.radii.capsule).toBe("9999px");
    expect(APPLE_HIG_CONFIG.radii.card).toBe("16px");
    expect(APPLE_HIG_CONFIG.radii.sheet).toBe("24px");
    expect(APPLE_HIG_CONFIG.motion.spring).toContain("cubic-bezier");
    expect(APPLE_HIG_CONFIG.colors.systemBlue).toBe("#0a84ff");
    expect(APPLE_HIG_CONFIG.colors.systemGreen).toBe("#30d158");
  });

  it("covers all core astrology & metaphysics techniques in TECHNIQUE_HIG_THEMES", () => {
    expect(TECHNIQUE_HIG_THEMES.astrology.accent).toBeDefined();
    expect(TECHNIQUE_HIG_THEMES.bazi.accent).toBeDefined();
    expect(TECHNIQUE_HIG_THEMES.ziwei.accent).toBeDefined();
    expect(TECHNIQUE_HIG_THEMES.qizheng.accent).toBeDefined();
    expect(TECHNIQUE_HIG_THEMES.tarot.accent).toBeDefined();
    expect(TECHNIQUE_HIG_THEMES.shusuan.accent).toBeDefined();
    expect(TECHNIQUE_HIG_THEMES.lingqi.accent).toBeDefined();
  });
});

describe("XQ HIG UI Component Suite", () => {
  it("XQSwitch renders correctly, supports clicks, and respects disabled state", () => {
    const handleChange = vi.fn();
    const { rerender } = render(
      <XQSwitch
        checked={false}
        onChange={handleChange}
        label="即时排盘"
        subtitle="参数微调时立即重绘"
        tone="cyan"
      />
    );

    const switchBtn = screen.getByRole("switch");
    expect(switchBtn).toHaveAttribute("aria-checked", "false");
    expect(screen.getByText("即时排盘")).toBeInTheDocument();
    expect(screen.getByText("参数微调时立即重绘")).toBeInTheDocument();

    fireEvent.click(switchBtn);
    expect(handleChange).toHaveBeenCalledWith(true);

    rerender(
      <XQSwitch
        checked={true}
        onChange={handleChange}
        disabled={true}
        label="即时排盘"
      />
    );
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("switch"));
    // Disabled switch should not trigger onChange
    expect(handleChange).toHaveBeenCalledTimes(1);
  });

  it("XQCheckbox renders Squircle shape and triggers onChange", () => {
    const handleChange = vi.fn();
    render(
      <XQCheckbox
        checked={false}
        onChange={handleChange}
        label="木星 Jupiter"
        tone="gold"
      />
    );

    const checkbox = screen.getByRole("checkbox");
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText("木星 Jupiter")).toBeInTheDocument();

    fireEvent.click(checkbox);
    expect(handleChange).toHaveBeenCalledWith(true);
  });

  it("XQSegmentedControl switches active segment with XQ physics", () => {
    const handleChange = vi.fn();
    render(
      <XQSegmentedControl
        value="single"
        onChange={handleChange}
        options={[
          { value: "single", label: "单盘" },
          { value: "multi", label: "多盘" },
        ]}
      />
    );

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(radios[0]).toHaveAttribute("aria-checked", "true");
    expect(radios[1]).toHaveAttribute("aria-checked", "false");

    fireEvent.click(radios[1]);
    expect(handleChange).toHaveBeenCalledWith("multi");
  });

  it("XQFilterPill toggles filter state with status dot and tone", () => {
    const handleChange = vi.fn();
    render(
      <XQFilterPill
        checked={true}
        onChange={handleChange}
        label="吉神"
        colorTone="gold"
        icon="✦"
      />
    );

    const pill = screen.getByRole("checkbox");
    expect(pill).toHaveAttribute("aria-checked", "true");
    expect(pill.className).toContain("is-active");

    fireEvent.click(pill);
    expect(handleChange).toHaveBeenCalledWith(false);
  });

  it("XQSelect renders options and preserves numeric or string values", () => {
    const handleChange = vi.fn();
    render(
      <XQSelect
        label="分宫制"
        value={1}
        onChange={handleChange}
        options={[
          { value: 1, label: "Alcabitius" },
          { value: 0, label: "Whole Sign" },
        ]}
      />
    );

    expect(screen.getByRole("combobox", { name: "分宫制" })).toHaveTextContent("Alcabitius");
    chooseSelectOption("分宫制", "Whole Sign");
    expect(handleChange).toHaveBeenCalledWith(0);
  });
});

describe("Technique Panels XQ HIG Integration", () => {
  it("AstroDateTimeLocationSection renders XQSwitch and XQSegmentedControl", () => {
    const mockUpdate = vi.fn();
    render(
      <AstroDateTimeLocationSection
        settings={{
          ...DEFAULT_ASTRO_SETTINGS,
          mode: "single",
          realtime: true,
          stepSize: "10m",
          terms: "egyptian",
          zodiacal: 0,
          hsys: 1,
          showPlanets: true,
          showHouses: true,
          showBounds: false,
          fastSwitch: false,
          showAspectLines: true,
          showAngles: true,
          showDegrees: true,
        }}
        updateSetting={mockUpdate}
        dateTime="2000-01-01 12:00:00"
        onDateTimeChange={vi.fn()}
        cityName="北京市"
        onChooseLocation={vi.fn()}
        lat={39.9}
        lon={116.4}
        onStepTime={vi.fn()}
        onSetNow={vi.fn()}
        onTriggerRecalc={vi.fn()}
      />
    );

    expect(screen.getByRole("switch", { name: "即时排盘" })).toBeInTheDocument();
    const modeRadios = screen.getAllByRole("radio");
    expect(modeRadios).toHaveLength(2);
    expect(modeRadios[0]).toHaveTextContent("单盘");
  });

  it("AstroDisplayStyleSection renders XQSelect and XQFilterPills", () => {
    const mockUpdate = vi.fn();
    render(
      <AstroDisplayStyleSection
        settings={{
          ...DEFAULT_ASTRO_SETTINGS,
          ringStyle: "current",
          wheelStyle: "classic",
          showPlanets: true,
          showHouses: true,
          showBounds: false,
          fastSwitch: false,
          showAspectLines: true,
          showAngles: true,
          showDegrees: true,
        }}
        updateSetting={mockUpdate}
      />
    );

    expect(screen.getByLabelText("外环样式")).toBeInTheDocument();
    expect(screen.getByLabelText("盘面美术")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "相位线" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "四角" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "度数" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "界限" })).toBeInTheDocument();
  });

  it("AstroStarSelectionSection renders XQCheckbox for stars", () => {
    const mockUpdate = vi.fn();
    render(
      <AstroStarSelectionSection
        settings={{
          ...DEFAULT_ASTRO_SETTINGS,
          visibleStars: ["Sun", "Moon", "Mars"],
        }}
        updateSetting={mockUpdate}
      />
    );

    const disclosure = screen.getByRole("button", { name: /星曜勾选/ });
    expect(disclosure).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(disclosure);

    expect(screen.getByRole("checkbox", { name: /太阳/ })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /月亮/ })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /火星/ })).toBeInTheDocument();
  });

  it("ShuSuanOptionsPanel renders XQSegmentedControl, XQSelect, and XQSwitch", () => {
    const mockSetGender = vi.fn();
    const mockSetAdopted = vi.fn();
    render(
      <ShuSuanOptionsPanel
        gender="male"
        setGender={mockSetGender}
        method="扣入法"
        setMethod={vi.fn()}
        sect="南派(岭南)"
        setSect={vi.fn()}
        keSystem="清八刻"
        setKeSystem={vi.fn()}
        kePhase="初刻"
        setKePhase={vi.fn()}
        twinOption="不分"
        setTwinOption={vi.fn()}
        adopted={false}
        setAdopted={mockSetAdopted}
      />
    );

    expect(screen.getByRole("radio", { name: "男命" })).toBeInTheDocument();
    expect(screen.getByLabelText("核心演算法")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "过房 / 养子" })).toBeInTheDocument();
  });

  it("LingQiSettingsPanel renders the shared switch, segmented controls and checkboxes", () => {
    const mockSetManual = vi.fn();
    render(
      <LingQiSettingsPanel
        moment={{ date: "2026-01-01", time: "12:00:00", zone: "+08:00", cityName: "" }}
        onMomentChange={vi.fn()}
        seedMode="random"
        setSeedMode={vi.fn()}
        manualSeed=""
        setManualSeed={vi.fn()}
        lastSeed=""
        cast={vi.fn()}
        lock={vi.fn()}
        pending={false}
        hasReading={false}
        manualMode={false}
        setManualMode={mockSetManual}
        counts={[0, 0, 0]}
        setCount={vi.fn()}
        textMode="simplified"
        setTextMode={vi.fn()}
        visible={{ yan: true, he: true, chen: false, liu: false, ke: true, shi: false }}
        setVisible={vi.fn()}
        question=""
        setQuestion={vi.fn()}
        category="general"
        setCategory={vi.fn()}
      />
    );

    expect(screen.getByRole("switch", { name: "手动摆棋" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "简体" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "颜注" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "何注" })).toBeInTheDocument();
  });

  it("TarotSidebarSettings renders XQSegmentedControl and XQCheckbox", () => {
    render(
      <TarotSidebarSettings
        castTime="2026-10-09 12:00:00"
        setCastTime={vi.fn()}
        stepSize="10m"
        setStepSize={vi.fn()}
        coords="120e00 · 30n00"
        adjustTime={vi.fn()}
        handleSetNow={vi.fn()}
        school="RWS"
        setSchool={vi.fn()}
        spreadMode="past_present_future"
        setSpreadMode={vi.fn()}
        cardStyle="symbol"
        setCardStyle={vi.fn()}
        allowReversed={true}
        setAllowReversed={vi.fn()}
        showAdvanced={true}
        setShowAdvanced={vi.fn()}
        hasBaseCard={false}
        setHasBaseCard={vi.fn()}
        hasCutCard={false}
        setHasCutCard={vi.fn()}
        majorCover={false}
        setMajorCover={vi.fn()}
        hasBlankCard={false}
        setHasBlankCard={vi.fn()}
      />
    );

    expect(screen.getByRole("radio", { name: "简约符号" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "逆位" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "显示进阶对应" })).toBeInTheDocument();
  });
});
