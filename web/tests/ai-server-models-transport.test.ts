import { afterEach, expect, it, vi } from 'vitest';
import { streamChatCompletion } from '../src/aiModelService';

afterEach(() => vi.unstubAllGlobals());

it('sends the chosen server model to the authenticated stream endpoint', async () => {
  let payload: Record<string, unknown> | undefined;
  vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (String(_input).endsWith('/ai/mode')) return Response.json({ mode: 'legacy', paused: false });
    payload = JSON.parse(String(init?.body));
    return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n',
      { headers: { 'content-type': 'text/event-stream' } });
  }));
  const result = await streamChatCompletion({ mode: 'server', serverModel: 'second-model', accessToken: 'test-token',
    messages: [{ role: 'user', content: 'hello' }], onChunk: () => {} });
  expect(result).toBe('ok');
  expect(payload).toMatchObject({ model: 'second-model' });
});
