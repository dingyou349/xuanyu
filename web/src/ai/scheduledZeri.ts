const SCHEMES = [
  ['天星', 'horosa.zeri.schemes.v1'], ['奇门', 'horosa.zeri.qimen.schemes.v1'], ['黄历', 'horosa.zeri.huangli.schemes.v1'],
  ['八字', 'horosa.zeri.bazi.schemes.v1'], ['太乙', 'horosa.zeri.taiyi.schemes.v1'], ['紫微', 'horosa.zeri.ziwei.schemes.v1'],
  ['六壬', 'horosa.zeri.liureng.schemes.v1'], ['三式', 'horosa.zeri.sanshi.schemes.v1'], ['七政', 'horosa.zeri.qizheng.schemes.v1'],
  ['印度', 'horosa.zeri.india.schemes.v1'],
] as const;
const stamp = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function validDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function collectReminders(now: Date, daysAhead: number, read: (key: string) => string | null) {
  if (!Number.isFinite(now.getTime()) || !Number.isInteger(daysAhead) || daysAhead < 1 || daysAhead > 30) throw Error('择日提醒范围无效。');
  const from = stamp(now), to = stamp(new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead));
  const output: { family: string; name: string; startDate: string }[] = [];
  for (const [family, key] of SCHEMES) {
    const raw = read(key);
    if (raw === null) continue;
    let data: { schemes?: Array<{ name?: unknown; config?: { cfg?: { startDate?: unknown } } }> };
    try { data = JSON.parse(raw); } catch { throw Error(`${family}择日方案无法读取，请检查本机数据。`); }
    if (!data || !Array.isArray(data.schemes)) throw Error(`${family}择日方案格式无效，请检查本机数据。`);
    for (const row of data.schemes) {
      const match = typeof row?.config?.cfg?.startDate === 'string' ? /^(\d{4}-\d{2}-\d{2})(?:$|[T\s])/.exec(row.config.cfg.startDate) : null;
      if (match && validDate(match[1]) && match[1] >= from && match[1] <= to) output.push({ family, name: String(row.name || '未命名').slice(0, 80), startDate: match[1] });
    }
  }
  return output.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

export function zeriRemindersDue(now: Date, daysAhead: number, read: (key: string) => string | null = key => localStorage.getItem(key)) {
  return collectReminders(now, daysAhead, read).slice(0, 20);
}

export function zeriReminderResult(now: Date, daysAhead: number, read?: (key: string) => string | null): string {
  const rows = collectReminders(now, daysAhead, read ?? (key => localStorage.getItem(key)));
  return rows.length ? `未来 ${daysAhead} 天内有 ${rows.length} 个择日方案起始${rows.length > 20 ? '（仅显示前 20 个）' : ''}：\n${rows.slice(0, 20).map(row => `${row.family}择日「${row.name}」${row.startDate} 起`).join('\n')}`
    : `未来 ${daysAhead} 天内没有到期的择日方案。`;
}
