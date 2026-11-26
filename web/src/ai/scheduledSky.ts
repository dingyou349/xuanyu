import { Body, Ecliptic, GeoVector, MoonPhase, NextMoonQuarter, SearchGlobalSolarEclipse, SearchLunarEclipse, SearchMoonQuarter } from 'astronomy-engine';

export type ScheduledKind = 'custom-prompt' | 'daily-brief' | 'monthly-fortune' | 'zeri-reminder';
const signs = ['白羊', '金牛', '双子', '巨蟹', '狮子', '处女', '天秤', '天蝎', '射手', '摩羯', '水瓶', '双鱼'];
const bodies = [
  [Body.Sun, '太阳'], [Body.Moon, '月亮'], [Body.Mercury, '水星'], [Body.Venus, '金星'], [Body.Mars, '火星'],
  [Body.Jupiter, '木星'], [Body.Saturn, '土星'], [Body.Uranus, '天王星'], [Body.Neptune, '海王星'], [Body.Pluto, '冥王星'],
] as const;
const pad = (value: number) => String(value).padStart(2, '0');
const stamp = (date: Date) => `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
const localTime = (date: Date) => `${date.getMonth() + 1}月${date.getDate()}日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
function longitude(body: Body, date: Date) { return Ecliptic(GeoVector(body, date, true)).elon; }
function delta(a: number, b: number) { return ((a - b + 540) % 360) - 180; }
function positions(date: Date): string {
  const yesterday = new Date(date.getTime() - 12 * 60 * 60_000), tomorrow = new Date(date.getTime() + 12 * 60 * 60_000);
  return bodies.map(([body, name]) => {
    const lon = longitude(body, date), sign = signs[Math.floor(lon / 30)], degree = lon % 30;
    const speed = delta(longitude(body, tomorrow), longitude(body, yesterday));
    return `${name} ${sign} ${degree.toFixed(1)}°${body !== Body.Sun && body !== Body.Moon ? (speed < 0 ? '（逆行）' : '（顺行）') : ''}`;
  }).join('；');
}
function phase(date: Date): string {
  const angle = MoonPhase(date), names = ['新月附近', '渐盈娥眉月', '上弦附近', '渐盈凸月', '满月附近', '渐亏凸月', '下弦附近', '残月'];
  return `${names[Math.floor(((angle + 22.5) % 360) / 45)]}，日月黄经差 ${angle.toFixed(1)}°`;
}

/** Astronomical facts are computed locally at execution time, in the device's local timezone. */
export function buildSkyFacts(kind: 'daily-brief' | 'monthly-fortune', now: Date): string {
  if (!Number.isFinite(now.getTime())) throw Error('无法确定运行时间。');
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '设备本地时区';
  if (kind === 'daily-brief') return `【已计算的通用天象】${stamp(now)} ${pad(now.getHours())}:${pad(now.getMinutes())}（${zone}，地心黄经）\n${positions(now)}\n月相：${phase(now)}。`;
  const start = new Date(now.getFullYear(), now.getMonth(), 1), end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const quarterLabels = ['新月', '上弦', '满月', '下弦'];
  const phases: string[] = [];
  let quarter = SearchMoonQuarter(new Date(start.getTime() - 1000));
  for (let i = 0; i < 6 && quarter.time.date < end; i++, quarter = NextMoonQuarter(quarter))
    if (quarter.time.date >= start) phases.push(`${localTime(quarter.time.date)} ${quarterLabels[quarter.quarter]}`);
  const solar = SearchGlobalSolarEclipse(new Date(start.getTime() - 1000));
  const lunar = SearchLunarEclipse(new Date(start.getTime() - 1000));
  const eclipses = [
    ...(solar.peak.date >= start && solar.peak.date < end ? [`${localTime(solar.peak.date)} 日食（${solar.kind}，全球事件）`] : []),
    ...(lunar.peak.date >= start && lunar.peak.date < end ? [`${localTime(lunar.peak.date)} 月食（${lunar.kind}）`] : []),
  ];
  return `【已计算的通用天象】${now.getFullYear()}年${now.getMonth() + 1}月（${zone}，地心黄经）\n月初行星位置：${positions(start)}\n月末行星位置：${positions(new Date(end.getTime() - 1000))}\n本月月相：${phases.join('；') || '无'}\n本月食相：${eclipses.join('；') || '无'}。\n行星位置为月初与月末快照，不包含精确入座或转向时刻。`;
}

export function scheduledQuestion(kind: Exclude<ScheduledKind, 'zeri-reminder'>, custom: string, now: Date, hasSource = false): string {
  if (kind === 'custom-prompt') return custom;
  const facts = buildSkyFacts(kind, now);
  const question = kind === 'daily-brief'
    ? '请根据以上实际计算的天象给出 3–6 条简洁的每日观察和建议，说明依据。'
    : '请根据以上实际计算的天象，从事业、财务、关系和生活节奏各给 1–2 条通用观察和建议，说明依据。';
  return `${facts}\n\n${question}${hasSource ? '结合附带的选定盘面；缺少的内容请明确说明。' : '没有提供个人命盘，只能给通用解读；'}不得补造天象、精确入座时间或个人资料。`;
}
