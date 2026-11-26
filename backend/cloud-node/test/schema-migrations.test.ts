import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { configFromEnv } from "./helpers.js";

/**
 * 门禁：Postgres 迁移必须与已维护的 schema 基线逐列一致（缺列/多列/类型/可空/唯一/索引全查）。
 *
 * 独立性（关键）：本文件不复用 scripts/audit/schema-parity.mjs 的解析器。
 *   · 期望集 = 调 "node scripts/audit/schema-parity.mjs --emit-expected" 读取入库基线
 *   · 实际集 = 本文件自己的行式 SQL 解析（migrations 每列一行，约定见 migrations/README.md）
 * 两侧 SQL 解析独立实现；基线最初从退役服务的实体提取，后续需随有意的 schema 变更评审更新。
 *
 * 迁移命名与可逆性也在本文件守：<13 位时间戳>_<描述>.sql，且 Down 段 DROP 的表集合必须等于
 * Up 段 CREATE 的表集合——否则回滚会漏表。
 */

const config = configFromEnv();
const REPO_ROOT = config.repoRoot;
const MIGRATIONS_DIR = join(REPO_ROOT, "backend", "cloud-node", "migrations");
const PARITY_SCRIPT = join(REPO_ROOT, "scripts", "audit", "schema-parity.mjs");

interface ExpectedColumn {
  readonly type: string;
  readonly nullable: boolean;
  readonly primaryKey: boolean;
  readonly unique: boolean;
  readonly evidence: string;
}

interface ExpectedIndex {
  readonly name: string | null;
  readonly columns: readonly string[];
}

interface ExpectedUnique {
  readonly name: string | null;
  readonly columns: readonly string[];
}

interface ExpectedTable {
  readonly source: string;
  readonly javaClass: string;
  readonly columns: Record<string, ExpectedColumn>;
  readonly uniques: readonly ExpectedUnique[];
  readonly indexes: readonly ExpectedIndex[];
}

interface ExpectedModel {
  readonly tables: Record<string, ExpectedTable>;
  readonly sources: readonly string[];
}

interface ActualColumn {
  readonly type: string;
  readonly nullable: boolean;
  readonly primaryKey: boolean;
}

interface ActualTable {
  readonly file: string;
  readonly columns: Map<string, ActualColumn>;
  readonly uniques: string[][];
  readonly indexes: { readonly name: string; readonly columns: string[] }[];
}

interface MigrationSection {
  readonly file: string;
  readonly up: string;
  readonly down: string;
}

function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

function splitSections(file: string): MigrationSection {
  const raw = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
  const up = /^-- Up Migration\s*$/m.exec(raw);
  const down = /^-- Down Migration\s*$/m.exec(raw);
  if (up === null || down === null) throw new Error(file + " 缺少 Up/Down 分段标记");
  if (down.index < up.index) throw new Error(file + " 的 Down 段在 Up 段之前");
  return {
    file,
    up: raw.slice(up.index + up[0].length, down.index),
    down: raw.slice(down.index + down[0].length),
  };
}

function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, "");
}

function splitTopLevel(body: string): string[] {
  const items: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of body) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      items.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim() !== "") items.push(current);
  return items.map((item) => item.trim()).filter((item) => item.length > 0);
}

function splitList(list: string): string[] {
  return list
    .split(",")
    .map((item) => item.trim().replace(/^"|"$/g, ""))
    .filter((item) => item.length > 0);
}

/** 只做本仓库用到的类型归一化；刻意不"猜"，未知写法原样返回让对拍报错。 */
function normalizeType(raw: string): string {
  const type = raw.toLowerCase().replace(/\s+/g, " ").trim();
  if (type === "character varying" || type === "varchar") return "varchar(255)";
  if (/^character varying \(\d+\)$/.test(type)) return type.replace("character varying ", "varchar");
  if (/^varchar \(\d+\)$/.test(type)) return type.replace("varchar ", "varchar");
  if (/^timestamp \(\d+\) with time zone$/.test(type)) {
    return type.replace("timestamp ", "timestamptz").replace(" with time zone", "");
  }
  if (/^timestamp \(\d+\) without time zone$/.test(type)) {
    return type.replace(" without time zone", "");
  }
  if (type === "int" || type === "int4" || type === "integer") return "integer";
  if (type === "int8" || type === "bigint") return "bigint";
  if (type === "bool" || type === "boolean") return "boolean";
  return type;
}

function parseCreateTable(
  statement: string,
): { name: string; columns: Map<string, ActualColumn>; uniques: string[][] } | null {
  const head = /^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([a-z_][\w]*)"?\s*\(/i.exec(statement);
  if (head === null) return null;
  const name = head[1];
  if (name === undefined) return null;
  const open = statement.indexOf("(", head[0].length - 1);
  let depth = 0;
  let close = -1;
  for (let index = open; index < statement.length; index += 1) {
    const char = statement[index];
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        close = index;
        break;
      }
    }
  }
  if (close === -1) throw new Error("CREATE TABLE " + name + " 括号不平衡");

  const columns = new Map<string, ActualColumn>();
  const uniques: string[][] = [];
  for (const item of splitTopLevel(statement.slice(open + 1, close))) {
    const normalized = item.replace(/\s+/g, " ").trim();
    const colsMatch = /\(([^)]*)\)/.exec(normalized);
    if (/^(CONSTRAINT|PRIMARY\s+KEY|UNIQUE|CHECK|FOREIGN\s+KEY)\b/i.test(normalized)) {
      const cols = colsMatch === null ? [] : splitList(colsMatch[1] ?? "");
      if (/UNIQUE/i.test(normalized) && cols.length > 0) uniques.push(cols);
      if (/^PRIMARY\s+KEY/i.test(normalized)) {
        for (const col of cols) {
          const existing = columns.get(col);
          if (existing !== undefined) columns.set(col, { ...existing, primaryKey: true, nullable: false });
        }
      }
      continue;
    }
    const tokens = normalized.split(" ");
    const columnName = tokens[0];
    if (columnName === undefined) continue;
    const stops = /^(not|null|default|unique|primary|references|check)$/i;
    let index = 1;
    const typeTokens: string[] = [];
    for (; index < tokens.length; index += 1) {
      const token = tokens[index] ?? "";
      if (stops.test(token)) break;
      typeTokens.push(token);
    }
    const rest = tokens.slice(index).join(" ");
    const primaryKey = /primary\s+key/i.test(rest);
    columns.set(columnName, {
      type: normalizeType(typeTokens.join(" ")),
      nullable: primaryKey ? false : !/not\s+null/i.test(rest),
      primaryKey,
    });
    if (/\bunique\b/i.test(rest)) uniques.push([columnName]);
  }
  return { name, columns, uniques };
}

function parseCreateIndex(statement: string): { table: string; name: string; columns: string[] } | null {
  const match =
    /^CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([a-z_][\w]*)"?\s+ON\s+"?([a-z_][\w]*)"?\s*(?:USING\s+\w+\s*)?\(([^)]*)\)/i.exec(
      statement,
    );
  if (match === null) return null;
  const name = match[1];
  const table = match[2];
  const list = match[3];
  if (name === undefined || table === undefined || list === undefined) return null;
  return {
    name,
    table,
    columns: splitList(list).map((column) => column.replace(/\s+(asc|desc)$/i, "")),
  };
}

function statementsOf(up: string): string[] {
  return stripComments(up)
    .split(";")
    .map((piece) => piece.trim())
    .filter((piece) => piece.length > 0);
}

function createdTables(up: string): string[] {
  const names: string[] = [];
  for (const statement of statementsOf(up)) {
    const parsed = parseCreateTable(statement);
    if (parsed !== null) names.push(parsed.name);
  }
  return names;
}

function droppedTables(down: string): string[] {
  const names: string[] = [];
  const pattern = /DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?"?([a-z_][\w]*)"?/gi;
  let match: RegExpExecArray | null = pattern.exec(down);
  while (match !== null) {
    const name = match[1];
    if (name !== undefined) names.push(name);
    match = pattern.exec(down);
  }
  return names;
}

function actualTables(): Map<string, ActualTable> {
  const tables = new Map<string, ActualTable>();
  for (const section of migrationFiles().map((file) => splitSections(file))) {
    for (const statement of statementsOf(section.up)) {
      const table = parseCreateTable(statement);
      if (table !== null) {
        if (tables.has(table.name)) throw new Error("重复 CREATE TABLE: " + table.name + "（" + section.file + "）");
        tables.set(table.name, { file: section.file, columns: table.columns, uniques: table.uniques, indexes: [] });
        continue;
      }
      const index = parseCreateIndex(statement);
      if (index !== null) {
        const owner = tables.get(index.table);
        if (owner === undefined) throw new Error("索引 " + index.name + " 指向未创建的表 " + index.table);
        owner.indexes.push({ name: index.name, columns: index.columns });
      }
    }
  }
  return tables;
}

function expectedModel(): ExpectedModel {
  const output = execFileSync(process.execPath, [PARITY_SCRIPT, "--emit-expected"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(output) as ExpectedModel;
}

function sortedNames(names: readonly string[]): string[] {
  return [...names].sort();
}

function uniqueKey(columns: readonly string[]): string {
  return columns.join(",");
}

function diffSets(expected: readonly string[], actual: readonly string[]): { missing: string[]; extra: string[] } {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  return {
    missing: expected.filter((name) => !actualSet.has(name)),
    extra: actual.filter((name) => !expectedSet.has(name)),
  };
}

describe("migrations 文件约定", () => {
  const files = migrationFiles();

  it("至少两个迁移，命名是 13 位时间戳且含 Up/Down 两段", () => {
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const file of files) {
      expect(file, file + " 命名").toMatch(/^1\d{12}_[a-z0-9_]+\.sql$/);
      const section = splitSections(file);
      expect(section.up.trim().length).toBeGreaterThan(0);
      expect(section.down.trim().length).toBeGreaterThan(0);
    }
  });

  it("Down 段 DROP 的表集合等于 Up 段 CREATE 的表集合（回滚不漏表）", () => {
    for (const file of files) {
      const section = splitSections(file);
      expect(sortedNames(droppedTables(section.down)), file + " 的 Down 段").toEqual(
        sortedNames(createdTables(section.up)),
      );
    }
  });

  it("Up 段不出现 DROP/ALTER 之类的半途破坏语句", () => {
    for (const file of files) {
      for (const statement of statementsOf(splitSections(file).up)) {
        expect(statement, file + " 的 Up 段").not.toMatch(/^(DROP|ALTER)\b/i);
      }
    }
  });
});

describe("迁移与 schema 基线逐列对拍", () => {
  const expected = expectedModel();
  const actual = actualTables();

  it("基线与迁移均包含 9 张表", () => {
    expect(sortedNames(Object.keys(expected.tables))).toEqual([
      "accounts",
      "ai_admissions",
      "ai_jobs",
      "audits",
      "entitlements",
      "products",
      "purchase_orders",
      "saved_charts",
      "sessions",
    ]);
    expect(expected.sources).toEqual(["backend/cloud-node/migrations/schema-baseline.json"]);
    expect(actual.size).toBe(Object.keys(expected.tables).length);
  });

  it("表集合双向一致（缺表/多表都失败）", () => {
    const { missing, extra } = diffSets(Object.keys(expected.tables), [...actual.keys()]);
    expect({ missing, extra }).toEqual({ missing: [], extra: [] });
  });

  it("每张表的列集合双向一致（缺列/多列都失败）", () => {
    const problems: string[] = [];
    for (const [name, table] of Object.entries(expected.tables)) {
      const actualTable = actual.get(name);
      if (actualTable === undefined) {
        problems.push("缺表 " + name + "（期望来自 " + table.source + "）");
        continue;
      }
      const { missing, extra } = diffSets(Object.keys(table.columns), [...actualTable.columns.keys()]);
      if (missing.length > 0) problems.push(name + " 缺列: " + missing.join(", "));
      if (extra.length > 0) problems.push(name + " 多列: " + extra.join(", "));
    }
    expect(problems).toEqual([]);
  });

  it("列类型与可空性逐列一致", () => {
    const problems: string[] = [];
    for (const [name, table] of Object.entries(expected.tables)) {
      const actualTable = actual.get(name);
      if (actualTable === undefined) continue;
      for (const [column, definition] of Object.entries(table.columns)) {
        const migrated = actualTable.columns.get(column);
        if (migrated === undefined) continue;
        if (definition.type !== migrated.type) {
          problems.push(
            name + "." + column + " 类型: Java " + definition.type + "（" + definition.evidence + "） vs SQL " + migrated.type,
          );
        }
        if (definition.nullable !== migrated.nullable) {
          problems.push(
            name + "." + column + " 可空: Java " + (definition.nullable ? "NULL" : "NOT NULL") + " vs SQL " + (migrated.nullable ? "NULL" : "NOT NULL"),
          );
        }
        if (definition.primaryKey !== migrated.primaryKey) {
          problems.push(
            name + "." + column + " 主键: Java " + String(definition.primaryKey) + " vs SQL " + String(migrated.primaryKey),
          );
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("唯一约束集合双向一致（多一个也会让 Spring 写失败）", () => {
    const problems: string[] = [];
    for (const [name, table] of Object.entries(expected.tables)) {
      const actualTable = actual.get(name);
      if (actualTable === undefined) continue;
      const expectedKeys = sortedNames(table.uniques.map((unique) => uniqueKey(unique.columns)));
      const actualKeys = sortedNames(actualTable.uniques.map((columns) => uniqueKey(columns)));
      const { missing, extra } = diffSets(expectedKeys, actualKeys);
      if (missing.length > 0) problems.push(name + " 缺唯一约束: " + missing.join(" | "));
      if (extra.length > 0) problems.push(name + " 多唯一约束: " + extra.join(" | "));
    }
    expect(problems).toEqual([]);
  });

  it("实体自带的 @Index 在迁移里都存在（列序敏感）", () => {
    const problems: string[] = [];
    for (const [name, table] of Object.entries(expected.tables)) {
      const actualTable = actual.get(name);
      if (actualTable === undefined) continue;
      const actualKeys = new Set(actualTable.indexes.map((index) => uniqueKey(index.columns)));
      for (const index of table.indexes) {
        if (!actualKeys.has(uniqueKey(index.columns))) {
          problems.push(name + " 缺索引 " + String(index.name) + " (" + uniqueKey(index.columns) + ")");
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("契约要点：json 而非 jsonb、timestamptz(6)、金额 integer、@Version bigint NOT NULL", () => {
    for (const column of ["settings_json", "params_json", "result_json"]) {
      expect(actual.get("saved_charts")?.columns.get(column)?.type, "saved_charts." + column).toBe("json");
    }
    for (const table of actual.values()) {
      for (const [column, definition] of table.columns) {
        expect(definition.type, table.file + " " + column + " 不得使用 jsonb").not.toBe("jsonb");
      }
    }
    expect(actual.get("products")?.columns.get("amount_fen")?.type).toBe("integer");
    expect(actual.get("purchase_orders")?.columns.get("amount_fen")?.type).toBe("integer");
    expect(actual.get("products")?.columns.get("amount_fen")?.nullable).toBe(false);
    expect(actual.get("purchase_orders")?.columns.get("version")?.type).toBe("bigint");
    expect(actual.get("purchase_orders")?.columns.get("version")?.nullable).toBe(false);
    expect(actual.get("ai_jobs")?.columns.get("version")?.type).toBe("bigint");
    expect(actual.get("ai_jobs")?.columns.get("version")?.nullable).toBe(false);
    expect(actual.get("saved_charts")?.columns.get("created_at")?.type).toBe("timestamptz(6)");
    expect(actual.get("saved_charts")?.columns.get("created_at")?.nullable).toBe(true);
    expect(actual.get("accounts")?.columns.get("email")?.nullable).toBe(false);
    expect(actual.get("accounts")?.columns.get("id")?.primaryKey).toBe(true);
  });
});

describe("scripts/audit/schema-parity.mjs 门禁", () => {
  it("--json 退出码 0 且报告 ok=true / errors=0", () => {
    const output = execFileSync(process.execPath, [PARITY_SCRIPT, "--json"], {
      cwd: REPO_ROOT,
      encoding: "utf8",
    });
    const report = JSON.parse(output) as {
      ok: boolean;
      summary: { errors: number; warnings: number; expected: { tables: number; columns: number } };
    };
    expect(report.ok).toBe(true);
    expect(report.summary.errors).toBe(0);
    expect(report.summary.expected.tables).toBe(9);
    expect(report.summary.expected.columns).toBe(87);
  });
});
