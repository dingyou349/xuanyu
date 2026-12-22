import { openAiSettingsTab, closeAiSettings } from "./helpers/aiWorkspaceNavigation";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AIPanel } from "../src/AIPanel";
import { getDefaultCustomConfig, streamChatCompletion } from "../src/aiModelService";
import { AiAdvancedPanel } from "../src/ai/AiAdvancedPanel";
import { DEFAULT_ADVANCED_SETTINGS, loadAdvancedSettings, saveAdvancedSettings } from "../src/ai/aiWorkspaceStore";
import { MODEL_ROUTING_KEY, updateModelRoute } from "../src/ai/modelRouting";

vi.mock("../src/aiModelService", async original => ({
  ...await original<typeof import("../src/aiModelService")>(),
  streamChatCompletion: vi.fn(async () => "测试回答"),
}));
vi.mock("../src/ai/pairComputation", async original => {
  const actual = await original<typeof import("../src/ai/pairComputation")>();
  const { pairComputationSignature } = await import("../src/ai/pairContext");
  return { ...actual, prepareSingleTechniqueResults: vi.fn(async (source: Record<string, unknown>, keys: string[]) => ({
    signature: pairComputationSignature(source, null, keys), self: {}, partner: {}, relationships: [],
  })) };
});

const measureElement = HTMLElement.prototype.getBoundingClientRect;
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.dataset.slot === "slider-control") return new DOMRect(0, 0, 230, 28);
    if (this.dataset.slot === "slider-thumb") return new DOMRect(0, 0, 28, 28);
    return measureElement.call(this);
  });
});
afterEach(() => vi.restoreAllMocks());

it("保存并恢复思考档", async () => {
  localStorage.clear();
  const settings = { ...DEFAULT_ADVANCED_SETTINGS };
  render(<AiAdvancedPanel settings={settings} onChangeSettings={saveAdvancedSettings} />);
  const slider = await screen.findByRole("slider", { name: "思考深度" });
  fireEvent.change(slider, { target: { value: "3" } });
  expect(loadAdvancedSettings().thinkingLevel).toBe("high");
});

it("思考档与预览跟随选中的模型并进入实际发送参数", async () => {
  localStorage.clear();
  localStorage.setItem("xuanyu.ai.mode", "custom");
  localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), providerPreset: "openai", model: "o3" }));
  const view = render(<AIPanel currentChart={{ kind: "astrology", name: "测试盘", params: { date: "2000-01-01", time: "12:00:00" }, result: {} } as any} />);
  await openAiSettingsTab(/进阶/);
  const slider = await screen.findByRole("slider", { name: "思考深度" });
  fireEvent.change(slider, { target: { value: "3" } });
  await closeAiSettings();
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "测试模型设置" } });
  const preview = screen.getByTestId("ai-send-context-preview");
  fireEvent.click(within(preview).getByRole("button", { name: "详情" }));
  const detailDialog = await screen.findByRole("dialog", { name: "发送预览详情" });
  expect(detailDialog).toHaveTextContent("思考档 高");
  expect(detailDialog).toHaveTextContent("不发送温度及 top_p");
  await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
  await waitFor(() => expect(streamChatCompletion).toHaveBeenCalled());
  expect(vi.mocked(streamChatCompletion).mock.calls.at(-1)![0].sampling?.thinkingLevel).toBe("high");
  view.unmount();
});

it.each([
  ["gpt-5.4", "思考档 最高（按极高发送）"],
  ["gpt-6.1-sol", "思考档 最高"],
  ["o3", "思考档 最高（按高发送）"],
])("预览显示 %s 本轮实际思考档", async (model, expected) => {
  localStorage.clear();
  localStorage.setItem("xuanyu.ai.mode", "custom");
  localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), providerPreset: "openai", model }));
  const view = render(<AIPanel currentChart={{ kind: "astrology", name: "测试盘", params: { date: "2000-01-01", time: "12:00:00" }, result: {} } as any} />);
  await openAiSettingsTab(/进阶/);
  const slider = await screen.findByRole("slider", { name: "思考深度" });
  fireEvent.change(slider, { target: { value: "5" } });
  await closeAiSettings();
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "测试模型设置" } });
  const preview = screen.getByTestId("ai-send-context-preview");
  fireEvent.click(within(preview).getByRole("button", { name: "详情" }));
  expect(await screen.findByRole("dialog", { name: "发送预览详情" })).toHaveTextContent(expected);
  view.unmount();
});

it("终稿路由的思考档覆盖全局值，预览与实际使用的路由一致", async () => {
  localStorage.clear();
  localStorage.setItem("xuanyu.ai.mode", "custom");
  localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), providerPreset: "openai", model: "gpt-6.1-sol" }));
  updateModelRoute("final", { thinkingLevel: "xhigh" });
  const view = render(<AIPanel currentChart={{ kind: "astrology", name: "测试盘", params: { date: "2000-01-01", time: "12:00:00" }, result: {} } as any} />);
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "测试路由" } });
  const preview = screen.getByTestId("ai-send-context-preview");
  fireEvent.click(within(preview).getByRole("button", { name: "详情" }));
  expect(await screen.findByRole("dialog", { name: "发送预览详情" })).toHaveTextContent("思考档 极高");
  await waitFor(() => expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled());
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
  await waitFor(() => expect(vi.mocked(streamChatCompletion).mock.calls.at(-1)?.[0].routeOverride?.thinkingLevel).toBe("xhigh"));
  view.unmount();
});

it("损坏的模型方案阻止发送并保留输入，不进入假等待状态", async () => {
  localStorage.clear();
  localStorage.setItem("xuanyu.ai.mode", "custom");
  localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), providerPreset: "openai", model: "gpt-6.1-sol" }));
  localStorage.setItem(MODEL_ROUTING_KEY, "{broken");
  vi.mocked(streamChatCompletion).mockClear();
  const view = render(<AIPanel currentChart={null} />);
  const question = screen.getByRole("textbox", { name: "输入研判问题" });
  fireEvent.change(question, { target: { value: "保留这条问题" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
  expect(screen.getByText(/模型方案数据损坏/)).toBeVisible();
  expect(question).toHaveValue("保留这条问题");
  expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled();
  expect(streamChatCompletion).not.toHaveBeenCalled();
  view.unmount();
});

it("其他标签改变模型方案后先更新预览，保留输入，重试才发送", async () => {
  localStorage.clear();
  localStorage.setItem("xuanyu.ai.mode", "custom");
  localStorage.setItem("xuanyu.ai.custom_config", JSON.stringify({ ...getDefaultCustomConfig(), providerPreset: "openai", model: "gpt-6.1-sol" }));
  vi.mocked(streamChatCompletion).mockClear();
  const view = render(<AIPanel currentChart={null} />);
  const question = screen.getByRole("textbox", { name: "输入研判问题" });
  fireEvent.change(question, { target: { value: "跨标签模型检查" } });
  localStorage.setItem(MODEL_ROUTING_KEY, JSON.stringify({version:1, routes:{final:{thinkingLevel:"high"}}, profiles:{}, active:""}));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
  expect(screen.getByText(/模型方案已变化/)).toBeVisible();
  expect(question).toHaveValue("跨标签模型检查");
  expect(streamChatCompletion).not.toHaveBeenCalled();
  const preview = screen.getByTestId("ai-send-context-preview");
  fireEvent.click(within(preview).getByRole("button", { name: "详情" }));
  expect(await screen.findByRole("dialog", { name: "发送预览详情" })).toHaveTextContent("思考档 高");
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "发送消息" })));
  await waitFor(() => expect(vi.mocked(streamChatCompletion).mock.calls.at(-1)?.[0].routeOverride?.thinkingLevel).toBe("high"));
  view.unmount();
});
