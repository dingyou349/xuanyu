/** Only show a related table when its core six-line data came from the engine. */
export function hasCompleteRelatedData(value: any, settings: any): boolean {
  const sixPositions = (items: any, valid: (item: any) => boolean) =>
    Array.isArray(items) && items.length === 6 &&
    new Set(Array.from(items, (item: any) => item?.pos)).size === 6 &&
    Array.from(items).every((item: any) => Number.isInteger(item?.pos) && item.pos >= 1 && item.pos <= 6 && valid(item));
  const text = (item: unknown) => typeof item === "string" && item.length > 0;
  return Boolean(value && text(value.name) &&
    sixPositions(value.yaos, item => typeof item.yin === "boolean" && text(item.zhi) && text(item.wuxing) && text(item.liuqin)) &&
    Array.isArray(value.gans) && value.gans.length === 6 && Array.from(value.gans).every(text) &&
    sixPositions(value.riYue?.perYao, item => [item.day, item.month].every(part =>
      Array.isArray(part?.tags) && Array.from(part.tags).every((tag: any) => text(tag?.t)))) &&
    (!settings?.sixGods || sixPositions(value.liuShen, item => text(item.liushen))) &&
    (!settings?.shensha?.on || sixPositions(value.shenSha?.perYao, item => Array.isArray(item.shensha) && Array.from(item.shensha).every(text))));
}
