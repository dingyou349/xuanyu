import { createServer } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { createModelCatalog } from '../src/ai/modelCatalog.js';
import { createProviderNetwork, normalizeProviderBase, type PinnedProviderRequest } from '../src/ai/providerNetwork.js';
import { createAiTextCompletion } from '../src/services/aiProvider.js';

const publicLookup = async () => [{ address: '8.8.8.8', family: 4 as const }];

describe('provider outbound network', () => {
  it('normalizes HTTP and HTTPS addresses and rejects credentials, other schemes and URL extras', () => {
    expect(normalizeProviderBase('http://API.Example.com:80/v1/')).toBe('http://api.example.com/v1');
    expect(normalizeProviderBase('https://API.Example.com:443/v1/')).toBe('https://api.example.com/v1');
    for (const url of ['ftp://example.com/v1', 'https://user:pass@example.com/v1', 'http://user:pass@example.com/v1',
      'https://example.com/v1?key=secret', 'http://example.com/v1#fragment', 'http://example.com/v1?', 'https://example.com/v1#']) {
      expect(() => normalizeProviderBase(url)).toThrow();
    }
  });

  it.each(['https', 'http'])('rejects protected IPv4, IPv6, mapped and mixed DNS answers over %s', async scheme => {
    for (const address of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '100.64.1.1',
      '192.168.0.1', '::1', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:7f00:1']) {
      const connect = vi.fn();
      const network = createProviderNetwork({ lookup: async () => [{ address, family: address.includes(':') ? 6 : 4 }], connect });
      await expect(network.fetch(`${scheme}://example.com/v1/models`)).rejects.toThrow();
      expect(connect).not.toHaveBeenCalled();
    }
    const connect = vi.fn();
    const mixed = createProviderNetwork({ lookup: async () => [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.1', family: 4 }], connect });
    await expect(mixed.fetch(`${scheme}://example.com/v1/models`)).rejects.toThrow();
    expect(connect).not.toHaveBeenCalled();
  });

  it('allows only the exact trusted local gateway and exact protocol paths', async () => {
    const connect = vi.fn(async (_request: PinnedProviderRequest) => new Response('{}'));
    const network = createProviderNetwork({ lookup: publicLookup, connect });
    await network.fetch('https://127.0.0.1:18092/v1/models');
    await network.fetch('https://127.0.0.1:18092/v1/chat/completions', { method: 'POST' });
    expect(connect).toHaveBeenCalledTimes(2);
    for (const url of ['https://127.0.0.1:18092/v2/models', 'https://127.0.0.1:18093/v1/models',
      'https://127.0.0.1:18092/v1/other', 'https://127.0.0.2:18092/v1/models', 'http://127.0.0.1:18092/v1/models']) {
      await expect(network.fetch(url)).rejects.toThrow();
    }
  });

  it('pins a public HTTP destination and does not follow its redirects', async () => {
    const connect = vi.fn(async (_request: PinnedProviderRequest) => new Response(null, { status: 302, headers: { location: 'http://other.example.test/v1/models' } }));
    const network = createProviderNetwork({ lookup: publicLookup, connect });
    expect((await network.fetch('http://upstream.example.test:8080/v1/models')).status).toBe(302);
    expect(connect).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ address: '8.8.8.8', family: 4 }));
    expect(connect.mock.calls[0]?.[0].url.host).toBe('upstream.example.test:8080');
  });

  it('matches an explicitly configured private HTTP base exactly and keeps protected ranges denied', async () => {
    const connect = vi.fn(async () => new Response('{}'));
    const network = createProviderNetwork({ allowedHttpBase: 'http://10.2.3.4:8080/openai/v1/', connect });
    await network.fetch('http://10.2.3.4:8080/openai/v1/models');
    for (const url of ['https://10.2.3.4:8080/openai/v1/models', 'http://10.2.3.4:8081/openai/v1/models',
      'http://10.2.3.4:8080/another/v1/models', 'http://10.2.3.5:8080/openai/v1/models']) {
      await expect(network.fetch(url)).rejects.toThrow();
    }
    const protectedNetwork = createProviderNetwork({ allowedHttpBase: 'http://169.254.169.254/v1', connect });
    await expect(protectedNetwork.fetch('http://169.254.169.254/v1/models')).rejects.toThrow();
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('reads the model catalog and completes a registered request over a real HTTP connection', async () => {
    const requests: { method?: string; url?: string; host?: string; authorization?: string }[] = [];
    const upstream = createServer((request, response) => {
      requests.push({ method: request.method, url: request.url, host: request.headers.host, authorization: request.headers.authorization });
      request.resume();
      response.setHeader('content-type', 'application/json');
      if (request.method === 'GET') response.end(JSON.stringify({ data: [{ id: 'http-model', name: 'Local model' }] }));
      else response.end(JSON.stringify({ choices: [{ message: { content: 'HTTP works' } }] }));
    });
    await new Promise<void>((resolve, reject) => upstream.once('error', reject).listen(0, '127.0.0.1', resolve));
    try {
      const bound = upstream.address();
      if (!bound || typeof bound === 'string') throw new Error('Missing test address');
      const host = `127.0.0.1:${bound.port}`;
      const base = `http://${host}/v1`;
      const network = createProviderNetwork({ allowedHttpBase: base });
      const config = { endpoint: `${base}/chat/completions`, apiKey: 'synthetic-provider-key', model: 'http-model',
        label: 'HTTP fixture', registered: true, tokenField: 'max_tokens' as const, timeoutMs: 5000 };
      expect(await createModelCatalog(network.fetch).probeWithDetails(config)).toEqual({
        models: ['http-model'], modelDetails: [{ id: 'http-model', name: 'Local model' }],
      });
      expect(await createAiTextCompletion({ providerFetch: network.fetch })(config, [{ role: 'user', content: 'hello' }])).toMatchObject({ content: 'HTTP works' });
      expect(requests).toEqual(expect.arrayContaining([
        { method: 'GET', url: '/v1/models', host, authorization: 'Bearer synthetic-provider-key' },
        { method: 'POST', url: '/v1/chat/completions', host, authorization: 'Bearer synthetic-provider-key' },
      ]));
    } finally {
      upstream.closeAllConnections();
      await new Promise<void>((resolve, reject) => upstream.close(error => error ? reject(error) : resolve()));
    }
  });

  it('re-resolves every request, pins only validated addresses and retains the TLS name', async () => {
    const lookup = vi.fn().mockResolvedValueOnce([{ address: '8.8.8.8', family: 4 }])
      .mockResolvedValueOnce([{ address: '127.0.0.1', family: 4 }]);
    const connect = vi.fn(async (_request: PinnedProviderRequest) => new Response('{}'));
    const network = createProviderNetwork({ lookup, connect });
    await network.fetch('https://api.example.com/v1/models', { headers: { Authorization: 'Bearer synthetic' } });
    expect(connect).toHaveBeenCalledTimes(1);
    expect(connect.mock.calls[0]?.[0]).toMatchObject({ address: '8.8.8.8', family: 4, servername: 'api.example.com' });
    await expect(network.fetch('https://api.example.com/v1/models')).rejects.toThrow();
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('stops waiting for DNS when the request is cancelled and never opens a socket', async () => {
    const connect = vi.fn();
    const lookup = vi.fn(() => new Promise<never>(() => {}));
    const network = createProviderNetwork({ lookup, connect });
    const controller = new AbortController();
    const result = network.fetch('https://api.example.com/v1/models', { signal: controller.signal }).catch(error => error);
    controller.abort();
    const settled = await Promise.race([result, new Promise(resolve => setTimeout(() => resolve('timeout'), 100))]);
    expect(settled).toBeInstanceOf(Error);
    expect(connect).not.toHaveBeenCalled();
  });

  it('does not follow redirects and accepts only the two supported HTTP methods and paths', async () => {
    const connect = vi.fn(async () => new Response(null, { status: 302, headers: { location: 'https://elsewhere.test/v1/models' } }));
    const network = createProviderNetwork({ lookup: publicLookup, connect });
    const response = await network.fetch('https://example.com/v1/models');
    expect(response.status).toBe(302);
    expect(connect).toHaveBeenCalledTimes(1);
    await expect(network.fetch('https://example.com/v1/models', { method: 'DELETE' })).rejects.toThrow();
    await expect(network.fetch('https://example.com/v1/other')).rejects.toThrow();
    await expect(network.fetch('https://example.com/v1/models?next=1')).rejects.toThrow();
  });

  it('allows exactly the built-in model metadata query, including on the trusted local gateway', async () => {
    const query = '?include=name,description,context_length,max_output_tokens,type';
    const url = 'https://127.0.0.1:18092/v1/models' + query;
    const connect = vi.fn(async (_request: PinnedProviderRequest) => new Response('{}'));
    const network = createProviderNetwork({ lookup: publicLookup, connect });
    await network.fetch(url);
    expect(connect.mock.calls[0]?.[0].url.href).toBe(url);
    expect(() => normalizeProviderBase(url)).toThrow();
    for (const bad of [url + '&extra=1', url.replace('18092', '18093'), url.replace('/v1/', '/v2/'), url.replace('/models', '/chat/completions')]) {
      await expect(network.fetch(bad)).rejects.toThrow();
    }
    await expect(network.fetch(url, { method: 'POST' })).rejects.toThrow();
    expect(connect).toHaveBeenCalledTimes(1);
  });
});
