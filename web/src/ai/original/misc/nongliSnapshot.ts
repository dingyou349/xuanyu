/* [ported-misc] 星阙原版逐字移植 · 农历月历（NongLiMain）AI 快照（task-26）
 * 原版路径: components/calendar/NongLiMain.js（buildNongliSnapshotText / utcZoneText）+ msg/types.js（Week）
 * 原版 sha256: df7902483840496e3f4badc23334b735c55104a45e435aa98e9e0172c2b8ceb1
 * 归一化：
 *   1) 只提取两个纯函数（buildNongliSnapshotText / utcZoneText）与模块级 Week 表；
 *      原版 NongLiMain.js 是 antd 组件（19KB），组件本体不移植。
 *   2) Week 在原版是 `import { Week } from '../../msg/types'`，本仓无该模块 → 就地内联同一张表
 *      （键值与文案逐字一致，不改表达式）；
 *   3) 段头和 GFM 表头沿用原版，日期格式与历史纪年共用民用历解析。
 * 落库键: saveTechniqueSnapshot('calendar', text, { tab: 'nongli' })
 *   （对齐原版 NongLiMain.saveAISnapshot → saveModuleAISnapshot('calendar', text)；
 *     keys.ts 的 `calendar` 台账 impl 即本文件。）
 * 月历和选中日共用面板的历算结果。离线模式会在方法说明里注明日期和时刻口径。
 */
import { astroYear, formatCivilDate, parseCivilInputDate } from "../../../platform/calendar/civilCalendar.js";

/** 原版 `msg/types.js` 的 Week 表（键为 getDay() 的 0=周日…6=周六）。 */
export const Week: Record<string, string> = {
  "0": "周日",
  "1": "周一",
  "2": "周二",
  "3": "周三",
  "4": "周四",
  "5": "周五",
  "6": "周六",
};

/** 原版 en 日名之外的一日行（月历 / 选中日共用；字段全部来自真实结果，缺则省略）。 */
export interface NongliSnapshotDay {
  /** 公历时刻，可含公元前或五位年。 */
  birth?: string;
  dayOfWeek?: number | string;
  year?: string;
  month?: string;
  day?: string;
  dayInt?: number;
  leap?: boolean;
  yearNaying?: string;
  yearJieqi?: string;
  monthGanZi?: string;
  dayGanZi?: string;
  time?: string;
  jiedelta?: string;
  chef?: string;
  jieqi?: string;
  jieqiTime?: string;
  jieqiJdn?: number;
  moonTime?: string;
  moonJdn?: number;
  qimengYearGua?: string;
  date?: string;
}

export interface NongliSnapshotState {
  /** 原版 moment 形状：只用到 format('YYYY-MM') 与 zone */
  date?: { format?: (pattern: string) => string; zone?: number | string };
  lon?: string;
  days?: NongliSnapshotDay[];
  dateSelected?: NongliSnapshotDay | null;
  yearGua?: { desc?: string; guaName?: string } | null;
  offline?: boolean;
}

// AI 导出/挂载快照 builder（纯函数,jest 直测）。四同步:段头须与 aiExport preset('calendar') 逐字一致。
// 月历行只收与 days[0] 同月的项(days 可能带下月补位);字段均后端真值直引,不在前端重算。
export function buildNongliSnapshotText(state: NongliSnapshotState | null | undefined): string {
  const st: NongliSnapshotState = state || {};
  const days = Array.isArray(st.days) ? st.days : [];
  const lines: string[] = [];
  const dateOf = (day?: NongliSnapshotDay | null) => {
    const parsed = parseCivilInputDate(day?.date || day?.birth?.split(" ")[0]);
    return parsed ? formatCivilDate(astroYear(parsed.year), parsed.month, parsed.day) : "";
  };
  const monthOf = (day?: NongliSnapshotDay | null) => dateOf(day).slice(0, -3);
  const dayOf = (day?: NongliSnapshotDay | null) => dateOf(day).slice(-5);

  const queryMonth = st.date && st.date.format ? st.date.format("YYYY-MM") : (days[0] ? monthOf(days[0]) : "");
  lines.push("[起盘信息]");
  if (queryMonth) { lines.push(`查询月份：${queryMonth}`); }
  if (st.date && st.date.zone !== undefined && st.date.zone !== null && `${st.date.zone}` !== "") {
    lines.push(`时区：${utcZoneText(st.date.zone)}`); // [Q-271/ZC-29] zone 形如 +08:00(或小时数 8),此前拼成「东+08:00区」
  }
  if (st.lon) { lines.push(`历算经度：${st.lon}`); }

  if (days.length) {
    const curMonth = monthOf(days[0]);
    const rows = days.filter((d) => d && monthOf(d) === curMonth);
    if (rows.length) {
      lines.push("");
      lines.push("[当月月历]");
      lines.push("| 公历 | 星期 | 农历 | 日干支 | 节气/朔望 |");
      lines.push("| --- | --- | --- | --- | --- |");
      rows.forEach((d) => {
        let nl = `${d.day || ""}`;
        if (d.dayInt === 1) {
          nl = `${d.leap ? "闰" : ""}${d.month || ""}${d.day || ""}`;
        }
        const notes: string[] = [];
        if (d.jieqi) { notes.push(`${d.jieqi} ${d.jieqiTime || ""}`.trim()); }
        if (d.moonTime) {
          const mt = d.dayInt === 1 ? "朔" : (d.dayInt === 15 ? "望" : "月相");
          notes.push(`${mt} ${d.moonTime}`.trim());
        }
        lines.push(`| ${dayOf(d)} | ${Week[`${d.dayOfWeek}`] || ""} | ${nl} | ${d.dayGanZi || ""} | ${notes.join("；")} |`);
      });
    }
  }

  const sel = st.dateSelected;
  if (sel && sel.birth) {
    lines.push("");
    lines.push("[选中日详情]");
    lines.push(`公历：${sel.birth.split(" ")[0]} ${Week[`${sel.dayOfWeek}`] || ""}`);
    let selMonth = `${sel.month || ""}`;
    if (sel.leap) { selMonth = `闰${selMonth}`; }
    lines.push(`农历：${sel.year || ""}年${selMonth}${sel.day || ""}`);
    if (sel.yearNaying) { lines.push(`年纳音：${sel.yearNaying}`); }
    lines.push(`干支：${sel.yearJieqi || ""}年 ${sel.monthGanZi || ""}月 ${sel.dayGanZi || ""}日 ${sel.time || ""}时`);
    if (sel.jiedelta || sel.chef) { lines.push(`节候：${[sel.jiedelta, sel.chef].filter(Boolean).join("，")}`); }
    if (sel.jieqi) { lines.push(`节气：${sel.jieqi} ${sel.jieqiTime || ""}${sel.jieqiJdn ? `（jdn ${sel.jieqiJdn}）` : ""}`); }
    if (sel.moonTime) {
      const mt = sel.dayInt === 1 ? "朔月" : (sel.dayInt === 15 ? "望月" : "月相");
      lines.push(`${mt}：${sel.date || ""} ${sel.moonTime}${sel.moonJdn ? `（jdn ${sel.moonJdn}）` : ""}`);
    }
    if (sel.qimengYearGua) {
      const gua = st.yearGua;
      // [issue#74 同类] 卦名↔释文配对校验:clickDate 里 requestYearGua(异步) 与 saveAISnapshot
      // 同步背靠背,首版快照曾拼出「新卦名+旧卦释文」错配对;网络静默失败(requestYearGua 的
      // 空载荷守卫 return 不 setState)时第二版纠正不发生,错配恒留。释文只在与当前卦名配对
      // (guaName 随取数落档)时才拼;不配对=只出卦名,缺比错好。
      const descOk = gua && gua.desc && gua.guaName === sel.qimengYearGua;
      lines.push(`奇门年卦：${sel.qimengYearGua}${descOk ? `（${gua.desc}）` : ""}`);
    }
  }

  if (lines.length <= 1) {
    return "";
  }
  lines.push("");
  lines.push("[方法说明]");
  lines.push("月干支：以当天正午12点是否已跨节气决定归属月。");
  lines.push("年柱口径：干支年以节气（立春）为界；农历年月日以朔望月与置闰为准，两者并列显示。");
  lines.push(st.offline
    ? "离线月历采用北京时间计算，未提供本地历法服务的合朔与节候数据。"
    : "节气时刻按历算时区显示，合朔时刻按北京时间显示；jdn 为对应儒略日数。");
  return lines.join("\n");
}

// [Q-271/ZC-29] 时区文本:'+08:00' → 'UTC+08:00';小时数 8 / '8' / -5.5 → 'UTC+08:00' / 'UTC-05:30'
export function utcZoneText(zone: number | string | null | undefined): string {
  if (zone === undefined || zone === null || `${zone}` === "") { return "UTC"; }
  const str = `${zone}`.trim();
  if (/^[+-]\d{2}:\d{2}$/.test(str)) { return `UTC${str}`; }
  const n = Number(str);
  if (!Number.isFinite(n)) { return `UTC${str}`; }
  const sign = n < 0 ? "-" : "+";
  const abs = Math.abs(n);
  const hh = `${Math.floor(abs)}`.padStart(2, "0");
  const mm = `${Math.round((abs - Math.floor(abs)) * 60)}`.padStart(2, "0");
  return `UTC${sign}${hh}:${mm}`;
}
