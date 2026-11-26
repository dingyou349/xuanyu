/** Match the Windows primary-direction year input's integer and range rules. */
export function normalizePdYears(value:unknown):number {
  const rounded=Math.round(Number(value));
  return Number.isFinite(rounded)?Math.max(1,Math.min(3000,rounded)):100;
}
