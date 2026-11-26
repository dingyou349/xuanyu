// AiJob / AiAdmission 的内存仓储（B8-4）。列语义对齐 Entities.java 的 AiJob 与
// migrations/1700000000000_baseline.sql 的 ai_jobs / ai_admissions；
// JSON 列（sourceIdsJson / summariesJson）保存 encode 后的原文文本，输出时原样解析回来。
import { randomUUID } from "node:crypto";

export type AiJobStatus = "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";

export interface AiJobRecord {
  readonly id: string;
  readonly userId: string;
  readonly sourceIdsJson: string;
  readonly summariesJson: string;
  readonly question: string;
  readonly template: string;
  readonly providerLabel: string;
  readonly model: string;
  readonly promptVersion: string;
  readonly parentId?: string;
  readonly parentQuestion?: string;
  readonly parentOutput?: string;
  readonly createdAt: number;
  status: AiJobStatus;
  output?: string | null;
  errorCode?: string | null;
  startedAt?: number | null;
  finishedAt?: number | null;
  version: number;
}

export interface AiJobRepository {
  insert(record: AiJobRecord): void;
  get(id: string): AiJobRecord | undefined;
  save(record: AiJobRecord): void;
  remove(id: string): void;
  /** AiService.list：where userId order by createdAt desc, id desc（max 100） */
  listByUser(userId: string): AiJobRecord[];
  /** AiService.submit：count where userId and status in (QUEUED, RUNNING) */
  countUnfinished(userId: string): number;
  /** AiAdmission：insert 一行（提交成功即计数） */
  recordAdmission(userId: string, at: number): void;
  /** AiAdmission：count where userId and createdAt > since */
  countRecentAdmissions(userId: string, since: number): number;
  /** cleanAdmissions：删除 createdAt <= before 的全部行 */
  cleanAdmissions(before: number): void;
  all(): AiJobRecord[];
}

export function newAiJobId(): string {
  return randomUUID();
}

export function createMemoryAiJobRepository(): AiJobRepository {
  const jobs = new Map<string, AiJobRecord>();
  let admissions: { userId: string; createdAt: number }[] = [];

  const sortedForUser = (userId: string): AiJobRecord[] =>
    Array.from(jobs.values())
      .filter((job) => job.userId === userId)
      .sort((left, right) => {
        if (left.createdAt !== right.createdAt) return right.createdAt - left.createdAt;
        return right.id < left.id ? -1 : right.id > left.id ? 1 : 0;
      });

  return {
    insert(record: AiJobRecord): void {
      jobs.set(record.id, record);
    },
    get(id: string): AiJobRecord | undefined {
      return jobs.get(id);
    },
    save(record: AiJobRecord): void {
      jobs.set(record.id, record);
    },
    remove(id: string): void {
      jobs.delete(id);
    },
    listByUser(userId: string): AiJobRecord[] {
      return sortedForUser(userId).slice(0, 100);
    },
    countUnfinished(userId: string): number {
      return Array.from(jobs.values())
        .filter((job) => job.userId === userId && (job.status === "QUEUED" || job.status === "RUNNING"))
        .length;
    },
    recordAdmission(userId: string, at: number): void {
      admissions.push({ userId, createdAt: at });
    },
    countRecentAdmissions(userId: string, since: number): number {
      return admissions.filter((row) => row.userId === userId && row.createdAt > since).length;
    },
    cleanAdmissions(before: number): void {
      admissions = admissions.filter((row) => row.createdAt > before);
    },
    all(): AiJobRecord[] {
      return Array.from(jobs.values());
    },
  };
}
