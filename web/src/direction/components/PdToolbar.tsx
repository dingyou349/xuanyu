import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ChevronDown, ListFilter, SlidersHorizontal, Sparkles } from "lucide-react";
import React, { useState } from 'react';
import {FieldSelect} from '../../components/shared';
import { haptic } from "../../mobile/mobileHaptics";
import { useScrollDockTuck } from "../../mobile/useScrollDockTuck";
import { useVisualViewportOffset } from "../../mobile/useVisualViewportOffset";
import { dispatchOracleAsk } from "../../ai/oracleBridge";
import {PdYearsInput} from './PdYearsInput';
import {PdCustomRateInput} from './PdCustomRateInput';
import {
  PD_SCHOOL_PRESETS,
  PD_SCHOOL_PRESET_OPTIONS,
  PD_SCHOOL_PRESET_CUSTOM,
  SUPPORTED_PD_FRAMES,
  PD_FRAME_LABELS,
  SUPPORTED_PD_TIME_KEYS,
  PD_TIME_KEY_LABELS,
} from '../directionConstants';
import {parseProjectionChoice,projectionChoices,projectionChoiceLabel,projectionChoiceValue,type PdGeometry} from '../pdProjectionChoices';
import type { PdPresetSyncOverrides } from '../directionTypes';

export interface PdToolbarProps {
  pdPreset: string;
  handlePresetChange: (presetKey: string) => void;
  pdProjection: string;
  setPdProjection: (p: string) => void;
  pdGeometry:PdGeometry;
  setPdGeometry:(value:PdGeometry)=>void;
  pdParallel:boolean;
  pdFrame: string;
  setPdFrame: (f: string) => void;
  pdFramework: string;
  setPdFramework: (f: string) => void;
  pdTimeKey: string;
  setPdTimeKey: (k: string) => void;
  pdTimeKeyCustom: number|null;
  setPdTimeKeyCustom: (value:number|null) => void;
  pdType: number;
  setPdType: (t: number) => void;
  pdDirect: boolean;
  setPdDirect: (d: boolean) => void;
  pdConverse: boolean;
  setPdConverse: (c: boolean) => void;
  pdYears: number;
  setPdYears: (y: number) => void;
  checkPresetSync: (overrides?: PdPresetSyncOverrides) => void;
  setDirty: (d: boolean) => void;
  extCount: number;
  extModalOpen: boolean;
  setExtModalOpen: (open: boolean) => void;
  colModalOpen: boolean;
  setColModalOpen: (open: boolean) => void;
  dirty: boolean;
  loading: boolean;
  loadPdData: () => void;
  mobileViewMode: 'cards' | 'table';
  setMobileViewMode: (mode: 'cards' | 'table') => void;
  setMobileFilterOpen: (open: boolean) => void;
  activeFilterCount?: number;
  mobileQuickFiltersOpen?: boolean;
  onToggleMobileQuickFilters?: () => void;
  compactMode?: 'tablet' | 'phone';
}

export function PdToolbar({
  pdPreset,
  handlePresetChange,
  pdProjection,
  setPdProjection,
  pdGeometry,
  setPdGeometry,
  pdParallel,
  pdFrame,
  setPdFrame,
  pdTimeKey,  pdFramework,
  setPdFramework,
  setPdTimeKey,
  pdTimeKeyCustom,
  setPdTimeKeyCustom,
  pdType,
  setPdType,
  pdDirect,
  setPdDirect,
  pdConverse,
  setPdConverse,
  pdYears,
  setPdYears,
  checkPresetSync,
  setDirty,
  extCount,
  extModalOpen,
  setExtModalOpen,
  colModalOpen,
  setColModalOpen,
  dirty,
  loading,
  loadPdData,
  mobileViewMode,
  setMobileViewMode,
  setMobileFilterOpen,
  activeFilterCount = 0,
  mobileQuickFiltersOpen = false,
  onToggleMobileQuickFilters,
  compactMode = 'phone',
}: PdToolbarProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const isPhone = compactMode === 'phone';
  const dockScrollTucked = useScrollDockTuck(isPhone, 'direction-primarydirect');
  const keyboardOpen = useVisualViewportOffset(isPhone);
  const dockTucked = dockScrollTucked || keyboardOpen;
  const handleAskPrimaryDirect = () => {
    haptic("light");
    dispatchOracleAsk({
      label: "星运 · 主限法",
      prompt: "请结合我的本命盘与当前「主限法」推运年表，深度解读近期关键主限征象、应期重点与行动建议。",
      technique: "primarydirect",
      anchor: "主限法",
    });
  };
  return (
    <>
      {/* ── 顶部专业工具条（主控项默认直显，进阶项收于「更多参数」） ── */}
      <div data-workbench-settings="" className="xuanyu-pd-toolbar">
        {/* 流派 */}
        <div className="pd-tool-group">
          <label className="pd-label">流派</label>
          <FieldSelect ariaLabel="主限流派" selectClassName="pd-select" value={pdPreset}
            onChange={handlePresetChange}
            options={PD_SCHOOL_PRESET_OPTIONS.map(o=>({...o,disabled:o.value===PD_SCHOOL_PRESET_CUSTOM}))}/>
        </div>

        {/* 弧算法 */}
        <div className="pd-tool-group">
          <label className="pd-label" title="决定主限弧：表格弧度与应期日期随它变化">
            弧算法
          </label>
          <FieldSelect ariaLabel="主限弧算法" selectClassName="pd-select"
            value={projectionChoiceValue(pdProjection,pdGeometry,{pdtype:pdType,pdFrame,pdParallel})}
            onChange={(value) => {
              const choice=parseProjectionChoice(value);
              setPdProjection(choice.projection);setPdGeometry(choice.geometry);
              checkPresetSync({ pdProjection: choice.projection });
            }} options={projectionChoices({pdtype:pdType,pdFrame,pdParallel})}/>
        </div>

        {/* 向运 (顺 / 逆) */}
        <div className="pd-tool-group pd-check-group">
          <label className="pd-label">向运</label>
          <label className="pd-checkbox-wrap">
            <Checkbox
              checked={pdDirect}
              title={pdType===0&&pdProjection==='horosa_legacy'?'古典原法的传统计算不读取顺逆开关':''}
              onCheckedChange={checked => {
                if (!checked && !pdConverse) return;
                setPdDirect(checked);
                checkPresetSync({ pdDirect: checked ? 1 : 0 });
              }}
            />
            <span>顺</span>
          </label>
          <label className="pd-checkbox-wrap">
            <Checkbox
              checked={pdConverse}
              title={pdType===0&&pdProjection==='horosa_legacy'?'古典原法的传统计算不读取顺逆开关':''}
              onCheckedChange={checked => {
                if (!checked && !pdDirect) return;
                setPdConverse(checked);
                checkPresetSync({ pdConverse: checked ? 1 : 0 });
              }}
            />
            <span>逆</span>
          </label>
        </div>

        {/* 年数 */}
        <div className="pd-tool-group">
          <label className="pd-label">年数</label>
          <PdYearsInput className="pd-number-input" label="主限年数" value={pdYears}
            onChange={setPdYears} onDirty={()=>setDirty(true)}/>
        </div>

        {/* 操作右对齐组：更多参数 | 扩展 | 列 | 计算/已同步 */}
        <div className="pd-action-cluster">
          <ShadcnButton
            variant="outline"
            size="compact"
            type="button"
            className={`pd-btn pd-toolbar-more-btn${moreOpen ? ' active' : ''}`}
            aria-expanded={moreOpen}
            aria-controls="pd-more-params-panel"
            onClick={() => setMoreOpen((open) => !open)}
          >
            <SlidersHorizontal size={13} aria-hidden="true" />
            <span>更多参数</span>
            <ChevronDown size={13} aria-hidden="true" />
          </ShadcnButton>

          <ShadcnButton unstyled
            type="button"
            className={`pd-btn pd-extension-trigger ${extCount > 0 ? 'has-badge' : ''}`}
            aria-expanded={extModalOpen}
            aria-controls="pd-extension-menu"
            onClick={() => setExtModalOpen(!extModalOpen)}
          >
            扩展{extCount > 0 ? `·${extCount}` : ''}
          </ShadcnButton>

          <ShadcnButton unstyled
            type="button"
            className="pd-btn pd-column-trigger"
            aria-expanded={colModalOpen}
            aria-controls="pd-column-menu"
            onClick={() => setColModalOpen(!colModalOpen)}
          >
            列
          </ShadcnButton>

          <ShadcnButton unstyled
            type="button"
            className={`pd-calc-btn ${dirty ? 'dirty' : 'synced'}`}
            onClick={loadPdData}
            disabled={loading || !dirty}
          >
            {loading ? '计算中…' : dirty ? '重新计算' : '已同步'}
          </ShadcnButton>
        </div>

        {/* 进阶参数收纳区 */}
        <div
          id="pd-more-params-panel"
          className="pd-toolbar-more-panel"
          role="region"
          aria-label="主限更多参数"
          hidden={!moreOpen}
        >
          {/* 盘面宫制 */}
          <div className="pd-tool-group">
            <label className="pd-label" title="决定盘面和天球宫头；Ptolemy 实空推运也使用所选宫制计算事件弧">
              盘面宫制
            </label>
            <FieldSelect ariaLabel="主限盘面宫制" selectClassName="pd-select" value={pdFrame}
              onChange={(value) => {setPdFrame(value);checkPresetSync({pdFrame:value});}}
              options={SUPPORTED_PD_FRAMES.map(value=>({value,label:PD_FRAME_LABELS[value]||value}))}/>
          </div>

          {/* 计算框架 */}
          <div className="pd-tool-group">
            <label className="pd-label">计算框架</label>
            <FieldSelect ariaLabel="主限计算框架" selectClassName="pd-select"
              value={pdFramework} onChange={mode=>{
                setPdFramework(mode);
                if(mode!=='aspect'&&(pdType===2||pdType===3)){
                  setPdType(0);
                  checkPresetSync({pdFramework:mode,pdtype:0});
                }else checkPresetSync({pdFramework:mode});
              }} options={[
                {value:'aspect',label:'相位主限'},
                {value:'bounds',label:'界行（上升 × 60界）'},
                {value:'release',label:'释放（寿主与杀星 · 古典法）'},
              ]}/>
          </div>

          {/* 弧度键值（时间换算钥匙） */}
          <div className="pd-tool-group">
            <label className="pd-label">弧度键值</label>
            <FieldSelect ariaLabel="主限时间钥匙" selectClassName="pd-select" value={pdTimeKey}
              onChange={(value) => {setPdTimeKey(value);checkPresetSync({pdTimeKey:value});}}
              options={SUPPORTED_PD_TIME_KEYS.map(value=>({value,label:PD_TIME_KEY_LABELS[value]||value}))}/>
            {pdTimeKey==='User'&&<PdCustomRateInput compact label="主限自定义时钥每年度数"
              value={pdTimeKeyCustom} onChange={setPdTimeKeyCustom} onDirty={()=>setDirty(true)}/>}
          </div>

          {/* 方向 (黄道 / 实空) */}
          <div className="pd-tool-group">
            <label className="pd-label">方向</label>
            <FieldSelect<number> ariaLabel="主限方向" selectClassName="pd-select" value={pdType}
              onChange={(v) => {
                setPdType(v);
                checkPresetSync({ pdtype: v });
              }} options={[
                {value:0,label:'黄道推运（In Zodiaco）'},
                {value:1,label:'实空推运（In Mundo）'},
                {value:4,label:'视场平面（Field Plane）'},
                {value:2,label:'界推运·顺时针',disabled:pdFramework!=='aspect'},
                {value:3,label:'界推运·逆时针',disabled:pdFramework!=='aspect'},
              ]}/>
          </div>
        </div>
      </div>

      {/* ── 平板 / 移动端精简 2 层头：平板留参数简报，手机直达分段视图 + 筛选 + 参数 ── */}
      <div className={`mobile-pd-compact-ribbon${compactMode === 'tablet' ? ' is-tablet' : ' is-phone'}`}>
        <div className="compact-chips-scroll">
          <span className="pd-chip">
            <strong>流派</strong> {PD_SCHOOL_PRESETS[pdPreset]?.label || pdPreset}
          </span>
          <span className="pd-chip">
            <strong>算法</strong> {projectionChoiceLabel(pdProjection,pdGeometry,{pdtype:pdType,pdFrame,pdParallel})}
          </span>
          <span className="pd-chip"><strong>框架</strong> {pdFramework==='bounds'?'界行':pdFramework==='release'?'释放':'相位'}</span>
          <span className="pd-chip">
            <strong>键值</strong> {PD_TIME_KEY_LABELS[pdTimeKey] || pdTimeKey}
          </span>
          <span className="pd-chip">
            <strong>向运</strong> {pdDirect ? '顺' : ''}{pdConverse ? '逆' : ''}
          </span>
          <span className="pd-chip xy-telemetry-num">
            <strong>范围</strong> {pdYears}年
          </span>
        </div>
        <div className="mobile-view-toggle-bar">
          <RadioGroup<'cards' | 'table'> className="pd-mobile-view-options flex" aria-label="主限移动视图"
            value={mobileViewMode} onValueChange={(next) => { haptic("selection"); setMobileViewMode(next); }}>
            <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
              value="cards" className={`view-toggle-btn ${mobileViewMode === 'cards' ? 'active' : ''}`}
              title="时序卡片流视图">
              卡片流
            </RadioGroupItem>
            <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
              value="table" className={`view-toggle-btn ${mobileViewMode === 'table' ? 'active' : ''}`}
              title="密集表格视图">
              数据表
            </RadioGroupItem>
          </RadioGroup>
          {compactMode === 'tablet' && (
            <ShadcnButton unstyled
              type="button"
              className={`mobile-filter-open-btn${dirty ? ' is-dirty' : ''}${extCount > 0 ? ' has-ext' : ''}`}
              onClick={() => setMobileFilterOpen(true)}
            >
              <SlidersHorizontal size={13} aria-hidden="true" />
              <span>参数</span>
              {extCount > 0 && <span className="pd-mobile-count-badge xy-telemetry-num">{extCount}</span>}
              {dirty && <span className="pd-ribbon-dirty-dot" aria-hidden="true">●</span>}
            </ShadcnButton>
          )}
        </div>
        {compactMode === 'phone' && (
          <div
            className="xy-mobile-workbench-dock pd-mobile-floating-dock"
            role="toolbar"
            aria-label="主限法快捷操作栏"
            data-tucked={dockTucked ? "true" : undefined}
          >
            {onToggleMobileQuickFilters && (
              <ShadcnButton
                variant="ghost"
                size="compact"
                type="button"
                className={`xy-mobile-dock-btn pd-dock-btn${mobileQuickFiltersOpen || activeFilterCount > 0 ? ' is-active' : ''}`}
                aria-expanded={mobileQuickFiltersOpen}
                aria-controls="pd-quick-filter-strip"
                onClick={() => {
                  haptic("selection");
                  onToggleMobileQuickFilters();
                }}
              >
                <ListFilter size={15} aria-hidden="true" />
                <span>筛选</span>
                {activeFilterCount > 0 && (
                  <span className="pd-mobile-count-badge xy-telemetry-num">{activeFilterCount}</span>
                )}
              </ShadcnButton>
            )}
            <ShadcnButton
              variant="outline"
              size="compact"
              type="button"
              className="xy-mobile-dock-ask-btn"
              aria-label="在灵枢中追问主限法"
              onClick={handleAskPrimaryDirect}
            >
              <Sparkles size={14} aria-hidden="true" />
              <span>问此盘</span>
            </ShadcnButton>
            <ShadcnButton
              variant="ghost"
              size="compact"
              type="button"
              className={`xy-mobile-dock-btn pd-dock-btn mobile-filter-open-btn${dirty ? ' is-dirty' : ''}${extCount > 0 ? ' has-ext' : ''}`}
              onClick={() => {
                haptic("selection");
                setMobileFilterOpen(true);
              }}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              <span>参数</span>
              {extCount > 0 && <span className="pd-mobile-count-badge xy-telemetry-num">{extCount}</span>}
              {dirty && <span className="pd-ribbon-dirty-dot" aria-hidden="true">●</span>}
            </ShadcnButton>
          </div>
        )}
      </div>
    </>
  );
}
