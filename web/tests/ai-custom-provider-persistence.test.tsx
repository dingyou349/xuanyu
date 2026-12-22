import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  buildEffectiveChatEndpointPreview,
  diagnoseConnectionFailure,
  endpointNeedsV1Hint,
  parseModelIdBatch,
  parseProviderCurl,
  parseSmartProviderSnippet,
  pickRecommendedChatModel,
  stripEndpointActionSuffix,
} from '../../shared/ai/provider-setup';
import {
  countStoredCustomProviderSecrets,
  exportCustomProvidersBackup,
  mergeImportedCustomProviders,
  parseCustomProvidersBackup,
  stripCustomProviderSecrets,
} from '../src/ai/customProviderPersistence';
import {
  CUSTOM_PROFILES_STORAGE_KEY,
  getDefaultCustomConfig,
  loadCustomApiProfiles,
  resetCorruptedCustomApiProfiles,
  saveCustomApiProfiles,
  type CustomApiProfile,
} from '../src/aiModelService';
import { AIPanel } from '../src/AIPanel';
import { openAiSettingsTab } from './helpers/aiWorkspaceNavigation';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('自定义大模型多协议接入与持久化备份', () => {
  it('parseProviderCurl 支持 OpenAI 兼容、Anthropic 原生与 Gemini 原生示例', () => {
    const claude = parseProviderCurl(
      `curl https://api.anthropic.com/v1/messages -H "x-api-key: sk-ant-demo-123" -H "anthropic-version: 2026-10-21" -d '{"model":"claude-sonnet-4-5"}'`,
    );
    expect(claude).toMatchObject({
      protocol: 'anthropic',
      baseUrl: 'https://api.anthropic.com',
      apiKey: 'sk-ant-demo-123',
      model: 'claude-sonnet-4-5',
    });

    const gemini = parseProviderCurl(
      `curl "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:streamGenerateContent?alt=sse" -H "x-goog-api-key: AIza-demo-key"`,
    );
    expect(gemini).toMatchObject({
      protocol: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: 'AIza-demo-key',
      model: 'gemini-2.5-pro',
    });

    expect(stripEndpointActionSuffix('https://api.deepseek.com/v1/chat/completions')).toBe('https://api.deepseek.com/v1');
    expect(stripEndpointActionSuffix('https://proxy.example.test/v1/messages')).toBe('https://proxy.example.test');
    expect(stripEndpointActionSuffix('https://api.openai.com/v1/models')).toBe('https://api.openai.com/v1');
  });

  it('支持脱敏导出与完整导出，并安全合并导入而不覆盖本机已有密钥', () => {
    const existing: CustomApiProfile[] = [
      {
        id: 'p-1',
        name: 'DeepSeek',
        models: ['deepseek-chat'],
        config: {
          ...getDefaultCustomConfig(),
          providerPreset: 'deepseek',
          endpoint: 'https://api.deepseek.com/v1',
          apiKey: 'sk-local-secret',
          extraHeadersJson: '{"x-org":"local"}',
          model: 'deepseek-chat',
        },
      },
    ];

    const sanitizedJson = exportCustomProvidersBackup(
      { version: 2, selection: { providerId: 'p-1', modelId: 'deepseek-chat' }, profiles: existing },
      { includeSecrets: false },
    );
    expect(sanitizedJson).not.toContain('sk-local-secret');
    expect(sanitizedJson).not.toContain('x-org');

    const fullJson = exportCustomProvidersBackup(
      { version: 2, selection: { providerId: 'p-1', modelId: 'deepseek-chat' }, profiles: existing },
      { includeSecrets: true },
    );
    expect(fullJson).toContain('sk-local-secret');

    const parsedSanitized = parseCustomProvidersBackup(sanitizedJson);
    parsedSanitized.profiles[0]!.models.push('deepseek-reasoner');
    const merged = mergeImportedCustomProviders(existing, [
      ...parsedSanitized.profiles,
      {
        id: 'p-2',
        name: '火山方舟（豆包）',
        models: ['doubao-1-5-pro'],
        config: {
          ...getDefaultCustomConfig(),
          providerPreset: 'custom',
          endpoint: 'https://ark.cn-beijing.volces.com/api/v3',
          apiKey: 'ark-key-123',
          model: 'doubao-1-5-pro',
        },
      },
    ]);

    expect(merged.added).toBe(1);
    expect(merged.updated).toBe(1);
    expect(merged.profiles).toHaveLength(2);
    // 脱敏导入不覆盖本机密钥，且合并新增模型
    expect(merged.profiles[0]!.config.apiKey).toBe('sk-local-secret');
    expect(merged.profiles[0]!.models).toEqual(['deepseek-chat', 'deepseek-reasoner']);
    expect(merged.profiles[1]!.name).toBe('火山方舟（豆包）');
  });

  it('支持空态一键快速接入、协议切换、密钥明文切换、连通性测试与 JSON 导入保存', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === 'https://api.deepseek.com/v1/models') {
        return Response.json({ data: [{ id: 'deepseek-chat' }, { id: 'deepseek-reasoner' }] });
      }
      return Response.json({ configured: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AIPanel currentChart={null} />);
    const settings = await openAiSettingsTab('模型与接口');
    // 模型接入设置仅保留自定义 API 与登录云端模型，不再显示平台内置引擎
    expect(within(settings).queryByText(/平台内置|本机规则/)).toBeNull();
    expect(within(settings).getByText('自定义 API')).toBeVisible();
    expect(within(settings).getByText('云端模型')).toBeVisible();
    fireEvent.click(within(settings).getByRole('button', { name: '配置模型' }));
    const dialog = within(await screen.findByRole('dialog', { name: '管理供应商' }));

    // 1. 0 供应商时展示按场景分组的快速接入卡片与官方内联品牌图标（无外部 img 裂图、无敏感词）
    expect(dialog.getByText('国内直连推荐')).toBeVisible();
    expect(dialog.queryByText(/翻墙/)).toBeNull();
    const deepseekCard = dialog.getByRole('button', { name: /^DeepSeek/ });
    expect(deepseekCard.querySelector('svg[data-brand-icon="deepseek-color"] path[fill="#4D6BFE"]')).not.toBeNull();
    expect(dialog.getByRole('button', { name: /火山方舟（豆包）/ }).querySelector('svg[data-brand-icon="doubao"] path[fill="#37E1BE"]')).not.toBeNull();
    fireEvent.click(deepseekCard);

    // 2. 官方预设默认进入极简引导模式（隐藏协议/基址等技术项），展示直达领密钥指引
    expect(dialog.getByRole('link', { name: /前往官网领密钥/ })).toBeVisible();
    expect(dialog.queryByRole('group', { name: '模型服务协议' })).toBeNull();

    // 3. 切换密钥显隐
    const keyInput = dialog.getByLabelText(/API Key/) as HTMLInputElement;
    expect(keyInput.type).toBe('password');
    fireEvent.change(keyInput, { target: { value: 'sk-test-deepseek' } });
    fireEvent.click(dialog.getByRole('button', { name: '显示密钥' }));
    expect(keyInput.type).toBe('text');

    // 4. 点开高级连接设置可查看并切换协议
    fireEvent.click(dialog.getByRole('button', { name: /展开高级连接设置/ }));
    const protocolGroup = dialog.getByRole('group', { name: '模型服务协议' });
    expect(within(protocolGroup).getByRole('button', { name: 'OpenAI 兼容' })).toHaveAttribute('aria-pressed', 'true');

    // 5. 一键测试连接并自动拉取模型目录，随后按钮切换为「保存并使用」
    fireEvent.click(dialog.getByRole('button', { name: '测试连接' }));
    expect(await dialog.findByText(/连接成功.*发现 2 个可用模型/)).toBeVisible();
    expect(dialog.getByRole('checkbox', { name: '选择模型 deepseek-reasoner' })).toBeInTheDocument();

    // 6. 展示未保存状态并持久化保存
    expect(dialog.getByText(/未保存/)).toBeVisible();
    fireEvent.click(dialog.getByRole('button', { name: '保存并使用' }));

    const saved = loadCustomApiProfiles();
    expect(saved.valid).toBe(true);
    expect(saved.state.profiles[0]).toMatchObject({
      name: 'DeepSeek',
      config: { endpoint: 'https://api.deepseek.com/v1', apiKey: 'sk-test-deepseek', model: 'deepseek-chat' },
    });
  });

  it('配置损坏时允许通过显式重置解除锁定并恢复正常保存', async () => {
    localStorage.setItem(CUSTOM_PROFILES_STORAGE_KEY, '{corrupted-json');
    expect(loadCustomApiProfiles().valid).toBe(false);

    resetCorruptedCustomApiProfiles();
    const after = loadCustomApiProfiles();
    expect(after.valid).toBe(true);
    expect(after.state.profiles).toEqual([]);

    saveCustomApiProfiles(
      {
        version: 2,
        selection: { providerId: 'ok', modelId: 'gpt-4o' },
        profiles: [
          {
            id: 'ok',
            name: 'OpenAI',
            models: ['gpt-4o'],
            config: { ...getDefaultCustomConfig(), providerPreset: 'openai', endpoint: 'https://api.openai.com/v1', model: 'gpt-4o' },
          },
        ],
      },
      after.snapshot,
    );
    expect(loadCustomApiProfiles().state.profiles).toHaveLength(1);
  });

  it('智能粘贴解析器支持中转文本、.env、含额外头部的 OpenRouter cURL 及批量模型 ID 拆分', () => {
    const relay = parseSmartProviderSnippet(`
      接口地址：https://relay.example.test/v1/chat/completions
      API Key: sk-relay-1234567890abcdef
      模型：deepseek-reasoner
    `);
    expect(relay).toMatchObject({
      baseUrl: 'https://relay.example.test/v1',
      apiKey: 'sk-relay-1234567890abcdef',
      model: 'deepseek-reasoner',
      protocol: 'custom',
    });

    const openRouterCurl = parseProviderCurl(
      `curl -L https://openrouter.ai/api/v1/chat/completions -H "Authorization: Bearer sk-or-v1-test123456789" -H "HTTP-Referer: https://xuanyu.app" -H "X-Title: Xuanyu" -d '{"model":"anthropic/claude-sonnet-4"}'`,
    );
    expect(openRouterCurl).toMatchObject({
      name: 'OpenRouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      apiKey: 'sk-or-v1-test123456789',
      model: 'anthropic/claude-sonnet-4',
    });

    const keyOnlyAnthropic = parseSmartProviderSnippet('sk-ant-api03-abcdef1234567890');
    expect(keyOnlyAnthropic).toMatchObject({
      protocol: 'anthropic',
      baseUrl: 'https://api.anthropic.com',
      apiKey: 'sk-ant-api03-abcdef1234567890',
    });

    expect(stripEndpointActionSuffix('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse'))
      .toBe('https://generativelanguage.googleapis.com/v1beta');
    expect(endpointNeedsV1Hint('https://relay.example.test', 'custom')).toBe(true);
    expect(endpointNeedsV1Hint('https://open.bigmodel.cn/api/paas/v4', 'custom')).toBe(false);
    expect(buildEffectiveChatEndpointPreview('https://api.deepseek.com/v1', 'custom')).toBe('https://api.deepseek.com/v1/chat/completions');
    expect(parseModelIdBatch('deepseek-chat, deepseek-reasoner\n qwen-max；deepseek-chat')).toEqual([
      'deepseek-chat', 'deepseek-reasoner', 'qwen-max',
    ]);
    expect(pickRecommendedChatModel(['text-embedding-3-large', 'whisper-1', 'gpt-4o-mini'], ['gpt-4o'])).toBe('gpt-4o-mini');
  });

  it('同域补全 /v1 不清空已填密钥，测试连接自动补全 /v1 并自动选用推荐模型', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === 'https://my-relay.example.test/models') {
        return new Response('not found', { status: 404 });
      }
      if (url === 'https://my-relay.example.test/v1/models') {
        return Response.json({
          data: [
            { id: 'text-embedding-3-small' },
            { id: 'deepseek-chat' },
            { id: 'deepseek-reasoner' },
          ],
        });
      }
      return Response.json({ configured: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AIPanel currentChart={null} />);
    const settings = await openAiSettingsTab('模型与接口');
    fireEvent.click(within(settings).getByRole('button', { name: '配置模型' }));
    const dialog = within(await screen.findByRole('dialog', { name: '管理供应商' }));

    fireEvent.click(dialog.getByRole('button', { name: /OpenAI 兼容/ }));
    const endpointInput = dialog.getByLabelText('服务地址') as HTMLInputElement;
    const keyInput = dialog.getByLabelText(/API Key/) as HTMLInputElement;
    fireEvent.change(endpointInput, { target: { value: 'https://my-relay.example.test' } });
    fireEvent.change(keyInput, { target: { value: 'sk-keep-my-key-123' } });

    // 应展示实际请求预览与一键补全 /v1 按钮
    expect(dialog.getByText('https://my-relay.example.test/chat/completions')).toBeVisible();
    expect(dialog.getByRole('button', { name: '补全 /v1' })).toBeVisible();

    // 直接测试连接：404 自动回退到 /v1/models，保留已填密钥，并自动选用非 embedding 的对话模型
    fireEvent.click(dialog.getByRole('button', { name: '测试连接' }));
    expect(await dialog.findByText(/已自动补全 \/v1 并连接成功.*已自动选用 deepseek-chat/)).toBeVisible();
    expect(endpointInput.value).toBe('https://my-relay.example.test/v1');
    expect(keyInput.value).toBe('sk-keep-my-key-123');
    expect(dialog.getByRole('button', { name: '保存并使用' })).toBeEnabled();

    // 批量输入多个模型 ID
    fireEvent.change(dialog.getByRole('textbox', { name: '模型 ID' }), { target: { value: 'claude-sonnet-4, gemini-2.5-pro' } });
    fireEvent.click(dialog.getByRole('button', { name: '添加 2 个模型' }));
    expect(dialog.getByRole('list', { name: '已添加模型' })).toHaveTextContent('claude-sonnet-4');
    expect(dialog.getByRole('list', { name: '已添加模型' })).toHaveTextContent('gemini-2.5-pro');
  });

  it('空态支持一键扫描本机 Ollama 并自动导入已安装模型', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === 'http://127.0.0.1:11434/v1/models') {
        return Response.json({ data: [{ id: 'qwen2.5:14b' }, { id: 'deepseek-r1:8b' }] });
      }
      if (url === 'http://127.0.0.1:1234/v1/models') {
        throw new TypeError('Failed to fetch');
      }
      return Response.json({ configured: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AIPanel currentChart={null} />);
    const settings = await openAiSettingsTab('模型与接口');
    fireEvent.click(within(settings).getByRole('button', { name: '配置模型' }));
    const dialog = within(await screen.findByRole('dialog', { name: '管理供应商' }));

    fireEvent.click(dialog.getByRole('button', { name: /扫描本机 Ollama/ }));
    expect(await dialog.findByText(/已自动发现本机 Ollama（2 个模型）/)).toBeVisible();
    expect(dialog.getByRole('button', { name: '验证并开始使用' })).toBeEnabled();
    expect(dialog.getByText('本地服务可留空')).toBeVisible();
  });

  it('合并主按钮「验证并开始使用」可一步测通并保存，失败时展示小白排错卡片并支持跳过验证或切换免费平台', async () => {
    expect(diagnoseConnectionFailure('HTTP 401', 'https://api.deepseek.com/v1', 'domestic').kind).toBe('auth');
    expect(diagnoseConnectionFailure('HTTP 429', 'https://api.deepseek.com/v1', 'domestic').suggestDomesticFallback).toBe(true);
    expect(diagnoseConnectionFailure('无法连接', 'https://api.openai.com/v1', 'international').suggestDomesticFallback).toBe(true);
    expect(diagnoseConnectionFailure('无法连接', 'http://127.0.0.1:11434/v1', 'local').kind).toBe('local');

    let shouldFail = true;
    const fetchMock = vi.fn(async (url: string) => {
      if (url === 'https://api.openai.com/v1/models' && shouldFail) {
        return new Response('unauthorized', { status: 401 });
      }
      if (url === 'https://api.siliconflow.cn/v1/models') {
        return Response.json({ data: [{ id: 'deepseek-ai/DeepSeek-V3' }] });
      }
      return Response.json({ configured: false });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<AIPanel currentChart={null} />);
    const settings = await openAiSettingsTab('模型与接口');
    fireEvent.click(within(settings).getByRole('button', { name: '配置模型' }));
    const dialog = within(await screen.findByRole('dialog', { name: '管理供应商' }));

    fireEvent.click(dialog.getByRole('button', { name: /OpenAI 官方/ }));
    fireEvent.change(dialog.getByLabelText(/API Key/), { target: { value: 'sk-wrong-key' } });
    fireEvent.click(dialog.getByRole('button', { name: '验证并开始使用' }));

    // 401 失败后展示场景化小白排错卡片，包含跳过保存与一键换用国内免费平台
    expect(await dialog.findByText(/密钥校验未通过/)).toBeVisible();
    expect(dialog.getByRole('button', { name: '跳过验证，直接保存并使用' })).toBeVisible();
    fireEvent.click(dialog.getByRole('button', { name: /换用国内免费平台（硅基流动）/ }));

    // 切至硅基流动后填入正确密钥，直接点一次「验证并开始使用」自动验证并保存关闭
    shouldFail = false;
    fireEvent.change(dialog.getByLabelText(/API Key/), { target: { value: 'sk-sf-ok' } });
    fireEvent.click(dialog.getByRole('button', { name: '验证并开始使用' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '管理供应商' })).toBeNull());
    const saved = loadCustomApiProfiles();
    expect(saved.state.profiles[0]).toMatchObject({
      name: '硅基流动',
      config: { endpoint: 'https://api.siliconflow.cn/v1', apiKey: 'sk-sf-ok', model: 'deepseek-ai/DeepSeek-V3' },
    });
  });

  it('支持四协议通用中转入口、Anthropic 兼容端点快捷填入与鉴权头切换以及 OpenAI Responses 识别', async () => {
    // 1. 解析器覆盖 OpenAI Responses 与大厂 Anthropic 兼容端点
    const responsesCurl = parseProviderCurl(
      `curl https://gateway.example.test/v1/responses -H "Authorization: Bearer sk-resp-123" -d '{"model":"o3-mini"}'`,
    );
    expect(responsesCurl).toMatchObject({
      protocol: 'openai-responses',
      baseUrl: 'https://gateway.example.test/v1',
      apiKey: 'sk-resp-123',
      model: 'o3-mini',
    });

    const dsAnthropic = parseSmartProviderSnippet(
      `curl https://api.deepseek.com/anthropic/v1/messages -H "x-api-key: sk-ds-ant" -d '{"model":"deepseek-chat"}'`,
    );
    expect(dsAnthropic).toMatchObject({
      protocol: 'anthropic',
      name: 'DeepSeek (Anthropic)',
      baseUrl: 'https://api.deepseek.com/anthropic',
      apiKey: 'sk-ds-ant',
      model: 'deepseek-chat',
    });

    expect(stripEndpointActionSuffix('https://api.openai.com/v1/responses')).toBe('https://api.openai.com/v1');
    expect(stripEndpointActionSuffix('https://api.deepseek.com/anthropic/v1/messages')).toBe('https://api.deepseek.com/anthropic');
    expect(buildEffectiveChatEndpointPreview('https://api.openai.com/v1', 'openai-responses')).toBe('https://api.openai.com/v1/responses');
    expect(buildEffectiveChatEndpointPreview('https://api.deepseek.com/anthropic', 'anthropic')).toBe('https://api.deepseek.com/anthropic/v1/messages');
    expect(endpointNeedsV1Hint('https://gateway.example.test', 'openai-responses')).toBe(true);

    // 2. 管理供应商弹窗展示 4 个通用协议卡片，点开 Anthropic 兼容接口立即可见鉴权头与常用兼容端点快捷填入
    render(<AIPanel currentChart={null} />);
    const settings = await openAiSettingsTab('模型与接口');
    fireEvent.click(within(settings).getByRole('button', { name: '配置模型' }));
    const dialog = within(await screen.findByRole('dialog', { name: '管理供应商' }));

    const genericSection = dialog.getByRole('region', { name: '通用协议与自定义中转' });
    expect(within(genericSection).getByRole('button', { name: /OpenAI 兼容/ })).toBeVisible();
    expect(within(genericSection).getByRole('button', { name: /OpenAI Responses 兼容/ })).toBeVisible();
    expect(within(genericSection).getByRole('button', { name: /Anthropic 兼容/ })).toBeVisible();
    expect(within(genericSection).getByRole('button', { name: /Gemini 兼容/ })).toBeVisible();

    fireEvent.click(within(genericSection).getByRole('button', { name: /Anthropic 兼容/ }));

    // 协议组与鉴权头立即可见（无需再展开高级设置）
    const protocolGroup = dialog.getByRole('group', { name: '模型服务协议' });
    expect(within(protocolGroup).getByRole('button', { name: 'Anthropic 兼容' })).toHaveAttribute('aria-pressed', 'true');
    const authGroup = dialog.getByRole('group', { name: 'Anthropic 鉴权头' });
    expect(within(authGroup).getByRole('button', { name: 'x-api-key（标准）' })).toHaveAttribute('aria-pressed', 'true');

    // 点选「DeepSeek」快捷端点芯片，自动填入地址、显示 /v1/messages 预览并切换推荐模型
    const templatesGroup = dialog.getByRole('group', { name: '常用 Anthropic 兼容服务' });
    fireEvent.click(within(templatesGroup).getByRole('button', { name: 'DeepSeek' }));
    expect(dialog.getByLabelText('服务地址')).toHaveValue('https://api.deepseek.com/anthropic');
    expect(dialog.getByText('https://api.deepseek.com/anthropic/v1/messages')).toBeVisible();
    expect(dialog.getByRole('button', { name: /deepseek-chat/ })).toBeVisible();

    // 切换鉴权头为双头兼容并保存
    fireEvent.click(within(authGroup).getByRole('button', { name: '双头兼容' }));
    fireEvent.change(dialog.getByLabelText(/API Key/), { target: { value: 'sk-ds-compat-key' } });
    fireEvent.click(dialog.getByRole('button', { name: /deepseek-chat/ }));
    fireEvent.click(dialog.getByRole('button', { name: '保存' }));

    const saved = loadCustomApiProfiles();
    expect(saved.state.profiles[0]).toMatchObject({
      name: 'DeepSeek (Anthropic)',
      config: {
        providerPreset: 'anthropic',
        endpoint: 'https://api.deepseek.com/anthropic',
        authStyle: 'both',
        apiKey: 'sk-ds-compat-key',
        model: 'deepseek-chat',
      },
    });
  });

  it('内置 ClinePass 官方预设、品牌图标与 cURL / CLINE_API_KEY 智能识别', async () => {
    const clineCurl = parseProviderCurl(
      `curl -X POST https://api.cline.bot/api/v1/chat/completions -H "Authorization: Bearer cline-key-demo-123" -H "Content-Type: application/json" -H "X-Response-Format: openai" -d '{"model":"cline-pass/glm-5.3"}'`,
    );
    expect(clineCurl).toMatchObject({
      name: 'ClinePass',
      protocol: 'custom',
      baseUrl: 'https://api.cline.bot/api/v1',
      apiKey: 'cline-key-demo-123',
      model: 'cline-pass/glm-5.3',
    });

    const clineEnv = parseSmartProviderSnippet('export CLINE_API_KEY="cline-env-key-456"');
    expect(clineEnv).toMatchObject({
      name: 'ClinePass',
      protocol: 'custom',
      baseUrl: 'https://api.cline.bot/api/v1',
      apiKey: 'cline-env-key-456',
    });

    render(<AIPanel currentChart={null} />);
    const settings = await openAiSettingsTab('模型与接口');
    fireEvent.click(within(settings).getByRole('button', { name: '配置模型' }));
    const dialog = within(await screen.findByRole('dialog', { name: '管理供应商' }));

    const clineCard = dialog.getByRole('button', { name: /^ClinePass/ });
    expect(clineCard.querySelector('svg[data-brand-icon="cline"]')).not.toBeNull();
    fireEvent.click(clineCard);

    expect(dialog.getByRole('link', { name: /前往官网领密钥/ })).toHaveAttribute('href', 'https://app.cline.bot');
    expect(dialog.getByRole('button', { name: /^cline-pass\/deepseek-v4-pro/ })).toBeVisible();
    expect(dialog.getByRole('button', { name: /^cline-pass\/glm-5\.3(?!-)/ })).toBeVisible();
    expect(dialog.getByRole('button', { name: /^cline-pass\/glm-5\.3-flash/ })).toBeVisible();

    fireEvent.change(dialog.getByLabelText(/API Key/), { target: { value: 'cline-live-key' } });
    fireEvent.click(dialog.getByRole('button', { name: '保存' }));

    const saved = loadCustomApiProfiles();
    expect(saved.state.profiles[0]).toMatchObject({
      name: 'ClinePass',
      models: ['cline-pass/deepseek-v4-pro'],
      config: {
        providerPreset: 'custom',
        endpoint: 'https://api.cline.bot/api/v1',
        apiKey: 'cline-live-key',
        model: 'cline-pass/deepseek-v4-pro',
      },
    });
  });

  it('内置 OpenCode Go、CommandCode、Kilo 与国内 Coding Plan 订阅套餐分组及环境变量智能识别', async () => {
    expect(parseSmartProviderSnippet('export OPENCODE_API_KEY="oc-key-123"')).toMatchObject({
      name: 'OpenCode Go',
      baseUrl: 'https://opencode.ai/inference/go/openai/v1',
      apiKey: 'oc-key-123',
    });
    expect(parseSmartProviderSnippet('export CMD_API_KEY="cmd-key-456"')).toMatchObject({
      name: 'CommandCode',
      baseUrl: 'https://api.commandcode.ai/provider/v1',
      apiKey: 'cmd-key-456',
    });
    expect(parseSmartProviderSnippet('KILO_API_KEY=kilo-key-789')).toMatchObject({
      name: 'Kilo Gateway',
      baseUrl: 'https://api.kilo.ai/api/gateway',
      apiKey: 'kilo-key-789',
    });
    expect(
      parseProviderCurl(
        `curl https://api.commandcode.ai/provider/v1/messages -H "x-api-key: cmd-ant-key" -d '{"model":"claude-sonnet-5-5"}'`,
      ),
    ).toMatchObject({
      protocol: 'anthropic',
      name: 'CommandCode (Anthropic)',
      baseUrl: 'https://api.commandcode.ai/provider',
      apiKey: 'cmd-ant-key',
      model: 'claude-sonnet-5-5',
    });

    render(<AIPanel currentChart={null} />);
    const settings = await openAiSettingsTab('模型与接口');
    fireEvent.click(within(settings).getByRole('button', { name: '配置模型' }));
    const dialog = within(await screen.findByRole('dialog', { name: '管理供应商' }));

    expect(dialog.getByText('开发者与官方订阅套餐')).toBeVisible();
    const opencodeCard = dialog.getByRole('button', { name: /^OpenCode Go/ });
    expect(opencodeCard.querySelector('svg[data-brand-icon="opencode"]')).not.toBeNull();
    const commandCodeCard = dialog.getByRole('button', { name: /^CommandCode/ });
    expect(commandCodeCard.querySelector('svg[data-brand-icon="commandcode"]')).not.toBeNull();
    const kiloCard = dialog.getByRole('button', { name: /^Kilo Gateway/ });
    expect(kiloCard.querySelector('svg[data-brand-icon="kilocode"]')).not.toBeNull();
    expect(dialog.getByRole('button', { name: /^智谱 Coding Plan/ })).toBeVisible();
    expect(dialog.getByRole('button', { name: /^Kimi Coding Plan/ })).toBeVisible();

    fireEvent.click(opencodeCard);
    expect(dialog.getByRole('button', { name: /^deepseek-v4-pro/ })).toBeVisible();
    expect(dialog.getByRole('button', { name: /^glm-5\.4/ })).toBeVisible();

    fireEvent.change(dialog.getByLabelText(/API Key/), { target: { value: 'oc-live-key' } });
    fireEvent.click(dialog.getByRole('button', { name: '保存' }));

    const saved = loadCustomApiProfiles();
    expect(saved.state.profiles[0]).toMatchObject({
      name: 'OpenCode Go',
      config: {
        providerPreset: 'custom',
        endpoint: 'https://opencode.ai/inference/go/openai/v1',
        apiKey: 'oc-live-key',
        model: 'deepseek-v4-pro',
      },
    });
  });

  it('所有自定义模型配置仅离线保存在本机（永不上传），且离线备份完整保留四协议与 Anthropic 鉴权头', () => {
    const fetchSpy = vi.fn(() => {
      throw new Error('自定义供应商持久化绝不允许发起任何网络上传请求');
    });
    vi.stubGlobal('fetch', fetchSpy);

    const read = loadCustomApiProfiles();
    saveCustomApiProfiles(
      {
        version: 2,
        selection: { providerId: 'p-rsp', modelId: 'gpt-5.4' },
        profiles: [
          {
            id: 'p-rsp',
            name: 'OpenAI Responses 中转',
            models: ['gpt-5.4'],
            config: {
              ...getDefaultCustomConfig(),
              providerPreset: 'openai-responses',
              endpoint: 'https://relay.example.test/v1',
              apiKey: 'sk-local-only-secret',
              model: 'gpt-5.4',
            },
          },
          {
            id: 'p-ant',
            name: 'Anthropic 兼容双头',
            models: ['claude-sonnet-4'],
            config: {
              ...getDefaultCustomConfig(),
              providerPreset: 'anthropic',
              endpoint: 'https://ant-relay.example.test',
              apiKey: 'sk-ant-local-only',
              authStyle: 'both',
              model: 'claude-sonnet-4',
            },
          },
        ],
      },
      read.snapshot,
    );

    const reloaded = loadCustomApiProfiles();
    const fullBackup = exportCustomProvidersBackup(reloaded.state, { includeSecrets: true });
    const parsedFull = parseCustomProvidersBackup(fullBackup);
    expect(parsedFull.profiles[0]?.config.providerPreset).toBe('openai-responses');
    expect(parsedFull.profiles[1]?.config).toMatchObject({
      providerPreset: 'anthropic',
      authStyle: 'both',
      apiKey: 'sk-ant-local-only',
    });

    const sanitizedBackup = exportCustomProvidersBackup(reloaded.state, { includeSecrets: false });
    expect(sanitizedBackup).not.toContain('sk-local-only-secret');
    expect(sanitizedBackup).not.toContain('sk-ant-local-only');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('支持带空格的模型 ID 备份导入，并可一键清空本机全部个人密钥且保留供应商与模型列表', async () => {
    const read = loadCustomApiProfiles();
    saveCustomApiProfiles(
      {
        version: 2,
        selection: { providerId: 'p-space', modelId: 'Apex Atlas' },
        profiles: [
          {
            id: 'p-space',
            name: 'Nun 中转站',
            models: ['Apex Atlas', 'Prime Sirius'],
            config: {
              ...getDefaultCustomConfig(),
              providerPreset: 'custom',
              endpoint: 'https://api.nun.loc.cc/v1',
              apiKey: 'sk-personal-local-secret-9999',
              extraHeadersJson: '{"CF-AIG-Authorization":"Bearer cf-local-secret"}',
              model: 'Apex Atlas',
            },
          },
        ],
      },
      read.snapshot,
    );

    const before = loadCustomApiProfiles();
    expect(countStoredCustomProviderSecrets(before.state.profiles)).toBe(1);

    // 备份导入保留含内部空格的模型 ID
    const exported = exportCustomProvidersBackup(before.state, { includeSecrets: false });
    const reparsed = parseCustomProvidersBackup(exported);
    expect(reparsed.profiles[0]?.models).toEqual(['Apex Atlas', 'Prime Sirius']);

    // 纯函数剥离密钥与自定义头
    const stripped = stripCustomProviderSecrets(before.state.profiles);
    expect(stripped.clearedCount).toBe(1);
    expect(stripped.profiles[0]?.config.apiKey).toBe('');
    expect(stripped.profiles[0]?.config.extraHeadersJson).toBeUndefined();

    // 在管理供应商弹窗中通过「清空本机密钥」立即清除本地保存的密钥并保留配置骨架
    render(<AIPanel currentChart={null} />);
    const settings = await openAiSettingsTab('模型与接口');
    fireEvent.click(within(settings).getByRole('button', { name: '配置模型' }));
    const dialog = within(await screen.findByRole('dialog', { name: '管理供应商' }));

    fireEvent.click(dialog.getByRole('button', { name: '备份/导入' }));
    fireEvent.click(dialog.getByRole('button', { name: '清空本机密钥（1）' }));
    const confirmBtn = await screen.findByRole('button', { name: '确认清空密钥' });
    fireEvent.click(confirmBtn);

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '管理供应商' })).toBeNull());
    const after = loadCustomApiProfiles();
    expect(after.valid).toBe(true);
    expect(after.state.profiles).toHaveLength(1);
    expect(after.state.profiles[0]?.name).toBe('Nun 中转站');
    expect(after.state.profiles[0]?.models).toEqual(['Apex Atlas', 'Prime Sirius']);
    expect(after.state.profiles[0]?.config.apiKey).toBe('');
    expect(after.state.profiles[0]?.config.extraHeadersJson).toBeUndefined();
    expect(localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY)).not.toContain('sk-personal-local-secret-9999');
    expect(localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY)).not.toContain('cf-local-secret');
  });
});
