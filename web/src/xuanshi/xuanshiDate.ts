// 玄学事件「排此时之盘」用:把朝代/纪年文字解析成该时段「最早公历年」。
// 玄学事件多数无精确日期,只有 period(如「唐开元」「西汉武帝」「南朝陈」)或 dynasty(朝代/类目)。
// 按约定:时间段 → 取该段最早的公历时间、正午 12 点起盘(朝代级近似,按钮文案明确标「约」)。
// TABLE 顺序 = 匹配优先级:更长/更具体的在前(西周>周、北宋>宋、西汉>汉),首个命中即返回。

const TABLE: [string, number][] = [
  ['西周', -1046], ['东周', -770], ['春秋', -770], ['战国', -475], ['先秦', -1046],
  ['西汉', -202], ['前汉', -202], ['新莽', 9], ['东汉', 25], ['后汉', 25], ['两汉', -202], ['蜀汉', 221],
  ['曹魏', 220], ['孙吴', 222], ['三国', 220],
  ['西晋', 265], ['东晋', 317], ['十六国', 304], ['两晋', 265],
  ['南北朝', 420], ['南朝', 420], ['北朝', 386], ['刘宋', 420],
  ['北宋', 960], ['南宋', 1127], ['南唐', 937], ['后蜀', 934], ['五代', 907], ['十国', 902],
  ['西夏', 1038], ['辽', 916], ['金', 1115], ['元', 1271], ['明', 1368], ['清', 1644], ['民国', 1912],
  ['隋', 581], ['唐', 618], ['秦', -221],
  // 单字兜底(放最后,避免吃掉「西汉/北宋」等)
  ['汉', -202], ['晋', 265], ['周', -1046], ['宋', 960], ['魏', 220],
];

// 返回 { year, era } 或 null(无法判断朝代,如「不详」「上古/不详」)。year<0 为公元前。
function periodToDate(period?: string | null, dynasty?: string | null): { year: number; era: string } | null {
  const probe = (s?: string | null) => {
    if (!s) return null;
    const str = String(s);
    for (let i = 0; i < TABLE.length; i++) {
      if (str.indexOf(TABLE[i][0]) >= 0) {
        return { year: TABLE[i][1], era: TABLE[i][0] };
      }
    }
    return null;
  };
  return probe(period) || probe(dynasty);
}

// 公历年 → 人读标签(公元前 X / 公元 X)
export function gregYearLabel(y: number): string {
  return y < 0 ? `公元前 ${Math.abs(y)}` : `公元 ${y}`;
}

// 公历年 → 短标(前N / N):卡片、时间轴柱标、悬停这些窄位置用它。
export function gregYearShort(y?: number | string | null): string {
  if (y == null || y === '') return '';
  const n = Number(y);
  if (!Number.isFinite(n)) return `${y}`;
  return n < 0 ? `前${Math.abs(n)}` : `${n}`;
}

// 中文数字(元/一~九十九)→ 整数
function cnNumToInt(s?: string | null): number | null {
  if (!s) return null;
  if (s === '元') return 1;
  const M: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const idx = s.indexOf('十');
  if (idx >= 0) {
    const tens = idx === 0 ? 1 : (M[s[0]] || 0);
    const ones = idx === s.length - 1 ? 0 : (M[s[idx + 1]] || 0);
    return tens * 10 + ones;
  }
  return M[s] || null;
}

// 春秋鲁十二公在位元年公历(《春秋》/史书五行志多以鲁纪年)→ 反查「襄公十四年」等文本纪年
const LU_REIGN_START: [string, number][] = [
  ['隐公', -722], ['桓公', -711], ['庄公', -693], ['闵公', -661], ['僖公', -659], ['文公', -626],
  ['宣公', -608], ['成公', -590], ['襄公', -572], ['昭公', -541], ['定公', -509], ['哀公', -494],
];

// 从文本提取帝王/诸侯纪年 → 公历年(取该年;干支日不解析,按年份最早起盘)。无则 null。
function textToYear(text?: string | null): number | null {
  if (!text) return null;
  const str = String(text);
  for (let i = 0; i < LU_REIGN_START.length; i++) {
    const m = new RegExp(`${LU_REIGN_START[i][0]}([元一二三四五六七八九十]+)年`).exec(str);
    if (m) {
      const y = cnNumToInt(m[1]);
      if (y != null) {
        return LU_REIGN_START[i][1] + (y - 1);
      }
    }
  }
  return null;
}

// 1582-10-15(格里历启用)之前为儒略历
function beforeGregorianReform(md?: string | null): boolean {
  const m = /^(-?\d{1,5})-(\d{1,2})-(\d{1,2})/.exec(`${md || ''}`);
  if (!m) return false;
  const y = parseInt(m[1], 10), mo = parseInt(m[2], 10), d = parseInt(m[3], 10);
  return y < 1582 || (y === 1582 && (mo < 10 || (mo === 10 && d < 15)));
}

function celestialCalendarKind(ev?: { modern_date?: string | null; modern_date_disp?: string | null; julian_date?: string | null } | null): 'julian' | 'gregorian' | '' {
  const md = ev && (ev.modern_date || ev.modern_date_disp);
  if (!md) return '';
  if (ev.julian_date) return 'gregorian';
  return beforeGregorianReform(md) ? 'julian' : 'gregorian';
}

export function celestialCalendarLabel(ev?: { modern_date?: string | null; modern_date_disp?: string | null; julian_date?: string | null } | null): string {
  const k = celestialCalendarKind(ev);
  return k === 'julian' ? '儒略历' : (k === 'gregorian' ? '公历' : '');
}

// 「1054-07-04（儒略历）」形式的显示串;无日期返 ''。
export function celestialDateWithCalendar(
  ev?: { modern_date?: string | null; modern_date_disp?: string | null; julian_date?: string | null } | null,
  opts?: { prefix?: boolean }
): string {
  const disp = ev && (ev.modern_date_disp || ev.modern_date);
  if (!disp) return '';
  const label = celestialCalendarLabel(ev);
  if (!label) return `${disp}`;
  return (opts && opts.prefix) ? `${label} ${disp}` : `${disp}（${label}）`;
}

export interface ChartDateResult {
  md: string;
  disp: string;
  exact: boolean;
  precision?: string;
  note?: string;
  calendar?: string;
  dispCalendar?: string;
}

export interface ChartDateInput {
  modern_date?: string | null;
  modern_date_disp?: string | null;
  modern_precision?: string | null;
  julian_date?: string | null;
  year?: number | string | null;
}

export function resolveChartDate(ev?: ChartDateInput | null): ChartDateResult | null {
  if (!ev) return null;
  if (ev.modern_date && /^-?\d{1,4}-\d{1,2}-\d{1,2}/.test(ev.modern_date)) {
    const disp = ev.modern_date_disp || ev.modern_date;
    const prec = `${ev.modern_precision || ''}`.toLowerCase();
    if (prec === 'year' || prec === 'interval') {
      const ym = /^(-?\d{1,4})-/.exec(ev.modern_date);
      const y = ym ? parseInt(ym[1], 10) : null;
      if (y != null && Number.isFinite(y)) {
        return {
          md: `${y}-01-01`,
          disp: `约 ${gregYearLabel(y)}`,
          exact: false,
          precision: prec,
          note: prec === 'interval' ? '史料只给年段,按起始年 1 月 1 日正午起盘' : '史料只到年,按该年 1 月 1 日正午起盘',
        };
      }
    }
    const legacyJulian = !!(ev.julian_date && /^-?\d{1,5}-\d{1,2}-\d{1,2}/.test(`${ev.julian_date}`) && beforeGregorianReform(ev.modern_date));
    const md = legacyJulian ? `${ev.julian_date}` : ev.modern_date;
    const calendar = (legacyJulian || beforeGregorianReform(md)) ? 'julian' : 'gregorian';
    const dispCalendar = legacyJulian ? 'gregorian' : calendar;
    if (prec === 'month') {
      const mm = /^(-?\d{1,4}-\d{1,2})/.exec(`${disp}`);
      return {
        md,
        disp: `约 ${mm ? mm[1] : disp}`,
        exact: false,
        precision: 'month',
        calendar,
        dispCalendar,
        note: '史料只到月,按库内合成日正午起盘',
      };
    }
    return { md, disp, exact: true, calendar, dispCalendar };
  }
  let y: number | null = null;
  if (ev.year != null && ev.year !== '' && Number.isFinite(Number(ev.year))) {
    y = Number(ev.year);
  }
  if (y == null) return null;
  return { md: `${y}-01-01`, disp: `约 ${gregYearLabel(y)}`, exact: false };
}

// 「排此日」提示行的日期段
export function chartDateExactLabel(rd?: ChartDateResult | null): string {
  if (!rd || !rd.exact) return '';
  if (rd.calendar === 'julian' && rd.dispCalendar === 'gregorian') {
    return `公历 ${rd.disp}（儒略历 ${rd.md} 起盘）`;
  }
  return rd.calendar === 'julian' ? `儒略历 ${rd.disp} 起盘` : `公历 ${rd.disp}`;
}

// 段内单软换行在 CJK 间相接,清除中文间的不必要空格
export function collapseSoftBreaks(s?: string | null): string {
  if (!s) return String(s || '');
  const reN = /([㐀-鿿，。、；：！？「」『』（）【】《》·…—])\n(?!\n|\s*[-*+>#]|\s*\d+[.、)])([㐀-鿿「『（【《])/g;
  const reSp = /([㐀-鿿，。、；：！？「」『』（）【】《》·…—])[ \t]+([㐀-鿿「『（【《])/g;
  let out = String(s).replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n');
  let prev: string;
  do {
    prev = out;
    out = out.replace(reN, '$1$2').replace(reSp, '$1$2');
  } while (out !== prev);
  return out;
}
