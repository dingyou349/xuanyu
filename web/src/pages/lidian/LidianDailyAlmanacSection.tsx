import { useMemo, useState } from "react";
import { Calendar, CalendarDays, ChevronLeft, ChevronRight, Compass, HelpCircle, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChineseZodiacIcon } from "@/components/shared/EasternSymbolIcon";
import { AlmanacPillarsBar, AlmanacYiJiBlock } from "../../components/almanac";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { qimenYearGuaFor } from "../../platform/calendar/qimenYearGua";
import { getActiveProfile } from "../../profile/profileManager";
import { getRealtimeCosmicSnapshot } from "../../MobileDashboardPortal";
import { readEffectiveSolarTerm, readSolarTermPref, type SolarTermState } from "../../design/solarTerms";
import { formatCivilYmd, hourToShichenIndex, shichenRangeToHour, shiftLocalDate } from "./lidianData";
import { lookupAlmanacTerm, type AlmanacGlossaryEntry } from "./lidianAlmanacGlossary";
import type { HuangliDayData } from "./lidianHuangliTypes";
import { LidianHoursRibbon, type AlmanacHourItem } from "./LidianHoursRibbon";
import { computeDayTongshuDeep, computePersonalDayInsight } from "./lidianPersonalDay";
import { LidianPersonalDayCard } from "./LidianPersonalDayCard";
import { LidianDeepAlmanacPanel } from "./LidianDeepAlmanacPanel";
import { LidianTelemetryStrip } from "./LidianTelemetryStrip";
import { getPentadGloss } from "./pentadGlosses";
import { useAlmanacClock } from "./useAlmanacClock";

export interface LidianDailyAlmanacSectionProps {
  /** 可选受控日期（与「月历择吉」「节气物候」跨栏联动）；省略时内部自管理。 */
  selectedDate?: Date;
  solarTerm?: SolarTermState;
  onSelectDate?: (date: Date) => void;
  onOpenCalendarView?: () => void;
  onOpenAlmanacDate?: (date: string, hour?: number, view?: "huangli" | "tongshu" | "nongli" | "rizi") => void;
  onCastDate?: (date: string, hour?: number) => void;
  onAskDay?: (date: string, summary: string) => void;
}

export function LidianDailyAlmanacSection({
  selectedDate: controlledDate,
  solarTerm: externalSolarTerm,
  onSelectDate,
  onOpenCalendarView,
  onOpenAlmanacDate,
  onCastDate,
  onAskDay,
}: LidianDailyAlmanacSectionProps) {
  const [internalDate, setInternalDate] = useState<Date>(() => new Date());
  const [selectedShichenIdx, setSelectedShichenIdx] = useState<number>(() => hourToShichenIndex(new Date().getHours()));
  const [retryNonce, setRetryNonce] = useState(0);
  const [drawOffset, setDrawOffset] = useState(0);
  const [activeGloss, setActiveGloss] = useState<AlmanacGlossaryEntry | null>(null);

  const selectedDate = controlledDate ?? internalDate;
  const updateDate = (next: Date | ((prev: Date) => Date)) => {
    if (onSelectDate) {
      const resolved = typeof next === "function" ? next(selectedDate) : next;
      onSelectDate(resolved);
    } else {
      setInternalDate(next);
    }
  };

  const { todayYmd, currentShichenIdx } = useAlmanacClock((prev, next) => {
    if (formatCivilYmd(selectedDate) === prev.todayYmd) {
      updateDate(next.now);
    }
    setSelectedShichenIdx((idx) => (idx === prev.currentShichenIdx ? next.currentShichenIdx : idx));
  });

  const activeProfile = useMemo(() => getActiveProfile(), []);
  const selectedYmd = formatCivilYmd(selectedDate);
  const isViewingToday = selectedYmd === todayYmd;
  const solarTerm = useMemo(
    () => externalSolarTerm ?? readEffectiveSolarTerm(selectedDate, readSolarTermPref()),
    [externalSolarTerm, selectedYmd, selectedDate],
  );

  const day = useMemo(() => {
    void retryNonce;
    try {
      return buildHuangliDay(
        selectedDate.getFullYear(),
        selectedDate.getMonth() + 1,
        selectedDate.getDate(),
        selectedDate.getHours(),
      ) as HuangliDayData;
    } catch {
      return null;
    }
  }, [selectedYmd, selectedDate, retryNonce]);

  const yearGua = useMemo(() => {
    if (!day) return null;
    try {
      return qimenYearGuaFor({
        y: selectedDate.getFullYear(),
        m: selectedDate.getMonth() + 1,
        d: selectedDate.getDate(),
        hour: 12,
      });
    } catch {
      return null;
    }
  }, [day, selectedYmd, selectedDate]);

  const deep = useMemo(
    () => (day ? computeDayTongshuDeep(selectedDate) : { donggong: null, wutu: null }),
    [day, selectedYmd, selectedDate],
  );
  const personalInsight = useMemo(
    () => (day ? computePersonalDayInsight(activeProfile, selectedDate, drawOffset) : null),
    [day, activeProfile, selectedYmd, selectedDate, drawOffset],
  );
  const cosmic = useMemo(() => (isViewingToday ? getRealtimeCosmicSnapshot() : null), [isViewingToday, todayYmd]);

  const hoursList: AlmanacHourItem[] = useMemo(
    () => (Array.isArray(day?.times) ? (day.times as AlmanacHourItem[]).slice(0, 12) : []),
    [day],
  );

  const activeHour = hoursList[selectedShichenIdx] ?? hoursList[0] ?? null;
  const activeHourNum = activeHour ? shichenRangeToHour(activeHour.range) : 12;

  const stepDay = (delta: number) => {
    updateDate((prev) => shiftLocalDate(prev, delta));
    setActiveGloss(null);
  };

  const resetToday = () => {
    const now = new Date();
    updateDate(now);
    setSelectedShichenIdx(hourToShichenIndex(now.getHours()));
    setActiveGloss(null);
  };

  const handleDatePick = (raw: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
    if (!match) return;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const dayOfMonth = Number(match[3]);
    const parsed = new Date(year, month - 1, dayOfMonth, selectedDate.getHours(), 0, 0);
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== month - 1 ||
      parsed.getDate() !== dayOfMonth
    ) {
      return;
    }
    updateDate(parsed);
    setActiveGloss(null);
  };

  const inspectTerm = (termKey: string, categoryHint?: string) => {
    const entry = lookupAlmanacTerm(termKey, categoryHint);
    if (!entry) return;
    setActiveGloss((prev) => (prev?.term === entry.term ? null : entry));
  };

  if (!day) {
    return (
      <section className="xy-lidian-almanac xy-lidian-almanac-fallback" role="alert" aria-label="当日实时日课通书台">
        <div className="xy-lidian-almanac-fallback-copy">
          <strong>当日日课暂时未能载入</strong>
          <p>你可以重新计算当前日期，或回到今日通书继续查看。</p>
        </div>
        <div className="xy-lidian-almanac-fallback-actions">
          <Button variant="default" size="sm" type="button" onClick={() => setRetryNonce((n) => n + 1)}>
            <RotateCcw size={13} aria-hidden="true" />
            <span>重新载入</span>
          </Button>
          {!isViewingToday && (
            <Button variant="outline" size="sm" type="button" onClick={resetToday}>
              <span>回到今日</span>
            </Button>
          )}
        </div>
      </section>
    );
  }

  const yiList: string[] = Array.isArray(day.yi) ? day.yi : [];
  const jiList: string[] = Array.isArray(day.ji) ? day.ji : [];
  const formattedDayTitle = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(selectedDate);

  const daySummaryForAi = `${day.solar.ymd} 星期${day.solar.week} · 农历${day.lunar.text}（${day.lunar.yearGZ}年 ${day.lunar.monthGZ}月 ${day.lunar.dayGZ}日）· 建除${day.jianchu?.name} · ${day.huanghei?.dao}${day.huanghei?.shen} · 宜：${yiList.slice(0, 6).join("、") || "无"}；忌：${jiList.slice(0, 6).join("、") || "无"}`;
  const currentPentadGloss = getPentadGloss(solarTerm.pentad.name);

  return (
    <div className="xy-lidian-today-workspace">
      <section className="xy-lidian-almanac" aria-label="当日实时日课通书台">
        {/* 顶栏：日期与切日操纵 */}
        <div className="xy-lidian-almanac-head">
          <div className="xy-lidian-almanac-date-group">
            <div className="xy-lidian-almanac-eyebrow">
              <span className="xy-seal-badge xy-seal-badge--pill">
                {isViewingToday ? "今日通书" : "所选日课"}
              </span>
              <span className="xy-telemetry-num text-[11.5px] text-xy-text-muted">
                {day.solar.ymd} · 星期{day.solar.week}
              </span>
              {day.lunar.jieqi && (
                <span className="xy-lidian-tag is-term">
                  {day.lunar.jieqi}
                  {day.lunar.jieqiTime ? ` ${day.lunar.jieqiTime.slice(11, 16)}` : ""}
                </span>
              )}
              {day.shujiu && <span className="xy-lidian-tag is-term">{day.shujiu}</span>}
              {day.fu && <span className="xy-lidian-tag is-festival">{day.fu}</span>}
              {Array.isArray(day.solar.festivals) && day.solar.festivals.length > 0 && (
                <span className="xy-lidian-tag is-festival">{day.solar.festivals[0]}</span>
              )}
            </div>
            <div className="xy-lidian-almanac-title-row">
              <time className="xy-lidian-almanac-solar">{formattedDayTitle}</time>
              <span className="xy-lidian-almanac-lunar inline-flex items-center gap-1.5">
                <span>农历 {day.lunar.text} ·</span>
                <ChineseZodiacIcon animal={day.lunar.shengxiao} size={14} />
                <span>属{day.lunar.shengxiao}</span>
              </span>
            </div>
          </div>

          <div className="xy-lidian-date-controls" role="group" aria-label="日课日期切换">
            {!isViewingToday && (
              <Button variant="outline" size="compact" type="button" className="max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)" onClick={resetToday}>
                <RotateCcw size={12} aria-hidden="true" />
                <span>回今日</span>
              </Button>
            )}
            <Button variant="outline" size="icon-sm" type="button" aria-label="前一日" title="查看前一日日课" className="xy-lidian-date-step-btn max-md:size-(--xy-touch) max-md:min-h-(--xy-touch) max-md:min-w-(--xy-touch)" onClick={() => stepDay(-1)}>
              <ChevronLeft size={15} aria-hidden="true" />
            </Button>
            <Input unstyled type="date" aria-label="直选日课日期" title="点击直跳公历日期" value={selectedYmd} onChange={(event) => handleDatePick(event.target.value)} className="xy-lidian-date-input xy-telemetry-num" />
            <Button variant="outline" size="icon-sm" type="button" aria-label="次日" title="查看次日日课" className="xy-lidian-date-step-btn max-md:size-(--xy-touch) max-md:min-h-(--xy-touch) max-md:min-w-(--xy-touch)" onClick={() => stepDay(1)}>
              <ChevronRight size={15} aria-hidden="true" />
            </Button>
            {onOpenCalendarView && (
              <Button variant="outline" size="icon-sm" type="button" aria-label="打开农历月历" title="在月历中挑选日期" className="xy-lidian-date-step-btn xy-lidian-calendar-shortcut-btn max-md:size-(--xy-touch) max-md:min-h-(--xy-touch) max-md:min-w-(--xy-touch) max-[359px]:hidden" onClick={onOpenCalendarView}>
                <CalendarDays size={15} aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>

        {/* 四柱干支 + 可点击查白话的历法遥测芯片 */}
        <div className="xy-lidian-pillars-band">
          <AlmanacPillarsBar
            ariaLabel="当日干支历柱"
            className="xy-lidian-pillars-grid"
            pillars={[
              { label: "年柱", value: day.lunar.yearGZ },
              { label: "月柱", value: day.lunar.monthGZ },
              { label: "日柱", value: day.lunar.dayGZ, primary: true },
              {
                label: activeHour ? `${activeHour.ganzhi.slice(-1)}时` : "时柱",
                value: activeHour?.ganzhi || "—",
              },
            ]}
          />

          <LidianTelemetryStrip
            day={day}
            cosmic={cosmic}
            activeGloss={activeGloss}
            onInspectTerm={inspectTerm}
            onCloseGloss={() => setActiveGloss(null)}
          />
        </div>

        {/* 宜忌 + 冲煞 / 彭祖 / 胎神纳音 */}
        <div className="xy-lidian-yiji-col">
          <AlmanacYiJiBlock
            key={selectedYmd}
            limit={10}
            rows={[
              { kind: "good", badge: "宜", items: yiList, emptyText: "诸事温和" },
              { kind: "bad", badge: "忌", items: jiList, emptyText: "余事勿取" },
            ]}
          />

          <div className="xy-lidian-facts-strip">
            <button type="button" className="xy-lidian-fact-cell" onClick={() => inspectTerm("冲煞")}>
              <span className="xy-lidian-fact-head">
                <span>冲煞</span>
                <HelpCircle size={11} aria-hidden="true" />
              </span>
              <strong className="text-xy-seal">
                冲{day.chong?.desc || "—"} 煞{day.chong?.sha || "—"}
              </strong>
            </button>
            <button type="button" className="xy-lidian-fact-cell" onClick={() => inspectTerm("彭祖百忌")}>
              <span className="xy-lidian-fact-head">
                <span>彭祖百忌</span>
                <HelpCircle size={11} aria-hidden="true" />
              </span>
              <strong>{day.pengzu ? `${day.pengzu.gan} · ${day.pengzu.zhi}` : "—"}</strong>
            </button>
            <button type="button" className="xy-lidian-fact-cell" onClick={() => inspectTerm("纳音")}>
              <span className="xy-lidian-fact-head">
                <span>胎神 / 纳音</span>
                <HelpCircle size={11} aria-hidden="true" />
              </span>
              <strong>{day.tai || "—"} · {day.nayin || "—"}</strong>
            </button>
          </div>
        </div>

        {/* 十二时辰吉凶连体发丝刻盘 */}
        <LidianHoursRibbon
          hoursList={hoursList}
          selectedShichenIdx={selectedShichenIdx}
          currentShichenIdx={currentShichenIdx}
          isViewingToday={isViewingToday}
          onSelectShichen={setSelectedShichenIdx}
        />

        {/* 底部跨页快捷动作 */}
        <div className="xy-lidian-almanac-actions">
          {onAskDay && (
            <Button
              variant="default"
              size="sm"
              type="button"
              onClick={() => onAskDay(selectedYmd, isViewingToday && personalInsight ? personalInsight.rhythm.askDayPrompt : daySummaryForAi)}
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>{isViewingToday ? "问灵枢今日运势" : "问策该日"}</span>
            </Button>
          )}
          {onCastDate && (
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => onCastDate(selectedYmd, activeHourNum)}
            >
              <Compass size={14} aria-hidden="true" />
              <span>以此日时起盘</span>
            </Button>
          )}
          {onOpenAlmanacDate && (
            <>
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => onOpenAlmanacDate(selectedYmd, activeHourNum, "huangli")}
              >
                <Calendar size={14} aria-hidden="true" />
                <span>完整老黄历</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => onOpenAlmanacDate(selectedYmd, activeHourNum, "rizi")}
              >
                <span>日子馆择日</span>
              </Button>
            </>
          )}
        </div>
      </section>

      {/* 右栏（桌面）/ 下方顺流（移动）：个人流日与每日一签 + 渐进折叠深度通书历注 */}
      <div className="xy-lidian-today-side">
        {personalInsight && (
          <LidianPersonalDayCard
            day={day}
            insight={personalInsight}
            termName={solarTerm.current.name}
            pentadLabel={solarTerm.pentad.label}
            pentadGloss={currentPentadGloss}
            isViewingToday={isViewingToday}
            onRedrawCard={() => setDrawOffset((n) => n + 1)}
            onAskDay={onAskDay}
          />
        )}

        <LidianDeepAlmanacPanel
          day={day}
          yearGua={yearGua}
          deep={deep}
          onInspectTerm={inspectTerm}
        />
      </div>
    </div>
  );
}
