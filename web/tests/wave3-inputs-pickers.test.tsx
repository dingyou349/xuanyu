import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { CityPickerModal } from "../src/components/CityPickerModal";
import { DateTimePickerModal } from "../src/components/DateTimePickerModal";
import {
  clearSharedTemporaryBirthDraft,
  TechniqueInput,
} from "../src/pages/technique/TechniqueInput";
import { OnboardingWelcomeFlow } from "../src/pages/observatory/OnboardingWelcomeFlow";
import { useAppCalculationActions } from "../src/app/useAppCalculationActions";
import { DEFAULT_PROFILES, getStoredProfiles } from "../src/profile/profileManager";
import type { ModuleDefinition } from "../src/types";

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

function stubViewport(mobile: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    matches: mobile ? query.includes("max-width: 767px") : false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

describe("Wave 3 · 输入表单、统一地点/时间选择器、引导流与星象仪视口修复", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    clearSharedTemporaryBirthDraft();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("1. TechniqueInput 在八字与紫微桌面端直接顶层显示「男 / 女」切换，完全在折叠的手动时空参数外部", () => {
    for (const [menuId, mod] of [
      ["bazi", baziModule],
      ["ziwei", ziweiModule],
    ] as const) {
      clearSharedTemporaryBirthDraft();
      const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        return Object.fromEntries(new FormData(event.currentTarget).entries());
      });

      function Harness() {
        const [draft, setDraft] = useState<Record<string, string>>({});
        return (
          <TechniqueInput
            activeProfile={DEFAULT_PROFILES[0]!}
            menuId={menuId}
            module={mod}
            modules={[baziModule, ziweiModule]}
            calculating={false}
            source="temporary"
            onSourceChange={vi.fn()}
            draft={draft}
            onDraftChange={setDraft}
            onKindChange={vi.fn()}
            onSubmit={onSubmit}
            onOpenProfile={vi.fn()}
            onOpenDate={vi.fn()}
            onOpenCity={vi.fn()}
          />
        );
      }

      const view = render(<Harness />);
      const manualTrigger = screen.getByRole("button", { name: "手动时空参数" });
      expect(manualTrigger).toHaveAttribute("aria-expanded", "false");

      const genderGroup = screen.getByRole("group", { name: "性别" });
      expect(genderGroup).toBeVisible();
      expect(genderGroup.closest(".xy-input-advanced")).toBeNull();

      const maleBtn = within(genderGroup).getByRole("button", { name: "男" });
      const femaleBtn = within(genderGroup).getByRole("button", { name: "女" });
      expect(maleBtn).toHaveAttribute("aria-pressed", "true");
      expect(femaleBtn).toHaveAttribute("aria-pressed", "false");

      fireEvent.click(femaleBtn);
      expect(femaleBtn).toHaveAttribute("aria-pressed", "true");

      fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
      expect(onSubmit).toHaveBeenCalledOnce();
      expect(onSubmit.mock.results[0]?.value).toEqual(expect.objectContaining({ gender: "female" }));
      view.unmount();
    }
  });

  it("2. TechniqueInput 手机端临时排盘支持编辑临时盘名称，且性别切换位于折叠参数外", () => {
    stubViewport(true);
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      return Object.fromEntries(new FormData(event.currentTarget).entries());
    });

    function MobileHarness() {
      const [draft, setDraft] = useState<Record<string, string>>({});
      return (
        <TechniqueInput
          activeProfile={DEFAULT_PROFILES[0]!}
          menuId="bazi"
          module={baziModule}
          modules={[baziModule]}
          calculating={false}
          source="temporary"
          onSourceChange={vi.fn()}
          draft={draft}
          onDraftChange={setDraft}
          onKindChange={vi.fn()}
          onSubmit={onSubmit}
          onOpenProfile={vi.fn()}
          onOpenDate={vi.fn()}
          onOpenCity={vi.fn()}
        />
      );
    }

    render(<MobileHarness />);
    const identityCard = screen.getByRole("region", { name: "命主与来源" });
    const nameInput = within(identityCard).getByRole("textbox", { name: "临时盘名称" });
    expect(nameInput).toBeVisible();
    fireEvent.change(nameInput, { target: { value: "手机临时盘" } });

    const genderGroup = within(identityCard).getByRole("group", { name: "性别" });
    expect(genderGroup).toBeVisible();
    fireEvent.click(within(genderGroup).getByRole("button", { name: "女" }));

    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onSubmit.mock.results[0]?.value).toEqual(
      expect.objectContaining({ name: "手机临时盘", gender: "female" }),
    );
  });

  it("3. CityPickerModal (staged=false) 统一支持全球城市检索、28 个时区、零结果时始终可达的自定义地址，且零「您」文案", async () => {
    const onConfirm = vi.fn();
    render(
      <CityPickerModal
        isOpen
        staged={false}
        initialCityName="北京"
        initialLatitude={39.9}
        initialLongitude={116.4}
        initialZone="+08:00"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog", { name: "出生地点选择" });
    expect(dialog.textContent).not.toContain("您");

    // 28 个时区均在时区选择器中可选
    const zoneSelect = within(dialog).getByRole("combobox", { name: "地点时区" });
    fireEvent.click(zoneSelect);
    const zoneOptions = screen.getAllByRole("option");
    expect(zoneOptions.length).toBeGreaterThanOrEqual(28);
    expect(screen.getByRole("option", { name: "UTC+05:30 东5.5" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "UTC-05:00 西5区" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: "UTC+08:00 东8区" }));

    // 搜索返回 0 条结果时，仍显示无「您」提示且「自定义地址」按钮始终可点
    const search = within(dialog).getByLabelText("搜索城市地区");
    fireEvent.change(search, { target: { value: "不存在的火星城市xyz" } });
    await waitFor(() => {
      expect(within(dialog).getByText(/未找到匹配城市/)).toBeVisible();
    });
    expect(dialog.textContent).not.toContain("您");
    const customAddrBtn = within(dialog).getByRole("button", { name: "自定义地址" });
    expect(customAddrBtn).toBeVisible();
    fireEvent.click(customAddrBtn);
    expect(within(dialog).getByLabelText("地点名称")).toHaveValue("不存在的火星城市xyz");

    // 搜索全球海外城市并自动推断对应 IANA 时区（非硬编码 +08:00）
    fireEvent.change(search, { target: { value: "东京" } });
    const cityListbox = within(dialog).getByRole("listbox", { name: "城市列表" });
    await waitFor(() => {
      const firstOption = within(cityListbox).getAllByRole("option")[0];
      expect(firstOption?.textContent).toContain("东京");
    });
    fireEvent.click(within(cityListbox).getAllByRole("option")[0]!);
    expect(within(dialog).getByText("Asia/Tokyo")).toBeVisible();

    fireEvent.click(within(dialog).getByRole("button", { name: "确定" }));
    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        city: "东京",
        zone: "+09:00",
      }),
    );
  });

  it("4. DateTimePickerModal 「当前时刻」严格按命盘时区计算、通用/专业形态区分明显且零 PC 端术语", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-06-15T12:00:05.000Z"));
    const onConfirm = vi.fn();

    render(
      <DateTimePickerModal
        isOpen
        initialValue={{ date: "2000-01-01", time: "08:00:00" }}
        longitude={-74.006}
        zone="-05:00"
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog.innerHTML).not.toMatch(/PC端|PC 宿主|PC快捷/);

    fireEvent.click(screen.getByRole("button", { name: "当前时刻" }));
    expect(screen.getByLabelText("民用日期")).toHaveValue("2026-06-15");
    expect(screen.getByLabelText("钟表时刻（含秒）")).toHaveValue("07:00:05");

    // 切换至专业模式：展示精密秒级调节区（不再出现空白断层）
    fireEvent.click(screen.getByRole("radio", { name: "专业" }));
    expect(screen.getByRole("region", { name: "专业精密时间调节" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "+10秒" }));
    expect(screen.getByLabelText("钟表时刻（含秒）")).toHaveValue("07:00:15");

    // 切换至干支：明确区分只读四柱换算与可点十二时辰
    fireEvent.click(screen.getByRole("radio", { name: "干支" }));
    expect(screen.getByText(/随日期自动换算/)).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    expect(onConfirm).toHaveBeenCalledWith("2026-06-15", "07:00:15");
  });

  it("5. useAppCalculationActions startNewChart 彻底清空旧临时草稿含秒与一致时区，quickCastQimen 报错文案已修正", () => {
    // 预写入脏临时草稿
    sessionStorage.setItem(
      "xuanyu.workbench.temp-birth-draft.v1",
      JSON.stringify({ name: "旧路人", cityName: "纽约", gender: "female", zone: "-05:00" }),
    );
    const setFormDraft = vi.fn();
    const setFormSource = vi.fn();
    const setNotice = vi.fn();
    const push = vi.fn();

    const { result } = renderHook(() =>
      useAppCalculationActions({
        kind: "bazi",
        setKind: vi.fn(),
        setMenuId: vi.fn(),
        setSubtabId: vi.fn(),
        page: "chart",
        step: "result",
        modules: [baziModule],
        selectedModule: baziModule,
        activeMenu: { id: "bazi", kind: "bazi", label: "四柱八字", group: "东方命理" } as never,
        activeProfile: { ...DEFAULT_PROFILES[0]!, zone: "invalid-zone" },
        profileIdentity: "p1",
        chart: null,
        chartProfileKey: null,
        formSource: "profile",
        setFormSource,
        setFormDraft,
        formError: "",
        setFormError: vi.fn(),
        calculating: false,
        setCalculating: vi.fn(),
        calculateEpoch: { current: 0 },
        route: { current: { page: "chart", step: "result", menu: "bazi" } },
        views: { current: new Map() },
        currentView: { current: null },
        liveSanshiOptions: { current: null },
        relativeReturnTarget: { current: null },
        readyCount: 0,
        setDirectionSource: vi.fn(),
        setDirectionRecoveryRequired: vi.fn(),
        setNotice,
        show: vi.fn(),
        push,
        openResult: vi.fn(),
        triggerTechnique: vi.fn(),
      }),
    );

    act(() => {
      result.current.startNewChart();
    });
    expect(sessionStorage.getItem("xuanyu.workbench.temp-birth-draft.v1")).toBeNull();
    expect(setFormSource).toHaveBeenCalledWith("temporary");
    const nextDraft = setFormDraft.mock.calls[0]?.[0] as Record<string, string>;
    expect(nextDraft.name).toBe("临时命盘");
    expect(nextDraft.cityName).toBe("北京");
    expect(nextDraft.gender).toBe("male");
    expect(nextDraft.zone).toBe("+08:00");
    expect(nextDraft.time).toMatch(/^\d{2}:\d{2}:\d{2}$/);

    act(() => {
      result.current.quickCastQimen();
    });
    expect(setNotice).toHaveBeenLastCalledWith("当前档案的时区无效，请在档案中检查出生城市与时区后重试。");
  });

  it("6. OnboardingWelcomeFlow Step 2 对齐 1990-01-01 预填与文案、支持公历/农历切换与交互式城市确认（拒绝静默回退北京）", async () => {
    render(<OnboardingWelcomeFlow onSelectTechnique={vi.fn()} />);
    const region = screen.getByRole("region", { name: "新手 3 步引导" });
    fireEvent.click(within(region).getByRole("button", { name: /初探入门/ }));

    // 预填日期与文案完全对齐 1990-01-01
    expect(region).toHaveTextContent("1990-01-01 示例命盘");
    expect(within(region).getByLabelText("公历出生日期")).toHaveValue("1990-01-01");

    // 公历 / 农历切换
    const calGroup = within(region).getByRole("group", { name: "出生历法" });
    fireEvent.click(within(calGroup).getByRole("button", { name: "农历" }));
    expect(within(region).getByLabelText("农历年份")).toBeVisible();
    expect(within(region).getByText(/对应公历 1990-01-01/)).toBeVisible();
    fireEvent.click(within(calGroup).getByRole("button", { name: "公历" }));

    // 输入不存在的城市名并提交：禁止静默回退北京
    const cityInput = within(region).getByLabelText(/出生地点/);
    fireEvent.change(cityInput, { target: { value: "亚特兰蒂斯不存在城" } });
    expect(within(region).queryByTestId("onb-confirmed-city")).toBeNull();
    fireEvent.click(within(region).getByRole("button", { name: "保存并设为当前档案" }));
    expect(within(region).getByRole("alert")).toHaveTextContent(/请从下方候选列表中点选出生地点/);
    expect(getStoredProfiles().some((p) => p.cityName === "亚特兰蒂斯不存在城")).toBe(false);

    // 搜索并显式点选城市后展示确认徽章并成功保存
    fireEvent.change(cityInput, { target: { value: "东京" } });
    const listbox = within(region).getByRole("listbox", { name: "出生地点候选" });
    fireEvent.click(within(listbox).getAllByRole("option")[0]!);
    expect(within(region).getByTestId("onb-confirmed-city")).toHaveTextContent(/东京/);

    await act(async () => {
      fireEvent.click(within(region).getByRole("button", { name: "保存并设为当前档案" }));
    });
    await waitFor(() => {
      expect(within(region).getByText(/第 3 \/ 3 步/)).toBeVisible();
    });
    expect(getStoredProfiles().some((p) => p.cityName?.includes("东京") && p.zone === "+09:00")).toBe(true);
  });

  it("7. planetarium.css 桌面独立页高度扣除顶栏 --xy-rail-h，避免 1280x800 下底部时间胶囊被裁切", () => {
    const css = fs.readFileSync(
      path.resolve(process.cwd(), "src/planetarium/planetarium.css"),
      "utf8",
    );
    expect(css).toContain(
      ".xy-shell-spatial .xy-shell-main:has(.xy-planetarium-page) { height: calc(100dvh - var(--xy-rail-h, 48px)); min-height: 520px; }",
    );
  });
});
