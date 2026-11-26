/** Stable chart identity shared by single- and dual-chart snapshot consumers. */
export function canonicalSourceValue(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalSourceValue).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => `${JSON.stringify(key)}:${canonicalSourceValue(item)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}

/** Includes the time, place, chart kind and every calculation option; names are display text. */
export function sourceSignature(chart: any): string {
  return canonicalSourceValue({ kind: chart?.kind, params: chart?.params ?? chart?.result?.params, settings: chart?.settings, coreVersion: chart?.coreVersion, ...(chart?.calculationId ? { calculationId: chart.calculationId } : {}) });
}
