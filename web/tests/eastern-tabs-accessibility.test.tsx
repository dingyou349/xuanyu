import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { LiuYaoNativeBoard } from "../src/renderers/liuyao/LiuYaoNativeBoard";
import { LiuRenRightDeck } from "../src/renderers/liuren/LiuRenRightDeck";
import { buildLiurenPanels } from "../src/platform/liureng/panels";
import { QiMenProDeck, type QimenProTab } from "../src/renderers/qimen/QiMenProDeck";
import { PALACES_LUOSHU } from "../src/renderers/qimen/qimenConstants";
import type { PalaceEvaluation } from "../src/renderers/qimen/qimenEvaluator";

function desktopViewport() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("min-width"), media: query, onchange: null,
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
    addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function moveRight(list: HTMLElement, from: string, to: string) {
  const first = within(list).getByRole("tab", { name: from });
  const next = within(list).getByRole("tab", { name: to });
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowRight" });
  await waitFor(() => expect(document.activeElement).toBe(next));
  expect(next.getAttribute("aria-selected")).toBe("true");
  const panelId = next.getAttribute("aria-controls");
  expect(panelId).toBeTruthy();
  const panel = document.getElementById(panelId!);
  expect(panel?.getAttribute("role")).toBe("tabpanel");
  expect(panel?.getAttribute("aria-labelledby")).toBe(next.id);
}

describe("东方工作台页签键盘操作", () => {
  it("六爻桌面甲板方向键切换并关联当前面板", async () => {
    desktopViewport();
    render(<LiuYaoNativeBoard chart={{ kind: "guazhan", params: {
      date: "2026-10-17", time: "12:00:00", castMode: "manual", lines: "1,1,1,0,0,0", moving: "2",
    } }} />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研卦" }));
    await moveRight(screen.getByRole("tablist", { name: "六爻页签" }), "概览", "装卦");
    expect(screen.getByTestId("liuyao-panel-zhuang")).toBeTruthy();
  });

  it("六壬方向键切换真实面板并通知外层", async () => {
    const onTabChange = vi.fn();
    const panels = buildLiurenPanels({ date: "2026-10-17", time: "12:00:00" });
    render(<LiuRenRightDeck panels={panels} onTabChange={onTabChange} />);
    await moveRight(screen.getByRole("tablist", { name: "六壬右栏面板" }), "格局", "信息");
    expect(onTabChange).toHaveBeenCalledWith("meta");
  });

  it("奇门信息栏方向键切换并关联真实面板", async () => {
    const evaluations: PalaceEvaluation[] = PALACES_LUOSHU.map((pm) => ({
      pm, pKey: pm.key, tian: "戊", di: "己", men: "休门", xing: "天蓬", shen: "值符",
      isZF: false, isZS: false, isKong: false, isMa: false, jiXing: false, ruMu: false,
      menPo: false, interaction: null,
    }));
    function ProDeckHarness() {
      const [tab, setTab] = React.useState<QimenProTab>("overview");
      return (
        <QiMenProDeck
          activeTab={tab}
          onTabChange={setTab}
          showInterpretations
          globalPatterns={[]}
          globalAlerts={[]}
          activeEvaluation={evaluations[0]}
          palaceEvaluations={evaluations}
          onSelectPalace={() => {}}
          reportNumber=""
          onReportNumberChange={() => {}}
          readingTopic="shexin"
          onReadingTopicChange={() => {}}
          faSourceOpen={false}
          setFaSourceOpen={() => {}}
          settingsSourceOpen={false}
          setSettingsSourceOpen={() => {}}
          snapshotOpen={false}
          setSnapshotOpen={() => {}}
          fullSnapshot=""
        />
      );
    }
    render(<ProDeckHarness />);
    await moveRight(screen.getByRole("tablist", { name: "遁甲信息页签" }), "总览格局", "八宫克应");
  });
});
