import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { streamChatCompletion } from "../src/aiModelService";
import { chooseSelectValue } from "./helpers/select";
import { openAiTechniqueDetails } from "./helpers/aiWorkspaceNavigation";
import { getDynamicSubtitle, NOVICE_MASTER_PROMPT } from "../src/ai/AiChatStreamView";
import { PROMPT_INSPIRATIONS } from "../src/ai/aiConstants";
import { MobileDashboardPortal } from "../src/MobileDashboardPortal";

// Mock API calls
vi.mock("../src/api", () => ({
  api: vi.fn().mockImplementation((url: string) => {
    if (url.includes("/ai/status")) {
      return Promise.resolve({
        configured: true,
        providerLabel: "平台内置大模型 (免登直用)",
        model: "DeepSeek-V3 / 星平合参专业模型",
      });
    }
    if (url.includes("/charts/summaries")) {
      return Promise.resolve([
        {
          id: "chart-1",
          name: "李相赫",
          kind: "astrology",
          params: { date: "1996-05-07" },
        },
      ]);
    }
    if (url.includes("/ai/analyses")) {
      return Promise.resolve([]);
    }
    return Promise.resolve({});
  }),
  getSessionGeneration: vi.fn(() => 1),
  isSessionCurrent: vi.fn(() => true),
}));

vi.mock("../src/aiModelService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/aiModelService")>();
  return { ...actual, streamChatCompletion: vi.fn(async () => "模拟场景回复") };
});

beforeEach(() => { localStorage.clear(); vi.mocked(streamChatCompletion).mockClear(); });

describe("AI 工作台界面与挂载交互", () => {
  const dummyChart = {
    id: "chart-dummy",
    kind: "astrology",
    name: "李相赫",
    params: { date: "1996-05-07", time: "12:00:00" },
    houses: [],
    planets: [],
    aspects: [],
  };

  it("renders the current conversation and keeps the season in the opening", () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    const title = screen.getByRole("group", { name: "当前问策会话" });
    expect(within(title).getByRole("heading", { name: "新对话" })).toBeVisible();
    expect(within(screen.getByRole("region", { name: "对话分析工作台" })).getByRole("img", { name: /个节气/ })).toBeVisible();
    expect(screen.getByRole("button", { name: "打开对话历史" })).toBeTruthy();
  });

  it("switches models through the composer and exposes technique categories in settings", async () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    const trigger=screen.getByRole("button", { name: "选择模型和推理程度" });
    fireEvent.click(trigger);
    await screen.findByRole("combobox", { name: "对话模型" });
    chooseSelectValue("对话模型", "platform");
    expect(trigger).toHaveTextContent("本机规则引擎");
    chooseSelectValue("对话模型", "model:deepseek-chat");
    expect(trigger).toHaveTextContent("deepseek-chat");
    fireEvent.click(trigger);
    await waitFor(()=>expect(screen.queryByRole("combobox", { name: "对话模型" })).toBeNull());
    const dialog=await openAiTechniqueDetails();
    for(const name of ["全部", "西洋", "东方", "印占", "数算"]) {
      expect(within(dialog).getByRole("radio", { name })).toBeTruthy();
    }
  });

  it("adds foil to question shortcuts and keeps them as editable drafts", () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(/.+/);
    expect(screen.queryByText(/基于多模型混合推演与 Apple Intelligence 空间拟态交互/)).toBeNull();
    const suggestions = within(screen.getByRole("region", { name: "提问建议" })).getAllByRole("button");
    const book = screen.getByRole("button", { name: /拟定节气命书问题/ });
    expect(suggestions).toHaveLength(4);

    fireEvent.click(screen.getByRole("button", { name: /眼下这个节气，我该把力气用在哪/ }));
    expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveProperty("value", expect.stringContaining("请结合当前节气"));
    expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveFocus();
    expect(streamChatCompletion).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /我适合体制内稳健发展/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /我的正缘长什么样/ })).toBeTruthy();

    fireEvent.click(book);
    expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveValue(NOVICE_MASTER_PROMPT);
    fireEvent.click(screen.getByText("更多提问灵感"));
    const inspirations = PROMPT_INSPIRATIONS.map(name => screen.getByRole("button", { name }));
    for (const shortcut of [...suggestions, book, ...inspirations]) {
      expect(shortcut.parentElement).toHaveClass("xy-holographic-slot");
      expect(shortcut).toHaveClass("xy-holographic-card");
      expect(shortcut.querySelector(".xy-holographic-effect")).toHaveAttribute("aria-hidden", "true");
    }
    expect(screen.getByRole("button", { name: "近期事业官禄与财富机运推演" })).toBeVisible();
    fireEvent.click(inspirations[0]);
    expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveValue("一生格局核心与大运起伏走势");
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });

  it("verifies getDynamicSubtitle across empty, single, multi, and full combinations", () => {
    // 1. 空状态兜底
    expect(getDynamicSubtitle([])).toBe(
      "尚未选择技法。可以先挂载命盘并选择技法，或直接输入问题。"
    );

    // 2. 单一技法
    expect(getDynamicSubtitle(["bazi"])).toBe(
      "已选择四柱八字神煞。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。"
    );

    // 3. 两种技法
    expect(getDynamicSubtitle(["natal", "aspects"])).toBe(
      "已选择本命星盘坐标与相位格局。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。"
    );

    // 4. 三种技法
    expect(getDynamicSubtitle(["natal", "bazi", "ziwei"])).toBe(
      "已选择本命星盘坐标、四柱八字神煞与紫微斗数命身格局。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。"
    );

    // 5. 默认四种技法
    expect(getDynamicSubtitle(["natal", "bazi", "ziwei", "vedic"])).toBe(
      "已选择本命星盘坐标、四柱八字神煞、紫微斗数命身格局与印度吠陀九曜。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。"
    );

    // 6. 超过 4 种技法时优雅聚合
    expect(
      getDynamicSubtitle(["natal", "aspects", "dignities", "firdaria", "bazi"])
    ).toBe(
      "已选择本命星盘坐标、相位格局、古典尊贵力量等 5 门学术技法。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。"
    );
  });

  it("mounts the 4 default techniques: astrology, bazi, ziwei, and vedic", async () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    await openAiTechniqueDetails();

    // 4 default mounted techniques
    const natalCheckbox = screen.getByRole("checkbox", { name: "星盘" });
    const baziCheckbox = screen.getByRole("checkbox", { name: "八字" });
    const ziweiCheckbox = screen.getByRole("checkbox", { name: "紫微斗数" });
    const vedicCheckbox = screen.getByRole("checkbox", { name: "印度占星" });

    expect(natalCheckbox).toBeChecked();
    expect(baziCheckbox).toBeChecked();
    expect(ziweiCheckbox).toBeChecked();
    expect(vedicCheckbox).toBeChecked();

    // Preset button exists
    expect(screen.getByText(/默认四相合参/)).toBeTruthy();

    // Active deck pill can be clicked to unmount
    const unmountNatalBtn = screen.getByRole("button", { name: /卸载技法 星盘/ });
    expect(unmountNatalBtn).toBeTruthy();
    fireEvent.click(unmountNatalBtn);
    expect(natalCheckbox).not.toBeChecked();

    expect(screen.getByRole("button", { name: "选择技法详情与扩展选项" })).toHaveTextContent("已勾选 3 门");

    // Click preset button to restore 4 default techniques
    fireEvent.click(screen.getByText(/默认四相合参/));
    expect(natalCheckbox).toBeChecked();

    expect(screen.getByRole("button", { name: "选择技法详情与扩展选项" })).toHaveTextContent("已勾选 4 门");
  });

  it("provides technique selection via multi-select dropdown checklist", async () => {
    render(<AIPanel currentChart={dummyChart as any} />);

    await openAiTechniqueDetails(false);

    // 1. 下拉列表触发按钮存在并初始为折叠
    const dropdownTrigger = screen.getByLabelText("选择技法详情与扩展选项");
    expect(dropdownTrigger).toBeTruthy();
    expect(dropdownTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(dropdownTrigger.textContent).toContain("全部技法详情（含扩展）");
    expect(dropdownTrigger.textContent).toContain("已勾选 4 门");
    expect(dropdownTrigger.textContent).toContain("展开勾选列表");
    expect(screen.queryByRole("group", { name: "技法详情与扩展选项" })).toBeNull();

    // 2. 点击展开下拉勾选列表
    fireEvent.click(dropdownTrigger);
    expect(dropdownTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(dropdownTrigger.textContent).toContain("收起列表");
    expect(screen.getByRole("group", { name: "技法详情与扩展选项" })).toBeVisible();

    // 3. 在下拉列表中勾选未挂载的技法（例如：生年四化与流年运化）
    const sihuaCheckbox = screen.getByRole("checkbox", { name: "紫微斗数（生年四化与流年运化）" });
    expect(sihuaCheckbox).not.toBeChecked();

    fireEvent.click(sihuaCheckbox);
    expect(sihuaCheckbox).toBeChecked();
    expect(dropdownTrigger.textContent).toContain("已勾选 5 门");

    // 4. 点击下拉列表底部的“收起下拉列表”按钮关闭
    const closeDropdownBtn = screen.getByText("收起下拉列表 ✕");
    fireEvent.click(closeDropdownBtn);
    expect(dropdownTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("group", { name: "技法详情与扩展选项" })).toBeNull();
  });

  it("renders floating liquid glass input dock with template switch and send button", () => {
    render(<AIPanel currentChart={dummyChart as any} />);

    // Dock container and template button
    const templateBtn = screen.getByTitle(/点击切换解读模板/);
    expect(templateBtn).toBeTruthy();
    expect(templateBtn.textContent).toContain("综合");

    fireEvent.click(templateBtn);
    expect(templateBtn.textContent).toContain("聚焦");

    // Send button exists
    const sendBtn = screen.getByRole("button", { name: "发送消息" });
    expect(sendBtn).toBeTruthy();
    expect(sendBtn).toBeDisabled(); // Disabled when question is empty
  });

  it("supports mobile sheet drawer trigger for on-the-fly technique configuration", () => {
    render(<AIPanel currentChart={dummyChart as any} />);

    // Mobile trigger button
    const mobileTrigger = screen.getByLabelText("打开技法与命盘设置");
    expect(mobileTrigger).toBeTruthy();

    // Click to open sheet
    fireEvent.click(mobileTrigger);

    // Modal drawer is open
    const sheetDialog = screen.getByRole("dialog", { name: "技法与排盘设置" });
    expect(sheetDialog).toBeTruthy();

    // Click Done to close
    const doneBtn = screen.getByRole("button", { name: "完成" });
    fireEvent.click(doneBtn);
    expect(screen.queryByRole("dialog", { name: "技法与排盘设置" })).toBeNull();
  });

  it("keeps source transparency and sends the actual scenario question while retaining portal onboarding", async () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    fireEvent.click(screen.getByRole("button", { name: /命盘与实况/ }));
    const ctxBar = screen.getByRole("region", { name: "AI命盘上下文状态" });
    expect(ctxBar).toHaveTextContent("已选择命盘：李相赫");
    expect(screen.getByRole("button", { name: "打开技法与命盘设置" })).toHaveTextContent("(4)");
    await waitFor(() => expect(ctxBar).not.toHaveTextContent("技法计算中"));
    fireEvent.click(screen.getByRole("button", { name: /我适合体制内稳健发展/ }));
    expect(screen.getByRole("textbox", { name: "输入研判问题" })).toHaveProperty("value", expect.stringContaining("官禄宫"));
    expect(streamChatCompletion).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(()=>expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    expect(vi.mocked(streamChatCompletion).mock.calls[0][0].messages.at(-1)?.content).toContain("官禄宫");
    const onSelectTech = vi.fn();
    render(<MobileDashboardPortal modules={[{ kind: "bazi", label: "四柱八字", description: "", optionFields: [] } as any]}
      kind="bazi" onSelectTechnique={onSelectTech} onNavigateToAi={vi.fn()} />);
    expect(screen.getByLabelText("新手三步快速引导")).toBeTruthy();
    expect(screen.getByLabelText("问事寻津场景导览")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /排四柱八字/ }));
    expect(onSelectTech).toHaveBeenCalledWith("bazi");
  });

});
