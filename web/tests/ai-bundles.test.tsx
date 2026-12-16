import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { getDefaultCustomConfig, saveStoredCustomConfig, setStoredAiMode, streamChatCompletion } from "../src/aiModelService";
import { AiBundlePanel } from "../src/ai/AiBundlePanel";
import { closeAiSettings, openAiSettingsTab } from "./helpers/aiWorkspaceNavigation";
import {
  createMaterialRecord,
  createTemplateRecord,
  loadActiveTemplateId,
  loadMaterials,
  saveActiveTemplateId,
  saveMaterials,
  saveTemplates,
  DEFAULT_ADVANCED_SETTINGS,
} from "../src/ai/aiWorkspaceStore";

vi.mock("../src/aiModelService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/aiModelService")>()),
  streamChatCompletion: vi.fn(async () => "模拟回复"),
}));

const chart = {
  name: "测试命盘", kind: "astrology",
  params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "female" },
  coreVersion: "v1", result: {}, calculatedAt: "2026-10-01",
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setStoredAiMode("custom");
  saveStoredCustomConfig(getDefaultCustomConfig());
  vi.mocked(streamChatCompletion).mockClear();
});
afterEach(() => vi.useRealTimers());

describe("AI 组合", () => {
  it("组合恢复采样参数并将它们用于实际对话请求", async () => {
    localStorage.setItem("xuanyu.ai.mode", "custom");
    localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), utility: { model: "utility-model" } }));
    render(<AIPanel currentChart={chart as any} />);
    await openAiSettingsTab("进阶");
    fireEvent.change(screen.getByLabelText("对话温度"), { target: { value: "0.3" } });
    fireEvent.change(screen.getByLabelText("对话 top_p"), { target: { value: "0.8" } });
    await openAiSettingsTab("模版");
    fireEvent.click(screen.getByRole("button", { name: "保存当前组合" }));
    fireEvent.change(screen.getByLabelText("组合名称"), { target: { value: "采样组合" } });
    fireEvent.click(screen.getByRole("button", { name: "保存组合" }));
    await openAiSettingsTab("进阶");
    fireEvent.change(screen.getByLabelText("对话温度"), { target: { value: "1.1" } });
    fireEvent.change(screen.getByLabelText("对话 top_p"), { target: { value: "0.5" } });
    await openAiSettingsTab("模版");
    fireEvent.click(screen.getByRole("button", { name: "套用组合 采样组合" }));
    await closeAiSettings();
    fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "问题" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    expect(vi.mocked(streamChatCompletion).mock.calls[0][0].sampling).toEqual(expect.objectContaining({ temperature: 0.3, topP: 0.8 }));
  });

  it("保存并恢复资料与模板后，实际发送使用恢复的内容", async () => {
    const first = createMaterialRecord({ name: "依据", content: "组合使用的资料", enabled: true });
    const second = createMaterialRecord({ name: "其他", content: "不应注入的资料", enabled: false });
    const template = createTemplateRecord({ name: "口径", content: "回答问题：{{user_prompt}}" });
    saveMaterials([first, second]);
    saveTemplates([template]);
    saveActiveTemplateId(template.id);

    const view = render(<AIPanel currentChart={chart as any} />);
    await openAiSettingsTab("模版");
    fireEvent.click(screen.getByRole("button", { name: "保存当前组合" }));
    fireEvent.change(screen.getByLabelText("组合名称"), { target: { value: "我的组合" } });
    fireEvent.change(screen.getByLabelText("组合附加指令"), { target: { value: "请按古典口径说明依据" } });
    fireEvent.click(screen.getByRole("button", { name: "保存组合" }));

    fireEvent.click(screen.getByLabelText("停用模版 口径"));
    await openAiSettingsTab("资料");
    fireEvent.click(screen.getByLabelText("启用资料 依据"));
    fireEvent.click(screen.getByLabelText("启用资料 其他"));
    view.unmount();

    render(<AIPanel currentChart={chart as any} />);
    await openAiSettingsTab("模版");
    fireEvent.click(screen.getByRole("button", { name: "套用组合 我的组合" }));
    expect(loadActiveTemplateId()).toBe(template.id);
    expect(loadMaterials().map((item) => item.enabled)).toEqual([true, false]);
    await closeAiSettings();
    fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "当前问题" } });
    fireEvent.click(screen.getByRole("button", { name: "详情" }));
    expect(screen.getByTestId("ai-send-system-preview")).toHaveTextContent("请按古典口径说明依据");
    await act(async () => fireEvent.click(screen.getByTitle("发送消息")));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    const system = vi.mocked(streamChatCompletion).mock.calls[0][0].messages[0].content;
    expect(system).toContain("组合使用的资料");
    expect(system).not.toContain("不应注入的资料");
    expect(system).toContain("回答问题：当前问题");
    expect(system).toContain("请按古典口径说明依据");
  });

  it("引用的资料被删除后不改变当前选择，并说明原因", async () => {
    const material = createMaterialRecord({ name: "待删除", content: "仅用于组合", enabled: true });
    saveMaterials([material]);
    render(<AIPanel currentChart={chart as any} />);
    await openAiSettingsTab("模版");
    fireEvent.click(screen.getByRole("button", { name: "保存当前组合" }));
    fireEvent.change(screen.getByLabelText("组合名称"), { target: { value: "旧组合" } });
    fireEvent.click(screen.getByRole("button", { name: "保存组合" }));

    await openAiSettingsTab("资料");
    fireEvent.click(screen.getByLabelText("删除资料 待删除"));
    fireEvent.click(screen.getByLabelText("确认删除资料 待删除"));
    expect(loadMaterials()).toEqual([]);
    await openAiSettingsTab("模版");
    fireEvent.click(screen.getByRole("button", { name: "套用组合 旧组合" }));
    expect(screen.getByRole("alert")).toHaveTextContent("未套用");
    expect(loadMaterials()).toEqual([]);
  });

  it("停用组合指令后发送内容不再包含该指令", async () => {
    render(<AIPanel currentChart={chart as any} />);
    await openAiSettingsTab("模版");
    fireEvent.click(screen.getByRole("button", { name: "保存当前组合" }));
    fireEvent.change(screen.getByLabelText("组合名称"), { target: { value: "可停用组合" } });
    fireEvent.change(screen.getByLabelText("组合附加指令"), { target: { value: "只用于当前组合的指令" } });
    fireEvent.click(screen.getByRole("button", { name: "保存组合" }));
    fireEvent.click(screen.getByRole("button", { name: "套用组合 可停用组合" }));
    await closeAiSettings();
    expect(screen.getByText(/组合指令已启用：可停用组合/)).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "停用组合指令" }));
    fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "问题" } });
    await act(async () => fireEvent.click(screen.getByTitle("发送消息")));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalledTimes(1));
    expect(vi.mocked(streamChatCompletion).mock.calls[0][0].messages[0].content).not.toContain("只用于当前组合的指令");
  });

  it("独立面板中的操作通知保持显示三秒", () => {
    vi.useFakeTimers();
    render(<AiBundlePanel snapshot={{ materialIds: [], templateId: null, techniqueKeys: [], mode: "platform", settings: DEFAULT_ADVANCED_SETTINGS }} materials={[]} templates={[]} techniques={[]} onApply={() => null} />);
    fireEvent.click(screen.getByRole("button", { name: "保存当前组合" }));
    fireEvent.change(screen.getByLabelText("组合名称"), { target: { value: "提示测试" } });
    fireEvent.click(screen.getByRole("button", { name: "保存组合" }));
    expect(screen.getByText("组合已保存")).toBeVisible();
    act(() => vi.advanceTimersByTime(2999));
    expect(screen.getByText("组合已保存")).toBeVisible();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByText("组合已保存")).toBeNull();
  });
});
