// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAgentContextStore } from "../src/ai/agent/agentContextStore";
import {
  mergeOverviewTechnique,
  mergePrecomputeOrchestration,
  pruneUnselectedOverviewPlaceholders,
  removeOverviewTechnique,
} from "../src/ai/agent/overviewHydrator";
import {
  AGENT_TECHNIQUE_POLICY_STORAGE_KEY,
  OVERVIEW_EXTENSIONS_STORAGE_KEY,
  loadAgentTechniquePolicy,
  loadOverviewExtensionKeys,
  saveAgentTechniquePolicy,
  saveOverviewExtensionKeys,
} from "../src/ai/agent/overviewPreferences";
import type { OrchestrationResult } from "../src/ai/agent/types";
import { AgentStageSidebar } from "../src/ai/hub/AgentStageSidebar";
import type { UserProfile } from "../src/profile/profileManager";
import type { Chart } from "../src/types";

const PROFILE_A: UserProfile = {
  id: "self-a",
  name: "甲命主",
  gender: "male",
  date: "1990-01-01",
  time: "12:00:00",
  zone: "+08:00",
  latitude: 30,
  longitude: 120,
  cityName: "杭州",
  createdAt: 1,
  updatedAt: 1,
};

const PROFILE_B: UserProfile = {
  ...PROFILE_A,
  id: "self-b",
  name: "乙命主",
  date: "1994-06-15",
  time: "09:30:00",
};

const MOCK_BAZI_CHART = {
  kind: "bazi",
  name: "甲命主",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
  result: { fourColumns: {} },
} as unknown as Chart;

const MOCK_QIMEN_CHART = {
  kind: "qimen",
  name: "奇门遁甲·即时起课",
  params: { date: "2026-12-14", time: "08:00:00" },
  result: { ju: "阴遁一局下元", pan: { juText: "阴遁一局下元" } },
} as unknown as Chart;

const MOCK_ASTRO_CHART = {
  kind: "astrology",
  name: "甲命主",
  params: { date: "1990-01-01", time: "12:00:00" },
  result: { chart: { objects: [], houses: [] } },
} as unknown as Chart;

function makeOrchestration(overrides?: Partial<OrchestrationResult>): OrchestrationResult {
  return {
    plan: {
      intent: "comprehensive_natal",
      intentLabel: "全景命盘总览",
      serviceMode: "multi_synthesis",
      recommendedTechniques: [],
      needsSelfBirth: true,
      needsPartnerBirth: false,
      needsInstantCase: false,
      primaryStageKind: "bazi",
      followupHints: [],
      source: "local",
    },
    steps: [],
    groundedFacts: [
      { key: "bazi", label: "四柱八字", status: "computed", summary: "八字实算", sourceSignature: "s1", kind: "bazi" },
      { key: "dayun", label: "大运流年", status: "computed", summary: "大运实算", sourceSignature: "s1", kind: "bazi" },
    ],
    projection: {
      primaryKind: "bazi",
      primaryChart: MOCK_BAZI_CHART,
      secondaryCharts: { bazi: MOCK_BAZI_CHART },
    },
    actions: {},
    computedAt: 1,
    subjectSignature: "sig",
    ...overrides,
  };
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Multi-Dimension Overview & Strategy Persistence", () => {
  it("persists overview extension selections, preserves explicit empty selection, and sanitizes corrupt values", () => {
    expect(loadOverviewExtensionKeys()).toEqual(["natal"]);

    const saved = saveOverviewExtensionKeys(["natal", "qimen", "india", "qimen", "invalid_unknown"]);
    expect(saved).toEqual(["natal", "qimen", "vedic"]);
    expect(loadOverviewExtensionKeys()).toEqual(["natal", "qimen", "vedic"]);

    // Explicit empty selection must stay empty rather than resetting to default ["natal"]
    expect(saveOverviewExtensionKeys([])).toEqual([]);
    expect(loadOverviewExtensionKeys()).toEqual([]);

    localStorage.setItem(OVERVIEW_EXTENSIONS_STORAGE_KEY, "{broken-json");
    expect(loadOverviewExtensionKeys()).toEqual(["natal"]);
  });

  it("persists AgentTechniquePolicy across createAgentContextStore reloads", () => {
    expect(loadAgentTechniquePolicy()).toEqual({ mode: "auto", customKeys: [] });

    const store1 = createAgentContextStore({ selfProfile: PROFILE_A });
    store1.setTechniquePolicy({ mode: "custom", customKeys: ["bazi", "qimen", "bazi"] });

    expect(JSON.parse(localStorage.getItem(AGENT_TECHNIQUE_POLICY_STORAGE_KEY) || "null")).toEqual({
      mode: "custom",
      customKeys: ["bazi", "qimen"],
    });

    // Simulate page refresh with a brand new store instance
    const store2 = createAgentContextStore({ selfProfile: PROFILE_A });
    expect(store2.getSnapshot().techniquePolicy).toEqual({
      mode: "custom",
      customKeys: ["bazi", "qimen"],
    });

    saveAgentTechniquePolicy({ mode: "custom", customKeys: [] });
    expect(loadAgentTechniquePolicy()).toEqual({ mode: "auto", customKeys: [] });
  });

  it("removes an extension cleanly without dropping core bazi/dayun and merges precompute without clobbering early extensions", () => {
    let state: OrchestrationResult | null = makeOrchestration();
    state = mergeOverviewTechnique(state, {
      nextFact: {
        key: "qimen",
        label: "奇门遁甲",
        status: "computed",
        summary: "阴遁一局下元",
        sourceSignature: "qm1",
        kind: "qimen",
      },
      chart: MOCK_QIMEN_CHART,
      kind: "qimen",
      mode: "instant",
    });
    expect(state.groundedFacts.map((f) => f.key)).toEqual(["bazi", "dayun", "qimen"]);
    expect(state.projection.secondaryCharts.qimen).toBeTruthy();

    // Early hydration preserved when precompute finishes afterwards
    const precomputed = makeOrchestration({
      groundedFacts: [
        { key: "bazi", label: "四柱八字", status: "computed", summary: "八字实算", sourceSignature: "s1", kind: "bazi" },
        { key: "natal", label: "西洋占星", status: "missing", summary: "待排盘", sourceSignature: "", kind: "astrology" },
        { key: "dayun", label: "大运流年", status: "computed", summary: "大运实算", sourceSignature: "s1", kind: "bazi" },
      ],
    });
    const merged = mergePrecomputeOrchestration(state, precomputed);
    expect(merged.groundedFacts.map((f) => f.key)).toEqual(["bazi", "natal", "dayun", "qimen"]);
    expect(merged.projection.secondaryCharts.qimen).toBe(MOCK_QIMEN_CHART);

    // Removing qimen drops fact & chart while keeping core bazi/dayun intact
    const removed = removeOverviewTechnique(merged, "qimen");
    expect(removed?.groundedFacts.map((f) => f.key)).toEqual(["bazi", "natal", "dayun"]);
    expect(removed?.projection.secondaryCharts.qimen).toBeUndefined();
    expect(removed?.projection.secondaryCharts.bazi).toBe(MOCK_BAZI_CHART);

    // Pruning unselected precompute placeholders strips uncomputed qimen/natal when unchecked, while keeping computed ones
    const withUnselectedPlaceholder = makeOrchestration({
      groundedFacts: [
        { key: "bazi", label: "四柱八字", status: "computed", summary: "八字实算", sourceSignature: "s1", kind: "bazi" },
        { key: "natal", label: "西洋占星", status: "missing", summary: "待排盘", sourceSignature: "", kind: "astrology" },
        { key: "qimen", label: "奇门遁甲", status: "missing", summary: "待排盘", sourceSignature: "", kind: "qimen" },
      ],
    });
    const pruned = pruneUnselectedOverviewPlaceholders(withUnselectedPlaceholder, ["vedic"]);
    expect(pruned?.groundedFacts.map((f) => f.key)).toEqual(["bazi"]);
  });

  it("auto-hydrates all saved extension keys on mount and profile switch, and wires toggle + card remove buttons", async () => {
    const onHydrate = vi.fn();
    const onToggle = vi.fn();
    const onRemove = vi.fn();

    const orch = makeOrchestration({
      groundedFacts: [
        { key: "bazi", label: "四柱八字", status: "computed", summary: "八字实算", sourceSignature: "s1", kind: "bazi" },
        { key: "natal", label: "西洋占星", status: "computed", summary: "太阳摩羯", sourceSignature: "a1", kind: "astrology" },
      ],
      projection: {
        primaryKind: "bazi",
        primaryChart: MOCK_BAZI_CHART,
        secondaryCharts: { bazi: MOCK_BAZI_CHART, astrology: MOCK_ASTRO_CHART },
      },
    });

    const { rerender } = render(
      <AgentStageSidebar
        activeProfile={PROFILE_A}
        orchestration={orch}
        activeStageKind="bazi"
        selectedExtensionKeys={["natal", "qimen", "vedic"]}
        onToggleExtension={onToggle}
        onRemoveExtension={onRemove}
        onHydrateTechnique={onHydrate}
        onFocusStage={vi.fn()}
        onOpenFullStudio={vi.fn()}
        onQuickStartTechnique={vi.fn()}
      />,
    );

    // natal is already computed, so mount should auto-hydrate qimen & vedic
    await waitFor(() => {
      expect(onHydrate).toHaveBeenCalledWith("qimen");
      expect(onHydrate).toHaveBeenCalledWith("vedic");
    });
    expect(onHydrate).not.toHaveBeenCalledWith("natal");

    // Extension shelf reflects persisted pressed state and toggles on click
    const shelf = within(screen.getByRole("region", { name: "扩展多维术数库" }));
    const natalToggle = shelf.getByRole("button", { name: /西洋占星/ });
    const qimenToggle = shelf.getByRole("button", { name: /奇门遁甲/ });
    const liuyaoToggle = shelf.getByRole("button", { name: /周易六爻/ });
    expect(natalToggle).toHaveAttribute("aria-pressed", "true");
    expect(qimenToggle).toHaveAttribute("aria-pressed", "true");
    expect(liuyaoToggle).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(natalToggle);
    expect(onToggle).toHaveBeenCalledWith("natal");

    // Extension card exposes top-right remove button, while core bazi card does not
    const removeAstroBtn = screen.getByRole("button", { name: "从概览移除西洋占星" });
    expect(screen.queryByRole("button", { name: "从概览移除四柱八字" })).toBeNull();
    fireEvent.click(removeAstroBtn);
    expect(onRemove).toHaveBeenCalledWith("natal");

    // Switching profile re-hydrates all persisted extension keys for the new profile
    onHydrate.mockClear();
    rerender(
      <AgentStageSidebar
        activeProfile={PROFILE_B}
        orchestration={makeOrchestration()}
        activeStageKind="bazi"
        selectedExtensionKeys={["natal", "qimen"]}
        onToggleExtension={onToggle}
        onRemoveExtension={onRemove}
        onHydrateTechnique={onHydrate}
        onFocusStage={vi.fn()}
        onOpenFullStudio={vi.fn()}
        onQuickStartTechnique={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(onHydrate).toHaveBeenCalledWith("natal");
      expect(onHydrate).toHaveBeenCalledWith("qimen");
    });
  });
});
