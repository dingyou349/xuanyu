/** Reference order for the derived-chart aggregate. */
export const DERIVED_MOUNT_PARTS = [
  ['hellenastro', '十三分盘'],
  ['dwadasamsa', '十二分盘'],
  ['harmonic', '调波盘'],
  ['draconic', '龙盘'],
  ['relocation', '重置盘'],
  ['transformchart', '变换盘'],
  ['zodiacsystems', '黄道制'],
] as const;

export type DerivedMountPart = { content: string; status: 'ready' | 'missing'; partial?: boolean };

/** Keep the reference's text and order. Readiness details belong to the preview. */
export function buildDerivedMountAggregate(parts: Record<string, DerivedMountPart | undefined>) {
  const texts: string[] = [];
  const missing: string[] = [];
  for (const [key, label] of DERIVED_MOUNT_PARTS) {
    const part = parts[key];
    if (part?.status === 'ready') {
      texts.push(`（以下为${label}）\n${part.content.trim()}`);
      if (part.partial) missing.push(`${label}（部分资料未提供，请重试）`);
    } else {
      missing.push(`${label}（${part?.content.replace(/^未提供：/, '') || '尚未取得同源结果'}）`);
    }
  }
  const content = texts.join('\n\n');
  if (!missing.length) return { content, status: 'ready' as const };
  return {
    content,
    status: 'missing' as const,
    ...(texts.length ? { partial: true } : {}),
    detail: `已取得 ${texts.length}/${DERIVED_MOUNT_PARTS.length} 项。未提供：${missing.join('；')}`,
  };
}

/** An aggregate also depends on the settings used by each constituent. */
export function withDerivedMountDependencies(keys: string[]): string[] {
  return keys.includes('astrochart_like')
    ? [...new Set([...keys, ...DERIVED_MOUNT_PARTS.map(([key]) => key)])]
    : keys;
}
