/** Stable chart identity shared by single- and dual-chart snapshot consumers. */
export function canonicalSourceValue(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalSourceValue).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonicalSourceValue(item)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

/** Includes the time, place, chart kind and every calculation option; names are display text. */
export function sourceSignature(chart: unknown): string {
  const rec = chart && typeof chart === 'object' ? (chart as Record<string, unknown>) : undefined;
  const params = rec?.params ?? (rec?.result && typeof rec.result === 'object' ? (rec.result as Record<string, unknown>).params : undefined);
  return canonicalSourceValue({
    kind: rec?.kind,
    params,
    settings: rec?.settings,
    coreVersion: rec?.coreVersion,
    ...(rec?.calculationId ? { calculationId: rec.calculationId } : {}),
  });
}
