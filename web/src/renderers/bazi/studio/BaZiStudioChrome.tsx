import React from "react";
import { ArrowUp, Check, ChevronDown, Sparkles } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  StudioActionButton,
  StudioCommandBar,
  StudioModeSwitch,
  StudioSegmentedControl,
  StudioToggleChip,
  TechniqueQuickFunctions,
} from "../../../components/workbench";
import { TermTooltip } from "../../../components/shared/TermTooltip";
import type { BaZiChartStyle } from "../baziSchoolStyleOriginal";
import { BAZI_SCHOOL_ITEMS, type BaZiOpt } from "../settings/baziSettingsConstants";

export const BAZI_STYLE_ITEMS: ReadonlyArray<[BaZiChartStyle, string]> = [
  ["fine", "细盘"],
  ["simple", "简盘"],
  ["ancient", "古法盘"],
];

export const SCHOOL_DISPLAY_NAME: Record<string, string> = Object.fromEntries(BAZI_SCHOOL_ITEMS);

export const SCHOOL_TABLE_LABEL: Record<string, string> = {
  fuyi: "扶抑派",
  geju: "格局派",
  tiaohou: "调候派",
  bingyao: "病药派",
  tongguan: "通关派",
};

export interface BaZiStudioCommandBarProps {
  viewMode: "plain" | "pro";
  setViewMode: (mode: "plain" | "pro") => void;
  phone: boolean;
  isPro: boolean;
  isLegacy: boolean;
  metaLine: string;
  genderLabel: string;
  dayMasterStem: string;
  dayMasterBranch: string;
  metaPieces: string[];
  baziChartStyle: BaZiChartStyle;
  chooseChartStyle: (style: BaZiChartStyle) => void;
  baziOpt: BaZiOpt;
  activeSchoolLabel: string;
  chooseOriginalSchool: (school: NonNullable<BaZiOpt["school"]>) => void;
  handleAskAi: () => void;
  canPinSidebar: boolean;
  showPinnedLeft: boolean;
  togglePinnedSidebar: () => void;
  showMobileSettingsDrawer: boolean;
  onOpenSettingsDrawer: () => void;
}

export function BaZiStudioCommandBar({
  viewMode,
  setViewMode,
  phone,
  isPro,
  isLegacy,
  metaLine,
  genderLabel,
  dayMasterStem,
  dayMasterBranch,
  metaPieces,
  baziChartStyle,
  chooseChartStyle,
  baziOpt,
  activeSchoolLabel,
  chooseOriginalSchool,
  handleAskAi,
  canPinSidebar,
  showPinnedLeft,
  togglePinnedSidebar,
  showMobileSettingsDrawer,
  onOpenSettingsDrawer,
}: BaZiStudioCommandBarProps) {
  return (
    <StudioCommandBar
      className="bazi-command-bar"
      ariaLabel="八字工作台控制带"
      left={
        <>
          <StudioModeSwitch
            ariaLabel="八字视图模式"
            value={viewMode}
            onChange={setViewMode}
            compact={phone}
            plainLabel="简明解读"
            proLabel="专业研盘"
            compactPlainLabel="简明"
            compactProLabel="专业"
          />
          {!phone && (
            <div className="bazi-meta-strip" title={metaLine}>
              <span className="bazi-gender-badge">{genderLabel}</span>
              <span className="bazi-meta-text">
                {dayMasterStem ? (
                  <>
                    <TermTooltip term="日主" domain="bazi" mode={viewMode}>
                      {dayMasterStem}
                      {dayMasterBranch}日主
                    </TermTooltip>
                    {" · "}
                  </>
                ) : null}
                {metaPieces.join(" · ")}
              </span>
            </div>
          )}
        </>
      }
      center={
        !phone && isPro && !isLegacy ? (
          <>
            <StudioSegmentedControl<BaZiChartStyle>
              ariaLabel="盘式切换"
              value={baziChartStyle}
              onValueChange={chooseChartStyle}
              onReselect={chooseChartStyle}
              options={BAZI_STYLE_ITEMS.map(([value, label]) => ({ value, label }))}
            />
            <DropdownMenu>
              <DropdownMenuTrigger
                className="bazi-school-trigger"
                aria-label={`主用流派：${activeSchoolLabel}`}
              >
                <span>{activeSchoolLabel}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent aria-label="选择主用流派">
                {BAZI_SCHOOL_ITEMS.map(([schKey, schLabel]) => (
                  <DropdownMenuItem
                    nativeButton
                    key={schKey}
                    render={<button type="button" />}
                    onClick={() => chooseOriginalSchool(schKey)}
                  >
                    <span className="flex w-full items-center justify-between gap-3">
                      <span>{schLabel}</span>
                      {(baziOpt.school || "zonghe") === schKey && <Check size={13} aria-hidden="true" />}
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : undefined
      }
      quickFunctions={
        <TechniqueQuickFunctions variant="inline" kind="bazi" label="八字" />
      }
      actions={
        <StudioActionButton className="xy-studio-ai-handoff-btn" onClick={handleAskAi}>
          <Sparkles size={13} aria-hidden="true" />
          <span>问AI</span>
        </StudioActionButton>
      }
      sidebarControl={{
        canPin: canPinSidebar,
        pinned: showPinnedLeft,
        onTogglePin: togglePinnedSidebar,
        drawerOpen: showMobileSettingsDrawer,
        onOpenDrawer: onOpenSettingsDrawer,
        settingsLabel: phone ? "参数" : "命盘参数",
        settingsAriaLabel: phone ? "八字参数" : "命盘参数",
        pinLabel: "固定左侧参数栏",
        unpinLabel: "取消固定参数栏",
      }}
    />
  );
}

export function BaZiMobileStickyMini({
  peekSummary,
  scrollToTopBoard,
  viewMode,
  setViewMode,
}: {
  peekSummary: string;
  scrollToTopBoard: () => void;
  viewMode: "plain" | "pro";
  setViewMode: (mode: "plain" | "pro") => void;
}) {
  return (
    <div className="bazi-mobile-sticky-mini" role="region" aria-label="吸顶迷你命盘条">
      <button
        type="button"
        className="bazi-mobile-sticky-summary"
        onClick={scrollToTopBoard}
        aria-label="回到四柱盘面顶部"
      >
        <ArrowUp size={14} aria-hidden="true" />
        <span>{peekSummary}</span>
      </button>
      <StudioModeSwitch
        ariaLabel="吸顶视图模式"
        value={viewMode}
        onChange={setViewMode}
        compact
        compactPlainLabel="简明"
        compactProLabel="专业"
      />
    </div>
  );
}

export function BaZiMobileMasthead({
  metaLine,
  isPro,
  isLegacy,
  baziChartStyle,
  chooseChartStyle,
  baziOpt,
  chooseOriginalSchool,
}: {
  metaLine: string;
  isPro: boolean;
  isLegacy: boolean;
  baziChartStyle: BaZiChartStyle;
  chooseChartStyle: (style: BaZiChartStyle) => void;
  baziOpt: BaZiOpt;
  chooseOriginalSchool: (school: NonNullable<BaZiOpt["school"]>) => void;
}) {
  return (
    <div className="bazi-mobile-masthead">
      {metaLine && <div className="bazi-mobile-meta-line">{metaLine}</div>}
      {isPro && !isLegacy && (
        <div className="bazi-mobile-pro-ribbon" data-edge-swipe-ignore="true" role="group" aria-label="八字盘式与流派速切">
          <RadioGroup<BaZiChartStyle> className="bazi-mobile-ribbon-group flex" aria-label="盘式切换" value={baziChartStyle} onValueChange={chooseChartStyle}>
            {BAZI_STYLE_ITEMS.map(([style, label]) => (
              <RadioGroupItem
                variant="segment"
                nativeButton
                render={<button type="button" />}
                key={style}
                value={style}
                className={`bazi-ribbon-pill${baziChartStyle === style ? " is-active" : ""}`}
                onClick={() => style === baziChartStyle && chooseChartStyle(style)}
              >
                {label}
              </RadioGroupItem>
            ))}
          </RadioGroup>
          <span className="bazi-mobile-ribbon-sep" aria-hidden="true" />
          <RadioGroup<NonNullable<BaZiOpt["school"]>> className="bazi-mobile-ribbon-group flex" aria-label="主用流派速切" value={baziOpt.school || "zonghe"} onValueChange={chooseOriginalSchool}>
            {BAZI_SCHOOL_ITEMS.map(([schKey, schLabel]) => (
              <RadioGroupItem
                variant="segment"
                nativeButton
                render={<button type="button" />}
                key={schKey}
                value={schKey}
                className={`bazi-ribbon-pill${(baziOpt.school || "zonghe") === schKey ? " is-active" : ""}`}
                onClick={() => schKey === (baziOpt.school || "zonghe") && chooseOriginalSchool(schKey)}
              >
                {schLabel}
              </RadioGroupItem>
            ))}
          </RadioGroup>
        </div>
      )}
    </div>
  );
}

export function BaZiTermStrip({ viewMode }: { viewMode: "plain" | "pro" }) {
  return (
    <div className="xy-studio-term-strip" role="note" aria-label="八字核心术语微注">
      <span className="xy-studio-term-strip-label">术语微注：</span>
      <TermTooltip term="十神" domain="bazi" mode={viewMode} />
      <span aria-hidden="true">·</span>
      <TermTooltip term="日主" domain="bazi" mode={viewMode} />
      <span aria-hidden="true">·</span>
      <TermTooltip term="用神" domain="bazi" mode={viewMode} />
      <span aria-hidden="true">·</span>
      <TermTooltip term="刑冲合害" domain="bazi" mode={viewMode} />
      <span aria-hidden="true">·</span>
      <TermTooltip term="神煞" domain="bazi" mode={viewMode} />
      <span aria-hidden="true">·</span>
      <TermTooltip term="大运流年" domain="bazi" mode={viewMode} />
    </div>
  );
}

export function BaZiMobileLuckStrip({
  activeLuckText,
  activeYearText,
  mobileIncludeFlowCols,
  onToggleFlowCols,
}: {
  activeLuckText: string;
  activeYearText: string;
  mobileIncludeFlowCols: boolean;
  onToggleFlowCols: () => void;
}) {
  return (
    <div className="bazi-mobile-luck-strip" role="region" aria-label="当前岁运速览与切换">
      <div className="bazi-mobile-luck-summary xy-telemetry-num">
        {activeLuckText ? <span className="bazi-mobile-luck-pill">大运 {activeLuckText}</span> : null}
        {activeYearText ? <span className="bazi-mobile-luck-year">流年 {activeYearText}</span> : null}
      </div>
      <button
        type="button"
        className={`bazi-mobile-luck-toggle${mobileIncludeFlowCols ? " is-active" : ""}`}
        aria-pressed={mobileIncludeFlowCols}
        onClick={onToggleFlowCols}
      >
        {mobileIncludeFlowCols ? "仅看四柱" : "并入岁运"}
      </button>
    </div>
  );
}

export function BaZiProTogglesStrip({
  effectiveStyle,
  baziOpt,
  persistBaziOpt,
}: {
  effectiveStyle: BaZiChartStyle;
  baziOpt: BaZiOpt;
  persistBaziOpt: (next: BaZiOpt) => void;
}) {
  return (
    <div className="bazi-pro-toggles-strip" role="group" aria-label="盘面高频显示开关">
      {effectiveStyle !== "ancient" && (
        <StudioToggleChip
          pressed={baziOpt.showRelations !== false}
          onToggle={() => persistBaziOpt({ ...baziOpt, showRelations: baziOpt.showRelations === false })}
          label="干支合冲"
        />
      )}
      <StudioToggleChip
        pressed={!!baziOpt.showSchoolMarks}
        onToggle={() => persistBaziOpt({ ...baziOpt, showSchoolMarks: !baziOpt.showSchoolMarks })}
        label="主宾喜忌"
      />
      {effectiveStyle !== "ancient" && (
        <StudioToggleChip
          pressed={!!baziOpt.onlyZiGanShen}
          onToggle={() => persistBaziOpt({ ...baziOpt, onlyZiGanShen: !baziOpt.onlyZiGanShen })}
          label="仅藏干十神"
        />
      )}
      <StudioToggleChip
        pressed={baziOpt.showShenSha !== false}
        onToggle={() => persistBaziOpt({ ...baziOpt, showShenSha: baziOpt.showShenSha === false })}
        label="神煞"
      />
    </div>
  );
}
