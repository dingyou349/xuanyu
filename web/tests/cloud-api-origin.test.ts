import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('separate cloud and local service origins', () => {
  beforeEach(() => {
    vi.resetModules();
    window.XUANYU_API_BASE_URL = 'https://local.example.test';
    (window as any).XUANYU_CLOUD_API_BASE_URL = 'https://cloud.example.test';
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => Response.json({ ok: true })));
  });

  afterEach(() => {
    delete window.XUANYU_API_BASE_URL;
    delete (window as any).XUANYU_CLOUD_API_BASE_URL;
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('sends account requests to cloud while local storage and calculations use the local origin', async () => {
    const { api, localServiceRequest, publicApi, applicationApiBase } = await import('../src/api');
    expect(applicationApiBase).toBe('https://cloud.example.test/api/v1');
    await api('/auth/login', 'POST', { email: 'test@example.invalid', password: 'synthetic' });
    await localServiceRequest('/archives');
    await publicApi('/health');
    expect(vi.mocked(fetch).mock.calls.map(call => call[0])).toEqual([
      'https://cloud.example.test/api/v1/auth/login',
      'https://local.example.test/api/v1/archives',
      'https://local.example.test/api/v1/health',
    ]);
  });

  it('rejects an insecure cloud origin in release builds', async () => {
    vi.stubEnv('DEV', false);
    (window as any).XUANYU_CLOUD_API_BASE_URL = 'http://cloud.example.test';
    await expect(import('../src/api')).rejects.toThrow(/HTTPS/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
