import type { ChatMessage } from '../aiModelService';
import { caseKey, isSameCase, type CaseSource } from './caseConversation';
import { createAiWorkspaceId } from './aiWorkspaceStore';
import { answerEvidenceMarkdown, type TurnEvidenceEntry } from './turnEvidence';
import { normalizeMarkdown } from './reportMarkdownNormalize';

export interface CaseReportVersion {
  id: string;
  markdown: string;
  draft: boolean;
  createdAt: number;
  messageId: string;
}
export interface CaseReport {
  id: string;
  source: CaseSource;
  title: string;
  conversationId: string;
  versions: CaseReportVersion[];
}

const reportPrefix = (owner: string, source: CaseSource) => `xuanyu.ai.case-report.v1:${encodeURIComponent(owner)}:${source.kind}:${caseKey(source)}:`;
const reportKey = (owner: string, source: CaseSource, id: string) => reportPrefix(owner, source) + id;

function readReport(key: string, source: CaseSource): CaseReport | undefined {
  const text = localStorage.getItem(key);
  if (!text) return undefined;
  const value: CaseReport = JSON.parse(text);
  if (!value || !isSameCase(value.source, source) || !key.endsWith(`:${value.id}`) ||
      typeof value.id !== 'string' || typeof value.title !== 'string' || typeof value.conversationId !== 'string' ||
      !Array.isArray(value.versions) || !value.versions.length || !value.versions.every(version =>
        version && typeof version.id === 'string' && typeof version.markdown === 'string' && typeof version.draft === 'boolean' &&
        typeof version.messageId === 'string' && Number.isFinite(version.createdAt))) throw Error('本机报告记录损坏。');
  return value;
}

export function listCaseReports(owner: string, source: CaseSource): { reports: CaseReport[]; unreadable: boolean } {
  const reports: CaseReport[] = [];
  let unreadable = false;
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(reportPrefix(owner, source))) continue;
      try {
        const report = readReport(key, source);
        if (report) reports.push(report);
      } catch { unreadable = true; }
    }
  } catch { unreadable = true; }
  return { reports: reports.sort((a, b) => b.versions.at(-1)!.createdAt - a.versions.at(-1)!.createdAt), unreadable };
}

function writeReport(owner: string, source: CaseSource, id: string, check: () => boolean,
  apply: (saved?: CaseReport) => CaseReport): Promise<CaseReport> {
  const key = reportKey(owner, source, id);
  const write = () => {
    if (!check()) throw Error('账号或案例已变化，请重新打开报告。');
    const previous = readReport(key, source);
    const next = apply(previous);
    if (previous !== next) localStorage.setItem(key, JSON.stringify(next));
    return next;
  };
  return navigator.locks?.request ? navigator.locks.request(key, write) : Promise.resolve().then(write);
}

export function saveAnswerReport(owner: string, source: CaseSource, title: string, conversationId: string,
  rootMessageId: string, answer: ChatMessage, check: () => boolean) {
  return writeReport(owner, source, rootMessageId, check, previous => {
    if (previous?.versions.some(version => version.messageId === answer.id)) return previous;
    const version: CaseReportVersion = {
      id: createAiWorkspaceId('report-version'), markdown: answer.content,
      draft: Boolean(answer.partial), messageId: answer.id, createdAt: Date.now(),
    };
    return { ...(previous ?? { id: rootMessageId, source, title: title.slice(0, 120), conversationId }),
      versions: [...(previous?.versions ?? []), version] };
  });
}

export function reviseCaseReport(owner: string, report: CaseReport, base: CaseReportVersion,
  markdown: string, draft: boolean, check: () => boolean) {
  return writeReport(owner, report.source, report.id, check, saved => {
    if (!saved) throw Error('报告已不可用。');
    if (saved.versions.at(-1)?.id !== base.id) throw Error('报告已有新版本，请重新打开最新版本后保存。');
    if (!markdown.trim()) throw Error('请填写报告正文。');
    if (base.markdown === markdown && base.draft === draft) return saved;
    return { ...saved, versions: [...saved.versions, { ...base, id: createAiWorkspaceId('report-version'),
      markdown, draft, createdAt: Date.now() }] };
  });
}

function reportMarkdown(version: CaseReportVersion, evidence: TurnEvidenceEntry[]): string {
  return normalizeMarkdown(answerEvidenceMarkdown(version.markdown, evidence));
}

export function reportExportText(version: CaseReportVersion, evidence: TurnEvidenceEntry[]): string {
  const entries: TurnEvidenceEntry[] = [];
  const markdown = reportMarkdown(version, evidence).replace(/\[依据 (\d+)\]\(#wence-evidence-([0-9a-f-]+)\)/g, (_, index: string, id: string) => {
    const source = evidence.find(item => item.id === id);
    if (source) entries[Number(index) - 1] = source;
    return `[依据 ${index}]`;
  });
  const references = entries.map((entry, index) => `[依据 ${index + 1}] ${entry.label}\n${entry.text}`).join('\n\n');
  return [version.draft ? '未完成 · 案例报告草稿' : '', markdown, references ? `回答依据\n\n${references}` : ''].filter(Boolean).join('\n\n');
}
