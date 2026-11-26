import { CivilPlaceField, CivilTimeGroup, CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import React, { useId, useState, useEffect, useRef } from 'react';
import { CityPickerModal } from '../../components/CityPickerModal';
import {DivinationTimeField, type DivinationMoment} from '../horary/DivinationTimeField';
import {INDIA_VARGA_GRID_OPTIONS,INDIA_VARGA_GRID_MAX} from '../../platform/india/indiaVargaSet';
import { XQCheckbox, XQSegmentedControl, XQSelect, XQSideSection } from '../../components/xq-ui';
import { chartZoneCurrentCivil } from '../astroOriginalRadixParams';
import {liuyaoCoordinate} from '../../platform/coordinateDegrees';
import { parseAstroCivilTime, shiftAstroCivilTime, type AstroCivilStep } from '../astroSettings/astroCivilStep';
import {
  INDIA_SCHOOL_OPTIONS,
  INDIA_AYANAMSA_OPTIONS,
  INDIA_HOUSE_SYSTEM_OPTIONS,
  INDIA_NODE_TYPE_OPTIONS,
  INDIA_CHART_STYLE_OPTIONS,
  INDIA_LAGNA_REF_OPTIONS,
  INDIA_PLANET_DISPLAY_OPTIONS,
  INDIA_DEGREE_DISPLAY_OPTIONS,
  VARGA_LIST,
  INDIA_DASHA_VARIANT_SPECS,
} from './vedicConstants';

export interface VedicSettingsSidebarProps {
  fields: Record<string, any>;
  onFieldsChange: (patch: Record<string, any>) => void;
  currentVarga?: string;
  onVargaChange?: (vargaKey: string) => void;
  chartStyle?: string;
  onChartStyleChange?: (style: string) => void;
  degreeDisplayMode?: 'degree' | 'full';
  onDegreeDisplayModeChange?: (mode: 'degree' | 'full') => void;
  planetGlyphMode?: 'text' | 'glyph';
  onPlanetGlyphModeChange?: (mode: 'text' | 'glyph') => void;
  overlayBB?: boolean;
  onOverlayBBChange?: (enabled: boolean) => void;
  chartFrameMode?: 'single' | 'quad';
  onChartFrameModeChange?: (mode: 'single' | 'quad') => void;
  vargaSet?: number[];
  onVargaSetChange?: (fractals:number[])=>void;
  centerBadgeType?: string;
  onCenterBadgeTypeChange?: (type: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  timePlace?: React.ReactNode;
  sidebarExtra?: React.ReactNode;
}


export const VedicSettingsSidebar: React.FC<VedicSettingsSidebarProps> = ({
  fields,
  onFieldsChange,
  currentVarga = 'Natal',
  onVargaChange,
  chartStyle = 'south',
  onChartStyleChange,
  degreeDisplayMode = 'degree',
  onDegreeDisplayModeChange,
  planetGlyphMode = 'text',
  onPlanetGlyphModeChange,
  overlayBB = false,
  onOverlayBBChange,
  chartFrameMode = 'single',
  onChartFrameModeChange,
  vargaSet = [1,9,10,12],
  onVargaSetChange,
  centerBadgeType = 'single',
  onCenterBadgeTypeChange,
  isCollapsed = false,
  onToggleCollapse,
  timePlace,
  sidebarExtra,
}) => {
  const timeErrorId = useId();
  const settingsId = useId();
  // Collapsible sections
  const [sectionTimeOpen, setSectionTimeOpen] = useState(true);
  const [sectionOptionsOpen, setSectionOptionsOpen] = useState(true);
  const [sectionAlgoOpen, setSectionAlgoOpen] = useState(false);
  const [sectionVariantsOpen, setSectionVariantsOpen] = useState(false);

  // Stepper state
  const [timeStep, setTimeStep] = useState<AstroCivilStep>("4m");
  const [timeError, setTimeError] = useState('');
  const [dateTimeStr, setDateTimeStr] = useState<string>(() => {
    const d = fields.date || '2003-11-28';
    const t = fields.time || '16:30:25';
    return `${d} ${t}`;
  });
  const [draftZone, setDraftZone] = useState(() => String(fields.zone || '+08:00'));
  const dateTimeRevision = useRef(0);
  const submittedTime = useRef<{date: string; time: string; revision: number} | null>(null);
  const submittedZone = useRef<{zone: string; revision: number} | null>(null);

  // Location search modal / popover
  const [showGeoModal, setShowGeoModal] = useState(false);
  useEffect(() => {
    const submitted = submittedTime.current;
    let isSubmittedResult = false;
    if (submitted && fields.date && fields.time) {
      try {
        const incoming = parseAstroCivilTime(`${fields.date} ${fields.time}`);
        isSubmittedResult = incoming.date === submitted.date && incoming.time === submitted.time;
      } catch { /* An external change still replaces the draft below. */ }
    }
    submittedTime.current = null;
    if (isSubmittedResult && submitted && dateTimeRevision.current > submitted.revision) return;
    setDateTimeStr(`${fields.date || '2003-11-28'} ${fields.time || '16:30:25'}`);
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
      if (zoneChanged) submittedZone.current = {zone, revision: dateTimeRevision.current};
      onFieldsChange(zoneChanged ? {...next, zone} : next);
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

  const toggleLabel = isCollapsed ? '展开印占设置' : '收起印占设置';
  return (
    <aside aria-label="印占设置" data-workbench-settings="" className={`horosa-sidebar-pane${isCollapsed ? ' collapsed' : ''}`}>
      <div className={`horosa-sidebar-collapse-bar flex shrink-0 items-center gap-2 border-b border-xy-border p-1 ${isCollapsed ? 'justify-center' : 'justify-between pl-2.5'}`}>
        {!isCollapsed && <h2>印占设置</h2>}
        {onToggleCollapse && <Button type="button" variant="ghost" size="icon-sm" onClick={onToggleCollapse}
          aria-label={toggleLabel} title={toggleLabel} aria-expanded={!isCollapsed} aria-controls={settingsId}>
          {isCollapsed ? <PanelLeftOpen aria-hidden="true" /> : <PanelLeftClose aria-hidden="true" />}
        </Button>}
      </div>
      {isCollapsed ? <div id={settingsId} hidden /> : <div className="horosa-india-input-stack" id={settingsId}>
        {sidebarExtra}
        {timePlace || <XQSideSection title="时间与地点" className="vedic-settings-section" open={sectionTimeOpen} onOpenChange={setSectionTimeOpen}>
          {sectionTimeOpen && (
            <div className="grid min-w-0 gap-2 pt-1">
              <CivilTimeGroup zone={draftZone} stepper={<>
                <CivilTimeStepper step={timeStep}
                  onStepChange={setTimeStep} stepLabel="微调时间" onShift={handleStep}
                  onNow={handleSetCurrentTime} nowLabel="此刻" onApply={() => handleApplyTime(dateTimeStr)}
                  backwardLabel="后退一个时间步长" forwardLabel="前进一个时间步长" />
                {timeError && <div className="horosa-time-error" id={timeErrorId} role="alert">{timeError}</div>}
              </>}>
                <DivinationTimeField label="印占" triggerLabel="时间"
                  value={{date:dateTimeStr.trim().split(/\s+/)[0] || '',time:dateTimeStr.trim().split(/\s+/)[1] || '',zone:draftZone}}
                  onDraftChange={handleDraftTime} onCommit={handleCommitMoment} onQuickCommit={handleCommitMoment}
                  step={timeStep} onStepChange={setTimeStep} onShift={handleStep} onNow={handleSetCurrentTime}/>
              </CivilTimeGroup>
              <CivilPlaceField cityName={fields.cityName} longitude={fields.longitude} latitude={fields.latitude}
                aria-label="修改地理位置" onClick={() => setShowGeoModal(true)} />
            </div>
          )}
        </XQSideSection>}

        <XQSideSection title="选项" className="vedic-settings-section" open={sectionOptionsOpen} onOpenChange={setSectionOptionsOpen}>
          {sectionOptionsOpen && (
            <div className="@container/vedic-options grid min-w-0 gap-3 pt-1.5">
              <div className="grid min-w-0 gap-2">
                <h3 className="m-0 text-xs leading-snug font-semibold text-xy-text-secondary">起盘口径</h3>
                <div className="vedic-calculation-fields grid min-w-0 gap-1.5 [--xy-settings-inset:var(--xy-space-1)]
                  @min-[20rem]/vedic-options:grid-cols-2 @min-[20rem]/vedic-options:gap-2
                  @min-[20rem]/vedic-options:[--xy-settings-inset:var(--xy-space-2)]">
                  <XQSelect
                    label="流派"
                    value={fields.indiaSchool || 'parashari'}
                    onChange={(val) => onFieldsChange({ indiaSchool: String(val) })}
                    options={INDIA_SCHOOL_OPTIONS}
                  />

                  <XQSelect
                    label="岁差制"
                    value={fields.indiaAyanamsa || 'lahiri'}
                    onChange={(val) => onFieldsChange({ indiaAyanamsa: String(val) })}
                    options={INDIA_AYANAMSA_OPTIONS}
                  />

                  <XQSelect
                    label="分宫制"
                    value={fields.hsys ?? 0}
                    onChange={(val) => onFieldsChange({ hsys: Number(val), indiaHsys: Number(val) })}
                    options={INDIA_HOUSE_SYSTEM_OPTIONS.map(option => option.value === 0
                      ? { ...option, shortLabel: '整宫制 Whole Sign' }
                      : option)}
                  />

                  <XQSelect
                    label="交点"
                    value={fields.indiaNodeType || 'mean'}
                    onChange={(val) => onFieldsChange({ indiaNodeType: String(val) })}
                    options={INDIA_NODE_TYPE_OPTIONS}
                  />
                </div>
              </div>

              <div className="xy-workbench-settings-grid vedic-display-fields border-t border-xy-border pt-2">
                <h3 data-settings-span="full" className="m-0 text-xs leading-snug font-semibold text-xy-text-secondary">盘面显示</h3>
                <XQSelect
                  label="默认分盘"
                  value={currentVarga}
                  onChange={(val) => onVargaChange && onVargaChange(String(val))}
                  options={VARGA_LIST.map((v) => ({
                    value: v.key,
                    label: `D${v.fractal} ${v.name}`,
                  }))}
                />

                <XQSelect
                  label="完整度数"
                  value={degreeDisplayMode}
                  onChange={(val) => onDegreeDisplayModeChange && onDegreeDisplayModeChange(val as any)}
                  options={INDIA_DEGREE_DISPLAY_OPTIONS}
                />

                <XQSelect
                  label="分盘框"
                  disabled={!onChartFrameModeChange}
                  value={chartFrameMode}
                  onChange={(val) => onChartFrameModeChange && onChartFrameModeChange(val as any)}
                  options={[
                    { value: 'single', label: '单盘' },
                    { value: 'quad', label: '并列(2x2)' },
                  ]}
                />

                <XQSelect
                  label="中栏盘面"
                  value={centerBadgeType}
                  onChange={(val) => onCenterBadgeTypeChange && onCenterBadgeTypeChange(String(val))}
                  options={[
                    { value: 'single', label: '本命盘(北/南/东)', shortLabel: '本命盘' },
                    { value: 'sbc', label: '全吉盘 SBC(28 宿方阵)', shortLabel: '全吉盘 SBC' },
                    { value: 'tripataki', label: '三旗盘 Tri-patākī', shortLabel: '三旗盘' },
                  ]}
                />

                {chartFrameMode === 'quad' && <Collapsible data-settings-span="full" className="xy-workbench-section rounded-lg border border-xy-border">
                  <CollapsibleTrigger render={<Button type="button" variant="ghost" size="field" />}
                    className="group/varga w-full justify-between px-2 text-left">
                    选择分盘（{vargaSet.length}/{INDIA_VARGA_GRID_MAX}）
                    <ChevronDown className="size-3.5 text-xy-text-secondary transition-transform group-aria-expanded/varga:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <div className="grid gap-2 border-t border-xy-border p-2">
                      <p className="m-0 wrap-anywhere text-xs text-xy-text-secondary">{vargaSet.map(n => `D${n}`).join(' → ')} · 右栏取第一张</p>
                      <div className="grid grid-cols-2 gap-1">
                        {INDIA_VARGA_GRID_OPTIONS.map(varga => {
                          const selected = vargaSet.includes(varga.fractal);
                          return <XQCheckbox key={varga.fractal}
                            label={<span className="wrap-anywhere">D{varga.fractal} · {varga.name}</span>}
                            checked={selected} disabled={!selected && vargaSet.length >= INDIA_VARGA_GRID_MAX}
                            className="min-h-(--xy-field-height) min-w-0 gap-1 rounded-md px-1.5 has-data-checked:bg-xy-accent-soft"
                            onChange={checked => onVargaSetChange?.(checked
                              ? [...vargaSet, varga.fractal]
                              : vargaSet.filter(n => n !== varga.fractal))} />;
                        })}
                      </div>
                    </div>
                  </CollapsibleContent>
                </Collapsible>}

                <div data-settings-span="full" className="grid min-w-0 gap-1">
                  <span className="text-xs font-medium text-xy-text-secondary">盘式</span>
                  <XQSegmentedControl label="盘式" value={chartStyle} options={INDIA_CHART_STYLE_OPTIONS}
                    size="sm" onChange={value => onChartStyleChange?.(String(value))} />
                </div>

                <div data-settings-span="full">
                  <XQSelect
                    label="第1宫布盘"
                    value={fields.indiaLagnaRef === 'sun' ? 'Sun' : fields.indiaLagnaRef === 'moon' ? 'Moon' : fields.indiaLagnaRef || 'asc'}
                    onChange={(val) => onFieldsChange({ indiaLagnaRef: String(val) })}
                    options={INDIA_LAGNA_REF_OPTIONS}
                  />
                </div>

                <XQSelect
                  label="星体"
                  value={planetGlyphMode}
                  onChange={(val) => onPlanetGlyphModeChange && onPlanetGlyphModeChange(val as any)}
                  options={INDIA_PLANET_DISPLAY_OPTIONS}
                />

                <XQSelect
                  label="显示方向"
                  value={fields.indiaDirection || 'anticlockwise'}
                  onChange={(val) => onFieldsChange({ indiaDirection: String(val) })}
                  options={[
                    { value: 'anticlockwise', label: '逆时针' },
                    { value: 'clockwise', label: '顺时针' },
                  ]}
                />
                <div data-settings-span="full">
                  <XQSelect
                    label="盘面叠加"
                    value={overlayBB ? 'bb' : 'none'}
                    onChange={(value) => onOverlayBBChange?.(value === 'bb')}
                    options={[
                      { value: 'none', label: '无（默认）' },
                      { value: 'bb', label: 'Bhrigu Bindu 福德点' },
                    ]}
                  />
                </div>
              </div>
            </div>
          )}
        </XQSideSection>

        <XQSideSection title="星盘与算法" className="vedic-settings-section" open={sectionAlgoOpen} onOpenChange={setSectionAlgoOpen}>
          {sectionAlgoOpen && (
            <div className="grid min-w-0 gap-2 pt-1">
              <XQSelect
                label="二十七/二十八宿口径"
                value={fields.indiaNakScheme || '27'}
                onChange={(val) => onFieldsChange({ indiaNakScheme: String(val) })}
                options={[
                  { value: '27', label: '27 宿标准 (默认)' },
                  { value: '28', label: '28 宿 Abhijit' },
                ]}
              />
              <XQSelect
                label="自然大运算法"
                disabled
                hint="算法切换尚未接入"
                value={fields.indiaNaisargikaMethod || 'varahamihira'}
                onChange={(val) => onFieldsChange({ indiaNaisargikaMethod: String(val) })}
                options={[
                  { value: 'varahamihira', label: 'Varahamihira 经典年龄段' },
                  { value: 'parasara', label: 'Parāśara BPHS 规范' },
                ]}
              />
              <XQSelect
                label="Chara Kāraka"
                value={fields.karakaScheme || '8'}
                onChange={(value) => onFieldsChange({ karakaScheme: String(value) })}
                options={[
                  { value: '8', label: '8 卡拉卡（默认·含罗睺）' },
                  { value: '7', label: '7 卡拉卡（古典·无罗睺）' },
                ]}
              />
              <XQSelect
                label="星曜战判据"
                value={fields.yuddhaCriterion || 'latitude'}
                onChange={(value) => onFieldsChange({ yuddhaCriterion: String(value) })}
                options={[
                  { value: 'latitude', label: '纬度更北者胜（默认）' },
                  { value: 'longitude', label: '黄经较小者胜' },
                ]}
              />
            </div>
          )}
        </XQSideSection>

        <XQSideSection title={`大运流派细项（${INDIA_DASHA_VARIANT_SPECS.length} 项）`} className="vedic-settings-section"
          open={sectionVariantsOpen} onOpenChange={setSectionVariantsOpen}>
          {sectionVariantsOpen && (
            <div className="grid min-w-0 gap-2 pt-1">
              <p className="m-0 text-xs leading-snug text-xy-text-secondary">
                更改后会重新排盘，默认值沿用原始流派的口径。
              </p>
              <div className="grid min-w-0 divide-y divide-xy-border">
                {INDIA_DASHA_VARIANT_SPECS.map(spec => (
                  <div key={spec.key} className="min-w-0 py-2 first:pt-0 last:pb-0">
                    <XQSelect
                      label={spec.affects}
                      hint={`${spec.key}${spec.docDefault ? ` · 文档推荐 ${spec.docDefault}` : ''}`}
                      value={fields.dashaVariants?.[spec.key] ?? spec.default}
                      onChange={val => {
                        const variants = { ...(fields.dashaVariants || {}) };
                        if (String(val) === spec.default) delete variants[spec.key];
                        else variants[spec.key] = String(val);
                        onFieldsChange({ dashaVariants: variants });
                      }}
                      options={spec.values.map(value => ({
                        value,
                        label: value === spec.default ? `${value}（默认）` : value,
                      }))}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </XQSideSection>
      </div>}
      {isCollapsed && <span className="horosa-collapsed-vertical-title" aria-hidden="true">印占设置</span>}

      <CityPickerModal staged isOpen={!isCollapsed && showGeoModal} resetOnReopen applySelectedZone
        initialCityName={fields.cityName || '当前坐标'}
        initialLongitude={liuyaoCoordinate(fields.longitude, 'longitude')}
        initialLatitude={liuyaoCoordinate(fields.latitude, 'latitude')}
        initialZone={draftZone}
        timeZoneDate={dateTimeStr.trim().split(/\s+/)[0]}
        onCancel={() => setShowGeoModal(false)}
        onConfirm={location => {
          let timePatch: {date?: string; time?: string} = {};
          try {
            const draft = parseAstroCivilTime(dateTimeStr);
            const current = parseAstroCivilTime(`${fields.date} ${fields.time}`);
            if (draft.date !== current.date || draft.time !== current.time) {
              timePatch = draft;
              submittedTime.current = {...draft, revision:dateTimeRevision.current};
            }
          } catch { /* Keep the existing time if it cannot be parsed. */ }
          setDraftZone(location.zone);
          submittedZone.current = {zone:location.zone, revision:dateTimeRevision.current};
          onFieldsChange({...timePatch, cityName: location.fullName || location.city, longitude: location.longitude, latitude: location.latitude, zone: location.zone});
          setShowGeoModal(false);
        }} />
    </aside>
  );
};
