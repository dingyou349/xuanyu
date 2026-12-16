import { ApiError, localServiceRequest, PublicTransportError } from "../api";
import type { SavedCalculation } from "../types";
import {
  type ArchiveMetadata, type ArchiveQuery, type ArchiveRecord,
  type ArchiveSummary, type ArchiveVersion, type ImportResult,
  calculationFields, assertUuid, cloneJson, isObject, normalizeArchiveRecord, resolvedMetadata,
} from "./types";
import type { ArchiveRepository, ArchiveUpdate } from "./repository";

const LAST_OPENED_KEY = "xuanyu.archive.lastOpenedId";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isNotFound(failure: unknown): boolean {
  return failure instanceof ApiError && failure.status === 404;
}
function count(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

interface ListEnvelope {
  items: ArchiveSummary[];
  nextCursor: string | null;
  total: number;
}

function queryString(query: ArchiveQuery | undefined, offset: number): string {
  const filters = typeof query === "string" ? { search: query } : query ?? {};
  const params = new URLSearchParams();
  const search = (filters.search ?? "").trim();
  if (search) params.set("search", search);
  if (filters.recordType) params.set("recordType", filters.recordType);
  if (filters.kind) params.set("kind", filters.kind);
  if (filters.trash !== undefined) params.set("trash", String(filters.trash));
  if (filters.tags?.length) params.set("tags", filters.tags.join(","));
  if (filters.group !== undefined) params.set("group", filters.group);
  // The browser repository returns every match; preserve that contract while
  // staying inside the server's 200-row page limit.
  params.set("limit", "200");
  params.set("offset", String(offset));
  return params.toString();
}

/**
 * SQLite-backed implementation of the existing ArchiveRepository contract.
 * Method names stay `*Local` because callers treat browser and service storage
 * as the same "local" location; only the durability target changes.
 */
export function createHttpArchiveRepository(): ArchiveRepository {
  // Keep ApiError intact so callers can distinguish 404 (missing row) from a
  // real transport/storage failure. UI layers already render its message.
  async function call<T>(_operation: string, path: string, method = "GET", body?: unknown): Promise<T> {
    return localServiceRequest<T>(path, method, body);
  }

  return {
    async saveLocal(chart: SavedCalculation, metadata: ArchiveMetadata = {}) {
      const fields = resolvedMetadata(chart, metadata);
      const body = {
        recordType: fields.recordType,
        name: fields.name,
        kind: chart.kind,
        notes: fields.notes,
        settings: fields.settings,
        tags: [],
        pinned: false,
        group: "",
        memos: {},
        chart: calculationFields(chart),
      };
      return call<ArchiveRecord>("save failed", "/archives", "POST", body);
    },

    async getLocal(id) {
      assertUuid(id);
      try {
        const record = await call<ArchiveRecord>("read failed", `/archives/${id}`);
        if (!record || record.id !== id)
          throw new PublicTransportError("本机档案库返回的档案编号不匹配", "invalid-data");
        // The storage endpoint includes trash for recovery. The normal archive
        // read is active-only, like IndexedDB and the live archive list.
        return record.deletedAt ? undefined : normalizeArchiveRecord(record);
      } catch (failure) {
        if (isNotFound(failure)) return undefined;
        throw failure;
      }
    },

    async listLocal(query) {
      // Match the browser repository's "all matching rows" contract by walking
      // the server's 200-row pages until the actual end of the result set.
      const rows: ArchiveSummary[] = [];
      let offset = 0;
      for (;;) {
        const result = await call<ListEnvelope>(
          "list failed",
          `/archives?${queryString(query, offset)}`,
        );
        if (!Array.isArray(result?.items) || !count(result.total))
          throw new PublicTransportError("本机档案库返回的档案列表无效", "invalid-data");
        const page = result.items;
        rows.push(...page.map((row) => normalizeArchiveRecord(row)));
        if (page.length < 200 || rows.length >= result.total) break;
        offset += page.length;
      }
      return rows;
    },

    async updateLocal(id, changes) {
      assertUuid(id);
      const unknown = Object.keys(changes ?? {}).filter(
        (key) => !["name", "notes", "tags", "pinned", "group", "memos"].includes(key),
      );
      if (unknown.length) throw new Error("Local updates accept only name, notes, tags, pinned, group and memos");
      return call<ArchiveRecord>("update failed", `/archives/${id}`, "PATCH", changes);
    },

    async deleteLocal(id) {
      assertUuid(id);
      try {
        await call<void>("delete failed", `/archives/${id}`, "DELETE");
      } catch (failure) {
        if (isNotFound(failure)) return;
        throw failure;
      }
    },

    async restoreLocal(id) {
      assertUuid(id);
      return call<ArchiveRecord>("restore failed", `/archives/${id}/restore`, "POST");
    },

    async purgeLocal(id) {
      assertUuid(id);
      await call<void>("purge failed", `/archives/${id}?purge=true`, "DELETE");
    },

    async emptyTrashLocal() {
      const result = await call<{ purged: number }>("empty trash failed", "/archives/trash", "DELETE");
      return Number(result?.purged) || 0;
    },

    async importLocal(records, sourceFormat) {
      const result = await call<ImportResult>(
        "import failed",
        "/archives/import",
        "POST",
        { records: cloneJson(records), ...(sourceFormat === "horosa-local-charts" || sourceFormat === "horosa-local-cases"
          ? { sourceFormat } : {}) },
      );
      const ids = new Set(records.map((record) => record.id));
      if (!result || !count(result.imported) || !count(result.skipped) || !count(result.total) ||
        !Array.isArray(result.conflicts) || result.imported + result.skipped + result.conflicts.length !== records.length ||
        result.total < result.imported || (records.length > 0 && result.total === 0) || result.conflicts.some((conflict) => !isObject(conflict) ||
          !ids.has(conflict.id) || typeof conflict.existingId !== "string" || !UUID.test(conflict.existingId) ||
          (conflict.reason !== "id" && conflict.reason !== "legacy-identity"))) {
        // Migration must retain the browser archive as the active source when
        // SQLite has not accounted for the whole request.
        throw new PublicTransportError("本机档案库未确认全部档案的导入结果，请重试", "invalid-data");
      }
      const { imported, skipped, conflicts, total } = result;
      return { imported, skipped, conflicts, total };
    },

    async getAllLocal(onlyIds) {
      if (onlyIds) {
        // A repository may exceed the native bridge's response limit. The
        // individual archive endpoint includes trash, unlike getLocal().
        const ids = [...new Set(onlyIds)];
        const rows: ArchiveRecord[] = [];
        for (let offset = 0; offset < ids.length; offset += 6) {
          const batch = await Promise.all(ids.slice(offset, offset + 6).map(async (id) => {
            assertUuid(id);
            const record = await call<ArchiveRecord>("read failed", `/archives/${id}`);
            if (!record || record.id !== id)
              throw new PublicTransportError("本机档案库返回的档案编号不匹配", "invalid-data");
            return normalizeArchiveRecord(record);
          }));
          rows.push(...batch);
        }
        return rows;
      }
      const envelope = await call<{ records?: ArchiveRecord[] }>("export failed", "/backups/export?format=records");
      if (!Array.isArray(envelope?.records))
        throw new PublicTransportError("本机档案库返回的备份数据无效", "invalid-data");
      return envelope.records.map((record) => normalizeArchiveRecord(record));
    },

    async listVersionsLocal(id) {
      assertUuid(id);
      const versions = await call<ArchiveVersion[]>("versions failed", `/archives/${id}/versions`);
      return (Array.isArray(versions) ? versions : [])
        .sort((left, right) => right.seq - left.seq)
        .map((entry) => ({ ...entry, record: normalizeArchiveRecord(entry.record) }));
    },

    async rollbackLocal(id, versionId) {
      assertUuid(id);
      assertUuid(versionId, "versionId");
      return call<ArchiveRecord>(
        "rollback failed",
        `/archives/${id}/versions/${versionId}/rollback`,
        "POST",
      );
    },

    getLastOpenedId() {
      try {
        const value = globalThis.localStorage?.getItem(LAST_OPENED_KEY);
        if (!value || !UUID.test(value)) return null;
        return value;
      } catch {
        return null;
      }
    },

    setLastOpenedId(id) {
      assertUuid(id);
      const storage = globalThis.localStorage;
      if (!storage) throw new Error("Local archive last-opened failed: localStorage is unavailable");
      storage.setItem(LAST_OPENED_KEY, id);
    },
  };
}
