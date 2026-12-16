import { Button as ShadcnButton } from "@/components/ui/button";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, RotateCcw } from "lucide-react";
import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import {
  asBaZiResult,
  getStemCell,
  type BaZiFormattedDayRow,
  type BaZiFormattedMonthRow,
  type BaZiLuckPillar,
  type BaZiPillarLike,
  type BaZiPillarNode,
  type BaZiResultInput,
} from "./baziTypes";
import {
  EL_EN_TO_ZH,
  GAN_ELEMENT,
  NaYin,
  ZHI_CANG_GAN,
  ZHI_MAIN_STEM,
  baziAgeValue,
  getBaZiLuckList,
  getChangSheng,
  getDayGanzi,
  getRelation,
  getXunEmpty,
  julianDayIndex,
} from "./flow/baziLuckData";
import { FlowLevelStrip, useKeepSelectedFlowInView } from "./flow/BaZiFlowLevelStrip";
import { useBaZiNativeFlows } from "./flow/useBaZiNativeFlows";

export {
  NaYin,
  julianDayIndex,
  getDayGanzi,
  getRelation,
  ZHI_CANG_GAN,
  getXunEmpty,
  getChangSheng,
  baziAgeValue,
  getBaZiLuckList,
};

export interface FlowSelection {
  luckId: string;
  yearId: string;
  monthId: string;
  dayId: string;
  luckType: "small" | "direct" | string;
  luckStartYear: number | null;
  year: number | null;
  luckRaw?: BaZiPillarNode | null;
  yearRaw?: BaZiPillarNode | null;
  luckPillar: BaZiLuckPillar | BaZiPillarLike;
  yearPillar: BaZiLuckPillar | BaZiPillarLike;
  monthPillar?: BaZiFormattedMonthRow | BaZiPillarLike;
  dayPillar?: BaZiFormattedDayRow | BaZiPillarLike;
}

export interface BaZiLuckFlowPanelProps {
  baziResult: BaZiResultInput;
  selectedLuckIdx?: number;
  onSelectLuckIdx?: (idx: number) => void;
  selectedYearIdx?: number;
  onSelectYearIdx?: (idx: number) => void;
  selectedMonthIdx?: number;
  onSelectMonthIdx?: (idx: number) => void;
  selectedDayIdx?: number;
  onSelectDayIdx?: (idx: number) => void;
  onSelectionChange?: (selection: FlowSelection) => void;
  showXiaoyun?: boolean;
  ageStyle?: "nominal" | "real";
  /** Collapse 流月/流日/流时 behind an explicit toggle button (used by redesigned studio). */
  fineFlowCollapsible?: boolean;
  fineFlowExpanded?: boolean;
  onToggleFineFlow?: () => void;
  onStepYear?: (delta: -1 | 1) => void;
  onResetToCurrent?: () => void;
  isTimelineModified?: boolean;
  /** Optional favorable/unfavorable five-element hints (木/火/土/金/水) for subtle card badges. */
  xiElements?: string[];
  jiElements?: string[];
}

export const BaZiLuckFlowPanel: React.FC<BaZiLuckFlowPanelProps> = React.memo(({
  baziResult,
  selectedLuckIdx: propSelectedLuckIdx,
  onSelectLuckIdx,
  selectedYearIdx: propSelectedYearIdx,
  onSelectYearIdx,
  selectedMonthIdx: propSelectedMonthIdx,
  onSelectMonthIdx,
  selectedDayIdx: propSelectedDayIdx,
  onSelectDayIdx,
  onSelectionChange,
  showXiaoyun = true,
  ageStyle = "nominal",
  fineFlowCollapsible = false,
  fineFlowExpanded = false,
  onToggleFineFlow,
  onStepYear,
  onResetToCurrent,
  isTimelineModified = false,
  xiElements,
  jiElements,
}) => {
  const baziData = asBaZiResult(baziResult);
  const xiSet = useMemo(() => new Set(xiElements || []), [xiElements]);
  const jiSet = useMemo(() => new Set(jiElements || []), [jiElements]);

  const evaluateTone = useCallback(
    (stem?: string, branch?: string): "xi" | "ji" | null => {
      if (!xiSet.size && !jiSet.size) return null;
      const bEl = branch ? EL_EN_TO_ZH[GAN_ELEMENT[ZHI_MAIN_STEM[branch]]] : "";
      const sEl = stem ? EL_EN_TO_ZH[GAN_ELEMENT[stem]] : "";
      if (bEl && xiSet.has(bEl)) return "xi";
      if (bEl && jiSet.has(bEl)) return "ji";
      if (sEl && xiSet.has(sEl)) return "xi";
      if (sEl && jiSet.has(sEl)) return "ji";
      return null;
    },
    [xiSet, jiSet],
  );

  const dayStem = getStemCell(baziData.fourColumns?.day);
  const luckList = useMemo(
    () => getBaZiLuckList(baziResult, showXiaoyun, ageStyle),
    [baziResult, showXiaoyun, ageStyle],
  );

  const [localLuckIdx, setLocalLuckIdx] = useState<number>(0);
  const selectedLuckIdx = propSelectedLuckIdx !== undefined ? propSelectedLuckIdx : localLuckIdx;
  const currentLuck = luckList[selectedLuckIdx] || luckList[0];

  const [localYearIdx, setLocalYearIdx] = useState<number>(0);
  const selectedYearIdx = propSelectedYearIdx !== undefined ? propSelectedYearIdx : localYearIdx;
  const yearList = currentLuck?.subYears || [];
  const currentYear = yearList[selectedYearIdx] || yearList[0];

  const luckGroupRef = useRef<HTMLDivElement>(null);
  const yearGroupRef = useRef<HTMLDivElement>(null);
  const monthGroupRef = useRef<HTMLDivElement>(null);
  const dayGroupRef = useRef<HTMLDivElement>(null);
  const hourGroupRef = useRef<HTMLDivElement>(null);

  const {
    monthList,
    dayList,
    hourList,
    selectedMonthIdx,
    selectedDayIdx,
    selectedHourIdx,
    setLocalMonthIdx,
    setLocalDayIdx,
    setLocalHourIdx,
    currentMonth,
    currentDay,
    currentHour,
    monthState,
    dayState,
    hourState,
  } = useBaZiNativeFlows({
    baziResult,
    baziData,
    dayStem,
    currentYear,
    propSelectedMonthIdx,
    propSelectedDayIdx,
  });

  const handleSelectLuck = useCallback((idx: number) => {
    if (onSelectLuckIdx) onSelectLuckIdx(idx);
    else setLocalLuckIdx(idx);

    if (onSelectYearIdx) onSelectYearIdx(0);
    else setLocalYearIdx(0);

    if (onSelectMonthIdx) onSelectMonthIdx(0);
    else setLocalMonthIdx(0);

    if (onSelectDayIdx) onSelectDayIdx(0);
    else setLocalDayIdx(0);
  }, [onSelectLuckIdx, onSelectYearIdx, onSelectMonthIdx, onSelectDayIdx, setLocalMonthIdx, setLocalDayIdx]);

  const handleSelectYear = useCallback((idx: number) => {
    if (onSelectYearIdx) onSelectYearIdx(idx);
    else setLocalYearIdx(idx);

    if (onSelectMonthIdx) onSelectMonthIdx(0);
    else setLocalMonthIdx(0);

    if (onSelectDayIdx) onSelectDayIdx(0);
    else setLocalDayIdx(0);
  }, [onSelectYearIdx, onSelectMonthIdx, onSelectDayIdx, setLocalMonthIdx, setLocalDayIdx]);

  const handleSelectMonth = useCallback((idx: number) => {
    if (onSelectMonthIdx) onSelectMonthIdx(idx);
    else setLocalMonthIdx(idx);

    if (onSelectDayIdx) onSelectDayIdx(0);
    else setLocalDayIdx(0);
  }, [onSelectMonthIdx, onSelectDayIdx, setLocalMonthIdx, setLocalDayIdx]);

  const handleSelectDay = useCallback((idx: number) => {
    if (onSelectDayIdx) onSelectDayIdx(idx);
    else setLocalDayIdx(idx);
    setLocalHourIdx(0);
  }, [onSelectDayIdx, setLocalDayIdx, setLocalHourIdx]);

  useEffect(() => {
    if (!onSelectionChange) return;
    const isSmall = currentLuck?.type === "small";
    const luckPillar = currentLuck?.pillar
      ? currentLuck.pillar
      : (isSmall && currentYear ? (currentYear.smallPillar || currentYear.pillar) : null);
    const yearPillar = currentYear
      ? (isSmall && currentYear.liunianPillar ? currentYear.liunianPillar : currentYear.pillar)
      : null;
    const dayItem = dayList[selectedDayIdx] || dayList[0];

    onSelectionChange({
      luckId: currentLuck?.id || "",
      yearId: currentYear?.id || "",
      monthId: currentMonth?.id || "",
      dayId: dayItem?.id || "",
      luckType: currentLuck?.type || "direct",
      luckStartYear: currentLuck?.startYear ?? null,
      year: currentYear?.year ?? null,
      luckRaw: isSmall ? null : currentLuck?.rawDirect,
      yearRaw: (isSmall || !currentYear?.rawDirect) ? null : currentYear.rawDirect,
      luckPillar,
      yearPillar,
      monthPillar: currentMonth,
      dayPillar: dayItem,
    });
  }, [onSelectionChange, currentLuck, currentYear, currentMonth, dayList, selectedDayIdx]);

  useKeepSelectedFlowInView(luckGroupRef, luckList, selectedLuckIdx);
  useKeepSelectedFlowInView(yearGroupRef, yearList, selectedYearIdx);
  useKeepSelectedFlowInView(monthGroupRef, monthList, selectedMonthIdx);
  useKeepSelectedFlowInView(dayGroupRef, dayList, selectedDayIdx);
  useKeepSelectedFlowInView(hourGroupRef, hourList, selectedHourIdx);

  const luckStrip = useMemo(() => (
    <FlowLevelStrip
      levelClass="level-dayun"
      label="大运"
      hint="起运"
      groupRef={luckGroupRef}
      selectedIdx={selectedLuckIdx}
      onValueChange={handleSelectLuck}
      onReselect={handleSelectLuck}
      cards={luckList.map((item) => {
        const tone = item.labelOnly ? null : evaluateTone(item.stem, item.branch);
        return { ...item, key: item.id, tone, toneTitle: tone === "xi" ? "偏喜用五行运" : "偏忌神五行运" };
      })}
    />
  ), [luckList, selectedLuckIdx, handleSelectLuck, evaluateTone]);

  const yearStrip = useMemo(() => (
    yearList.length > 0 ? (
      <FlowLevelStrip
        levelClass="level-liunian"
        label="流年"
        hint={`${currentLuck?.labelOnly ? currentLuck.labelOnly.join("") : currentLuck?.ganzi}所辖`}
        groupRef={yearGroupRef}
        selectedIdx={selectedYearIdx}
        onValueChange={handleSelectYear}
        onReselect={handleSelectYear}
        cards={yearList.map((item, idx) => {
          const tone = evaluateTone(item.stem, item.branch);
          return {
            ...item,
            key: idx,
            top: item.year,
            sub: `${baziAgeValue(item.age, ageStyle)}岁`,
            tone,
            toneTitle: tone === "xi" ? "偏喜用流年" : "偏忌神流年",
          };
        })}
      />
    ) : null
  ), [yearList, currentLuck, selectedYearIdx, handleSelectYear, ageStyle, evaluateTone]);

  const monthStrip = useMemo(() => (
    currentYear ? (
      <FlowLevelStrip
        levelClass="level-liuyue"
        label="流月"
        hint={monthState === "loading" ? "计算中" : monthState === "unavailable" ? "暂不可用" : `${currentYear.year}节气`}
        groupRef={monthGroupRef}
        selectedIdx={selectedMonthIdx}
        onValueChange={handleSelectMonth}
        onReselect={handleSelectMonth}
        state={monthState}
        placeholderCount={12}
        cards={monthList.map((item, idx) => ({ ...item, key: idx, top: item.term, sub: item.dateLabel }))}
      />
    ) : null
  ), [monthList, currentYear, selectedMonthIdx, handleSelectMonth, monthState]);

  const dayStrip = useMemo(() => (
    currentYear ? (
      <FlowLevelStrip
        levelClass="level-liuri"
        label="流日"
        hint={dayState === "loading" ? "计算中" : dayState === "unavailable" ? "暂不可用" : `${currentMonth?.term}日起`}
        groupRef={dayGroupRef}
        selectedIdx={selectedDayIdx}
        onValueChange={handleSelectDay}
        onReselect={handleSelectDay}
        state={dayState}
        placeholderCount={30}
        mini
        cards={dayList.map((item, idx) => ({ ...item, key: idx, top: item.label }))}
      />
    ) : null
  ), [dayList, currentMonth, currentYear, selectedDayIdx, handleSelectDay, dayState]);

  const hourStrip = useMemo(() => (
    currentYear ? (
      <FlowLevelStrip
        levelClass="level-liushi"
        label="流时"
        hint={hourState === "loading" ? "计算中" : hourState === "unavailable" ? "暂不可用" : `${currentDay?.label} 日`}
        groupRef={hourGroupRef}
        selectedIdx={selectedHourIdx}
        onValueChange={setLocalHourIdx}
        state={hourState}
        placeholderCount={12}
        mini
        cards={hourList.map((item, idx) => ({ ...item, key: idx, top: item.label }))}
      />
    ) : null
  ), [hourList, currentDay, currentYear, selectedHourIdx, hourState, setLocalHourIdx]);

  if (!luckList.length) {
    return baziResult ? (
      <section role="status" aria-label="八字流运真源状态">
        暂无大运与流年数据。
      </section>
    ) : null;
  }

  const showFineRails = !fineFlowCollapsible || fineFlowExpanded;

  return (
    <section className="bazi-luck-flow-interactive-panel" aria-label="八字五级流盘">
      <div className="flow-panel-header">
        <div className="flow-title-row">
          <h4>{fineFlowCollapsible ? "岁运排盘 · 大运 × 流年" : "五级流盘 · 大运 × 流年 × 流月 × 流日 × 流时"}</h4>
          {(onStepYear || onResetToCurrent || (fineFlowCollapsible && onToggleFineFlow)) && (
            <div className="flow-header-actions" role="group" aria-label="岁运步进与细流控制">
              {onStepYear && (
                <>
                  <ShadcnButton type="button" size="icon-xs" variant="outline" aria-label="上一年" title="上一年" onClick={() => onStepYear(-1)}>
                    <ChevronLeft size={13} aria-hidden="true" />
                  </ShadcnButton>
                  <ShadcnButton type="button" size="icon-xs" variant="outline" aria-label="下一年" title="下一年" onClick={() => onStepYear(1)}>
                    <ChevronRight size={13} aria-hidden="true" />
                  </ShadcnButton>
                </>
              )}
              {onResetToCurrent && isTimelineModified && (
                <ShadcnButton type="button" size="xs" variant="ghost" className="flow-reset-year-btn" onClick={onResetToCurrent}>
                  <RotateCcw size={12} aria-hidden="true" />
                  <span>回到今年</span>
                </ShadcnButton>
              )}
              {fineFlowCollapsible && onToggleFineFlow && (
                <ShadcnButton type="button" size="xs" variant={fineFlowExpanded ? "secondary" : "outline"} aria-expanded={fineFlowExpanded} onClick={onToggleFineFlow}>
                  <span>{fineFlowExpanded ? "收起细流" : "流月·流日·流时"}</span>
                  {fineFlowExpanded ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
                </ShadcnButton>
              )}
            </div>
          )}
        </div>
        <div className="flow-selection-summary" role="group" aria-label="当前流盘路径">
          <span>当前：</span>
          <span className="summary-pill luck-pill">
            {currentLuck ? (currentLuck.labelOnly ? `${currentLuck.top} ${currentLuck.labelOnly.join("")}` : `${currentLuck.top} ${currentLuck.ganzi}`) : ""}
          </span>
          <span className="summary-arrow">›</span>
          <span className="summary-pill year-pill">
            {currentYear ? `${currentYear.year}年 ${currentYear.ganzi}（${baziAgeValue(currentYear.age, ageStyle)}岁）` : ""}
          </span>
          {showFineRails && (
            <>
              <span className="summary-arrow">›</span>
              <span className="summary-pill month-pill">
                {currentMonth ? `${currentMonth.term} ${currentMonth.ganzi}` : <span className="flow-summary-placeholder" aria-hidden="true" />}
              </span>
              <span className="summary-arrow">›</span>
              <span className="summary-pill day-pill">
                {currentDay ? `${currentDay.label} ${currentDay.ganzi}` : <span className="flow-summary-placeholder" aria-hidden="true" />}
              </span>
              {currentHour && (
                <>
                  <span className="summary-arrow" aria-hidden="true">›</span>
                  <span className="summary-pill hour-pill">{currentHour.label} {currentHour.ganzi}</span>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {luckStrip}
      {yearStrip}
      {showFineRails && monthStrip}
      {showFineRails && dayStrip}
      {showFineRails && hourStrip}
    </section>
  );
});
