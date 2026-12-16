import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TECHNIQUE_MENU } from "../src/design/techniqueMenu";
import {
  lookupTechniqueByKind,
  resolveTechniqueCapabilities,
  TECHNIQUE_UI_CAPABILITIES,
} from "../src/design/techniqueCapabilities";
import { ChartCompareBar } from "../src/renderers/astro/ChartCompareBar";
import { AuxiliaryDerivedSidebar } from "../src/renderers/auxiliary/AuxiliaryDerivedSidebar";
import { AshtakootaSettingsSidebar } from "../src/renderers/relative/AshtakootaSettingsSidebar";
import { GlobalSettingsDialog } from "../src/shell/GlobalSettingsDialog";
import { TechniqueInput } from "../src/pages/technique/TechniqueInput";
import { SavePanel } from "../src/archive/SavePanel";
import { buildAiExportDocument } from "../src/platform/aiExport";
import { buildChartShareUrl, parseChartShareHash } from "../src/components/BrandQrDialog";
import { buildExpertSystemPrompt, SUPPORTED_TECHNIQUES } from "../src/aiTechniqueContext";
import { mapObservationMenusToTechniques } from "../src/ai/wenceTechniquePresets";
import { filterQuickAskSnapshots, quickChipsForKind, resolveQuickAskTechniques } from "../src/ai/quickAskHelpers";
import { techniqueContentModule } from "../src/ai/techniqueContentSettings";
import { DEFAULT_PROFILES, type UserProfile } from "../src/profile/profileManager";
import { lookupCoreTerm } from "../../shared/glossary/coreTerms";
import { TermTooltip } from "../src/components/shared/TermTooltip";
import type { Chart, ModuleDefinition } from "../src/types";

function makeChart(kind: string, overrides: Partial<Chart> = {}): Chart {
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
      hsys: 1,
      zodiacal: 0,
    },
    result: {},
    ...overrides,
  };
}

describe("全站跨技法串台根治 v2 契约与行为防复发套件", () => {
  it("1. 全部 29 主菜单 × 66+ 子页能力矩阵完整覆盖，零导出键碰撞且非西占盘面严禁挂载星盘外环样式域", () => {
    const zeriModules = new Set<string>();
    const standaloneModules = new Set<string>();

    for (const menu of TECHNIQUE_MENU) {
      if (menu.kind) {
        expect(lookupTechniqueByKind(menu.kind), `主菜单 ${menu.id} kind=${menu.kind} 必须注册在 KIND_LOOKUP`).toBeDefined();
      }
      const baseCaps = resolveTechniqueCapabilities({ menuId: menu.id, kind: menu.kind });
      if (menu.id !== "zeri" && baseCaps.exportContentModule) {
        standaloneModules.add(baseCaps.exportContentModule);
      }

      for (const sub of menu.subtabs ?? []) {
        if (sub.kind) {
          expect(lookupTechniqueByKind(sub.kind), `子页 ${menu.id}/${sub.id} kind=${sub.kind} 必须注册在 KIND_LOOKUP`).toBeDefined();
        }
        const subCaps = resolveTechniqueCapabilities({ menuId: menu.id, subtabId: sub.id, kind: sub.kind ?? menu.kind });
        if (menu.id === "zeri") {
          expect(subCaps.exportContentModule).toBeTruthy();
          zeriModules.add(subCaps.exportContentModule!);
        }
      }
    }

    // 择日所有子页的 exportContentModule 绝不与本命/独立技法碰撞（例如 indiazeri !== indiachart、bazizeri !== bazi）
    for (const zeriMod of zeriModules) {
      expect(standaloneModules.has(zeriMod), `择日导出模块 ${zeriMod} 不应与本命/独立技法冲突`).toBe(false);
    }
    expect(techniqueContentModule("indiazeri")).toBe("indiazeri");
    expect(techniqueContentModule("india")).toBe("indiachart");

    // 辅助星盘子页各有独立导出键，不回落到 germany
    const auxSubs = TECHNIQUE_MENU.find((m) => m.id === "auxchart")?.subtabs ?? [];
    for (const sub of auxSubs) {
      const caps = resolveTechniqueCapabilities({ menuId: "auxchart", subtabId: sub.id, kind: sub.kind });
      expect(caps.exportContentModule).toBeTruthy();
      if (sub.id !== "germanytech") {
        expect(caps.exportContentModule, `auxchart/${sub.id} 不应退化为 germany`).not.toBe("germany");
      }
    }

    // 非 2D 西占外环盘面严禁声明 astro-wheel-style
    const nonAstroWheelTargets: Array<{ menuId: string; subtabId?: string }> = [
      { menuId: "indiachart" },
      { menuId: "planetarium" },
      { menuId: "astrochart3D" },
      { menuId: "zeri", subtabId: "indiazeri" },
      { menuId: "auxchart", subtabId: "locastro" },
      { menuId: "auxchart", subtabId: "zodiacsystems" },
      { menuId: "relativechart", subtabId: "Ashtakoota" },
      { menuId: "relativechart", subtabId: "Score" },
    ];
    for (const target of nonAstroWheelTargets) {
      const caps = resolveTechniqueCapabilities(target);
      expect(caps.settingsDomains, `${target.menuId}/${target.subtabId ?? ""} 不应包含 astro-wheel-style`).not.toContain("astro-wheel-style");
    }

    // 标准 UT 技法严禁启用真太阳时
    for (const utTarget of [
      { menuId: "guolao" },
      { menuId: "cnyibu", subtabId: "suzhan" },
      { menuId: "mingother", subtabId: "dongya" },
      { menuId: "mingother", subtabId: "zhufang" },
      { menuId: "astrochart" },
      { menuId: "indiachart" },
      { menuId: "relativechart" },
      { menuId: "astrochart3D" },
      { menuId: "jieqichart" },
    ]) {
      expect(resolveTechniqueCapabilities(utTarget).usesTrueSolarTime).toBe(false);
    }

    // 精确口径校验：宿占/诸方/演禽/合盘/三式/事占
    const suzhanCaps = resolveTechniqueCapabilities({ menuId: "cnyibu", subtabId: "suzhan" });
    expect(suzhanCaps.usesAstroHouseZodiac).toBe(true);
    expect(suzhanCaps.requiresGender).toBe(true);
    const zhufangCaps = resolveTechniqueCapabilities({ menuId: "mingother", subtabId: "zhufang" });
    expect(zhufangCaps.usesAstroHouseZodiac).toBe(true);
    expect(zhufangCaps.requiresGender).toBe(false);
    expect(resolveTechniqueCapabilities({ menuId: "mingother", subtabId: "xianqin" }).requiresGender).toBe(true);
    expect(resolveTechniqueCapabilities({ menuId: "sanshiunited" }).requiresGender).toBe(true);
    expect(resolveTechniqueCapabilities({ menuId: "relativechart" }).requiresGender).toBe(false);
    expect(resolveTechniqueCapabilities({ menuId: "relativechart", subtabId: "Ashtakoota" }).requiresGender).toBe(true);
    expect(resolveTechniqueCapabilities({ menuId: "relativechart", subtabId: "Ashtakoota" }).usesAstroHouseZodiac).toBe(false);

    // 观象菜单到问策技法键映射：tarot 映射到 tarot（严禁误映射到 otherbu）且所有键均合法
    expect(mapObservationMenusToTechniques(["tarot"])).toEqual(["tarot"]);
    const validKeySet = new Set(SUPPORTED_TECHNIQUES.map((t) => t.key));
    for (const menu of TECHNIQUE_MENU) {
      const mapped = mapObservationMenusToTechniques([menu.id]);
      for (const key of mapped) {
        expect(validKeySet.has(key)).toBe(true);
      }
    }
  });

  it("2. ChartCompareBar 对非占星同时封禁 synastry 与 transit，GlobalSettingsDialog 区分 astro 与 astro-wheel-style", () => {
    for (const nonAstro of ["bazi", "ziwei", "qizhengkin", "qimen", "guazhan"]) {
      const { unmount } = render(
        <ChartCompareBar
          technique={nonAstro}
          techniqueLabel={nonAstro}
          supportedModes={["single", "synastry", "transit"]}
          primaryLabel="我的命盘"
          primaryProfileId="profile-self"
          profiles={DEFAULT_PROFILES}
          onOpenSynastry={vi.fn()}
          onOpenTransit={vi.fn()}
        />,
      );
      expect(screen.queryByRole("radio", { name: "双人合盘" })).toBeNull();
      expect(screen.queryByRole("radio", { name: "本命×流年推运" })).toBeNull();
      expect(screen.queryByRole("radiogroup")).toBeNull();
      unmount();
    }

    // 对照：西洋占星本命盘正常展示三种对比模式
    const { unmount: unmountAstro } = render(
      <ChartCompareBar
        technique="astrology"
        techniqueLabel="西洋占星"
        supportedModes={["single", "synastry", "transit"]}
        primaryLabel="我的命盘"
        primaryProfileId="profile-self"
        profiles={DEFAULT_PROFILES}
        onOpenSynastry={vi.fn()}
        onOpenTransit={vi.fn()}
      />,
    );
    expect(screen.getByRole("radio", { name: "单盘" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "双人合盘" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "本命×流年推运" })).toBeVisible();
    unmountAstro();

    // GlobalSettingsDialog：印占（仅 astro，不含 astro-wheel-style）不会把「全站星盘样式」标记为当前技法生效
    const { unmount: unmountVedicSettings } = render(
      <GlobalSettingsDialog open onClose={vi.fn()} activeDomains={TECHNIQUE_UI_CAPABILITIES.indiachart.settingsDomains} activeTechniqueLabel="印度占星" />,
    );
    const vedicDialog = screen.getByTestId("global-settings-dialog");
    const vedicAstroDomain = vedicDialog.querySelector<HTMLElement>('[data-settings-domain="astro"]');
    expect(vedicAstroDomain?.dataset.domainActive).toBe("false");
    unmountVedicSettings();

    // 对照：西洋占星（含 astro-wheel-style）置顶高亮
    const { unmount: unmountAstroSettings } = render(
      <GlobalSettingsDialog open onClose={vi.fn()} activeDomains={TECHNIQUE_UI_CAPABILITIES.astrochart.settingsDomains} activeTechniqueLabel="西洋占星" />,
    );
    const astroDialog = screen.getByTestId("global-settings-dialog");
    const astroDomain = astroDialog.querySelector<HTMLElement>('[data-settings-domain="astro"]');
    expect(astroDomain?.dataset.domainActive).toBe("true");
    unmountAstroSettings();
  });

  it("3. 术语微注按技法域精确隔离（七政/紫微/八字同名术语不串词），分盘与八重合侧栏无跨技法控件", () => {
    expect(lookupCoreTerm("命宫身宫", "qizheng")?.category).toBe("qizheng");
    expect(lookupCoreTerm("命宫身宫", "ziwei")?.category).toBe("ziwei");
    expect(lookupCoreTerm("大限流年", "qizheng")?.category).toBe("qizheng");
    expect(lookupCoreTerm("大限流年", "ziwei")?.category).toBe("ziwei");
    expect(lookupCoreTerm("大运流年", "bazi")?.category).toBe("bazi");

    const { container: qzTooltip, unmount: unmountTooltip } = render(
      <TermTooltip term="命宫身宫" domain="qizheng" />,
    );
    expect(qzTooltip.textContent).toContain("命宫身宫");
    unmountTooltip();

    // 辅助分盘侧栏：标题为「分盘设置」，无「单盘/多盘」合盘按钮，无空白「宫位与黄道」弹层
    const { unmount: unmountAux } = render(
      <AuxiliaryDerivedSidebar params={{}} onApply={vi.fn()} />,
    );
    expect(screen.getByRole("heading", { name: "分盘设置" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "单盘" })).toBeNull();
    expect(screen.queryByRole("button", { name: "多盘" })).toBeNull();
    expect(screen.queryByRole("button", { name: "宫位与黄道" })).toBeNull();
    unmountAux();

    // 印度八重合独立侧栏：仅展示印度岁差体系，无西洋流派/分宫制/星盘样式
    const { container: ashtakootaBox, unmount: unmountAsh } = render(
      <AshtakootaSettingsSidebar siderealAyanamsa="lahiri" onChangeAyanamsa={vi.fn()} onRecalculate={vi.fn()} />,
    );
    expect(screen.getByRole("heading", { name: "八重合设置" })).toBeVisible();
    expect(ashtakootaBox.textContent).toContain("印度岁差体系");
    expect(ashtakootaBox.textContent).not.toMatch(/Placidus|古典占星|星盘外观|星盘样式/);
    unmountAsh();
  });

  it("4. AI 系统提示词、QuickAsk 芯片/快照、导出与分享链接、事占时间默认与保存归类均按技法能力隔离", () => {
    // 4a. 单一非本命系统提示词：无四大流派合参综述与优生受孕注记
    for (const singleKind of ["tarot", "qimen", "calendar", "fengshui"]) {
      const prompt = buildExpertSystemPrompt(`【盘面】· 类别：${singleKind}\n内容事实`);
      expect(prompt).not.toContain("四大核心推演流派");
      expect(prompt).not.toContain("多体系合参综述");
      expect(prompt).not.toContain("Jonas 法");
      expect(prompt).toContain("本法专精");
    }
    const multiNatalPrompt = buildExpertSystemPrompt("【盘面】· 类别：astrology\n西方古典本命星曜\n四柱八字");
    expect(multiNatalPrompt).toContain("多体系合参综述");
    expect(multiNatalPrompt).toContain("Jonas 法");

    // 4b. QuickAsk 预设问句与跨技法快照隔离
    const qimenChart = makeChart("qimen");
    const calendarChart = makeChart("calendar");
    expect(quickChipsForKind("chart", qimenChart)[0]).toContain("吉凶与主线");
    expect(quickChipsForKind("chart", calendarChart)[0]).toContain("宜忌");
    expect(resolveQuickAskTechniques(qimenChart, null)).toEqual(["qimen"]);
    const filteredSnaps = filterQuickAskSnapshots(
      [
        { id: "qimen.pan", title: "奇门遁甲九宫格局", text: "ok" },
        { id: "zeri.qimen.pan", title: "奇门择日九宫格局", text: "zeri" },
        { id: "bazi.pan", title: "四柱八字", text: "foreign" },
      ],
      qimenChart,
      ["qimen"],
    );
    expect(filteredSnaps.map((s) => s.id)).toEqual(["qimen.pan"]);

    // 4c. 导出与 QR 分享 URL 按技法能力剔除跨技法参数与「档案/出生」标签
    for (const auxEventKind of ["horary", "election", "otherbu"]) {
      const doc = buildAiExportDocument({
        kind: auxEventKind,
        menuId: "auxchart",
        subtabId: auxEventKind,
        chart: makeChart(auxEventKind),
        profileName: "不应出现的本命档案名",
      });
      expect(doc.text).toContain("起课：");
      expect(doc.text).not.toContain("出生：");
      expect(doc.text).not.toContain("档案：不应出现的本命档案名");
    }

    const baziShare = buildChartShareUrl({ chart: makeChart("bazi"), kind: "bazi", menu: "bazi", fallbackHash: "#chart" });
    const parsedBazi = parseChartShareHash(new URL(baziShare).hash);
    expect(parsedBazi?.gender).toBe("male");
    expect(parsedBazi?.hsys).toBeUndefined();
    expect(parsedBazi?.zodiacal).toBeUndefined();

    const astroShare = buildChartShareUrl({ chart: makeChart("astrology"), kind: "astrology", menu: "astrochart", fallbackHash: "#chart" });
    const parsedAstro = parseChartShareHash(new URL(astroShare).hash);
    expect(parsedAstro?.gender).toBeUndefined();
    expect(parsedAstro?.hsys).toBe(1);
    expect(parsedAstro?.zodiacal).toBe(0);

    const qimenShare = buildChartShareUrl({ chart: qimenChart, kind: "qimen", menu: "dunjia", fallbackHash: "#chart" });
    const parsedQimen = parseChartShareHash(new URL(qimenShare).hash);
    expect(parsedQimen?.gender).toBeUndefined();
    expect(parsedQimen?.hsys).toBeUndefined();
    expect(parsedQimen?.zodiacal).toBeUndefined();

    // 4d. 事占/历法表单初始化使用当下日期（绝不带入本命档案的旧出生日期）
    const oldProfile: UserProfile = {
      ...DEFAULT_PROFILES[0],
      id: "profile-old",
      name: "陈年本命档案",
      date: "1981-02-03",
      time: "04:05:00",
    };
    const qimenMod: ModuleDefinition = { kind: "qimen", label: "奇门遁甲", group: "传统术数", description: "", coverage: "complete-core", optionFields: [] };
    const { container: qimenForm, unmount: unmountForm } = render(
      <TechniqueInput
        activeProfile={oldProfile}
        menuId="dunjia"
        module={qimenMod}
        modules={[qimenMod]}
        calculating={false}
        onSubmit={vi.fn()}
        onOpenProfile={vi.fn()}
        onOpenDate={vi.fn()}
        onOpenCity={vi.fn()}
        onKindChange={vi.fn()}
      />,
    );
    const dateInput = qimenForm.querySelector<HTMLInputElement>('input[name="date"]');
    expect(dateInput?.value).not.toBe("1981-02-03");
    expect(qimenForm.textContent).not.toContain("陈年本命档案");
    unmountForm();

    // 4e. SavePanel 默认按技法归类为「事盘/案例」或「命盘」并切换快捷标签
    const { unmount: unmountCaseSave } = render(
      <SavePanel
        chart={makeChart("qimen")}
        generation={1}
        operations={[]}
        provenance={{ origin: "anonymous" }}
        onLogin={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "#问事" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "#本人" })).toBeNull();
    unmountCaseSave();

    const { unmount: unmountNatalSave } = render(
      <SavePanel
        chart={makeChart("bazi")}
        generation={1}
        operations={[]}
        provenance={{ origin: "anonymous" }}
        onLogin={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "#本人" })).toBeVisible();
    unmountNatalSave();
  });
});
