const states = new Set(['passed', 'failed', 'blocked', 'invalid', 'timeout', 'not_run']);
const countKeys = ['collected', 'passed', 'failed', 'skipped', 'todo', 'cancelled'];

function verifiedResult(gate, result, profile, selected) {
  if (!result || !states.has(result.status)) return { id: gate.id, status: 'invalid', reason: '缺少或无法识别门禁结果', counts: null, process: null };
  const row = { ...result };
  if (row.status !== 'passed') return row;
  const process = row.process;
  if (!process || process.exitCode !== 0 || process.signal || process.timedOut || process.finished !== true) {
    return { ...row, status: 'invalid', reason: '进程未成功完整结束' };
  }
  if (gate.kind === 'check') {
    if (row.counts !== null) return { ...row, status: 'invalid', reason: '检查门不能伪造测试计数' };
    return row;
  }
  const c = row.counts;
  if (!c || countKeys.some(key => !Number.isSafeInteger(c[key]) || c[key] < 0) ||
      c.collected !== c.passed + c.failed + c.skipped + c.todo + c.cancelled ||
      c.collected === 0 || c.passed === 0 || c.failed || c.cancelled) {
    return { ...row, status: 'invalid', reason: '测试计数为空、全跳过或与结果不一致' };
  }
  if (profile === 'full' && (c.skipped || c.todo) && !row.acceptedSkippedCases) {
    return { ...row, status: 'blocked', reason: '必需用例有跳过或待办，覆盖不完整' };
  }
  if (profile === 'full' && !selected && gate.requiredCoverage !== undefined) {
    const valid = item => item && typeof item.sourceKind === 'string' && item.sourceKind &&
      typeof item.suite === 'string' && item.suite && typeof item.id === 'string' && item.id;
    const requirements = gate.requiredCoverage;
    if (!Array.isArray(requirements) || !requirements.length || requirements.some(item => !valid(item))) {
      return { ...row, status: 'invalid', reason: '最终入口覆盖登记无效' };
    }
    const key = item => `${item.sourceKind}\0${item.suite}\0${item.id}`;
    const requiredKeys = requirements.map(key);
    if (new Set(requiredKeys).size !== requiredKeys.length) return { ...row, status: 'invalid', reason: '最终入口覆盖登记重复' };
    const observed = new Set((Array.isArray(row.coverage) ? row.coverage : [])
      .filter(item => valid(item) && item.status === 'passed').map(key));
    const missingCoverage = requirements.filter(item => !observed.has(key(item)));
    if (missingCoverage.length) return { ...row, status: 'blocked', reason: '尚未完成登记的最终入口覆盖', missingCoverage };
  }
  return row;
}

export function summarizeProfile({ profile, gates, results, selected = null }) {
  if (!['base', 'full'].includes(profile) || !Array.isArray(gates) || !Array.isArray(results) ||
      (selected !== null && (!Array.isArray(selected) || !selected.length))) throw new Error('验证范围无效');
  const ids = new Set(), byId = new Map();
  for (const gate of gates) {
    if (!gate || typeof gate.id !== 'string' || ids.has(gate.id)) throw new Error('门禁 ID 无效或重复');
    ids.add(gate.id);
  }
  if (selected && selected.some(id => !ids.has(id))) throw new Error('选择了未知门禁');
  for (const result of results) {
    if (!result || !ids.has(result.id) || byId.has(result.id)) throw new Error('门禁结果未知或重复');
    byId.set(result.id, result);
  }
  const rows = gates.map(gate => {
    const inScope = selected ? selected.includes(gate.id) : gate.profiles?.includes(profile);
    if (!inScope) return { id: gate.id, status: 'not_run', reason: '不在本次范围', counts: null, process: null };
    return verifiedResult(gate, byId.get(gate.id), profile, selected);
  });
  const required = rows.filter(row => selected ? selected.includes(row.id) : gates.find(g => g.id === row.id).profiles?.includes(profile));
  const ok = required.length > 0 && required.every(row => row.status === 'passed');
  return { version: 1, profile, scope: selected ? 'scoped' : 'profile', status: ok ? 'passed' : 'incomplete',
    exitCode: ok ? 0 : 1, gates: rows };
}
