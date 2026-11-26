import { describe, expect, it, vi } from 'vitest';
import { createHeadlessServer } from '../src/headless/server.js';
import type { LocalStore } from '../src/headless/store.js';
import { castRelativeTool } from '../src/headless/tools/relative.js';

const natal = { kind: 'natal', birth: '1990-05-17 08:30:00', zone: '+08:00', gpsLat: 30, gpsLon: 120 };
const archive = { kind: 'record', cid: 'local-synthetic' };
const token = 'headless-synthetic-relative-token';
const headers = { host: '127.0.0.1', authorization: `Bearer ${token}` };

describe('standalone relationship tool endpoint', () => {
  it('publishes the read tool and guards either archived person before Web execution', async () => {
    const web = vi.fn(async () => ({ ok: true, data: {
      sections: [{ mode: 'western', title: '西洋合盘', chars: 2 }],
      content: '合盘', truncated: false, totalChars: 2,
    } }));
    const service = await createHeadlessServer({ store: { close: async () => {} } as LocalStore, tools: [castRelativeTool], toolToken: token, web });
    try {
      const directory = await service.app.inject({ method: 'GET', url: '/api/v1/tools', headers });
      expect(directory.json().tools).toEqual([expect.objectContaining({
        name: 'cast_relative', annotations: expect.objectContaining({ readOnlyHint: true }), outputSchema: expect.any(Object),
      })]);
      const call = (a: unknown, b: unknown) => service.app.inject({ method: 'POST', url: '/api/v1/tools/cast_relative',
        headers, payload: { a, b } });
      for (const [a, b] of [[archive, natal], [natal, archive]]) {
        const response = await call(a, b);
        expect(response.json()).toMatchObject({ ok: false, error: { code: 'E_TOOL_DISABLED' } });
      }
      expect((await call(natal, { kind: 'timepoint' })).statusCode).toBe(422);
      expect((await call(natal, { kind: 'natal' })).statusCode).toBe(422);
      expect(web).not.toHaveBeenCalled();
      expect((await call(natal, natal)).json()).toMatchObject({ ok: true, data: { content: '合盘' } });
      expect(web).toHaveBeenCalledOnce();
      expect(web).toHaveBeenCalledWith('castRelative', { a: natal, b: natal, modes: ['western'], maxChars: 12000 }, expect.any(Object), expect.any(Object));
    } finally {
      await service.close();
    }
  });
});
