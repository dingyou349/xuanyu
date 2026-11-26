export type RecordData = Record<string, unknown>;

export const object = (v: unknown): RecordData =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as RecordData) : {};
export const literal = (v: unknown): string =>
  v === null || v === undefined
    ? "未提供"
    : typeof v === "number"
      ? Number.isFinite(v)
        ? String(v)
        : "无效数值"
      : typeof v === "boolean"
        ? v
          ? "是"
          : "否"
        : typeof v === "string"
          ? v
          : "";
