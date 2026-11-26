import { describe, expect, it, vi } from 'vitest';
import { requestCustomModel } from '../src/ai/localModelTransport';

const capability = () => Response.json({ service: 'horosa-local-model-transport', version: 1 });
const pageOrigin = 'http://127.0.0.1:5173';
const upstream = 'http://203.0.113.15:8090/v1/chat/completions';
const init: RequestInit = { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fixture-key' },
  body: JSON.stringify({ model: 'fixture', messages: [{ role: 'user', content: 'synthetic' }], stream: true }) };

describe('local model transport', () => {
  it('uses the page API gateway rather than probing the Rust service port directly', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(capability()).mockResolvedValueOnce(new Response('ok'));
    await requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher });
    expect(fetcher.mock.calls[0][0]).toBe('http://127.0.0.1:5173/api/v1/model-transport');
    expect(fetcher.mock.calls[1][0]).toBe('http://127.0.0.1:5173/api/v1/model-transport');
  });
  it('forwards a model-list GET only when the local service advertises GET support', async () => {
    const url = 'https://models.example.test/v1/models?after_id=alpha';
    const listInit: RequestInit = { method: 'GET', headers: { Authorization: 'Bearer fixture-key' } };
    const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ service: 'horosa-local-model-transport', version: 1, methods: ['POST', 'GET'] }))
      .mockResolvedValueOnce(Response.json({ data: [{ id: 'alpha' }] }));
    await requestCustomModel(url, listInit, { pageOrigin, localServiceOrigin: null, fetcher });
    expect(fetcher.mock.calls[1][0]).toBe('http://127.0.0.1:5173/api/v1/model-transport');
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ url, method: 'GET', headers: { authorization: 'Bearer fixture-key' } });
  });

  it('falls back directly if an older local service cannot forward a model-list GET', async () => {
    const url = 'https://models.example.test/v1/models';
    const listInit: RequestInit = { method: 'GET', headers: { Authorization: 'Bearer fixture-key' } };
    const fetcher = vi.fn().mockResolvedValueOnce(capability()).mockResolvedValueOnce(Response.json({ data: [] }));
    await requestCustomModel(url, listInit, { pageOrigin, localServiceOrigin: null, fetcher });
    expect(fetcher.mock.calls[1]).toEqual([url, listInit]);
  });

  it('probes without credentials, then sends one request through the local service and returns the stream', async () => {
    const answer = new Response('data: [DONE]\n\n', { headers: { 'Content-Type': 'text/event-stream' } });
    const fetcher = vi.fn().mockResolvedValueOnce(capability()).mockResolvedValueOnce(answer);
    const response = await requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher });
    expect(response).toBe(answer);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [probeUrl, probe] = fetcher.mock.calls[0];
    expect(probeUrl).toBe('http://127.0.0.1:5173/api/v1/model-transport');
    expect(probe.body).toBeUndefined();
    expect(probe.headers).toBeUndefined();
    const [requestUrl, request] = fetcher.mock.calls[1];
    expect(requestUrl).toBe(probeUrl);
    expect(request.headers).toMatchObject({ 'Content-Type': 'application/json', 'X-Horosa-Model-Transport': '1' });
    expect(JSON.parse(String(request.body))).toEqual({ url: upstream, headers: { authorization: 'Bearer fixture-key' }, body: JSON.parse(String(init.body)) });
    expect(await response.text()).toContain('[DONE]');
  });

  it('uses direct browser fetch when the local capability is unavailable, without sending credentials to the probe', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response('', { status: 404 })).mockResolvedValueOnce(new Response('direct'));
    const response = await requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher });
    expect(await response.text()).toBe('direct');
    expect(fetcher.mock.calls[1]).toEqual([upstream, init]);
    expect(fetcher.mock.calls[0][1].headers).toBeUndefined();
  });

  it('does not use a non-local page or a non-local service as a credential-bearing proxy', async () => {
    for (const environment of [
      { pageOrigin: 'https://remote.example', localServiceOrigin: null },
      { pageOrigin, localServiceOrigin: 'https://attacker.example' },
      { pageOrigin, localServiceOrigin: 'http://127.0.0.1:8090/other' },
    ]) {
      const fetcher = vi.fn().mockResolvedValue(new Response('direct'));
      await requestCustomModel(upstream, init, { ...environment, fetcher });
      expect(fetcher.mock.calls).toEqual([[upstream, init]]);
    }
  });

  it('never retries a model POST directly after the proxy might have sent it', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(capability()).mockRejectedValueOnce(new TypeError('connection lost'));
    await expect(requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher })).rejects.toThrow('connection lost');
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.every(([url]) => url !== upstream)).toBe(true);
  });

  it('keeps direct connections available when the local service explicitly rejected the destination before dispatch', async () => {
    const blocked = new Response('', { status: 400, headers: { 'X-Horosa-Transport-Not-Sent': '1' } });
    const fetcher = vi.fn().mockResolvedValueOnce(capability()).mockResolvedValueOnce(blocked).mockResolvedValueOnce(new Response('direct'));
    expect(await (await requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher })).text()).toBe('direct');
    expect(fetcher.mock.calls[2]).toEqual([upstream, init]);
  });

  it('does not send a request after cancellation during the capability probe', async () => {
    const controller = new AbortController();
    const fetcher = vi.fn().mockImplementationOnce(() => { controller.abort(); return Promise.reject(new DOMException('cancelled', 'AbortError')); });
    await expect(requestCustomModel(upstream, { ...init, signal: controller.signal }, { pageOrigin, localServiceOrigin: null, fetcher })).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('checks the send scope after the capability probe, before forwarding the payload', async () => {
    let active = true;
    const beforeDispatch = vi.fn(() => { if (!active) throw new Error('scope changed'); });
    const fetcher = vi.fn().mockImplementationOnce(async () => {
      active = false;
      return capability();
    });
    await expect(requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher, beforeDispatch }))
      .rejects.toThrow('scope changed');
    expect(beforeDispatch).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0][1].body).toBeUndefined();
  });

  it('falls back promptly when the capability probe stalls', async () => {
    vi.useFakeTimers();
    try {
      const fetcher = vi.fn().mockImplementationOnce((_url, options: RequestInit) => new Promise((_resolve, reject) => {
        options.signal?.addEventListener('abort', () => reject(new DOMException('probe timed out', 'AbortError')), { once: true });
      })).mockResolvedValueOnce(new Response('direct'));
      const pending = requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher });
      await vi.advanceTimersByTimeAsync(1500);
      expect(await (await pending).text()).toBe('direct');
      expect(fetcher.mock.calls[1]).toEqual([upstream, init]);
    } finally { vi.useRealTimers(); }
  });
});
