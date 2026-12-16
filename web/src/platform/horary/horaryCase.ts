/** Metadata identifying a saved horary event in the local archive. */
export function isHoraryCase(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const record = value as { recordType?: unknown; settings?: { schema?: unknown; module?: unknown } };
  return record.recordType === "case"
    && record.settings?.schema === "divination-horary-v1"
    && record.settings?.module === "horary";
}
