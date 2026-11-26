import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReviewEvent, hookCycle, parseCommand, runScope, selectRecheckFiles } from '../test-maintenance/cli.mjs';
import { migrationIndex } from '../test-maintenance/migrations.mjs';

test('明确运行范围并阻止意外全量或更新快照参数', () => {
  assert.throws(() => parseCommand(['run', '--suite', 'web']));
  assert.throws(() => parseCommand(['run', '--suite', 'web', '--full', '--', 'web/tests/a.test.ts']));
  assert.throws(() => parseCommand(['run', '--suite', 'web', '--', 'web/tests/a.test.ts', '--update']));
  assert.deepEqual(parseCommand(['run', '--suite', 'web', '--workers', '2', '--', 'web/tests/a.test.ts']).files, ['web/tests/a.test.ts']);
  assert.equal(parseCommand(['run', '--suite', 'cloud', '--full']).full, true);
  assert.equal(parseCommand(['run', '--suite', 'all', '--full', '--serial']).serial, true);
  assert.throws(() => parseCommand(['run', '--suite', 'web', '--full', '--serial']));
  const fileRun = ['run', '--suite', 'web', '--', 'web/tests/a.test.ts'];
  assert.deepEqual(parseCommand(['--', ...fileRun]), parseCommand(fileRun));
});

test('可只读查看最近或指定运行进度，不接受路径穿越', () => {
  assert.deepEqual(parseCommand(['progress', '--json']), { command: 'progress', json: true });
  assert.equal(parseCommand(['progress', '--run', 'run-123']).run, 'run-123');
  assert.throws(() => parseCommand(['progress', '--run', '../outside']));
});

test('归因必须提供类别、问题标识和依据，复跑数量必须受限', () => {
  assert.throws(() => parseCommand(['review', '--id', 'abcd', '--category', 'retired']));
  assert.throws(() => parseCommand(['recheck', '--limit', '0']));
  assert.throws(() => parseCommand(['recheck', '--limit', '9999']));
  assert.equal(parseCommand(['review', '--id', 'abcd', '--category', 'outdated', '--evidence', '需求单 12']).category, 'outdated');
});

test('历史文件核对只能引用当前输入上的可信复跑，不能用不明或已变化的结果', () => {
  const issue = { id: 'a'.repeat(24), kind: 'legacy', candidatePassRun: 'pass1' };
  const events = [{ id: 'pass1', kind: 'run', context: { reliable: true, after: 'hash1' } }];
  const opt = { category: 'verified', evidence: '原失败行为仍由现有测试覆盖' };
  const review = buildReviewEvent(issue, opt, events, 'hash1');
  assert.equal(review.passRun, 'pass1');
  assert.throws(() => buildReviewEvent(issue, opt, events, 'changed'), /复跑|指纹/);
  assert.throws(() => buildReviewEvent({ ...issue, candidatePassRun: null }, opt, events, 'hash1'), /复跑/);
});

test('命令不支持隐式数据库启用或未登记的选项', () => {
  assert.throws(() => parseCommand(['changed', '--run-pg']));
  assert.throws(() => parseCommand(['install-hook', '--force']));
  assert.equal(parseCommand(['scan', '--staged']).staged, true);
});

test('目录支持按领域与实际报告盘点，拒绝缺值和执行参数', () => {
  assert.deepEqual(parseCommand(['catalog', '--domain', 'ai', '--report', 'result.json', '--json']),
    { command: 'catalog', domain: 'ai', report: 'result.json', json: true });
  assert.throws(() => parseCommand(['catalog', '--report']));
  assert.throws(() => parseCommand(['catalog', '--full']));
});

test('历史文件与用例按文件最近观察时间轮转，避免反复运行同一个失败文件', () => {
  const issues = [
    { state: 'open', kind: 'suite', suite: 'web', file: 'web/tests/a.test.ts', lastSeen: '2026-11-13T00:00:00Z' },
    { state: 'open', kind: 'case', suite: 'web', file: 'web/tests/a.test.ts', lastSeen: '2026-11-13T00:00:00Z', lastObservedAt: '2026-11-14T00:00:00Z' },
    { state: 'open', kind: 'suite', suite: 'web', file: 'web/tests/b.test.ts', lastSeen: '2026-11-13T00:00:00Z' },
    { state: 'open', kind: 'suite', suite: 'web', file: 'web/tests/unsafe.browser.test.ts', lastSeen: '2026-11-12T00:00:00Z' },
    { state: 'open', kind: 'gate', suite: 'web', file: '(测试执行器)', lastSeen: '2026-11-12T00:00:00Z' },
  ];
  const allowed = new Set(['web/tests/a.test.ts', 'web/tests/b.test.ts']);
  const result = selectRecheckFiles(issues, allowed, {});
  assert.deepEqual(result.map((x) => x.file), ['web/tests/b.test.ts', 'web/tests/a.test.ts']);
  assert.deepEqual(selectRecheckFiles(issues, allowed, { limit: 1 }).map((x) => x.file), ['web/tests/b.test.ts']);
});

test('旧失败文件迁入新套件后仍能进入复跑队列，并按目标去重', () => {
  const migrations = migrationIndex({ version: 1, groups: [{ target: 'web/tests/merged.test.ts', environment: 'unit', sections: [
    { from: 'web/tests/a.test.ts', section: 'a' }, { from: 'web/tests/b.test.ts', section: 'b' },
  ] }] });
  const issues = ['a', 'b'].map(name => ({ state: 'open', kind: 'case', suite: 'web', file: `web/tests/${name}.test.ts` }));
  assert.deepEqual(selectRecheckFiles(issues, new Set(['web/tests/merged.test.ts']), { migrations }),
    [{ suite: 'web', file: 'web/tests/merged.test.ts' }]);
  assert.deepEqual(issues.map(x => x.file), ['web/tests/a.test.ts', 'web/tests/b.test.ts']);
  const next = { state: 'open', kind: 'case', suite: 'web', file: 'web/tests/next.test.ts', lastSeen: '2026-11-14T00:00:00Z' };
  assert.equal(selectRecheckFiles([...issues, next], new Set(['web/tests/merged.test.ts', next.file]), { migrations,
    observedFiles: new Map([['web\0web/tests/merged.test.ts', '2026-11-15T00:00:00Z']]), limit: 1 })[0].file, next.file);
});

test('日常提交只读取暂存改动并检查暂存共享层', () => {
  const calls = [];
  const status = hookCycle({}, {
    gitChanges: (_root, opt) => {
      calls.push(['read-changes', opt]);
      return [{ path: 'web/src/pages/Home.tsx', status: 'M' }];
    },
    checkSharing: () => { calls.push(['check-sharing']); return 0; },
    recheckHistory: () => assert.fail('日常提交不能复跑历史问题'),
  });
  assert.equal(status, 0);
  assert.deepEqual(calls, [
    ['read-changes', { staged: true }],
    ['check-sharing'],
  ]);
});

test('提交钩子报告共享层检查失败，并返回该状态', () => {
  const status = hookCycle({ history: true }, {
    gitChanges: () => [],
    checkSharing: () => 1,
    recheckHistory: () => assert.fail('共享层检查失败时不复跑历史问题'),
  });
  assert.equal(status, 1);
});

test('显式选择历史复跑时才执行，并返回复跑状态', () => {
  const options = parseCommand(['hook', '--history']);
  const status = hookCycle(options, {
    gitChanges: () => [],
    checkSharing: () => 0,
    recheckHistory: () => 3,
  });
  assert.equal(status, 3);
});

test('串行模式发现失败仍执行全量范围，汇总保留失败', async () => {
  const calls = [];
  const result = await runScope('unused', { suite: 'all', full: true, serial: true }, {
    vitest: (_root, _store, opt) => { calls.push(opt.suite); return { status: opt.suite === 'web' ? 1 : 0 }; },
    gate: (_root, _store, gate) => { calls.push(gate); return { status: 0 }; },
  });
  assert.equal(result, 1);
  assert.deepEqual(calls, ['web', 'web-types', 'cloud', 'cloud-types-all', 'tools-node', 'tools-python', 'rust']);
});

test('全量先启动 Rust，同时完成其余门禁并等待 Rust 的结果', async () => {
  const calls = [];
  let finishRust;
  const result = runScope('unused', { suite: 'all', full: true }, {
    startRust: () => {
      calls.push('rust');
      return new Promise(resolve => { finishRust = resolve; });
    },
    vitest: (_root, _store, opt) => { calls.push(opt.suite); return { status: 0 }; },
    gate: (_root, _store, gate) => { calls.push(gate); return { status: 0 }; },
  });
  assert.deepEqual(calls, ['rust', 'web', 'web-types', 'cloud', 'cloud-types-all', 'tools-node', 'tools-python']);
  finishRust({ status: 1 });
  assert.equal(await result, 1);
});
