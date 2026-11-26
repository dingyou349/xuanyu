import Fastify from 'fastify';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { registerQualityRoutes } from '../src/quality/routes.js';
import type { PgTransactionalDriver } from '../src/repos/pg/driver.js';

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>(yes => { resolve = yes; });
  return { promise, resolve };
};

describe('quality catalog disconnect', () => {
  it('stops inspecting historical records when the client disconnects', async () => {
    const queryStarted = deferred(), releaseQuery = deferred(), closed = deferred();
    let inspected = 0;
    const driver: PgTransactionalDriver = {
      async query(statement) {
        if (statement.text.includes('FROM quality.case_results c JOIN quality.runs')) {
          queryStarted.resolve(); await releaseQuery.promise;
          return { rows: [{ get run_id() { inspected++; return 'run'; }, case_id: 'case', status: 'MATCH', artifact_id: null }] };
        }
        return { rows: [{ id: 'run', state: 'COMPLETED', manifest: { caseSpecs: [{ id: 'case', techniqueIds: ['technique'] }] } }] };
      },
      async withTransaction() { throw new Error('Unexpected transaction'); },
    };
    const dir = await mkdtemp(join(tmpdir(), 'horosa-catalog-disconnect-'));
    const app = Fastify();
    app.addHook('onRequest', (_request, reply, done) => { reply.raw.once('close', closed.resolve); done(); });
    const registry = { catalog: { revision: 'r1', techniques: [{ id: 'technique', label: 'Technique', group: 'Group', parentId: null, source: 'test' }], sources: [], sourceCounts: {}, note: '' }, cases: [], suites: [] };
    try {
      await registerQualityRoutes(app, { driver, authorizeConsole: async () => ({ userId: 'actor' }), workerCredentialHash: '0'.repeat(64), artifactDirectory: dir, evidenceDirectory: dir, registry } as Parameters<typeof registerQualityRoutes>[1]);
      const address = await app.listen({ host: '127.0.0.1', port: 0 });
      const controller = new AbortController();
      const request = fetch(`${address}/api/v1/admin/quality/catalog?matchedTechnique=technique`, { signal: controller.signal }).catch(() => null);
      await queryStarted.promise;
      controller.abort();
      await request; await closed.promise;
      releaseQuery.resolve();
      await new Promise<void>(resolve => setImmediate(resolve));
      expect(inspected).toBe(0);
    } finally {
      releaseQuery.resolve();
      await app.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
