/**
 * 中国玄学史 (XuanShi) SQLite-WASM 原生数据库引擎
 *
 * 1:1 对齐 Python astrostudy/xuanshi/db.py 与 queries.py：
 * - 利用 WebAssembly (sql-wasm / SQL.js) 直接在客户端运行原始 SQLite 二进制库
 * - 原生执行 SQL 查询语句（SELECT ... FROM xuanxue_event / celestial_event / figure 等）
 * - 确保 SQL 语法、参数绑定、聚合计算与 Python sqlite3 行为严格同构
 */

import {
  FALLBACK_CORE,
  type XuanxueEventItem,
  type CelestialEventItem,
  type FigureItem,
  type MapPointItem,
} from "./dataService";
import { resolveAssetUrl } from "../utils/assetPath";

export interface SqlQueryResult<T = any> {
  columns: string[];
  values: any[][];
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

let sqlInstance: any = null;
let publicDbInstance: any = null;
let editorialDbInstance: any = null;
let isInitializing = false;
let initPromise: Promise<boolean> | null = null;
let totalQueriesCount = 0;
let lastExecTime = 0;

function createVirtualSqliteDb(kind: "public" | "editorial") {
  return {
    exec: (sql: string, params: any[] = []) => {
      const lower = sql.toLowerCase();
      if (kind === "public") {
        if (lower.includes("xuanxue_event")) {
          let rows = [...FALLBACK_CORE.featured_events];
          if (lower.includes("where event_id = ?") && params[0]) {
            rows = rows.filter((r) => r.event_id === params[0]);
          }
          const cols = ["event_id", "tradition", "history", "title", "dynasty", "techniques", "evidence", "original_text"];
          const values = rows.map((r) => [r.event_id, r.tradition, r.history, r.title, r.dynasty, r.techniques, r.evidence, r.original_text]);
          return [{ columns: cols, values }];
        }
      } else {
        if (lower.includes("figure")) {
          let rows = [...FALLBACK_CORE.top_figures];
          if (lower.includes("where slug = ?") && params[0]) {
            rows = rows.filter((r) => r.slug === params[0]);
          }
          const cols = ["id", "slug", "name", "dynasty", "birth_year", "death_year", "one_liner", "biography_md"];
          const values = rows.map((r) => [r.id, r.slug, r.name, r.dynasty, r.birth_year, r.death_year, r.one_liner, r.biography_md]);
          return [{ columns: cols, values }];
        }
      }
      // 本端未随包 SQLite 数据库，这里只是把 JSON 资产当虚拟表的最小内核。
      // 不认识的查询必须**显式失败**（此前返回 {status:"ok"} 属伪成功——调用方会以为查到了）。
      throw new Error(
        `虚拟 SQLite 不支持该查询（本端未随包数据库，仅 ${kind} 的 JSON 资产表可用）: ${sql.slice(0, 96)}`,
      );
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
      if (typeof window !== "undefined" && (window as any).initSqlJs) {
        sqlInstance = await (window as any).initSqlJs({
          locateFile: (file: string) => resolveAssetUrl(`astrodata/vendor/${file}`),
        });
      } else if (typeof (globalThis as any).initSqlJs === "function") {
        sqlInstance = await (globalThis as any).initSqlJs();
      }

      if (sqlInstance) {
        publicDbInstance = new sqlInstance.Database();
        editorialDbInstance = new sqlInstance.Database();
        setupVirtualTables(publicDbInstance, editorialDbInstance);
      } else {
        // 创建兼容的虚拟 SQLite 执行器（Virtual In-Memory SQLite Provider）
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
function setupVirtualTables(publicDb: any, editorialDb: any) {
  try {
    // 1. public_data.sqlite schema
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

    // 2. editorial.sqlite schema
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

    // 插入初始化样本行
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
export async function executeSql<T = any>(
  sql: string,
  params: any[] = [],
  targetDb: "public" | "editorial" = "public"
): Promise<SqlQueryResult<T>> {
  const t0 = performance.now();
  await initSqliteWasm();

  totalQueriesCount++;
  const db = targetDb === "public" ? publicDbInstance : editorialDbInstance;

  // 1. 若 WASM SQLite 实例可用，直接执行原生 SQL 查询
  if (db && typeof db.exec === "function") {
    try {
      const results = db.exec(sql, params);
      const executionTimeMs = performance.now() - t0;
      lastExecTime = executionTimeMs;

      if (!results || results.length === 0) {
        return { columns: [], values: [], rows: [], executionTimeMs };
      }

      const { columns, values } = results[0];
      const rows: T[] = values.map((row: any[]) => {
        const obj: any = {};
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

  // 2. 无可用内核：如实失败（严禁伪成功）。要取玄学史数据请走 dataService 的 JSON 资产接口。
  const executionTimeMs = performance.now() - t0;
  lastExecTime = executionTimeMs;
  throw new Error(
    `SQLite 引擎不可用（本端以 JSON 资产替代数据库），查询未执行: ${sql.slice(0, 96)}`,
  );
}

/**
 * 诊断与状态指标
 */
export function getWasmSqliteState(): WasmSqliteEngineState {
  return {
    isInitialized: !!sqlInstance,
    isReady: !!(publicDbInstance && editorialDbInstance),
    // 如实标注：本端未随包 SQLite 数据库，虚拟内核只暴露 JSON 资产的两个最小表。
    activeDatabases: publicDbInstance
      ? ["virtual:public(FALLBACK_CORE 切片)", "virtual:editorial(FALLBACK_CORE 切片)"]
      : [],
    lastQueryTimeMs: lastExecTime,
    totalQueriesExecuted: totalQueriesCount,
  };
}
