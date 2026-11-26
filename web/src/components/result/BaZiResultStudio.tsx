import { preferredScrollBehavior } from "@/design/motion";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { BaZiFineBoard } from "../../renderers/BaZiFineBoard";
import { BaZiAncientBoard } from "../../renderers/BaZiAncientBoard";
import {
  BaZiLuckFlowPanel,
  getBaZiLuckList,
  type FlowSelection,
} from "../../renderers/BaZiLuckFlowPanel";
import { BaZiAppInfoPanel } from "../../renderers/BaZiAppInfoPanel";
import { BaZiLegacyBoard, BaZiLegacyInfoPanel } from "../../renderers/BaZiLegacyOriginal";
import { baziGenderLabel } from "../../renderers/baziOriginalContext";
import { resolveBaziJiedelta } from "../../renderers/baziJiedelta";
import {baziStyleOnSchoolChange, type BaZiChartStyle} from "../../renderers/baziSchoolStyleOriginal";
import { saveTechniqueSnapshot } from "../../ai/techniqueSnapshots";
import { buildBaziSnapshotTextGuarded } from "../../ai/original/eastern";
import {
  BaZiSettingsSidebar,
  type BaZiOpt,
} from "../../renderers/BaZiSettingsSidebar";
import { ResponsiveWorkbench } from "../workbench/ResponsiveWorkbench";
import { useCompactViewport } from "../../pages/home/useCompactViewport";
import "../../renderers/BaZiStudioLayout.css";
import { projectTechniqueText } from '../../techniques/client';
import { techniqueSnapshotMeta } from '../../techniques/chartAdapter';

export interface BaZiResultStudioProps {
  techniqueResult?: import('../../techniques/protocol').TechniqueResult;
  baziResult: any;
  columns: any;
  chartName?: string;
  chartParams?: any;
  baziChartStyle: "fine" | "simple" | "ancient";
  setBaziChartStyle: (style: "fine" | "simple" | "ancient") => void;
  baziOpt: BaZiOpt;
  setBaziOpt: React.Dispatch<React.SetStateAction<BaZiOpt>> | ((opt: BaZiOpt) => void);
  showMobileSettingsDrawer: boolean;
  setShowMobileSettingsDrawer: (show: boolean) => void;
  onRecalculate?: (updatedParams?: any, updatedName?: string) => void;
  sidebarExtra?: React.ReactNode;
  onChooseLocation?: () => void;
  detailsHeader?: React.ReactNode;
}

export function BaZiResultStudio({
  baziResult,
  techniqueResult,
  chartName,
  chartParams,
  baziChartStyle,
  setBaziChartStyle,
  baziOpt,
  setBaziOpt,
  showMobileSettingsDrawer,
  setShowMobileSettingsDrawer,
  onRecalculate,
  sidebarExtra,
  onChooseLocation,
  detailsHeader,
}: BaZiResultStudioProps) {
  const phone = useCompactViewport("(max-width: 767px)");
  const luckList = useMemo(
    () => getBaZiLuckList(baziResult, baziOpt.showXiaoyun, baziOpt.ageStyle),
    [baziResult, baziOpt.showXiaoyun, baziOpt.ageStyle]
  );
  const [selectedLuckId, setSelectedLuckId] = useState<string>("");
  const [selectedYearIdx, setSelectedYearIdx] = useState<number>(0);
  const [flowSelection, setFlowSelection] = useState<FlowSelection | null>(null);
  const selectLuckIndex = useCallback((idx: number) => {
    setSelectedLuckId(luckList[idx]?.id || "");
    setSelectedYearIdx(0);
  }, [luckList]);
  // 手机端为单列长卷：章节按钮只滚动定位，绝不隐藏任何盘面或页签。
  const scrollToZone = (id: string) => {
    if (typeof document === "undefined") return;
    const el = document.getElementById(id);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: preferredScrollBehavior(), block: "start" });
    }
  };
  // The source BaZi.js school switch is transient, not saved. A manual
  // chart-style choice disables later automatic changes for the session.
  const userStyleTouched=useRef(false);
  const autoStyleFrom=useRef<BaZiChartStyle|null>(null);
  const updateOriginalSchool=(next:BaZiOpt)=>{
    const choice=baziStyleOnSchoolChange(baziOpt,next,{
      currentStyle:baziChartStyle,restoreStyle:autoStyleFrom.current,
      userStyleTouched:userStyleTouched.current,
    });
    autoStyleFrom.current=choice.restoreStyle;
    if(choice.style!==baziChartStyle)setBaziChartStyle(choice.style);
    setBaziOpt(next);
  };
  const chooseChartStyle = (style: BaZiChartStyle) => {
    userStyleTouched.current = true;
    setBaziChartStyle(style);
    try {
      localStorage.setItem("baziChartStyle", style);
    } catch {}
  };
  const chooseOriginalSchool = (school: NonNullable<BaZiOpt["school"]>) => {
    updateOriginalSchool({
      ...baziOpt,
      school,
      showSchoolMarks: school !== "zonghe" ? true : baziOpt.showSchoolMarks,
    });
  };
  // 当排盘数据切换时按原版 resetSelection 定位到「当前公历年」所在大运/流年
  useEffect(() => {
    setFlowSelection(null);
    if (!luckList.length) {
      setSelectedLuckId("");
      setSelectedYearIdx(0);
      return;
    }
    const nowYear = new Date().getFullYear();
    let idx = luckList.findIndex((item: any) =>
      item.type === "small"
        ? (item.subYears || []).some((y: any) => y?.year === nowYear)
        : Number.isInteger(item.startYear) && nowYear >= item.startYear && nowYear < item.startYear + 10
    );
    if (idx < 0) idx = 0;
    const years = luckList[idx]?.subYears || [];
    const yIdx = years.findIndex((y: any) => y?.year === nowYear);
    setSelectedLuckId(luckList[idx]?.id || "");
    setSelectedYearIdx(yIdx >= 0 ? yIdx : 0);
    // 与原版一致：仅换盘（fullValue 变化）时重置；显示开关切换不夺走用户选择。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baziResult]);

  // ── AI 挂载快照（键：`techniqueScope || 'bazi'`，见BaZi.js:1137/1222）──
  // 只有拿到真实八字结果（baziResult.fourColumns）才写；排版走**本地实现**的原版
  // `buildBaziSnapshotText`（ai/original/eastern/baziSnapshot.ts）。
  // 没有 `bazi-legacy` 这个 scope 名：legacy 界面共用 `bazi`；
  // 只有宿主内嵌（如八字择日）显式传 techniqueScope='bazizeri' 时才另立槽位。
  useEffect(() => {
    try {
      const scope = `${(chartParams as any)?.techniqueScope || "bazi"}`;
      const text = techniqueResult ? projectTechniqueText(techniqueResult)
        : buildBaziSnapshotTextGuarded(chartParams || {}, { bazi: baziResult });
      if (!text) return;
      saveTechniqueSnapshot(scope, text, {
        tab: "bazi",
        scope,
        chartStyle: baziChartStyle,
        source: techniqueResult ? "horosa-skill" : "ai/original/eastern/baziSnapshot",
        ...(techniqueResult ? techniqueSnapshotMeta(techniqueResult) : {}),
      });
    } catch {
      /* 快照失败不影响盘面；绝不写入占位内容 */
    }
  }, [baziResult, chartParams, baziChartStyle, techniqueResult]);

  const safeLuckIdx = Math.max(
    0,
    luckList.findIndex((item: any) => item.id === selectedLuckId)
  );
  const activeLuck = luckList[safeLuckIdx] || null;
  const yearList = activeLuck?.subYears || [];
  const safeYearIdx = Math.min(
    Math.max(0, selectedYearIdx),
    Math.max(0, yearList.length - 1)
  );
  const activeYear = yearList[safeYearIdx] || null;

  // 严格按 PC 星阙端规则解析细盘呈现目标（童限小运期：小运柱入大运列、真实流年入流年列）
  const isSmallLuck = activeLuck?.type === "small" || flowSelection?.luckType === "small";
  const resolvedLuckTarget = isSmallLuck
    ? (flowSelection?.luckPillar || activeYear?.smallPillar || activeYear?.pillar)
    : (flowSelection?.luckPillar || activeLuck?.pillar || activeLuck?.rawDirect || activeLuck);
  const resolvedYearTarget = isSmallLuck
    ? (flowSelection?.yearPillar || activeYear?.liunianPillar || activeYear?.pillar)
    : (flowSelection?.yearPillar || activeYear?.pillar || activeYear?.rawDirect || activeYear);

  // 顶端元数据状态栏信息 (对齐 PC PaiBaZi.js & 截图)
  const nongli = baziResult?.nongli || {};
  const genderLabel = baziGenderLabel(baziResult?.gender ?? chartParams?.gender);
  const leap = nongli.leap ? "闰" : "";
  const lunarStr = nongli.year
    ? `${nongli.year}年${leap}${nongli.month || ""}${nongli.day || ""}`
    : "";

  const timeAlgVal = baziOpt.timeAlg ?? 0;
  const timeAlgNames: Record<number, string> = {
    0: "真太阳时",
    1: "直接时间",
    2: "春分定卯时",
    3: "平太阳时",
  };
  const formClock =
    chartParams?.date && chartParams?.time
      ? `${chartParams.date} ${chartParams.time}`
      : "";
  const clockTm = nongli.clockTime || formClock || nongli.birth || "";
  const solarTm = nongli.solarTime || nongli.birth || "";

  // 节气天数口径对齐星阙桌面端前端（含头计日）；核心旧口径少 1 天，详见 renderers/baziJiedelta.ts。
  const jiedelta = useMemo(
    () => resolveBaziJiedelta(nongli.jiedelta, chartParams?.date, chartParams?.time, chartParams?.zone),
    [nongli.jiedelta, chartParams?.date, chartParams?.time, chartParams?.zone],
  );
  const chef = nongli.chef || "";
  const detailParts = [jiedelta, chef].filter(Boolean);
  let extraLine = detailParts.length ? detailParts.join("，") : "";
  // E7 后端结论字段（spec bazi 第 3 项 result.bazi.directAge）：起运岁数，后端给出毫秒级年数；
  // 之前只在本地 offlineBazi 的 directInfo 文案里出现，后端 directAge 全库 0 消费。
  const backendDirectAge = Number((baziResult as any)?.directAge);
  if (Number.isFinite(backendDirectAge)) {
    extraLine += ` 起运：${backendDirectAge.toFixed(2)} 年（后端 directAge）`;
  }
  if (Array.isArray(baziResult?.tiaohou) && baziResult.tiaohou.length > 0) {
    extraLine += ` 调候：${baziResult.tiaohou.join("，")}`;
  }

  return (
    <div className="pc-bazi-container bazi-studio-root" data-bazi-layout="original-three-column">
      {/* 手机端单列长卷章节导航 (桌面端隐藏；只滚动定位，不隐藏任何内容) */}
      <nav className="bazi-mobile-longscroll-nav" aria-label="八字长卷章节导航">
        <ShadcnButton unstyled
          type="button"
          className="bazi-mobile-anchor-btn"
          aria-controls="bazi-zone-chart"
          onClick={() => scrollToZone("bazi-zone-chart")}
        >
          四柱盘面
        </ShadcnButton>
        <ShadcnButton unstyled
          type="button"
          className="bazi-mobile-anchor-btn"
          aria-controls={baziOpt.uiMode === "legacy" ? "bazi-zone-chart" : "bazi-zone-luck"}
          onClick={() => scrollToZone(baziOpt.uiMode === "legacy" ? "bazi-zone-chart" : "bazi-zone-luck")}
        >
           行运/流年
        </ShadcnButton>
        <ShadcnButton unstyled
          type="button"
          className="bazi-mobile-anchor-btn"
          aria-controls="bazi-zone-info"
          onClick={() => scrollToZone("bazi-zone-info")}
        >
           神煞/断语
        </ShadcnButton>
        <ShadcnButton unstyled
          type="button"
          className="bazi-mobile-anchor-btn"
          aria-controls="bazi-zone-settings"
          onClick={() => scrollToZone("bazi-zone-settings")}
        >
          参数设置
        </ShadcnButton>
      </nav>

      <ResponsiveWorkbench desktopColumns="standard" title="八字" className="pc-bazi-workspace-grid horosa-bazi-redesign-grid"
        overlayClassName="bazi-studio-root bazi-mobile-overlay" desktopStageFirst
        settingsOpen={showMobileSettingsDrawer} onSettingsOpenChange={setShowMobileSettingsDrawer}
        stage={<main className={`pc-bazi-center-stage horosa-bazi-chart-panel ${baziOpt.uiMode !== "legacy" ? "bazi-has-flow" : ""}`} data-bazi-zone="chart" id="bazi-zone-chart" aria-label="四柱盘面与行运流年">
          <div className="bazi-mobile-zone-heading">
            <div className="bazi-mobile-zone-copy">
              <strong>四柱盘面</strong>
              <small>四柱 · 十神 · 藏干 · 神煞</small>
            </div>
          </div>
          <div className="horosa-bazi-main-stack horosa-bazi-main-stack-fine">
            {/* 顶部元数据摘要横条与盘式切换钮 */}
            <div className="horosa-bazi-summary">
              <div className="horosa-bazi-summary-inner">
                <div className="horosa-bazi-summary-copy">
                  <span className="summary-gender-tag">{genderLabel}</span>
                  {lunarStr && (
                    <span className="summary-meta-item">农历 {lunarStr}</span>
                  )}
                  {clockTm && (
                    <span className="summary-meta-item">直接时间:{clockTm}</span>
                  )}
                  {solarTm && (
                    <span className="summary-meta-item">真太阳时:{solarTm}</span>
                  )}
                  <span className="summary-meta-item">
                    计算基准:{timeAlgNames[timeAlgVal] || "真太阳时"}
                  </span>
                </div>
                {extraLine && (
                  <span className="summary-extra-line">{extraLine}</span>
                )}

                {/* 盘式连纽 */}
                {baziOpt.uiMode !== "legacy" && (
                  <RadioGroup<BaZiChartStyle>
                    className="horosa-bazi-summary-style-actions flex"
                    aria-label="盘式切换"
                    value={baziChartStyle}
                    onValueChange={chooseChartStyle}
                  >
                    {([
                      ["simple", "简盘"],
                      ["fine", "细盘"],
                      ["ancient", "古法盘"],
                    ] as const).map(([style, label]) => (
                      <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                        key={style}
                        value={style}
                        onClick={() => { if (baziChartStyle === style) chooseChartStyle(style); }}
                        className={`horosa-bazi-summary-style-button ${baziChartStyle === style ? "is-active" : ""}`}
                      >
                        {label}
                      </RadioGroupItem>
                    ))}
                  </RadioGroup>
                )}
              </div>
            </div>

            {/* 移动端专属断命流派与盘面开关速切栏 (桌面端隐藏，解决手机端切换盲派/纳音/扶抑需深翻抽屉的痛点) */}
            {baziOpt.uiMode !== "legacy" && (
              <div className="bazi-mobile-quick-school-bar" role="group" aria-label="八字移动端流派与盘面速控">
                <RadioGroup<NonNullable<BaZiOpt["school"]>>
                  className="bazi-quick-schools-scroll flex"
                  aria-label="八字移动端流派"
                  value={baziOpt.school || "zonghe"}
                  onValueChange={chooseOriginalSchool}
                >
                  <span className="bazi-quick-bar-label" aria-hidden="true">流派:</span>
                  {([
                    ["zonghe", "综合总论"],
                    ["fuyi", "扶抑定用"],
                    ["geju", "月令格局"],
                    ["tiaohou", "寒暖调候"],
                    ["bingyao", "病药取用"],
                    ["tongguan", "通关取用"],
                    ["mangpai", "盲派做功"],
                    ["nayin", "纳音古法"],
                  ] as const).map(([schKey, schLabel]) => (
                    <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                      key={schKey}
                      value={schKey}
                      onClick={() => { if ((baziOpt.school || "zonghe") === schKey) chooseOriginalSchool(schKey); }}
                      className={`bazi-quick-school-pill ${(baziOpt.school || "zonghe") === schKey ? "is-active" : ""}`}
                    >
                      {schLabel}
                    </RadioGroupItem>
                  ))}
                </RadioGroup>
                <div className="bazi-quick-toggles-row">
                  <ShadcnButton unstyled
                    type="button"
                    className={`bazi-quick-toggle-chip ${baziOpt.showRelations !== false ? "is-on" : ""}`}
                    aria-pressed={baziOpt.showRelations !== false}
                    onClick={() =>
                      setBaziOpt({
                        ...baziOpt,
                        showRelations: baziOpt.showRelations === false,
                      })
                    }
                  >
                    {baziOpt.showRelations !== false ? "干支合冲: 开" : "干支合冲: 关"}
                  </ShadcnButton>
                  <ShadcnButton unstyled
                    type="button"
                    className={`bazi-quick-toggle-chip ${baziOpt.showSchoolMarks ? "is-on" : ""}`}
                    aria-pressed={!!baziOpt.showSchoolMarks}
                    onClick={() =>
                      setBaziOpt({
                        ...baziOpt,
                        showSchoolMarks: !baziOpt.showSchoolMarks,
                      })
                    }
                  >
                    {baziOpt.showSchoolMarks ? "主宾喜忌: 开" : "主宾喜忌: 关"}
                  </ShadcnButton>
                  <ShadcnButton unstyled
                    type="button"
                    className={`bazi-quick-toggle-chip ${baziOpt.onlyZiGanShen ? "is-on" : ""}`}
                    aria-pressed={!!baziOpt.onlyZiGanShen}
                    onClick={() =>
                      setBaziOpt({
                        ...baziOpt,
                        onlyZiGanShen: !baziOpt.onlyZiGanShen,
                      })
                    }
                  >
                    {baziOpt.onlyZiGanShen ? "仅藏干十神" : "藏干全显"}
                  </ShadcnButton>
                </div>
              </div>
            )}

            {/* 主盘卡片槽 */}
            <div key={baziOpt.uiMode === "legacy" ? "legacy" : baziChartStyle} className="horosa-bazi-main-chart-slot" data-capture-chart-only role="region" aria-label="四柱盘面" tabIndex={0}>
              {baziOpt.uiMode === "legacy" && (
                <BaZiLegacyBoard bazi={baziResult} name={chartName} params={chartParams} opt={baziOpt} />
              )}
              {/* 细盘模式 */}
              {baziOpt.uiMode !== "legacy" && baziChartStyle === "fine" && (
                <BaZiFineBoard
                  baziResult={baziResult}
                  flowSelection={flowSelection}
                  activeLuck={resolvedLuckTarget}
                  activeYear={resolvedYearTarget}
                  showRelations={baziOpt.showRelations}
                  showSchoolMarks={baziOpt.showSchoolMarks}
                  onlyZiGanShen={baziOpt.onlyZiGanShen}
                  showShenSha={baziOpt.showShenSha}
                  shenshaGroups={baziOpt.shenshaGroups}
                  phaseType={baziOpt.phaseType}
                  school={baziOpt.school}
                />
              )}

              {/* 古法盘模式 */}
              {baziOpt.uiMode !== "legacy" && baziChartStyle === "ancient" && (
                <BaZiAncientBoard baziResult={baziResult}
                  showShenSha={baziOpt.showShenSha}
                  shenshaGroups={baziOpt.shenshaGroups}
                  school={baziOpt.school}
                  showSchoolMarks={baziOpt.showSchoolMarks} />
              )}

              {/* 简盘卡片模式：与原版一致，四柱原局列 + 主星/天干/地支/藏干/神煞（不含纳音/星运/空亡） */}
              {baziOpt.uiMode !== "legacy" && baziChartStyle === "simple" && (
                <BaZiFineBoard
                  baziResult={baziResult}
                  mode="simple"
                  showRelations={baziOpt.showRelations}
                  onlyZiGanShen={baziOpt.onlyZiGanShen}
                  showShenSha={baziOpt.showShenSha}
                  shenshaGroups={baziOpt.shenshaGroups}
                  phaseType={baziOpt.phaseType}
                  school={baziOpt.school}
                />
              )}
            </div>

            {/* 下方四级流盘槽 (大运 × 流年 × 流月 × 流日) */}
            {baziOpt.uiMode !== "legacy" && <div className="horosa-bazi-main-flow-slot" id="bazi-zone-luck" role="region" aria-label="大运与流年流月流日流时选择" tabIndex={0}>
              <BaZiLuckFlowPanel
                baziResult={baziResult}
                selectedLuckIdx={safeLuckIdx}
                onSelectLuckIdx={selectLuckIndex}
                selectedYearIdx={selectedYearIdx}
                onSelectYearIdx={setSelectedYearIdx}
                onSelectionChange={setFlowSelection}
                showXiaoyun={baziOpt.showXiaoyun}
                ageStyle={baziOpt.ageStyle}
              />
            </div>}
          </div>
        </main>}

        details={<aside className="pc-bazi-info-stage horosa-bazi-info-panel" data-bazi-zone="info" id="bazi-zone-info" aria-label="断语、行运与神煞信息甲板">
          {detailsHeader}
          <div className="bazi-mobile-zone-heading">
            <div className="bazi-mobile-zone-copy">
              <strong>神煞与断语</strong>
              <small>五行力量 · 格局用神 · 流运神煞</small>
            </div>
          </div>
          {baziOpt.uiMode === "legacy" ? (
            <BaZiLegacyInfoPanel bazi={baziResult} opt={baziOpt}/>
          ) : <BaZiAppInfoPanel
            baziResult={baziResult}
            chartName={chartName}
            chartParams={chartParams}
            school={baziOpt.school}
            flowSelection={flowSelection}
            tianyiSchool={baziOpt.tianyiSchool}
            showShenSha={baziOpt.showShenSha}
            shenshaGroups={baziOpt.shenshaGroups}
            zodiacBoundary={baziOpt.zodiacBoundary}
            ageStyle={baziOpt.ageStyle}
          />}
        </aside>}

        settings={<aside className="pc-bazi-settings-stage horosa-bazi-input-panel" data-bazi-zone="settings" id="bazi-zone-settings" aria-label="八字参数设置">
          <div className="bazi-mobile-zone-heading">
            <div className="bazi-mobile-zone-copy">
              <strong>参数设置</strong>
              <small>时间、地点、起盘与显示开关</small>
            </div>
          </div>
          <BaZiSettingsSidebar
            chartData={{ params: chartParams, name: chartName }}
            baziOpt={baziOpt}
            onUpdateBaziOpt={updateOriginalSchool}
            onRecalculate={(updatedParams, updatedName) => {
              onRecalculate?.(updatedParams, updatedName);
              if (phone) setShowMobileSettingsDrawer(false);
            }}
            isDrawerMode={phone}
            chartStyle={baziChartStyle}
            extra={sidebarExtra}
            onChooseLocation={onChooseLocation}
          />
        </aside>} />
    </div>
  );
}

export default BaZiResultStudio;

