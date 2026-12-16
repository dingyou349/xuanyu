/** Metadata identifying a saved election event in the local archive. */
export function isElectionCase(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const record = value as { recordType?: unknown; settings?: { schema?: unknown; module?: unknown } };
  return record.recordType === "case"
    && record.settings?.schema === "divination-election-v1"
    && record.settings?.module === "election";
}
