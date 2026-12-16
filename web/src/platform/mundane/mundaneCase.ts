/** Metadata identifying a saved mundane event in the local archive. */
export function isMundaneCase(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const record = value as { recordType?: unknown; settings?: unknown };
  const settings = record.settings && typeof record.settings === "object"
    ? (record.settings as { schema?: unknown; module?: unknown })
    : null;
  return record.recordType === "case" && settings?.schema === "divination-mundane-v1"
    && settings?.module === "mundane";
}
