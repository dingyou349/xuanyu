import { ApiError, apiErrors } from "../errors.js";
import { affectedRows, query, type PgTransactionalDriver } from "../repos/pg/driver.js";
import { lockSharedDatabaseGrowth, MAX_SHARED_DATABASE_BYTES } from "../repos/pg/storageBudget.js";

export interface ConversationRecord { revision: number; session: Record<string, unknown> }
export interface ConversationStore {
  list(owner: string): Promise<ConversationRecord[]>;
  save(owner: string, id: string, input: unknown): Promise<ConversationRecord>;
}

const unavailable = () => new ApiError(503, "AI_HISTORY_UNAVAILABLE", "对话同步暂不可用，请稍后重试");
const conflict = () => new ApiError(409, "AI_CONVERSATION_CONFLICT", "对话已在其他设备更改，请保留当前副本并刷新");
const limitReached = () => new ApiError(413, "AI_HISTORY_LIMIT_REACHED", "账号云端对话已达到数量或空间上限，内容仍保存在本机");
const capacityReached = () => new ApiError(507, "AI_HISTORY_CAPACITY_REACHED", "云端存储空间暂不足，内容仍保存在本机");
const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const finite = (value: unknown) => typeof value === "number" && Number.isFinite(value);

function parseInput(id: string, input: unknown): { revision: number; session: Record<string, unknown> } {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || !object(input) ||
      Object.keys(input).some((key) => key !== "expectedRevision" && key !== "session")) throw apiErrors.invalidInput();
  const revision = input.expectedRevision;
  const session = input.session;
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 0 || revision >= Number.MAX_SAFE_INTEGER ||
      !object(session) || session.id !== id || typeof session.title !== "string" || session.title.length > 200 ||
      !finite(session.createdAt) || !finite(session.updatedAt) || !Array.isArray(session.messages) || session.messages.length > 2000)
    throw apiErrors.invalidInput();
  for (const message of session.messages) {
    if (!object(message) || typeof message.id !== "string" || typeof message.role !== "string" || !["system", "user", "assistant"].includes(message.role) ||
        typeof message.content !== "string" || !finite(message.createdAt)) throw apiErrors.invalidInput();
  }
  return { revision, session };
}

export interface ConversationLimits {
  readonly maxConversations: number;
  readonly maxOwnerBytes: number;
  readonly maxConversationBytes: number;
  readonly maxDatabaseBytes: number;
}

const DEFAULT_LIMITS: ConversationLimits = Object.freeze({
  maxConversations: 50,
  maxOwnerBytes: 5 * 1024 * 1024,
  maxConversationBytes: 512 * 1024,
  maxDatabaseBytes: MAX_SHARED_DATABASE_BYTES,
});

/** Revision checks and storage reservations are serialized across instances. */
export function createPgConversationStore(driver: PgTransactionalDriver, limits: ConversationLimits = DEFAULT_LIMITS): ConversationStore {
  if (Object.values(limits).some((n) => !Number.isSafeInteger(n) || n < 1)) throw new Error("Invalid conversation storage limits");
  return {
    async list(owner) {
      try {
        const rows = await driver.query(query("SELECT revision, payload::text AS payload FROM ai_chat_conversations WHERE owner_id = $1 ORDER BY updated_at DESC, conversation_id", [owner]));
        return rows.rows.map((row) => {
          const revision = Number(row.revision);
          const session: unknown = JSON.parse(String(row.payload));
          if (!Number.isSafeInteger(revision) || revision < 1 || !object(session)) throw unavailable();
          return { revision, session };
        });
      } catch { throw unavailable(); }
    },
    async save(owner, id, input) {
      const { revision, session } = parseInput(id, input);
      try {
        const payload = JSON.stringify(session);
        if (Buffer.byteLength(payload, "utf8") > limits.maxConversationBytes) throw limitReached();
        return await driver.withTransaction(async (tx) => {
          await lockSharedDatabaseGrowth(tx);
          const result = await tx.query(query(`
            SELECT count(*) AS count, COALESCE(sum(octet_length(payload::text)), 0) AS owner_bytes,
              (SELECT revision FROM ai_chat_conversations WHERE owner_id = $1 AND conversation_id = $2) AS existing_revision,
              COALESCE((SELECT octet_length(payload::text) FROM ai_chat_conversations WHERE owner_id = $1 AND conversation_id = $2), 0) AS old_bytes,
              octet_length(($3::jsonb)::text) AS new_bytes, pg_database_size(current_database()) AS database_bytes
            FROM ai_chat_conversations WHERE owner_id = $1`, [owner, id, payload]));
          const row = result.rows[0];
          if (!row) throw unavailable();
          const count = Number(row.count), ownerBytes = Number(row.owner_bytes), oldBytes = Number(row.old_bytes),
            newBytes = Number(row.new_bytes), databaseBytes = Number(row.database_bytes);
          if ([count, ownerBytes, oldBytes, newBytes, databaseBytes].some((v) => !Number.isSafeInteger(v) || v < 0)) throw unavailable();
          const existingRevision = row.existing_revision === null ? null : Number(row.existing_revision);
          if ((revision === 0 && existingRevision !== null) || (revision !== 0 && existingRevision !== revision)) throw conflict();
          const delta = newBytes - oldBytes;
          if (newBytes > limits.maxConversationBytes || (revision === 0 && count >= limits.maxConversations)
              || ownerBytes + delta > limits.maxOwnerBytes) throw limitReached();
          // Allow shrinking an existing conversation even when capacity is exhausted.
          if (delta > 0 && databaseBytes + delta > limits.maxDatabaseBytes) throw capacityReached();
          const written = revision === 0
            ? await tx.query(query("INSERT INTO ai_chat_conversations (owner_id, conversation_id, revision, payload) VALUES ($1, $2, 1, $3::jsonb) ON CONFLICT (owner_id, conversation_id) DO NOTHING", [owner, id, payload]))
            : await tx.query(query("UPDATE ai_chat_conversations SET payload = $1::jsonb, revision = revision + 1, updated_at = CURRENT_TIMESTAMP WHERE owner_id = $2 AND conversation_id = $3 AND revision = $4", [payload, owner, id, revision]));
          if (affectedRows(written) !== 1) throw conflict();
          return { revision: revision + 1, session };
        });
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw unavailable();
      }
    },
  };
}
