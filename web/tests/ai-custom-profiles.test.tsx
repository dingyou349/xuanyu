import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { openAiSettingsTab, closeAiSettings } from "./helpers/aiWorkspaceNavigation";
import {
  getDefaultCustomConfig, getStoredCustomConfig, loadCustomApiProfiles,
  saveCustomApiProfiles, saveStoredCustomConfig, setStoredAiMode,
} from "../src/aiModelService";

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { localStorage.clear(); sessionStorage.clear(); vi.unstubAllGlobals(); });

it("migrates a legacy configuration, switches profiles, and preserves each profile's credentials", () => {
  const original = { ...getDefaultCustomConfig(), apiKey: "key-a", model: "model-a" };
  saveStoredCustomConfig(original);
  const draft = loadCustomApiProfiles();
  expect(draft.valid).toBe(true);
  expect(draft.state.profiles[0].config).toEqual(original);
  const second = { id: "second", name: "第二个接口", config: { ...original, endpoint: "https://example.test/v1", apiKey: "key-b", model: "model-b" } };
  saveCustomApiProfiles({ ...draft.state, activeId: second.id, profiles: [...draft.state.profiles, second] }, draft.snapshot);
  expect(localStorage.getItem("horosa.ai.custom_config")).toBeNull();
  expect(getStoredCustomConfig()).toEqual(second.config);
  saveStoredCustomConfig({ ...second.config, model: "model-b2" });
  const next = loadCustomApiProfiles();
  expect(next.state.profiles[0].config).toEqual(original);
  expect(next.state.profiles[1].config.model).toBe("model-b2");
});

it("reports and retries a legacy copy whose removal failed", () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), apiKey: "old-key" });
  const draft = loadCustomApiProfiles();
  const originalRemove = Storage.prototype.removeItem;
  const removal = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function (this: Storage, key) {
    if (key === "horosa.ai.custom_config") throw new Error("storage denied");
    return originalRemove.call(this, key);
  });
  saveCustomApiProfiles(draft.state, draft.snapshot);
  expect(loadCustomApiProfiles().legacyRetained).toBe(true);
  removal.mockRestore();
  const retry = loadCustomApiProfiles();
  saveCustomApiProfiles(retry.state, retry.snapshot);
  expect(localStorage.getItem("horosa.ai.custom_config")).toBeNull();
  expect(loadCustomApiProfiles().legacyRetained).toBe(false);
});

it("preserves changes from another tab and refuses to overwrite damaged profile data", () => {
  const first = loadCustomApiProfiles();
  saveCustomApiProfiles(first.state, first.snapshot);
  expect(() => saveCustomApiProfiles(first.state, first.snapshot)).toThrow(/其他.*修改/);
  const raw = "not-json";
  localStorage.setItem("horosa.ai.custom_profiles.v1", raw);
  expect(loadCustomApiProfiles().valid).toBe(false);
  expect(saveStoredCustomConfig(getDefaultCustomConfig())).toBe(false);
  expect(localStorage.getItem("horosa.ai.custom_profiles.v1")).toBe(raw);
  expect(getStoredCustomConfig().endpoint).toBe("");
});

it("does not change the active request configuration when the settings dialog is cancelled", async () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), model: "before" });
  setStoredAiMode("custom");
  render(<AIPanel session={null} currentChart={null} />);
  const settings = await openAiSettingsTab("模型与接口");
  fireEvent.click(within(settings).getByRole("button", { name: "配置接口" }));
  const dialog = within(await screen.findByRole("dialog", { name: "用户自定义 API 接入配置" }));
  fireEvent.change(dialog.getByLabelText(/模型名称/), { target: { value: "unsaved" } });
  fireEvent.click(dialog.getByRole("button", { name: "取消" }));
  expect(getStoredCustomConfig().model).toBe("before");
  await closeAiSettings();
  expect(screen.getByRole("button", { name: "选择模型和推理程度" })).toHaveTextContent("before");
});

it("clears credentials in the draft when switching to another provider preset", async () => {
  const original = { ...getDefaultCustomConfig(), apiKey: "old-key", extraHeadersJson: '{"x-tenant-secret":"old-token"}' };
  saveStoredCustomConfig(original);
  setStoredAiMode("custom");
  render(<AIPanel session={null} currentChart={null} />);
  const settings = await openAiSettingsTab("模型与接口");
  fireEvent.click(within(settings).getByRole("button", { name: "配置接口" }));
  const dialog = within(await screen.findByRole("dialog", { name: "用户自定义 API 接入配置" }));
  fireEvent.click(dialog.getByRole('button', { name: '选择供应商' }));
  fireEvent.change(dialog.getByRole('textbox', { name: '搜索供应商预设' }), { target: { value: 'open ai' } });
  fireEvent.click(dialog.getByRole('button', { name: /OpenAI 官方/ }));
  expect(dialog.getByLabelText(/令牌密钥/)).toHaveValue("");
  expect(dialog.getByLabelText(/额外请求头/)).toHaveValue("");
  fireEvent.click(dialog.getByRole("button", { name: "取消" }));
  expect(getStoredCustomConfig()).toEqual(original);
});

it("saves a Gemini native profile and sends a real conversation through its protocol", async () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), apiKey: "old-key" });
  setStoredAiMode("custom");
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => url.includes(':streamGenerateContent')
    ? new Response('data: {"candidates":[{"content":{"parts":[{"text":"原生回复"}]},"finishReason":"STOP"}]}\n\n')
    : Response.json({ configured: false }));
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<AIPanel session={null} currentChart={null} />);
  const settings = await openAiSettingsTab("模型与接口");
  fireEvent.click(within(settings).getByRole("button", { name: "配置接口" }));
  const dialog = within(await screen.findByRole("dialog", { name: "用户自定义 API 接入配置" }));
  fireEvent.click(dialog.getByRole('button', { name: '选择供应商' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Gemini 原生接口' }));
  fireEvent.change(dialog.getByLabelText(/接口基址/), { target: { value: "https://gemini.example.test/v1beta" } });
  fireEvent.change(dialog.getByLabelText(/令牌密钥/), { target: { value: "new-key" } });
  fireEvent.change(dialog.getByLabelText(/模型名称/), { target: { value: "gemini-test" } });
  fireEvent.click(dialog.getByRole("button", { name: "保存并使用" }));
  expect(getStoredCustomConfig().providerPreset).toBe("gemini");
  await closeAiSettings();
  fireEvent.change(screen.getByRole("textbox", { name: /输入/ }), { target: { value: "请说明用法" } });
  const send = screen.getByRole("button", { name: "发送消息" });
  await waitFor(() => expect(send).toBeEnabled());
  fireEvent.click(send);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('https://gemini.example.test/v1beta/models/gemini-test:streamGenerateContent?alt=sse', expect.anything()));
  const request = fetchMock.mock.calls.find(([url]) => url.includes(':streamGenerateContent'))![1] as RequestInit;
  expect(request.headers).toMatchObject({ 'x-goog-api-key': 'new-key' });
  expect(JSON.stringify(request.body)).not.toContain('old-key');
  await screen.findByText('原生回复');
  view.unmount();
});

it('imports and verifies a draft through the selected upstream before saving it', async () => {
  const initial = { ...getDefaultCustomConfig(), endpoint: 'https://first.example.test/v1', model: 'before' };
  saveStoredCustomConfig(initial);
  const base = 'https://relay.example.test/openai/v1';
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url === `${base}/models`) return Response.json({ data: [{id:'opus-5-5'}, {id:'other'}] });
    if (url === `${base}/chat/completions`) return new Response('data: {"choices":[{"delta":{"content":"OK"}}]}\n\ndata: [DONE]\n\n');
    return Response.json({configured: false});
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<AIPanel session={null} currentChart={null} />);
  const settings = await openAiSettingsTab('模型与接口');
  fireEvent.click(within(settings).getByRole('button', { name: '配置接口' }));
  const dialog = within(await screen.findByRole('dialog', { name: '用户自定义 API 接入配置' }));
  fireEvent.click(dialog.getByRole('button', { name: '从 cURL 导入' }));
  fireEvent.change(dialog.getByRole('textbox', { name: 'cURL 命令' }), {target:{value:`curl "${base}/chat/completions" -H 'Authorization: Bearer fixture-key' -d '{"model":"other"}'`}});
  fireEvent.click(dialog.getByRole('button', { name: '填入配置' }));
  fireEvent.click(dialog.getByRole('button', { name: '获取上游模型' }));
  const query = await dialog.findByRole('textbox', { name: '搜索上游模型' });
  fireEvent.change(query, { target: { value: 'Opus 5.5' } });
  expect(dialog.queryByRole('button', { name: '选择模型 other' })).toBeNull();
  fireEvent.click(dialog.getByRole('button', { name: '选择模型 opus-5-5' }));
  fireEvent.click(dialog.getByRole('button', { name: '测试流式' }));
  expect(await dialog.findByText(/流式测试通过/)).toBeTruthy();
  const call = fetchMock.mock.calls.find(([url]) => url === `${base}/chat/completions`);
  expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({model:'opus-5-5',stream:true});
  expect(call?.[1]?.headers).toMatchObject({ Authorization: 'Bearer fixture-key' });
  expect(getStoredCustomConfig()).toEqual(initial);
  fireEvent.click(dialog.getByRole('button', { name: '保存并使用' }));
  expect(getStoredCustomConfig()).toMatchObject({ endpoint: base, model: 'opus-5-5', apiKey: 'fixture-key' });
});

it("sends with the selected saved interface while keeping the earlier one intact", async () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), model: "model-a", apiKey: "key-a" });
  setStoredAiMode("custom");
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => url === "https://example.test/v1/chat/completions"
    ? new Response('data: {"choices":[{"delta":{"content":"测试回答"}}]}\n\ndata: [DONE]\n', { status: 200 })
    : Response.json({ configured: false }));
  vi.stubGlobal("fetch", fetchMock);
  render(<AIPanel session={null} currentChart={null} />);
  const settings = await openAiSettingsTab("模型与接口");
  fireEvent.click(within(settings).getByRole("button", { name: "配置接口" }));
  const dialog = within(await screen.findByRole("dialog", { name: "用户自定义 API 接入配置" }));
  fireEvent.click(dialog.getByRole("button", { name: "新增接口" }));
  fireEvent.change(dialog.getByLabelText("配置名称"), { target: { value: "第二接口" } });
  fireEvent.change(dialog.getByLabelText(/接口基址/), { target: { value: "https://example.test/v1" } });
  fireEvent.change(dialog.getByLabelText(/令牌密钥/), { target: { value: "key-b" } });
  fireEvent.change(dialog.getByLabelText(/模型名称/), { target: { value: "model-b" } });
  fireEvent.click(dialog.getByRole("button", { name: "保存并使用" }));
  expect(getStoredCustomConfig().model).toBe("model-b");
  expect(loadCustomApiProfiles().state.profiles[0].config.model).toBe("model-a");
  await closeAiSettings();
  fireEvent.change(screen.getByRole("textbox", { name: /输入/ }), { target: { value: "请说明用法" } });
  const send = screen.getByRole("button", { name: "发送消息" });
  await waitFor(() => expect(send).toBeEnabled());
  fireEvent.click(send);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("https://example.test/v1/chat/completions", expect.anything()));
  const request = fetchMock.mock.calls.find(([url]) => url === "https://example.test/v1/chat/completions")![1] as RequestInit;
  expect(JSON.parse(String(request.body)).model).toBe("model-b");
  expect(request.headers).toMatchObject({ Authorization: "Bearer key-b" });
  await waitFor(() => expect(getStoredCustomConfig().model).toBe("model-b"));
});
