import { useMemo, useState } from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Compass, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChineseZodiacIcon, LunarMansionIcon } from "@/components/shared/EasternSymbolIcon";
import { HexagramIcon } from "@/components/shared/HexagramIcon";
import { MoonPhaseIcon } from "@/components/shared/MoonPhaseIcon";
import { ZodiacIcon } from "@/components/shared/ZodiacIcon";
import { AlmanacCompassGrid, AlmanacPillarsBar, AlmanacYiJiBlock } from "../../components/almanac";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { qimenYearGuaFor } from "../../platform/calendar/qimenYearGua";
import { getRealtimeCosmicSnapshot } from "../../MobileDashboardPortal";
import { formatCivilYmd, hourToShichenIndex, shichenRangeToHour, shiftLocalDate } from "./lidianData";
import type { HuangliDayData } from "./lidianHuangliTypes";
import { LidianHoursRibbon, type AlmanacHourItem } from "./LidianHoursRibbon";
import { useAlmanacClock } from "./useAlmanacClock";

export interface LidianDailyAlmanacSectionProps {
  onOpenAlmanacDate?: (date: string, hour?: number, view?: "huangli" | "tongshu" | "nongli" | "rizi") => void;
  onCastDate?: (date: string, hour?: number) => void;
  onAskDay?: (date: string, summary: string) => void;
}

export function LidianDailyAlmanacSection({
  onOpenAlmanacDate,
  onCastDate,
  onAskDay,
}: LidianDailyAlmanacSectionProps) {
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [selectedShichenIdx, setSelectedShichenIdx] = useState<number>(() => hourToShichenIndex(new Date().getHours()));
  const [retryNonce, setRetryNonce] = useState(0);
  const [guaOpen, setGuaOpen] = useState(false);
  const [mobileGodsOpen, setMobileGodsOpen] = useState(false);

  const { todayYmd, currentShichenIdx } = useAlmanacClock((prev, next) => {
    setSelectedDate((current) => (formatCivilYmd(current) === prev.todayYmd ? next.now : current));
    setSelectedShichenIdx((idx) => (idx === prev.currentShichenIdx ? next.currentShichenIdx : idx));
  });

  const selectedYmd = formatCivilYmd(selectedDate);
  const isViewingToday = selectedYmd === todayYmd;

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
  }, [selectedYmd, selectedDate]);

  const cosmic = useMemo(() => (isViewingToday ? getRealtimeCosmicSnapshot() : null), [isViewingToday, todayYmd]);

  const hoursList: AlmanacHourItem[] = useMemo(
    // lunar-javascript 返回 13 段（早子 + 丑..亥 + 晚子），主横带展示标准 12 时辰（2×6 网格无孤儿格）
    () => (Array.isArray(day?.times) ? (day.times as AlmanacHourItem[]).slice(0, 12) : []),
    [day],
  );

  const activeHour = hoursList[selectedShichenIdx] ?? hoursList[0] ?? null;
  const activeHourNum = activeHour ? shichenRangeToHour(activeHour.range) : 12;

  const collapseDetails = () => { setGuaOpen(false); };

  const stepDay = (delta: number) => {
    setSelectedDate((prev) => shiftLocalDate(prev, delta));
    collapseDetails();
  };

  const resetToday = () => {
    const now = new Date();
    setSelectedDate(now);
    setSelectedShichenIdx(hourToShichenIndex(now.getHours()));
    collapseDetails();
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
    setSelectedDate(parsed);
    collapseDetails();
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
  const isYellowDay = day.tianshen?.type === "黄道" || day.huanghei?.dao === "黄道";
  const formattedDayTitle = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(selectedDate);

  const daySummaryForAi = `${day.solar.ymd} 星期${day.solar.week} · 农历${day.lunar.text}（${day.lunar.yearGZ}年 ${day.lunar.monthGZ}月 ${day.lunar.dayGZ}日）· 建除${day.jianchu?.name} · ${day.huanghei?.dao}${day.huanghei?.shen} · 宜：${yiList.slice(0, 6).join("、") || "无"}；忌：${jiList.slice(0, 6).join("、") || "无"}`;

  return (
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
        </div>
      </div>

      {/* 四柱干支（共享 Apple Bento 干支带） + 历法遥测带 */}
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

        <dl className="xy-lidian-telemetry-strip">
          <div className="xy-lidian-telemetry-item">
            <dt>建除</dt>
            <dd className={day.jianchu?.jx === "good" ? "is-good" : day.jianchu?.jx === "bad" ? "is-bad" : ""}>
              {day.jianchu?.name}（{day.jianchu?.jx === "good" ? "吉" : "凶"}）
            </dd>
          </div>
          <div className="xy-lidian-telemetry-item">
            <dt>黄黑道</dt>
            <dd className={isYellowDay ? "is-good" : "is-bad"}>
              {day.tianshen?.type || day.huanghei?.dao} · {day.tianshen?.name || day.huanghei?.shen}
            </dd>
          </div>
          <div className="xy-lidian-telemetry-item">
            <dt>二十八宿</dt>
            <dd className="inline-flex items-center gap-1">
              <LunarMansionIcon mansion={day.xiu?.name} size={14} tone="wuxing" />
              <span>{day.xiu?.name}宿（{day.xiu?.luck}）</span>
            </dd>
          </div>
          {day.liuyao && (
            <div className="xy-lidian-telemetry-item">
              <dt>六曜</dt>
              <dd>{day.liuyao}</dd>
            </div>
          )}
          {day.nineStar?.name && (
            <div className="xy-lidian-telemetry-item">
              <dt>日九星</dt>
              <dd>{day.nineStar.name}</dd>
            </div>
          )}
          {cosmic ? (
            <div className="xy-lidian-telemetry-item">
              <dt>今日天象</dt>
              <dd className="inline-flex items-center gap-1">
                <MoonPhaseIcon elongation={cosmic.elongation} size={13} />
                <span>{cosmic.phaseName} · 日</span>
                <ZodiacIcon sign={cosmic.sunSign} size={12} />
                <span>{cosmic.sunSign} · 月</span>
                <ZodiacIcon sign={cosmic.moonSign} size={12} />
                <span>{cosmic.moonSign}</span>
              </dd>
            </div>
          ) : day.yuexiang ? (
            <div className="xy-lidian-telemetry-item">
              <dt>月相</dt>
              <dd className="inline-flex items-center gap-1">
                <MoonPhaseIcon phase={day.yuexiang} size={13} />
                <span>{day.yuexiang}</span>
              </dd>
            </div>
          ) : null}
        </dl>
      </div>

      {/* 主体两栏：左宜忌与历注，右五神方位与奇门年卦（移动端默认轻折叠） */}
      <div className="xy-lidian-almanac-body">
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
            <div>
              <span>冲煞</span>
              <strong className="text-xy-seal">
                冲{day.chong?.desc || "—"} 煞{day.chong?.sha || "—"}
              </strong>
            </div>
            <div>
              <span>彭祖百忌</span>
              <strong>
                {day.pengzu ? `${day.pengzu.gan} · ${day.pengzu.zhi}` : "—"}
              </strong>
            </div>
            <div>
              <span>胎神 / 纳音</span>
              <strong>
                {day.tai || "—"} · {day.nayin || "—"}
              </strong>
            </div>
          </div>
        </div>

        <aside
          className={`xy-lidian-gods-col${mobileGodsOpen ? " is-mobile-open" : ""}`}
          aria-label="神煞方位与奇门年卦"
        >
          <button
            type="button"
            className="xy-lidian-gods-mobile-toggle"
            aria-expanded={mobileGodsOpen}
            onClick={() => setMobileGodsOpen((v) => !v)}
          >
            <span className="font-display text-[13px] font-semibold text-xy-text">
              五神方位 · 岁破三煞{yearGua ? ` · ${yearGua.name}卦` : ""}
            </span>
            <span className="inline-flex items-center gap-1 text-[11.5px] text-xy-text-muted">
              <span>{mobileGodsOpen ? "收起" : "展开"}</span>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className={`transition-transform duration-150${mobileGodsOpen ? " rotate-180" : ""}`}
              />
            </span>
          </button>

          <div className="xy-lidian-gods-content">
            <div className="xy-lidian-mini-heading">
              <span>五神方位</span>
              <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                日禄 {day.lu || "—"}
              </span>
            </div>
            <AlmanacCompassGrid
              entries={[
                { label: "喜神", value: day.positions?.xi },
                { label: "福神", value: day.positions?.fu },
                { label: "财神", value: day.positions?.cai },
                { label: "阳贵", value: day.positions?.yangGui },
                { label: "阴贵", value: day.positions?.yinGui },
                { label: "太岁", value: day.yearGods?.taisui?.dir },
              ]}
            />

            {day.yearGods && (
              <p className="xy-lidian-yeargods-note">
                岁破 {day.yearGods.suipo?.zhi}（{day.yearGods.suipo?.dir}）· 三煞 {day.yearGods.sansha?.ju || "—"}
              </p>
            )}

            {yearGua && (
              <div className="xy-lidian-yeargua-box">
                <Button
                  variant="ghost"
                  size="compact"
                  type="button"
                  className="xy-lidian-yeargua-trigger h-auto min-h-8 w-full justify-between rounded-(--xy-radius-codex) border-0 bg-transparent px-1.5 font-display text-[12.5px] font-medium text-xy-gold shadow-none hover:border-transparent hover:bg-xy-surface-sunken hover:text-xy-gold max-md:min-h-(--xy-touch)"
                  aria-expanded={guaOpen}
                  onClick={() => setGuaOpen((v) => !v)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <HexagramIcon hexagram={yearGua.name} size={14} />
                    <span>奇门年卦 · {yearGua.name}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-sans text-[11px] font-normal text-xy-text-muted">
                    <span>{guaOpen ? "收起" : "释义"}</span>
                    <ChevronDown
                      size={13}
                      aria-hidden="true"
                      className={`transition-transform duration-150${guaOpen ? " rotate-180" : ""}`}
                    />
                  </span>
                </Button>
                {guaOpen && (
                  <div className="xy-lidian-yeargua-detail">
                    {yearGua.guaCi && <p className="font-display text-xy-text">{yearGua.guaCi}</p>}
                    {yearGua.desc && <p className="text-xy-text-secondary">{yearGua.desc}</p>}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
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
        <div className="xy-lidian-action-group">
          {onOpenAlmanacDate && (
            <>
              <Button
                variant="default"
                size="sm"
                type="button"
                onClick={() => onOpenAlmanacDate(selectedYmd, activeHourNum, "huangli")}
              >
                <Calendar size={14} aria-hidden="true" />
                <span>查看该日老黄历</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={() => onOpenAlmanacDate(selectedYmd, activeHourNum, "rizi")}
              >
                <span>个性化择日（日子馆）</span>
              </Button>
            </>
          )}
        </div>
        <div className="xy-lidian-action-group">
          {onCastDate && (
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => onCastDate(selectedYmd, activeHourNum)}
            >
              <Compass size={14} aria-hidden="true" />
              <span>以此日时起奇门局</span>
            </Button>
          )}
          {onAskDay && (
            <Button
              variant="outline"
              size="sm"
              type="button"
              onClick={() => onAskDay(selectedYmd, daySummaryForAi)}
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>问策该日</span>
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
