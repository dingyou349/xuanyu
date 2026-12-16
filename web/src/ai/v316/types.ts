import type { ChatSession } from "../../aiModelService";
import type { ArchiveRepository } from "../../archive/repository";
import { isIntIn } from "../readOnlyToolHelpers";

export const CHAT_MOUNT_TECHNIQUES_MAX = 12;

export interface V316ToolRuntimeOptions {
  owner?: string;
  activeServerModel?: string;
  listScheduledTasks?: () => Promise<
    Array<{
      id: string;
      title: string;
      status: string;
      schedule: unknown;
      kind?: string;
      lastRunAt?: number;
    }>
  >;
  saveConversation?: (session: ChatSession) => boolean;
  archiveRepo?: Pick<ArchiveRepository, "listLocal" | "saveLocal"> &
    Partial<Pick<ArchiveRepository, "updateLocal">>;
  onLocalArchiveWritten?: () => void;
}

export function reqIntOpt(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
  msg: string,
): number {
  if (value === undefined) return fallback;
  if (!isIntIn(value, min, max)) throw new Error(msg);
  return value;
}
