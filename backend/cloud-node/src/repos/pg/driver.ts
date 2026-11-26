import { apiErrors } from "../../errors.js";
import { formatInstantLikeJava } from "../../lib/instant.js";

/**
 * B8-13：PostgreSQL 适配器的**最小驱动契约**（不引入 pg 依赖）。
 *
 * 真实实现由 node-pg 的 Pool/Client 适配而来：
 *   driver = { query: ({ text, values, types }) => pool.query({ text, values: [...values], types }) }
 * 本文件只依赖结构，所以 package.json 不需要加 pg；测试用 test/fake-pg.ts 的假库实现同一接口。
 *
 * 三个硬约束（design §4.3）：
 *   1. 只用参数化 SQL（`$n` + values），禁止把值拼进 text；
 *   2. JSON 列（settings_json/params_json/result_json/source_ids_json/summaries_json）写时传**字符串**，
 *      读时按**字符串**返回，绝不二次 parse→stringify（否则 1.0 尾零、键序会丢）；
 *   3. timestamptz/timestamp/json/jsonb 一律按文本返回（query 级 types 收口，不改全局 pg 类型），
 *      写时统一用 Java Instant.toString 口径（src/lib/instant.ts），所以读出文本可直接解析回 Date。
 */

/** 允许出现在 values 里的标量（驱动的 bind 参数只接受这些）。 */
export type PgParam = string | number | boolean | null;

export interface PgTypesConfig {
  /** 与 node-pg 的 CustomTypesConfig 同形：按列 OID 决定解析器。 */
  getTypeParser(oid: number, format?: "text" | "binary"): (value: string) => unknown;
}

export interface PgQuery {
  readonly text: string;
  readonly values?: readonly PgParam[];
  readonly types?: PgTypesConfig;
}

export interface PgQueryResult {
  readonly rows: readonly Record<string, unknown>[];
  /** UPDATE/DELETE 的影响行数；SELECT 可为 null（与 pg 一致）。 */
  readonly rowCount?: number | null;
}

export interface PgDriver {
  query(query: PgQuery): Promise<PgQueryResult>;
}

/** A transaction is bound to one connection until commit or rollback. */
export interface PgTransactionalDriver extends PgDriver {
  withTransaction<T>(work: (transaction: PgDriver) => Promise<T>): Promise<T>;
}

/**
 * 异步端口映射：内存实现是同步的（单线程 Map），PG 适配器必然是 Promise。
 * 用同一组同步端口的**形状**生成异步版本，保证方法名/参数/返回类型一一对应，
 * 不会出现"PG 适配器自己另起一套 API"。运行期接线（B8-14）需要把调用方改成 await，
 * 本轮只交付适配器 + 契约测试，不改 src/app.ts 默认装配。
 */
export type AsyncRepository<T> = {
  readonly [K in keyof T]: T[K] extends (...args: infer Args) => infer Result
    ? (...args: Args) => Promise<Awaited<Result>>
    : T[K];
};

/** json(114) / jsonb(3802) / timestamptz(1184) / timestamp(1114) / date(1082) */
export const TEXT_COLUMN_OIDS: readonly number[] = [114, 3802, 1184, 1114, 1082];

/**
 * query 级解析器：这些 OID 一律返回**原始文本**。
 * 其余 OID 也返回文本 —— 适配器对每一列都显式 coerce（见下面的 column 帮助函数），
 * 所以不同驱动/不同 pg 版本的默认解析行为（Date、JSON.parse、int8→string）不会泄漏进端口。
 */
export const TEXT_TYPE_PARSERS: PgTypesConfig = Object.freeze({
  getTypeParser(_oid: number, _format?: "text" | "binary"): (value: string) => unknown {
    return (value: string): unknown => value;
  },
});

/** 所有语句都带 types，避免驱动默认解析。 */
export function query(text: string, values: readonly PgParam[] = []): PgQuery {
  return { text, values, types: TEXT_TYPE_PARSERS };
}

/** Date → Java Instant.toString 口径文本（2038 前无小数秒时形如 2026-10-23T02:30:00Z）。 */
export function instantParam(value: Date): string {
  return formatInstantLikeJava(value);
}

export function instantParamOrNull(value: Date | null | undefined): string | null {
  return value === null || value === undefined ? null : formatInstantLikeJava(value);
}

/** epoch 毫秒 → timestamptz 文本（saved_charts.calculated_at / updated_at，ai_jobs.created_at）。 */
export function epochMsParam(value: number): string {
  return formatInstantLikeJava(new Date(value));
}

export function parseInstant(value: unknown, column: string): Date {
  if (value instanceof Date) return value;
  if (typeof value === "string" && value !== "") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  throw new Error(`[cloud-node] 列 ${column} 不是合法的 timestamptz 文本：${String(value)}`);
}

export function parseInstantOrNull(value: unknown, column: string): Date | null {
  return value === null || value === undefined ? null : parseInstant(value, column);
}

export function parseEpochMs(value: unknown, column: string): number {
  return parseInstant(value, column).getTime();
}

export function parseEpochMsOrNull(value: unknown, column: string): number | null {
  const parsed = parseInstantOrNull(value, column);
  return parsed === null ? null : parsed.getTime();
}

export function textColumn(value: unknown, column: string): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  throw new Error(`[cloud-node] 列 ${column} 不是文本：${String(value)}`);
}

export function textColumnOrNull(value: unknown, column: string): string | null {
  return value === null || value === undefined ? null : textColumn(value, column);
}

export function numberColumn(value: unknown, column: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  throw new Error(`[cloud-node] 列 ${column} 不是数值：${String(value)}`);
}

export function booleanColumn(value: unknown, column: string): boolean {
  if (typeof value === "boolean") return value;
  if (value === "t" || value === "true" || value === "1" || value === 1) return true;
  if (value === "f" || value === "false" || value === "0" || value === 0) return false;
  throw new Error(`[cloud-node] 列 ${column} 不是布尔：${String(value)}`);
}

/** UPDATE/DELETE 的 rowCount：pg 可能回 null（例如 RETURNING 结果被裁剪），这里只认 number。 */
export function affectedRows(result: PgQueryResult): number {
  if (typeof result.rowCount === "number") return result.rowCount;
  return result.rows.length;
}

/** 唯一约束冲突（23505）→ 409 CONFLICT（ErrorAdvice.java:44-47 DataIntegrityViolationException 口径）。 */
export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { readonly code?: unknown }).code === "23505";
}

export function uniqueConflict(error: unknown): never {
  if (isUniqueViolation(error)) throw apiErrors.conflict();
  throw error;
}
