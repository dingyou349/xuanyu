/** Convert a Date into civil YYYY-MM-DD / HH:MM:SS in an explicit ±HH:MM chart zone. */
export function chartZoneCurrentCivil(now: Date, zone: string): { date: string; time: string } {
  const z = /^([+-])(\d{2}):?(\d{2})$/.exec(zone.trim());
  if (!z) throw Error("星盘时区必须是±HH:MM，无法采用浏览器时区替代");
  const hrs = Number(z[2]);
  const mins = Number(z[3]);
  if (hrs > 14 || mins > 59 || (hrs === 14 && mins !== 0)) throw Error("不支持的星盘UTC偏移");
  const delta = (hrs * 60 + mins) * (z[1] === "+" ? 1 : -1);
  const t = new Date(now.getTime() + delta * 60000);
  if (!Number.isFinite(t.getTime())) throw Error("无效系统时间");
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${String(t.getUTCFullYear()).padStart(4, "0")}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`,
    time: `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}`,
  };
}
