import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiCustomConfigModal } from '../src/ai/AiCustomConfigModal';
import { clearProviderConnectionTelemetry, getProviderQuotaSnapshot, getProviderRateLimitInfo, getProviderUpstreamModelMeta, recordProviderRateLimitHeaders, saveProviderQuotaSnapshot, saveProviderUpstreamModelMeta } from '../src/ai/providerTelemetry';
import { CUSTOM_PROFILES_STORAGE_KEY, getDefaultCustomConfig, getStoredCustomConfig, loadCustomApiProfiles, saveCustomApiProfiles, saveStoredCustomConfig, streamChatCompletion, type CustomApiProfiles } from '../src/aiModelService';

afterEach(() => {
  localStorage.removeItem('xuanyu.ai.custom_config');
  localStorage.removeItem(CUSTOM_PROFILES_STORAGE_KEY);
  clearProviderConnectionTelemetry('draft-telemetry');
  clearProviderConnectionTelemetry('draft-race');
  vi.restoreAllMocks();
});

describe('AI 配置存储与零值', () => {
  it('零温度保存后回显，并按零值发送', async () => {
    const cfg = { ...getDefaultCustomConfig(), apiKey:'synthetic', temperature:0 };
    saveStoredCustomConfig(cfg);
    expect(getStoredCustomConfig().temperature).toBe(0);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n', { status:200 }));
    await streamChatCompletion({mode:'custom',customConfig:getStoredCustomConfig(),messages:[{role:'user',content:'test'}],onChunk:()=>{}});
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).temperature).toBe(0);
  });

  it('配置窗口说明密钥仅离线保存在本机', () => {
    const config = getDefaultCustomConfig();
    render(<AiCustomConfigModal initial={{ version: 2, profiles: [{ id: 'test', name: '测试供应商', config, models: [config.model] }],
      selection: null }} onClose={()=>{}} onSave={()=>{}} />);
    expect(screen.getByText(/配置、密钥与额度统计仅存本机，不上传云端/)).toBeInTheDocument();
    expect(screen.queryByText(/仅加密保存在/)).not.toBeInTheDocument();
  });

  it('keeps draft quota and catalog private until the matching provider config is saved', async () => {
    const providerId = 'draft-telemetry';
    const config = { ...getDefaultCustomConfig(), providerPreset: 'deepseek' as const, endpoint: 'https://api.deepseek.com', apiKey: 'saved-key' };
    const initial: CustomApiProfiles = { version: 2, profiles: [{ id: providerId, name: 'DeepSeek', config, models: [config.model] }], selection: null };
    saveCustomApiProfiles(initial, loadCustomApiProfiles().snapshot);
    const oldQuota = { status: 'ok' as const, fetchedAt: 1, headline: 'Saved quota' };
    saveProviderQuotaSnapshot(providerId, oldQuota);
    saveProviderUpstreamModelMeta(providerId, [{ id: 'saved-model', supportsReasoning: true }]);
    vi.spyOn(globalThis, 'fetch').mockImplementation(async input =>
      String(input).includes('/balance')
        ? Response.json({ is_available: true, balance_infos: [{ currency: 'CNY', total_balance: '42' }] })
        : Response.json({ data: [{ id: 'draft-model', context_length: 12345 }] }));
    const onSave = vi.fn((profiles: typeof initial.profiles) =>
      saveCustomApiProfiles({ ...initial, profiles }, loadCustomApiProfiles().snapshot));
    const first = render(<AiCustomConfigModal initial={initial} onClose={() => first.unmount()} onSave={onSave} />);
    async function fetchDraft() {
      fireEvent.change(screen.getByLabelText('API Key（令牌密钥）'), { target: { value: 'draft-key' } });
      expect(screen.queryByText('Saved quota')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '测试连接' }));
      await screen.findByText(/连接成功.*发现 1 个可用模型/);
      await screen.findByText(/42/);
      expect(getProviderQuotaSnapshot(providerId)).toEqual(oldQuota);
      expect(getProviderUpstreamModelMeta(providerId)?.models).toHaveProperty('saved-model');
    }
    await fetchDraft();
    fireEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(onSave).not.toHaveBeenCalled();
    expect(getProviderQuotaSnapshot(providerId)).toEqual(oldQuota);
    render(<AiCustomConfigModal initial={initial} onClose={() => {}} onSave={onSave} />);
    await fetchDraft();
    fireEvent.click(screen.getByRole('button', { name: /^保存$/ }));
    await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
    expect(getProviderQuotaSnapshot(providerId)?.headline).toMatch(/42/);
    expect(getProviderUpstreamModelMeta(providerId)?.models).toEqual({ 'draft-model': expect.objectContaining({ contextLength: 12345 }) });
  });

  it('drops late draft requests and clears cached telemetry when a different connection is saved', async () => {
    const providerId = 'draft-race';
    const config = { ...getDefaultCustomConfig(), providerPreset: 'deepseek' as const, endpoint: 'https://api.deepseek.com', apiKey: 'saved-key' };
    const initial: CustomApiProfiles = { version: 2, profiles: [{ id: providerId, name: 'DeepSeek', config, models: [config.model] }], selection: null };
    saveCustomApiProfiles(initial, loadCustomApiProfiles().snapshot);
    recordProviderRateLimitHeaders(providerId, { 'x-ratelimit-remaining-requests': '12' });
    saveProviderUpstreamModelMeta(providerId, [{ id: 'old-model', supportsReasoning: true }]);
    const quota = Promise.withResolvers<Response>();
    const catalog = Promise.withResolvers<Response>();
    const fetcher = vi.spyOn(globalThis, 'fetch').mockImplementation(input =>
      String(input).includes('/balance') ? quota.promise : catalog.promise);
    const onSave = vi.fn((profiles: CustomApiProfiles['profiles']) =>
      saveCustomApiProfiles({ ...initial, profiles }, loadCustomApiProfiles().snapshot));
    render(<AiCustomConfigModal initial={initial} onClose={() => {}} onSave={onSave} />);
    const apiKey = screen.getByLabelText('API Key（令牌密钥）');
    fireEvent.change(apiKey, { target: { value: 'intermediate-key' } });
    fireEvent.click(screen.getByRole('button', { name: '查配额' }));
    fireEvent.click(screen.getByRole('button', { name: '获取模型' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    fireEvent.change(apiKey, { target: { value: 'final-key' } });
    await act(async () => {
      quota.resolve(Response.json({ is_available: true, balance_infos: [{ currency: 'CNY', total_balance: '42' }] }));
      catalog.resolve(Response.json({ data: [{ id: 'intermediate-model' }] }));
    });
    expect(screen.queryByText(/42/)).not.toBeInTheDocument();
    expect(screen.queryByText('intermediate-model')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^保存$/ }));
    expect(onSave).toHaveBeenCalledOnce();
    expect(getProviderQuotaSnapshot(providerId)).toBeNull();
    expect(getProviderRateLimitInfo(providerId)).toBeNull();
    expect(getProviderUpstreamModelMeta(providerId)).toBeNull();
  });
});
