// Source charts retain the book's warning marks. The workbench's text presentation
// omits the decorative markers used in these Fengshui data tables.
export function liqiDisplayResult(value) {
  if (typeof value === 'string') return value.replace(/[🔴🛰\uFE0F]/gu, '');
  if (!value || typeof value !== 'object') return value;
  let display = value;
  for (const [key, child] of Object.entries(value)) {
    const next = liqiDisplayResult(child);
    if (next === child) continue;
    if (display === value) display = Array.isArray(value) ? value.slice() : { ...value };
    display[key] = next;
  }
  return display;
}
