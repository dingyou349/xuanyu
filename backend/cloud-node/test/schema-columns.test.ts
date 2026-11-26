import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  PG_SQL_AI_JOBS,
  PG_SQL_CHARTS,
  PG_SQL_ORDERS,
  PG_SQL_SESSIONS,
  PG_SQL_USERS,
} from "../src/repos/pg/index.js";
import { parseStatement, placeholderIndexes, statementTargets, type Statement } from "./fake-pg.js";
import { loadSchema, requireTable, type Schema } from "./sql-schema.js";

/**
 * B8-13 迁移列名自检（不连库）：
 *   · 适配器里的每条 SQL 都要被 fake-pg 的唯一入口解析（解析失败 = 语句形状没被契约测试覆盖）；
 *   · 语句点到表/列必须真实存在于 migrations/**.sql 解析出的 DDL（改名/漏列立刻红）；
 *   · 每张表的 INSERT 必须覆盖该表的**全部**列（新增列没进适配器立刻红）；
 *   · $n 占位符从 1 连续（否则参数错位在假库里也会"看起来能跑"）；
 *   · SQL 字面量只允许出现在 PG_SQL_* 常量里（防实现与自检两套 SQL）。
 */

const SOURCE_DIR = fileURLToPath(new URL("../src/repos/pg/", import.meta.url));

const schema: Schema = loadSchema();

const GROUPS: readonly { readonly name: string; readonly sql: Record<string, string> }[] = [
  { name: "PG_SQL_USERS", sql: PG_SQL_USERS },
  { name: "PG_SQL_SESSIONS", sql: PG_SQL_SESSIONS },
  { name: "PG_SQL_ORDERS", sql: PG_SQL_ORDERS },
  { name: "PG_SQL_CHARTS", sql: PG_SQL_CHARTS },
  { name: "PG_SQL_AI_JOBS", sql: PG_SQL_AI_JOBS },
];

const ENTRIES: readonly { readonly group: string; readonly key: string; readonly text: string }[] = GROUPS.flatMap(
  (group) => Object.entries(group.sql).map(([key, text]) => ({ group: group.name, key, text: String(text) })),
);

function parsed(): readonly { readonly entry: (typeof ENTRIES)[number]; readonly statement: Statement }[] {
  return ENTRIES.map((entry) => ({ entry, statement: parseStatement(entry.text) }));
}

describe("B8-13 迁移列名自检", () => {
  it("五个端口组都有 SQL 且没有重复语句", () => {
    expect(GROUPS).toHaveLength(5);
    for (const group of GROUPS) expect(Object.keys(group.sql).length).toBeGreaterThan(0);
    const seen = new Set<string>();
    for (const entry of ENTRIES) {
      const normalized = entry.text.replace(/\s+/g, " ").trim();
      expect(seen.has(normalized), "重复语句：" + entry.group + "." + entry.key).toBe(false);
      seen.add(normalized);
    }
  });

  it("每条 SQL 都能被唯一入口解析", () => {
    for (const { entry, statement } of parsed()) {
      expect(statement.table, entry.group + "." + entry.key).toMatch(/^[a-z_][a-z0-9_]*$/);
    }
  });

  it("语句引用的表都存在", () => {
    for (const { entry, statement } of parsed()) {
      expect(() => requireTable(schema, statement.table), entry.group + "." + entry.key).not.toThrow();
    }
  });

  it("语句引用的列都在 DDL 里", () => {
    for (const { entry, statement } of parsed()) {
      const table = requireTable(schema, statement.table);
      const { columns } = statementTargets(statement);
      for (const column of columns) {
        expect(
          table.columnNames,
          entry.group + "." + entry.key + " 引用了不存在的列 " + table.name + "." + column,
        ).toContain(column);
      }
      if (statement.kind === "select" && statement.countAs === null) {
        expect(statement.columns.length, entry.group + "." + entry.key).toBeGreaterThan(0);
      }
    }
  });

  it("$n 占位符从 1 连续", () => {
    for (const entry of ENTRIES) {
      const indexes = placeholderIndexes(entry.text);
      const expected = indexes.map((_, position) => position + 1);
      expect(indexes, entry.group + "." + entry.key + " 占位符不连续：" + indexes.join(",")).toEqual(expected);
    }
  });

  it("每张表的 INSERT 覆盖 DDL 的全部列", () => {
    const inserts = new Map<string, Set<string>>();
    for (const { statement } of parsed()) {
      if (statement.kind !== "insert") continue;
      inserts.set(statement.table, new Set(statement.columns));
    }
    const tables = [...schema.tables.values()];
    expect(tables.length).toBeGreaterThan(0);
    for (const table of tables) {
      const covered = inserts.get(table.name);
      expect(covered, "迁移表 " + table.name + " 在适配器里没有 INSERT").toBeDefined();
      expect([...(covered ?? [])].sort(), table.name + " 的 INSERT 列集与 DDL 不一致").toEqual([...table.columnNames].sort());
    }
  });

  it("每张迁移表都有主键 id", () => {
    for (const table of schema.tables.values()) {
      expect(table.primaryKey, table.name).toEqual(["id"]);
    }
  });

  it("SQL 字面量只出现在 PG_SQL_* 常量里", () => {
    const allowed = new Set(ENTRIES.map((entry) => entry.text.replace(/\s+/g, " ").trim()));
    const quote = String.fromCharCode(96);
    const literalPattern = new RegExp(quote + "([^" + quote + "]*)" + quote, "g");
    const offenders: string[] = [];
    for (const file of readdirSync(SOURCE_DIR).filter((name) => name.endsWith(".ts"))) {
      // 注释里的示例 SQL 不算违规（先剥块注释，注释内的反引号不会被当成字面量）
      const source = readFileSync(SOURCE_DIR + file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      for (const match of source.matchAll(literalPattern)) {
        const literal = (match[1] ?? "").replace(/\s+/g, " ").trim();
        if (!/\b(SELECT|INSERT INTO|UPDATE|DELETE FROM)\b/.test(literal)) continue;
        if (!allowed.has(literal)) offenders.push(file + " :: " + literal.slice(0, 120));
      }
    }
    expect(offenders, offenders.join(" | ")).toEqual([]);
  });
});
