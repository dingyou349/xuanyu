import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { Button } from "@/components/ui/button";
import { PanelLeftClose, PanelLeftOpen, SlidersHorizontal } from 'lucide-react';
import React, { useId, useState, useEffect, useRef } from 'react';
import { CityPickerModal } from '../../components/CityPickerModal';
import { DivinationTimeField, type DivinationMoment } from "../shared/DivinationTimeField";
import { RadioSegmentedControl, FieldSelect, SidebarSection } from '../../components/shared';
import { chartZoneCurrentCivil, parseAstroCivilTime, shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { parseCoordinateDegrees } from '../../platform/coordinateDegrees';
import {
  INDIA_AYANAMSA_OPTIONS,
  INDIA_CHART_STYLE_OPTIONS,
  INDIA_PLANET_NOTATION_OPTIONS,
  INDIA_DEGREE_DISPLAY_OPTIONS,
  type VedicPlanetNotation,
} from './vedicConstants';
import type { VedicViewMode } from './vedicPlainGuide';
import { VedicSettingsProSections } from './VedicSettingsProSections';
import { asString, type VedicFields, type VedicRecalculateHandler } from './vedicTypes';

export type VedicSettingsFilter = 'all' | 'common' | 'school' | 'display' | 'algo';

const PRO_FILTER_OPTIONS: Array<{ id: VedicSettingsFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'common', label: '常用' },
  { id: 'school', label: '流派口径' },
  { id: 'display', label: '盘面分盘' },
  { id: 'algo', label: '高阶算法' },
];

export interface VedicSettingsSidebarProps {
  fields: VedicFields;
  onFieldsChange: VedicRecalculateHandler;
  viewMode?: VedicViewMode;
  onSwitchToPro?: () => void;
  currentVarga?: string;
  onVargaChange?: (vargaKey: string) => void;
  chartStyle?: string;
  onChartStyleChange?: (style: string) => void;
  degreeDisplayMode?: 'degree' | 'full';
  onDegreeDisplayModeChange?: (mode: 'degree' | 'full') => void;
  planetGlyphMode?: 'text' | 'glyph';
  onPlanetGlyphModeChange?: (mode: 'text' | 'glyph') => void;
  planetNotationMode?: VedicPlanetNotation;
  onPlanetNotationModeChange?: (mode: VedicPlanetNotation) => void;
  overlayBB?: boolean;
  onOverlayBBChange?: (enabled: boolean) => void;
  chartFrameMode?: 'single' | 'quad';
  onChartFrameModeChange?: (mode: 'single' | 'quad') => void;
  vargaSet?: number[];
  onVargaSetChange?: (fractals: number[]) => void;
  centerBadgeType?: string;
  onCenterBadgeTypeChange?: (type: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isPinned?: boolean;
  onTogglePin?: () => void;
  inDrawer?: boolean;
  isDrawerMode?: boolean;
  timePlace?: React.ReactNode;
  sidebarExtra?: React.ReactNode;
}

export const VedicSettingsSidebar: React.FC<VedicSettingsSidebarProps> = ({
  fields,
  onFieldsChange,
  viewMode = 'pro',
  onSwitchToPro,
  currentVarga = 'Natal',
  onVargaChange,
  chartStyle = 'south',
  onChartStyleChange,
  degreeDisplayMode = 'degree',
  onDegreeDisplayModeChange,
  planetGlyphMode = 'text',
  onPlanetGlyphModeChange,
  planetNotationMode,
  onPlanetNotationModeChange,
  overlayBB = false,
  onOverlayBBChange,
  chartFrameMode = 'single',
  onChartFrameModeChange,
  vargaSet = [1, 9, 10, 12],
  onVargaSetChange,
  centerBadgeType = 'single',
  onCenterBadgeTypeChange,
  isCollapsed = false,
  onToggleCollapse,
  inDrawer = false,
  isDrawerMode = false,
  timePlace,
  sidebarExtra,
}) => {
  const drawerHosted = Boolean(inDrawer || isDrawerMode);
  const timeErrorId = useId();
  const settingsId = useId();
  const [filter, setFilter] = useState<VedicSettingsFilter>('all');

  // Collapsible sections
  const [sectionTimeOpen, setSectionTimeOpen] = useState(true);
  const [sectionOptionsOpen, setSectionOptionsOpen] = useState(true);
  const [sectionAlgoOpen, setSectionAlgoOpen] = useState(false);
  const [sectionVariantsOpen, setSectionVariantsOpen] = useState(false);

  // Stepper state
  const [timeStep, setTimeStep] = useState<AstroCivilStep>("4m");
  const [timeError, setTimeError] = useState('');
  const [dateTimeStr, setDateTimeStr] = useState<string>(() => {
    const d = asString(fields.date) || '2003-11-28';
    const t = asString(fields.time) || '16:30:25';
    return `${d} ${t}`;
  });
  const [draftZone, setDraftZone] = useState(() => String(fields.zone || '+08:00'));
  const dateTimeRevision = useRef(0);
  const submittedTime = useRef<{ date: string; time: string; revision: number } | null>(null);
  const submittedZone = useRef<{ zone: string; revision: number } | null>(null);

  const effectiveNotation: VedicPlanetNotation =
    planetNotationMode ?? (planetGlyphMode === 'glyph' ? 'glyph' : 'abbr');

  const handleNotationChange = (next: VedicPlanetNotation) => {
    onPlanetNotationModeChange?.(next);
    onPlanetGlyphModeChange?.(next === 'glyph' ? 'glyph' : 'text');
  };

  // Location search modal / popover
  const [showGeoModal, setShowGeoModal] = useState(false);
  useEffect(() => {
    const submitted = submittedTime.current;
    let isSubmittedResult = false;
    const fDate = asString(fields.date);
    const fTime = asString(fields.time);
    if (submitted && fDate && fTime) {
      try {
        const incoming = parseAstroCivilTime(`${fDate} ${fTime}`);
        isSubmittedResult = incoming.date === submitted.date && incoming.time === submitted.time;
      } catch { /* An external change still replaces the draft below. */ }
    }
    submittedTime.current = null;
    if (isSubmittedResult && submitted && dateTimeRevision.current > submitted.revision) return;
    setDateTimeStr(`${fDate || '2003-11-28'} ${fTime || '16:30:25'}`);
    setTimeError('');
  }, [fields.date, fields.time]);

  useEffect(() => {
    const incoming = String(fields.zone || '+08:00');
    const submitted = submittedZone.current;
    submittedZone.current = null;
    if (submitted && incoming === submitted.zone && dateTimeRevision.current > submitted.revision) return;
    setDraftZone(incoming);
  }, [fields.zone]);

  const handleDraftTime = (next: DivinationMoment) => {
    dateTimeRevision.current += 1;
    setDateTimeStr(`${next.date} ${next.time}`);
    setDraftZone(next.zone);
    setTimeError('');
  };

  const handleApplyTime = (newDateStr: string, zone = draftZone) => {
    try {
      const next = parseAstroCivilTime(newDateStr);
      setDateTimeStr(`${next.date} ${next.time}`);
      setTimeError('');
      submittedTime.current = { ...next, revision: dateTimeRevision.current };
      setDraftZone(zone);
      const zoneChanged = zone !== String(fields.zone || '+08:00');
      if (zoneChanged) submittedZone.current = { zone, revision: dateTimeRevision.current };
      onFieldsChange(zoneChanged ? { ...next, zone } : next);
    } catch (error) {
      setTimeError(error instanceof Error ? error.message : '日期或时间无效');
    }
  };

  const handleCommitMoment = (next: DivinationMoment) => {
    dateTimeRevision.current += 1;
    handleApplyTime(`${next.date} ${next.time}`, next.zone);
  };

  const handleStep = (direction: 1 | -1) => {
    try {
      const current = parseAstroCivilTime(dateTimeStr);
      const next = shiftAstroCivilTime(current.date, current.time, timeStep, direction);
      setTimeError('');
      dateTimeRevision.current += 1;
      handleApplyTime(`${next.date} ${next.time}`);
    } catch {
      setTimeError('日期或时间无效，无法步进。');
    }
  };

  const handleSetCurrentTime = () => {
    let current;
    try { current = chartZoneCurrentCivil(new Date(), draftZone); }
    catch { setTimeError('时区无效，无法取此刻。请检查时区后重试。'); return; }
    setTimeError('');
    dateTimeRevision.current += 1;
    handleApplyTime(`${current.date} ${current.time}`);
  };

  const showTime = viewMode === 'plain' || filter === 'all' || filter === 'common';
  const showSchool = viewMode === 'pro' && (filter === 'all' || filter === 'common' || filter === 'school');
  const showDisplay = viewMode === 'pro' && (filter === 'all' || filter === 'common' || filter === 'display');
  const showAlgo = viewMode === 'pro' && (filter === 'all' || filter === 'algo');

  const toggleLabel = isCollapsed ? '展开印占设置' : '收起印占设置';
  const cityName = asString(fields.cityName);
  const longitudeValue = typeof fields.longitude === 'number' || typeof fields.longitude === 'string' ? fields.longitude : undefined;
  const latitudeValue = typeof fields.latitude === 'number' || typeof fields.latitude === 'string' ? fields.latitude : undefined;

  const chartStyleControl = (
    <div className="grid min-w-0 gap-1">
      <span className="text-xs font-medium text-xy-text-secondary">盘式</span>
      <RadioSegmentedControl label="盘式" value={chartStyle} options={INDIA_CHART_STYLE_OPTIONS} size="sm"
        onChange={(value) => onChartStyleChange?.(String(value))} />
    </div>
  );
  const notationField = (label: string) => (
    <FieldSelect label={label} value={effectiveNotation}
      onChange={(val) => handleNotationChange(String(val) as VedicPlanetNotation)} options={INDIA_PLANET_NOTATION_OPTIONS} />
  );
  const degreeField = (
    <FieldSelect label="完整度数" value={degreeDisplayMode}
      onChange={(val) => onDegreeDisplayModeChange?.(val as 'degree' | 'full')} options={INDIA_DEGREE_DISPLAY_OPTIONS} />
  );
  const ayanamsaField = (
    <FieldSelect label="岁差制" value={asString(fields.indiaAyanamsa) || 'lahiri'}
      onChange={(val) => onFieldsChange({ indiaAyanamsa: String(val) })} options={INDIA_AYANAMSA_OPTIONS} />
  );

  return (
    <aside aria-label="印占设置" data-workbench-settings="" data-workbench-scroll-host={drawerHosted ? undefined : "inner"} className={`xuanyu-sidebar-pane vedic-settings-pane${isCollapsed ? ' collapsed' : ''}${drawerHosted ? ' is-in-drawer' : ''}`}>
      {!drawerHosted && (
        <div className={`xuanyu-sidebar-collapse-bar flex shrink-0 items-center gap-2 border-b border-xy-border p-1 ${isCollapsed ? 'justify-center' : 'justify-between pl-2.5'}`}>
          {!isCollapsed && <h2>印占设置</h2>}
          <div className="flex items-center gap-1">
            {onToggleCollapse && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onToggleCollapse}
                aria-label={toggleLabel}
                title={toggleLabel}
                aria-expanded={!isCollapsed}
                aria-controls={settingsId}
              >
                {isCollapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
              </Button>
            )}
          </div>
        </div>
      )}

      {isCollapsed ? (
        <div id={settingsId} hidden />
      ) : (
        <div className="xuanyu-india-input-stack vedic-settings-single-col" data-workbench-scroll-body="" id={settingsId}>
          {sidebarExtra}

          {viewMode === 'pro' && (
            <div className="vedic-settings-filter-bar" role="group" aria-label="设置分类筛选">
              {PRO_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={filter === opt.id}
                  className={`vedic-settings-filter-pill${filter === opt.id ? ' is-active' : ''}`}
                  onClick={() => {
                    setFilter(opt.id);
                    if (opt.id === 'algo') setSectionAlgoOpen(true);
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {showTime && (timePlace || (
            <SidebarSection title="时间与地点" className="vedic-settings-section" open={sectionTimeOpen} onOpenChange={setSectionTimeOpen}>
              {sectionTimeOpen && (
                <div className="grid min-w-0 gap-2 pt-1">
                  <CivilTimeGroup zone={draftZone} stepper={<>
                    <CivilTimeStepper step={timeStep}
                      onStepChange={setTimeStep} stepLabel="微调时间" onShift={handleStep}
                      onNow={handleSetCurrentTime} nowLabel="此刻" onApply={() => handleApplyTime(dateTimeStr)}
                      backwardLabel="后退一个时间步长" forwardLabel="前进一个时间步长" />
                    {timeError && <div className="xuanyu-time-error" id={timeErrorId} role="alert">{timeError}</div>}
                  </>}>
                    <DivinationTimeField label="印占" triggerLabel="时间"
                      value={{ date: dateTimeStr.trim().split(/\s+/)[0] || '', time: dateTimeStr.trim().split(/\s+/)[1] || '', zone: draftZone }}
                      onDraftChange={handleDraftTime} onCommit={handleCommitMoment} onQuickCommit={handleCommitMoment}
                      step={timeStep} onStepChange={setTimeStep} onShift={handleStep} onNow={handleSetCurrentTime} />
                  </CivilTimeGroup>
                  <CivilPlaceField cityName={cityName} longitude={longitudeValue} latitude={latitudeValue}
                    aria-label="修改地理位置" onClick={() => setShowGeoModal(true)} />
                </div>
              )}
            </SidebarSection>
          ))}

          {viewMode === 'plain' ? (
            <>
              <SidebarSection title="盘面外观" className="vedic-settings-section" open={sectionOptionsOpen} onOpenChange={setSectionOptionsOpen}>
                {sectionOptionsOpen && (
                  <div className="grid min-w-0 gap-2.5 pt-1">
                    {chartStyleControl}
                    {notationField('星曜标注')}
                    {degreeField}
                    {ayanamsaField}
                  </div>
                )}
              </SidebarSection>

              {onSwitchToPro && (
                <div className="vedic-settings-pro-cta">
                  <p>需要切换 Parāśara / KP / Jaimini 流派、分宫制、2×2 并列分盘、全吉盘或大运细项？</p>
                  <Button type="button" variant="outline" size="sm" onClick={onSwitchToPro} className="w-full justify-center gap-1.5">
                    <SlidersHorizontal size={13} aria-hidden="true" />
                    <span>切换「专业研盘」设置</span>
                  </Button>
                </div>
              )}
            </>
          ) : (
            <VedicSettingsProSections
              fields={fields}
              onFieldsChange={onFieldsChange}
              showSchool={showSchool}
              showDisplay={showDisplay}
              showAlgo={showAlgo}
              sectionOptionsOpen={sectionOptionsOpen}
              onSectionOptionsOpenChange={setSectionOptionsOpen}
              sectionAlgoOpen={sectionAlgoOpen}
              onSectionAlgoOpenChange={setSectionAlgoOpen}
              sectionVariantsOpen={sectionVariantsOpen}
              onSectionVariantsOpenChange={setSectionVariantsOpen}
              currentVarga={currentVarga}
              onVargaChange={onVargaChange}
              chartFrameMode={chartFrameMode}
              onChartFrameModeChange={onChartFrameModeChange}
              vargaSet={vargaSet}
              onVargaSetChange={onVargaSetChange}
              centerBadgeType={centerBadgeType}
              onCenterBadgeTypeChange={onCenterBadgeTypeChange}
              overlayBB={overlayBB}
              onOverlayBBChange={onOverlayBBChange}
              chartStyleControl={chartStyleControl}
              ayanamsaField={ayanamsaField}
              notationField={notationField}
              degreeField={degreeField}
            />
          )}
        </div>
      )}
      {isCollapsed && <span className="xuanyu-collapsed-vertical-title" aria-hidden="true">印占设置</span>}

      <CityPickerModal
        staged
        isOpen={!isCollapsed && showGeoModal}
        resetOnReopen
        applySelectedZone
        initialCityName={cityName || '当前坐标'}
        initialLongitude={parseCoordinateDegrees(longitudeValue, 'longitude')}
        initialLatitude={parseCoordinateDegrees(latitudeValue, 'latitude')}
        initialZone={draftZone}
        timeZoneDate={dateTimeStr.trim().split(/\s+/)[0]}
        onCancel={() => setShowGeoModal(false)}
        onConfirm={location => {
          let timePatch: { date?: string; time?: string } = {};
          try {
            const draft = parseAstroCivilTime(dateTimeStr);
            const current = parseAstroCivilTime(`${String(fields.date ?? '')} ${String(fields.time ?? '')}`);
            if (draft.date !== current.date || draft.time !== current.time) {
              timePatch = draft;
              submittedTime.current = { ...draft, revision: dateTimeRevision.current };
            }
          } catch { /* Keep the existing time if it cannot be parsed. */ }
          setDraftZone(location.zone);
          submittedZone.current = { zone: location.zone, revision: dateTimeRevision.current };
          onFieldsChange({
            ...timePatch,
            cityName: location.fullName || location.city,
            longitude: location.longitude,
            latitude: location.latitude,
            zone: location.zone,
          });
          setShowGeoModal(false);
        }}
      />
    </aside>
  );
};
