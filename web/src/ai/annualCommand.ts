/** A flow-year command may select exactly one complete chart reference. */
export function parseAnnualCommandArgs(input: string): { yearText: string; mention: string | null } {
  const mentions = [...input.matchAll(/@\[(?:命盘|命盤):[^\]\n]+\]/g)];
  if (mentions.length > 1) throw Error('流年只能引用一张本人命盘，请保留一个命盘引用。');
  const mention = mentions[0]?.[0] || null;
  const yearText = mention ? input.replace(mention, ' ').trim() : input.trim();
  if (yearText.includes('@')) throw Error('命盘引用格式无效，请从候选中选择一张命盘。');
  return { yearText, mention };
}

/** Locate an unfinished source reference without discarding earlier year text. */
export function annualMentionCompletion(input: string): { prefix: string; query: string } | null {
  const match = /^(.*?)(?:^|\s)@(?:\[(?:命盘|命盤):)?([^\]\n]*)$/.exec(input);
  if (!match || match[1].includes('@[')) return null;
  return { prefix: match[1].trim(), query: match[2].trim() };
}
