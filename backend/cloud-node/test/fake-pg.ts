import type { PgDriver, PgParam, PgQuery, PgQueryResult } from "../src/repos/pg/driver.js";
import { loadSchema, requireTable, type Schema, type TableDef } from "./sql-schema.js";

/**
 * B8-13：假 PG —— 只实现 adapters 真实用到的那一小撮 SQL（无第三方依赖、不连库）。
 *
 * 目的不是"模拟 Postgres"，而是把 adapters 的**语句形状**钉在真实 DDL 上：
 *   · 表/列必须存在于 migrations 解析出的 schema（改名即报错）；
 *   · NOT NULL / UNIQUE（含复合唯一约束）按真实约束执行，冲突抛 { code: "23505" }，
 *     让 driver.isUniqueViolation → uniqueConflict(409) 这条链真的被走到；
 *   · 值按**参数原文本**存取（json / timestamptz 都当字符串），所以 JSON 列"写什么读什么"，
 *     任何二次 parse→stringify（1.0 变 1、键序重排）都会在契约测试里暴露。
 * 支撑的语句（parseStatement 是唯一入口，schema-columns.test.ts 复用）：
 *   SELECT <cols|count(*) AS n> FROM t [WHERE ...] [ORDER BY ...] [LIMIT n] [OFFSET n]
 *   INSERT INTO t (cols) VALUES (...) [ON CONFLICT (cols) DO NOTHING] [RETURNING cols]
 *   UPDATE t SET col = <$n | col + 1 | literal> , ... WHERE ... [RETURNING cols]
 *   DELETE FROM t [WHERE ...]
 */
export interface StatementBase {
  readonly table: string;
}

export type Condition = {
  readonly column: string;
  readonly op: "=" | "<>" | ">" | ">=" | "<" | "<=" | "IN";
  readonly rhs: readonly string[];
  readonly nullValue?: PgParam;
};

export type OrderKey = { readonly column: string; readonly direction: "ASC" | "DESC" };

export type Statement =
  | (StatementBase & {
      readonly kind: "select";
      readonly columns: readonly string[];
      readonly countAs: string | null;
      readonly where: readonly Condition[];
      readonly orderBy: readonly OrderKey[];
      readonly limit: string | null;
      readonly offset: string | null;
    })
  | (StatementBase & {
      readonly kind: "insert";
      readonly columns: readonly string[];
      readonly values: readonly string[];
      readonly conflictColumns: readonly string[];
      readonly returning: readonly string[];
    })
  | (StatementBase & {
      readonly kind: "update";
      readonly assignments: readonly { readonly column: string; readonly expr: string }[];
      readonly where: readonly Condition[];
      readonly returning: readonly string[];
    })
  | (StatementBase & { readonly kind: "delete"; readonly where: readonly Condition[] });

const SELECT = /^SELECT (.+?) FROM ([a-z_][a-z0-9_]*)(?: WHERE (.+?))?(?: ORDER BY (.+?))?(?: LIMIT (\$?\d+))?(?: OFFSET (\$?\d+))?$/i;
const INSERT = /^INSERT INTO ([a-z_][a-z0-9_]*)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)(?: ON CONFLICT \(([^)]+)\) DO NOTHING)?(?: RETURNING (.+))?$/i;
const UPDATE = /^UPDATE ([a-z_][a-z0-9_]*)\s+SET (.+?) WHERE (.+?)(?: RETURNING (.+))?$/i;
const DELETE = /^DELETE FROM ([a-z_][a-z0-9_]*)(?: WHERE (.+))?$/i;
const COUNT_COLUMN = /^count\(\*\)(?:\s+AS\s+([a-z_][a-z0-9_]*))?$/i;
const CONDITION = /^([a-z_][a-z0-9_]*)\s+(?:IN\s*\((.+)\)|(=|<>|>=|<=|>|<)\s*(.+))$/i;

function splitTop(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim() !== "") parts.push(current.trim());
  return parts;
}

function parseConditions(text: string | undefined): Condition[] {
  if (text === undefined || text.trim() === "") return [];
  return text.split(/\s+AND\s+/i).map((part) => {
    const fallback = /^COALESCE\(([a-z_][a-z0-9_]*),\s*0\)(\s+=.+)$/i.exec(part.trim());
    const match = CONDITION.exec(fallback ? (fallback[1] ?? "") + (fallback[2] ?? "") : part.trim());
    if (match === null) throw new Error("假 PG 不支持的 WHERE 条件：" + part);
    const column = match[1] ?? "";
    const inList = match[2];
    const op = match[3]?.toUpperCase() ?? "";
    const value = match[4];
    if (inList !== undefined) return { column, op: "IN" as const, rhs: splitTop(inList) };
    if (!["=", "<>", ">", ">=", "<", "<="].includes(op)) throw new Error("假 PG 不支持的运算符：" + op);
    return { column, op: op as Condition["op"], rhs: [value?.trim() ?? ""], ...(fallback ? { nullValue: 0 } : {}) };
  });
}

function parseOrderBy(text: string | undefined): OrderKey[] {
  if (text === undefined) return [];
  return text.split(",").map((part) => {
    const match = /^([a-z_][a-z0-9_]*)(?:\s+(ASC|DESC))?$/i.exec(part.trim());
    if (match === null) throw new Error("假 PG 不支持的 ORDER BY：" + part);
    const direction = (match[2] ?? "ASC").toUpperCase() === "DESC" ? "DESC" : "ASC";
    return { column: match[1] ?? "", direction };
  });
}

export function parseStatement(text: string): Statement {
  const normalized = text.replace(/\s+/g, " ").trim();
  const insert = INSERT.exec(normalized);
  if (insert !== null) {
    return {
      kind: "insert",
      table: insert[1] ?? "",
      columns: splitTop(insert[2] ?? ""),
      values: splitTop(insert[3] ?? ""),
      conflictColumns: insert[4] === undefined ? [] : splitTop(insert[4]),
      returning: insert[5] === undefined ? [] : splitTop(insert[5]),
    };
  }
  const update = UPDATE.exec(normalized);
  if (update !== null) {
    const assignments = splitTop(update[2] ?? "").map((part) => {
      const match = /^([a-z_][a-z0-9_]*)\s*=\s*(.+)$/i.exec(part);
      if (match === null) throw new Error("假 PG 不支持的 SET：" + part);
      return { column: match[1] ?? "", expr: match[2] ?? "" };
    });
    return {
      kind: "update",
      table: update[1] ?? "",
      assignments,
      where: parseConditions(update[3]),
      returning: update[4] === undefined ? [] : splitTop(update[4]),
    };
  }
  const remove = DELETE.exec(normalized);
  if (remove !== null) {
    return { kind: "delete", table: remove[1] ?? "", where: parseConditions(remove[2]) };
  }
  const select = SELECT.exec(normalized);
  if (select !== null) {
    const list = (select[1] ?? "").trim();
    const count = COUNT_COLUMN.exec(list);
    return {
      kind: "select",
      table: select[2] ?? "",
      columns: count ? [] : splitTop(list),
      countAs: count ? count[1] ?? "count" : null,
      where: parseConditions(select[3]),
      orderBy: parseOrderBy(select[4]),
      limit: select[5] ?? null,
      offset: select[6] ?? null,
    };
  }
  throw new Error("假 PG 不支持的语句：" + normalized);
}

/** 语句涉及的表与列（schema-columns.test.ts 用；RETURNING/SET/WHERE/ORDER BY 列都要对回 DDL）。 */
export function statementTargets(statement: Statement): { table: string; columns: readonly string[] } {
  switch (statement.kind) {
    case "select": {
      const columns = statement.countAs === null ? statement.columns : [];
      return {
        table: statement.table,
        columns: [
          ...columns,
          ...statement.where.map((condition) => condition.column),
          ...statement.orderBy.map((key) => key.column),
        ],
      };
    }
    case "insert":
      return { table: statement.table, columns: [...statement.columns, ...statement.conflictColumns, ...statement.returning] };
    case "update":
      return {
        table: statement.table,
        columns: [
          ...statement.assignments.map((assignment) => assignment.column),
          ...statement.where.map((condition) => condition.column),
          ...statement.returning,
        ],
      };
    case "delete":
      return { table: statement.table, columns: statement.where.map((condition) => condition.column) };
  }
}

/** 语句里用到的 $n 占位符（连续性由 schema-columns.test.ts 断言）。 */
export function placeholderIndexes(text: string): number[] {
  const found = new Set<number>();
  for (const match of text.matchAll(/\$(\d+)/g)) found.add(Number(match[1]));
  return [...found].sort((left, right) => left - right);
}

function sqlError(code: string, message: string): Error {
  const error = new Error(message) as Error & { code: string };
  error.code = code;
  return error;
}

type Row = Record<string, unknown>;

function columnTypeOf(table: TableDef, column: string): string {
  const def = table.columns.find((candidate) => candidate.name === column);
  return (def?.type ?? "").toLowerCase();
}

/**
 * 比较前先按列类型归一：timestamptz 按**时刻**比（"…00Z" 与 "…00.104Z" 的字典序是错的），
 * 整数按数值比，boolean 归一成 0/1，其余按文本。
 */
function normalizeForCompare(type: string, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (type.startsWith("timestamptz") || type.startsWith("timestamp") || type.startsWith("date")) {
    const parsed = Date.parse(String(value));
    return Number.isNaN(parsed) ? String(value) : parsed;
  }
  if (type.startsWith("integer") || type.startsWith("bigint") || type.startsWith("numeric")) return Number(value);
  if (type === "boolean") return value === true || value === "t" || value === "true" || value === 1 ? 1 : 0;
  return String(value);
}

function compareValues(left: unknown, right: unknown, type = ""): number {
  const normalizedLeft = normalizeForCompare(type, left);
  const normalizedRight = normalizeForCompare(type, right);
  if (normalizedLeft === null) return normalizedRight === null ? 0 : 1;
  if (normalizedRight === null) return -1;
  if (typeof normalizedLeft === "number" && typeof normalizedRight === "number") return normalizedLeft - normalizedRight;
  if (typeof normalizedLeft === "boolean" || typeof normalizedRight === "boolean") {
    return (normalizedLeft === true ? 1 : 0) - (normalizedRight === true ? 1 : 0);
  }
  const leftText = String(normalizedLeft);
  const rightText = String(normalizedRight);
  return leftText < rightText ? -1 : leftText > rightText ? 1 : 0;
}

function literalValue(expr: string, row: Row | null, values: readonly PgParam[]): unknown {
  const text = expr.trim();
  const param = /^\$(\d+)$/.exec(text);
  if (param !== null) {
    const index = Number(param[1]) - 1;
    if (index < 0 || index >= values.length) {
      throw sqlError("42P02", "参数 $" + (index + 1) + " 缺少绑定值（values 长度 " + values.length + "）");
    }
    return values[index] ?? null;
  }
  if (/^true$/i.test(text)) return true;
  if (/^false$/i.test(text)) return false;
  if (/^null$/i.test(text)) return null;
  const quoted = /^'([\s\S]*)'$/.exec(text);
  if (quoted !== null) return quoted[1] ?? "";
  if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  const arithmetic = /^([a-z_][a-z0-9_]*)\s*\+\s*(-?\d+)$/i.exec(text);
  if (arithmetic !== null) {
    const base = row?.[arithmetic[1] ?? ""];
    return Number(base) + Number(arithmetic[2]);
  }
  if (row !== null && /^[a-z_][a-z0-9_]*$/i.test(text)) return row[text] ?? null;
  throw new Error("假 PG 不支持的表达式：" + text);
}

function matches(row: Row, conditions: readonly Condition[], values: readonly PgParam[], table: TableDef): boolean {
  for (const condition of conditions) {
    const actual = row[condition.column] ?? condition.nullValue ?? null;
    if (condition.op === "IN") {
      const allowed = condition.rhs.map((expr) => literalValue(expr, row, values));
      if (!allowed.some((candidate) => candidate === actual)) return false;
      continue;
    }
    const expected = literalValue(condition.rhs[0] ?? "", row, values);
    if (expected === null || actual === null) {
      if (condition.op === "=") return false;
      if (condition.op === "<>") continue;
      return false;
    }
    const order = compareValues(actual, expected, columnTypeOf(table, condition.column));
    const ok =
      condition.op === "="
        ? order === 0
        : condition.op === "<>"
          ? order !== 0
          : condition.op === ">"
            ? order > 0
            : condition.op === ">="
              ? order >= 0
              : condition.op === "<"
                ? order < 0
                : order <= 0;
    if (!ok) return false;
  }
  return true;
}

function assertNotNull(table: TableDef, row: Row): void {
  for (const column of table.columns) {
    if (!column.notNull) continue;
    const value = row[column.name];
    if (value === null || value === undefined) {
      throw sqlError("23502", "列 " + table.name + "." + column.name + " 违反 NOT NULL 约束");
    }
  }
}

function assertUnique(table: TableDef, row: Row, existing: readonly Row[], ignored: readonly Row[] = []): void {
  const skip = new Set<Row>([row, ...ignored]);
  const constraints: UniqueConstraintLike[] = [
    ...table.uniques,
    ...(table.primaryKey.length === 0 ? [] : [{ name: table.name + "_pkey", columns: table.primaryKey }]),
  ];
  for (const constraint of constraints) {
    const values = constraint.columns.map((column) => row[column] ?? null);
    if (values.some((value) => value === null)) continue; // Postgres：NULL 不参与唯一
    const duplicated = existing.some((candidate) => {
      if (skip.has(candidate)) return false;
      return constraint.columns.every((column, index) => {
        const other = candidate[column] ?? null;
        return other !== null && other === values[index];
      });
    });
    if (duplicated) {
      throw sqlError("23505", "违反唯一约束 " + constraint.name + " （" + constraint.columns.join(", ") + "）");
    }
  }
}

interface UniqueConstraintLike {
  readonly name: string;
  readonly columns: readonly string[];
}

export interface FakePgQuery {
  readonly text: string;
  readonly values: readonly PgParam[];
  readonly statement: Statement;
}

export interface FakePg {
  readonly driver: PgDriver;
  readonly schema: Schema;
  /** 已执行语句（断言"这条路径真的走了 SQL"用）。 */
  readonly queries: readonly FakePgQuery[];
  /** 直接塞一行（构造前置状态；同样过 schema 校验，unique 冲突会抛）。 */
  seed(table: string, row: Row): void;
  rows(table: string): readonly Row[];
  reset(): void;
}

export interface FakePgOptions {
  readonly schema?: Schema;
}

export function createFakePg(options: FakePgOptions = {}): FakePg {
  const schema = options.schema ?? loadSchema();
  const tables = new Map<string, Row[]>();
  const queries: FakePgQuery[] = [];

  function tableRows(name: string): Row[] {
    const existing = tables.get(name);
    if (existing !== undefined) return existing;
    requireTable(schema, name);
    const created: Row[] = [];
    tables.set(name, created);
    return created;
  }

  function project(row: Row, columns: readonly string[]): Row {
    const projected: Row = {};
    for (const column of columns) projected[column] = row[column] ?? null;
    return projected;
  }

  function tableFor(name: string): TableDef {
    return requireTable(schema, name);
  }

  function assertColumns(table: TableDef, columns: readonly string[], context: string): void {
    for (const column of columns) {
      if (!table.columnNames.has(column)) {
        throw new Error("假 PG：表 " + table.name + " 没有列 " + column + "（" + context + "）");
      }
    }
  }

  const driver: PgDriver = Object.freeze({
    async query(request: PgQuery): Promise<PgQueryResult> {
      const statement = parseStatement(request.text);
      const values = request.values ?? [];
      queries.push({ text: request.text, values, statement });
      const table = tableFor(statement.table);
      const rows = tableRows(statement.table);

      if (statement.kind === "insert") {
        assertColumns(table, statement.columns, "INSERT");
        assertColumns(table, statement.returning, "RETURNING");
        if (statement.columns.length !== statement.values.length) {
          throw new Error("假 PG：INSERT 列数与值数不一致（" + statement.columns.length + " vs " + statement.values.length + "）");
        }
        const row: Row = {};
        statement.columns.forEach((column, index) => {
          row[column] = literalValue(statement.values[index] ?? "", null, values);
        });
        assertNotNull(table, row);
        if (statement.conflictColumns.length) {
          const columns = statement.conflictColumns;
          assertColumns(table, columns, "ON CONFLICT");
          const constraints = [table.primaryKey, ...table.uniques.map((unique) => unique.columns)];
          if (!constraints.some(unique => unique.length === columns.length && columns.every(column => unique.includes(column)))) {
            throw sqlError("42P10", "无对应唯一约束：" + columns.join(", "));
          }
          if (columns.every(column => row[column] != null) &&
              rows.some(prior => columns.every(column => prior[column] === row[column]))) {
            return { rows: [], rowCount: 0 };
          }
        }
        assertUnique(table, row, rows);
        rows.push(row);
        return { rows: statement.returning.length ? [project(row, statement.returning)] : [], rowCount: 1 };
      }

      if (statement.kind === "select") {
        if (statement.countAs === null) assertColumns(table, statement.columns, "SELECT");
        const matched = rows.filter((row) => matches(row, statement.where, values, table));
        if (statement.countAs !== null) {
          return { rows: [{ [statement.countAs]: matched.length }], rowCount: null };
        }
        const ordered = [...matched];
        if (statement.orderBy.length > 0) {
          ordered.sort((left, right) => {
            for (const key of statement.orderBy) {
              const order = compareValues(left[key.column] ?? null, right[key.column] ?? null, columnTypeOf(table, key.column));
              if (order !== 0) return key.direction === "DESC" ? -order : order;
            }
            return 0;
          });
        }
        const offset = statement.offset === null ? 0 : Number(literalValue(statement.offset, null, values));
        const end = statement.limit === null ? undefined : offset + Number(literalValue(statement.limit, null, values));
        const limited = ordered.slice(offset, end);
        return { rows: limited.map((row) => project(row, statement.columns)), rowCount: null };
      }

      if (statement.kind === "update") {
        assertColumns(table, statement.assignments.map((assignment) => assignment.column), "SET");
        assertColumns(table, statement.returning, "RETURNING");
        const matched = rows.filter((row) => matches(row, statement.where, values, table));
        for (const row of matched) {
          const next: Row = { ...row };
          for (const assignment of statement.assignments) {
            next[assignment.column] = literalValue(assignment.expr, row, values);
          }
          assertNotNull(table, next);
          assertUnique(table, next, rows, matched);
          Object.assign(row, next);
        }
        return { rows: matched.map((row) => project(row, statement.returning)), rowCount: matched.length };
      }

      const matched = rows.filter((row) => matches(row, statement.where, values, table));
      for (const row of matched) {
        const index = rows.indexOf(row);
        if (index >= 0) rows.splice(index, 1);
      }
      return { rows: [], rowCount: matched.length };
    },
  });

  return {
    driver,
    schema,
    queries,
    seed(table: string, row: Row): void {
      const def = tableFor(table);
      assertColumns(def, Object.keys(row), "seed");
      assertNotNull(def, row);
      assertUnique(def, row, tableRows(table));
      tableRows(table).push({ ...row });
    },
    rows(table: string): readonly Row[] {
      return tableRows(table);
    },
    reset(): void {
      tables.clear();
      queries.length = 0;
    },
  };
}
