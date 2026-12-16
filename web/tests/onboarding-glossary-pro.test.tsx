import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AIPanel } from "../src/AIPanel";
import { AiConnectivityBanner } from "../src/ai/panel/AiConnectivityBanner";
import * as aiModelService from "../src/aiModelService";
import { useAppShellEffects } from "../src/app/useAppShellListeners";
import { TermTooltip } from "../src/components/shared/TermTooltip";
import { ChartCompareBar } from "../src/renderers/astro/ChartCompareBar";
import { readDefaultStudioViewMode, resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";
import { LiveArmillaryDial } from "../src/pages/observatory/LiveArmillaryDial";
import {
  ONBOARDING_WELCOME_STORAGE_KEY,
  OnboardingWelcomeFlow,
  REOPEN_ONBOARDING_EVENT,
  requestReopenOnboarding,
  shouldAutoShowOnboarding,
} from "../src/pages/observatory/OnboardingWelcomeFlow";
import { ChartProfileStrip } from "../src/pages/technique/ChartProfileStrip";
import {
  DEFAULT_PROFILES,
  getActiveProfileId,
  getStoredProfiles,
  hasCustomUserProfiles,
  isSampleProfile,
  SAMPLE_PROFILE_TOOLTIP,
  type UserProfile,
} from "../src/profile/profileManager";
import type { Route } from "../src/routes/appRoute";
import { chooseSelectOption } from "./helpers/select";
import { KeyboardShortcutsModal } from "../src/shell/KeyboardShortcutsModal";
import { LingShuCommandPalette } from "../src/shell/LingShuCommandPalette";
import { PrecisionTopRail } from "../src/shell/PrecisionTopRail";
import { RetainedPage } from "../src/app/AppSecondaryPages";
import { DianJiShelf } from "../src/dianji/DianJiShelf";
import { TechniqueInput } from "../src/pages/technique/TechniqueInput";
import type { DianjiCatalogResponse } from "../src/dianji/dianjiTypes";
import type { ModuleDefinition } from "../src/types";
import { lookupCoreTerm } from "../../shared/glossary/coreTerms";

function resetAllBrowserState() {
  localStorage.clear();
  sessionStorage.clear();
  resetStudioPreferencesForTest();
}

describe("Wave 4 · 新手 3 步引导、默认示例标识、离线指南、术语微解释、多盘对比与效率快捷键", () => {
  beforeEach(() => {
    resetAllBrowserState();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1a. 3 步首次访问引导流：空 localStorage 展现，完成 Step 1 选偏好 → Step 2 智能建档 → Step 3 意图触发", async () => {
    expect(shouldAutoShowOnboarding()).toBe(true);
    expect(hasCustomUserProfiles()).toBe(false);

    const onSelectTechnique = vi.fn();
    const onSwitchToOracle = vi.fn();
    const onFocusDial = vi.fn();
    const oracleAskListener = vi.fn();
    window.addEventListener("xuanyu:oracle-ask", oracleAskListener);

    try {
      render(
        <OnboardingWelcomeFlow
          onSelectTechnique={onSelectTechnique}
          onSwitchToOracle={onSwitchToOracle}
          onFocusDial={onFocusDial}
        />,
      );

      const region = screen.getByRole("region", { name: "新手 3 步引导" });
      expect(region).toBeVisible();
      expect(within(region).getByText(/第 1 \/ 3 步/)).toBeVisible();

      // Step 1: 选身份写入偏好并自动进入 Step 2
      fireEvent.click(within(region).getByRole("button", { name: /初探入门 · 白话解读/ }));
      expect(readDefaultStudioViewMode()).toBe("plain");
      expect(within(region).getByText(/第 2 \/ 3 步/)).toBeVisible();

      // Step 2: 一句话解析 + 保存真实非示例档案
      const smartInput = within(region).getByLabelText("一句话快速建档");
      fireEvent.change(smartInput, { target: { value: "林清 1995年3月15日 14:20 女 北京" } });
      fireEvent.click(within(region).getByRole("button", { name: "智能填入" }));

      expect(within(region).getByRole("status")).toHaveTextContent(/已识别/);
      expect(within(region).getByLabelText("公历出生日期")).toHaveValue("1995-03-15");
      expect(within(region).getByLabelText("出生时刻")).toHaveValue("14:20");

      await act(async () => {
        fireEvent.click(within(region).getByRole("button", { name: "保存并设为当前档案" }));
      });

      await waitFor(() => {
        expect(within(region).getByText(/第 3 \/ 3 步/)).toBeVisible();
      });

      expect(hasCustomUserProfiles()).toBe(true);
      const saved = getStoredProfiles().find((p) => p.date === "1995-03-15");
      expect(saved).toBeDefined();
      expect(saved?.isSample).toBe(false);
      expect(isSampleProfile(saved)).toBe(false);
      expect(getActiveProfileId()).toBe(saved?.id);

      // Step 3: 触发白话意图并标记完成
      fireEvent.click(within(region).getByRole("button", { name: /看看我的性格与天赋/ }));
      expect(onSelectTechnique).toHaveBeenCalledWith("bazi", "bazi");
      expect(localStorage.getItem(ONBOARDING_WELCOME_STORAGE_KEY)).toBe("completed");
      expect(screen.queryByRole("region", { name: "新手 3 步引导" })).toBeNull();
    } finally {
      window.removeEventListener("xuanyu:oracle-ask", oracleAskListener);
    }
  });

  it("1b. 3 步首次访问引导流：点击跳过持久化不再自动弹出，收到 xuanyu:reopen-onboarding 重新呼出", () => {
    const onSelectTechnique = vi.fn();
    const { unmount } = render(<OnboardingWelcomeFlow onSelectTechnique={onSelectTechnique} />);

    expect(screen.getByRole("region", { name: "新手 3 步引导" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "跳过新手引导" }));

    expect(localStorage.getItem(ONBOARDING_WELCOME_STORAGE_KEY)).toBe("skipped");
    expect(shouldAutoShowOnboarding()).toBe(false);
    expect(screen.queryByRole("region", { name: "新手 3 步引导" })).toBeNull();

    // 模拟冷重挂载：不应再自动弹出
    unmount();
    render(<OnboardingWelcomeFlow onSelectTechnique={onSelectTechnique} />);
    expect(screen.queryByRole("region", { name: "新手 3 步引导" })).toBeNull();

    // 发送 xuanyu:reopen-onboarding 重新呼出
    act(() => {
      window.dispatchEvent(new CustomEvent(REOPEN_ONBOARDING_EVENT, { detail: { step: 1 } }));
    });
    expect(screen.getByRole("region", { name: "新手 3 步引导" })).toBeVisible();

    // 通过 requestReopenOnboarding 跳至第 3 步并触发流年问策意图
    act(() => {
      requestReopenOnboarding(3);
    });
    expect(screen.getByText(/第 3 \/ 3 步/)).toBeVisible();
  });

  it("2. 示例徽章标识：isSampleProfile 区分默认示例盘与新建档案，ChartProfileStrip 与 LiveArmillaryDial 显式渲染 示例", () => {
    const sampleProfile = DEFAULT_PROFILES[0]!;
    const realProfile: UserProfile = {
      id: "profile-real-user",
      name: "陈知微",
      gender: "female",
      category: "自己",
      date: "1996-06-18",
      time: "08:30:00",
      zone: "+08:00",
      longitude: 121.47,
      latitude: 31.23,
      cityName: "上海",
      isSample: false,
      createdAt: 1700000100000,
      updatedAt: 1700000100000,
    };

    expect(isSampleProfile(sampleProfile)).toBe(true);
    expect(isSampleProfile({ ...sampleProfile, isSample: undefined })).toBe(true);
    expect(isSampleProfile(realProfile)).toBe(false);

    const stripSample = render(
      <ChartProfileStrip profile={sampleProfile} onSwitchProfile={vi.fn()} />,
    );
    expect(screen.getByText("示例")).toBeVisible();
    expect(screen.getByRole("button", { name: SAMPLE_PROFILE_TOOLTIP })).toBeVisible();
    stripSample.unmount();

    const stripReal = render(
      <ChartProfileStrip profile={realProfile} onSwitchProfile={vi.fn()} />,
    );
    expect(screen.queryByText("示例")).toBeNull();
    stripReal.unmount();

    const dialSample = render(
      <LiveArmillaryDial
        activeProfile={sampleProfile}
        theme="paper"
        onOpenCommandPalette={vi.fn()}
        onSelectTechnique={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );
    expect(screen.getByText("示例")).toBeVisible();
    expect(dialSample.container.querySelector(".xy-armillary-profile-chip")).toHaveAttribute(
      "title",
      expect.stringContaining("示例"),
    );
    expect(dialSample.container.querySelector(".xy-armillary-center")?.textContent).not.toContain("（示例）");
    dialSample.unmount();

    const dialReal = render(
      <LiveArmillaryDial
        activeProfile={realProfile}
        theme="paper"
        onOpenCommandPalette={vi.fn()}
        onSelectTechnique={vi.fn()}
        onOpenProfile={vi.fn()}
        onNavigatePage={vi.fn()}
      />,
    );
    expect(screen.queryByText("示例")).toBeNull();
    dialReal.unmount();
  });

  it("3a. AiConnectivityBanner 在 signed-out / unconfigured 无真实报错时使用中性 is-muted 而非红色 is-danger", () => {
    const noop = vi.fn();
    const signedOutView = render(
      <AiConnectivityBanner
        connectivity={{
          status: "signed-out",
          headline: "当前未登录",
          detail: "请先登录",
          pinging: false,
        }}
        aiMode="server"
        session={null}
        hasCustomProvider={false}
        onRecheck={noop}
        onDeepPing={noop}
        onOpenCustomConfig={noop}
        onOpenAuth={noop}
        onOpenSubscription={noop}
        onSwitchToServer={noop}
      />,
    );
    const signedOutBanner = screen.getByRole("status", { name: "模型连通性提示" });
    expect(signedOutBanner.className).toContain("is-muted");
    expect(signedOutBanner.className).not.toContain("is-danger");
    expect(signedOutBanner).toHaveTextContent("排盘与历典可离线使用");
    signedOutView.unmount();

    const unconfiguredView = render(
      <AiConnectivityBanner
        connectivity={{
          status: "unconfigured",
          headline: "未配置自定义模型",
          detail: "填写 API 地址与密钥即可使用",
          pinging: false,
        }}
        aiMode="custom"
        session={null}
        hasCustomProvider={false}
        onRecheck={noop}
        onDeepPing={noop}
        onOpenCustomConfig={noop}
        onOpenAuth={noop}
        onOpenSubscription={noop}
        onSwitchToServer={noop}
      />,
    );
    const unconfiguredBanner = screen.getByRole("status", { name: "模型连通性提示" });
    expect(unconfiguredBanner.className).toContain("is-muted");
    expect(unconfiguredBanner.className).not.toContain("is-danger");
    unconfiguredView.unmount();

    const disconnectedView = render(
      <AiConnectivityBanner
        connectivity={{
          status: "disconnected",
          headline: "接口连接失败",
          detail: "ECONNREFUSED",
          pinging: false,
        }}
        aiMode="custom"
        session={null}
        hasCustomProvider
        onRecheck={noop}
        onDeepPing={noop}
        onOpenCustomConfig={noop}
        onOpenAuth={noop}
        onOpenSubscription={noop}
        onSwitchToServer={noop}
      />,
    );
    const dangerBanner = screen.getByRole("alert", { name: "模型连通性提示" });
    expect(dangerBanner.className).toContain("is-danger");
    disconnectedView.unmount();
  });

  it("3b. 未配置模型触发 openingHelpTopic 时走本地离线指南输出「本地指南 · 无需联网」，不产生网络报错", async () => {
    aiModelService.setStoredAiMode("custom");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify([]), { status: 200 }),
    );
    const streamSpy = vi.spyOn(aiModelService, "streamChatCompletion");

    const view = render(<AIPanel currentChart={null} />);
    const promptBtn = await screen.findByRole("button", { name: /先帮我说明问策的用法/ });

    await act(async () => {
      fireEvent.click(promptBtn);
    });

    await waitFor(() => {
      expect(screen.getAllByText(/本地指南 · 无需联网/).length).toBeGreaterThan(0);
    });

    expect(streamSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalledWith(expect.stringContaining("/chat"), expect.anything());
    view.unmount();
  });

  it("4. <TermTooltip />：plain 模式支持点击/悬停/聚焦弹出 coreTerms 白话释义，按 Esc 或点外部关闭；pro 模式完全静默为纯文本", async () => {
    const yongshen = lookupCoreTerm("用神");
    expect(yongshen).toBeDefined();

    const plainView = render(
      <div>
        <TermTooltip term="用神" mode="plain" />
        <button type="button">外部区域</button>
      </div>,
    );
    const trigger = screen.getByRole("button", { name: "用神：查看白话释义" });
    expect(trigger).toHaveClass("xy-term-trigger");
    expect(trigger).toHaveTextContent("用神");

    // 1. 点击触发器展开气泡
    fireEvent.click(trigger);
    const popover = await screen.findByRole("dialog", { name: "用神" });
    expect(within(popover).getByText(yongshen!.plainSummary)).toBeVisible();
    expect(within(popover).getByText(yongshen!.categoryLabel)).toBeVisible();

    // 2. 按 Esc 关闭气泡
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "用神" })).toBeNull();
    });

    // 3. 再次点击展开后，点击外部区域关闭
    fireEvent.click(trigger);
    expect(await screen.findByRole("dialog", { name: "用神" })).toBeVisible();
    const outsideBtn = screen.getByRole("button", { name: "外部区域" });
    fireEvent.pointerDown(outsideBtn, { button: 0, pointerType: "mouse" });
    fireEvent.click(outsideBtn);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "用神" })).toBeNull();
    });

    // 4. 键盘聚焦展开、失焦关闭
    fireEvent.focus(trigger);
    expect(await screen.findByRole("dialog", { name: "用神" })).toBeVisible();
    fireEvent.blur(trigger);
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "用神" })).toBeNull();
    });

    plainView.unmount();

    const proView = render(<TermTooltip term="用神" mode="pro" />);
    expect(screen.getByText("用神").tagName).toBe("SPAN");
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.querySelector(".xy-term-trigger")).toBeNull();
    proView.unmount();
  });

  it("5. <ChartCompareBar />：西洋占星切换单盘 / 双人合盘 / 推运并透传第 2 档案；非占星技法屏蔽双人合盘", () => {
    const profiles: UserProfile[] = [
      DEFAULT_PROFILES[0]!,
      DEFAULT_PROFILES[1]!,
      DEFAULT_PROFILES[2]!,
    ];
    const onModeChange = vi.fn();
    const onSecondaryProfileChange = vi.fn();
    const onOpenSynastry = vi.fn();
    const onOpenTransit = vi.fn();
    const onAskAi = vi.fn();
    const oracleListener = vi.fn();
    window.addEventListener("xuanyu:oracle-ask", oracleListener);

    try {
      const { rerender } = render(
        <ChartCompareBar
          technique="astrology"
          techniqueLabel="西洋占星"
          supportedModes={["single", "synastry", "transit"]}
          primaryLabel="我的命盘"
          primaryProfileId="profile-self"
          profiles={profiles}
          onModeChange={onModeChange}
          onSecondaryProfileChange={onSecondaryProfileChange}
          onOpenSynastry={onOpenSynastry}
          onOpenTransit={onOpenTransit}
          transitSummary="2026 流年行运"
          onAskAi={onAskAi}
        />,
      );

      // 单盘态点击 ✦ 问此盘
      expect(screen.getByText(/主盘：我的命盘/)).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "AI 问此盘" }));
      expect(onAskAi).toHaveBeenLastCalledWith(
        expect.objectContaining({
          mode: "single",
          secondaryProfile: null,
          prompt: expect.stringContaining("单盘核心结构"),
        }),
      );

      // 切换至双人合盘并选定第 2 档案后透传给 onOpenSynastry
      fireEvent.click(screen.getByRole("radio", { name: "双人合盘" }));
      expect(onModeChange).toHaveBeenCalledWith("synastry");
      expect(screen.getByText(/第 2 档案：好友-坤造/)).toBeVisible();

      chooseSelectOption("选择第 2 对比档案", /长辈-乾造/);
      expect(onSecondaryProfileChange).toHaveBeenCalledWith(
        expect.objectContaining({ id: "profile-elder" }),
      );
      fireEvent.click(screen.getByRole("button", { name: "打开合盘工作台" }));
      expect(onOpenSynastry).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: "profile-elder", name: "长辈-乾造" }),
      );

      // 点击 ✦ 问对比
      fireEvent.click(screen.getByRole("button", { name: "AI 问对比" }));
      expect(onAskAi).toHaveBeenLastCalledWith(
        expect.objectContaining({
          mode: "synastry",
          secondaryProfile: expect.objectContaining({ id: "profile-elder", name: "长辈-乾造" }),
          prompt: expect.stringContaining("长辈-乾造"),
        }),
      );

      // 切换至本命×流年推运：点单选时不擅自跳转，展示明确的「同步推运」入口
      fireEvent.click(screen.getByRole("radio", { name: "本命×流年推运" }));
      expect(onModeChange).toHaveBeenCalledWith("transit");
      expect(onOpenTransit).not.toHaveBeenCalled();
      expect(screen.getByText(/推运对照：2026 流年行运/)).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "同步推运" }));
      expect(onOpenTransit).toHaveBeenCalledTimes(1);

      // 无 onAskAi 回调时（西洋占星）通过 dispatchOracleAsk 派发事件
      rerender(
        <ChartCompareBar
          technique="astrology"
          techniqueLabel="西洋占星"
          supportedModes={["single", "synastry", "transit"]}
          primaryLabel="我的命盘"
          primaryProfileId="profile-self"
          profiles={profiles}
          defaultMode="transit"
          onOpenSynastry={onOpenSynastry}
          onOpenTransit={onOpenTransit}
          transitSummary="2026 流年行运"
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "AI 问对比" }));
      expect(oracleListener).toHaveBeenCalledTimes(1);

      // 非占星技法（如四柱八字）即使传入 synastry/transit 也不渲染合盘与推运对比条
      rerender(
        <ChartCompareBar
          technique="bazi"
          techniqueLabel="四柱八字"
          supportedModes={["single", "synastry", "transit"]}
          primaryLabel="我的命盘"
          primaryProfileId="profile-self"
          profiles={profiles}
          defaultMode="transit"
          onOpenSynastry={onOpenSynastry}
          onOpenTransit={onOpenTransit}
          transitSummary="2026 丙午流年"
        />,
      );
      expect(screen.queryByRole("radio", { name: "双人合盘" })).toBeNull();
      expect(screen.queryByRole("radio", { name: "本命×流年推运" })).toBeNull();
      expect(screen.queryByRole("button", { name: "进入双人合盘" })).toBeNull();
      expect(screen.queryByRole("button", { name: "AI 问对比" })).toBeNull();
    } finally {
      window.removeEventListener("xuanyu:oracle-ask", oracleListener);
    }
  });

  it("6. 专业快捷键 & 命令面板：AI textarea 聚焦按 Ctrl+K 仍开启，输入 ?用神 实时释义，按 ? 弹出快捷键速查卡", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify([]), { status: 200 }));

    function ShellShortcutHarness() {
      const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
      const route = useRef<Route>({ page: "home", step: "input" });
      const views = useRef(new Map());
      const currentView = useRef(null);
      const pendingSave = useRef(null);
      const saveOperations = useRef([]);

      useAppShellEffects({
        page: "home",
        pushStack: false,
        readyCount: 0,
        generation: 0,
        session: null,
        route,
        views,
        currentView,
        pendingSave,
        saveOperations,
        setChart: vi.fn(),
        setStep: vi.fn(),
        setSaveChart: vi.fn(),
        setNotice: vi.fn(),
        updateGeneration: vi.fn(),
        updateSession: vi.fn(),
        setPickerOpen: vi.fn(),
        setCommandPaletteOpen,
        setAboutModalTab: vi.fn(),
        setShowAboutModal: vi.fn(),
        setModules: vi.fn(),
        setCatalogNotice: vi.fn(),
      });

      return (
        <div>
          <PrecisionTopRail
            page="home"
            theme="paper"
            paperTone="xuan"
            onNavigate={vi.fn()}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          />
          <main id="xy-main">
            <textarea aria-label="输入研判问题" />
          </main>
          <LingShuCommandPalette
            open={commandPaletteOpen}
            onClose={() => setCommandPaletteOpen(false)}
            currentPage="home"
            onSelectTechnique={vi.fn()}
            onSelectProfile={vi.fn()}
            onNavigatePage={vi.fn()}
            onSelectAppearance={vi.fn()}
            onQuickCastQimen={vi.fn()}
            onOpenTools={vi.fn()}
            onNewChart={vi.fn()}
          />
        </div>
      );
    }

    const view = render(<ShellShortcutHarness />);
    const textarea = screen.getByRole("textbox", { name: "输入研判问题" });
    textarea.focus();
    expect(textarea).toHaveFocus();

    // 在 AI textarea 聚焦时按 Ctrl+K，依然打开灵枢指令盘
    fireEvent.keyDown(textarea, { key: "k", ctrlKey: true });
    const searchInput = await screen.findByRole("combobox", { name: "搜索技法、生辰档案、术语或快捷指令" });
    expect(searchInput).toBeVisible();

    // 输入 ?用神 实时展示白话释义
    fireEvent.change(searchInput, { target: { value: "?用神" } });
    const glossaryCard = await screen.findByTestId("cmd-glossary-preview");
    const yongshen = lookupCoreTerm("用神")!;
    expect(within(glossaryCard).getByText("用神")).toBeVisible();
    expect(within(glossaryCard).getByText(yongshen.plainSummary)).toBeVisible();

    // 关闭指令盘后失焦，按 ? 打开 KeyboardShortcutsModal
    fireEvent.click(screen.getByRole("button", { name: "关闭指令盘" }));
    await waitFor(() => {
      expect(screen.queryByRole("combobox")).toBeNull();
    });

    (document.activeElement as HTMLElement | null)?.blur?.();
    fireEvent.keyDown(document.body, { key: "?" });

    const shortcutsDialog = await screen.findByRole("dialog", { name: "键盘快捷键速查" });
    expect(within(shortcutsDialog).getAllByRole("heading", { name: "键盘快捷键速查" }).length).toBeGreaterThan(0);
    expect(within(shortcutsDialog).getByText("唤起灵枢指令盘（含 ?术语）")).toBeVisible();
    expect(within(shortcutsDialog).getByText(/打开快捷键速查表/)).toBeVisible();

    // 独立验证 KeyboardShortcutsModal 关闭回调
    const onCloseModal = vi.fn();
    view.unmount();
    render(<KeyboardShortcutsModal open onClose={onCloseModal} />);
    expect(screen.getByRole("dialog", { name: "键盘快捷键速查" })).toBeVisible();
  });

  it("7. RetainedPage、TechniqueInput 临时草稿保留 & 单一性别控件、DianJiShelf 24 卡分页", async () => {
    // 7a. RetainedPage 隔离层级与透明底色（保留壳层通栏节气天光，避免在左右留白处切出竖向色带断层）
    const retained = render(
      <RetainedPage active>
        <div>历典内容</div>
      </RetainedPage>,
    );
    const wrapper = retained.container.querySelector<HTMLElement>(".xy-retained-page")!;
    expect(wrapper.style.isolation).toBe("isolate");
    expect(wrapper.style.background).toBe("");
    retained.unmount();

    // 7b. TechniqueInput 单一性别控件 & 切换技法保留临时排盘草稿
    const baziModule: ModuleDefinition = {
      kind: "bazi",
      label: "四柱八字",
      group: "东方命理",
      description: "",
      coverage: "complete-core",
      optionFields: [],
    };
    const ziweiModule: ModuleDefinition = {
      kind: "ziwei",
      label: "紫微斗数",
      group: "东方命理",
      description: "",
      coverage: "complete-core",
      optionFields: [],
    };
    function TempInputHarness() {
      const [mod, setMod] = useState(baziModule);
      const [draft, setDraft] = useState<Record<string, string>>({});
      return (
        <TechniqueInput
          activeProfile={DEFAULT_PROFILES[0]!}
          module={mod}
          modules={[baziModule, ziweiModule]}
          calculating={false}
          source="temporary"
          onSourceChange={vi.fn()}
          draft={draft}
          onDraftChange={setDraft}
          onKindChange={(nextKind) => {
            setDraft({});
            setMod(nextKind === "ziwei" ? ziweiModule : baziModule);
          }}
          onSubmit={vi.fn((e) => e.preventDefault())}
          onOpenProfile={vi.fn()}
          onOpenDate={vi.fn()}
          onOpenCity={vi.fn()}
        />
      );
    }
    const formView = render(<TempInputHarness />);
    // 不再渲染重复的「性别分段」按钮组
    expect(screen.queryByRole("group", { name: "性别分段" })).toBeNull();
    const nameInput = screen.getByRole("textbox", { name: "临时盘名称" });
    fireEvent.change(nameInput, { target: { value: "临时甲辰盘" } });
    fireEvent.click(screen.getByText("手动时空参数"));
    fireEvent.change(screen.getByLabelText("纬度"), { target: { value: "30.67" } });
    // 切换技法到紫微斗数后，临时草稿字段仍保留
    fireEvent.click(screen.getByRole("combobox", { name: "排盘模块" }));
    const ziweiOption = await within(await screen.findByRole("listbox")).findByRole("option", { name: "紫微斗数" });
    fireEvent.pointerDown(ziweiOption, { pointerType: "mouse" });
    fireEvent.click(ziweiOption);
    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "临时盘名称" })).toHaveValue("临时甲辰盘");
    });
    expect(screen.getByLabelText("纬度")).toHaveValue("30.67");
    formView.unmount();

    // 7c. DianJiShelf 首屏增量渲染 24 张卡片并支持点击加载更多
    const books = Array.from({ length: 30 }, (_, idx) => ({
      id: `book-${idx + 1}`,
      title: `术数典籍第${idx + 1}部`,
      author: "佚名",
      dynasty: "明",
      era: "明清",
      category: idx % 2 === 0 ? "八字" : "奇门",
      completeness: "complete",
      completenessLabel: "足本",
      chapterCount: 2,
      charCount: 12000,
      layout: "text" as const,
      provider: "wikisource",
      source: {
        provider: "wikisource",
        name: "维基文库",
        url: null,
        license: "CC0",
        licenseUrl: "",
        retrieved: null,
      },
      edition: null,
      editionNote: null,
      caveats: [],
      readingStatus: null,
      punctuationStatus: null,
      figureCount: 0,
      missingFigureCount: 0,
      headCount: 0,
      scanPages: 0,
    }));
    const catalog: DianjiCatalogResponse = {
      totals: {
        books: books.length,
        chapters: 60,
        chars: 360000,
      },
      generated: "2026-12-07",
      categories: [
        { name: "八字", count: 15 },
        { name: "奇门", count: 15 },
      ],
      books,
    };
    const shelfView = render(
      <DianJiShelf
        catalog={catalog}
        state={{
          view: "shelf",
          category: "",
          bookId: "",
          chapter: 0,
          layer: "reading",
          query: "",
          listMode: "spines",
          filterEra: "",
          filterCompleteness: "",
          filterProvider: "",
          showParaNo: true,
          showPages: true,
          zhupi: false,
          citeFormat: "short",
          tocOpen: false,
          toolsOpen: false,
          fontFamily: "serif",
          fontWeight: 400,
          paperTint: "theme",
          fontSize: 17,
          lineHeight: 1.9,
          letterSpacing: 0.04,
          paragraphGap: 14,
          columnWidth: 720,
          writingMode: "horizontal",
          readingFlow: "scroll",
          pagedColumns: 2,
          firstLineIndent: false,
          focusParagraph: false,
          foldNotes: false,
          justify: false,
          noteContrast: false,
          scriptDisplay: "original",
        }}
        recent={[]}
        onPatchState={vi.fn()}
        onOpenBook={vi.fn()}
      />,
    );
    expect(shelfView.container.querySelectorAll(".xy-dianji-book-card")).toHaveLength(24);
    const loadMoreBtn = screen.getByRole("button", { name: /加载更多（余 6 种）/ });
    fireEvent.click(loadMoreBtn);
    expect(shelfView.container.querySelectorAll(".xy-dianji-book-card")).toHaveLength(30);
    expect(screen.queryByRole("button", { name: /加载更多/ })).toBeNull();
    shelfView.unmount();
  });
});
