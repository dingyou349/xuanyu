import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Solar } from "lunar-javascript";
import { parseDateParts } from "../../platform/qimen/dateStrSafe.js";
import { isLunarJsYearReliable } from "../../platform/yanqin/lunarDomainGuard.js";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { buildYanqinYanfaSnapshot } from "../../platform/yanqin/yanqinSnapshot.js";
import {
  YAO_TO_WUXING, DIZHI, DIZHI_TO_IDX, R_RING, mansionByIdx, YANQIN_12GONG_ZIWEI,
} from "../../platform/yanqin/yanqinConst.js";
import {
  castQinChart, qinKeByWuxing, wuxingOfMansion, monthQin, toutaiDu,
  ganzhiOfDay, yuanJiangOfDay, huangHeiDao, jianChu,
  dingjuRiqin, dingjuYueqin, dingjuNianqin, seasonOfMansionHead,
} from "../../platform/yanqin/yanqinEngine.js";
import {
  resolveWoBi, YANQIN_PRESETS, YANQIN_SCHOOL_OPTIONS, YANQIN_OPTION_META,
} from "../../platform/yanqin/yanqinSchools.js";
import {
  getYanqinSettings, setYanqinSchool, setYanqinSwitch, subscribeYanqin,
} from "../../platform/yanqin/yanqinStore.js";
import { STROKE_TO_YAO, STROKE_LABELS, chaiziChart, BAMEN } from "../../platform/yanqin/chaiziEngine.js";
import { XIUYAO_27, sanjiu, xiangXing, XIANGXING_MEANING } from "../../platform/yanqin/xiuyaoEngine.js";
import type { ArchiveRepository } from "../../archive/repository";
import { XianQinCaseArchive } from "./XianQinCaseArchive";
import { XianQinMainSections, type XianQinMainRequest } from "./XianQinMainSections";
import {
  buildXianQinCase, xianqinSaveBlocker, type XianQinCaseSnapshot,
} from "./xianqinCase";
import {
  ZHIRI_JIXIONG, SISHI_YIJI, SISHI_COLS, SUOBO_POSITIONS, SUOBO_DETAIL, QIZHENG_CHANGSHENG,
  FENLEI_ZHAN, ZHANDUAN_ZONGZE, TUNDAN_GE, TUNDAN_JUE_12ZHI, THIRTYSIX_XIHAO,
  KEYING_MIAOJUE, KEYING_PENDING,
} from "../../platform/yanqin/yanqinData.js";
import { ResultShell } from "../result-shell/ResultShell";
import { XQSelect } from "../../components/xq-ui/XQSelect";
import { XQSideSection } from "../../components/xq-ui/XQSideSection";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/tabs";

/**
 * 万化仙禽 · 演禽面板（原版 YanQinChart + YanQinControls + YanQinBranchPanel 三合一）。
 *
 * 引擎：src/platform/yanqin/*（原版 components/yanqin/*.js 逐字随包；纯历法引擎，零后端、
 * 无星历依赖）。左侧流派/互锁开关写共享 store（供 AI 快照等消费），中栏圆形演禽盘，
 * 右栏 盘/起禽/择日/占卜/投胎/定局/拆字/宿曜 子页签——数值全部现算，无一处写死。
 *
 * 未取数契约：缺时间（dateStr/timeStr 与 chart.params.date/time 皆无、或非法）→ 显式「未取数」；
 * 农历月（月禽/投胎/黄黑道建除月支）域内（AD1~9999）由 lunar-javascript 实算，域外（BC/万年后）
 * 需调用方经 `lunarMonth` prop 注入星历桥值，缺则显式「未取数」——绝不拿公历月冒充农历月。
 */
export interface XianQinPanelProps {
  chart?: any;
  dateStr?: string;
  timeStr?: string;
  gender?: any;
  /** 星历桥注入的农历月（1..12）；域外（lunar-javascript 可靠域外）必需，缺则相关项「未取数」。 */
  lunarMonth?: number | null;
  /** 初始子页签（默认 'zeri' 择日，同原版）。 */
  initialSub?: string;
  /** 测试注入本地档案库；生产缺省用全局 archiveRepository。 */
  repository?: ArchiveRepository;
  /** 供主命盘工作台嵌入八个演法页签。 */
  embedded?: boolean;
  onCaseChange?: (snapshot: XianQinCaseSnapshot | null) => void;
}

const BORDER = "var(--xy-border)";
const MUTED = "var(--xy-text-muted)";
const ACCENT = "var(--xy-accent)";
const TEXT = "var(--xy-text)";
const SUCCESS = "var(--xy-success)";
const WARNING = "var(--xy-warning)";
const DANGER = "var(--xy-danger)";
const WUXING_COLOR: Record<string, string> = {
  木: "var(--horosa-bazi-wood)", 火: "var(--horosa-bazi-fire)", 土: "var(--horosa-bazi-earth)",
  金: "var(--horosa-bazi-metal)", 水: "var(--horosa-bazi-water)",
};
const NATURE_COLOR: Record<string, string> = { 大吉: SUCCESS, 吉: SUCCESS, 半吉: SUCCESS, 半吉半凶: WARNING, 凶: DANGER, 大凶: DANGER };
const TONE_COLOR: Record<string, string> = { best: SUCCESS, good: SUCCESS, mid: WARNING, bad: DANGER, worst: DANGER };
const TONE_LABEL: Record<string, string> = { best: "极得地·大化吉", good: "得地·吉", mid: "平/视禽而定", bad: "失位·凶弱", worst: "极凶" };
const MONTHS = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];
const MISSING = "未取数";

const YANFA_CARD = `${INFO_CARD} mb-2 gap-1`;
const noteStyle: React.CSSProperties = { fontSize: 11, color: MUTED, lineHeight: 1.7 };
const kvStyle: React.CSSProperties = { fontSize: 12.5, lineHeight: 1.9, color: TEXT };
const dividerStyle: React.CSSProperties = { borderTop: `1px solid ${BORDER}`, margin: "6px 0" };
const chipRowStyle: React.CSSProperties = { display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "center" };
const chipStyle: React.CSSProperties = { display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12 };
const chipLabelStyle: React.CSSProperties = { color: MUTED, fontSize: 11 };
const pillStyle = (color: string): React.CSSProperties => ({
  padding: "1px 8px", borderRadius: 10, color, fontSize: 12, whiteSpace: "nowrap",
  background: `color-mix(in srgb, ${color} 7%, var(--xy-surface-raised))`,
});
const inputStyle: React.CSSProperties = { fontSize: 12, padding: "2px 6px", borderRadius: 6, border: `1px solid ${BORDER}`, background: "transparent", color: "inherit" };

function mod(n: number, m: number) { return ((n % m) + m) % m; }
function hourToBranch(h: number) { return Math.floor(((h + 1) % 24) / 2); }

/** 性别→1(男)/0(女)，兼容旧档案的数字、布尔值和文本。 */
function resolveMaleFlag(propGender: any, fieldGender: any) {
  let raw: any = 1;
  if (propGender !== undefined && propGender !== null) { raw = propGender; }
  else if (fieldGender && fieldGender.value !== undefined) { raw = fieldGender.value; }
  else if (fieldGender !== undefined && fieldGender !== null) { raw = fieldGender; }
  return mainGender(raw) === "female" ? 0 : 1;
}

function mainGender(value: any): "male" | "female" | null {
  const raw = value && typeof value === "object" ? value.value : value;
  if (raw === 1 || raw === true || ["1", "男", "male", "Male", "M"].includes(raw)) return "male";
  if (raw === 0 || raw === false || ["0", "女", "female", "Female", "F"].includes(raw)) return "female";
  return null;
}

function chip(label: string, mansion: any) {
  if (!mansion) {
    return (
      <span className="xq-chip" data-xq-chip={label} style={chipStyle} key={label}>
        <span style={chipLabelStyle}>{label}</span>
        <span style={{ ...pillStyle(MUTED), fontStyle: "italic" }}>{MISSING}</span>
      </span>
    );
  }
  return (
    <span className="xq-chip" data-xq-chip={label} style={chipStyle} key={label}>
      <span style={chipLabelStyle}>{label}</span>
      <span style={pillStyle(WUXING_COLOR[YAO_TO_WUXING[mansion.yao]] || MUTED)}>{mansion.name}</span>
    </span>
  );
}

/** 锁泊：本禽长生位起「山」，顺数至用时（原版同式）。 */
function suoboOf(mansion: any, timeBranchIdx: number) {
  if (!mansion) { return null; }
  const cs = QIZHENG_CHANGSHENG[mansion.yao];
  if (cs == null) { return null; }
  const pos = SUOBO_POSITIONS[mod(timeBranchIdx - DIZHI_TO_IDX[cs], 12)];
  return { pos, ...SUOBO_DETAIL[pos] };
}

/** 子页签（替代 antd Tabs：下划线式按钮条 + 仅激活项惰性渲染，行为与原版一致）。 */
function XqTabs({ items, defaultValue, value, onChange, render, label = "仙禽分册" }: {
  items: Array<{ key: string; label: string }>;
  defaultValue?: string;
  value?: string;
  onChange?: (k: string) => void;
  render: (key: string) => React.ReactNode;
  label?: string;
}) {
  const [inner, setInner] = useState<string>(defaultValue ?? items[0].key);
  const active = value !== undefined ? value : inner;
  const select = (k: string) => { if (value === undefined) { setInner(k); } onChange?.(k); };
  return (
    <Tabs unstyled value={active} onValueChange={select}>
      <TabsList unstyled activateOnFocus className="xianqin-subtabs" aria-label={label} style={{ display: "flex", flexWrap: "wrap", gap: 2, borderBottom: `1px solid ${BORDER}`, marginBottom: 8 }}>
        {items.map((it) => (
          <TabsTrigger unstyled
            key={it.key}
            value={it.key}
            style={{
              padding: "3px 10px", fontSize: 12, background: "transparent", border: "none",
              borderBottom: active === it.key ? `2px solid ${ACCENT}` : "2px solid transparent",
              color: active === it.key ? ACCENT : "inherit", cursor: "pointer",
              fontWeight: active === it.key ? 600 : 400,
            }}
          >
            {it.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {/* Keep the active renderer in the same React position: 星禽 and 运限
          share XianQinMainSections and its fetched result across a switch. */}
      <TabsContent unstyled keepMounted value={active}>{render(active)}</TabsContent>
      {items.filter((it) => it.key !== active).map((it) =>
        <TabsContent unstyled keepMounted key={it.key} value={it.key} />)}
    </Tabs>
  );
}

/** 轻量表格（替代原版 XQTable/antd Table，仅展示）。 */
function XqTable({ head, rows }: { head: string[]; rows: Array<Array<React.ReactNode>> }) {
  return (
    <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} style={{width: "100%"}}>
      <thead>
        <tr>
          {head.map((h, i) => (
            <th key={i} style={{textAlign: "left", color: MUTED, fontWeight: 500}}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j} >{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </SharedTable>
  );
}

// —— 圆形演禽盘（原版 YanQinChart 逐字逻辑；CSS 变量走本仓 token）——
const R_OUT = 150; const R_IN = 96; const R_LABEL = 122; const CX = 160; const CY = 160;
function polar(r: number, angDeg: number): [number, number] {
  const a = ((angDeg - 90) * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY + r * Math.sin(a)];
}
function branchAngle(idx: number) { return idx * 30; }

function YanQinChartSvg({ cast, me, they }: { cast: any; me: any; they: any }) {
  if (!cast || !cast.ziStart) { return null; }
  const ziIdx = cast.ziStart.idx;
  // 12 地支各一宿（子时正禽起，顺数）
  const cells = DIZHI.map((zhi: string, i: number) => ({ zhi, i, mansion: mansionByIdx(((ziIdx - 1 + i) % 28) + 1) }));
  const hourB = cast.hourBranch;
  const meName = me ? me.name : null;
  const theyName = they ? they.name : null;
  return (
    <svg viewBox="0 0 320 320" width="100%" style={{ maxWidth: 340, display: "block", margin: "0 auto" }} role="img" aria-label="圆形演禽盘">
      <circle cx={CX} cy={CY} r={R_OUT} fill="var(--xy-surface-raised)" stroke={BORDER} strokeWidth="1" />
      <circle cx={CX} cy={CY} r={R_IN} fill="var(--xy-surface)" stroke={BORDER} strokeWidth="1" />
      {cells.map((c: any) => {
        const a0 = branchAngle(c.i) - 15;
        const a1 = branchAngle(c.i) + 15;
        const [x0o, y0o] = polar(R_OUT, a0);
        const [x1o, y1o] = polar(R_OUT, a1);
        const [x0i, y0i] = polar(R_IN, a0);
        const [x1i, y1i] = polar(R_IN, a1);
        const [lx, ly] = polar(R_LABEL, branchAngle(c.i));
        const [zx, zy] = polar(R_IN - 12, branchAngle(c.i));
        const color = WUXING_COLOR[YAO_TO_WUXING[c.mansion.yao]] || MUTED;
        const isHour = c.i === hourB;
        const isMe = meName && c.mansion.name === meName;
        const isThey = theyName && c.mansion.name === theyName;
        const stroke = isMe ? SUCCESS : isThey ? DANGER : isHour ? ACCENT : "none";
        return (
          <g key={c.zhi}>
            <path
              d={`M${x0i},${y0i} L${x0o},${y0o} A${R_OUT},${R_OUT} 0 0 1 ${x1o},${y1o} L${x1i},${y1i} A${R_IN},${R_IN} 0 0 0 ${x0i},${y0i} Z`}
              fill={isHour ? ACCENT : "none"}
              fillOpacity={0.06}
              stroke={stroke} strokeWidth={isMe || isThey ? 2 : 1.5}
              strokeDasharray={isThey && !isMe ? "4 2" : undefined}
            />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="12" fill={color} fontWeight={isHour ? 700 : 500}>
              {c.mansion.name[0]}{c.mansion.name[2]}
            </text>
            <text x={zx} y={zy} textAnchor="middle" dominantBaseline="middle" fontSize="10" fill={MUTED}>{c.zhi}</text>
          </g>
        );
      })}
      <text x={CX} y={CY - 8} textAnchor="middle" fontSize="12" fill={TEXT}>{cast.ganzhi}日</text>
      <text x={CX} y={CY + 10} textAnchor="middle" fontSize="11" fill={MUTED}>{cast.yuan}元{cast.jiang}将</text>
      <text x={CX} y={CY + 27} textAnchor="middle" fontSize="10" fill={MUTED}>
        <tspan fill={SUCCESS}>我实线</tspan> · <tspan fill={DANGER}>彼虚线</tspan>
      </text>
    </svg>
  );
}

function YanQinChartCard({ cast, me, they }: { cast: any; me: any; they: any }) {
  const title = cast ? `圆形演禽盘 · ${DIZHI[cast.hourBranch]}时` : "圆形演禽盘";
  return (
    <Card size="sm" className={YANFA_CARD} data-inspector-section="">
      <SectionHeader title={title} titleAs="h4" />
      {cast ? <YanQinChartSvg cast={cast} me={me} they={they} /> : <div style={noteStyle}>{MISSING}：无起禽结果。</div>}
    </Card>
  );
}

/** 演法设置（原版 YanQinControls 同构）：流派 + 互锁开关，写共享 store。 */
export function YanfaControls({ settings, disabled = false }: { settings: any; disabled?: boolean }) {
  const [advOpen, setAdvOpen] = useState(false);
  const schoolOptions = settings.school === "custom"
    ? [...YANQIN_SCHOOL_OPTIONS, { value: "custom", label: "自定义" }]
    : !YANQIN_SCHOOL_OPTIONS.some((option: any) => option.value === settings.school) && YANQIN_PRESETS[settings.school]
      ? [...YANQIN_SCHOOL_OPTIONS, { value: settings.school, label: YANQIN_PRESETS[settings.school].label }]
      : YANQIN_SCHOOL_OPTIONS;
  return (
    <XQSideSection title="演法设置" collapsible={false} className="min-w-0">
      <XQSelect label="流派" value={settings.school === "custom" ? "custom" : settings.school}
        disabled={disabled} onChange={(value) => setYanqinSchool(value)}
        options={schoolOptions.map((option: any) => ({ value: option.value, label: option.label }))} />
      <div style={{ ...noteStyle, marginTop: 4 }}>{(YANQIN_PRESETS[settings.school] || {}).note || "自定义开关组合(已偏离预设)"}</div>
      {disabled ? <div style={noteStyle} role="status">已载入事盘：设置按存档显示；返回当前盘后可调整。</div> : null}
      <ShadcnButton variant="outline" size="sm"
        type="button"
        aria-expanded={advOpen}
        onClick={() => setAdvOpen(!advOpen)}
        className="mt-1.5 h-auto w-full whitespace-normal"
      >
        {advOpen ? "▾ 收起高级(互锁开关)" : `▸ 高级(我彼/位移/年月禽口诀…${YANQIN_OPTION_META.length} 开关)`}
      </ShadcnButton>
      {advOpen ? (
        <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 6 }}>
          {YANQIN_OPTION_META.map((opt: any) => (
            <XQSelect key={opt.key} label={opt.label} value={String(settings[opt.key])} disabled={disabled}
              onChange={(raw) => {
                const val: any = raw === "true" ? true : raw === "false" ? false : raw;
                setYanqinSwitch(opt.key, val);
              }} options={opt.options.map((option: any) => ({ value: String(option.value), label: option.label }))} />
          ))}
        </div>
      ) : null}
    </XQSideSection>
  );
}

interface Ft { year: number; month: number; day: number; hour: number; hourBranch: number; gender: number; timeStr: string }

export function XianQinPanel({ chart, dateStr, timeStr, gender, lunarMonth: lunarMonthProp, initialSub, repository, embedded = false, onCaseChange }: XianQinPanelProps) {
  // 共享 store（原版 yanqinStore 单例；变更即双向刷新）
  const settings: any = useSyncExternalStore(subscribeYanqin, getYanqinSettings as () => any);
  // 已载入事盘：显示档案原结果（不重算），直到用户返回当前盘。
  const [restored, setRestored] = useState<XianQinCaseSnapshot | null>(null);
  // 宿主换盘（chart 变化）时退出档案视图，避免把上一则事盘显示到新盘上。
  useEffect(() => { setRestored(null); }, [chart]);

  // 时间：显式 props 优先，回退 chart.dateStr/timeStr 与 chart.params.date/time（原版复用左栏口径）
  const ft: Ft | null = useMemo(() => {
    const ds = dateStr ?? chart?.dateStr ?? chart?.params?.date;
    const ts = timeStr ?? chart?.timeStr ?? chart?.params?.time;
    if (!ds || !ts) { return null; }
    const dp = parseDateParts(ds);
    if (!dp) { return null; }
    const hm = /^\s*(\d{1,2})/.exec(String(ts));
    const hour = hm ? parseInt(hm[1], 10) : NaN;
    // 年可为公元前（负，无 0 年）——演禽日禽/年禽/时禽全走 JDN，BC 安全；仅排除 0 年/非数。
    if (!Number.isFinite(dp.year) || dp.year === 0 || !(dp.month > 0) || !(dp.day > 0) || !Number.isFinite(hour)) { return null; }
    const hb = hourToBranch(hour);
    return {
      year: dp.year, month: dp.month, day: dp.day, hour, hourBranch: hb,
      gender: resolveMaleFlag(gender, chart?.params?.gender),
      timeStr: `${ds} ${DIZHI[hb]}时`,
    };
  }, [dateStr, timeStr, gender, chart]);

  // 农历月：桥注入优先；域内（AD1~9999）lunar-javascript 实算；域外无桥 → null（相关项显式未取数）。
  const lunarMonth: number | null = useMemo(() => {
    if (lunarMonthProp && lunarMonthProp > 0) { return lunarMonthProp; }
    if (!ft || !isLunarJsYearReliable(ft.year)) { return null; }
    try {
      return mod(Math.abs(Solar.fromYmd(ft.year, ft.month, ft.day).getLunar().getMonth()) - 1, 12) + 1;
    } catch (e) {
      return null;
    }
  }, [ft, lunarMonthProp]);

  const cast = useMemo(
    () => (ft ? castQinChart(ft.year, ft.month, ft.day, ft.hourBranch, { useXun: settings.xunOffset, huoYaoVariant: settings.huoYaoVariant }) : null),
    [ft, settings.xunOffset, settings.huoYaoVariant],
  );
  const mq = useMemo(
    () => (ft && lunarMonth ? monthQin(ft.year, lunarMonth, settings.monthVerse) : null),
    [ft, lunarMonth, settings.monthVerse],
  );

  // 载入事盘时全部显示值取档案快照（含设置），不跟随当前 store 重算。
  const activeFt = restored ? restored.ft : ft;
  const activeLunarMonth = restored ? restored.lunarMonth : lunarMonth;
  const activeCast = restored ? restored.cast : cast;
  const activeMq = restored ? restored.mq : mq;
  const activeSettings: any = restored ? restored.settings : settings;
  const r = resolveWoBi(activeSettings);
  const me = activeCast ? ({ shi: activeCast.hourQin, fan: activeCast.fanQin, dao: activeCast.daoJiang ? activeCast.daoJiang.zhuJiang : null } as any)[r.me] : null;
  const they = activeCast ? ({ shi: activeCast.hourQin, fan: activeCast.fanQin, dao: activeCast.daoJiang ? activeCast.daoJiang.zhuJiang : null } as any)[r.they] : null;

  // 快照和导出使用屏幕上这一次的起禽、月禽及流派。事盘使用存档结果，
  // 不用当前全局设置重新推算；缺农历月时不把上一盘当作当前结果。
  const yanfaText = useMemo(() => {
    if (!activeFt || !activeCast || activeLunarMonth == null) return "";
    const text = buildYanqinYanfaSnapshot({
      year: activeFt.year, month: activeFt.month, day: activeFt.day,
      hour: activeFt.hour, lunarMonth: activeLunarMonth,
    }, { settings: activeSettings, cast: activeCast, mq: activeMq });
    return text && restored ? `[已载入事盘：${restored.name}]\n${text}` : text;
  }, [activeFt, activeCast, activeLunarMonth, activeMq, activeSettings, restored]);
  const snapshotSource = !restored && chart ? sourceSignature(chart) : "";
  const snapshotTime = activeFt?.timeStr || "";
  const displayingCase = !!restored;

  useEffect(() => {
    invalidateTechniqueSnapshot("xianqin");
    if (!yanfaText || !snapshotTime) return;
    // 已载入的独立事盘只在面板挂载期间提供，不能冒充宿主命盘的持久快照。
    if (!displayingCase) saveTechniqueSnapshot("xianqin", yanfaText, {
      tab: "yanfa", builder: "buildYanqinYanfaSnapshot",
      ...(snapshotSource ? { sourceSignature: snapshotSource } : {}),
    });
    return registerAiSnapshot("xianqin.yanfa", () => ({
      id: "xianqin.yanfa", title: `演法快照（万化仙禽 · ${snapshotTime}）`, text: yanfaText,
      ...(snapshotSource ? { sourceSignature: snapshotSource } : {}),
    }));
  }, [yanfaText, snapshotTime, displayingCase, snapshotSource]);

  const [sub, setSub] = useState<string>(initialSub || (embedded ? "pan" : "zeri"));
  const school = (YANQIN_PRESETS[activeSettings.school] || {}).label || "自定义";
  const mainDate = dateStr ?? chart?.dateStr ?? chart?.params?.date;
  const rawMainTime = timeStr ?? chart?.timeStr ?? chart?.params?.time;
  const mainTime = typeof rawMainTime === "string" && /^\d{2}:\d{2}$/.test(rawMainTime) ? `${rawMainTime}:00` : rawMainTime;
  const mainZone = chart?.params?.zone;
  const sex = mainGender(gender ?? chart?.params?.gender);
  const mainRequest: XianQinMainRequest | null = typeof mainDate === "string" && mainDate && typeof mainTime === "string" && mainTime && typeof mainZone === "string" && mainZone && sex
    ? { date: mainDate, time: mainTime, zone: mainZone, gender: sex } : null;

  const SUBS = [
    { key: "stars", label: "星禽" }, { key: "yunxian", label: "运限" },
    { key: "pan", label: "盘" }, { key: "qiqin", label: "起禽" }, { key: "zeri", label: "择日" },
    { key: "zhanbu", label: "占卜" }, { key: "toutai", label: "投胎" },
    { key: "dingju", label: "定局" }, { key: "chaizi", label: "拆字" }, { key: "xiuyao", label: "宿曜" },
  ];

  const renderSub = (key: string) => {
    if (key === "stars" || key === "yunxian") {
      return <XianQinMainSections request={mainRequest} restored={!!restored} tab={key} />;
    }
    const needCast = ["pan", "qiqin", "zeri", "zhanbu", "toutai"].indexOf(key) >= 0;
    if (needCast && (!activeFt || !activeCast)) { return <NoTimeCard />; }
    switch (key) {
      case "pan": return <>
        {embedded && <YanQinChartCard cast={activeCast} me={me} they={they} />}
        <PanTab cast={activeCast} r={r} me={me} they={they} />
      </>;
      case "qiqin": return <QiqinTab ft={activeFt!} cast={activeCast} mq={activeMq} />;
      case "zeri": return <ZeriTab ft={activeFt!} cast={activeCast} lunarMonth={activeLunarMonth} settings={activeSettings} me={me} they={they} r={r} />;
      case "zhanbu": return <ZhanbuTab ft={activeFt!} cast={activeCast} settings={activeSettings} me={me} they={they} r={r} />;
      case "toutai": return <ToutaiTab ft={activeFt!} lunarMonth={activeLunarMonth} />;
      case "dingju": return <DingjuTab ft={activeFt} settings={activeSettings} />;
      case "chaizi": return <ChaiziTab />;
      default: return <XiuyaoTab />;
    }
  };

  const saveBlockedReason = restored
    ? "当前为已载入事盘；如需另存，请先返回当前盘。"
    : xianqinSaveBlocker({ chart, dateStr, timeStr, gender, ft, lunarMonth, cast, mq, settings, sub });

  if (embedded) return <div className="xianqin-yanfa">
    <XianQinCaseArchive repository={repository}
      buildSave={() => buildXianQinCase({ chart, dateStr, timeStr, gender, ft, lunarMonth, cast, mq, settings, sub })}
      saveBlockedReason={saveBlockedReason} loadedId={restored?.recordId ?? null} loadedName={restored?.name}
      onLoad={(snapshot) => { setRestored(snapshot); onCaseChange?.(snapshot); if (SUBS.some((item) => item.key === snapshot.sub && !["stars", "yunxian"].includes(item.key))) setSub(snapshot.sub); }}
      onClearLoaded={() => { setRestored(null); onCaseChange?.(null); }} />
    <div style={{ ...noteStyle, margin: "8px 0" }}>
      {activeFt ? <>取用时间 <b style={{ color: TEXT }}>{activeFt.timeStr}</b> · 流派 {school}</> : <>未取数：请提供有效时间。</>}
      {restored && <div>当前显示已载入事盘「{restored.name}」的档案原结果。</div>}
    </div>
    <XqTabs items={SUBS.filter((item) => item.key !== "stars" && item.key !== "yunxian")} value={sub} onChange={setSub} render={renderSub} />
  </div>;

  return (
    <ResultShell
      kind="xianqin"
      rootClassName="xianqin-shell"
      style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
      tools={{ kind: "xianqin", conclusionText: yanfaText }}
      bodyClassName="xianqin-panel"
      bodyStyle={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap", padding: 4, width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
    >
      {/* 左栏：事盘存档 + 演法设置 + 取用时间/流派信息 */}
      <div style={{ flex: "0 1 230px", minWidth: 210, maxWidth: "100%" }}>
        <XianQinCaseArchive
          repository={repository}
          buildSave={() => buildXianQinCase({ chart, dateStr, timeStr, gender, ft, lunarMonth, cast, mq, settings, sub })}
          saveBlockedReason={saveBlockedReason}
          loadedId={restored?.recordId ?? null}
          loadedName={restored?.name}
          onLoad={(snapshot) => {
            setRestored(snapshot);
            if (SUBS.some((item) => item.key === snapshot.sub)) { setSub(snapshot.sub); }
          }}
          onClearLoaded={() => { setRestored(null); }}
        />
        <YanfaControls settings={activeSettings} disabled={!!restored} />
        <Card size="sm" className={YANFA_CARD}>
          <div style={noteStyle}>
            {activeFt ? <span>取用时间 <b style={{ color: TEXT }}>{activeFt.timeStr}</b></span> : <span>{MISSING}：请传入出生/目标时间（dateStr/timeStr 或 chart.params.date/time）。</span>}
            <div style={{ marginTop: 2 }}>流派 · {school}</div>
            {restored ? <div style={{ marginTop: 2 }}>当前显示已载入事盘「{restored.name}」的档案原结果。</div> : null}
          </div>
        </Card>
      </div>

      {/* 中栏：圆形演禽盘 */}
      <div style={{ flex: "1 1 300px", minWidth: 280, maxWidth: "100%" }}>
        <YanQinChartCard cast={activeCast} me={me} they={they} />
      </div>

      {/* 右栏：八子页签（起禽/择日/占卜/投胎 四主 + 盘/定局/拆字/宿曜） */}
      <div style={{ flex: "1 1 380px", minWidth: 0, maxWidth: "100%" }}>
        <XqTabs items={SUBS} value={sub} onChange={setSub} render={renderSub} />
      </div>
    </ResultShell>
  );
}

function NoTimeCard() {
  return (
    <Card size="sm" className={YANFA_CARD} data-inspector-section="">
      <div style={noteStyle}>
        {MISSING}：请传入出生 / 目标时间（dateStr/timeStr 或 chart.params.date/time）；演法诸法取该时间起算。
        流派与高级开关在左栏「演法设置」。
      </div>
    </Card>
  );
}

// —— 盘：三传流转（原版 renderPan 的三传卡，圆盘已在中栏）——
function PanTab({ cast, r, me, they }: { cast: any; r: any; me: any; they: any }) {
  if (cast == null) { return <NoTimeCard />; }
  const nodeStyle = (m: any): React.CSSProperties => ({ fontWeight: 600, fontSize: 14, color: m ? (WUXING_COLOR[YAO_TO_WUXING[m.yao]] || "inherit") : MUTED });
  return (
    <Card size="sm" className={YANFA_CARD}>
      <SectionHeader title="三传流转(日→时→翻)" titleAs="h4" />
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 14 }}>
        <span style={nodeStyle(cast.dayQin)}>{cast.dayQin.name}</span>
        <span style={{ color: MUTED }}>→</span>
        <span style={nodeStyle(cast.hourQin)}>{cast.hourQin ? cast.hourQin.name : MISSING}</span>
        <span style={{ color: MUTED }}>→</span>
        <span style={nodeStyle(cast.fanQin)}>{cast.fanQin ? cast.fanQin.name : MISSING}</span>
      </div>
      <div style={{ ...noteStyle, marginTop: 4 }}>
        初传日禽(共用) → 中传时禽 → 末传翻禽；我 / 彼按左栏设置：{r.note}。我 <b>{me ? me.name : "—"}</b> / 彼 <b>{they ? they.name : "—"}</b>。
      </div>
    </Card>
  );
}

// —— 起禽：四禽 + 推导 + 日禽定局（原版 renderQiqin）——
function QiqinTab({ ft, cast, mq }: { ft: Ft; cast: any; mq: any }) {
  if (!cast) { return <NoTimeCard />; }
  const oneYuanIdx = mod(cast.dayQin.idx - 1 - (cast.yuan - 1) * 4, 28) + 1;
  const row = [1, 2, 3, 4, 5, 6, 7].map((e) => mansionByIdx(mod(oneYuanIdx - 1 + (e - 1) * 4, 28) + 1).name);
  return (
    <div>
      <Card size="sm" className={YANFA_CARD} data-inspector-section="">
        <div style={kvStyle}>{cast.ganzhi}日 · {cast.yuan}元{cast.jiang}将 · {cast.weekday}曜</div>
        <div style={dividerStyle} />
        <div style={chipRowStyle}>
          {chip("年禽", cast.yearQin)}{chip("月禽", mq)}{chip("日禽", cast.dayQin)}{chip("时禽", cast.hourQin)}
          {chip("翻禽", cast.fanQin)}
          {cast.daoJiang ? chip("倒将·主", cast.daoJiang.zhuJiang) : null}
          {cast.daoJiang ? chip("倒将·次", cast.daoJiang.ciJiang) : null}
          {cast.huoYao ? chip("活曜", cast.huoYao) : null}
        </div>
      </Card>
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="起禽推导" titleAs="h4" />
        <div style={kvStyle}>① <b>日禽</b>：周历机制(锚 1996-01-28 甲子虚日鼠周日)→ <b>{cast.dayQin.name}</b>。</div>
        <div style={kvStyle}>② <b>元将</b>：七元甲子 420 日 → <b>{cast.yuan}元{cast.jiang}将</b>。</div>
        <div style={kvStyle}>③ <b>时禽</b>：元元相轮 {R_RING.join("→")} {cast.ziStart ? <span>子时起 <b>{cast.ziStart.name}</b> →</span> : null} <b>{cast.hourQin.name}</b>。</div>
        <div style={kvStyle}>④ <b>翻禽</b>：当日盘读时禽→日禽落点 → <b>{cast.fanQin?.name || MISSING}</b>。</div>
        <div style={kvStyle}>⑤ <b>四季旺</b>：日禽{cast.dayQin.name[0]}宿旺于 <b style={{ color: ACCENT }}>{seasonOfMansionHead(cast.dayQin.name[0]) || "—"}</b>(得时令则强、失令则弱)。</div>
        <div className="mt-2.5 text-xs font-semibold">日禽定局 · {cast.ganzhi}行</div>
        <XqTable
          head={[1, 2, 3, 4, 5, 6, 7].map((e) => `${e}元`)}
          rows={[row.map((v, i) => (
            <span key={i} style={{ fontWeight: cast.yuan === i + 1 ? 700 : 400, color: cast.yuan === i + 1 ? ACCENT : "inherit" }}>{v}</span>
          ))]}
        />
      </Card>
    </div>
  );
}

const KE_TEXT_PAGE: Record<string, string> = {
  meWin: "我克彼 → 吉(我胜)", theyWin: "彼克我 → 凶(彼胜)", meSheng: "我生彼 → 泄气",
  theySheng: "彼生我 → 受助", peace: "比和 → 相持",
};

// —— 择日：值日吉凶歌 / 四事项 / 婚课 / 克应（原版 renderZeri）——
function ZeriTab({ cast, lunarMonth, settings, me, they, r }: any) {
  if (!cast) { return <NoTimeCard />; }
  const di = ZHIRI_JIXIONG.find((x: any) => x.head === cast.dayQin.name[0]) || {};
  const sishi = SISHI_YIJI[cast.dayQin.name[0]] || [];
  // WP-10 择日叠加：黄黑道十二值神 + 建除十二神（月支/日支直算）。农历月支：正月=寅(idx2)。
  const monthZhiIdx = lunarMonth ? mod(lunarMonth + 1, 12) : null;
  const dayZhiIdx = DIZHI_TO_IDX[cast.ganzhi[1]];
  const hd = monthZhiIdx === null ? null : huangHeiDao(monthZhiIdx, dayZhiIdx);
  const jc = monthZhiIdx === null ? null : jianChu(monthZhiIdx, dayZhiIdx);
  const keying = KEYING_MIAOJUE[cast.dayQin.name[0]];
  let ke = "—";
  if (me && they) {
    ke = KE_TEXT_PAGE[qinKeByWuxing(wuxingOfMansion(me, settings.qinWuxing), wuxingOfMansion(they, settings.qinWuxing))];
  }
  const keColor = ke.indexOf("吉") >= 0 ? NATURE_COLOR["吉"] : (ke.indexOf("凶") >= 0 ? NATURE_COLOR["凶"] : "inherit");
  return (
    <div>
      <Card size="sm" className={YANFA_CARD} data-inspector-section="">
        <div style={kvStyle}>{cast.ganzhi}日 · {cast.yuan}元{cast.jiang}将 · {cast.weekday}曜</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, margin: "4px 0" }}>
          <span style={{ fontSize: 20, fontWeight: 700, color: WUXING_COLOR[YAO_TO_WUXING[cast.dayQin.yao]] }}>{cast.dayQin.name}</span>
          <span style={pillStyle(NATURE_COLOR[di.nature] || MUTED)}>{di.nature || "—"}</span>
        </div>
        <div style={dividerStyle} />
        <div style={chipRowStyle}>{chip("年禽", cast.yearQin)}{chip("日禽", cast.dayQin)}{chip("时禽", cast.hourQin)}{chip("翻禽", cast.fanQin)}</div>
        <div style={dividerStyle} />
        <div style={kvStyle}>禽课：我 <b>{me ? me.name : "—"}</b> / 彼 <b>{they ? they.name : "—"}</b> → <b style={{ color: keColor }}>{ke}</b></div>
        <div style={noteStyle}>{r.note}(须宿吉 ＋ 我得地克彼 双吉为上课)</div>
        <div style={dividerStyle} />
        <div style={kvStyle}>
          诸吉神叠加：
          {hd ? <span>黄黑道 <b style={{ color: hd.huang ? TONE_COLOR.good : TONE_COLOR.worst }}>{hd.shen}</b>({hd.huang ? "黄道吉" : "黑道凶"})　建除 <b style={{ color: jc.good ? TONE_COLOR.good : "inherit" }}>{jc.shen}</b>{jc.good ? "(择吉常用)" : ""}</span>
            : <span>{MISSING}（黄黑道/建除需农历月支：域外年份请注入 lunarMonth）</span>}
        </div>
        <div style={noteStyle}>(三奇紫白需飞星,较重,本期未叠·待深化。)</div>
      </Card>
      <XqTabs
        label="择日详情"
        items={[
          { key: "verse", label: "值日吉凶歌" }, { key: "sishi", label: "四事项" },
          { key: "hun", label: "婚课" }, { key: "keying", label: "克应·应兆" },
        ]}
        defaultValue="verse"
        render={(k) => {
          if (k === "verse") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                <div style={{ ...kvStyle, lineHeight: 1.9 }}>{di.verse || "—"}</div>
                <div style={{ ...kvStyle, marginTop: 4 }}><span style={{ color: SUCCESS }}>宜</span> {di.yi || "—"}　<span style={{ color: DANGER }}>忌</span> {di.ji || "—"}</div>
              </Card>
            );
          }
          if (k === "sishi") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                <XqTable head={["事项", cast.dayQin.name]} rows={SISHI_COLS.map((c: string, i: number) => [c, sishi[i] || "—"])} />
              </Card>
            );
          }
          if (k === "hun") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                <div style={kvStyle}><b>婚课</b>：男家问以体(时禽)为男；女家问以天禽(翻禽)为男、地禽为女。两禽比和/相生、我得地为和合吉；相克(尤彼克我)主刑克。</div>
                <div style={{ ...noteStyle, marginTop: 6 }}>上等婚课＝吉宿值日 ＋ 吉时之时禽与翻禽「我得地克彼/比和」 ＋ 黄道吉神 ＋ 建除定/成。</div>
              </Card>
            );
          }
          return (
            <Card size="sm" className={YANFA_CARD} data-inspector-section="">
              {keying
                ? <div style={{ ...kvStyle, lineHeight: 1.9 }}>{keying}</div>
                : <div style={noteStyle}>{cast.dayQin.name[0]}宿克应妙诀源头截断→待纸本核({KEYING_PENDING.join("")}后十宿)。</div>}
              <div style={{ ...noteStyle, marginTop: 4 }}>克应妙诀断「占时应何兆」(来人/风云/声响/禽兽),区别于值日造作吉凶歌。</div>
            </Card>
          );
        }}
      />
    </div>
  );
}

// —— 占卜：三传四课 / 锁泊 / 分类占 / 应期 / 吞啖（原版 renderZhanbu）——
function ZhanbuTab({ ft, cast, settings, me, they, r }: any) {
  const [shiClass, setShiClass] = useState("hunyin");
  if (!cast || !cast.hourQin) { return <NoTimeCard />; }
  const hb = cast.hourBranch;
  const j = me && they ? qinKeByWuxing(wuxingOfMansion(me, settings.qinWuxing), wuxingOfMansion(they, settings.qinWuxing)) : "peace";
  const sansuoNote = ({
    both: "断法重心:三传四课 + 翻禽倒将 + 锁泊 并用。",
    suobo: "断法重心:广东派 —— 重三传锁泊(飞伏得地失位为主)。",
    fanqin: "断法重心:江西派 —— 重翻禽倒将(我彼禽胜负为主)。",
  } as any)[settings.sansuo] || "";
  const res = ({ meWin: "我克彼 → 我胜(吉)", theyWin: "彼克我 → 我负(凶)", meSheng: "我生彼 → 我泄", theySheng: "彼生我 → 我受助", peace: "比和 → 和/相持" } as any)[j];
  const resColor = (res.indexOf("吉") >= 0 || res.indexOf("胜") >= 0) ? TONE_COLOR.good : ((res.indexOf("凶") >= 0 || res.indexOf("负") >= 0) ? TONE_COLOR.worst : "inherit");
  let caution = "";
  if (shiClass === "qiucai") { caution = "空拳求财反断:以「用(彼)禽旺相、克体(我)」为得财之象。"; }
  else if (shiClass === "jibing") { caution = "占病:地禽=病人,天禽=病症;地克天→病愈,天克地→难愈。"; }
  else if (shiClass === "hunyin") { caution = "占婚:男问以体为男;女问以天禽为男、地禽为女。"; }
  const fl = FENLEI_ZHAN.find((x: any) => x.key === shiClass) || FENLEI_ZHAN[0];
  const meSb = suoboOf(me, hb); const theySb = suoboOf(they, hb);
  const isMe = (key: string) => r.me === key; const isThey = (key: string) => r.they === key;
  const chuan = (label: string, mansion: any, key?: string) => (
    <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "3px 8px", borderRadius: 6, border: `1px solid ${key && isMe(key) ? SUCCESS : key && isThey(key) ? DANGER : BORDER}` }}>
      <span style={{ ...noteStyle, fontSize: 11.5 }}>{label}</span>
      <span style={{ color: mansion ? (WUXING_COLOR[YAO_TO_WUXING[mansion.yao]] || "inherit") : MUTED, fontWeight: 600 }}>{mansion ? mansion.name : MISSING}</span>
    </div>
  );
  return (
    <div>
      <Card size="sm" className={YANFA_CARD}>
        <div style={{ ...kvStyle, marginBottom: 6 }}>{cast.ganzhi}日 · {DIZHI[hb]}时 · {cast.yuan}元{cast.jiang}将</div>
        <SectionHeader title="三传四课" titleAs="h4" />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 4 }}>
          {chuan("初传 / 日禽(共用)", cast.dayQin)}
          {chuan("中传 / 时禽(地禽)", cast.hourQin, "shi")}
          {chuan("末传 / 翻禽(天禽)", cast.fanQin, "fan")}
          {chuan("四课 / 活曜", cast.huoYao)}
          {cast.daoJiang ? chuan("倒将 / 主将", cast.daoJiang.zhuJiang, "dao") : null}
          {cast.daoJiang ? chuan("倒将 / 次将", cast.daoJiang.ciJiang) : null}
        </div>
        <div style={dividerStyle} />
        <div style={kvStyle}>我(体) <b>{me ? me.name : "—"}</b>　彼(用) <b>{they ? they.name : "—"}</b></div>
        <div style={kvStyle}>判：<b style={{ color: resColor }}>{res}</b> <span style={noteStyle}>{r.note}</span></div>
        {caution ? <div style={{ ...noteStyle, color: WARNING, marginTop: 2 }}>{caution}</div> : null}
        {sansuoNote ? <div style={{ ...noteStyle, marginTop: 2 }}>{sansuoNote}</div> : null}
      </Card>
      <XqTabs
        label="占卜详情"
        items={[
          { key: "suobo", label: "锁泊" }, { key: "fenlei", label: "分类占" },
          { key: "zongze", label: "应期·总则" }, { key: "tundan", label: "吞啖相战" },
        ]}
        defaultValue={settings.sansuo === "fanqin" ? "fenlei" : "suobo"}
        render={(k) => {
          if (k === "suobo") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                {[{ l: "我禽", m: me, sb: meSb }, { l: "彼禽", m: they, sb: theySb }].map(({ l, m, sb }) => (
                  <div key={l} style={{ marginBottom: 6 }}>
                    <b>{l} {m ? m.name : "—"}</b>
                    {sb ? <span style={{ marginLeft: 8, color: TONE_COLOR[sb.tone] }}>落「{sb.pos}」· {TONE_LABEL[sb.tone]}</span> : " · —"}
                    {sb ? <div style={noteStyle}>{sb.text}</div> : null}
                  </div>
                ))}
                <div style={{ ...noteStyle, borderTop: `1px solid ${BORDER}`, paddingTop: 4 }}>落天/风/月/水多得地化吉;刀位最凶。我得地、彼失位为吉。</div>
              </Card>
            );
          }
          if (k === "fenlei") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                <XQSelect ariaLabel="分类占" value={shiClass} onChange={setShiClass}
                  options={FENLEI_ZHAN.map((item: any) => ({ value: item.key, label: item.label }))} />
                <div style={{ fontWeight: 700, fontSize: 14 }}>{fl.label}</div>
                <div style={kvStyle}>{fl.text}</div>
              </Card>
            );
          }
          if (k === "zongze") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                <div style={kvStyle}><b>应期</b>：以所克之禽/用神之禽所值地支、宿次定应期月日。</div>
                <div style={{ ...kvStyle, ...noteStyle, marginTop: 6 }}>{ZHANDUAN_ZONGZE}</div>
              </Card>
            );
          }
          return (
            <Card size="sm" className={YANFA_CARD}>
              <div style={kvStyle}><b>占时 {DIZHI[hb]} 位</b>相战：{TUNDAN_JUE_12ZHI[DIZHI[hb]] || "—"}</div>
              <div style={kvStyle}>该位化境：{THIRTYSIX_XIHAO[DIZHI[hb]] ? `${THIRTYSIX_XIHAO[DIZHI[hb]].place}境 · ${THIRTYSIX_XIHAO[DIZHI[hb]].qin.join("/")}` : "—"}</div>
              <div style={dividerStyle} />
              <SectionHeader title="吞啖相战歌(禽性生克·动物相制)" titleAs="h4" />
              {TUNDAN_GE.map((line: string, i: number) => <div key={i} style={noteStyle}>{line}</div>)}
            </Card>
          );
        }}
      />
    </div>
  );
}

// —— 投胎：投胎度数→十二禽兽 + 断语 + 十二宫字位（原版 renderToutai）——
const TOUTAI_DUAN: Record<string, string> = {
  凤凰: "至尊之禽。男主显贵、女主端淑;一生清高、近贵得名。", 狮子: "男人多福寿,女人珠满箱。威重有权,宜掌印持柄。",
  孔雀: "女人多艳丽,男人作朝臣。文采风流、近华近贵。", 金鸡: "女人从夫义,男人多廉节。勤谨守分、衣禄无亏。",
  白鸽: "男子为僧道,女子诵心经。清虚淡泊、近释道缘。", 鸳鸯: "主和合姻缘、夫妻偕老;情厚而重义。",
  仙鹤: "清贵高寿、超然出尘;宜艺宜隐。", 白鹿: "禄养丰足、林泉之福;性柔得安。",
  燕子: "勤而善营、往来得利;主迁动。", 朱雀: "口才文明、亦防口舌是非。",
  双雁: "主信义、远行有成;伴侣相随。", 鸿雁: "志高远行、音信往来;漂泊中得名。",
};

function ToutaiTab({ ft, lunarMonth }: { ft: Ft; lunarMonth: number | null }) {
  return (
    <div>
      {lunarMonth ? (
        <Card size="sm" className={YANFA_CARD} data-inspector-section="" data-xq-toutai="ok">
          <div style={kvStyle}>投胎度数 · 农历 {MONTHS[lunarMonth - 1]}月 {DIZHI[ft.hourBranch]}时 · {ft.gender ? "男" : "女"}命</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: ACCENT, margin: "4px 0" }}>{toutaiDu(lunarMonth, ft.hourBranch)}</div>
          <div style={dividerStyle} />
          <div style={kvStyle}>{TOUTAI_DUAN[toutaiDu(lunarMonth, ft.hourBranch)] || "此禽逐字命运分段待校《三世演禽》全本。"}</div>
          <div style={{ ...noteStyle, marginTop: 4 }}>(月按农历朔望月。投胎度数 = 农历月令与时辰之差。)</div>
        </Card>
      ) : (
        <Card size="sm" className={YANFA_CARD} data-xq-toutai="missing">
          <SectionHeader title="投胎度数" titleAs="h4" />
          <div style={noteStyle}>{MISSING}：农历月未知（域外年份/lunar-javascript 可靠域外，需调用方注入 lunarMonth 星历桥值）。</div>
        </Card>
      )}
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="演禽十二宫字位(六吉六凶 · 参考)" titleAs="h4" />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {YANQIN_12GONG_ZIWEI.map((z: any) => (
            <span key={z.zi} style={{ fontWeight: 600, color: z.ji ? TONE_COLOR.good : TONE_COLOR.worst }}>{z.zi}</span>
          ))}
        </div>
        <div style={noteStyle}>贵文印权福寿为吉、劫伤孤空暗刑为凶(非紫微式固定宫神)。身命胎主星「落何字位」古籍未给精确锚点→待纸本,此处仅列字位表。</div>
      </Card>
    </div>
  );
}

// —— 定局：日禽 60×7 / 月禽 7×12 / 年禽三元（原版 renderDingju，引擎循环生成零新算法）——
function DingjuTab({ ft, settings }: { ft: Ft | null; settings: any }) {
  const cur: any = ft
    ? { gz: ganzhiOfDay(ft.year, ft.month, ft.day), yuan: yuanJiangOfDay(ft.year, ft.month, ft.day).yuan, year: ft.year }
    : {};
  const ri = useMemo(() => dingjuRiqin(), []);
  const yue = useMemo(() => dingjuYueqin(settings.monthVerse), [settings.monthVerse]);
  const nian = useMemo(() => dingjuNianqin(1864, 2043), []);
  const hi = (on: boolean): React.CSSProperties => (on ? { fontWeight: 700, color: ACCENT } : {});
  return (
    <Card size="sm" className={YANFA_CARD} data-inspector-section="">
      <XqTabs
        label="定局详情"
        items={[{ key: "ri", label: "日禽 60×7" }, { key: "yue", label: "月禽 7×12" }, { key: "nian", label: "年禽三元" }]}
        defaultValue="ri"
        render={(k) => {
          if (k === "ri") {
            return (
              <div>
                <div style={{ ...noteStyle, marginBottom: 4 }}>干支 × 七元 → 值日宿(当前 {cur.gz || "—"}·{cur.yuan || "—"}元 高亮)。</div>
                <div style={{ maxHeight: 380, overflow: "auto" }}>
                  <XqTable
                    head={["干支", ...[1, 2, 3, 4, 5, 6, 7].map((e) => `${e}元`)]}
                    rows={ri.map((row: any) => [
                      <span style={hi(row.ganzhi === cur.gz)}>{row.ganzhi}</span>,
                      ...row.cells.map((cell: string, i: number) => <span style={hi(row.ganzhi === cur.gz && cur.yuan === i + 1)}>{cell}</span>),
                    ])}
                  />
                </div>
              </div>
            );
          }
          if (k === "yue") {
            return (
              <div>
                <div style={{ ...noteStyle, marginBottom: 4 }}>年禽曜 × 农历月 → 月禽({settings.monthVerse}版口诀)。</div>
                <XqTable
                  head={["年禽曜", ...MONTHS]}
                  rows={yue.map((row: any) => [`${row.yao}曜`, ...row.cells])}
                />
              </div>
            );
          }
          return (
            <div>
              <div style={{ ...noteStyle, marginBottom: 4 }}>上元1864 / 中元1924 / 下元1984,一年一宿(当前 {cur.year || "—"} 高亮)。</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(96px,1fr))", gap: 4 }}>
                {nian.map((n: any) => (
                  <span key={n.year} style={{ fontSize: 12, ...hi(n.year === cur.year) }}>
                    <i style={{ color: MUTED, fontStyle: "normal", marginRight: 4 }}>{n.year}</i>{n.name}
                  </span>
                ))}
              </div>
            </div>
          );
        }}
      />
    </Card>
  );
}

// —— 拆字演禽（八门）· 独立子系统（原版 renderChaizi）——
function ChaiziTab() {
  const [chaiziNum, setChaiziNum] = useState(8);
  const [chaiziStrokes, setChaiziStrokes] = useState("横,竖,撇,捺");
  const strokes = `${chaiziStrokes}`.split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean);
  const strokeYaos = strokes.map((x) => STROKE_TO_YAO[x]).filter(Boolean);
  const r = chaiziChart(chaiziNum, strokeYaos);
  return (
    <div>
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="拆字演禽(八门)· 独立起盘" titleAs="h4" />
        <div style={kvStyle}>
          报数：<ShadcnInput unstyled aria-label="报数" type="number" min={1} value={chaiziNum} style={{ ...inputStyle, width: 90, marginLeft: 6 }}
            onChange={(e) => setChaiziNum(parseInt(e.target.value, 10) || 1)} />
        </div>
        <div style={kvStyle}>
          笔顺(逗号分隔)：<ShadcnInput unstyled aria-label="笔顺" value={chaiziStrokes} style={{ ...inputStyle, width: 200, marginLeft: 6 }}
            onChange={(e) => setChaiziStrokes(e.target.value)} />
        </div>
        <div style={noteStyle}>笔画配政：{Object.values(STROKE_LABELS).join("、")}</div>
        <div style={dividerStyle} />
        <div style={chipRowStyle}>{chip("遇星(彼)", r.yuXing)}{chip("主星(我)", r.zhuXing)}</div>
        <div style={kvStyle}>流星(过程)：{r.liuXing.length ? r.liuXing.map((x: any) => x.name).join(" → ") : "—"}</div>
        <div style={noteStyle}>断：主星=我/体、遇星=彼/用、日禽=彼我共用、流星=过程;看三星五行生克 + 禽性吞啖锁泊格局。</div>
      </Card>
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="八门(事类方向 · 吉凶加权)" titleAs="h4" />
        <XqTable head={["门", "吉凶", "事类"]} rows={BAMEN.map((b: any) => [b.name, b.ji, b.use])} />
      </Card>
    </div>
  );
}

// —— 宿曜道 / 三九秘法 · 独立子系统（27 宿去牛；原版 renderXiuyao）——
function XiuyaoTab() {
  const [xiuyaoMing, setXiuyaoMing] = useState("昴");
  const [xiuyaoOther, setXiuyaoOther] = useState("角");
  const sj = sanjiu(xiuyaoMing);
  const xx = xiangXing(xiuyaoMing, xiuyaoOther);
  const select27 = (label: string, value: string, onChange: (v: string) => void) => (
    <XQSelect ariaLabel={label} value={value} onChange={onChange}
      options={XIUYAO_27.map((host: string) => ({ value: host, label: host }))} />
  );
  return (
    <div>
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="宿曜道 · 三九秘法(27 宿去牛)" titleAs="h4" />
        <div style={kvStyle}>本命宿：{select27("本命宿", xiuyaoMing, setXiuyaoMing)}</div>
        <div style={dividerStyle} />
        {sj ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 14px", fontSize: 13 }}>
            <span>命 <b>{sj.ming}</b></span>
            <span>业(前世) <b>{sj.ye}</b></span>
            <span>胎(来世) <b>{sj.tai}</b></span>
          </div>
        ) : null}
        <div style={noteStyle}>三九：本命宿为「命」,每 9 宿取一 → 第 9 宿=业、第 18 宿=胎,三段各 9 宿覆盖 27(三世因缘)。</div>
      </Card>
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="人际相性(729 通)" titleAs="h4" />
        <div style={kvStyle}>对方本命宿：{select27("对方本命宿", xiuyaoOther, setXiuyaoOther)}</div>
        <div style={kvStyle}>相性：{xx ? <b>{xx.key ? `${xx.key}(${xx.meaning})` : xx.meaning}</b> : "—"}</div>
        <div style={noteStyle}>十一字：{Object.entries(XIANGXING_MEANING).map(([k, v]) => `${k}=${v}`).join("、")}</div>
        <div style={noteStyle}>(本命宿=旧历月朔日之宿顺数生日数;朔日值宿锚表待纸本,此处由用户指定本命宿。)</div>
      </Card>
    </div>
  );
}
