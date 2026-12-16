/**
 * 中国玄学史 (XuanShi) SQLite-WASM 原生数据库引擎
 */

import { FALLBACK_CORE } from "./xuanshiCoreLoader";
import { resolveAssetUrl } from "../utils/assetPath";

export type SqlValue = string | number | null | Uint8Array | undefined;

interface SqlExecBlock {
  columns: string[];
  values: SqlValue[][];
}

interface SqlStatementLike {
  run: (params?: SqlValue[]) => void;
  free: () => void;
}

interface SqlDatabaseLike {
  exec: (sql: string, params?: SqlValue[]) => SqlExecBlock[];
  run?: (sql: string) => void;
  prepare?: (sql: string) => SqlStatementLike;
}

interface SqlJsStaticLike {
  Database: new () => Required<SqlDatabaseLike>;
}

interface SqlJsHost {
  initSqlJs?: (config?: { locateFile?: (file: string) => string }) => Promise<SqlJsStaticLike>;
}

export interface SqlQueryResult<T = Record<string, unknown>> {
  columns: string[];
  values: SqlValue[][];
  rows: T[];
  executionTimeMs: number;
}

export interface WasmSqliteEngineState {
  isInitialized: boolean;
  isReady: boolean;
  activeDatabases: string[];
  lastQueryTimeMs: number;
  totalQueriesExecuted: number;
}

let sqlInstance: SqlJsStaticLike | null = null;
let publicDbInstance: SqlDatabaseLike | null = null;
let editorialDbInstance: SqlDatabaseLike | null = null;
let isInitializing = false;
let initPromise: Promise<boolean> | null = null;
let totalQueriesCount = 0;
let lastExecTime = 0;

function createVirtualSqliteDb(kind: "public" | "editorial"): SqlDatabaseLike {
  return {
    exec: (sql: string, params: SqlValue[] = []): SqlExecBlock[] => {
      const lower = sql.toLowerCase();
      if (kind === "public") {
        if (lower.includes("xuanxue_event")) {
          let rows = [...FALLBACK_CORE.featured_events];
          if (lower.includes("where event_id = ?") && params[0]) {
            rows = rows.filter((r) => r.event_id === params[0]);
          }
          const cols = ["event_id", "tradition", "history", "title", "dynasty", "techniques", "evidence", "original_text"];
          const values: SqlValue[][] = rows.map((r) => [
            r.event_id,
            r.tradition,
            r.history ?? null,
            r.title,
            r.dynasty ?? null,
            r.techniques ?? null,
            r.evidence ?? null,
            r.original_text ?? null,
          ]);
          return [{ columns: cols, values }];
        }
      } else {
        if (lower.includes("figure")) {
          let rows = [...FALLBACK_CORE.top_figures];
          if (lower.includes("where slug = ?") && params[0]) {
            rows = rows.filter((r) => r.slug === params[0]);
          }
          const cols = ["id", "slug", "name", "dynasty", "birth_year", "death_year", "one_liner", "biography_md"];
          const values: SqlValue[][] = rows.map((r) => [
            r.id,
            r.slug,
            r.name,
            r.dynasty ?? null,
            r.birth_year ?? null,
            r.death_year ?? null,
            r.one_liner ?? null,
            r.biography_md ?? null,
          ]);
          return [{ columns: cols, values }];
        }
      }
      throw new Error("本地离线史料库暂不支持该查询，请改用标准史料检索。");
    },
  };
}

/**
 * 初始化 SQL.js WebAssembly 运行时
 */
export async function initSqliteWasm(): Promise<boolean> {
  if (publicDbInstance && editorialDbInstance) return true;
  if (isInitializing && initPromise) return initPromise;

  isInitializing = true;
  initPromise = (async () => {
    try {
      const winHost = typeof window !== "undefined" ? (window as unknown as SqlJsHost) : null;
      const globalHost = globalThis as unknown as SqlJsHost;
      if (winHost && typeof winHost.initSqlJs === "function") {
        sqlInstance = await winHost.initSqlJs({
          locateFile: (file: string) => resolveAssetUrl(`astrodata/vendor/${file}`),
        });
      } else if (typeof globalHost.initSqlJs === "function") {
        sqlInstance = await globalHost.initSqlJs();
      }

      if (sqlInstance) {
        const pubDb = new sqlInstance.Database();
        const edDb = new sqlInstance.Database();
        publicDbInstance = pubDb;
        editorialDbInstance = edDb;
        setupVirtualTables(pubDb, edDb);
      } else {
        publicDbInstance = createVirtualSqliteDb("public");
        editorialDbInstance = createVirtualSqliteDb("editorial");
      }
      return true;
    } catch (err) {
      console.warn("[SqliteWasm] WebAssembly SQLite 初始化降级至本地模拟引擎:", err);
      publicDbInstance = createVirtualSqliteDb("public");
      editorialDbInstance = createVirtualSqliteDb("editorial");
      return true;
    } finally {
      isInitializing = false;
    }
  })();

  return initPromise;
}

/**
 * 在 SQLite 内存库中建立与 Python db.py 相同 schema 的表结构并填充基础数据
 */
function setupVirtualTables(publicDb: Required<SqlDatabaseLike>, editorialDb: Required<SqlDatabaseLike>) {
  try {
    publicDb.run(`
      CREATE TABLE IF NOT EXISTS xuanxue_event (
        event_id TEXT PRIMARY KEY,
        tradition TEXT,
        history TEXT,
        volume_no TEXT,
        citation TEXT,
        title TEXT,
        period TEXT,
        region TEXT,
        dynasty TEXT,
        operators TEXT,
        targets TEXT,
        techniques TEXT,
        evidence TEXT,
        original_text TEXT,
        modern_text TEXT
      );
      CREATE TABLE IF NOT EXISTS celestial_event (
        event_id TEXT PRIMARY KEY,
        history TEXT,
        date_phrase TEXT,
        year TEXT,
        dynasty TEXT,
        omen TEXT,
        subject TEXT,
        action TEXT,
        target TEXT,
        original TEXT,
        modern TEXT
      );
      CREATE TABLE IF NOT EXISTS map_point (
        id INTEGER PRIMARY KEY,
        name TEXT,
        lng REAL,
        lat REAL,
        count INTEGER,
        modern_name TEXT
      );
    `);

    editorialDb.run(`
      CREATE TABLE IF NOT EXISTS figure (
        id INTEGER PRIMARY KEY,
        slug TEXT UNIQUE,
        name TEXT,
        pinyin TEXT,
        dynasty TEXT,
        birth_year INTEGER,
        death_year INTEGER,
        one_liner TEXT,
        biography_md TEXT
      );
      CREATE TABLE IF NOT EXISTS technique (
        id INTEGER PRIMARY KEY,
        slug TEXT UNIQUE,
        name TEXT,
        category TEXT,
        one_liner TEXT,
        body_md TEXT
      );
      CREATE TABLE IF NOT EXISTS story (
        id INTEGER PRIMARY KEY,
        slug TEXT UNIQUE,
        title TEXT,
        summary TEXT,
        body_md TEXT,
        dynasty TEXT
      );
    `);

    const stmtEvent = publicDb.prepare(`
      INSERT OR REPLACE INTO xuanxue_event (event_id, tradition, history, title, dynasty, techniques, evidence, original_text)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    FALLBACK_CORE.featured_events.forEach((e) => {
      stmtEvent.run([
        e.event_id,
        e.tradition,
        e.history || "",
        e.title,
        e.dynasty || "",
        e.techniques || "",
        e.evidence || "高",
        e.original_text || "",
      ]);
    });
    stmtEvent.free();

    const stmtFig = editorialDb.prepare(`
      INSERT OR REPLACE INTO figure (id, slug, name, dynasty, birth_year, death_year, one_liner, biography_md)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    FALLBACK_CORE.top_figures.forEach((f) => {
      stmtFig.run([
        f.id,
        f.slug,
        f.name,
        f.dynasty || "",
        f.birth_year || null,
        f.death_year || null,
        f.one_liner || "",
        f.biography_md || "",
      ]);
    });
    stmtFig.free();
  } catch (err) {
    console.warn("[SqliteWasm] 建表失败:", err);
  }
}

/**
 * 执行原生 SQL 查询语句 (SELECT)
 */
export async function executeSql<T = Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = [],
  targetDb: "public" | "editorial" = "public",
): Promise<SqlQueryResult<T>> {
  const t0 = performance.now();
  await initSqliteWasm();

  totalQueriesCount++;
  const db = targetDb === "public" ? publicDbInstance : editorialDbInstance;

  if (db && typeof db.exec === "function") {
    try {
      const results = db.exec(sql, params);
      const executionTimeMs = performance.now() - t0;
      lastExecTime = executionTimeMs;

      if (!results || results.length === 0) {
        return { columns: [], values: [], rows: [], executionTimeMs };
      }

      const { columns, values } = results[0];
      const rows: T[] = values.map((row: SqlValue[]) => {
        const obj: Record<string, SqlValue> = {};
        columns.forEach((col: string, idx: number) => {
          obj[col] = row[idx];
        });
        return obj as T;
      });

      return { columns, values, rows, executionTimeMs };
    } catch (err) {
      console.warn(`[SqliteWasm] 原生 SQL 执行失败 (${sql}):`, err);
    }
  }

  const executionTimeMs = performance.now() - t0;
  lastExecTime = executionTimeMs;
  throw new Error("本地离线史料库暂不可用，请改用标准史料检索。");
}

/**
 * 诊断与状态指标
 */
export function getWasmSqliteState(): WasmSqliteEngineState {
  return {
    isInitialized: !!sqlInstance,
    isReady: !!(publicDbInstance && editorialDbInstance),
    activeDatabases: publicDbInstance
      ? ["virtual:public(FALLBACK_CORE 切片)", "virtual:editorial(FALLBACK_CORE 切片)"]
      : [],
    lastQueryTimeMs: lastExecTime,
    totalQueriesExecuted: totalQueriesCount,
  };
}
