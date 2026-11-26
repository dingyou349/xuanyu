import { mkdtemp, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { createHeadlessServer } from '../src/headless/server.js';
import { createLocalStore } from '../src/headless/store.js';
import { astrologyTools } from '../src/headless/tools/astrology.js';

const toolToken = 'test-headless-astrology-token';
const headers = { authorization: `Bearer ${toolToken}` };

it('serves inline and sky reads while gating access to saved birth records', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'horosa-headless-astrology-'));
  const store = await createLocalStore(directory);
  const web = vi.fn(async () => ({ ok: true, data: { content: '星盘' } }));
  try {
    const server = await createHeadlessServer({ store, tools: astrologyTools, toolToken, web });
    try {
      const { app } = server;
      const list = await app.inject({ url: '/api/v1/tools', headers });
      expect(list.json().tools.map(({ name }: { name: string }) => name)).toEqual(['sky_at', 'cast_acg', 'rectify_india']);
      const invoke = (name: string, payload: Record<string, unknown>) => app.inject({
        method: 'POST', url: `/api/v1/tools/${name}`, headers, payload,
      });
      for (const name of ['cast_acg', 'rectify_india']) {
        const result = await invoke(name, { source: { kind: 'record', cid: 'local-test' } });
        expect(result.statusCode).toBe(422);
        expect(result.json().error.code).toBe('E_TOOL_DISABLED');
      }
      const invalid = await invoke('sky_at', { brightestStars: 61 });
      expect(invalid.statusCode).toBe(422);
      expect(invalid.json().error.code).toBe('E_BAD_ARGS');
      expect(web).not.toHaveBeenCalled();
      const source = { kind: 'natal', birth: '1990-01-02 08:00' };
      for (const [name, operation] of [['cast_acg', 'castAcg'], ['rectify_india', 'rectifyIndia']]) {
        const result = await invoke(name!, { source });
        expect(result.json()).toMatchObject({ ok: true, data: { content: '星盘' } });
        expect(web).toHaveBeenLastCalledWith(operation, expect.objectContaining({ source }), expect.anything(), expect.anything());
      }
      const sky = await invoke('sky_at', { gpsLat: 39.9, gpsLon: 116.4 });
      expect(sky.json()).toMatchObject({ ok: true, data: { content: '星盘' } });
      expect(web).toHaveBeenLastCalledWith('skyAt', expect.objectContaining({ gpsLat: 39.9, gpsLon: 116.4 }),
        expect.anything(), expect.anything());
    } finally {
      await server.close();
    }
  } finally {
    await store.close();
    await unlink(join(directory, 'state.sqlite'));
    await rmdir(directory);
  }
});
