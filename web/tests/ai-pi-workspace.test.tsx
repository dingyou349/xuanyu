import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AIPanel } from "../src/AIPanel";
import { getDefaultCustomConfig } from "../src/aiModelService";
import { DEFAULT_ADVANCED_SETTINGS, saveAdvancedSettings, saveMaterials } from "../src/ai/aiWorkspaceStore";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { RESPONSIVE_QUERIES } from "../src/design/breakpoints";
import type { PiToolDefinition } from "../src/ai/piModelTransport";
import type { Chart } from "../src/types";

const { model } = vi.hoisted(() => ({ model: vi.fn() }));
vi.mock("../src/ai/piModelTransport", () => ({
  streamPiModel: (request: { beforeDispatch: () => void }) => {
    request.beforeDispatch();
    return model(request);
  },
}));

const secret = "只读工具测试资料正文";
const chart: Chart = {
  id: "fixture-chart", kind: "bazi", name: "未发送的命盘名称", coreVersion: "test", calculatedAt: "",
  params: { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "" }, result: {},
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  model.mockReset();
  localStorage.setItem("horosa.ai.mode", "custom");
  localStorage.setItem("horosa.ai.custom_config", JSON.stringify({
    ...getDefaultCustomConfig(), endpoint: "https://example.test/v1", model: "fixture-model",
  }));
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, materialInjectionEnabled: true });
  saveMaterials([{ id: "fixture", name: "启用资料", folderId: null, content: secret, enabled: true, createdAt: 1, updatedAt: 1 }]);
});

afterEach(() => { vi.unstubAllGlobals(); });

function start() {
  fireEvent.click(screen.getByRole("button", { name: "问策模式" }));
  fireEvent.click(screen.getByText("命盘与资料", { exact: true }));
  fireEvent.change(screen.getByRole("textbox", { name: "输入研判问题" }), { target: { value: "请读资料" } });
  fireEvent.click(screen.getByRole("button", { name: "发送消息" }));
}

function enableToolReview() {
  saveAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, materialInjectionEnabled: true, reviewToolResults: true });
}

it("默认按需发送工具结果，并在回复旁保留可展开的步骤", async () => {
  model.mockResolvedValueOnce({ text: "", toolCalls: [{ id: "call-1", name: "read_enabled_materials", arguments: {} }] })
    .mockResolvedValueOnce({ text: "资料已总结", toolCalls: [] });
  render(<AIPanel currentChart={null} />);
  start();

  await screen.findByText("资料已总结");
  expect(screen.queryByRole("button", { name: "允许发送" })).toBeNull();
  expect(model).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(model.mock.calls[0][0].messages)).not.toContain(secret);
  expect(model.mock.calls[1][0].messages).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: "tool", content: expect.stringContaining(secret), callId: "call-1" }),
  ]));
  const receipt = screen.getByRole("button", { name: "工具步骤 · 1" });
  expect(receipt).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(receipt);
  const activity = screen.getByRole("region", { name: "工具问策" });
  expect(within(activity).getByText("已纳入请求")).toBeVisible();
  expect(activity).not.toHaveTextContent(secret);
  const preview = within(screen.getByTestId("ai-send-context-preview"));
  expect(preview.getByText("按需自动发送已启用的工具资料")).toBeVisible();
  fireEvent.click(preview.getByRole("button", { name: "发送详情" }));
  expect(preview.getByRole("region", { name: "发送预览详情" })).toBeVisible();
  await waitFor(() => expect(localStorage.getItem("horosa.ai.sessions.v2")).toContain("资料已总结"));
  expect(localStorage.getItem("horosa.ai.sessions.v2")).not.toContain(secret);
});

it("从真实问策输入舱开启 Pi，预览后才把本机资料发给模型", async () => {
  enableToolReview();
  model.mockResolvedValueOnce({ text: "", toolCalls: [{ id: "call-1", name: "read_enabled_materials", arguments: {} }] })
    .mockResolvedValueOnce({ text: "资料已总结", toolCalls: [] });
  render(<AIPanel currentChart={null} />);
  start();
  const activity = await screen.findByRole("region", { name: "工具问策" });
  const approve = await within(activity).findByRole("button", { name: "允许发送" });
  expect(screen.getByText("待确认工具内容")).toBeVisible();
  expect(activity).toHaveTextContent(secret);
  expect(JSON.stringify(model.mock.calls[0][0].messages)).not.toContain(secret);
  expect(model.mock.calls[0][0].tools).toEqual(expect.arrayContaining([expect.objectContaining({ name: "read_enabled_materials" })]));
  fireEvent.change(screen.getByRole("textbox", { name: "补充要求" }), { target: { value: "只总结要点" } });
  fireEvent.click(screen.getByRole("button", { name: "提交补充" }));
  fireEvent.click(approve);
  await screen.findByText("资料已总结");
  const receipt = screen.getByRole("button", { name: "工具步骤 · 1" });
  expect(receipt).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(receipt);
  expect(within(screen.getByRole("region", { name: "工具问策" })).getByText("已允许")).toBeVisible();
  expect(model.mock.calls[1][0].messages).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: "tool", content: expect.stringContaining(secret), callId: "call-1" }),
    expect.objectContaining({ role: "user", content: "只总结要点" }),
  ]));
  await waitFor(() => expect(localStorage.getItem("horosa.ai.sessions.v2")).toContain("资料已总结"));
  expect(localStorage.getItem("horosa.ai.sessions.v2")).not.toContain(secret);
});

it("生成中可在同一个输入框补充，并阻止排队时重复提交", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === RESPONSIVE_QUERIES.workbenchPhone,
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  let returnTools!: (value: { text: string; toolCalls: { id: string; name: string; arguments: object }[] }) => void;
  model.mockImplementationOnce(() => new Promise(resolve => { returnTools = resolve; }))
    .mockResolvedValueOnce({ text: "已按补充回答", toolCalls: [] });
  render(<AIPanel currentChart={null} />);
  const composer = screen.getByRole("textbox", { name: "输入研判问题" });
  start();
  await waitFor(() => expect(model).toHaveBeenCalledTimes(1));

  const steering = screen.getByRole("textbox", { name: "补充要求" });
  expect(steering).toBe(composer);
  expect(screen.getByRole("button", { name: "停止生成" })).toBeEnabled();

  fireEvent.click(screen.getByRole("button", { name: "更多问策操作" }));
  const actions = screen.getByRole("dialog", { name: "问策操作" });
  fireEvent.click(within(actions).getByRole("button", { name: "命令帮助" }));
  const help = screen.getByRole("region", { name: "斜杠命令帮助" });
  fireEvent.click(within(help).getByRole("button", { name: /^\/status/ }));
  expect(composer).toHaveValue("/status");
  expect(composer).toHaveFocus();
  expect(screen.getByRole("button", { name: "发送消息" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "停止生成" })).toBeEnabled();

  fireEvent.change(steering, { target: { value: "/2026/11/26 只看这个日期" } });
  expect(screen.getByRole("button", { name: "提交补充" })).toBeEnabled();
  fireEvent.change(steering, { target: { value: "  \n " } });
  const submit = screen.getByRole("button", { name: "提交补充" });
  expect(submit).toBeDisabled();
  fireEvent.keyDown(steering, { key: "Enter", ctrlKey: true });
  expect(steering).toHaveValue("  \n ");

  const supplement = "只列三点\n最后给出时间";
  fireEvent.change(steering, { target: { value: `  ${supplement}  ` } });
  fireEvent.keyDown(steering, { key: "Enter" });
  fireEvent.compositionStart(steering);
  fireEvent.keyDown(steering, { key: "Enter", ctrlKey: true });
  fireEvent.compositionEnd(steering);
  fireEvent.keyDown(steering, { key: "Enter", metaKey: true, isComposing: true });
  expect(steering).toHaveValue(`  ${supplement}  `);
  fireEvent.keyDown(steering, { key: "Enter", metaKey: true });
  expect(steering).toHaveFocus();
  expect(steering).toHaveValue("");
  expect(screen.getByText("补充已提交，等待下一步")).toBeVisible();

  fireEvent.change(steering, { target: { value: "下一轮再问的草稿" } });
  fireEvent.keyDown(steering, { key: "Enter", ctrlKey: true });
  expect(submit).toBeDisabled();
  returnTools({ text: "", toolCalls: [{ id: "call-1", name: "read_enabled_materials", arguments: {} }] });
  await screen.findByText("已按补充回答");
  expect(model).toHaveBeenCalledTimes(2);
  expect(model.mock.calls[1][0].messages).toEqual(expect.arrayContaining([
    expect.objectContaining({ role: "user", content: supplement }),
  ]));
  expect(model.mock.calls[1][0].messages).not.toEqual(expect.arrayContaining([
    expect.objectContaining({ role: "user", content: "下一轮再问的草稿" }),
  ]));
  expect(screen.getByRole("textbox", { name: "输入研判问题" })).toBe(composer);
  expect(composer).toHaveValue("下一轮再问的草稿");
});

it.each(["停止", "模型失败"])("%s 时可从输入区取回未发送的补充和新草稿", async reason => {
  let failRequest!: (reason: Error) => void;
  model.mockImplementationOnce(() => new Promise((_resolve, reject) => { failRequest = reject; }));
  render(<AIPanel currentChart={null} />);
  start();
  await waitFor(() => expect(model).toHaveBeenCalledTimes(1));

  const composer = screen.getByRole("textbox", { name: "补充要求" });
  fireEvent.change(composer, { target: { value: "先看近期" } });
  fireEvent.click(screen.getByRole("button", { name: "提交补充" }));
  fireEvent.change(composer, { target: { value: "保留这段草稿" } });
  if (reason === "停止") fireEvent.click(screen.getByRole("button", { name: "停止生成" }));
  failRequest(Error("测试连接断开"));

  const recover = await screen.findByRole("button", { name: "放回输入框" });
  expect(composer).toHaveValue("保留这段草稿");
  expect(model).toHaveBeenCalledTimes(1);
  fireEvent.click(recover);
  expect(composer).toHaveValue("先看近期\n\n保留这段草稿");
  expect(localStorage.getItem("horosa.ai.sessions.v2")).not.toContain("先看近期");
});

it("审批时撤销本机资料，停止该回合并丢弃旧预览", async () => {
  enableToolReview();
  model.mockResolvedValueOnce({ text: "", toolCalls: [{ id: "call-1", name: "read_enabled_materials", arguments: {} }] });
  render(<AIPanel currentChart={null} />);
  start();
  const activity = await screen.findByRole("region", { name: "工具问策" });
  const approve = await within(activity).findByRole("button", { name: "允许发送" });
  saveMaterials([]);
  fireEvent.click(approve);
  await screen.findByText(/当前命盘、资料、模型或会话已变化/);
  expect(model).toHaveBeenCalledTimes(1);
  expect(within(activity).queryByRole("region", { name: "将发送给模型的内容" })).toBeNull();
});

it("未批准的挂载命盘名称不写入会话记录，也不随下一轮请求发送", async () => {
  enableToolReview();
  model.mockResolvedValueOnce({ text: "", toolCalls: [{ id: "current", name: "get_current_context", arguments: {} }] })
    .mockResolvedValueOnce({ text: "按已知内容回答", toolCalls: [] });
  render(<AIPanel currentChart={chart} requiredSourceSignature={sourceSignature(chart)} />);
  start();
  const activity = await screen.findByRole("region", { name: "工具问策" });
  const deny = await within(activity).findByRole("button", { name: "拒绝" });
  expect(within(activity).getByRole("region", { name: "将发送给模型的内容" })).toHaveTextContent(chart.name);
  expect(within(screen.getByTestId("ai-send-context-preview")).getByText("工具资料经确认后发送")).toBeVisible();
  fireEvent.click(deny);
  await screen.findByText("按已知内容回答");
  expect(JSON.stringify(model.mock.calls)).not.toContain(chart.name);
  expect(localStorage.getItem("horosa.ai.sessions.v2")).not.toContain(chart.name);
});

it.each([["https://remote-calculation.test", false], ["http://127.0.0.1:8092", true]])("计算网关 %s 对应的盘面补算可用性为 %s", async (origin, enabled) => {
  vi.stubGlobal("HOROSA_API_BASE_URL", origin);
  model.mockResolvedValueOnce({ text: "已回答", toolCalls: [] });
  render(<AIPanel currentChart={chart} requiredSourceSignature={sourceSignature(chart)} />);
  start();
  await screen.findByText("已回答");
  const tools: PiToolDefinition[] = model.mock.calls[0][0].tools;
  expect(tools.some(tool => tool.name === "calculate_technique")).toBe(enabled);
});
