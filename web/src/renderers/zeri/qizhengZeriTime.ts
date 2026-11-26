/** Fixed-offset local civil time accepted by the seven-body election service. */
export function zoneOffsetMinutes(zone: string): number | null {
  const text = `${zone || ""}`.trim();
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(text);
  if (!match) return null;
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  if (minutes >= 60 || hours * 60 + minutes > 14 * 60) return null;
  return (match[1] === "-" ? -1 : 1) * (hours * 60 + minutes);
}

export function jdOfLocal(dateStr: string, timeStr: string, offset: number): number | null {
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const time = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr);
  if (!date || !time) return null;
  const [year, month, day] = date.slice(1).map(Number);
  const hour = Number(time[1]), minute = Number(time[2]), second = Number(time[3] || 0);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  const ms = Date.UTC(year, month - 1, day, hour, minute, second) - offset * 60000;
  const check = new Date(ms + offset * 60000);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return ms / 86400000 + 2440587.5;
}
