import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AIPanel } from "../src/AIPanel";
import { openAiSettingsTab, closeAiSettings } from "./helpers/aiWorkspaceNavigation";
import { chooseSelectOption } from "./helpers/select";
import { readModelRouting, updateModelRoute } from "../src/ai/modelRouting";
import {
  CUSTOM_PROFILES_STORAGE_KEY, getDefaultCustomConfig, getStoredCustomConfig, loadCustomApiProfiles,
  saveCustomApiProfiles, saveStoredCustomConfig, setStoredAiMode,
} from "../src/aiModelService";

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
afterEach(() => { localStorage.clear(); sessionStorage.clear(); vi.unstubAllGlobals(); });

function addModel(dialog: ReturnType<typeof within>, model: string) {
  fireEvent.change(dialog.getByRole('textbox', { name: '模型 ID' }), { target: { value: model } });
  fireEvent.click(dialog.getByRole('button', { name: '添加模型' }));
}

it("migrates a legacy configuration and preserves the selected model across duplicate catalog entries", () => {
  const original = { ...getDefaultCustomConfig(), apiKey: "key-a", model: "model-a" };
  saveStoredCustomConfig(original);
  const draft = loadCustomApiProfiles();
  expect(draft.valid).toBe(true);
  expect(draft.state.profiles[0].config).toEqual(original);
  expect(draft.state.profiles[0].models).toEqual(["model-a"]);
  const second = { id: "second", name: "第二个接口", config: { ...original, apiKey: "key-b", model: "model-b" }, models: ["model-a", "model-b", "model-a"] };
  saveCustomApiProfiles({ ...draft.state, selection: { providerId: second.id, modelId: "model-a" }, profiles: [...draft.state.profiles, second] }, draft.snapshot);
  expect(localStorage.getItem("xuanyu.ai.custom_config")).toBeNull();
  expect(getStoredCustomConfig()).toEqual({ ...second.config, model: "model-a" });
  saveStoredCustomConfig({ ...getStoredCustomConfig(), utility: { model: "utility" } });
  const next = loadCustomApiProfiles();
  expect(next.state.profiles[0].config).toEqual(original);
  expect(next.state.profiles[1]).toEqual({ ...second, config: { ...second.config, utility: { model: "utility" } }, models: ["model-a", "model-b"] });
});

it("migrates each v1 interface independently and retains its bytes if writing the new format fails", () => {
  const config = { ...getDefaultCustomConfig(), model: "shared", apiKey: "key-a", extraHeadersJson: '{"x-team":"a"}' };
  const profiles = [
    { id: "a", name: "甲", config },
    { id: "b", name: "乙", config: { ...config, apiKey: "key-b", extraHeadersJson: '{"x-team":"b"}' } },
  ];
  const raw = JSON.stringify({ version: 1, activeId: "b", profiles });
  localStorage.setItem(CUSTOM_PROFILES_STORAGE_KEY, raw);
  const read = loadCustomApiProfiles();
  expect(read.state.profiles).toEqual(profiles.map(profile => ({ ...profile, models: ["shared"] })));
  expect(getStoredCustomConfig()).toEqual(profiles[1].config);
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw Error("quota"); });
  try {
    expect(() => saveCustomApiProfiles(read.state, read.snapshot)).toThrow(/保存失败/);
    expect(localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY)).toBe(raw);
    expect(getStoredCustomConfig()).toEqual(profiles[1].config);
  } finally { write.mockRestore(); }
  saveCustomApiProfiles(read.state, read.snapshot);
  expect(loadCustomApiProfiles().state).toEqual(read.state);
  expect(JSON.parse(localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY)!).version).toBe(2);
});

it("reports and retries a legacy copy whose removal failed", () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), apiKey: "old-key" });
  const draft = loadCustomApiProfiles();
  const originalRemove = Storage.prototype.removeItem;
  const removal = vi.spyOn(Storage.prototype, "removeItem").mockImplementation(function (this: Storage, key) {
    if (key === "xuanyu.ai.custom_config") throw new Error("storage denied");
    return originalRemove.call(this, key);
  });
  saveCustomApiProfiles(draft.state, draft.snapshot);
  expect(loadCustomApiProfiles().legacyRetained).toBe(true);
  removal.mockRestore();
  const retry = loadCustomApiProfiles();
  saveCustomApiProfiles(retry.state, retry.snapshot);
  expect(localStorage.getItem("xuanyu.ai.custom_config")).toBeNull();
  expect(loadCustomApiProfiles().legacyRetained).toBe(false);
});

it("removes a deleted legacy provider's credentials from both storage records", () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), apiKey: 'deleted-key' });
  const read = loadCustomApiProfiles();
  saveCustomApiProfiles({ ...read.state, profiles: [] }, read.snapshot);
  expect(localStorage.getItem("xuanyu.ai.custom_config")).toBeNull();
  expect(localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY)).not.toContain('deleted-key');
  expect(loadCustomApiProfiles().state).toEqual({ version: 2, selection: null, profiles: [] });
});

it("preserves changes from another tab and refuses to overwrite damaged profile data", () => {
  const first = loadCustomApiProfiles();
  saveCustomApiProfiles(first.state, first.snapshot);
  expect(() => saveCustomApiProfiles(first.state, first.snapshot)).toThrow(/其他.*修改/);
  expect(saveStoredCustomConfig(getDefaultCustomConfig(), first.snapshot)).toBe(false);
  const raw = "not-json";
  localStorage.setItem("xuanyu.ai.custom_profiles.v1", raw);
  expect(loadCustomApiProfiles().valid).toBe(false);
  expect(saveStoredCustomConfig(getDefaultCustomConfig())).toBe(false);
  expect(localStorage.getItem("xuanyu.ai.custom_profiles.v1")).toBe(raw);
  expect(getStoredCustomConfig().endpoint).toBe("");
});

it("does not change the active request configuration when the settings dialog is cancelled", async () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), model: "before" });
  setStoredAiMode("custom");
  render(<AIPanel session={null} currentChart={null} />);
  const settings = await openAiSettingsTab("模型与服务");
  fireEvent.click(within(settings).getByRole("button", { name: "配置模型" }));
  const dialog = within(await screen.findByRole("dialog", { name: "管理供应商" }));
  addModel(dialog, "unsaved");
  fireEvent.click(dialog.getByRole("button", { name: "将 unsaved 设为默认" }));
  fireEvent.click(dialog.getByRole("button", { name: "取消" }));
  expect(getStoredCustomConfig().model).toBe("before");
  await closeAiSettings();
  expect(screen.getByRole("button", { name: "切换推演模型" })).toHaveTextContent("before");
});

it("clears credentials in the draft when switching to another provider preset", async () => {
  const original = { ...getDefaultCustomConfig(), model: 'old-model', apiKey: "old-key",
    extraHeadersJson: '{"x-tenant-secret":"old-token"}', extraBodyJson: '{"routing":"old-only"}' };
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => url === 'https://openrouter.ai/api/v1/models'
    ? Response.json({ data: [{ id: 'fixture-model' }] }) : Response.json({ configured: false }));
  vi.stubGlobal('fetch', fetchMock);
  saveStoredCustomConfig(original);
  setStoredAiMode("custom");
  render(<AIPanel session={null} currentChart={null} />);
  const settings = await openAiSettingsTab("模型与服务");
  fireEvent.click(within(settings).getByRole("button", { name: "配置模型" }));
  const dialog = within(await screen.findByRole("dialog", { name: "管理供应商" }));
  fireEvent.click(dialog.getByRole('button', { name: '选择供应商' }));
  fireEvent.change(dialog.getByRole('textbox', { name: '搜索供应商预设' }), { target: { value: 'open router' } });
  fireEvent.click(dialog.getByRole('button', { name: 'OpenRouter' }));
  expect(dialog.getByLabelText(/令牌密钥/)).toHaveValue("");
  expect(dialog.getByLabelText(/额外请求头/)).toHaveValue("");
  expect(dialog.getByLabelText(/额外请求体/)).toHaveValue("");
  expect(dialog.getByRole('list', { name: '已添加模型' })).toHaveTextContent('old-model');
  fireEvent.change(dialog.getByLabelText(/令牌密钥/), { target: { value: 'new-fixture-key' } });
  fireEvent.click(dialog.getByRole('button', { name: '获取模型' }));
  await dialog.findByRole('checkbox', { name: '选择模型 fixture-model' });
  const request = fetchMock.mock.calls.find(([url]) => url === 'https://openrouter.ai/api/v1/models')?.[1];
  const headers = new Headers(request?.headers);
  expect(headers.get('authorization')).toBe('Bearer new-fixture-key');
  expect(headers.get('x-tenant-secret')).toBeNull();
  fireEvent.click(dialog.getByRole("button", { name: "取消" }));
  expect(getStoredCustomConfig()).toEqual(original);
});

it("finds a branded MiniMax preset by alias, applies the domestic endpoint without adding models, and keeps changes in the draft", async () => {
  render(<AIPanel session={null} currentChart={null} />);
  const settings = await openAiSettingsTab("模型与服务");
  fireEvent.click(within(settings).getByRole("button", { name: "配置模型" }));
  const dialog = within(await screen.findByRole("dialog", { name: "管理供应商" }));
  fireEvent.click(dialog.getByRole("button", { name: "新增供应商" }));
  fireEvent.click(dialog.getByRole('button', { name: '选择供应商' }));
  fireEvent.change(dialog.getByRole('textbox', { name: '搜索供应商预设' }), { target: { value: '稀宇' } });
  const minimax = dialog.getByRole('button', { name: 'MiniMax（国内）' });
  expect(minimax.querySelector('svg[data-brand-icon="minimax-color"]')).not.toBeNull();
  fireEvent.click(minimax);
  expect(dialog.getByLabelText('供应商名称')).toHaveValue('MiniMax（国内）');
  expect(dialog.getByLabelText('服务地址')).toHaveValue('https://api.minimax.cn/v1');
  expect(dialog.getByLabelText(/令牌密钥/)).toHaveValue('');
  expect(dialog.queryByRole('list', { name: '已添加模型' })).toBeNull();
  expect(dialog.getByRole('button', { name: '验证并开始使用' })).toBeDisabled();
  expect(loadCustomApiProfiles().state.profiles).toEqual([]);
  fireEvent.click(dialog.getByRole('button', { name: '保存' }));
  expect(loadCustomApiProfiles().state.profiles[0]).toMatchObject({
    name: 'MiniMax（国内）', models: [], config: { endpoint: 'https://api.minimax.cn/v1', providerPreset: 'custom', apiKey: '' },
  });
});

it('shows a brand based on the known compatible address and protocol independently of the display name', async () => {
  const read = loadCustomApiProfiles();
  const config = { ...getDefaultCustomConfig(), providerPreset: 'custom' as const, model: '',
    endpoint: 'https://openrouter.ai/api/v1/' };
  saveCustomApiProfiles({ ...read.state, profiles: [
    { id: 'real', name: '我的路由', models: [], config },
    { id: 'lookalike', name: 'OpenRouter 域名近似', models: [], config: { ...config, endpoint: 'https://openrouter.ai.example.test/api/v1' } },
    { id: 'differentPath', name: 'OpenRouter 路径近似', models: [], config: { ...config, endpoint: 'https://openrouter.ai/api/v1-extra' } },
    { id: 'otherProtocol', name: 'OpenRouter 协议不同', models: [], config: { ...config, providerPreset: 'anthropic' } },
  ] }, read.snapshot);
  render(<AIPanel session={null} currentChart={null} />);
  const settings = await openAiSettingsTab('模型与服务');
  fireEvent.click(within(settings).getByRole('button', { name: '配置模型' }));
  const dialog = within(await screen.findByRole('dialog', { name: '管理供应商' }));
  expect(dialog.getByRole('button', { name: /我的路由/ }).querySelector('svg[data-brand-icon="openrouter"]')).not.toBeNull();
  const otherRows = dialog.getAllByRole('button', { name: /^OpenRouter/ });
  expect(otherRows).toHaveLength(3);
  for (const row of otherRows) expect(row.querySelector('svg[data-brand-icon]')).toBeNull();
});

it("saves a Gemini native profile and sends a real conversation through its protocol", async () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), apiKey: "old-key" });
  setStoredAiMode("custom");
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => url.includes(':streamGenerateContent')
    ? new Response('data: {"candidates":[{"content":{"parts":[{"text":"原生回复"}]},"finishReason":"STOP"}]}\n\n')
    : Response.json({ configured: false }));
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<AIPanel session={null} currentChart={null} />);
  const settings = await openAiSettingsTab("模型与服务");
  fireEvent.click(within(settings).getByRole("button", { name: "配置模型" }));
  const dialog = within(await screen.findByRole("dialog", { name: "管理供应商" }));
  fireEvent.click(dialog.getByRole('button', { name: '选择供应商' }));
  fireEvent.change(dialog.getByRole('textbox', { name: '搜索供应商预设' }), { target: { value: 'Google' } });
  expect(dialog.getByRole('button', { name: 'Google Gemini' })).toHaveAccessibleDescription(/OpenAI 兼容/);
  const nativePreset = dialog.getByRole('button', { name: 'Gemini 原生服务' });
  expect(nativePreset).toHaveAccessibleDescription(/Gemini 原生/);
  fireEvent.click(nativePreset);
  fireEvent.click(dialog.getByRole('button', { name: /展开高级连接设置/ }));
  expect(dialog.getByLabelText(/服务地址/)).toHaveValue('https://generativelanguage.googleapis.com/v1beta');
  fireEvent.change(dialog.getByLabelText(/服务地址/), { target: { value: "https://gemini.example.test/v1beta" } });
  fireEvent.change(dialog.getByLabelText(/令牌密钥/), { target: { value: "new-key" } });
  addModel(dialog, "gemini-test");
  fireEvent.click(dialog.getByRole("button", { name: "将 gemini-test 设为默认" }));
  fireEvent.click(dialog.getByRole("button", { name: "验证并开始使用" }));
  fireEvent.click(await dialog.findByRole("button", { name: "跳过验证，直接保存并使用" }));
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
  const settings = await openAiSettingsTab('模型与服务');
  fireEvent.click(within(settings).getByRole('button', { name: '配置模型' }));
  const dialog = within(await screen.findByRole('dialog', { name: '管理供应商' }));
  fireEvent.click(dialog.getByRole('button', { name: '从 cURL 导入' }));
  fireEvent.change(dialog.getByRole('textbox', { name: 'cURL 命令' }), {target:{value:`curl "${base}/chat/completions" -H 'Authorization: Bearer fixture-key' -d '{"model":"other"}'`}});
  fireEvent.click(dialog.getByRole('button', { name: '填入配置' }));
  fireEvent.click(dialog.getByRole('button', { name: '获取模型' }));
  const query = await dialog.findByRole('textbox', { name: '搜索模型' });
  fireEvent.change(query, { target: { value: 'Opus 5.5' } });
  expect(dialog.queryByRole('checkbox', { name: '选择模型 other' })).toBeNull();
  fireEvent.click(dialog.getByRole('checkbox', { name: '选择模型 opus-5-5' }));
  fireEvent.click(dialog.getByRole('button', { name: '测试流式 opus-5-5' }));
  expect(await dialog.findByText(/流式测试通过/)).toBeTruthy();
  const call = fetchMock.mock.calls.find(([url]) => url === `${base}/chat/completions`);
  expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({model:'opus-5-5',stream:true});
  expect(JSON.parse(String(call?.[1]?.body)).messages).toEqual([{ role: 'user', content: 'Reply with OK.' }]);
  expect(call?.[1]?.headers).toMatchObject({ Authorization: 'Bearer fixture-key' });
  expect(getStoredCustomConfig()).toEqual(initial);
  fireEvent.click(dialog.getByRole('button', { name: '将 opus-5-5 设为默认' }));
  fireEvent.click(dialog.getByRole('button', { name: '验证并开始使用' }));
  await waitFor(() => expect(getStoredCustomConfig()).toMatchObject({ endpoint: base, model: 'opus-5-5', apiKey: 'fixture-key' }));
});

it("saves without switching, selects the same model ID on another connection, and blocks send after deletion", async () => {
  saveStoredCustomConfig({ ...getDefaultCustomConfig(), model: "shared", apiKey: "key-a" });
  setStoredAiMode("custom");
  updateModelRoute('final', { model: 'old-final', temperature: 0.3 });
  updateModelRoute('review', { model: 'review-model' });
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => url.endsWith("/chat/completions")
    ? new Response('data: {"choices":[{"delta":{"content":"测试回答"}}]}\n\ndata: [DONE]\n', { status: 200 })
    : Response.json({ configured: false }));
  vi.stubGlobal("fetch", fetchMock);
  const view = render(<AIPanel session={null} currentChart={null} />);
  const modelTrigger = () => screen.getByRole("button", { name: "切换推演模型" });
  const manage = async () => {
    if (!screen.queryByRole('button', { name: '配置模型' })) fireEvent.click(modelTrigger());
    fireEvent.click(screen.getByRole('button', { name: '配置模型' }));
    return within(await screen.findByRole("dialog", { name: "管理供应商" }));
  };
  const send = () => screen.getByRole("button", { name: "发送消息" });
  const ask = async (question: string) => {
    fireEvent.change(screen.getByRole("textbox", { name: /输入/ }), { target: { value: question } });
    await waitFor(() => expect(send()).toBeEnabled());
    fireEvent.click(send());
  };
  const dialog = await manage();
  fireEvent.click(dialog.getByRole("button", { name: "新增供应商" }));
  fireEvent.change(dialog.getByLabelText("供应商名称"), { target: { value: "第二接口" } });
  fireEvent.change(dialog.getByLabelText(/服务地址/), { target: { value: "https://example.test/v1" } });
  fireEvent.change(dialog.getByLabelText(/令牌密钥/), { target: { value: "key-b" } });
  addModel(dialog, "shared");
  addModel(dialog, "other");
  fireEvent.click(dialog.getByRole("button", { name: "保存" }));
  expect(getStoredCustomConfig()).toMatchObject({ apiKey: "key-a", model: "shared" });
  expect(modelTrigger()).toHaveTextContent("当前服务 · old-final");
  await ask("使用原来的接口");
  const first = await screen.findByText("测试回答");
  expect(first).toBeInTheDocument();
  const original = fetchMock.mock.calls.find(([url]) => url === 'https://api.deepseek.com/v1/chat/completions')![1];
  expect(JSON.parse(String(original?.body))).toMatchObject({ model: 'old-final', temperature: 0.3 });
  expect(original?.headers).toMatchObject({ Authorization: 'Bearer key-a' });
  fireEvent.click(modelTrigger());
  fireEvent.click(screen.getByRole("button", { name: "第二接口 · shared" }));
  expect(modelTrigger()).toHaveTextContent("第二接口 · shared");
  expect(readModelRouting().state.routes).toMatchObject({ final: { model: 'old-final', temperature: 0.3 }, review: { model: 'review-model' } });
  await ask("切换到第二接口");
  await waitFor(() => expect(fetchMock).toHaveBeenCalledWith("https://example.test/v1/chat/completions", expect.anything()));
  const request = fetchMock.mock.calls.find(([url]) => url === "https://example.test/v1/chat/completions")![1] as RequestInit;
  expect(JSON.parse(String(request.body))).toMatchObject({ model: 'shared', temperature: 0.3 });
  expect(request.headers).toMatchObject({ Authorization: "Bearer key-b" });
  await waitFor(() => expect(screen.getAllByText('测试回答')).toHaveLength(2));
  view.unmount();
  render(<AIPanel session={null} currentChart={null} />);
  expect(modelTrigger()).toHaveTextContent("第二接口 · shared");
  const changeDefault = await manage();
  fireEvent.click(changeDefault.getByRole('button', { name: '将 other 设为默认' }));
  fireEvent.click(changeDefault.getByRole('button', { name: '保存' }));
  expect(getStoredCustomConfig().model).toBe('shared');
  expect(modelTrigger()).toHaveTextContent("第二接口 · shared");
  const reopened = await manage();
  fireEvent.click(reopened.getByRole('button', { name: '移除模型 shared' }));
  fireEvent.click(reopened.getByRole('button', { name: '保存' }));
  expect(loadCustomApiProfiles().state.profiles.find(profile => profile.name === '第二接口')).toMatchObject({ models: ['other'], config: { model: 'other' } });
  expect(loadCustomApiProfiles().state.selection).toBeNull();
  expect(screen.getByText(/重新选择已保存的供应商模型/)).toBeVisible();
  expect(screen.getAllByText('测试回答')).toHaveLength(2);
  fireEvent.change(screen.getByRole("textbox", { name: /输入/ }), { target: { value: '删除后发送' } });
  expect(send()).toBeDisabled();
  fireEvent.click(send());
  expect(fetchMock.mock.calls.filter(([url]) => url.endsWith('/chat/completions'))).toHaveLength(2);
});
