import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState, type ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { TechniqueInput } from "../src/pages/technique/TechniqueInput";
import { DEFAULT_PROFILES } from "../src/profile/profileManager";
import type { ModuleDefinition } from "../src/types";

const module: ModuleDefinition = {
  kind: "synastry",
  label: "比较盘",
  group: "推运合盘",
  description: "",
  coverage: "complete-core",
  optionFields: [
    { key: "secondLatitude", label: "第二人纬度", type: "number", required: true, min: -90, max: 90 },
  ],
};

function DraftForm({ draft: initialDraft, onDraftChange, ...props }: ComponentProps<typeof TechniqueInput>) {
  const [draft, setDraft] = useState(initialDraft ?? {});
  return <TechniqueInput {...props} draft={draft} onDraftChange={(values) => {
    setDraft(values);
    onDraftChange?.(values);
  }} />;
}

describe("排盘表单控件", () => {
  it("将技法、出生资料和计算参数分组，分别打开时间和地点编辑", () => {
    const onOpenDate = vi.fn();
    const onOpenCity = vi.fn();
    render(<TechniqueInput activeProfile={DEFAULT_PROFILES[0]} module={module} modules={[module]}
      calculating={false} onSubmit={vi.fn()} onOpenProfile={vi.fn()}
      onOpenDate={onOpenDate} onOpenCity={onOpenCity} onKindChange={vi.fn()} />);

    const setup = screen.getByRole("region", { name: "排盘方式" });
    const details = screen.getByRole("region", { name: "出生资料" });
    const parameters = screen.getByRole("region", { name: "计算参数" });
    expect(within(setup).getByRole("combobox", { name: "排盘模块" })).toBeVisible();
    // 合盘模式下星盘A的时空微调归入左列「星盘A · 出生资料」，右列专设「星盘B · 手动录入」
    expect(within(details).getByRole("button", { name: "手动时空参数" })).toBeVisible();
    expect(within(parameters).getByRole("button", { name: "星盘B · 手动录入" })).toBeVisible();
    fireEvent.click(within(details).getByRole("button", { name: "修改时间" }));
    fireEvent.click(within(details).getByRole("button", { name: "修改地点" }));
    expect(onOpenDate).toHaveBeenCalledOnce();
    expect(onOpenCity).toHaveBeenCalledOnce();
  });

  it("提交时展开收起的无效参数并聚焦第一个错误字段", () => {
    const onSubmit = vi.fn();
    const simpleModule = { ...module, optionFields: [] };
    render(<TechniqueInput activeProfile={DEFAULT_PROFILES[0]} module={simpleModule} modules={[simpleModule]}
      calculating={false} draft={{ latitude: "91" }} onSubmit={onSubmit} onOpenProfile={vi.fn()}
      onOpenDate={vi.fn()} onOpenCity={vi.fn()} onKindChange={vi.fn()} />);

    const manual = screen.getByRole("button", { name: "手动时空参数" });
    const latitude = screen.getByLabelText("纬度");
    const focus = latitude.focus.bind(latitude);
    const expandedWhenFocused: (string | null)[] = [];
    vi.spyOn(latitude, "focus").mockImplementation(() => {
      expandedWhenFocused.push(manual.getAttribute("aria-expanded"));
      focus();
    });
    expect(manual).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    expect(manual).toHaveAttribute("aria-expanded", "true");
    expect(latitude).toHaveFocus();
    expect(expandedWhenFocused).toEqual(["true"]);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("拦截无效的时空参数，在字段旁说明并允许修正", () => {
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => event.preventDefault());
    const simpleModule = { ...module, optionFields: [] };
    render(<DraftForm activeProfile={DEFAULT_PROFILES[0]} module={simpleModule} modules={[simpleModule]} calculating={false}
      onSubmit={onSubmit} onOpenProfile={vi.fn()} onOpenDate={vi.fn()} onOpenCity={vi.fn()} onKindChange={vi.fn()} />);
    fireEvent.click(screen.getByText("手动时空参数"));
    fireEvent.change(screen.getByLabelText("纬度"), { target: { value: "91" } });
    fireEvent.change(screen.getByLabelText("经度"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("时区"), { target: { value: "+08:99" } });
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByLabelText("纬度")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("经度")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("时区")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/纬度须在/)).toBeInTheDocument();
    expect(screen.getByText(/经度须在/)).toBeInTheDocument();
    expect(screen.getByText(/请输入有效的时区/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("纬度"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("经度"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("时区"), { target: { value: "+00:00" } });
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("档案标记夏令时时提示核对实际用于计算的偏移", () => {
    render(<TechniqueInput activeProfile={{ ...DEFAULT_PROFILES[0], isDst: true }} module={module} modules={[module]}
      calculating={false} source="profile" draft={{ zone: "+09:00" }} onSubmit={vi.fn()}
      onOpenProfile={vi.fn()} onOpenDate={vi.fn()} onOpenCity={vi.fn()} onKindChange={vi.fn()} />);
    expect(screen.getByText(/档案标记夏令时.*\+09:00/)).toHaveTextContent("请确认");
  });

  it("展示并提交同一份草稿，外部选择日期地点后同步更新", () => {
    const profile = { ...DEFAULT_PROFILES[0], date: "1990-01-01", time: "09:00", cityName: "北京" };
    const form = (draft: Record<string, string>) => <TechniqueInput
      activeProfile={profile} module={module} modules={[module]} calculating={false}
      draft={draft} onDraftChange={vi.fn()} onSubmit={vi.fn()}
      onOpenProfile={vi.fn()} onOpenDate={vi.fn()} onOpenCity={vi.fn()} onKindChange={vi.fn()}
    />;
    const view = render(form({ date: "2026-11-13", time: "12:30", cityName: "上海", place: "上海", latitude: "0", longitude: "0", zone: "+00:00" }));
    expect(screen.getByText("2026-11-13 12:30")).toBeInTheDocument();
    expect(screen.getByText("上海")).toBeInTheDocument();
    let data = new FormData(screen.getByRole("button", { name: "开始排盘" }).closest("form")!);
    expect(Object.fromEntries(data)).toEqual(expect.objectContaining({ date: "2026-11-13", time: "12:30", cityName: "上海", latitude: "0", longitude: "0", zone: "+00:00" }));
    view.rerender(form({ date: "2001-05-06", time: "03:04", cityName: "伦敦", place: "伦敦", latitude: "51.5", longitude: "0", zone: "+00:00" }));
    expect(screen.getByText("2001-05-06 03:04")).toBeInTheDocument();
    expect(screen.getByText("伦敦")).toBeInTheDocument();
    data = new FormData(screen.getByRole("button", { name: "开始排盘" }).closest("form")!);
    expect(Object.fromEntries(data)).toEqual(expect.objectContaining({ date: "2001-05-06", time: "03:04", cityName: "伦敦", latitude: "51.5", longitude: "0", zone: "+00:00" }));
  });
  it("记录手动参数的草稿，并在提交时保留性别和数值零", async () => {
    const onDraftChange = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      return Object.fromEntries(new FormData(event.currentTarget).entries());
    });
    render(<DraftForm
      activeProfile={DEFAULT_PROFILES[0]}
      subtabId="Ashtakoota"
      module={module}
      modules={[module]}
      calculating={false}
      onSubmit={onSubmit}
      onOpenProfile={vi.fn()}
      onOpenDate={vi.fn()}
      onOpenCity={vi.fn()}
      onKindChange={vi.fn()}
      onDraftChange={onDraftChange}
    />);

    fireEvent.click(screen.getByText("手动时空参数"));
    fireEvent.change(screen.getByLabelText("纬度"), { target: { value: "0" } });
    fireEvent.click(within(screen.getByRole("group", { name: "性别" })).getByRole("button", { name: "女" }));
    expect(onDraftChange).toHaveBeenLastCalledWith(expect.objectContaining({ latitude: "0", gender: "female" }));
    fireEvent.change(screen.getByLabelText("第二人纬度"), { target: { value: "0" } });
    expect(onDraftChange).toHaveBeenLastCalledWith(expect.objectContaining({
      latitude: "0", gender: "female", "option.secondLatitude": "0",
    }));

    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onSubmit.mock.results[0].value).toEqual(expect.objectContaining({
      latitude: "0", gender: "female", "option.secondLatitude": "0",
    }));
  });

  it("以分组选项切换排盘技法", async () => {
    const onKindChange = vi.fn();
    const other: ModuleDefinition = { ...module, kind: "astrology", label: "占星星盘", group: "基础排盘", optionFields: [] };
    render(<TechniqueInput
      activeProfile={DEFAULT_PROFILES[0]}
      module={module}
      modules={[other, module]}
      calculating={false}
      onSubmit={vi.fn()}
      onOpenProfile={vi.fn()}
      onOpenDate={vi.fn()}
      onOpenCity={vi.fn()}
      onKindChange={onKindChange}
    />);
    fireEvent.click(screen.getByRole("combobox", { name: "排盘模块" }));
    const listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByText("基础排盘")).toBeInTheDocument();
    expect(within(listbox).getByText("推运合盘")).toBeInTheDocument();
    const astrology = within(listbox).getByRole("option", { name: "占星星盘" });
    fireEvent.pointerDown(astrology, { pointerType: "mouse" });
    fireEvent.click(astrology);
    expect(onKindChange).toHaveBeenCalledOnce();
    expect(onKindChange).toHaveBeenCalledWith("astrology");
  });

  it("复选与选项变化立即保存草稿，并在重新进入表单时恢复", async () => {
    const onDraftChange = vi.fn();
    const configured: ModuleDefinition = { ...module, optionFields: [
      { key: "includeMoon", label: "包含月亮", type: "boolean", required: false, default: true },
      { key: "style", label: "计算流派", type: "select", required: false, default: "a", choices: [
        { value: "a", label: "甲流派" }, { value: "b", label: "乙流派" },
      ] },
    ] };
    const form = (draft?: Record<string, string>) => <DraftForm
      activeProfile={DEFAULT_PROFILES[0]} module={configured} modules={[configured]}
      calculating={false} draft={draft} onDraftChange={onDraftChange} onSubmit={vi.fn()}
      onOpenProfile={vi.fn()} onOpenDate={vi.fn()} onOpenCity={vi.fn()} onKindChange={vi.fn()}
    />;
    const view = render(form());
    const checkbox = screen.getByRole("checkbox", { name: "包含月亮" });
    expect(checkbox).toBeChecked();
    fireEvent.click(checkbox);
    expect(onDraftChange).toHaveBeenLastCalledWith(expect.objectContaining({ "option.includeMoon": "false" }));
    fireEvent.click(screen.getByRole("combobox", { name: "计算流派" }));
    const choice = await within(await screen.findByRole("listbox")).findByRole("option", { name: "乙流派" });
    fireEvent.pointerDown(choice, { pointerType: "mouse" });
    fireEvent.click(choice);
    expect(onDraftChange).toHaveBeenLastCalledWith(expect.objectContaining({
      "option.includeMoon": "false", "option.style": "b",
    }));
    const saved = onDraftChange.mock.lastCall![0];
    view.unmount();
    render(form(saved));
    expect(screen.getByRole("checkbox", { name: "包含月亮" })).not.toBeChecked();
    expect(screen.getByRole("combobox", { name: "计算流派" })).toHaveTextContent("乙流派");
  });

  it("已有命盘回填参数时，同步显示并提交性别和选项", () => {
    const configured: ModuleDefinition = { ...module, optionFields: [
      { key: "includeMoon", label: "包含月亮", type: "boolean", required: false, default: true },
      { key: "style", label: "计算流派", type: "select", required: false, default: "a", choices: [
        { value: "a", label: "甲流派" }, { value: "b", label: "乙流派" },
      ] },
    ] };
    const renderForm = (draft: Record<string, string>) => <TechniqueInput
      activeProfile={DEFAULT_PROFILES[0]} subtabId="Ashtakoota" module={configured} modules={[configured]}
      calculating={false} draft={draft} onDraftChange={vi.fn()} onSubmit={vi.fn()}
      onOpenProfile={vi.fn()} onOpenDate={vi.fn()} onOpenCity={vi.fn()} onKindChange={vi.fn()}
    />;
    const view = render(renderForm({}));
    view.rerender(renderForm({ gender: "female", "option.style": "b", "option.includeMoon": "false" }));
    // 性别已提升至顶层分段开关，无需展开「手动时空参数」即可直接查看。
    const genderGroup = screen.getByRole("group", { name: "性别" });
    expect(within(genderGroup).getByRole("button", { name: "女" })).toHaveAttribute("aria-pressed", "true");
    expect(within(genderGroup).getByRole("button", { name: "男" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("combobox", { name: "计算流派" })).toHaveTextContent("乙流派");
    expect(screen.getByRole("checkbox", { name: "包含月亮" })).not.toBeChecked();
    const form = screen.getByRole("button", { name: "开始排盘" }).closest("form")!;
    const submitted = new FormData(form);
    expect(submitted.get("gender")).toBe("female");
    expect(submitted.get("option.style")).toBe("b");
    expect(submitted.has("option.includeMoon")).toBe(false);
  });

  it("手机端（<=767px）奇门起课按事件能力隐藏命主与性别，展示起课时间与起课地点", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    try {
      const configured: ModuleDefinition = {
        ...module,
        kind: "qimen",
        label: "奇门遁甲",
        optionFields: [
          {
            key: "style",
            label: "起局流派",
            type: "select",
            required: false,
            default: "chaibu",
            choices: [
              { value: "chaibu", label: "拆补局" },
              { value: "zhirun", label: "置闰局" },
            ],
          },
        ],
      };
      const onOpenProfile = vi.fn();
      const onOpenDate = vi.fn();
      const onOpenCity = vi.fn();
      const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        return Object.fromEntries(new FormData(event.currentTarget).entries());
      });
      render(
        <DraftForm
          activeProfile={DEFAULT_PROFILES[0]}
          menuId="dunjia"
          module={configured}
          modules={[configured]}
          calculating={false}
          source="profile"
          onSourceChange={vi.fn()}
          onSubmit={onSubmit}
          onOpenProfile={onOpenProfile}
          onOpenDate={onOpenDate}
          onOpenCity={onOpenCity}
          onKindChange={vi.fn()}
        />,
      );

      // 不渲染重复顶层模块下拉、命主与来源卡、出生时间或性别
      expect(screen.queryByRole("combobox", { name: "排盘模块" })).toBeNull();
      expect(screen.queryByRole("region", { name: "命主与来源" })).toBeNull();
      expect(screen.queryByRole("button", { name: /出生时间/ })).toBeNull();

      const spacetimeCard = screen.getByRole("region", { name: "时空坐标" });
      const optionsCard = screen.getByRole("region", { name: "模块参数" });

      fireEvent.click(within(spacetimeCard).getByRole("button", { name: /起课时间/ }));
      fireEvent.click(within(spacetimeCard).getByRole("button", { name: /起课地点/ }));
      expect(onOpenDate).toHaveBeenCalledOnce();
      expect(onOpenCity).toHaveBeenCalledOnce();

      const summary = spacetimeCard.querySelector<HTMLElement>(".xy-input-parameter-summary");
      expect(summary).not.toBeNull();
      expect(within(summary!).getByText("时区")).toBeInTheDocument();
      fireEvent.click(within(spacetimeCard).getByRole("button", { name: "手动时空参数" }));
      expect(within(spacetimeCard).queryByRole("combobox", { name: "性别" })).toBeNull();

      fireEvent.click(within(optionsCard).getByRole("button", { name: /高级设置/ }));
      const styleSelect = within(optionsCard).getByRole("combobox", { name: "起局流派" });
      fireEvent.click(styleSelect);
      const zhirunOption = await screen.findByRole("option", { name: "置闰局" });
      fireEvent.pointerDown(zhirunOption, { pointerType: "mouse" });
      fireEvent.click(zhirunOption);

      const cta = screen.getByRole("button", { name: "立即起局" });
      expect(cta).toHaveClass("xy-technique-pill-cta");
      fireEvent.click(cta);
      expect(onSubmit).toHaveBeenCalledOnce();
      const submitted = onSubmit.mock.results[0].value as Record<string, unknown>;
      expect(submitted).toEqual(expect.objectContaining({ "option.style": "zhirun" }));
      expect(submitted).not.toHaveProperty("hsys");
      expect(submitted).not.toHaveProperty("zodiacal");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("手机端（<=767px）本命盘保留三张分组卡（命主与来源 / 时空坐标 / 模块参数）及性别选择", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query,
      matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    try {
      const baziModule: ModuleDefinition = {
        ...module,
        kind: "bazi",
        label: "四柱八字",
        group: "中式命理",
        optionFields: [],
      };
      const onOpenProfile = vi.fn();
      const onOpenDate = vi.fn();
      const onOpenCity = vi.fn();
      const onSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        return Object.fromEntries(new FormData(event.currentTarget).entries());
      });
      render(
        <DraftForm
          activeProfile={DEFAULT_PROFILES[0]}
          menuId="bazi"
          module={baziModule}
          modules={[baziModule]}
          calculating={false}
          source="profile"
          onSourceChange={vi.fn()}
          onSubmit={onSubmit}
          onOpenProfile={onOpenProfile}
          onOpenDate={onOpenDate}
          onOpenCity={onOpenCity}
          onKindChange={vi.fn()}
        />,
      );

      const identityCard = screen.getByRole("region", { name: "命主与来源" });
      const spacetimeCard = screen.getByRole("region", { name: "时空坐标" });
      expect(screen.getByRole("region", { name: "模块参数" })).toBeVisible();

      fireEvent.click(within(identityCard).getByRole("button", { name: "切换当前档案" }));
      expect(onOpenProfile).toHaveBeenCalledOnce();
      fireEvent.click(within(spacetimeCard).getByRole("button", { name: /出生时间/ }));
      fireEvent.click(within(spacetimeCard).getByRole("button", { name: /出生地点/ }));
      expect(onOpenDate).toHaveBeenCalledOnce();
      expect(onOpenCity).toHaveBeenCalledOnce();

      // 性别切换已提升至顶层「命主与来源」卡片内，无需展开「手动时空参数」即可直选
      const genderGroup = within(identityCard).getByRole("group", { name: "性别" });
      fireEvent.click(within(genderGroup).getByRole("button", { name: "女" }));

      fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
      expect(onSubmit).toHaveBeenCalledOnce();
      expect(onSubmit.mock.results[0].value).toEqual(expect.objectContaining({ gender: "female" }));
      expect(onSubmit.mock.results[0].value).not.toHaveProperty("hsys");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
