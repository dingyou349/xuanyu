import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * B8-13 的 DDL 解析器：唯一真值 = backend/cloud-node/migrations/*.sql。
 * 假 PG（test/fake-pg.ts）用它在内存里建表；schema-columns.test.ts 用它把
 * adapters 的每一条 SQL 标识符对回真实列名。两条测试路径共用同一份解析，避免"两套 schema"。
 */
export interface ColumnDef {
  readonly name: string;
  readonly type: string;
  readonly notNull: boolean;
  readonly primaryKey: boolean;
  readonly unique: boolean;
}

export interface UniqueConstraint {
  readonly name: string;
  readonly columns: readonly string[];
}

export interface TableDef {
  readonly name: string;
  readonly columns: readonly ColumnDef[];
  readonly columnNames: ReadonlySet<string>;
  readonly primaryKey: readonly string[];
  readonly uniques: readonly UniqueConstraint[];
}

export interface Schema {
  readonly tables: ReadonlyMap<string, TableDef>;
  readonly files: readonly string[];
}

const HERE = dirname(fileURLToPath(import.meta.url));
/** backend/cloud-node/migrations（本文件在 backend/cloud-node/test/） */
export const MIGRATIONS_DIR = resolve(HERE, "..", "migrations");

export function migrationFiles(dir: string = MIGRATIONS_DIR): string[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort();
}

const CREATE_TABLE = /CREATE TABLE\s+([a-z_][a-z0-9_]*)\s*\(([\s\S]*?)\n\);/gi;
const TABLE_CONSTRAINT = /^CONSTRAINT\s+([a-z_][a-z0-9_]*)\s+UNIQUE\s*\(([^)]*)\)$/i;
const COLUMN_LINE = /^([a-z_][a-z0-9_]*)\s+(.+)$/;

export function parseCreateTables(sql: string): TableDef[] {
  const tables: TableDef[] = [];
  CREATE_TABLE.lastIndex = 0;
  for (const match of sql.matchAll(CREATE_TABLE)) {
    const name = match[1];
    const body = match[2];
    if (name === undefined || body === undefined) continue;
    const columns: ColumnDef[] = [];
    const uniques: UniqueConstraint[] = [];
    for (const rawLine of body.split("\n")) {
      const line = rawLine.trim().replace(/,$/, "");
      if (line === "" || line.startsWith("--")) continue;
      const constraint = TABLE_CONSTRAINT.exec(line);
      if (constraint !== null) {
        const columnsText = constraint[2];
        if (columnsText !== undefined) {
          uniques.push({
            name: constraint[1] ?? "",
            columns: columnsText.split(",").map((part) => part.trim()),
          });
        }
        continue;
      }
      const column = COLUMN_LINE.exec(line);
      if (column === null) continue;
      const columnName = column[1];
      const rest = column[2];
      if (columnName === undefined || rest === undefined) continue;
      const type = rest.split(/\s+/)[0] ?? "";
      const primaryKey = /\bPRIMARY KEY\b/i.test(rest);
      const unique = /\bUNIQUE\b/i.test(rest);
      columns.push({ name: columnName, type, notNull: /\bNOT NULL\b/i.test(rest), primaryKey, unique });
      if (unique) uniques.push({ name: name + "_" + columnName + "_key", columns: [columnName] });
    }
    const primaryKey = columns.filter((column) => column.primaryKey).map((column) => column.name);
    tables.push({
      name,
      columns,
      columnNames: new Set(columns.map((column) => column.name)),
      primaryKey,
      uniques,
    });
  }
  return tables;
}

export function loadSchema(dir: string = MIGRATIONS_DIR): Schema {
  const files = migrationFiles(dir);
  const tables = new Map<string, TableDef>();
  for (const file of files) {
    for (const table of parseCreateTables(readFileSync(join(dir, file), "utf8"))) {
      if (tables.has(table.name)) throw new Error("表 " + table.name + " 在迁移里被重复创建：" + file);
      tables.set(table.name, table);
    }
  }
  return { tables, files };
}

export function requireTable(schema: Schema, name: string): TableDef {
  const table = schema.tables.get(name);
  if (table === undefined) throw new Error("迁移里没有表 " + name);
  return table;
}
