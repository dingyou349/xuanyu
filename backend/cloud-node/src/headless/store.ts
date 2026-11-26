import { lstat, mkdir, open, realpath } from "node:fs/promises";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout } from "node:timers/promises";

export type LocalCollections = Record<string, Record<string, unknown>>;

const applicationId = 0x48524844;
const schemaVersion = 1;
const fileName = "state.sqlite";

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function ensureCollection(draft: LocalCollections, name: string): Record<string, unknown> {
  const existing = Object.hasOwn(draft, name) ? draft[name] : undefined;
  if (existing) return existing;
  const collection = Object.create(null) as Record<string, unknown>;
  Object.defineProperty(draft, name, { value: collection, writable: true, enumerable: true, configurable: true });
  return collection;
}

function parseCollections(source: string): LocalCollections {
  const value: unknown = JSON.parse(source);
  if (!object(value) || !Object.values(value).every(object)) throw Error("本机无头数据格式无效");
  const collections = Object.create(null) as LocalCollections;
  for (const [name, rows] of Object.entries(value)) {
    collections[name] = Object.assign(Object.create(null), rows);
  }
  return collections;
}

function errorCode(error: unknown): unknown {
  return (error as NodeJS.ErrnoException | undefined)?.code;
}

async function requireRegularFile(path: string): Promise<void> {
  try {
    const entry = await lstat(path);
    if (!entry.isFile() || entry.nlink !== 1) throw Error("无头存储目录中的数据库必须是独立文件");
  } catch (error) {
    if (errorCode(error) !== "ENOENT") throw error;
  }
}

async function createDatabaseFile(path: string): Promise<void> {
  try {
    const file = await open(path, "wx", 0o600);
    await file.close();
  } catch (error) {
    if (errorCode(error) !== "EEXIST") throw error;
  }
  for (const suffix of ["", "-wal", "-shm", "-journal"]) await requireRegularFile(path + suffix);
}

function isBusy(error: unknown): boolean {
  const code = (error as { errcode?: number } | undefined)?.errcode;
  return typeof code === "number" && [5, 6].includes(code & 0xff);
}

// Synchronous SQLite busy waits would block another handle's async transform
// in the same process. Give that handle time to commit before retrying.
async function withBusyRetry<T>(operation: () => T): Promise<T> {
  const deadline = performance.now() + 5000;
  for (;;) {
    try { return operation(); }
    catch (error) {
      if (!isBusy(error) || performance.now() >= deadline) throw error;
      await setTimeout(30);
    }
  }
}

export class LocalStore {
  readonly directory: string;
  readonly #db: DatabaseSync;
  #queue: Promise<unknown> = Promise.resolve();
  #closing: Promise<void> | undefined;

  private constructor(directory: string, db: DatabaseSync) {
    this.directory = directory;
    this.#db = db;
  }

  static async open(directory: string): Promise<LocalStore> {
    const requested = resolve(directory);
    await mkdir(requested, { recursive: true, mode: 0o700 });
    const actual = await realpath(requested);
    const file = join(actual, fileName);
    await createDatabaseFile(file);
    const db = new DatabaseSync(file, { timeout: 0 });
    try {
      await withBusyRetry(() => db.exec("BEGIN IMMEDIATE"));
      try {
        const currentId = db.prepare("PRAGMA application_id").get()?.application_id;
        const currentVersion = db.prepare("PRAGMA user_version").get()?.user_version;
        if (currentId === 0 && currentVersion === 0 && !db.prepare("SELECT 1 FROM sqlite_schema LIMIT 1").get()) {
          db.exec(`
            CREATE TABLE local_state (
              id INTEGER PRIMARY KEY CHECK (id = 1),
              payload TEXT NOT NULL
            ) STRICT;
            INSERT INTO local_state (id, payload) VALUES (1, '{}');
            PRAGMA application_id = ${applicationId};
            PRAGMA user_version = ${schemaVersion};
          `);
        } else if (currentId !== applicationId || currentVersion !== schemaVersion) {
          throw Error("无头存储目录中的数据库用途或版本不匹配");
        }
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      await withBusyRetry(() => db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL"));
      const store = new LocalStore(actual, db);
      store.snapshot();
      return store;
    } catch (error) {
      db.close();
      throw error;
    }
  }

  private serialized(): string {
    const row = this.#db.prepare("SELECT payload FROM local_state WHERE id = 1").get();
    if (typeof row?.payload !== "string") throw Error("缺少本机无头数据");
    return row.payload;
  }

  /** Read a committed snapshot. Callers may modify their detached copy. */
  snapshot(): LocalCollections {
    return parseCollections(this.serialized());
  }

  read<T>(collection: string, id: string): T | undefined {
    const state = this.snapshot();
    const rows = Object.hasOwn(state, collection) ? state[collection] : undefined;
    return rows && Object.hasOwn(rows, id) ? rows[id] as T : undefined;
  }

  list<T>(collection: string): T[] {
    const state = this.snapshot();
    return Object.hasOwn(state, collection) ? Object.values(state[collection]!) as T[] : [];
  }

  /** Each transform observes the latest commit and runs once under the write transaction. */
  update<T>(transform: (draft: LocalCollections) => T | Promise<T>): Promise<T> {
    if (this.#closing) return Promise.reject(Error("本机无头存储已关闭"));
    const next = this.#queue.then(async () => {
      await withBusyRetry(() => this.#db.exec("BEGIN IMMEDIATE"));
      try {
        const previous = this.serialized();
        const draft = parseCollections(previous);
        const result = await transform(draft);
        const payload = JSON.stringify(draft);
        parseCollections(payload);
        if (payload !== previous) this.#db.prepare("UPDATE local_state SET payload = ? WHERE id = 1").run(payload);
        this.#db.exec("COMMIT");
        return result;
      } catch (error) {
        this.#db.exec("ROLLBACK");
        throw error;
      }
    });
    this.#queue = next.catch(() => undefined);
    return next;
  }

  close(): Promise<void> {
    return this.#closing ??= this.#queue.then(() => { this.#db.close(); });
  }
}

export const createLocalStore = LocalStore.open;
