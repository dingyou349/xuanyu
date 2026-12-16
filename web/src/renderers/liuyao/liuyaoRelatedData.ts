import { isRecord, type LiuYaoSettings } from "./liuyaoTypes";

/** Only show a related table when its core six-line data came from the engine. */
export function hasCompleteRelatedData(value: unknown, settings?: LiuYaoSettings | Record<string, unknown> | null): boolean {
  if (!isRecord(value)) return false;
  const sixPositions = (items: unknown, valid: (item: Record<string, unknown>) => boolean) =>
    Array.isArray(items) && items.length === 6 &&
    new Set(Array.from(items, (item) => (isRecord(item) ? item.pos : undefined))).size === 6 &&
    Array.from(items).every((item) =>
      isRecord(item) && typeof item.pos === "number" && Number.isInteger(item.pos) && item.pos >= 1 && item.pos <= 6 && valid(item));
  const text = (item: unknown) => typeof item === "string" && item.length > 0;
  const riYue = isRecord(value.riYue) ? value.riYue : null;
  const shenSha = isRecord(value.shenSha) ? value.shenSha : null;
  const settingsShenSha = isRecord(settings) && isRecord(settings.shensha) ? settings.shensha : null;
  return Boolean(text(value.name) &&
    sixPositions(value.yaos, (item) => typeof item.yin === "boolean" && text(item.zhi) && text(item.wuxing) && text(item.liuqin)) &&
    Array.isArray(value.gans) && value.gans.length === 6 && Array.from(value.gans).every(text) &&
    sixPositions(riYue?.perYao, (item) => [item.day, item.month].every((part) =>
      isRecord(part) && Array.isArray(part.tags) && Array.from(part.tags).every((tag) => isRecord(tag) && text(tag.t)))) &&
    (!settings?.sixGods || sixPositions(value.liuShen, (item) => text(item.liushen))) &&
    (!settingsShenSha?.on || sixPositions(shenSha?.perYao, (item) => Array.isArray(item.shensha) && Array.from(item.shensha).every(text))));
}
