import type { CaseStatus } from './gate.js';

interface AssessmentCase {
  id: string; label: string; testLayer: string; techniqueIds: readonly string[]; blockers: readonly string[];
}
export interface AssessmentRun {
  id: string; state: string; catalogRevision: string | null; specsMatch: boolean; finalVerified: boolean;
  referenceVersion: string | null; candidateVersion: string | null; createdAt: string | null; finishedAt: string | null;
  records: readonly { caseId: string; status: CaseStatus; reason: string | null; evidenceVerified: boolean }[];
}

/** An assessment is deliberately scoped to registered examples from one run, never the whole technique. */
export function assessTechnique(input: { techniqueId: string; catalogRevision: string; cases: readonly AssessmentCase[]; latest: AssessmentRun | null }) {
  const own = input.cases.filter(item => item.techniqueIds.includes(input.techniqueId));
  const required = own.filter(item => item.testLayer === 'ALGORITHM');
  const candidateCount = (layer: string) => {
    const items = own.filter(item => item.testLayer === layer);
    return { registered: items.length, blocked: items.filter(item => item.blockers.length > 0).length };
  };
  const latest = input.latest;
  const records = new Map((latest?.records ?? []).map(record => [record.caseId, record]));
  const results = required.map(item => {
    const record = records.get(item.id);
    return { id: item.id, label: item.label, blockers: item.blockers, status: record?.status ?? null,
      reason: record?.reason ?? null, evidenceVerified: record?.evidenceVerified ?? false };
  });
  const reasons: string[] = [];
  if (!required.length) reasons.push('此技法尚未登记可靠的实时双端样例。');
  else if (!latest) reasons.push('当前登记样例尚无关联运行。');
  else {
    if (latest.state !== 'COMPLETED') reasons.push('最新关联运行尚未完整结束。');
    if (latest.catalogRevision !== input.catalogRevision) reasons.push('最新关联运行的目录修订与当前目录不同。');
    if (!latest.specsMatch) reasons.push('最新关联运行未冻结全部当前样例，或样例定义已变化。');
    if (!latest.finalVerified) reasons.push('运行后的环境证明缺失或校验失败。');
    if (records.size !== (latest.records?.length ?? 0)) reasons.push('运行存在重复样例结果。');
    if (results.some(item => item.status === null)) reasons.push('最新关联运行未完成全部登记样例。');
    if (results.some(item => item.status !== null && !['MATCH', 'MISMATCH'].includes(item.status))) reasons.push('运行包含未完成或不可比较的样例。');
    if (results.some(item => item.status !== null && ['MATCH', 'MISMATCH'].includes(item.status) && !item.evidenceVerified)) reasons.push('可比较样例的原始证据缺失或校验失败。');
    if (required.some(item => item.blockers.length)) reasons.push('当前登记样例存在阻塞条件。');
  }
  const gate = !required.length ? 'NOT_REGISTERED' : reasons.length ? 'INCOMPLETE' : results.some(item => item.status === 'MISMATCH') ? 'FAIL' : 'PASS';
  const run = latest && { id: latest.id, state: latest.state, catalogRevision: latest.catalogRevision, specsMatch: latest.specsMatch,
    finalVerified: latest.finalVerified, referenceVersion: latest.referenceVersion, candidateVersion: latest.candidateVersion,
    createdAt: latest.createdAt, finishedAt: latest.finishedAt };
  return {
    techniqueId: input.techniqueId, catalogRevision: input.catalogRevision, criteria: 'registered-live-v1',
    comprehensive: { status: 'NOT_ASSESSED', reason: '尚未建立并完成覆盖该技法参数、边界和交互的完整达标标准；局部样例通过不代表技法整体达标。' },
    algorithm: { gate, planned: required.length, completed: results.filter(item => item.status !== null).length, run, cases: results, reasons },
    candidates: { web: candidateCount('WEB'), rust: candidateCount('RUST'), note: 'Web/Rust 文件按候选关联登记；计数不代表该技法已完成测试或达标。' },
  };
}
