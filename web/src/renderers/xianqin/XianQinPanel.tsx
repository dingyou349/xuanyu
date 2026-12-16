import { Button as ShadcnButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Solar } from "lunar-javascript";
import { parseDateParts } from "../../platform/qimen/dateStrSafe.js";
import { isLunarJsYearReliable } from "../../platform/yanqin/lunarDomainGuard.js";
import { registerAiSnapshot } from "../../ai/snapshotRegistry";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { sourceSignature } from "../../ai/sourceIdentity";
import { buildYanqinYanfaSnapshot } from "../../platform/yanqin/yanqinSnapshot.js";
import { DIZHI } from "../../platform/yanqin/yanqinConst.js";
import { castQinChart, monthQin } from "../../platform/yanqin/yanqinEngine.js";
import {
  resolveWoBi, YANQIN_OPTION_META, YANQIN_PRESETS, YANQIN_SCHOOL_OPTIONS,
} from "../../platform/yanqin/yanqinSchools.js";
import {
  getYanqinSettings, setYanqinSchool, setYanqinSwitch, subscribeYanqin,
} from "../../platform/yanqin/yanqinStore.js";
import type { ArchiveRepository } from "../../archive/repository";
import { XianQinCaseArchive } from "./XianQinCaseArchive";
import { XianQinMainSections, type XianQinMainRequest } from "./XianQinMainSections";
import {
  buildXianQinCase, xianqinSaveBlocker, type XianQinCaseSnapshot, type XianQinFt,
} from "./xianqinCase";
import { ResultShell } from "../result-shell/ResultShell";
import { FieldSelect } from "../../components/shared/FieldSelect";
import { SidebarSection } from "../../components/workbench/SidebarSection";
import {
  hourToBranch, mainGender, mod, resolveMaleFlag,
  type XianQinChartInput, type YanqinCast, type YanqinMansion, type YanqinOptionMetaItem,
  type YanqinPresetMeta, type YanqinSchoolOption, type YanqinSettings, type YanqinWoBiResolution,
} from "./xianqinTypes";
import {
  MISSING, NOTE_CLS, YANFA_CARD, NoTimeCard, XqTabs, YanQinChartCard,
} from "./xianqinYanfaShared";
import { PanTab, QiqinTab, ZeriTab, ZhanbuTab } from "./XianQinCoreTabs";
import { ChaiziTab, DingjuTab, ToutaiTab, XiuyaoTab } from "./XianQinAuxTabs";

const PRESETS_MAP = YANQIN_PRESETS as Record<string, YanqinPresetMeta>;
const SCHOOL_OPTIONS_LIST = YANQIN_SCHOOL_OPTIONS as readonly YanqinSchoolOption[];
const OPTION_META_LIST = YANQIN_OPTION_META as readonly YanqinOptionMetaItem[];
const DIZHI_LIST = DIZHI as string[];

export interface XianQinPanelProps {
  chart?: XianQinChartInput;
  dateStr?: string;
  timeStr?: string;
  gender?: unknown;
  /** 星历桥注入的农历月（1..12）；域外（lunar-javascript 可靠域外）必需，缺则相关项显式暂无数据。 */
  lunarMonth?: number | null;
  /** 初始子页签（默认 'zeri' 择日）。 */
  initialSub?: string;
  /** 测试注入本地档案库；生产缺省用全局 archiveRepository。 */
  repository?: ArchiveRepository;
  /** 供主命盘工作台嵌入八个演法页签。 */
  embedded?: boolean;
  onCaseChange?: (snapshot: XianQinCaseSnapshot | null) => void;
}

/** 演法设置：流派 + 互锁开关，写共享 store。 */
export function YanfaControls({ settings, disabled = false }: { settings: YanqinSettings; disabled?: boolean }) {
  const [advOpen, setAdvOpen] = useState(false);
  const schoolOptions: readonly YanqinSchoolOption[] = settings.school === "custom"
    ? [...SCHOOL_OPTIONS_LIST, { value: "custom", label: "自定义" }]
    : !SCHOOL_OPTIONS_LIST.some((option) => option.value === settings.school) && PRESETS_MAP[settings.school]
      ? [...SCHOOL_OPTIONS_LIST, { value: settings.school, label: PRESETS_MAP[settings.school].label }]
      : SCHOOL_OPTIONS_LIST;
  return (
    <SidebarSection title="演法设置" collapsible={false} className="min-w-0">
      <FieldSelect
        label="流派"
        value={settings.school === "custom" ? "custom" : settings.school}
        disabled={disabled}
        onChange={(value) => setYanqinSchool(value)}
        options={schoolOptions.map((option) => ({ value: option.value, label: option.label }))}
      />
      <div className={`${NOTE_CLS} mt-1`}>{PRESETS_MAP[settings.school]?.note || "自定义开关组合(已偏离预设)"}</div>
      {disabled ? <div className={NOTE_CLS} role="status">已载入事盘：设置按存档显示；返回当前盘后可调整。</div> : null}
      <ShadcnButton
        variant="outline"
        size="sm"
        type="button"
        aria-expanded={advOpen}
        onClick={() => setAdvOpen(!advOpen)}
        className="mt-1.5 h-auto w-full whitespace-normal"
      >
        {advOpen ? "▾ 收起高级(互锁开关)" : `▸ 高级(我彼/位移/年月禽口诀…${OPTION_META_LIST.length} 开关)`}
      </ShadcnButton>
      {advOpen ? (
        <div className="mt-1.5 flex flex-col gap-1.5">
          {OPTION_META_LIST.map((opt) => (
            <FieldSelect
              key={opt.key}
              label={opt.label}
              value={String(settings[opt.key])}
              disabled={disabled}
              onChange={(raw) => {
                const val: string | boolean = raw === "true" ? true : raw === "false" ? false : raw;
                setYanqinSwitch(opt.key, val);
              }}
              options={opt.options.map((option) => ({ value: String(option.value), label: option.label }))}
            />
          ))}
        </div>
      ) : null}
    </SidebarSection>
  );
}

const SUBS = [
  { key: "stars", label: "星禽" }, { key: "yunxian", label: "运限" },
  { key: "pan", label: "盘" }, { key: "qiqin", label: "起禽" }, { key: "zeri", label: "择日" },
  { key: "zhanbu", label: "占卜" }, { key: "toutai", label: "投胎" },
  { key: "dingju", label: "定局" }, { key: "chaizi", label: "拆字" }, { key: "xiuyao", label: "宿曜" },
];

export function XianQinPanel({
  chart, dateStr, timeStr, gender, lunarMonth: lunarMonthProp, initialSub, repository, embedded = false, onCaseChange,
}: XianQinPanelProps) {
  const settings = useSyncExternalStore<YanqinSettings>(subscribeYanqin, getYanqinSettings as () => YanqinSettings);
  const [restored, setRestored] = useState<XianQinCaseSnapshot | null>(null);
  useEffect(() => { setRestored(null); }, [chart]);

  const ft: XianQinFt | null = useMemo(() => {
    const ds = dateStr ?? chart?.dateStr ?? chart?.params?.date;
    const ts = timeStr ?? chart?.timeStr ?? chart?.params?.time;
    if (!ds || !ts) return null;
    const dp = parseDateParts(ds) as { year: number; month: number; day: number } | null;
    if (!dp) return null;
    const hm = /^\s*(\d{1,2})/.exec(String(ts));
    const hour = hm ? parseInt(hm[1], 10) : NaN;
    if (!Number.isFinite(dp.year) || dp.year === 0 || !(dp.month > 0) || !(dp.day > 0) || !Number.isFinite(hour)) return null;
    const hb = hourToBranch(hour);
    return {
      year: dp.year, month: dp.month, day: dp.day, hour, hourBranch: hb,
      gender: resolveMaleFlag(gender, chart?.params?.gender),
      timeStr: `${ds} ${DIZHI_LIST[hb]}时`,
    };
  }, [dateStr, timeStr, gender, chart]);

  const lunarMonth: number | null = useMemo(() => {
    if (lunarMonthProp && lunarMonthProp > 0) return lunarMonthProp;
    if (!ft || !isLunarJsYearReliable(ft.year)) return null;
    try {
      return mod(Math.abs(Solar.fromYmd(ft.year, ft.month, ft.day).getLunar().getMonth()) - 1, 12) + 1;
    } catch {
      return null;
    }
  }, [ft, lunarMonthProp]);

  const cast = useMemo<YanqinCast | null>(
    () => (ft ? castQinChart(ft.year, ft.month, ft.day, ft.hourBranch, { useXun: settings.xunOffset, huoYaoVariant: settings.huoYaoVariant }) as YanqinCast : null),
    [ft, settings.xunOffset, settings.huoYaoVariant],
  );
  const mq = useMemo<YanqinMansion | null>(
    () => (ft && lunarMonth ? monthQin(ft.year, lunarMonth, settings.monthVerse) as YanqinMansion : null),
    [ft, lunarMonth, settings.monthVerse],
  );

  const activeFt = restored ? restored.ft : ft;
  const activeLunarMonth = restored ? restored.lunarMonth : lunarMonth;
  const activeCast = restored ? restored.cast : cast;
  const activeMq = restored ? restored.mq : mq;
  const activeSettings: YanqinSettings = restored ? restored.settings : settings;
  const r = resolveWoBi(activeSettings) as YanqinWoBiResolution;
  const roleMap: Record<YanqinWoBiResolution["me"], YanqinMansion | null> | null = activeCast
    ? { shi: activeCast.hourQin, fan: activeCast.fanQin, dao: activeCast.daoJiang ? activeCast.daoJiang.zhuJiang : null }
    : null;
  const me = roleMap ? roleMap[r.me] : null;
  const they = roleMap ? roleMap[r.they] : null;

  const yanfaText = useMemo(() => {
    if (!activeFt || !activeCast || activeLunarMonth == null) return "";
    const text = buildYanqinYanfaSnapshot({
      year: activeFt.year, month: activeFt.month, day: activeFt.day,
      hour: activeFt.hour, lunarMonth: activeLunarMonth,
    }, { settings: activeSettings, cast: activeCast, mq: activeMq }) as string;
    return text && restored ? `[已载入事盘：${restored.name}]\n${text}` : text;
  }, [activeFt, activeCast, activeLunarMonth, activeMq, activeSettings, restored]);
  const snapshotSource = !restored && chart ? sourceSignature(chart) : "";
  const snapshotTime = activeFt?.timeStr || "";
  const displayingCase = !!restored;

  useEffect(() => {
    invalidateTechniqueSnapshot("xianqin");
    if (!yanfaText || !snapshotTime) return;
    if (!displayingCase) {
      saveTechniqueSnapshot("xianqin", yanfaText, {
        tab: "yanfa", builder: "buildYanqinYanfaSnapshot",
        ...(snapshotSource ? { sourceSignature: snapshotSource } : {}),
      });
    }
    return registerAiSnapshot("xianqin.yanfa", () => ({
      id: "xianqin.yanfa", title: `演法快照（万化仙禽 · ${snapshotTime}）`, text: yanfaText,
      ...(snapshotSource ? { sourceSignature: snapshotSource } : {}),
    }));
  }, [yanfaText, snapshotTime, displayingCase, snapshotSource]);

  const [sub, setSub] = useState<string>(initialSub || (embedded ? "pan" : "zeri"));
  const school = PRESETS_MAP[activeSettings.school]?.label || "自定义";
  const mainDate = dateStr ?? chart?.dateStr ?? chart?.params?.date;
  const rawMainTime = timeStr ?? chart?.timeStr ?? chart?.params?.time;
  const mainTime = typeof rawMainTime === "string" && /^\d{2}:\d{2}$/.test(rawMainTime) ? `${rawMainTime}:00` : rawMainTime;
  const mainZone = chart?.params?.zone;
  const sex = mainGender(gender ?? chart?.params?.gender);
  const mainRequest: XianQinMainRequest | null = typeof mainDate === "string" && mainDate && typeof mainTime === "string" && mainTime && typeof mainZone === "string" && mainZone && sex
    ? { date: mainDate, time: mainTime, zone: mainZone, gender: sex }
    : null;

  const renderSub = (key: string) => {
    if (key === "stars" || key === "yunxian") {
      return <XianQinMainSections request={mainRequest} restored={!!restored} tab={key} />;
    }
    const needCast = ["pan", "qiqin", "zeri", "zhanbu", "toutai"].includes(key);
    if (needCast && (!activeFt || !activeCast)) return <NoTimeCard />;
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

  if (embedded) {
    return (
      <div className="xianqin-yanfa">
        <XianQinCaseArchive
          repository={repository}
          buildSave={() => buildXianQinCase({ chart, dateStr, timeStr, gender, ft, lunarMonth, cast, mq, settings, sub })}
          saveBlockedReason={saveBlockedReason}
          loadedId={restored?.recordId ?? null}
          loadedName={restored?.name}
          onLoad={(snapshot) => {
            setRestored(snapshot);
            onCaseChange?.(snapshot);
            if (SUBS.some((item) => item.key === snapshot.sub && !["stars", "yunxian"].includes(item.key))) setSub(snapshot.sub);
          }}
          onClearLoaded={() => { setRestored(null); onCaseChange?.(null); }}
        />
        <div className={`${NOTE_CLS} my-2`}>
          {activeFt ? <>取用时间 <b className="text-xy-text">{activeFt.timeStr}</b> · 流派 {school}</> : <>暂无数据：请提供有效时间。</>}
          {restored && <div>当前显示已载入事盘「{restored.name}」的档案原结果。</div>}
        </div>
        <XqTabs items={SUBS.filter((item) => item.key !== "stars" && item.key !== "yunxian")} value={sub} onChange={setSub} render={renderSub} />
      </div>
    );
  }

  return (
    <ResultShell
      kind="xianqin"
      rootClassName="xianqin-shell"
      style={{ display: "flex", flexDirection: "column", gap: 10, width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
      tools={{ kind: "xianqin", conclusionText: yanfaText }}
      bodyClassName="xianqin-panel"
      bodyStyle={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap", padding: 4, width: "100%", maxWidth: "100%", boxSizing: "border-box" }}
    >
      <div className="min-w-[210px] max-w-full flex-[0_1_230px]">
        <XianQinCaseArchive
          repository={repository}
          buildSave={() => buildXianQinCase({ chart, dateStr, timeStr, gender, ft, lunarMonth, cast, mq, settings, sub })}
          saveBlockedReason={saveBlockedReason}
          loadedId={restored?.recordId ?? null}
          loadedName={restored?.name}
          onLoad={(snapshot) => {
            setRestored(snapshot);
            if (SUBS.some((item) => item.key === snapshot.sub)) setSub(snapshot.sub);
          }}
          onClearLoaded={() => { setRestored(null); }}
        />
        <YanfaControls settings={activeSettings} disabled={!!restored} />
        <Card size="sm" className={YANFA_CARD}>
          <div className={NOTE_CLS}>
            {activeFt
              ? <span>取用时间 <b className="text-xy-text">{activeFt.timeStr}</b></span>
              : <span>{MISSING}：请传入出生/目标时间（dateStr/timeStr 或 chart.params.date/time）。</span>}
            <div className="mt-0.5">流派 · {school}</div>
            {restored ? <div className="mt-0.5">当前显示已载入事盘「{restored.name}」的档案原结果。</div> : null}
          </div>
        </Card>
      </div>

      <div className="min-w-[280px] max-w-full flex-[1_1_300px]">
        <YanQinChartCard cast={activeCast} me={me} they={they} />
      </div>

      <div className="min-w-0 max-w-full flex-[1_1_380px]">
        <XqTabs items={SUBS} value={sub} onChange={setSub} render={renderSub} />
      </div>
    </ResultShell>
  );
}
