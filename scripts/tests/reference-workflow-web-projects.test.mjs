import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { testProjects } from '../../web/vitest.projects.ts';
import { inventory } from '../test-maintenance/discovery.mjs';
import { buildVitestCommand } from '../test-maintenance/runner.mjs';

test('an existing Web source test is actually collected, classified and accepted by the maintenance runner', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'xuanyu-reference-web-source-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const web = join(root, 'web');
  const name = 'web/src/utils/calendar.test.ts';
  mkdirSync(join(web, 'tests'), { recursive: true });
  mkdirSync(dirname(join(root, name)), { recursive: true });
  writeFileSync(join(root, name), 'import { test } from "vitest"; test("calendar", () => {});\n');
  const projects = testProjects(web);
  assert.ok(projects.unit.includes('src/utils/calendar.test.ts'));
  const discovered = inventory(root, [name]);
  assert.equal(discovered.items[0].suite, 'web');
  assert.equal(discovered.items[0].excluded, null);
  const command = buildVitestCommand(root, { suite: 'web', mode: 'files', inputs: [name], report: join(root, 'result.json') });
  assert.ok(command.args.includes('src/utils/calendar.test.ts'));
});
