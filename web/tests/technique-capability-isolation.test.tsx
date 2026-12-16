import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TECHNIQUE_MENU, TECHNIQUE_MENU_IDS } from "../src/design/techniqueMenu";
import {
  isValidTechniqueMenuId,
  resolveTechniqueCapabilities,
  TECHNIQUE_UI_CAPABILITIES,
} from "../src/design/techniqueCapabilities";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { ChartCompareBar } from "../src/renderers/astro/ChartCompareBar";
import { DateTimePickerModal } from "../src/components/DateTimePickerModal";
import { TechniqueInput } from "../src/pages/technique/TechniqueInput";
import { TopBarActions, type TopBarActionsProps } from "../src/shell/TopBarActions";
import { GlobalSettingsDialog } from "../src/shell/GlobalSettingsDialog";
import { FLAGSHIP_TECHNIQUES } from "../src/shell/LingShuCommandPalette";
import { buildAiExportDocument } from "../src/platform/aiExport";
import { extractChartTechniqueContext } from "../src/aiTechniqueContext";
import { buildChartPremiseSnapshot } from "../src/ai/oracle/aiPanelHelpers";
import { techniqueContentModule } from "../src/ai/techniqueContentSettings";
import { DEFAULT_PROFILES } from "../src/profile/profileManager";
import type { Chart, ModuleDefinition } from "../src/types";

function makeTopBarProps(overrides: Partial<TopBarActionsProps> = {}): TopBarActionsProps {
  return {
    kindLabel: "西洋占星",
    exportKind: "astrology",
    isDesktop: true,
    isDark: false,
    paperTone: "xuan",
    onToggleTheme: vi.fn(),
    onPaperToneChange: vi.fn(),
    onNewChart: vi.fn(),
    onRecalculate: vi.fn(),
    onSaveChart: vi.fn(),
    onOpenChartList: vi.fn(),
    onOpenHelp: vi.fn(),
    onOpenSettings: vi.fn(),
    onOpenMembership: vi.fn(),
    onOpenAbout: vi.fn(),
    onExportCopy: vi.fn(),
    onExportFormat: vi.fn(),
    canExport: true,
    canSave: true,
    canRecalculate: true,
    shareUrl: "https://xuanyu.local/#chart",
    signedIn: false,
    onOpenProfile: vi.fn(),
    onSignIn: vi.fn(),
    onSignOut: vi.fn(),
    workbench: {
      label: "西洋占星",
      profileName: "我的命盘",
      chartName: "测试盘面",
      canAskAi: true,
      canSave: true,
      onSwitchProfile: vi.fn(),
      onAskAi: vi.fn(),
      onEditInput: vi.fn(),
      onSave: vi.fn(),
    },
    ...overrides,
  };
}

function makeChart(kind: string): Chart {
  return {
    kind,
    name: `${kind}-测试盘`,
    coreVersion: "test-1.0",
    calculatedAt: "2026-10-01T12:00:00Z",
    params: {
      date: "1995-05-12",
      time: "14:30:00",
      zone: "+08:00",
      latitude: 39.9,
      longitude: 116.4,
      cityName: "北京",
      place: "北京",
      gender: "male",
      // 模拟历史脏数据中残留的西占参数，验证读写/导出层能彻底隔离
      hsys: 1,
      zodiacal: 0,
    },
    result: {},
  };
}

describe("全站 29 门技法 UI 能力隔离矩阵与四层防复发守卫", () => {
  it("1. 穷举覆盖全部 29 门主菜单与 66 个子页，且指令盘与目录无漂移死 ID 或重复字段", () => {
    expect(TECHNIQUE_MENU.length).toBe(29);
    expect(TECHNIQUE_MENU_IDS.length).toBe(29);

    let subtabTotal = 0;
    for (const menu of TECHNIQUE_MENU) {
      expect(TECHNIQUE_UI_CAPABILITIES[menu.id]).toBeDefined();
      const baseCaps = resolveTechniqueCapabilities({ menuId: menu.id, kind: menu.kind });
      expect(baseCaps.supportsAstroCompareBar).toBe(menu.id === "astrochart");

      for (const sub of menu.subtabs ?? []) {
        subtabTotal += 1;
        const subCaps = resolveTechniqueCapabilities({ menuId: menu.id, subtabId: sub.id, kind: sub.kind ?? menu.kind });
        expect(subCaps.supportsAstroCompareBar).toBe(menu.id === "astrochart");
        expect(subCaps.settingsDomains.length).toBeGreaterThan(0);
      }
    }
    expect(subtabTotal).toBeGreaterThanOrEqual(60);

    // 灵枢指令盘旗舰技法全部映射到真实注册的 TechniqueMenuId
    for (const entry of FLAGSHIP_TECHNIQUES) {
      expect(isValidTechniqueMenuId(entry.menuId)).toBe(true);
    }

    // 太乙不再重复定义第二套 sex 字段
    const taiyiDef = COMPLETE_MODULE_DIRECTORY.find((item) => item.kind === "taiyi");
    expect(taiyiDef).toBeDefined();
    expect(taiyiDef!.optionFields.some((f) => f.key === "sex")).toBe(false);

    // techniqueContentSettings 覆盖此前缺失的映射
    expect(techniqueContentModule("liureng-gods")).toBe("liureng");
    expect(techniqueContentModule("wangji")).toBe("huangji");
    expect(techniqueContentModule("qimenzeri")).toBe("qimenzeri");
  });

  it("2. ChartCompareBar 仅允许西洋占星渲染双人合盘，非占星技法传入 synastry 仍强制屏蔽", () => {
    const astroIds = TECHNIQUE_MENU_IDS.filter((id) => TECHNIQUE_UI_CAPABILITIES[id].supportsAstroCompareBar);
    expect(astroIds).toEqual(["astrochart"]);

    const onOpenSynastry = vi.fn();
    for (const nonAstro of ["bazi", "ziwei", "qizhengkin", "qimen", "guazhan"]) {
      const { unmount } = render(
        <ChartCompareBar
          technique={nonAstro}
          techniqueLabel={nonAstro}
          supportedModes={["single", "synastry"]}
          primaryLabel="我的命盘"
          primaryProfileId="profile-self"
          profiles={DEFAULT_PROFILES}
          onOpenSynastry={onOpenSynastry}
        />,
      );
      expect(screen.queryByRole("radio", { name: "双人合盘" })).toBeNull();
      expect(screen.queryByRole("button", { name: "进入双人合盘" })).toBeNull();
      // 有效模式仅剩 1 项时不渲染伪分段切换器
      expect(screen.queryByRole("radiogroup")).toBeNull();
      unmount();
    }
  });

  it("3. 非占星技法在 AI 导出、AI 上下文、溯源快照与输入表单中零 hsys/zodiacal/宫制 污染", () => {
    const nonAstroKinds = ["bazi", "ziwei", "qimen", "guazhan", "liureng-gods", "tarot", "fengshui", "calendar", "auxiliary-guasym"];
    for (const kind of nonAstroKinds) {
      const dirtyChart = makeChart(kind);
      const exportDoc = buildAiExportDocument({ kind, chart: dirtyChart, profileName: "我的命盘" });
      expect(exportDoc.text).not.toMatch(/宫制|分宫制|黄道/);

      const aiCtx = extractChartTechniqueContext(dirtyChart, []);
      expect(aiCtx.fullText).not.toMatch(/分宫制|宫制代号/);

      const premise = buildChartPremiseSnapshot(dirtyChart);
      expect(premise?.houseSystem).toBeUndefined();
      expect(premise?.zodiac).toBeUndefined();
    }

    // 对照：西洋占星与印占保留宫制与黄道口径
    const astroChart = makeChart("astrology");
    const astroExport = buildAiExportDocument({ kind: "astrology", chart: astroChart, profileName: "我的命盘" });
    expect(astroExport.text).toMatch(/宫制|黄道/);
    const astroPremise = buildChartPremiseSnapshot(astroChart);
    expect(astroPremise?.houseSystem).toBe("1");
    expect(astroPremise?.zodiac).toBe("0");

    // 输入表单隐藏域门控：八字不渲染 hsys/zodiacal，占星渲染
    const baziMod: ModuleDefinition = { kind: "bazi", label: "四柱八字", group: "中式命理", description: "", coverage: "complete-core", optionFields: [] };
    const astroMod: ModuleDefinition = { kind: "astrology", label: "西洋占星", group: "西洋占星", description: "", coverage: "complete-core", optionFields: [] };

    const { container: baziContainer, unmount: unmountBazi } = render(
      <TechniqueInput activeProfile={DEFAULT_PROFILES[0]} menuId="bazi" module={baziMod} modules={[baziMod]} calculating={false}
        onSubmit={vi.fn()} onOpenProfile={vi.fn()} onOpenDate={vi.fn()} onOpenCity={vi.fn()} onKindChange={vi.fn()} />,
    );
    expect(baziContainer.querySelector('input[name="hsys"]')).toBeNull();
    expect(baziContainer.querySelector('input[name="zodiacal"]')).toBeNull();
    unmountBazi();

    const { container: astroContainer, unmount: unmountAstro } = render(
      <TechniqueInput activeProfile={DEFAULT_PROFILES[0]} menuId="astrochart" module={astroMod} modules={[astroMod]} calculating={false}
        onSubmit={vi.fn()} onOpenProfile={vi.fn()} onOpenDate={vi.fn()} onOpenCity={vi.fn()} onKindChange={vi.fn()} />,
    );
    expect(astroContainer.querySelector('input[name="hsys"]')).not.toBeNull();
    expect(astroContainer.querySelector('input[name="zodiacal"]')).not.toBeNull();
    // 西洋占星桌面表头不出现「乾造/坤造」，也不渲染无关性别字段
    expect(astroContainer.textContent).not.toMatch(/乾造|坤造/);
    unmountAstro();
  });

  it("4. 西洋占星/印占/合盘/3D/分至严禁启用真太阳时校正，时间选择器按语境切换标题", () => {
    for (const noTstMenu of ["astrochart", "relativechart", "indiachart", "astrochart3D", "jieqichart"] as const) {
      expect(TECHNIQUE_UI_CAPABILITIES[noTstMenu].usesTrueSolarTime).toBe(false);
    }

    const { unmount: unmountAstroPicker } = render(
      <DateTimePickerModal
        isOpen
        initialValue={{ date: "2000-06-15", time: "12:00:00" }}
        longitude={116.4}
        timeKind="natal"
        allowTrueSolarTime={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole("dialog", { name: "出生日期与时刻滚动选择器" })).toBeVisible();
    expect(screen.queryByText(/真太阳时校正/)).toBeNull();
    expect(screen.queryByRole("button", { name: "采用校正" })).toBeNull();
    unmountAstroPicker();

    const { unmount: unmountEventPicker } = render(
      <DateTimePickerModal
        isOpen
        initialValue={{ date: "2026-06-15", time: "12:00:00" }}
        longitude={116.4}
        timeKind="event"
        allowTrueSolarTime={true}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByRole("dialog", { name: "起课日期与时刻滚动选择器" })).toBeVisible();
    expect(screen.getByText(/真太阳时校正/)).toBeVisible();
    expect(screen.getByRole("button", { name: "采用校正" })).toBeVisible();
    unmountEventPicker();
  });

  it("5. 非本命工具栏严格净化（奇门/塔罗/静态典表）且全局设置弹窗按当前技法置顶高亮", () => {
    // 奇门遁甲（起课）：无切换档案，文案为改起课时间 / 新起一局
    const qimenCaps = resolveTechniqueCapabilities({ menuId: "dunjia" });
    const { unmount: unmountQimen } = render(
      <TopBarActions {...makeTopBarProps({ kindLabel: "奇门遁甲", exportKind: "qimen", capabilities: qimenCaps })} />,
    );
    expect(screen.queryByRole("button", { name: "切换档案" })).toBeNull();
    expect(screen.queryByRole("button", { name: "新命盘" })).toBeNull();
    expect(screen.queryByRole("button", { name: "改生辰" })).toBeNull();
    expect(screen.getByRole("button", { name: "新起一局" })).toBeVisible();
    expect(screen.getByRole("button", { name: "改起课时间" })).toBeVisible();
    unmountQimen();

    // 塔罗（交互抽牌）：无切换档案/新命盘/改生辰，保留保存与 AI 导出
    const tarotCaps = resolveTechniqueCapabilities({ menuId: "tarot" });
    const { unmount: unmountTarot } = render(
      <TopBarActions {...makeTopBarProps({ kindLabel: "塔罗牌", exportKind: "tarot", capabilities: tarotCaps })} />,
    );
    expect(screen.queryByRole("button", { name: "切换档案" })).toBeNull();
    expect(screen.queryByRole("button", { name: "新命盘" })).toBeNull();
    expect(screen.queryByRole("button", { name: "改生辰" })).toBeNull();
    expect(screen.getByRole("button", { name: "保存" })).toBeVisible();
    expect(screen.getByRole("button", { name: "AI 导出" })).toBeVisible();
    unmountTarot();

    // 静态典表（八卦类象/cntradition）：无切换档案/新命盘/改生辰/保存/AI导出
    const staticCaps = resolveTechniqueCapabilities({ menuId: "cntradition" });
    const { unmount: unmountStatic } = render(
      <TopBarActions {...makeTopBarProps({ kindLabel: "八卦类象", exportKind: "auxiliary-guasym", capabilities: staticCaps })} />,
    );
    expect(screen.queryByRole("button", { name: "切换档案" })).toBeNull();
    expect(screen.queryByRole("button", { name: "新命盘" })).toBeNull();
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
    expect(screen.queryByRole("button", { name: "AI 导出" })).toBeNull();
    unmountStatic();

    // 桌面奇门输入页：显示起课时刻/起课资料/起课时间/立即起局，无本命基准/乾造/出生时间/切换当前档案
    const qimenMod: ModuleDefinition = { kind: "qimen", label: "奇门遁甲", group: "传统术数", description: "", coverage: "complete-core", optionFields: [] };
    const { container: qimenForm, unmount: unmountQimenForm } = render(
      <TechniqueInput activeProfile={DEFAULT_PROFILES[0]} menuId="dunjia" module={qimenMod} modules={[qimenMod]} calculating={false}
        onSubmit={vi.fn()} onOpenProfile={vi.fn()} onOpenDate={vi.fn()} onOpenCity={vi.fn()} onKindChange={vi.fn()} />,
    );
    expect(qimenForm.textContent).toContain("起课时刻");
    expect(qimenForm.textContent).toContain("起课资料");
    expect(qimenForm.textContent).not.toMatch(/本命基准|乾造|坤造|出生时间|出生地点/);
    expect(within(qimenForm).queryByRole("button", { name: "切换当前档案" })).toBeNull();
    expect(within(qimenForm).getByRole("button", { name: "立即起局" })).toBeVisible();
    unmountQimenForm();

    // 全局设置弹窗：八字页把中式历算置顶高亮，西洋占星标为「仅影响西洋占星」
    const { unmount: unmountSettings } = render(
      <GlobalSettingsDialog open onClose={vi.fn()} activeDomains={["chinese-calendar"]} activeTechniqueLabel="四柱八字" />,
    );
    const dialog = screen.getByTestId("global-settings-dialog");
    const domains = Array.from(dialog.querySelectorAll<HTMLElement>("[data-settings-domain]"));
    expect(domains[0]?.dataset.settingsDomain).toBe("chinese-calendar");
    expect(domains[0]?.dataset.domainActive).toBe("true");
    expect(domains[0]?.textContent).toContain("当前技法生效");
    const astroDomain = domains.find((el) => el.dataset.settingsDomain === "astro");
    expect(astroDomain?.dataset.domainActive).toBe("false");
    expect(astroDomain?.textContent).toContain("仅影响西洋占星");
    unmountSettings();
  });
});
