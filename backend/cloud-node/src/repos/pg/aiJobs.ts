import { randomUUID } from "node:crypto";

import {
  type AsyncRepository,
  type PgDriver,
  type PgParam,
  affectedRows,
  epochMsParam,
  parseEpochMs,
  parseEpochMsOrNull,
  numberColumn,
  query,
  textColumn,
  textColumnOrNull,
} from "./driver.js";
import type { AiJobRecord, AiJobRepository } from "../../repositories/aiJobs.js";

/**
 * ai_jobs / ai_admissions 的 PG 适配器（B8-13）。
 * 列口径 = migrations/1700000000010_ai_jobs.sql:12-38（19 + 3 列）。
 * JSON 列 source_ids_json / summaries_json 与 saved_charts 的 JSON 列同口径：字符串写入、字符串读回。
 */
export type AsyncAiJobRepository = AsyncRepository<AiJobRepository>;

const AI_JOB_COLUMNS =
  "id, created_at, user_id, status, source_ids_json, summaries_json, question, template, parent_id, parent_question, " +
  "parent_output, provider_label, model, prompt_version, output, error_code, started_at, finished_at, version";

export const PG_SQL_AI_JOBS = {
  insert:
    "INSERT INTO ai_jobs (id, created_at, user_id, status, source_ids_json, summaries_json, question, template, parent_id, parent_question, " +
    "parent_output, provider_label, model, prompt_version, output, error_code, started_at, finished_at, version) " +
    "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19) " +
    "RETURNING " + AI_JOB_COLUMNS,
  selectById: "SELECT " + AI_JOB_COLUMNS + " FROM ai_jobs WHERE id = $1",
  update:
    "UPDATE ai_jobs SET created_at = $2, user_id = $3, status = $4, source_ids_json = $5, summaries_json = $6, " +
    "question = $7, template = $8, parent_id = $9, parent_question = $10, parent_output = $11, provider_label = $12, " +
    "model = $13, prompt_version = $14, output = $15, error_code = $16, started_at = $17, finished_at = $18, " +
    "version = $19 WHERE id = $1 RETURNING " + AI_JOB_COLUMNS,
  remove: "DELETE FROM ai_jobs WHERE id = $1",
  listByUser:
    "SELECT " + AI_JOB_COLUMNS + " FROM ai_jobs WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 100",
  countUnfinished: "SELECT count(*) AS n FROM ai_jobs WHERE user_id = $1 AND status IN ($2, $3)",
  listAll: "SELECT " + AI_JOB_COLUMNS + " FROM ai_jobs ORDER BY created_at ASC, id ASC",
  insertAdmission: "INSERT INTO ai_admissions (id, created_at, user_id) VALUES ($1, $2, $3) RETURNING id",
  countRecentAdmissions: "SELECT count(*) AS n FROM ai_admissions WHERE user_id = $1 AND created_at > $2",
  cleanAdmissions: "DELETE FROM ai_admissions WHERE created_at <= $1",
} as const;

function toRecord(raw: Record<string, unknown>): AiJobRecord {
  return {
    id: textColumn(raw.id, "ai_jobs.id"),
    userId: textColumn(raw.user_id, "ai_jobs.user_id"),
    sourceIdsJson: textColumn(raw.source_ids_json, "ai_jobs.source_ids_json"),
    summariesJson: textColumn(raw.summaries_json, "ai_jobs.summaries_json"),
    question: textColumn(raw.question, "ai_jobs.question"),
    template: textColumn(raw.template, "ai_jobs.template"),
    providerLabel: textColumn(raw.provider_label, "ai_jobs.provider_label"),
    model: textColumn(raw.model, "ai_jobs.model"),
    promptVersion: textColumn(raw.prompt_version, "ai_jobs.prompt_version"),
    parentId: textColumnOrNull(raw.parent_id, "ai_jobs.parent_id") ?? undefined,
    parentQuestion: textColumnOrNull(raw.parent_question, "ai_jobs.parent_question") ?? undefined,
    parentOutput: textColumnOrNull(raw.parent_output, "ai_jobs.parent_output") ?? undefined,
    createdAt: parseEpochMs(raw.created_at, "ai_jobs.created_at"),
    status: textColumn(raw.status, "ai_jobs.status") as AiJobRecord["status"],
    output: textColumnOrNull(raw.output, "ai_jobs.output"),
    errorCode: textColumnOrNull(raw.error_code, "ai_jobs.error_code"),
    startedAt: parseEpochMsOrNull(raw.started_at, "ai_jobs.started_at"),
    finishedAt: parseEpochMsOrNull(raw.finished_at, "ai_jobs.finished_at"),
    version: numberColumn(raw.version, "ai_jobs.version"),
  };
}

function insertValues(record: AiJobRecord): readonly PgParam[] {
  return [
    record.id,
    epochMsParam(record.createdAt),
    record.userId,
    record.status,
    record.sourceIdsJson,
    record.summariesJson,
    record.question,
    record.template,
    record.parentId ?? null,
    record.parentQuestion ?? null,
    record.parentOutput ?? null,
    record.providerLabel,
    record.model,
    record.promptVersion,
    record.output ?? null,
    record.errorCode ?? null,
    record.startedAt === null || record.startedAt === undefined ? null : epochMsParam(record.startedAt),
    record.finishedAt === null || record.finishedAt === undefined ? null : epochMsParam(record.finishedAt),
    record.version,
  ];
}

/** UPDATE 的 $1..$19 与 INSERT 完全同序（$1 = id），所以复用同一组值。 */
function updateValues(record: AiJobRecord): readonly PgParam[] {
  return insertValues(record);
}

export function createPgAiJobRepository(driver: PgDriver): AsyncAiJobRepository {
  async function rows(sql: string, values: readonly PgParam[] = []): Promise<AiJobRecord[]> {
    const result = await driver.query(query(sql, values));
    return result.rows.map(toRecord);
  }

  async function count(sql: string, values: readonly PgParam[]): Promise<number> {
    const result = await driver.query(query(sql, values));
    const raw = result.rows[0];
    if (raw === undefined) return 0;
    return numberColumn(raw.n, "count");
  }

  return Object.freeze({
    async insert(record: AiJobRecord): Promise<void> {
      await driver.query(query(PG_SQL_AI_JOBS.insert, insertValues(record)));
    },
    async get(id: string): Promise<AiJobRecord | undefined> {
      const found = await rows(PG_SQL_AI_JOBS.selectById, [id]);
      return found[0];
    },
    async save(record: AiJobRecord): Promise<void> {
      const result = await driver.query(query(PG_SQL_AI_JOBS.update, updateValues(record)));
      if (affectedRows(result) === 0) await driver.query(query(PG_SQL_AI_JOBS.insert, insertValues(record)));
    },
    async remove(id: string): Promise<void> {
      await driver.query(query(PG_SQL_AI_JOBS.remove, [id]));
    },
    async listByUser(userId: string): Promise<AiJobRecord[]> {
      return rows(PG_SQL_AI_JOBS.listByUser, [userId]);
    },
    countUnfinished(userId: string): Promise<number> {
      return count(PG_SQL_AI_JOBS.countUnfinished, [userId, "QUEUED", "RUNNING"]);
    },
    async recordAdmission(userId: string, at: number): Promise<void> {
      await driver.query(query(PG_SQL_AI_JOBS.insertAdmission, [randomUUID(), epochMsParam(at), userId]));
    },
    countRecentAdmissions(userId: string, since: number): Promise<number> {
      return count(PG_SQL_AI_JOBS.countRecentAdmissions, [userId, epochMsParam(since)]);
    },
    async cleanAdmissions(before: number): Promise<void> {
      await driver.query(query(PG_SQL_AI_JOBS.cleanAdmissions, [epochMsParam(before)]));
    },
    async all(): Promise<AiJobRecord[]> {
      return rows(PG_SQL_AI_JOBS.listAll);
    },
  });
}
