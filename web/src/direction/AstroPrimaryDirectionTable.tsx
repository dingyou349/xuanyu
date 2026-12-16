import { TechniqueSkeleton } from "../components/workbench/TechniqueSkeleton";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import React, { useState } from 'react';
import { useCompactViewport } from '../hooks/useCompactViewport';
import '../components/workbench/responsive-workbench.css';
import { readOriginalPdSettings } from './pdOriginalSettings';
import { PdToolbar } from './components/PdToolbar';
import { PdFilterStrip } from './components/PdFilterStrip';
import { PdTableView } from './components/PdTableView';
import { PdCardsView } from './components/PdCardsView';
import { PdPaginationBar } from './components/PdPaginationBar';
import { primaryNatalKey } from './primaryEventSelection';
import {
  PdLensPopover,
  PdExtensionModal,
  PdColumnModal,
  PdMobileFilterDrawer,
} from './components/PdModals';
import {
  asRecord,
  extractChartParams,
  type DirectionChartLike,
  type DirectionParamsLike,
} from './directionTypes';
import { usePrimaryDirectionState } from './usePrimaryDirectionState';

interface Props {
  chartParams?: DirectionParamsLike;
  chart?: DirectionChartLike;
}

// Preserve pending user edits within one natal chart, but restore the next
// chart's source PD parameters atomically on chart switch.
export function AstroPrimaryDirectionTable(props: Props) {
  const chartRec = asRecord(props.chart);
  const extracted = extractChartParams(props.chart);
  const source = Object.keys(extracted).length > 0 ? extracted : asRecord(props.chartParams);
  const settings = readOriginalPdSettings(props.chart, props.chartParams);
  const key = JSON.stringify([primaryNatalKey(source), settings, chartRec.id ?? null]);
  return <AstroPrimaryDirectionBody key={key} {...props} />;
}

function AstroPrimaryDirectionBody({ chartParams, chart }: Props) {
  const phone = useCompactViewport(RESPONSIVE_QUERIES.workbenchPhone);
  const compactShell = useCompactViewport(RESPONSIVE_QUERIES.shellCompact);
  const tablet = compactShell && !phone;
  const wideSplit = useMediaQuery(RESPONSIVE_QUERIES.studioWide, false, { widthFallback: true });

  const [mobileQuickFiltersOpen, setMobileQuickFiltersOpen] = useState(false);
  const [extModalOpen, setExtModalOpen] = useState<boolean>(false);
  const [colModalOpen, setColModalOpen] = useState<boolean>(false);
  const [phoneViewMode, setPhoneViewMode] = useState<'cards' | 'table'>('cards');
  const [tabletViewMode, setTabletViewMode] = useState<'cards' | 'table'>('table');
  const mobileViewMode = tablet ? tabletViewMode : phoneViewMode;
  const setMobileViewMode = tablet ? setTabletViewMode : setPhoneViewMode;
  const showCards = (phone || tablet) && mobileViewMode === 'cards';
  const [mobileFilterOpen, setMobileFilterOpen] = useState<boolean>(false);

  const st = usePrimaryDirectionState(chartParams, chart);

  const sharedPdControls = {
    pdFramework: st.pdFramework, setPdFramework: st.setPdFramework,
    pdPreset: st.pdPreset, handlePresetChange: st.handlePresetChange,
    pdProjection: st.pdProjection, setPdProjection: st.setPdProjection,
    pdGeometry: st.pdGeometry, setPdGeometry: st.setPdGeometry,
    pdParallel: st.pdParallel, pdFrame: st.pdFrame, setPdFrame: st.setPdFrame,
    pdTimeKey: st.pdTimeKey, setPdTimeKey: st.setPdTimeKey,
    pdTimeKeyCustom: st.pdTimeKeyCustom, setPdTimeKeyCustom: st.setPdTimeKeyCustom,
    pdType: st.pdType, setPdType: st.setPdType,
    pdDirect: st.pdDirect, setPdDirect: st.setPdDirect,
    pdConverse: st.pdConverse, setPdConverse: st.setPdConverse,
    pdYears: st.pdYears, setPdYears: st.setPdYears,
    checkPresetSync: st.checkPresetSync, setDirty: st.setDirty, loading: st.loading,
  };

  return (
    <div className={`xuanyu-pd-workspace${tablet ? ' is-tablet' : ''}${wideSplit ? ' is-wide-desktop' : ''}`}>
      <div className="xuanyu-pd-result-frame">
        <PdToolbar
          {...sharedPdControls}
          extCount={st.extCount}
          extModalOpen={extModalOpen}
          setExtModalOpen={setExtModalOpen}
          colModalOpen={colModalOpen}
          setColModalOpen={setColModalOpen}
          dirty={st.dirty}
          loadPdData={() => void st.loadPdData(true)}
          mobileViewMode={mobileViewMode}
          setMobileViewMode={setMobileViewMode}
          setMobileFilterOpen={setMobileFilterOpen}
          activeFilterCount={st.activeFilterCount}
          mobileQuickFiltersOpen={mobileQuickFiltersOpen}
          onToggleMobileQuickFilters={() => setMobileQuickFiltersOpen((v) => !v)}
          compactMode={tablet ? 'tablet' : 'phone'}
        />
        {st.pdFramework === 'aspect' && (st.pdType === 2 || st.pdType === 3) && (
          <p role="note" className="pd-framework-note">
            界限向运（{st.pdType === 2 ? '顺时针' : '逆时针'}）：12个本命对象及轴点 × 相位、60界分界线和映点／反映点，
            按上升时值表求弧；与普通相位主限、独立界行框架不同。在「扩展」中可选择界表版本。
          </p>
        )}
        {(st.pdTerms || st.pdFramework === 'bounds' || st.pdType === 2 || st.pdType === 3) && st.termsVariant === 4 && (
          <div className="pd-custom-terms-panel">
            <label htmlFor="pd-custom-terms-json">自定义界表 JSON（12星座 × 每座5界；night 可省略则昼夜同表）</label>
            <ShadcnTextarea
              unstyled
              id="pd-custom-terms-json"
              aria-label="主限自定义界表JSON"
              rows={5}
              className="pd-custom-terms-textarea"
              value={st.customTermsDraft}
              placeholder='{"day":[[ ["jupiter",6], ["venus",6], ... ], ...],"night":null}'
              onChange={(e) => {
                st.setCustomTermsDraft(e.target.value);
                st.setDirty(true);
              }}
            />
            <small>接受自定义界表档案 JSON；数据不齐或总宽度非30度时明确报错，不回落埃及界。</small>
          </div>
        )}

        {!st.loading && !st.calcError && st.appliedQuery?.pdFramework === 'bounds' && (
          <p role="note" aria-label="主限框架说明" className="pd-framework-note">
            界行·分配星框架：应星＝上升 ASC，迫星＝界分界线（斜升差＝上升时间同源口径）。
          </p>
        )}
        {!st.loading && !st.calcError && st.appliedQuery?.pdFramework === 'release' && (
          <p role="note" aria-label="主限框架说明" className="pd-framework-note">
            释放框架：应星＝hyleg（五释放位置×昼夜自动选定），迫星＝anareta。释放框架（hyleg-anareta）为古典寿限技术的还原：仅展示定向弧与对应年龄。寿命计算是历史技术，各家规则分歧极大，不应据以预测真实寿命。
          </p>
        )}

        <PdFilterStrip
          aspectFilter={st.aspectFilter}
          setAspectFilter={st.setAspectFilter}
          setPage={st.setPage}
          handleJumpAge={st.handleJumpAge}
          searchKeyword={st.searchKeyword}
          setSearchKeyword={st.setSearchKeyword}
          currentAge={st.currentAge}
          activeFilterCount={st.activeFilterCount}
          onResetFilters={st.resetAllFilters}
          filteredCount={st.total}
          totalCount={st.displayRows.length}
          mobileCollapsed={phone && !mobileQuickFiltersOpen}
        />

        {st.calcError && (
          <div className="pd-calc-error-banner" role="alert">
            <div className="pd-calc-error-title"><span>主限推运计算未连接或服务异常</span></div>
            <div className="pd-calc-error-msg">{st.calcError}</div>
            <div className="pd-calc-error-actions">
              <ShadcnButton variant="outline" size="sm" type="button" onClick={() => void st.loadPdData(true)} disabled={st.loading}>
                {st.loading ? '正在重新连接…' : '重试主限计算'}
              </ShadcnButton>
            </div>
          </div>
        )}

        <div className="xuanyu-pd-content-body">
          {st.loading && !st.appliedQuery && !st.calcError && (
            <TechniqueSkeleton layout="table" scope="stage" label="主限法" action="计算" />
          )}
          {!showCards && (
            <PdTableView
              mobileViewMode={mobileViewMode}
              visibleCols={st.visibleCols}
              pagedRows={st.pagedRows}
              loading={st.loading}
              orbYears={st.orbYears}
              allRows={st.displayRows}
              promFilters={st.promFilters}
              sigFilters={st.sigFilters}
              dateFilter={st.dateFilter}
              onColumnFilter={(column, values) => {
                if (column === 'prom') st.setPromFilters(values);
                else if (column === 'sig') st.setSigFilters(values);
                else st.setDateFilter(values[0] || '');
                st.setPage(1);
              }}
              setActiveLens={st.lens.setLens}
              nearestCurrentSeq={st.nearestCurrentSeq}
              stickyFirstColumn={phone && mobileViewMode === 'table'}
              legacyDisplay={st.appliedQuery?.pdProjection === 'horosa_legacy' || st.appliedQuery?.pdMethod === 'horosa_legacy'}
            />
          )}

          {showCards && (
            <PdCardsView
              mobileViewMode={mobileViewMode}
              pagedRows={st.pagedRows}
              loading={st.loading}
              nearestCurrentSeq={st.nearestCurrentSeq}
              visibleCols={st.visibleCols}
              gridLayout={tablet ? 'two-col' : 'single'}
              legacyDisplay={st.appliedQuery?.pdProjection === 'horosa_legacy' || st.appliedQuery?.pdMethod === 'horosa_legacy'}
            />
          )}
        </div>

        <PdPaginationBar
          total={st.total}
          currentPage={st.currentPage}
          totalPages={st.totalPages}
          setPage={st.setPage}
          pageSize={st.pageSize}
          setPageSize={st.setPageSize}
        />
      </div>

      <PdLensPopover activeLens={st.lens.active} result={st.lens.result} />

      <PdExtensionModal
        pdTradConverse={st.pdTradConverse}
        setPdTradConverse={st.setPdTradConverse}
        tradConverseSupported={st.tradConverseSupported}
        pdPointOptions={st.pdPointOptions}
        setPdPointOptions={st.setPdPointOptions}
        pointOptionsSupported={st.pointOptionsSupported}
        pdPromAspectLat={st.pdPromAspectLat}
        setPdPromAspectLat={(value) => {
          st.setPdPromAspectLat(value);
          st.checkPresetSync({ pdPromAspectLat: value });
        }}
        aspectLatitudeSupported={st.aspectLatitudeSupported}
        pdAspectSide={st.pdAspectSide}
        setPdAspectSide={st.setPdAspectSide}
        aspectSideSupported={st.aspectSideSupported}
        pdFramework={st.pdFramework}
        pdYearDays={st.pdYearDays}
        setPdYearDays={st.setPdYearDays}
        pdTimeKey={st.pdTimeKey}
        pdProjection={st.pdProjection}
        pdGeometry={st.pdGeometry}
        pdSolarArcRegressive={st.pdSolarArcRegressive}
        setPdSolarArcRegressive={st.setPdSolarArcRegressive}
        isOpen={extModalOpen}
        onClose={() => setExtModalOpen(false)}
        pdSignificators={st.pdSignificators}
        setPdSignificators={st.setPdSignificators}
        pdPromissorTypes={st.pdPromissorTypes}
        setPdPromissorTypes={st.setPdPromissorTypes}
        pdAntiscia={st.pdAntiscia}
        setPdAntiscia={st.setPdAntiscia}
        pdTerms={st.pdTerms}
        setPdTerms={st.setPdTerms}
        termsVariant={st.termsVariant}
        setTermsVariant={st.setTermsVariant}
        pdParallel={st.pdParallel}
        setPdParallel={st.setPdParallel}
        pdRaptParallel={st.pdRaptParallel}
        setPdRaptParallel={st.setPdRaptParallel}
        pdType={st.pdType}
        setDirty={st.setDirty}
        onApply={() => void st.loadPdData(true)}
      />

      <PdColumnModal
        isOpen={colModalOpen}
        onClose={() => setColModalOpen(false)}
        visibleCols={st.visibleCols}
        setVisibleCols={st.setVisibleCols}
        orbYears={st.orbYears}
        setOrbYears={st.setOrbYears}
      />

      <PdMobileFilterDrawer
        isOpen={mobileFilterOpen}
        onClose={() => setMobileFilterOpen(false)}
        {...sharedPdControls}
        onOpenExtension={() => {
          setMobileFilterOpen(false);
          setExtModalOpen(true);
        }}
        onOpenColumns={() => {
          setMobileFilterOpen(false);
          setColModalOpen(true);
        }}
        onApply={() => void st.loadPdData(true)}
      />
    </div>
  );
}
