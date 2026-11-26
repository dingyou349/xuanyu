import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React from 'react';
import {XQSelect} from '../../components/xq-ui';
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
  checkPresetSync: (overrides?: any) => void;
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
}: PdToolbarProps) {
  return (
    <>
      {/* ── 顶部专业工具条 ── */}
      <div data-workbench-settings="" className="horosa-pd-toolbar">
        {/* 流派 / 流派预设 (原版 AstroPrimaryDirection.js 工具条标签=「流派」) */}
        <div className="pd-tool-group">
          <label className="pd-label">流派</label>
          <XQSelect ariaLabel="主限流派" selectClassName="pd-select" value={pdPreset}
            onChange={handlePresetChange}
            options={PD_SCHOOL_PRESET_OPTIONS.map(o=>({...o,disabled:o.value===PD_SCHOOL_PRESET_CUSTOM}))}/>
        </div>

        {/* 弧算法 */}
        <div className="pd-tool-group">
          <label className="pd-label" title="决定主限弧: 表格 Arc 与应期日期随它变">
            弧算法
          </label>
          <XQSelect ariaLabel="主限弧算法" selectClassName="pd-select"
            value={projectionChoiceValue(pdProjection,pdGeometry,{pdtype:pdType,pdFrame,pdParallel})}
            onChange={(value) => {
              const choice=parseProjectionChoice(value);
              setPdProjection(choice.projection);setPdGeometry(choice.geometry);
              checkPresetSync({ pdProjection: choice.projection });
            }} options={projectionChoices({pdtype:pdType,pdFrame,pdParallel})}/>
        </div>

        {/* 盘面宫制 (原版标签=「盘面宫制」,非「盘面点制」) */}
        <div className="pd-tool-group">
          <label className="pd-label" title="决定盘面和天球宫头；Ptolemy 世俗向运也使用所选宫制计算事件弧">
            盘面宫制
          </label>
          <XQSelect ariaLabel="主限盘面宫制" selectClassName="pd-select" value={pdFrame}
            onChange={(value) => {setPdFrame(value);checkPresetSync({pdFrame:value});}}
            options={SUPPORTED_PD_FRAMES.map(value=>({value,label:PD_FRAME_LABELS[value]||value}))}/>
        </div>

        {/* 计算框架:原版工具条无此下拉(pdFramework 恒由流派预设绑定=aspect),
            端口为显式可控而保留,属超集扩展项;原版共有项标签/次序不变。 */}
        <div className="pd-tool-group">
          <label className="pd-label">计算框架</label>
          <XQSelect ariaLabel="主限计算框架" selectClassName="pd-select"
            value={pdFramework} onChange={mode=>{
              setPdFramework(mode);
              // pdtype 2/3 denotes TermDirection only in the Aspect school.
              // Select a genuine Zodiacal/Worldly release frame on switch.
              if(mode!=='aspect'&&(pdType===2||pdType===3)){
                setPdType(0);
                checkPresetSync({pdFramework:mode,pdtype:0});
              }else checkPresetSync({pdFramework:mode});
            }} options={[
              {value:'aspect',label:'相位主限（Aspect）'},
              {value:'bounds',label:'界行（ASC × 60界）'},
              {value:'release',label:'释放（Hyleg / Anareta · 古典技术还原）'},
            ]}/>
        </div>
        {/* 度数Key / 时间换算钥匙 (原版标签=「度数Key」,非「虚数Key」) */}
        <div className="pd-tool-group">
          <label className="pd-label">度数Key</label>
          <XQSelect ariaLabel="主限时间钥匙" selectClassName="pd-select" value={pdTimeKey}
            onChange={(value) => {setPdTimeKey(value);checkPresetSync({pdTimeKey:value});}}
            options={SUPPORTED_PD_TIME_KEYS.map(value=>({value,label:PD_TIME_KEY_LABELS[value]||value}))}/>
          {pdTimeKey==='User'&&<PdCustomRateInput compact label="主限自定义时钥每年度数"
            value={pdTimeKeyCustom} onChange={setPdTimeKeyCustom} onDirty={()=>setDirty(true)}/>}
        </div>

        {/* 方向 (黄道 / 世俗) */}
        <div className="pd-tool-group">
          <label className="pd-label">方向</label>
          <XQSelect<number> ariaLabel="主限方向" selectClassName="pd-select" value={pdType}
            onChange={(v) => {
              setPdType(v);
              checkPresetSync({ pdtype: v });
            }} options={[
              {value:0,label:'In Zodiaco'}, {value:1,label:'In Mundo'}, {value:4,label:'Field Plane'},
              {value:2,label:'界限顺时针（TermDirection）',disabled:pdFramework!=='aspect'},
              {value:3,label:'界限逆时针（TermDirection）',disabled:pdFramework!=='aspect'},
            ]}/>
        </div>

        {/* 向运 (顺 / 逆) */}
        <div className="pd-tool-group pd-check-group">
          <label className="pd-label">向运</label>
          <label className="pd-checkbox-wrap">
            <Checkbox
              checked={pdDirect}
              title={pdType===0&&pdProjection==='horosa_legacy'?'经典原方法的传统计算不读取顺逆开关':''}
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
              title={pdType===0&&pdProjection==='horosa_legacy'?'经典原方法的传统计算不读取顺逆开关':''}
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

        {/* 操作右对齐组：扩展 | 列 | 计算/已同步 */}
        <div className="pd-action-cluster">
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
      </div>

      {/* ── 移动端专属参数简报折叠条 ── */}
      <div className="mobile-pd-compact-ribbon">
        <div className="compact-chips-scroll">
          <span className="pd-chip">
            <strong>流派</strong> {PD_SCHOOL_PRESETS[pdPreset]?.label || pdPreset}
          </span>
          <span className="pd-chip">
            <strong>算法</strong> {projectionChoiceLabel(pdProjection,pdGeometry,{pdtype:pdType,pdFrame,pdParallel})}
          </span>
          <span className="pd-chip"><strong>框架</strong> {pdFramework==='bounds'?'界行':pdFramework==='release'?'释放':'相位'}</span>
          <span className="pd-chip">
            <strong>钥匙</strong> {pdTimeKey}
          </span>
          <span className="pd-chip">
            <strong>向运</strong> {pdDirect ? '顺' : ''}{pdConverse ? '逆' : ''}
          </span>
          <span className="pd-chip">
            <strong>范围</strong> {pdYears}年
          </span>
        </div>
        <div className="mobile-view-toggle-bar">
          <RadioGroup<'cards' | 'table'> className="pd-mobile-view-options flex" aria-label="主限移动视图"
            value={mobileViewMode} onValueChange={setMobileViewMode}>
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
          <ShadcnButton unstyled
            type="button"
            className="mobile-filter-open-btn"
            onClick={() => setMobileFilterOpen(true)}
          >
            参数
          </ShadcnButton>
        </div>
      </div>
    </>
  );
}
