import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import test from 'node:test';
import { inventory, planChanges } from '../test-maintenance/discovery.mjs';
import { buildCatalog } from '../test-maintenance/catalog.mjs';
import { migratedLegacyPass, migrationIndex, resolveMigratedFile, testAliases } from '../test-maintenance/migrations.mjs';
import { testProjects } from '../../web/vitest.projects.ts';

test('环境分类依据运行语法而不是扩展名、注释、字符串和类型导入', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'horosa-projects-'));
  t.after(() => {
    assert.ok(!relative(realpathSync(tmpdir()), realpathSync(root)).startsWith('..'));
    rmSync(root, { recursive: true });
  });
  const files = {
    'tests/source.test.tsx': 'import type { ReactNode } from "react"; const s = "window.document localStorage render("; // jsdom\nexport const x: ReactNode = s;',
    'tests/view.test.tsx': 'export const x = <button>ok</button>;',
    'tests/helper.test.ts': 'import { x } from "../helper"; export {x};',
    'helper.ts': 'export const x = document.createElement("div");',
    'tests/type.test.ts': 'import type { x } from "../helper"; export const n = 1;',
    'tests/side-effect.test.ts': 'import "../helper";',
    'tests/cycle.test.ts': 'import "../a";',
    'a.ts': 'import "./b";',
    'b.ts': 'import "./a"; import "./helper";',
    'tests/b-cycle.test.ts': 'import "../b";',
    'tests/broken.test.ts': 'export const = ;',
    'tests/missing.test.ts': 'import "../missing";',
    'tests/explicit.test.ts': '/** @vitest-environment jsdom */\nexport const n = 1;',
  };
  for (const [file, source] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), source);
  }
  const first = testProjects(root), second = testProjects(root);
  assert.deepEqual(first, second);
  assert.deepEqual(first.unit.sort(), ['tests/source.test.tsx', 'tests/type.test.ts']);
  assert.equal(first.ui.length, 8);
  assert.equal(new Set([...first.ui, ...first.unit]).size, 10);
  writeFileSync(join(root, 'helper.ts'), 'export const x = 1;');
  assert.ok(testProjects(root).unit.includes('tests/helper.test.ts'));
});

test('环境分析缓存按内容失效，并重新解析新增的高优先级依赖', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'horosa-project-cache-'));
  t.after(() => {
    assert.ok(!relative(realpathSync(tmpdir()), realpathSync(root)).startsWith('..'));
    rmSync(root, { recursive: true });
  });
  mkdirSync(join(root, 'tests'));
  writeFileSync(join(root, 'tests/a.test.ts'), 'import "../helper";');
  writeFileSync(join(root, 'helper.js'), 'export const value = 1;');
  const cachePath = join(root, 'analysis.json');
  assert.deepEqual(testProjects(root, { cachePath }).unit, ['tests/a.test.ts']);
  assert.ok(JSON.parse(readFileSync(cachePath, 'utf8')).modules);
  writeFileSync(join(root, 'helper.ts'), 'export const value = document.title;');
  assert.deepEqual(testProjects(root, { cachePath }).ui, ['tests/a.test.ts']);
  writeFileSync(join(root, 'helper.ts'), 'export const value = 2;');
  assert.deepEqual(testProjects(root, { cachePath }).unit, ['tests/a.test.ts']);
  writeFileSync(cachePath, '{broken cache');
  assert.deepEqual(testProjects(root, { cachePath }).unit, ['tests/a.test.ts']);
  writeFileSync(join(root, 'tests/a.test.ts'), 'import "../created-later";');
  assert.deepEqual(testProjects(root, { cachePath }).ui, ['tests/a.test.ts']);
  writeFileSync(join(root, 'created-later.ts'), 'export const value = 1;');
  assert.deepEqual(testProjects(root, { cachePath }).unit, ['tests/a.test.ts']);
});

test('发现当前测试并明确浏览器和数据库的默认排除范围', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'horosa-discovery-'));
  t.after(() => {
    assert.equal(realpathSync(root), root);
    assert.ok(!relative(realpathSync(tmpdir()), root).startsWith('..'));
    rmSync(root, { recursive: true });
  });
  const files = {
    'web/tests/new.test.tsx': 'test.skip("later", () => {});',
    'web/tests/map.browser.test.ts': '',
    'backend/cloud-node/test/user.test.ts': '',
    'backend/cloud-node/test/user.integration.test.ts': '',
    'scripts/tests/utility.test.mjs': '',
    'scripts/tests/test_tool.py': '',
    'rust/demo/tests/sample.rs': '#[test] fn x() {}',
    'rust/demo/src/lib.rs': '#[cfg(test)] mod tests { #[test] fn x() {} }',
    'site/scripts/feature.test.mjs': '',
    'apps/user-native/tests/client.test.mjs': '',
    'scripts/e2e/smoke.test.mjs': '',
    'web/src/utils/helper.test.ts': '',
  };
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), content);
  }
  const out = inventory(root, [...Object.keys(files), 'web/tests/deleted.test.ts']);
  assert.equal(out.items.length, 12);
  assert.equal(out.items.find((x) => x.file.endsWith('map.browser.test.ts')).excluded, 'browser-listener');
  assert.equal(out.items.find((x) => x.file.endsWith('user.integration.test.ts')).excluded, 'postgres-integration');
  assert.equal(out.items.find((x) => x.file.endsWith('lib.rs')).suite, 'rust');
  assert.equal(out.items.find((x) => x.file.endsWith('new.test.tsx')).signals[0].kind, 'skip');
  for (const file of ['site/scripts/feature.test.mjs', 'apps/user-native/tests/client.test.mjs', 'scripts/e2e/smoke.test.mjs']) {
    assert.equal(out.items.find((x) => x.file === file).excluded, 'manual-scope');
  }
  assert.equal(out.items.find((x) => x.file === 'web/src/utils/helper.test.ts').suite, 'web');
  assert.equal(out.items.find((x) => x.file === 'web/src/utils/helper.test.ts').excluded, null);
  assert.ok(!out.items.some((x) => x.file.includes('deleted')));
});

test('普通源码使用关联选择，删除、共享配置和资源回退到全量', () => {
  let plan = planChanges([{ path: 'web/src/app/Widget.tsx', status: 'M' }, { path: 'backend/cloud-node/src/a.ts', status: 'M' }]);
  assert.equal(plan.web.mode, 'related');
  assert.deepEqual(plan.web.inputs, ['web/src/app/Widget.tsx']);
  assert.equal(plan.cloud.mode, 'full');
  plan = planChanges([{ path: 'web/src/old.ts', status: 'D' }, { path: 'web/src/new.ts', status: 'A' }]);
  assert.equal(plan.web.mode, 'full');
  assert.match(plan.web.reasons.join(' '), /删除/);
  plan = planChanges([{ path: 'web/tests/fixtures/value.json', status: 'M' }, { path: 'pnpm-lock.yaml', status: 'M' }]);
  assert.equal(plan.web.mode, 'full');
  assert.equal(plan.cloud.mode, 'full');
  plan = planChanges([{ path: 'scripts/test-maintenance/suite-migrations.json', status: 'M' }]);
  assert.equal(plan.web.mode, 'full');
  assert.equal(plan.tools.required, true);
});

test('跨端和未映射改动明确列出而不是报告全部通过', () => {
  const plan = planChanges([{ path: 'rust/horosa-core/src/lib.rs', status: 'M' },
    { path: 'scripts/tests/test_tool.py', status: 'M' }, { path: 'backend/gateway/main.ts', status: 'M' }]);
  assert.equal(plan.rust.required, true);
  assert.equal(plan.tools.required, true);
  assert.deepEqual(plan.unmapped, ['backend/gateway/main.ts']);
  assert.equal(plan.web.mode, 'none');
  assert.equal(plan.cloud.mode, 'none');
});

test('浏览器和数据库集成测试改动不会被默认选择假称已验证', () => {
  const plan = planChanges([{ path: 'web/tests/map.browser.test.ts', status: 'M' },
    { path: 'backend/cloud-node/test/db.integration.test.ts', status: 'M' }]);
  assert.ok(plan.unmapped.includes('web/tests/map.browser.test.ts'));
  assert.ok(plan.unmapped.includes('backend/cloud-node/test/db.integration.test.ts'));
  assert.equal(plan.cloud.mode, 'full');
  assert.equal(plan.web.inputs.length, 0);
});

test('默认执行范围以外的测试文件变更明确要求人工选择', () => {
  const plan = planChanges([{ path: 'web/src/utils/helper.test.ts', status: 'M' },
    { path: 'scripts/e2e/smoke.test.mjs', status: 'M' }]);
  assert.deepEqual(plan.unmapped, ['scripts/e2e/smoke.test.mjs']);
  assert.equal(plan.web.mode, 'related');
  assert.deepEqual(plan.web.inputs, ['web/src/utils/helper.test.ts']);
});

test('合并清单保留路径与分段，支持连续迁移并拒绝循环和越界目标', () => {
  const group = (target, from, section = from) => ({ target, environment: 'unit', sections: [{ from, section }] });
  const old = 'web/tests/old.test.ts', middle = 'web/tests/middle.test.ts', current = 'web/tests/current.test.ts';
  const index = migrationIndex({ version: 1, groups: [group(middle, old), group(current, middle)] });
  assert.equal(resolveMigratedFile(old, index), current);
  assert.deepEqual(testAliases(current, index), [current, old, middle]);
  assert.equal(resolveMigratedFile('web/tests/other.test.ts', index), 'web/tests/other.test.ts');
  assert.throws(() => migrationIndex({ version: 1, groups: [group(middle, old), group(old, middle)] }), /循环/);
  for (const unsafe of ['../outside.test.ts', 'web/tests/../outside.test.ts', 'web/tests/socket.browser.test.ts']) {
    assert.throws(() => migrationIndex({ version: 1, groups: [group(unsafe, old)] }), /无效/);
  }
  assert.throws(() => migrationIndex({ version: 1, groups: [group(middle, old), group(current, old)] }), /重复/);
});

test('目录把参数化声明与实际运行数量分开，保留环境、排除项与报告缺口', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'horosa-catalog-'));
  t.after(() => {
    assert.ok(!relative(realpathSync(tmpdir()), realpathSync(root)).startsWith('..'));
    rmSync(root, { recursive: true });
  });
  const sources = {
    'web/tests/ai-model.test.ts': 'it.each([1,2,3])("case", () => {});',
    'web/tests/ai-panel.test.tsx': 'import React from "react"; it("panel", () => {});',
    'web/tests/ai-live.browser.test.ts': 'test("socket", () => {});',
  };
  for (const [file, source] of Object.entries(sources)) {
    mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), source);
  }
  const report = { success: true, startTime: 1000, numTotalTests: 3, numPassedTests: 2, numFailedTests: 0, numPendingTests: 1,
    testResults: [{ name: join(root, 'web/tests/ai-model.test.ts'), status: 'passed', startTime: 1000, endTime: 1025,
      assertionResults: [{ fullName: 'a', status: 'passed' }, { fullName: 'b', status: 'passed' }, { fullName: 'c', status: 'skipped' }] }] };
  const catalog = buildCatalog(root, { items: inventory(root, Object.keys(sources)).items,
    projects: { unit: ['tests/ai-model.test.ts'], ui: ['tests/ai-panel.test.tsx'] }, migrations: new Map(), report });
  const model = catalog.files.find(x => x.file.endsWith('ai-model.test.ts'));
  assert.equal(model.declarations, 1);
  assert.equal(model.environment, 'unit');
  assert.deepEqual(model.observed, { cases: 3, passed: 2, failed: 0, skipped: 1, todo: 0, elapsedMs: 25 });
  assert.equal(catalog.files.find(x => x.file.endsWith('ai-panel.test.tsx')).observed, null);
  assert.equal(catalog.files.find(x => x.file.endsWith('browser.test.ts')).excluded, 'browser-listener');
  assert.equal(catalog.report.observedFiles, 1);
  assert.equal(catalog.groups.find(x => x.environment === 'unit').observedCases, 3);
  assert.throws(() => buildCatalog(root, { items: [], projects: {}, migrations: new Map(), report: { success: true } }), /报告/);
});

test('迁移后的历史文件复核须有当前输入下完整分段的可信结果', () => {
  const index = migrationIndex({ version: 1, groups: [{ target: 'web/tests/merged.test.ts', environment: 'unit',
    sections: [{ from: 'web/tests/old.test.ts', section: 'old' }] }] });
  const issue = { kind: 'legacy', suite: 'web', file: 'web/tests/old.test.ts', state: 'open' };
  const run = { id: 'pass', at: '2026-11-15T00:00:00Z', kind: 'run', suite: 'web', context: { reliable: true, after: 'same' },
    suites: [{ file: 'web/tests/merged.test.ts', status: 'passed', executed: 2 }],
    observations: [{ file: 'web/tests/merged.test.ts', kind: 'case', name: 'old behavior', status: 'passed', ambiguous: false }] };
  assert.equal(migratedLegacyPass(issue, [run], index, 'same'), 'pass');
  assert.equal(issue.state, 'open');
  assert.equal(migratedLegacyPass(issue, [run], index, 'changed'), null);
  assert.equal(migratedLegacyPass({ ...issue, kind: 'case' }, [run], index, 'same'), null);
  for (const change of [
    { context: { reliable: false, after: 'same' } },
    { observations: [{ ...run.observations[0], status: 'skipped' }] },
    { observations: [{ ...run.observations[0], ambiguous: true }] },
    { observations: [{ ...run.observations[0], name: 'old-ish unrelated' }] },
    { suites: [{ ...run.suites[0], status: 'failed' }] },
  ]) assert.equal(migratedLegacyPass(issue, [run, { ...run, id: 'latest', at: '2026-11-15T00:00:01Z', ...change }], index, 'same'), null);
});
