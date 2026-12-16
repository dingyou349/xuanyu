/* [ported-misc] 星阙原版逐字移植 · 通书择日 AI 快照（task-18）
 * 原版路径: components/calendar/tongshuSnapshot.js
 * 原版 sha256: e7c93e50b5c1637778d304b59d22377fcec438dd28a038977941f43c457c6456
 * 归一化：仅 import 路径改写为 web/src/platform/calendar/**（本仓既有逐字节 vendored 件，带 .js 扩展）；
 *   正文（含段头 [通书择日]/[本月逐日表]/[方法说明] 与全部文案）与原版逐字一致。
 * 落库键: saveTechniqueSnapshot('tongshu', text, { tab: 'tongshu' })
 *   （同时按原版 calendar 别名口径写 calendar-tongshu；见 ai/original/misc/keys.ts）
 */
import { TONGSHU_SCHOOL_MAP } from "../../../platform/calendar/tongshuSchools.js";
import { buildHuangliDay } from "../../../platform/calendar/huangliDay.js";
import { astroYear, civilJdnOfYmd, civilMonthDays, displayYear, parseCivilInputDate } from "../../../platform/calendar/civilCalendar.js";
import { civilSanyuanDay, civilSanyuanYearPoints, civilWutuDay, civilWutuMonth } from "../../../platform/calendar/civilTongshu.js";
import { yongshiVerdict } from "../../../platform/calendar/tongshuData.js";
import { donggongDay } from "../../../platform/calendar/tongshu/donggong.js";
import { qimenDieShuDay } from "../../../platform/calendar/tongshu/qimenDieShu.js";
import { xuankongForHour, xuankongDay } from "../../../platform/calendar/tongshu/xuankong.js";

// 通书择日 AI 快照 builder（纯函数）。按流派分派；随各法实现逐步补全。

interface TongshuSettings {
  school: string;
  event?: string;
  liexiuUse?: string;
  mingYear?: number | string;
  [key: string]: unknown;
}

interface TongshuUi {
  hour?: string;
  [key: string]: unknown;
}

interface TongshuSchoolInfo {
  label?: string;
  note?: string;
  needs?: { event?: boolean };
}

interface DonggongResult {
  dayGZ: string;
  monthName: string;
  jianchu: string;
  zhi: string;
  verdict: { text: string };
  jinshen: { hit?: boolean; full?: string };
  sanxing?: string;
  sansha: { dir?: string; zhi?: string[]; ju?: string };
  text: string;
  notes?: string[];
}

interface YongshiResult {
  level: string;
  hits: string[];
}

interface WutuRow {
  ymd?: string;
  dayGZ?: string;
  star: string;
  jx: string;
  isSun?: boolean;
  isMoon?: boolean;
  dayInMonth?: number;
}

interface WutuMonthResult {
  rows?: WutuRow[];
  shuoGZ?: string;
  sunDays: Array<{ dayGZ: string }>;
  moonDays: Array<{ dayGZ: string }>;
}

interface QimenDieShuResult {
  dayGZ: string;
  bestHours: string[];
  rows: Array<{ hourZhi: string; range: string; sum: number; jx: string; shi?: string; jie?: string }>;
}

interface SanyuanStar extends Record<string, string | undefined> {
  name?: string;
  hitInfo?: string;
}

interface SanyuanPoint {
  ymd: string;
  info: string;
}

interface SanyuanDayResult {
  hitStars: SanyuanStar[];
  stars: SanyuanStar[];
}

interface XuankongDayResult {
  year: { gz: string; gua: string; wxNum: number | string; yun: number | string };
  month: { gz: string; gua: string };
  day: { gz: string; gua: string; wxNum: number | string; yun: number | string };
  ming?: { gz: string; gua: string; wxNum: number | string };
  bestHours: string[];
  rows?: Array<{ hourZhi: string; level?: { jx?: string } }>;
}

interface XuankongHourResult {
  level: { name: string };
  wuji: { timeVsDay?: string; monthVsDay?: string; yearVsDay?: string };
  geju?: { name: string; note?: string };
  dayVsMingRel?: string;
}

const schoolMap = TONGSHU_SCHOOL_MAP as Record<string, TongshuSchoolInfo>;

// 各法 section builder 注册表（tasks 13/14 各法模块经 registerTongshuSection 接线）。
const SECTION_BUILDERS: Record<string, ((settings: TongshuSettings, ymd: string, ui: TongshuUi) => string[]) | null> = {
  qimen: null, sanyuanliexiu: null, wutu: null, sanyuan: null,
};
export function registerTongshuSection(school: string, fn: (settings: TongshuSettings, ymd: string, ui: TongshuUi) => string[]) {
  if (school in SECTION_BUILDERS) { SECTION_BUILDERS[school] = fn; }
}

function parseYmd(ymd: string) {
  const date = parseCivilInputDate(ymd);
  return date
    ? { y: astroYear(date.year), m: date.month, d: date.day, civilYear: date.year }
    : { y: NaN, m: NaN, d: NaN, civilYear: NaN };
}

function donggongSection(settings: TongshuSettings, ymd: string) {
  const { y, m, d } = parseYmd(ymd);
  const r = donggongDay({ y, m, d }) as DonggongResult;
  const lines: string[] = [];
  lines.push(`日干支：${r.dayGZ}　${r.monthName}·${r.jianchu}${r.zhi}日`);
  if (settings && settings.event) {
    const yv = yongshiVerdict(buildHuangliDay(y, m, d), settings.event) as YongshiResult;
    lines.push(`用事「${settings.event}」：${yv.level === "yi" ? `通书宜（宜 ${yv.hits.join("、")}）`
      : (yv.level === "ji" ? `通书忌（忌 ${yv.hits.join("、")}）`
        : (yv.level === "conflict" ? `通书宜忌相冲（命中 ${yv.hits.join("、")}）——按凶优先`
          : "通书无明确宜忌，参酌董公断语与建除"))}`);
  }
  lines.push(`综断：${r.verdict.text}`);
  if (r.jinshen.hit) { lines.push(`⚠ 金神七煞：${r.jinshen.full}值日，切不可犯（三吉星亦不能解）`); }
  if (r.sanxing) { lines.push(`三吉星：${r.sanxing}值日（最吉，能解凶星）`); }
  lines.push(`三煞方：${r.sansha.dir || "—"}（${(r.sansha.zhi || []).join("")}${r.sansha.ju ? "·" + r.sansha.ju : ""}）忌修造动土`);
  lines.push(`董公断语：${r.text}`);
  if ((r.notes || []).length) { lines.push(`节气：${r.notes!.join("；")}`); }
  return lines;
}

function monthTableSection(settings: TongshuSettings, ymd: string) {
  const { y, m, d, civilYear } = parseYmd(ymd);
  if (!Number.isFinite(y) || !m || !d) { return []; }
  const out: string[] = [];
  try {
    if (settings.school === "donggong") {
      const rows: string[] = [];
      for (const dd of civilMonthDays(civilYear, m)) {
        const r = donggongDay({ y, m, d: dd }) as DonggongResult;
        const yv = settings.event ? (yongshiVerdict(buildHuangliDay(y, m, dd), settings.event) as YongshiResult) : null;
        const tag = yv ? (yv.level === "yi" ? "宜" : (yv.level === "ji" ? "忌" : (yv.level === "conflict" ? "冲" : "—"))) : "";
        rows.push(`${String(dd).padStart(2, " ")}日 ${r.dayGZ} ${r.jianchu}${r.zhi}`
          + `${r.jinshen && r.jinshen.hit ? "·金神七煞" : ""}${r.sanxing ? "·" + r.sanxing : ""}`
          + `${tag ? "·用事" + tag : ""}`);
      }
      if (rows.length) {
        out.push("[本月逐日表]");
        out.push(`口径：董公 · ${civilYear}年${m}月（建除 + 金神七煞/三吉星${settings.event ? " + 用事「" + settings.event + "」宜忌" : ""}）`);
        rows.forEach((l) => out.push(l));
      }
    } else if (settings.school === "wutu") {
      const M = (civilWutuMonth({ year: civilYear, month: m, day: d }) || {}) as Partial<WutuMonthResult>;
      const rows = (M.rows || []).map((r) => (
        `${r.ymd || ""} ${r.dayGZ || ""} ${r.star}（${r.jx === "good" ? "吉" : "凶"}${r.isSun ? "·太阳日" : (r.isMoon ? "·太阴日" : "")}）`
      ));
      if (rows.length) {
        out.push("[本月逐日表]");
        out.push(`口径：天元乌兔 · 含 ${ymd} 的农历月逐日值星（自朔日起）`);
        rows.forEach((l: string) => out.push(l));
      }
    }
  } catch { return []; }
  return out;
}

export function buildTongshuSnapshotText(settings: TongshuSettings | null | undefined, ymd: string, ui?: TongshuUi) {
  if (!settings || !ymd) { return ""; }
  const school = schoolMap[settings.school] || {};
  const lines: string[] = [];
  lines.push("[通书择日]");
  lines.push(`流派：${school.label || settings.school}`);
  if (school.needs && school.needs.event) { lines.push(`用事：${settings.event || "—"}`); }
  lines.push(`用事日期：${ymd}`);

  lines.push("");
  if (settings.school === "donggong") {
    lines.push(...donggongSection(settings, ymd));
  } else {
    const fn = SECTION_BUILDERS[settings.school];
    lines.push(...(fn ? fn(settings, ymd, ui || {}) : ["（该流派待实现）"]));
  }

  const monthLines = monthTableSection(settings, ymd);
  if (monthLines.length) {
    lines.push("");
    lines.push(...monthLines);
  }

  lines.push("");
  lines.push("[方法说明]");
  lines.push(`${school.note || ""}`);
  lines.push("通书择日须与老黄历日课、坐向、主事年命合参；本地历算引擎推得。");
  return lines.join("\n");
}

// —— 各法 section 注册（董公在 buildTongshuSnapshotText 内直连；其余在此登记）——
registerTongshuSection("qimen", (_settings, ymd) => {
  const { y, m, d } = parseYmd(ymd);
  const r = qimenDieShuDay({ y, m, d }) as QimenDieShuResult;
  const lines = [`日干支：${r.dayGZ}（裴晋公叠数法·出行择时）`];
  lines.push(`出行吉时：${r.bestHours.join("、") || "（本日无吉时，宜静守）"}`);
  r.rows.forEach((row) => { lines.push(`${row.hourZhi}时(${row.range})：叠数${row.sum}·${row.jx}${row.shi ? "　" + row.shi : ""}${row.jie ? "　解：" + row.jie : ""}`); });
  return lines;
});

registerTongshuSection("sanyuanliexiu", (settings, ymd) => {
  const { y, m, d, civilYear } = parseYmd(ymd);
  const r = civilSanyuanDay({ year: civilYear, month: m, day: d }) as SanyuanDayResult;
  const USE_FIELDS = ["建宅", "安葬", "修造", "造命"];
  const useField = settings.liexiuUse && USE_FIELDS.includes(settings.liexiuUse) ? settings.liexiuUse : "建宅";
  const lines: string[] = [];
  if (r.hitStars.length) {
    r.hitStars.forEach((s) => {
      lines.push(`⭐ 天帝加临（${s.hitInfo}）·制煞解厄百事吉`);
      USE_FIELDS.forEach((k) => { if (s[k]) { lines.push(`　${k}：${s[k]}`); } });
    });
  } else {
    lines.push("本日非天帝加临（古法仅天帝有节气定位：芒种+4日 / 大雪+3日；余十五曜精确加临须七政星历，本地不臆造）。");
    try {
      const points = civilSanyuanYearPoints(y) as SanyuanPoint[];
      const allPts = [...(civilSanyuanYearPoints(y - 1) as SanyuanPoint[]), ...points, ...(civilSanyuanYearPoints(y + 1) as SanyuanPoint[])];
      const base = civilJdnOfYmd(displayYear(y), m, d);
      let nearest: (SanyuanPoint & { diff: number }) | null = null;
      allPts.forEach((pt) => {
        const date = parseCivilInputDate(pt.ymd);
        if (!date) return;
        const diff = civilJdnOfYmd(date.year, date.month, date.day) - base;
        if (!nearest || Math.abs(diff) < Math.abs(nearest.diff)) { nearest = { ...pt, diff }; }
      });
      if (nearest) {
        const n = nearest as SanyuanPoint & { diff: number };
        lines.push(`最近天帝加临：${n.ymd}（${n.info}，${n.diff === 0 ? "即今日" : (n.diff > 0 ? `${n.diff} 天后` : `${-n.diff} 天前`)}）`);
      }
      if (points.length) {
        lines.push(`${displayYear(y)} 年天帝加临日：${points.map((pt) => `${pt.ymd}（${pt.info}）`).join("、")}`);
      }
    } catch { /* 引擎异常不阻断其余行 */ }
  }
  lines.push(`用事类：${useField} —— 十六吉曜该用事断语：`);
  r.stars.forEach((s) => { if (s[useField]) { lines.push(`　${s.name}：${s[useField]}`); } });
  return lines;
});

registerTongshuSection("wutu", (_settings, ymd) => {
  const { m, d, civilYear } = parseYmd(ymd);
  const r = civilWutuDay({ year: civilYear, month: m, day: d }) as WutuRow | null;
  const M = civilWutuMonth({ year: civilYear, month: m, day: d }) as WutuMonthResult;
  const lines: string[] = [];
  if (r) {
    lines.push(`日干支：${r.dayGZ}（农历${r.dayInMonth}日）`);
    lines.push(`乌兔值星：${r.star}（${r.jx === "good" ? "吉" : "凶"}）${r.isSun ? "·太阳值日上吉" : (r.isMoon ? "·太阴值日次吉" : "")}`);
  }
  if (M.shuoGZ) { lines.push(`月朔：${M.shuoGZ} 日起排`); }
  lines.push(`本月太阳日：${M.sunDays.map((x) => x.dayGZ).join("、") || "—"}`);
  lines.push(`本月太阴日：${M.moonDays.map((x) => x.dayGZ).join("、") || "—"}`);
  return lines;
});

registerTongshuSection("sanyuan", (settings, ymd, ui) => {
  const { y, m, d } = parseYmd(ymd);
  const D = xuankongDay({ y, m, d }, settings.mingYear) as XuankongDayResult;
  const lines: string[] = [];
  lines.push(`日课四柱：年${D.year.gz}(${D.year.gua}·${D.year.wxNum}·${D.year.yun}运) 月${D.month.gz}(${D.month.gua}) 日${D.day.gz}(${D.day.gua}·${D.day.wxNum}·${D.day.yun}运)`);
  if (D.ming) { lines.push(`主事仙命：${D.ming.gz}（${D.ming.gua}·${D.ming.wxNum}）`); }
  lines.push(`宜用时辰（上吉+）：${D.bestHours.join("、") || "（本日无上吉时）"}`);
  const rows = Array.isArray(D.rows) ? D.rows : [];
  const autoRow = rows.find((x) => x && x.level && x.level.jx === "good") || rows[0];
  const hz = (ui && ui.hour) || (autoRow ? autoRow.hourZhi : "午");
  const full = xuankongForHour({ y, m, d, hourZhi: hz }, settings.mingYear) as XuankongHourResult;
  lines.push(`所选时辰日课（${hz}时）：${full.level.name}（时对日${full.wuji.timeVsDay || "—"}/月对日${full.wuji.monthVsDay || "—"}/年对日${full.wuji.yearVsDay || "—"}）${full.geju ? "·" + full.geju.name : ""}`);
  if (full.geju && full.geju.note) { lines.push(`格局注：${full.geju.note}`); }
  if (D.ming && full.dayVsMingRel) { lines.push(`日对仙命：${full.dayVsMingRel}`); }
  lines.push("坐向卦须六十四卦天圆图（源未载 24 山→64 卦，本法从缺）。");
  return lines;
});

export default buildTongshuSnapshotText;
