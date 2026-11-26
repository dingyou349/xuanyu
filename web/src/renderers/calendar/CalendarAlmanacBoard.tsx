import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { XQInput, XQSelect } from "../../components/xq-ui";
import { CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { AlmanacDayGods, AlmanacDayHours, AlmanacDaySummary } from "./AlmanacDayCard";
import { AlmanacDetailButton } from "./AlmanacDetailButton";
import { AlmanacMonthGrid } from "./AlmanacMonthGrid";
import { Solar } from "lunar-javascript";
import { ResultShell } from "../result-shell/ResultShell";
import { ResponsiveWorkbench } from "../../components/workbench/ResponsiveWorkbench";
import { TechniqueRail, TechniqueRailLayout, useTechniqueRail } from "../../components/workbench/TechniqueRail";
import { menuById, workbenchTabs } from "../../design/workbench";
import { WorkspaceChunk } from "../../components/WorkspaceChunk";
import { riziResultWorkspace } from "../../resultWorkspaceLoaders";
import { notFetched } from "../degradeCopy";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { shiftAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { saveCalendarTabSnapshot, saveMiscSnapshot } from "../../ai/original/misc/save";
import { buildNongliSnapshotText, utcZoneText, Week } from "../../ai/original/misc/nongliSnapshot";
import { buildTongshuSnapshotText } from "../../ai/original/misc/tongshuSnapshot";
import { buildHuangliSnapshotText } from "../../platform/calendar/huangliSnapshot.js";
import { buildMonthCalendar, calendarMonthRequest, getReferenceCalendarMonth, requestReferenceCalendarMonth } from "../../platform/calendar/monthCalendar";
import { astroYear, civilJdnOfYmd, civilMonthDays, displayYear, formatCivilDate, parseCivilInputDate } from "../../platform/calendar/civilCalendar.js";
import { civilSanyuanDay, civilSanyuanYearPoints, civilWutuDay, civilWutuMonth, civilYearAuspicious } from "../../platform/calendar/civilTongshu.js";
import { qimenYearGuaFor, qimenYearGuaForMonthDay, type QimenYearGuaInfo } from "../../platform/calendar/qimenYearGua";
import { donggongDay } from "../../platform/calendar/tongshu/donggong.js";
import { qimenDieShuDay } from "../../platform/calendar/tongshu/qimenDieShu.js";
import { xuankongDay, xuankongForHour } from "../../platform/calendar/tongshu/xuankong.js";
import {
  TONGSHU_SCHOOLS,
  TONGSHU_SCHOOL_MAP,
  LIEXIU_USE_OPTIONS,
  getTongshuOptionsKey,
  schoolNeeds,
} from "../../platform/calendar/tongshuSchools.js";
import { EVENT_CATEGORIES, TONGSHU_TERMS, TONGSHU_TERM_CATEGORIES, yongshiVerdict } from "../../platform/calendar/tongshuData.js";
import { GANZHI_60 } from "../../platform/fengshui/fengshuiData.js";
import { loadTongshuSettings, saveTongshuSettings, type TongshuSettings } from "../../platform/calendar/tongshuSettings";
export { loadTongshuSettings, saveTongshuSettings } from "../../platform/calendar/tongshuSettings";
import "./calendar-p4.css";

const RiziDayPanel = riziResultWorkspace.Component;

/**
 * 老黄历 / 通书择日 / 年度吉凶榜 / 农历（原版 CalendarMain 四页签的移动端承接）。
 *
 * 全部由原版星阙 Windows `components/calendar/*.js` 的逐字副本在本地计算；
 * 金标由原版文件独立执行生成（175 组、19 函数，见 calendar-original-source-parity.test.ts）。
 *
 * 通书择日五派（T10 接线）不再用自写常量，而是消费原版注册表
 * `platform/calendar/tongshuSchools.js` 的 `TONGSHU_SCHOOLS` / `schoolNeeds` / `LIEXIU_USE_OPTIONS` /
 * `DEFAULT_TONGSHU_SETTINGS` / `getTongshuOptionsKey`：
 *   · needs.event      → 「用事」下拉（原版 TONGSHU_TERMS 六类用事），董公断语按 `yongshiVerdict` 判宜忌；
 *   · needs.liexiuUse  → 「用事类」（三垣列宿 建宅/修造/安葬/造命 断语高亮）；
 *   · needs.mingYear   → 「主事仙命年」（六十甲子；三元玄空日课用）。
 * 参数控件显隐完全由注册表 `needs` 驱动，选择项按 `getTongshuOptionsKey` 持久化到 localStorage。
 *
 * 农历与老黄历月历共用本地历法接口。老黄历的宜忌、建除、时辰仍由通书日课引擎计算。
 */
const ALMANAC_TABS = workbenchTabs(menuById("calendar")).map(({ id, label }) => ({ value: id, label }));
const YEAR_EVENT_CATEGORIES: Array<{ key: string; label: string; sensitive?: boolean }> = EVENT_CATEGORIES;
const DEFAULT_YEAR_CATEGORIES = YEAR_EVENT_CATEGORIES.filter((category) => !category.sensitive);

/** 原版三元玄空/奇门叠数均为十二时辰（此前移动端只排子卯午酉四时辰）。 */
const ALL_HOUR_BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

function ymdOf(y: number, m: number, d: number): string {
  return formatCivilDate(astroYear(y), m, d);
}

/** 月历采用历史纪年；lunar-javascript 接收天文年，并需补齐公元前的展示。 */
function calendarDay(y: number, m: number, d: number, hour: number) {
  const engineYear = astroYear(y);
  const result = buildHuangliDay(engineYear, m, d, hour);
  if (y > 1) return result;
  const lunar = Solar.fromYmdHms(engineYear, m, d, hour, 0, 0).getLunar();
  if (y > 0 && lunar.getYear() > 0) return result;
  const lunarYear = displayYear(lunar.getYear());
  const digits = "〇一二三四五六七八九";
  const lunarText = lunarYear < 0
    ? `公元前${String(-lunarYear).split("").map((digit) => digits[Number(digit)]).join("")}年${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`
    : result.lunar.text;
  return Object.defineProperties({}, {
    ...Object.getOwnPropertyDescriptors(result),
    input: { value: { ...result.input, y }, enumerable: true, writable: true, configurable: true },
    solar: { value: { ...result.solar, ymd: ymdOf(y, m, d) }, enumerable: true, writable: true, configurable: true },
    lunar: { value: { ...result.lunar, text: lunarText }, enumerable: true, writable: true, configurable: true },
  }) as typeof result;
}

/** 保留原日号；目标月没有该日时，取下一个有效日或月末。 */
function dayInMonth(y: number, m: number, d: number): number {
  const days = civilMonthDays(y, m);
  if (!days.length) return 1;
  return days.find((day) => day >= d) ?? days[days.length - 1];
}

/** 月份加减与网格使用相同的民用历，避免 JS Date 把早期年份当成 19xx。 */
function shiftMonth(y: number, m: number, delta: number, d: number): { y: number; m: number; d: number } {
  const monthIndex = astroYear(y) * 12 + m - 1 + delta;
  const ny = displayYear(Math.floor(monthIndex / 12));
  const nm = ((monthIndex % 12) + 12) % 12 + 1;
  return { y: ny, m: nm, d: dayInMonth(ny, nm, d) };
}

function parseParams(params: any) {
  const raw = String(params?.date || "").trim();
  const match = /^([+-]?\d{1,6})[-/](\d{1,2})[-/](\d{1,2})$/.exec(raw);
  const [y, m, d] = match ? match.slice(1).map(Number) : [NaN, NaN, NaN];
  const now = new Date();
  const era = Number(params?.ad ?? params?.options?.ad);
  const year = Number.isInteger(y) && y ? (y > 0 && era < 0 ? -y : y) : now.getFullYear();
  const month = Number.isInteger(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1;
  const day = Number.isInteger(d) && d >= 1 ? d : now.getDate();
  const suppliedHour = params?.hour == null || params.hour === "" ? NaN : Number(params.hour);
  const timeMatch = /^(\d{1,2}):\d{2}(?::\d{2})?$/.exec(String(params?.time ?? "").trim());
  const timeHour = timeMatch ? Number(timeMatch[1]) : NaN;
  const hour = [suppliedHour, timeHour].find((value) => Number.isInteger(value) && value >= 0 && value <= 23) ?? 12;
  return {
    y: year,
    m: month,
    d: dayInMonth(year, month, day),
    hour,
  };
}

const NO_DATA = "未取数";
const cellStyle: React.CSSProperties = { padding: "3px 6px", borderTop: "1px dashed var(--xy-border)", fontSize: 11.5 };

const noteStyle: React.CSSProperties = { fontSize: 11.5, lineHeight: 1.7, color: "var(--xy-text-muted)" };

/** 通书流派按注册表 needs 渲染参数控件（event / liexiuUse / mingYear 三类）。 */
function TongshuControls({ settings, onChange }: { settings: TongshuSettings; onChange: (patch: Partial<TongshuSettings>) => void }) {
  const needs: any = schoolNeeds(settings.school);
  return (
    <>
      <div className="pd-tool-group calendar-school-field">
        <span className="pd-label">通书法</span>
        <XQSelect ariaLabel="通书择日法" value={settings.school}
          onChange={(school) => onChange({ school })}
          options={TONGSHU_SCHOOLS.map((s: any) => ({ value: s.key, label: s.label }))} />
      </div>
      {needs.event ? (
        <div className="pd-tool-group">
          <span className="pd-label">用事</span>
          <XQSelect ariaLabel="通书用事" value={settings.event}
            onChange={(event) => onChange({ event })}
            groups={TONGSHU_TERM_CATEGORIES.map((cat: string) => ({
              header: cat,
              options: (TONGSHU_TERMS[cat] || []).map((t: any) => ({ value: t.name, label: t.name })),
            }))} />
        </div>
      ) : null}
      {needs.liexiuUse ? (
        <div className="pd-tool-group">
          <span className="pd-label">用事类</span>
          <XQSelect ariaLabel="通书用事类" value={settings.liexiuUse}
            onChange={(liexiuUse) => onChange({ liexiuUse })}
            options={LIEXIU_USE_OPTIONS} />
        </div>
      ) : null}
      {needs.mingYear ? (
        <div className="pd-tool-group">
          <span className="pd-label">主事仙命年</span>
          <XQSelect ariaLabel="通书命主生年" value={settings.mingYear}
            onChange={(mingYear) => onChange({ mingYear })}
            options={GANZHI_60.map((gz: string) => ({ value: gz, label: gz }))} />
        </div>
      ) : null}
    </>
  );
}

/** 六爻卦象（原版 GuaChartDiv 的等价轻量版）：yao[0] 为初爻，自下而上绘制。 */
function GuaYaoChart({ yao }: { yao: number[] | null }) {
  if (!yao || yao.length !== 6) return null;
  const width = 40;
  const lineHeight = 3;
  const gap = 3;
  const height = 6 * lineHeight + 5 * gap;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="奇门年卦卦象"
      style={{ flex: "0 0 auto", color: "var(--xy-gold)" }}>
      {[...yao].reverse().map((v, i) => {
        const top = i * (lineHeight + gap);
        return v === 1 ? (
          <rect key={i} x={0} y={top} width={width} height={lineHeight} fill="currentColor" />
        ) : (
          <g key={i} fill="currentColor">
            <rect x={0} y={top} width={17} height={lineHeight} />
            <rect x={23} y={top} width={17} height={lineHeight} />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * 奇门年卦：真实卦名 + 原版 /gua/desc 释文。
 * 点击展开「卦象与卦义」（原版 clickYearGua → GuaChartDiv + desc 外链）；
 * 年表查不到 → null 显式缺省；卦名在而释文缺（原版「离」即如此）→ 只给卦名。
 */
function QimenYearGuaBlock({ info }: { info: QimenYearGuaInfo | null }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [info?.year, info?.name]);
  if (!info) {
    return (
      <div className="calendar-p4-missing">
        奇门年卦：未取数（该年不在年卦表 1–10230 内；本机不伪造）
      </div>
    );
  }
  if (!info.desc && !info.yao) {
    return <div className="calendar-p4-qimen-yeargua">奇门年卦：{info.name}（释文未取数）</div>;
  }
  return (
    <div className="calendar-p4-qimen-yeargua">
      <ShadcnButton unstyled type="button" className="calendar-p4-qimen-yeargua-toggle" aria-expanded={open}
        onClick={() => setOpen((v) => !v)}>
        奇门年卦：{info.name}
      </ShadcnButton>
      {open ? (
        <div className="calendar-p4-qimen-yeargua-panel" aria-label="奇门年卦卦象与卦义">
          <GuaYaoChart yao={info.yao} />
          <div className="calendar-p4-qimen-yeargua-text">
            <strong>{info.name}{info.guaname ? `（${info.guaname}）` : ""}</strong>
            {info.guaCi ? <span>卦辞：{info.guaCi}</span> : null}
            {info.desc ? (
              info.url ? (
                <a href={info.url} target="_blank" rel="noreferrer">{info.desc}</a>
              ) : (
                <span>{info.desc}</span>
              )
            ) : (
              <span className="calendar-p4-missing">释文未取数（数据源无此卦名条目；仅列卦名）</span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

type AlmanacView = "nongli" | "huangli" | "tongshu" | "year" | "rizi";

function directoryCalendarView(view?: string): AlmanacView | undefined {
  if (view === "nongli" || view === "huangli" || view === "tongshu" || view === "rizi") return view;
}

export function CalendarAlmanacBoard({ chart, initialView, zeriMode = false, selectedDate, onSelectionChange, onSelectView, actions }: {
  chart?: any;
  initialView?: string;
  zeriMode?: boolean;
  selectedDate?: string;
  onSelectionChange?: (selection: { date: string; hour: number; day: any }) => void;
  onSelectView?: (view: string) => void;
  actions?: ReactNode;
}) {
  const initial = parseParams(chart?.params);
  const rail = useTechniqueRail(ALMANAC_TABS.length);
  const targetView = zeriMode ? undefined : directoryCalendarView(initialView);
  const [view, setView] = useState<AlmanacView>(
    targetView ?? (chart?.kind === "nongli" ? "nongli" : "huangli"),
  );
  const [riziVisited, setRiziVisited] = useState(targetView === "rizi");
  const nongliDetails = useRef<HTMLElement>(null);
  const huangliDetails = useRef<HTMLElement>(null);
  const huangliHours = useRef<HTMLElement>(null);
  const tongshuDetails = useRef<HTMLElement>(null);
  const showDayReadings = view === "huangli" || zeriMode;
  const [y, setY] = useState(initial.y);
  const [m, setM] = useState(initial.m);
  const [d, setD] = useState(initial.d);
  const [yearDraft, setYearDraft] = useState(String(initial.y));
  const [dateStep, setDateStep] = useState<AstroCivilStep>(targetView === "tongshu" ? "1d" : "1mo");
  useEffect(() => {
    if (!targetView) return;
    setView(targetView);
    if (targetView === "rizi") setRiziVisited(true);
    setDateStep(targetView === "tongshu" ? "1d" : "1mo");
  }, [targetView]);
  useEffect(() => { setYearDraft(String(y)); }, [y]);
  const [hour, setHour] = useState(initial.hour);
  const [settings, setSettings] = useState<TongshuSettings>(() => loadTongshuSettings());
  const [yearCategory, setYearCategory] = useState("marriage");
  const [yearBoardOpened, setYearBoardOpened] = useState(false);
  const [includeBurial, setIncludeBurial] = useState(false);
  const yearCategories = includeBurial ? YEAR_EVENT_CATEGORIES : DEFAULT_YEAR_CATEGORIES;
  /** 通书·奇门叠数当前选中时辰（原版中栏点时辰→右栏诗解）。 */
  const [qimenHour, setQimenHour] = useState<string | null>(null);
  useEffect(() => { setQimenHour(null); }, [settings.school, y, m, d]);

  const day = useMemo(() => calendarDay(y, m, d, hour), [y, m, d, hour]);
  const ymd = ymdOf(y, m, d);
  const selectionCallback = useRef(onSelectionChange);
  selectionCallback.current = onSelectionChange;
  useEffect(() => {
    selectionCallback.current?.({ date: ymd, hour, day });
  }, [ymd, hour, day]);
  useEffect(() => {
    if (!selectedDate || selectedDate === ymd) return;
    const selected = parseCivilInputDate(selectedDate);
    if (!selected) return;
    setY(selected.year); setM(selected.month); setD(selected.day);
    // The controlled date only changes for an external pick or an acknowledged local change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate]);

  // 通书设置持久化：含日期在内的 getTongshuOptionsKey 口径
  useEffect(() => { saveTongshuSettings(settings, ymd); }, [settings, ymd]);
  // 通书设置键（原版 getTongshuOptionsKey 口径）：日期/用事/用事类/仙命年任一变动即重算。
  const tongshuKey = useMemo(() => getTongshuOptionsKey({ ...settings, date: ymd }), [settings, ymd]);

  const tongshu = useMemo(() => {
    if (view !== "tongshu") return null;
    const school: any = TONGSHU_SCHOOL_MAP[settings.school] || {};
    const kind = school?.label || settings.school;
    const needs: any = schoolNeeds(settings.school);
    const engineYear = astroYear(y);
    try {
      switch (settings.school) {
        case "qimen":
          return { kind, school, needs, value: qimenDieShuDay({ y: engineYear, m, d }) };
        case "sanyuanliexiu":
          return { kind, school, needs, value: civilSanyuanDay({ year: y, month: m, day: d }) };
        case "wutu":
          return { kind, school, needs, value: { day: civilWutuDay({ year: y, month: m, day: d }), month: civilWutuMonth({ year: y, month: m, day: d }) } };
        case "sanyuan":
          return {
            kind, school, needs,
            value: {
              day: xuankongDay({ y: engineYear, m, d }, settings.mingYear),
              hours: ALL_HOUR_BRANCHES.map((hourZhi) => ({ hourZhi, result: xuankongForHour({ y: engineYear, m, d, hourZhi }, settings.mingYear) })),
            },
          };
        default:
          return { kind, school, needs, value: donggongDay({ y: engineYear, m, d }) };
      }
    } catch (error) {
      return { kind, school, needs, error: error instanceof Error ? error.message : String(error) };
    }
    // tongshuKey 已覆盖 settings/日期，故只依赖它即可保证按键重算
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, tongshuKey, y, m, d, settings.school, settings.mingYear]);

  /** 董公：用事宜忌（原版 yongshiVerdict 真值）+ 断语/三煞方/吉凶星。 */
  const donggongVerdict = useMemo(() => {
    if (view !== "tongshu" || settings.school !== "donggong") return null;
    try {
      return yongshiVerdict(day, settings.event) as any;
    } catch {
      return null;
    }
  }, [view, settings.school, settings.event, day]);

  /** 通书·奇门叠数十二时辰（原版 QimenPanes；行点击→右侧诗解）。 */
  const qimenRows: any[] = useMemo(() => {
    if (view !== "tongshu" || settings.school !== "qimen") return [];
    const value = (tongshu as any)?.value;
    return Array.isArray(value?.rows) ? value.rows : [];
  }, [view, settings.school, tongshu]);
  const qimenActive = qimenRows.find((row) => row.hourZhi === qimenHour)
    || qimenRows.find((row) => row.jx === "吉")
    || qimenRows[0]
    || null;

  /** 三垣列宿：天帝加临点位与最近加临（跨 y-1/y/y+1 三年；原版同算法）。 */
  const liexiuContext = useMemo(() => {
    if (view !== "tongshu" || settings.school !== "sanyuanliexiu") return null;
    try {
      const pointsOf = (yy: number) => civilSanyuanYearPoints(yy) as any[];
      const engineYear = astroYear(y);
      const points = pointsOf(engineYear);
      const all = [...pointsOf(engineYear - 1), ...points, ...pointsOf(engineYear + 1)];
      const sel = civilJdnOfYmd(y, m, d);
      let nearest: any = null;
      all.forEach((p: any) => {
        const date = parseCivilInputDate(p.ymd);
        if (!date) return;
        const diff = civilJdnOfYmd(date.year, date.month, date.day) - sel;
        if (!nearest || Math.abs(diff) < Math.abs(nearest.diff)) nearest = { ...p, diff };
      });
      return { points, nearest };
    } catch {
      return null;
    }
  }, [view, settings.school, y, m, d]);

  const showMonth = view === "nongli" || view === "huangli";
  const { zone, lon, longitude } = chart?.params || {};
  const monthRequest = useMemo(() => calendarMonthRequest(y, m, { zone, lon, longitude }), [y, m, zone, lon, longitude]);
  const [monthStatus, setMonthStatus] = useState<{ request: typeof monthRequest; failed: boolean } | null>(null);
  const [monthAttempt, setMonthAttempt] = useState(0);
  const referenceMonth = getReferenceCalendarMonth(monthRequest)?.result;
  const monthFailed = monthStatus?.request === monthRequest && monthStatus.failed;
  useEffect(() => {
    if (!showMonth || getReferenceCalendarMonth(monthRequest)) return;
    let current = true;
    requestReferenceCalendarMonth(monthRequest).then(
      () => { if (current) setMonthStatus({ request: monthRequest, failed: false }); },
      () => { if (current) setMonthStatus({ request: monthRequest, failed: true }); },
    );
    return () => { current = false; };
  }, [showMonth, monthRequest, monthAttempt]);

  const offlineMonth = useMemo(() => {
    if (!showMonth || referenceMonth) return null;
    try {
      return buildMonthCalendar(y, m);
    } catch {
      return null;
    }
  }, [showMonth, referenceMonth, y, m]);
  const calendarMonth = referenceMonth || offlineMonth;
  const nongliDay = view === "nongli" ? calendarMonth?.days.find((row) => row.date === ymd) : undefined;
  const nongliGua = useMemo(() => nongliDay ? qimenYearGuaForMonthDay(nongliDay) : null, [nongliDay]);

  /**
   * 老黄历月历网格（原版 HuangLiMain 中栏）：与农历网格同一真历法排布，
   * 每格叠加当日 **真实** 日课（buildHuangliDay）与乌兔值星（wutuForDate）。
   * 单格失败只让该格显式缺省，不伪造。
   */
  const huangliMonth = useMemo(() => {
    if (view !== "huangli" || !calendarMonth) return null;
    try {
      const days = calendarMonth.days.map((row) => {
        const date = parseCivilInputDate(row.date);
        let hd: any = null;
        let wt: any = null;
        // 网格只取日级真值（原版 dayExtra 同口径，正午 12 点）；选中日卡片才按时辰输入。
        if (date) {
          try { hd = calendarDay(date.year, date.month, date.day, 12); } catch { hd = null; }
          try { wt = civilWutuDay({ year: date.year, month: date.month, day: date.day }); } catch { wt = null; }
        }
        return { ...row, hd, wt };
      });
      return { ...calendarMonth, days };
    } catch {
      return null;
    }
  }, [view, calendarMonth]);

  /** 通书·董公中栏：本月逐日值日（原版 DonggongMonth，真 donggongDay + yongshiVerdict）。 */
  const donggongMonth = useMemo(() => {
    if (view !== "tongshu" || settings.school !== "donggong") return null;
    try {
      return civilMonthDays(y, m).map((dd) => {
        const dayRow: any = calendarDay(y, m, dd, 12);
        return {
          d: dd,
          ymd: ymdOf(y, m, dd),
          r: donggongDay({ y: astroYear(y), m, d: dd }) as any,
          yv: yongshiVerdict(dayRow, settings.event) as any,
        };
      });
    } catch {
      return null;
    }
  }, [view, settings.school, settings.event, y, m]);

  const yearBoard = useMemo(() => {
    if (view !== "year") return null;
    try {
      return { ok: true as const, value: civilYearAuspicious(y, { events: yearCategories.map(({ key }) => key), topN: 12 }) };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : String(error) };
    }
  }, [view, y, yearCategories]);

  const lunar = day?.lunar;
  /** 奇门年卦：年表真值 + /gua/desc 释文（离线逐字移植；无效/表外年份 → null）。 */
  const yearGua = useMemo(() => qimenYearGuaFor({ y, m, d, hour }), [y, m, d, hour]);
  const yearList = yearBoard?.ok ? (yearBoard.value as any)[yearCategory] : null;

  // AI 快照：序列化当日原版黄历真实结果（宜忌/吉神凶煞/时辰吉凶）；
  // 通书与年度榜视图附上对应视图的真实结果（超长截断，不改写）。
  useEffect(() => {
    if (!day) return;
    // 持久化模块快照（原版 HuangLiMain / TongshuMain 的 saveModuleAISnapshot）：
    // huangli 用随包原版 buildHuangliSnapshotText（「显示什么就导出什么」），tongshu 用逐字移植的
    // buildTongshuSnapshotText；两者同时按原版 calendar 别名写 calendar-huangli / calendar-tongshu。
    try {
      if (!zeriMode) {
        const huangliText = buildHuangliSnapshotText(day, yearBoardOpened ? { yearTop: { year: y } } : undefined) as string;
        if (huangliText) saveCalendarTabSnapshot("huangli", huangliText, { tab: "huangli", ymd, builder: "buildHuangliSnapshotText" });
      }
    } catch { /* 快照失败不阻断页面 */ }
    if (view === "tongshu") {
      try {
        const tongshuText = buildTongshuSnapshotText(
          { school: settings.school, event: settings.event, liexiuUse: settings.liexiuUse, mingYear: settings.mingYear },
          ymd,
        );
        if (tongshuText) saveCalendarTabSnapshot("tongshu", tongshuText, { tab: "tongshu", ymd, school: settings.school, builder: "buildTongshuSnapshotText" });
      } catch { /* 快照失败不阻断页面 */ }
    }
    const clipped = (text: string, max = 1800) =>
      text.length > max ? `${text.slice(0, max)}…（截断）` : text;
    const lines = [
      `公历：${day.solar.ymd} 星期${day.solar.week}；农历：${lunar.text}（${lunar.yearGZ}年 ${lunar.monthGZ}月 ${lunar.dayGZ}日 · 属${lunar.shengxiao}）${lunar.jieqi ? `；节气：${lunar.jieqi}${lunar.jieqiTime ? ` ${lunar.jieqiTime}` : ""}` : ""}`,
      `建除：${day.jianchu.name}（${day.jianchu.jx === "good" ? "吉" : "凶"}）；黄黑道：${day.huanghei.dao}·${day.huanghei.shen}；星宿：${day.xiu.name}（${day.xiu.xiang}·${day.xiu.luck}）；六曜：${day.liuyao}；九星：${day.nineStar?.name || "未取数"}；冲煞：冲${day.chong?.desc || "未取数"} 煞${day.chong?.sha || "未取数"}`,
      `宜：${(day.yi || []).join("、") || "无"}`,
      `忌：${(day.ji || []).join("、") || "无"}`,
      `吉神：${(day.jishen || []).join("、") || "无"}；凶煞：${(day.xiongsha || []).join("、") || "无"}`,
      `彭祖百忌：${day.pengzu ? `${day.pengzu.gan}；${day.pengzu.zhi}` : "未取数"}；胎神：${day.tai || "未取数"}；日禄：${day.lu || "未取数"}；纳音：${day.nayin || "未取数"}；喜神${day.positions?.xi || "未取数"} 福神${day.positions?.fu || "未取数"} 财神${day.positions?.cai || "未取数"}；阳贵${day.positions?.yangGui || "未取数"} 阴贵${day.positions?.yinGui || "未取数"}`,
      `时辰吉凶（${(day.times || []).length} 时辰）：`,
      ...((day.times || []) as any[]).map((t) =>
        `· ${t.ganzhi}时 ${t.range} ${t.tianshen} ${t.luck}｜宜 ${(t.yi || []).join("、") || "无"}；忌 ${(t.ji || []).join("、") || "无"}；冲${t.chong} 煞${t.sha}`),
      ...(day.yearGods
        ? [`年神：太岁 ${day.yearGods.yearGanZhi}（${day.yearGods.taisui?.dir || "未取数"}）· 岁破 ${day.yearGods.suipo?.zhi || "未取数"}（${day.yearGods.suipo?.dir || "未取数"}）· 三煞 ${day.yearGods.sansha?.ju || "未取数"}`]
        : []),
      ...(view === "tongshu" && tongshu && !("error" in tongshu) && tongshu.value !== undefined
        ? [`通书·${tongshu.kind}：${clipped(JSON.stringify(tongshu.value))}`]
        : []),
      ...(view === "year" && yearBoard?.ok && Array.isArray(yearList?.list)
        ? [
            "",
            "[年度吉日榜]",
            `年度吉日榜·${yearCategory}（前 12 条）：`,
            ...yearList.list.map((row: any) =>
              `· ${row.ymd} 星期${row.week} 农历${row.lunar} ${row.ganzhi} 建除${row.jianchu} ${row.xiu} ${row.huangdao} 评分${row.score}｜${(row.reasons || []).map((r: any) => `${r.t === "good" ? "＋" : "－"}${r.text}`).join("；")}`),
          ]
        : []),
    ];
    const snapshotId = zeriMode ? "zeri.huangli" : "calendar.huangli";
    return registerAiSnapshot(snapshotId, () => ({
      id: snapshotId,
      title: "老黄历当日宜忌",
      text: lines.join(String.fromCharCode(10)),
    }));
  }, [day, lunar, view, tongshu, yearBoard, yearList, yearCategory, yearBoardOpened, y, zeriMode]);

  // AI 快照 · `calendar` 键（原版 NongLiMain 的农历月历页）：
  // 与界面共用月历和所选日；迟到的响应无法覆盖当前月份。
  useEffect(() => {
    if (view !== "nongli" || !calendarMonth) return;
    const text = buildNongliSnapshotText({
      date: { format: () => monthRequest.date.slice(0, -3), zone: referenceMonth ? monthRequest.zone : undefined },
      lon: referenceMonth ? monthRequest.lon : undefined,
      days: calendarMonth.days,
      dateSelected: nongliDay && { ...nongliDay, qimengYearGua: nongliGua?.name },
      yearGua: nongliGua?.desc ? { guaName: nongliGua.name, desc: nongliGua.desc } : undefined,
      offline: !referenceMonth,
    });
    if (!text) return undefined;
    saveMiscSnapshot("calendar", text, {
      tab: "nongli",
      view: "nongli",
      ymd,
      builder: "buildNongliSnapshotText",
      source: referenceMonth ? "calendar/month" : "offline",
    });
    return registerAiSnapshot("calendar.nongli", () => ({
      id: "calendar.nongli",
      title: "农历月历（月历 / 选中日）",
      text,
    }));
  }, [view, calendarMonth, referenceMonth, monthRequest, nongliDay, nongliGua, ymd]);

  const updateSettings = (patch: Partial<TongshuSettings>) => setSettings((prev) => ({ ...prev, ...patch }));
  const commitYear = () => {
    const next = Number(yearDraft);
    if (!yearDraft.trim() || !Number.isSafeInteger(next) || next === 0 || Math.abs(next) > 999999) {
      setYearDraft(String(y));
      return;
    }
    setY(next);
    setD((current) => dayInMonth(next, m, current));
    setYearDraft(String(next));
  };
  const availableDays = civilMonthDays(y, m);
  const selectDate = (value: unknown) => {
    const date = parseCivilInputDate(value);
    if (!date) return false;
    setY(date.year); setM(date.month); setD(date.day);
    return true;
  };
  const selectToday = () => {
    try { selectDate(chartZoneCurrentCivil(new Date(), monthRequest.zone).date); }
    catch { selectDate(chartZoneCurrentCivil(new Date(), "+08:00").date); }
  };
  const changeView = (value: AlmanacView) => {
    setView(value);
    setDateStep(value === "tongshu" ? "1d" : "1mo");
    if (value === "year") setYearBoardOpened(true);
    if (value === "rizi") setRiziVisited(true);
  };
  const selectSubtechnique = (value: string) => {
    const nextView = directoryCalendarView(value);
    if (!nextView || nextView === view) return;
    changeView(nextView);
    onSelectView?.(nextView);
  };
  const selectedTab = view === "year" ? "huangli" : view;

  const toolbar = (
    <div data-workbench-settings="" className="horosa-pd-toolbar calendar-p4-toolbar" aria-label="黄历设置" data-calendar-view={view}>
        {zeriMode && <div className="pd-tool-group calendar-p4-view-group">
          <span className="pd-label">视图</span>
          <XQSelect ariaLabel="黄历视图" value={view} onChange={changeView} options={[
            { value: "huangli", label: "老黄历" }, { value: "year", label: "年度吉凶榜" },
          ]} />
        </div>}
        {view === "tongshu" && <div className="calendar-school-controls" data-options={Object.keys(schoolNeeds(settings.school)).length > 0 || undefined}
          role="group" aria-label="通书流派参数">
          <TongshuControls settings={settings} onChange={updateSettings} />
        </div>}
        {view !== "rizi" && view !== "year" && <>
        <div className="pd-tool-group">
          <span className="pd-label">年</span>
          <XQInput aria-label="黄历年" type="number" value={yearDraft}
            onChange={(e) => setYearDraft(e.target.value)} onBlur={commitYear}
            onKeyDown={(e) => { if (e.key === "Enter") commitYear(); else if (e.key === "Escape") setYearDraft(String(y)); }}
            className="calendar-p4-year-input" />
        </div>
        <div className="pd-tool-group">
          <span className="pd-label">月</span>
          <XQSelect ariaLabel="黄历月" value={m} onChange={(next) => {
            setM(next);
            setD((current) => dayInMonth(y, next, current));
          }} options={Array.from({ length: 12 }, (_, index) => ({ value: index + 1, label: String(index + 1) }))} />
        </div>
        <div className="pd-tool-group">
          <span className="pd-label">日</span>
          <XQSelect ariaLabel="黄历日" value={d} onChange={(next) => {
            if (availableDays.includes(next)) setD(next);
          }} options={availableDays.map((day) => ({ value: day, label: String(day) }))} />
        </div>
        {view === "huangli" && <div className="pd-tool-group">
          <span className="pd-label">时辰</span>
          <XQInput aria-label="黄历时辰" type="number" min={0} max={23} value={hour} onChange={(e) => setHour(Number(e.target.value))} className="calendar-p4-hour-input" />
        </div>}
        <CivilTimeStepper label="黄历" step={dateStep}
          stepOptions={view === "tongshu" ? ["1y", "1mo", "1d"] : ["1y", "1mo"]}
          onStepChange={setDateStep}
          onShift={(direction) => {
            try { selectDate(shiftAstroCivilTime(ymd, "12:00:00", dateStep, direction).date); } catch { /* 保留当前有效日期 */ }
          }}
          onNow={selectToday}
          nowAriaLabel="黄历此刻" onApply={commitYear} applyAriaLabel="黄历确定" />
        </>}
        {view === "year" && (
          <>
          <ShadcnButton size="sm" onClick={() => changeView("huangli")} variant="outline" type="button" aria-label="返回老黄历">
            <ArrowLeft aria-hidden="true" data-icon="inline-start" />返回老黄历
          </ShadcnButton>
          <div className="pd-tool-group calendar-p4-year-controls">
            <span className="pd-label">事项</span>
            <XQSelect ariaLabel="年度吉凶事项" value={yearCategory} onChange={setYearCategory}
              options={yearCategories.map(({ key, label }) => ({ value: key, label }))} />
          </div>
          <label className="calendar-p4-burial-toggle">含丧葬 <Switch size="sm" checked={includeBurial} onCheckedChange={(next) => {
            setIncludeBurial(next);
            if (!next && yearCategory === "burial") setYearCategory("marriage");
          }} /></label>
          </>
        )}
        {actions}
      </div>
  );

  const monthSource = !referenceMonth && (
    <div className="calendar-p4-month-source">
      <span role="status">{monthFailed ? "历法服务暂不可用 · 离线月历（北京时间）" : "正在更新本地历法 · 当前为离线月历"}</span>
      {monthFailed && <ShadcnButton type="button" size="sm" variant="outline" onClick={() => {
        setMonthStatus(null);
        setMonthAttempt((previous) => previous + 1);
      }}>重试月历</ShadcnButton>}
    </div>
  );

  const monthHeading = (headerActions?: ReactNode) => (
    <div className="calendar-p4-board-head calendar-month-heading">
      <div className="calendar-month-title">
        <h3>{y} 年 {m} 月</h3>
        {view === "nongli" && referenceMonth && <span className="calendar-p4-context">{utcZoneText(monthRequest.zone)} · {monthRequest.lon}</span>}
      </div>
      <div className="calendar-month-navigation">
        <div className="calendar-month-step" role="group" aria-label="月历换月">
          {([[-1, "上月", ChevronLeft], [1, "下月", ChevronRight]] as const).map(([delta, label, Icon]) => (
            <ShadcnButton key={label} size="icon-sm" variant="outline" type="button" aria-label={label} title={label}
              onClick={() => { const next = shiftMonth(y, m, delta, d); setY(next.y); setM(next.m); setD(next.d); }}>
              <Icon aria-hidden="true" />
            </ShadcnButton>
          ))}
        </div>
        {headerActions}
      </div>
    </div>
  );

  const monthPanel = view === "huangli" && (
    <section className="calendar-p4-board" aria-label="老黄历月历">
            {zeriMode ? <div className="calendar-p4-board-head">
              <strong>{y} 年 {m} 月</strong>
              <div className="calendar-p4-nav">
                <ShadcnButton size="sm" onClick={() => { const n = shiftMonth(y, m, -1, d); setY(n.y); setM(n.m); setD(n.d); }} variant="outline" type="button">« 上月</ShadcnButton>
                <ShadcnButton size="sm" onClick={selectToday} variant="outline" type="button">今日</ShadcnButton>
                <ShadcnButton size="sm" onClick={() => { const n = shiftMonth(y, m, 1, d); setY(n.y); setM(n.m); setD(n.d); }} variant="outline" type="button">下月 »</ShadcnButton>
                <ShadcnButton size="sm" onClick={() => changeView("year")} variant="outline" type="button">年度吉日榜</ShadcnButton>
              </div>
            </div> : monthHeading(<ShadcnButton size="sm" onClick={() => changeView("year")} variant="outline" type="button">年度吉日榜</ShadcnButton>)}
            {huangliMonth ? (
              <AlmanacMonthGrid month={huangliMonth} label="老黄历月历" selected={ymd} onSelect={selectDate}
                readings={({ hd, wt }) => {
                  if (!hd) return <span className="calendar-p4-cell-missing">未取数</span>;
                  const jc = hd.jianchu?.jx === "good" ? "is-good" : hd.jianchu?.jx === "bad" ? "is-bad" : "is-neutral";
                  const yellow = hd.tianshen?.type === "黄道";
                  const yiText = hd.yi?.length ? `宜 ${hd.yi.slice(0, 2).join("·")}` : hd.ji?.length ? `忌 ${hd.ji.slice(0, 2).join("·")}` : "";
                  return <>
                    <span className="calendar-p4-cell-meta">
                      <span className={`calendar-p4-jc ${jc}`}>{hd.jianchu?.name}</span>
                      <span className={yellow ? "is-good" : "is-bad"}>{yellow ? "黄" : "黑"}</span>
                      <span>{hd.xiu?.name}</span>
                      {wt && <span className={wt.jx === "good" ? "is-good" : "is-bad"}>{wt.star}{wt.isMoon ? "☾" : ""}</span>}
                    </span>
                    {yiText && <span className="calendar-p4-cell-yiji">{yiText}</span>}
                  </>;
                }} />
            ) : <p role="alert" className="calendar-p4-alert">本月历法暂不可用。</p>}
            {monthSource}

            {!zeriMode && <AlmanacDetailButton target={huangliDetails}>查看当日日课</AlmanacDetailButton>}
          </section>
  );

  const dayPanel = showDayReadings && (
    <AlmanacDaySummary day={day} ref={huangliDetails}><QimenYearGuaBlock info={yearGua} /></AlmanacDaySummary>
  );
  const dayGods = showDayReadings && <AlmanacDayGods day={day} />;
  const sidePanel = showDayReadings && (
    <AlmanacDayHours day={day} ref={huangliHours}>{zeriMode && dayGods}</AlmanacDayHours>
  );

  const yearPanel = view === "year" && yearBoard && (
        <section className="calendar-p4-board" aria-label="年度吉日榜">
          <div className="calendar-p4-board-head"><strong>{y} 年度黄道吉日榜</strong></div>
          {!yearBoard.ok ? <p role="alert" style={{ color: "var(--xy-danger)", fontSize: 12 }}>{yearBoard.error}</p> : (
            
              <SharedTable density="compact" wrap className="horosa-pd-pixel-table calendar-year-table" aria-label="年度吉凶榜">
                <thead><tr><th scope="col">日期</th><th>星期</th><th>农历</th><th>干支</th><th>建除</th><th>星宿</th><th>黄道</th><th scope="col">评分</th><th>依据</th></tr></thead>
                <tbody>{(yearList?.list || []).map((row: any) => {
                  const reasons = (row.reasons || []).map((r: any) => `${r.t === "good" ? "＋" : "－"}${r.text}`).join("；");
                  return (
                  <tr
                    key={row.ymd}
                    onClick={() => {
                      if (selectDate(row.ymd)) changeView("huangli");
                    }}
                    title="跳转该日老黄历"
                    style={{ cursor: "pointer" }}
                  >
                    <th scope="row"><ShadcnButton variant="ghost" size="sm" type="button" className="calendar-p4-year-date">{row.ymd}</ShadcnButton>
                      <span className="calendar-ranking-mobile">星期{row.week} · {row.lunar} · {row.ganzhi} · {row.jianchu} · {row.xiu} · {row.huangdao}</span>
                      <span className="calendar-ranking-mobile">{reasons}</span>
                    </th>
                    <td>{row.week}</td>
                    <td>{row.lunar}</td>
                    <td>{row.ganzhi}</td>
                    <td>{row.jianchu}</td>
                    <td>{row.xiu}</td>
                    <td>{row.huangdao}</td>
                    <td style={{ color: row.score >= 8 ? "var(--xy-success)" : row.score <= 4 ? "var(--xy-danger)" : "var(--xy-text)" }}>{row.score}</td>
                    <td className="calendar-year-reasons">{reasons}</td>
                  </tr>
                  );
                })}</tbody>
              </SharedTable>
            
          )}
        </section>
      );

  return (
    <ResultShell
      kind="calendar"
      ariaLabel="老黄历与通书择日"
      style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}
      title="农历 · 老黄历 · 通书择日"
      state={{ empty: !chart, emptyText: notFetched("真实本命盘（chart）与择日参数") }}
    >
      {zeriMode && <ResponsiveWorkbench title="黄历择日" className="calendar-zeri-responsive"
        workspaceLabel="黄历月历工作区" overlayClassName="calendar-zeri-overlay"
        desktopStageFirst preserveStage settings={toolbar}
        stage={<div className="calendar-zeri-stage">{view === "huangli" ? monthPanel : yearPanel}</div>}
        details={<div className="calendar-zeri-details">{dayPanel}{sidePanel}</div>}
        detailsLabel="日课" showDetails={view === "huangli"} />}

      {!zeriMode && <Tabs unstyled className="calendar-p4-tabs-root" value={selectedTab} orientation={rail.orientation} onValueChange={selectSubtechnique}>
        <TechniqueRailLayout placement={rail.placement} navigation={<TechniqueRail layout={rail}
          label="黄历视图" value={selectedTab} items={ALMANAC_TABS} onSelect={selectSubtechnique}
          onReselect={view === "year" ? selectSubtechnique : undefined} testId="technique-subtabs" />}>
        {view !== "rizi" && <TabsContent value={selectedTab} className="calendar-p4-tab-content">
      {toolbar}

      {view === "nongli" && (
        <div aria-label="农历月历" className="calendar-reading-layout calendar-p4-nongli-layout">
          <section className="calendar-p4-board" aria-label="农历月历主区">
            {monthHeading()}
            {calendarMonth
              ? <AlmanacMonthGrid month={calendarMonth} label="农历整月网格" selected={ymd} onSelect={selectDate} />
              : <p role="alert" className="calendar-p4-alert">本月历法暂不可用。</p>}
            {monthSource}
            {nongliDay && <AlmanacDetailButton target={nongliDetails}>查看所选日期</AlmanacDetailButton>}
          </section>
          {nongliDay && <section className="calendar-p4-day calendar-p4-nongli-detail" aria-label="选中日农历详情" ref={nongliDetails} tabIndex={-1}>
            <div className="calendar-p4-nongli-heading">
              <span className="calendar-p4-context">{nongliDay.date} · {Week[nongliDay.dayOfWeek]}</span>
              <h3>{nongliDay.year}年{nongliDay.leap ? "闰" : ""}{nongliDay.month}{nongliDay.day}</h3>
            </div>
            <dl className="calendar-p4-pillar-grid">
              {([
                ["年柱", nongliDay.yearJieqi], ["月柱", nongliDay.monthGanZi],
                ["日柱", nongliDay.dayGanZi], ["时柱", nongliDay.time],
              ]).map(([label, value]) => <div key={label}>
                <dt>{label}</dt><dd>{value}</dd>
              </div>)}
            </dl>
            <p className="calendar-p4-context">月干支按{referenceMonth ? "当地" : "北京时间"}正午是否跨节计算</p>
            <dl className="calendar-p4-nongli-facts">
              {nongliDay.yearNaying && <div><dt>年纳音</dt><dd>{nongliDay.yearNaying}</dd></div>}
              {nongliDay.chef && <div><dt>节候</dt><dd>{[nongliDay.jiedelta, nongliDay.chef].filter(Boolean).join("，")}</dd></div>}
              {nongliDay.jieqi && <div>
                <dt>{nongliDay.jieqi}</dt><dd>{nongliDay.jieqiTime}</dd>
                {nongliDay.jieqiJdn ? <dd className="calendar-p4-context">儒略日 {nongliDay.jieqiJdn}</dd> : null}
              </div>}
              {nongliDay.moonTime && <div>
                <dt>{nongliDay.dayInt === 1 ? "朔月" : nongliDay.dayInt === 15 ? "望月" : "月相"}</dt>
                <dd>{nongliDay.date} {nongliDay.moonTime}</dd>
                {nongliDay.moonJdn ? <dd className="calendar-p4-context">儒略日 {nongliDay.moonJdn}</dd> : null}
              </div>}
            </dl>
            <QimenYearGuaBlock info={nongliGua} />
          </section>}
        </div>
      )}

      {view === "huangli" && day && (
        <div className="calendar-reading-layout calendar-p4-workbench" aria-label="老黄历工作台">
          {monthPanel}
          <div className="calendar-day-reading">{dayPanel}{dayGods}<AlmanacDetailButton target={huangliHours}>查看时辰吉凶</AlmanacDetailButton></div>
          {sidePanel}
        </div>
      )}

      {view === "tongshu" && tongshu && (
        <div className="calendar-tongshu">
          <header className="calendar-tongshu-heading">
          <h4>
            {tongshu.kind} · {ymd}
          </h4>
          {tongshu.school?.note && <p className="calendar-p4-context">{tongshu.school.note}</p>}
          </header>
          {tongshu.error ? <p role="alert" style={{ color: "var(--xy-danger)" }}>{tongshu.error}</p> : (
            <>
              {/* 董公：用事宜忌（yongshiVerdict 真值）+ 断语/金神七煞/三吉星/三煞方 */}
              {settings.school === "donggong" ? (
                <section aria-label="董公用事宜忌" className="calendar-p4-day calendar-tongshu-reading">
                  <h5>当日宜忌</h5>
                  <div style={{ color: donggongVerdict?.level === "yi" ? "var(--xy-success)" : !donggongVerdict || donggongVerdict.level === "neutral" ? "var(--xy-text-secondary)" : "var(--xy-danger)" }}>
                    {!donggongVerdict ? "用事宜忌未取数" : donggongVerdict.level === "yi"
                      ? `本日通书宜「${settings.event}」（宜 ${(donggongVerdict.hits || []).join("、")}）`
                      : donggongVerdict.level === "ji"
                        ? `本日通书忌「${settings.event}」（忌 ${(donggongVerdict.hits || []).join("、")}）`
                        : donggongVerdict.level === "conflict"
                          ? `本日通书对「${settings.event}」宜忌相冲（命中 ${(donggongVerdict.hits || []).join("、")}）——按凶优先，慎用`
                          : `本日通书于「${settings.event}」无明确宜忌，参酌董公断语与建除`}
                  </div>
                  <div style={{ color: (tongshu.value as any)?.verdict?.level === "good" ? "var(--xy-success)" : "var(--xy-danger)" }}>
                    {(tongshu.value as any)?.verdict?.text || NO_DATA}
                  </div>
                  {(tongshu.value as any)?.jinshen?.hit ? (
                    <div style={{ color: "var(--xy-danger)" }}>金神七煞：{(tongshu.value as any).jinshen.full} 值日，诸事忌之。</div>
                  ) : null}
                  {(tongshu.value as any)?.sanxing ? (
                    <div style={{ color: "var(--xy-success)" }}>三吉星：{(tongshu.value as any).sanxing} 值日，最吉。</div>
                  ) : null}
                  <div>三煞方：{((tongshu.value as any)?.sansha?.dir || "—")}（{(((tongshu.value as any)?.sansha?.zhi || []) as string[]).join("")}）忌修造动土</div>
                  <details className="calendar-tongshu-verdict" aria-label="董公断语">
                    <summary>董公断语</summary>
                    <p>{(tongshu.value as any)?.text || "未取数"}</p>
                  </details>
                  {((tongshu.value as any)?.notes || []).map((n: string, i: number) => <div key={i} style={noteStyle}>{n}</div>)}
                </section>
              ) : null}
              {/* 原版 DonggongMonth：本月逐日值日，点击换日（真实 donggongDay + yongshiVerdict） */}
              {settings.school === "donggong" && donggongMonth ? (
                <section className="calendar-p4-board calendar-tongshu-stage" aria-label="董公本月逐日">
                  <div className="calendar-p4-board-head"><h5>本月逐日</h5></div>
                  <div className="calendar-p4-tongshu-month">
                  {donggongMonth.map((row) => (
                    <ShadcnButton variant="ghost" size="field"
                      key={row.ymd}
                      type="button"
                      aria-label={`董公 ${row.ymd}`}
                      aria-pressed={row.ymd === ymd}
                      className={`calendar-p4-trow${row.ymd === ymd ? " is-active" : ""}`}
                      onClick={() => setD(row.d)}
                    >
                      <span className="calendar-p4-trow-d">{row.d}</span>
                      <span>{row.r.dayGZ}</span>
                      <span>{row.r.jianchu}{row.r.zhi}日</span>
                      {row.yv?.level === "yi" ? <span className="is-good">宜{settings.event}</span> : null}
                      {row.yv?.level === "ji" ? <span className="is-bad">忌{settings.event}</span> : null}
                      {row.yv?.level === "conflict" ? <span className="is-bad">{settings.event}·宜忌相冲</span> : null}
                      {row.r.jinshen?.hit ? <span className="is-bad">金神七煞</span> : null}
                      {row.r.sanxing ? <span className="is-good">{row.r.sanxing}</span> : null}
                    </ShadcnButton>
                  ))}
                  </div>
                </section>
              ) : null}

              {/* 奇门叠数：十二时辰叠数/吉凶/诗（出行择时） */}
              {settings.school === "qimen" ? (
                <>
                <section aria-label="奇门叠数十二时辰" className="calendar-p4-board calendar-tongshu-stage">
                  <div className="calendar-p4-board-head"><h5>十二时辰</h5>
                    {qimenActive && <AlmanacDetailButton target={tongshuDetails}>查看时辰详解</AlmanacDetailButton>}
                  </div>
                  <p className="calendar-tongshu-summary">{(tongshu.value as any)?.dayGZ}日 · 吉时：{
                    Array.isArray((tongshu.value as any)?.bestHours) && (tongshu.value as any).bestHours.length
                      ? (tongshu.value as any).bestHours.join("、") : "本日无吉时，宜静守"
                  }</p>
                  
                    <SharedTable density="compact" wrap aria-label="奇门叠数时辰表" className="calendar-qimen-table">
                      <thead><tr><th>时辰</th><th>时间</th><th>叠数</th><th>吉凶</th><th>诗曰</th></tr></thead>
                      <tbody>{qimenRows.map((row: any) => (
                        <tr
                          key={row.hourZhi}
                          onClick={() => setQimenHour(row.hourZhi)}
                          style={{
                            cursor: "pointer",
                            background: row.hourZhi === qimenActive?.hourZhi ? "var(--xy-accent-soft)" : undefined,
                          }}
                        >
                          <td style={cellStyle}><ShadcnButton type="button" variant="ghost" size="xs" className="calendar-p4-table-select" aria-label={`选择${row.hourZhi}时`}
                            aria-pressed={row.hourZhi === qimenActive?.hourZhi}
                            onClick={(event) => { event.stopPropagation(); setQimenHour(row.hourZhi); }}>{row.hourZhi}</ShadcnButton></td>
                          <td style={cellStyle}>{row.range}</td>
                          <td style={cellStyle}>{row.sum}</td>
                          <td style={{ ...cellStyle, color: row.jx === "吉" ? "var(--xy-success)" : "var(--xy-danger)" }}>{row.jx}</td>
                          <td style={cellStyle}>{row.shi || "—"}</td>
                        </tr>
                      ))}</tbody>
                    </SharedTable>
                </section>
                  {qimenActive ? (
                    <section className="calendar-p4-day calendar-tongshu-reading" aria-label="奇门叠数时辰详解" ref={tongshuDetails} tabIndex={-1}>
                      <h5>{qimenActive.hourZhi}时 · {qimenActive.range}</h5>
                      <p className="calendar-tongshu-summary">叠数 {qimenActive.sum} · {qimenActive.jx}</p>
                      <div>诗曰：{qimenActive.shi || "（原书此数无诗）"}</div>
                      <div>解：{qimenActive.jie || "（原书此数缺解）"}</div>
                      {qimenActive.note ? <div>注：{qimenActive.note}</div> : null}
                    </section>
                  ) : null}
                </>
              ) : null}

              {/* 三垣列宿：天帝加临 + 最近加临 + 年点位 + 十六吉曜（按用事类高亮） */}
              {settings.school === "sanyuanliexiu" ? (
                <>
                <section aria-label="三垣列宿" className="calendar-p4-day calendar-tongshu-reading">
                  <h5>天帝加临</h5>
                  {(((tongshu.value as any)?.hitStars || []) as any[]).length ? (
                    (((tongshu.value as any).hitStars) as any[]).map((s: any) => (
                      <div key={s.name} style={{ color: "var(--xy-success)" }}> {s.name}值日（{s.hitInfo}）· 制煞解厄百事吉</div>
                    ))
                  ) : (
                    <div>
                      本日非天帝加临。{liexiuContext?.nearest ? <>最近加临：<b>{liexiuContext.nearest.ymd}</b>（{liexiuContext.nearest.info}，{liexiuContext.nearest.diff === 0 ? "即今日" : liexiuContext.nearest.diff > 0 ? `${liexiuContext.nearest.diff}天后` : `${-liexiuContext.nearest.diff}天前`}）。</> : null}
                    </div>
                  )}
                  <div>用事类「{settings.liexiuUse}」· 吉曜断语（{(((tongshu.value as any)?.stars || []) as any[]).filter((s: any) => s[settings.liexiuUse]).length} 曜）</div>
                  <div className="calendar-tongshu-summary">{y} 年天帝加临日</div>
                  {liexiuContext?.points?.length ? (
                    <div className="calendar-p4-points">
                      {liexiuContext.points.map((p: any) => (
                        <ShadcnButton key={p.ymd} type="button" size="sm" variant="outline" onClick={() => selectDate(p.ymd)}>
                          {p.ymd} {p.name}
                        </ShadcnButton>
                      ))}
                    </div>
                  ) : NO_DATA}
                </section>
                <section className="calendar-p4-board calendar-tongshu-stage">
                  <div className="calendar-p4-board-head"><h5>十六吉曜</h5></div>
                    <SharedTable density="compact" wrap aria-label="三垣列宿十六吉曜">
                      <thead><tr style={{ opacity: 0.7 }}><th style={cellStyle}>吉曜</th><th style={cellStyle}>说明</th><th style={cellStyle}>{settings.liexiuUse} 断语</th></tr></thead>
                      <tbody>{(((tongshu.value as any)?.stars || []) as any[]).map((s: any) => (
                        <tr key={s.name}>
                          <td style={cellStyle}>{s.name}</td>
                          <td style={cellStyle}>{s.desc || "—"}</td>
                          <td style={{ ...cellStyle, color: s[settings.liexiuUse] ? "var(--xy-gold)" : "var(--xy-text-muted)" }}>{s[settings.liexiuUse] || "—"}</td>
                        </tr>
                      ))}</tbody>
                    </SharedTable>
                </section>
                </>
              ) : null}

              {/* 天元乌兔：月朔 + 太阳日/太阴日 + 逐日值星 */}
              {settings.school === "wutu" ? (
                <>
                <section aria-label="天元乌兔" className="calendar-p4-day calendar-tongshu-reading">
                  <h5>本日值星</h5>
                  <p className="calendar-tongshu-summary">{((tongshu.value as any)?.day?.star) || NO_DATA}（{((tongshu.value as any)?.day?.jx === "good") ? "吉" : ((tongshu.value as any)?.day?.jx === "bad" ? "凶" : "—")}）</p>
                  <dl className="calendar-p4-nongli-facts">
                    <div><dt>月朔</dt><dd>{((tongshu.value as any)?.month?.shuoGZ) || "—"}日</dd></div>
                    <div><dt>太阳日</dt><dd>{(((tongshu.value as any)?.month?.sunDays || []) as any[]).map((x: any) => x.dayGZ).join("、") || "—"}</dd></div>
                    <div><dt>太阴日</dt><dd>{(((tongshu.value as any)?.month?.moonDays || []) as any[]).map((x: any) => x.dayGZ).join("、") || "—"}</dd></div>
                  </dl>
                </section>
                <section className="calendar-p4-board calendar-tongshu-stage">
                  <div className="calendar-p4-board-head"><h5>逐日值星</h5></div>
                    <SharedTable density="compact" wrap aria-label="乌兔逐日值星">
                      <thead><tr style={{ opacity: 0.7 }}><th style={cellStyle}>日</th><th style={cellStyle}>干支</th><th style={cellStyle}>值星</th><th style={cellStyle}>吉凶</th></tr></thead>
                      <tbody>{(((tongshu.value as any)?.month?.rows || []) as any[]).map((row: any) => (
                        <tr
                          key={row.ymd}
                          onClick={() => { selectDate(row.ymd); }}
                          style={{ cursor: "pointer", background: row.ymd === ymd ? "var(--xy-accent-soft)" : undefined }}
                        >
                          <td style={cellStyle}><ShadcnButton type="button" variant="ghost" size="xs" className="calendar-p4-table-select" aria-label={`选择日期 ${row.ymd}`}
                            aria-pressed={row.ymd === ymd}
                            onClick={(event) => { event.stopPropagation(); selectDate(row.ymd); }}>{row.dayInMonth}</ShadcnButton></td>
                          <td style={cellStyle}>{row.dayGZ}</td>
                          <td style={cellStyle}>{row.star}{row.isSun ? "（太阳·上吉）" : row.isMoon ? "（太阴·次吉）" : ""}</td>
                          <td style={{ ...cellStyle, color: row.jx === "good" ? "var(--xy-success)" : "var(--xy-danger)" }}>{row.jx === "good" ? "吉" : "凶"}</td>
                        </tr>
                      ))}</tbody>
                    </SharedTable>
                </section>
                </>
              ) : null}

              {/* 三元玄空：日课与四时辰（仙命年由 needs.mingYear 控件提供） */}
              {settings.school === "sanyuan" ? (
                <>
                <section aria-label="三元玄空日课" className="calendar-p4-day calendar-tongshu-reading">
                  <h5>当日日课</h5>
                  <div>主事仙命年：{settings.mingYear}（六十甲子；四化/仙命同字段）</div>
                  <div>
                    本日四柱：{(tongshu.value as any)?.day?.year?.gz || "—"}年 {(tongshu.value as any)?.day?.month?.gz || "—"}月 {(tongshu.value as any)?.day?.day?.gz || "—"}日
                    {" "}· 仙命 {(tongshu.value as any)?.day?.ming?.gz || "未取数"}
                  </div>
                  <p className="calendar-tongshu-summary">上吉时辰：{Array.isArray((tongshu.value as any)?.day?.bestHours) && (tongshu.value as any).day.bestHours.length ? (tongshu.value as any).day.bestHours.join("、") : "本日无上吉时辰"}</p>
                </section>
                <section className="calendar-p4-board calendar-tongshu-stage">
                  <div className="calendar-p4-board-head"><h5>十二时辰</h5></div>
                    <SharedTable density="compact" wrap aria-label="三元玄空十二时辰">
                      <thead><tr style={{ opacity: 0.7 }}><th style={cellStyle}>时辰</th><th style={cellStyle}>时柱</th><th style={cellStyle}>卦运</th><th style={cellStyle}>日课吉凶</th></tr></thead>
                      <tbody>{(((tongshu.value as any)?.day?.rows || []) as any[]).map((row: any) => (
                        <tr key={row.hourZhi}>
                          <td style={cellStyle}>{row.hourZhi}</td>
                          <td style={cellStyle}>{row.timeGZ || "—"}</td>
                          <td style={cellStyle}>{row.timeGua ?? "—"}</td>
                          <td style={{ ...cellStyle, color: row.level?.jx === "good" ? "var(--xy-success)" : row.level?.jx === "bad" ? "var(--xy-danger)" : "var(--xy-text-secondary)" }}>{row.level?.name || NO_DATA}</td>
                        </tr>
                      ))}</tbody>
                    </SharedTable>
                    <h5>时辰详断</h5>
                    <SharedTable density="compact" wrap aria-label="三元玄空时辰详断">
                      <thead><tr style={{ opacity: 0.7 }}><th style={cellStyle}>时辰</th><th style={cellStyle}>时柱</th><th style={cellStyle}>格局</th><th style={cellStyle}>等级</th><th style={cellStyle}>日对仙命</th></tr></thead>
                      <tbody>{(((tongshu.value as any)?.hours || []) as any[]).map((h: any) => (
                        <tr key={h.hourZhi}>
                          <td style={cellStyle}>{h.hourZhi}</td>
                          <td style={cellStyle}>{h.result?.pillars?.time?.gz || "—"}</td>
                          <td style={cellStyle}>{h.result?.geju?.name || "—"}</td>
                          <td style={{ ...cellStyle, color: h.result?.level?.jx === "good" ? "var(--xy-success)" : h.result?.level?.jx === "bad" ? "var(--xy-danger)" : "var(--xy-text-secondary)" }}>{h.result?.level?.name || NO_DATA}</td>
                          <td style={cellStyle}>{h.result?.dayVsMingRel || "未取数"}</td>
                        </tr>
                      ))}</tbody>
                    </SharedTable>
                </section>
                </>
              ) : null}

            </>
          )}
        </div>
      )}

      {yearPanel}
        </TabsContent>}
        {riziVisited && <TabsContent value="rizi" keepMounted className="calendar-p4-tab-content">
          {actions}
          <WorkspaceChunk label="日子馆" loadingVariant="text"><RiziDayPanel active={view === "rizi"} /></WorkspaceChunk>
        </TabsContent>}
        </TechniqueRailLayout>
      </Tabs>}
    </ResultShell>
  );
}
