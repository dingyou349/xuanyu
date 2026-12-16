import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from "../src/aiModelService";
import { openAiHistory, openAiSettingsDialog, openAiTechniqueDetails, closeAiTechniqueDetails } from "./helpers/aiWorkspaceNavigation";
import { getDynamicSubtitle } from "../src/ai/AiChatStreamView";
import { MobileDashboardPortal } from "../src/MobileDashboardPortal";

vi.mock("../src/api", async importOriginal => ({
  ...await importOriginal<typeof import("../src/api")>(),
  api: vi.fn().mockImplementation((url: string) => {
    if (url.includes("/ai/status")) {
      return Promise.resolve({
        configured: true,
        providerLabel: "平台内置大模型",
        model: "DeepSeek-V3 / 星平合参专业模型",
      });
    }
    if (url.includes("/charts/summaries")) {
      return Promise.resolve([{ id: "chart-1", name: "李相赫", kind: "astrology", params: { date: "1996-05-07" } }]);
    }
    if (url.includes("/ai/analyses")) return Promise.resolve([]);
    return Promise.resolve({});
  }),
  getSessionGeneration: vi.fn(() => 1),
  isSessionCurrent: vi.fn(() => true),
}));

vi.mock("../src/aiModelService", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/aiModelService")>();
  return { ...actual, streamChatCompletion: vi.fn(async () => "模拟场景回复") };
});

beforeEach(() => {
  localStorage.clear();
  vi.mocked(streamChatCompletion).mockReset().mockResolvedValue("模拟场景回复");
});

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

  it("renders the opening stage with subject context and history drawer entry", async () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    expect(screen.getByRole("region", { name: "灵枢智能体开场引导" })).toBeVisible();
    expect(screen.getByText("李相赫")).toBeVisible();
    await openAiHistory();
    expect(screen.getByRole("dialog", { name: "对话历史" })).toBeVisible();
  });

  it("switches models through the composer and exposes technique categories in settings", async () => {
    saveStoredCustomConfig(getDefaultCustomConfig());
    setStoredAiMode("custom");
    render(<AIPanel currentChart={dummyChart as any} />);
    const trigger = screen.getByRole("button", { name: "切换推演模型" });
    fireEvent.click(trigger);
    const configBtn = await screen.findByRole("button", { name: "配置模型" });
    expect(configBtn).toBeVisible();
    fireEvent.click(trigger);

    const dialog = await openAiTechniqueDetails();
    for (const name of ["全部", "西洋", "东方", "印占", "数算"]) {
      expect(within(dialog).getByRole("radio", { name })).toBeTruthy();
    }
  });

  it("shows service cards, prefills/submits prompts, and opens subject, technique, and model setup", async () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/.+/);
    const serviceGrid = screen.getByRole("group", { name: "六大多维命理服务入口" });
    expect(within(serviceGrid).getAllByRole("button")).toHaveLength(6);

    fireEvent.click(screen.getByRole("button", { name: "切换或编辑命主档案" }));
    expect(await screen.findByText(/当前命主档案/)).toBeVisible();
    expect(screen.getByRole("button", { name: "编辑 / 新建生辰" })).toBeVisible();

    const dialog = await openAiTechniqueDetails();
    expect(dialog).toBeVisible();
    await closeAiTechniqueDetails();

    await openAiSettingsDialog();
    expect(screen.getByRole("dialog", { name: /模型接入与灵枢设置/ })).toBeVisible();
    expect(streamChatCompletion).not.toHaveBeenCalled();
  });

  it("sends a software starter with the built-in manual through the normal chat flow", async () => {
    saveStoredCustomConfig({ ...getDefaultCustomConfig(), endpoint: "https://example.test/v1", model: "test-model" });
    setStoredAiMode("custom");
    render(<AIPanel />);
    const input = screen.getByRole("textbox", { name: "输入研判问题" });
    fireEvent.change(input, { target: { value: "先帮我说明问策的用法" } });
    fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1), { timeout: 10000 });
    const request = vi.mocked(streamChatCompletion).mock.calls[0][0];
    expect(request.messages.at(-1)?.content).toBe("先帮我说明问策的用法");
    expect(request.messages[0].content).toContain("【玄语软件帮助】");
    expect(request.messages[0].content).toContain("批量导出");
    expect(request.messages[0].content).toContain("支持的术数");
    expect(await screen.findByText("模拟场景回复")).toBeVisible();
  });

  it("authorizes one background example request per source and selected model without leaking archive data", async () => {
    saveStoredCustomConfig({ ...getDefaultCustomConfig(), endpoint: "http://127.0.0.1:19789/v1", apiKey: "synthetic-token" });
    setStoredAiMode("custom");
    let finishOld!: (text: string) => void;
    const requests = vi.mocked(streamChatCompletion);
    requests.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }));
    requests.mockResolvedValueOnce('["问策有哪些基本功能？","有哪些排盘技法？","如何挂载案例？"]');
    const view = render(<AIPanel currentChart={dummyChart as any} />);
    expect(requests).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "启用 AI 例题" }));
    await waitFor(() => expect(requests).toHaveBeenCalledTimes(1));
    const first = requests.mock.calls[0][0];
    expect(JSON.stringify(first.messages)).toContain("命盘的财运事业");
    expect(JSON.stringify(first.messages)).not.toMatch(/李相赫|1996-05-07|synthetic-token/);
    expect(screen.getByText("正在生成 AI 例题…")).toBeVisible();
    view.rerender(<AIPanel currentChart={null} />);
    await act(async () => { finishOld('["命盘的旧例题一","命盘的旧例题二"]'); });
    expect(screen.queryByText("命盘的旧例题一")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "启用 AI 例题" }));
    await waitFor(() => expect(requests).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("button", { name: "问策有哪些基本功能？" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "关闭 AI 例题" }));
    expect(screen.queryByRole("region", { name: "提问建议" })).toBeNull();
  });

  it("verifies getDynamicSubtitle across empty, single, multi, and full combinations", () => {
    expect(getDynamicSubtitle([])).toBe("尚未选择技法。可以先关联命盘并选择技法，或直接输入问题。");
    expect(getDynamicSubtitle(["bazi"])).toBe("已选择四柱八字神煞。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。");
    expect(getDynamicSubtitle(["natal", "aspects"])).toBe("已选择本命星盘坐标与相位格局。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。");
    expect(getDynamicSubtitle(["natal", "bazi", "ziwei"])).toBe("已选择本命星盘坐标、四柱八字神煞与紫微斗数命身格局。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。");
    expect(getDynamicSubtitle(["natal", "bazi", "ziwei", "vedic"])).toBe("已选择本命星盘坐标、四柱八字神煞、紫微斗数命身格局与印度吠陀九曜。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。");
    expect(getDynamicSubtitle(["natal", "aspects", "dignities", "firdaria", "bazi"])).toBe("已选择本命星盘坐标、相位格局、古典尊贵力量等 5 门学术技法。发送前可查看实际取得的结果，未提供的内容不会作为盘面事实。");
  });

  it("mounts technique selector defaults and preset toggle inside technique dialog", async () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    const dialog = await openAiTechniqueDetails();

    expect(within(dialog).getByRole("checkbox", { name: "星盘" })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: "八字" })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: "紫微斗数" })).toBeChecked();
    expect(within(dialog).getByRole("checkbox", { name: "印度占星" })).toBeChecked();
    expect(within(dialog).getByText(/默认四相合参/)).toBeTruthy();

    fireEvent.click(within(dialog).getAllByRole("button", { name: /移除技法 星盘/ })[0]);
    expect(within(dialog).getByRole("checkbox", { name: "星盘" })).not.toBeChecked();
    expect(within(dialog).getByRole("button", { name: "选择技法详情与扩展选项" })).toHaveTextContent("已勾选 3 门");

    fireEvent.click(within(dialog).getByText(/默认四相合参/));
    expect(within(dialog).getByRole("checkbox", { name: "星盘" })).toBeChecked();
    expect(within(dialog).getByRole("button", { name: "选择技法详情与扩展选项" })).toHaveTextContent("已勾选 4 门");
  });

  it("provides technique selection via multi-select dropdown checklist", async () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    const dialog = await openAiTechniqueDetails(false);

    const dropdownTrigger = within(dialog).getByLabelText("选择技法详情与扩展选项");
    expect(dropdownTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(dropdownTrigger.textContent).toContain("全部技法详情（含扩展）");
    expect(dropdownTrigger.textContent).toContain("已勾选 4 门");

    fireEvent.click(dropdownTrigger);
    expect(dropdownTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(within(dialog).getByRole("group", { name: "技法详情与扩展选项" })).toBeVisible();

    const sihuaCheckbox = within(dialog).getByRole("checkbox", { name: "紫微斗数（生年四化与流年运化）" });
    expect(sihuaCheckbox).not.toBeChecked();
    fireEvent.click(sihuaCheckbox);
    expect(sihuaCheckbox).toBeChecked();
    expect(dropdownTrigger.textContent).toContain("已勾选 5 门");

    fireEvent.click(within(dialog).getByText("收起下拉列表 ✕"));
    expect(dropdownTrigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("renders composer with mode switch and send button", () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    expect(screen.queryByTitle(/点击切换解读模板/)).toBeNull();
    expect(screen.getByRole("button", { name: "问策模式" })).toBeTruthy();

    const sendBtn = screen.getByRole("button", { name: "发送消息" });
    expect(sendBtn).toBeTruthy();
    expect(sendBtn).toBeDisabled();
  });

  it("supports technique dialog and retains MobileDashboardPortal onboarding", async () => {
    render(<AIPanel currentChart={dummyChart as any} />);
    const dialog = await openAiTechniqueDetails();
    expect(dialog).toBeVisible();
    await closeAiTechniqueDetails();

    const onSelectTech = vi.fn();
    render(
      <MobileDashboardPortal
        modules={[{ kind: "bazi", label: "四柱八字", description: "", optionFields: [] } as any]}
        kind="bazi"
        onSelectTechnique={onSelectTech}
        onNavigateToAi={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("新手三步快速引导")).toBeTruthy();
    expect(screen.getByLabelText("问事寻津场景导览")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /排四柱八字/ }));
    expect(onSelectTech).toHaveBeenCalledWith("bazi");
  });
});
