import { Button as ShadcnButton } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { FieldRow } from "@/components/shared/FieldLayout";
import { TechniqueGlassDialog } from '../../components/TechniqueGlassDialog';
import React, { useId, useState } from 'react';
import { XQSwitch, XQCheckbox, XQSelect, XQSideSection } from '../../components/xq-ui';
import { Icon } from '../../design/icons';
import { shiftAstroCivilTime, type AstroCivilStep } from '../astroSettings/astroCivilStep';
import { INDIA_AYANAMSA_OPTIONS } from '../astroClassical/astroConst.js';
import { ASC_RA_OPTIONS } from '../../platform/suzhan/ascRaMode';
import { QiZhengKinSettings } from './QiZhengKinSettings';
import { QiZhengReference } from './QiZhengReference';
import { parseQizhengMagneticOffset, type QizhengMagneticResult } from './qizhengMagneticDeclination';
import {
  SU28_MODE_GROUPS,
  LIFE_MODE_OPTIONS,
  LIFE_CUSTOM_ZHI_OPTIONS,
  BODY_MODE_OPTIONS,
  BODY_CUSTOM_ZHI_OPTIONS,
  LIFE_MASTER_MODE_OPTIONS,
  TRUE_SOLAR_TIME_OPTIONS,
  NODE_TYPE_OPTIONS,
  LILITH_TYPE_OPTIONS,
  MINOR_LIMIT_TYPE_OPTIONS,
  TONGXIAN_BASE_OPTIONS,
  SCHOOL_PRESET_OPTIONS,
  GUOLAO_SCHOOL_PRESETS,
  matchingGuolaoSchoolPreset,
  TUIBIAN_METHOD_OPTIONS,
  GUFA_PRECESS_OPTIONS,
  EQ_TROPICAL_ANCHOR_OPTIONS,
  QIZHENG_CHART_STYLES,
  HSYS_OPTIONS,
  MOIRA_PLANET_DEFS,
  MOIRA_ASPECT_DEFS,
  MOIRA_DEFAULT_ASPECTS,
  GUOLAO_ALL_ASPECTS,
  MOIRA_BIRTH_GOD_ORDER,
  MOIRA_TRANSIT_GOD_ORDER,
  TEN_GOD_ORG,
  TEN_GOD_ALT,
} from './qizhengConstants';

export interface QiZhengSettingsSidebarProps {
  fields: {
    date?: string;
    time?: string;
    longitude?: number;
    latitude?: number;
    gender?: string | number;
    doubingSu28?: number;
    guolaoAyanamsa?: string;
    guolaoLifeMode?: string;
    guolaoNodeMode?: string;
    guolaoTrueSolarTime?: string;
    guolaoNodeType?: string;
    guolaoLilithType?: string;
    guolaoBodyMode?: string;
    lifeMasterMode?: string;
    minorLimitType?: string;
    tongxianBase?: string;
    limitChildBase?: number;
    limitYearBoundary?: string;
    hsys?: string;
    schoolPreset?: string;
    chartStyle?: string;
    [key: string]: any;
  };
  display: {
    dignity?: boolean;
    showAspects?: boolean;
    aspects?: string[];
    aspectOrbs?: Record<string, number>;
    hiddenPlanets?: string[];
    hiddenGodsBirth?: string[];
    hiddenGodsTransit?: string[];
    ageRing?: boolean;
    transitRing?: boolean;
    [key: string]: any;
  };
  onFieldsChange: (patch: Record<string, any>) => void;
  onDisplayChange: (patch: Record<string, any>) => void;
  onStepTime?: (deltaMinutes: number) => void;
  onCloseMobile?: () => void;
  timePlace?: React.ReactNode;
  transitTime?: React.ReactNode;
  planetaryHourMethod?: string;
  onKinDisplayChange?: (patch: Record<string, any>) => void;
  magneticOffset?: QizhengMagneticResult | null;
  birthGods?: Record<string, string[]>;
  transitGods?: Record<string, string[]>;
}

function GodFilterGroup({ label, defaults, branches, hidden = [], tone, onChange }: {
  label: string;
  defaults: string[];
  branches?: Record<string, string[]>;
  hidden?: string[];
  tone: 'gold' | 'cyan';
  onChange: (hidden: string[]) => void;
}) {
  const actual = [...new Set(Object.values(branches ?? {}).flat())];
  const names = actual.length
    ? [...defaults.filter(name => actual.includes(name)), ...actual.filter(name => !defaults.includes(name))]
    : defaults;
  const otherHidden = hidden.filter(name => !names.includes(name));
  const visibleCount = names.filter(name => !hidden.includes(name)).length;
  return <div role="group" aria-label={label} className="grid gap-2">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <strong className="text-[13px] text-xy-text">{label}</strong>
      <span className="tabular-nums text-xs text-xy-text-muted" aria-live="polite">{visibleCount} / {names.length}</span>
      <div className="ml-auto flex flex-wrap gap-1">
        <ShadcnButton type="button" size="xs" variant="ghost" onClick={() => onChange(otherHidden)}>全选</ShadcnButton>
        <ShadcnButton type="button" size="xs" variant="ghost" onClick={() => onChange([...otherHidden, ...names])}>清空</ShadcnButton>
        <ShadcnButton type="button" size="xs" variant="ghost" onClick={() => onChange([...otherHidden, ...names.filter(name => !defaults.includes(name))])}>恢复默认</ShadcnButton>
      </div>
    </div>
    <div className="grid grid-cols-[repeat(auto-fill,minmax(70px,1fr))] gap-x-1 gap-y-0.5">
      {names.map(name => <XQCheckbox key={name} label={name} tone={tone} checked={!hidden.includes(name)}
        className="max-md:min-h-(--xy-touch)"
        onChange={checked => onChange(checked ? hidden.filter(god => god !== name) : [...hidden, name])} />)}
    </div>
  </div>;
}

const QUICK_TIME_STEPS = [
  [-4, '-4分', '后退4分钟（太阳躔度移动1度）'],
  [4, '+4分', '前进4分钟（太阳躔度移动1度）'],
  [-15, '-1刻', '后退一刻钟'],
  [15, '+1刻', '前进一刻钟'],
  [-60, '-1时', '后退一小时'],
  [60, '+1时', '前进一小时'],
  [-1440, '-1天', '后退一天'],
  [1440, '+1天', '前进一天'],
] as const;

export const QiZhengSettingsSidebar: React.FC<QiZhengSettingsSidebarProps> = ({
  fields,
  display,
  onFieldsChange,
  onDisplayChange,
  onStepTime,
  onCloseMobile,
  timePlace,
  transitTime,
  planetaryHourMethod = 'sunrise',
  onKinDisplayChange,
  magneticOffset,
  birthGods,
  transitGods,
}) => {
  const [showGodFilterModal, setShowGodFilterModal] = useState(false);
  const chartProfileTitleId = useId();
  const chartMethodsTitleId = useId();
  const displayTitleId = useId();
  const fieldId = useId();
  const mode = Number(fields.doubingSu28 ?? 0);
  const legacy = fields.chartStyle === 'qizhengkin' || fields.chartStyle === 'vertical';
  const classic = fields.chartStyle === 'classic';
  const pick = fields.chartStyle === 'pick';
  const showHouseSystem = !legacy && !classic;
  const enabledAspects = display.aspects ?? MOIRA_DEFAULT_ASPECTS;
  const hiddenPlanets = display.hiddenPlanets ?? [];

  const togglePlanet = (label: string) => {
    const next = hiddenPlanets.includes(label) ? hiddenPlanets.filter((l) => l !== label) : [...hiddenPlanets, label];
    onDisplayChange({ hiddenPlanets: next });
  };

  const toggleAspect = (asp: string) => {
    const next = enabledAspects.includes(asp) ? enabledAspects.filter((a) => a !== asp) : [...enabledAspects, asp];
    onDisplayChange({ aspects: next });
  };

  const stepTime = (mins: number) => {
    if (!fields.date || !fields.time) return;
    if (onStepTime) {
      onStepTime(mins);
      return;
    }
    // Treat the entered birth time as a civil clock, independent of the host's DST.
    const steps: Record<number, [AstroCivilStep, number]> = {
      4: ['4m', 1], 15: ['5m', 3], 60: ['1h', 1], 1440: ['1d', 1],
    };
    const choice = steps[Math.abs(mins)];
    if (!choice) return;
    try {
      let next = { date: fields.date, time: fields.time };
      for (let i = 0; i < choice[1]; i += 1) {
        next = shiftAstroCivilTime(next.date, next.time, choice[0], mins < 0 ? -1 : 1);
      }
      onFieldsChange(next);
    } catch { /* Keep invalid inputs unchanged. */ }
  };

  return (
    <div className="horosa-guolao-input-stack">
      {onCloseMobile && <ShadcnButton variant="ghost" size="icon-sm" type="button" className="self-end"
        aria-label="关闭七政设置" onClick={onCloseMobile}>✕</ShadcnButton>}

      <Card as="section" variant="default" size="sm" aria-labelledby={chartProfileTitleId} className="xy-workbench-section shrink-0 gap-0 border-xy-border bg-transparent py-0">
        <CardHeader className="border-b-1 border-xy-border px-2.5 py-2 md:px-2 md:py-1.5">
          <h3 id={chartProfileTitleId} className="m-0 text-[13px] leading-snug font-semibold text-xy-text">星盘与档案</h3>
        </CardHeader>
        <CardContent className="@container/qizheng-profile min-w-0 px-2.5 py-2.5 md:px-2 md:py-2">
          <div className="grid min-w-0 gap-2 [--xy-settings-inset:var(--xy-space-1)]
            @min-[11rem]/qizheng-profile:grid-cols-[minmax(0,1fr)_minmax(4rem,30%)]
            @min-[15rem]/qizheng-profile:[--xy-settings-inset:var(--xy-space-2)]">
            <XQSelect label="星盘样式" value={legacy ? 'qizhengkin' : fields.chartStyle || 'moira'}
              onChange={value => onFieldsChange({ chartStyle: value })} options={QIZHENG_CHART_STYLES} />
            <XQSelect label="性别"
              value={fields.gender === -1 || fields.gender === 'unknown' ? -1 : fields.gender === 0 || fields.gender === 'female' ? 0 : 1}
              onChange={value => onFieldsChange({ gender: Number(value) })}
              options={[{ value: -1, label: '未知' }, { value: 0, label: '女' }, { value: 1, label: '男' }]} />
            {classic && <div className="col-span-full">
              <XQSelect label="盘式" value={fields.classicShape || 'square'}
                onChange={value => onFieldsChange({ classicShape: value })}
                options={[{ value: 'circle', label: '圆形盘' }, { value: 'square', label: '方形盘' }]} />
            </div>}
          </div>
        </CardContent>
      </Card>

      {/* 1. 时间与地点 */}
      {timePlace || <XQSideSection title="时间与地点" collapsible={false}>
        <div className="grid min-w-0 gap-(--xy-space-2)">
          <FieldRow label="公历日期" htmlFor={`${fieldId}-date`} density="compact">
            <ShadcnInput id={`${fieldId}-date`}
              type="date"
              value={fields.date ?? ''}
              onChange={(e) => onFieldsChange({ date: e.target.value })}
            />
          </FieldRow>
          <FieldRow label="出生时间" htmlFor={`${fieldId}-time`} density="compact">
            <ShadcnInput id={`${fieldId}-time`}
              type="time"
              step="1"
              value={fields.time ?? ''}
              onChange={(e) => onFieldsChange({ time: e.target.value })}
            />
          </FieldRow>

          {/* 快捷微调步进按钮 */}
          <div role="group" aria-label="快捷时间步进" className="grid grid-cols-4 gap-(--xy-space-1)">
            {QUICK_TIME_STEPS.map(([minutes, label, title]) => (
              <ShadcnButton key={minutes} variant="outline" size="field" type="button" title={title} onClick={() => stepTime(minutes)}>
                {label}
              </ShadcnButton>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-(--xy-space-2)">
            <FieldRow label="经度 (°E)" htmlFor={`${fieldId}-longitude`} density="compact">
              <ShadcnInput id={`${fieldId}-longitude`}
                type="number"
                step="0.01"
                value={fields.longitude ?? ''}
                onChange={(e) => onFieldsChange({ longitude: e.target.value === '' ? '' : Number(e.target.value) })}
              />
            </FieldRow>
            <FieldRow label="纬度 (°N)" htmlFor={`${fieldId}-latitude`} density="compact">
              <ShadcnInput id={`${fieldId}-latitude`}
                type="number"
                step="0.01"
                value={fields.latitude ?? ''}
                onChange={(e) => onFieldsChange({ latitude: e.target.value === '' ? '' : Number(e.target.value) })}
              />
            </FieldRow>
          </div>
        </div>
      </XQSideSection>}

      {transitTime}

      {legacy ? <section className="horosa-side-section">
        <div className="horosa-side-section-header"><span>坚七政参数</span></div>
        <div className="horosa-side-section-body">
          <QiZhengKinSettings values={{...fields, ...display}} birthDate={fields.date || ''} zone={fields.zone}
            onChange={patch => Object.keys(patch).some(key => key.startsWith('show')) ? onKinDisplayChange?.(patch) : onFieldsChange(patch)} />
        </div>
      </section> : <>
      <Card as="section" variant="default" size="sm" aria-labelledby={chartMethodsTitleId} className="xy-workbench-section shrink-0 gap-0 border-xy-border bg-transparent py-0">
        <CardHeader className="border-b-1 border-xy-border px-2.5 py-2 md:px-2 md:py-1.5">
          <h3 id={chartMethodsTitleId} className="m-0 text-[13px] leading-snug font-semibold text-xy-text">起盘与方法</h3>
        </CardHeader>
        <CardContent className="@container/qizheng-methods min-w-0 p-2.5 md:p-2">
          <div className="qizheng-method-fields">
            {/* 宿度制 */}
            <XQSelect
              label="宿度制"
              value={fields.doubingSu28 ?? 0}
              onChange={(val) => onFieldsChange({ doubingSu28: Number(val) })}
              groups={SU28_MODE_GROUPS}
            />

            {mode !== 4 && <XQSelect
              label="上升取法"
              value={display.ascRaMode ?? 'improved'}
              onChange={value => onDisplayChange({ ascRaMode: value })}
              options={ASC_RA_OPTIONS}
            />}

            {mode === 6 && <>
              <XQSelect label="推变法" value={fields.guolaoTuibianMethod || 'jiyuan'}
                onChange={value => onFieldsChange({ guolaoTuibianMethod: value })} options={TUIBIAN_METHOD_OPTIONS} />
              <XQSelect label="古宿岁差" value={Number(fields.guolaoGufaPrecess ?? 0)}
                onChange={value => onFieldsChange({ guolaoGufaPrecess: value })} options={GUFA_PRECESS_OPTIONS} />
            </>}
            {(mode === 7 || mode === 8) && <XQSelect label="回归锚点"
              value={fields.guolaoEqTropicalAnchor || 'dongzhi'}
              onChange={value => onFieldsChange({ guolaoEqTropicalAnchor: value })} options={EQ_TROPICAL_ANCHOR_OPTIONS} />}

            {/* 命度法 */}
            <XQSelect
              label="命度法"
              value={fields.guolaoLifeMode || 'asc'}
              onChange={(val) => onFieldsChange({ guolaoLifeMode: String(val) })}
              options={[
                ...LIFE_MODE_OPTIONS,
                ...LIFE_CUSTOM_ZHI_OPTIONS,
              ]}
            />

            {/* 罗计 */}
            <XQSelect
              label="罗计"
              value={fields.guolaoNodeMode || 'north_ketu'}
              onChange={(val) => onFieldsChange({ guolaoNodeMode: String(val) })}
              options={[
                { value: 'north_rahu', label: '北罗南计' },
                { value: 'north_ketu', label: '北计南罗' },
              ]}
            />

            {mode === 4 && <XQSelect
              label="恒星岁差"
              value={fields.guolaoAyanamsa ?? ''}
              onChange={(value) => onFieldsChange({ guolaoAyanamsa: String(value) })}
              searchable
              options={[{ value: '', label: '郑式(默认)' }, ...INDIA_AYANAMSA_OPTIONS]}
            />}

            {/* 罗计取法 */}
            <XQSelect
              label="罗计取法"
              value={fields.guolaoNodeType || 'mean'}
              onChange={(val) => onFieldsChange({ guolaoNodeType: String(val) })}
              options={NODE_TYPE_OPTIONS}
            />

            {/* 月孛取法 */}
            <XQSelect
              label="月孛取法"
              value={fields.guolaoLilithType || 'mean'}
              onChange={(val) => onFieldsChange({ guolaoLilithType: String(val) })}
              options={LILITH_TYPE_OPTIONS}
            />

            {/* 命主取法 */}
            <XQSelect
              label="命主取法"
              value={fields.lifeMasterMode || 'gong'}
              onChange={(val) => onFieldsChange({ lifeMasterMode: String(val) })}
              options={LIFE_MASTER_MODE_OPTIONS}
            />

            {/* 报时星 */}
            <XQSelect
              label="报时星"
              value={fields.guolaoTrueSolarTime || 'true'}
              disabled={planetaryHourMethod === 'sunrise'}
              title={planetaryHourMethod === 'sunrise' ? '日出起算的等长时下，三种太阳时的结果相同。' : undefined}
              onChange={(val) => onFieldsChange({ guolaoTrueSolarTime: String(val) })}
              options={TRUE_SOLAR_TIME_OPTIONS}
            />

            {/* 身宫法 */}
            <XQSelect
              label="身宫法"
              value={fields.guolaoBodyMode || 'taiyin'}
              onChange={(val) => onFieldsChange({ guolaoBodyMode: String(val) })}
              options={[
                ...BODY_MODE_OPTIONS,
                ...BODY_CUSTOM_ZHI_OPTIONS,
              ]}
            />

            {/* 行运法 */}
            <XQSelect
              label="行运法"
              value={fields.minorLimitType || ''}
              onChange={(val) => onFieldsChange({ minorLimitType: String(val) })}
              options={[
                { value: '', label: '古度限度法(默认)', shortLabel: '古度限度法' },
                ...MINOR_LIMIT_TYPE_OPTIONS,
              ]}
            />

            {/* 童限基数 */}
            {fields.minorLimitType === 'tong' && (
              <XQSelect
                label="童限基数"
                value={fields.tongxianBase || 'tong10'}
                onChange={(val) => onFieldsChange({ tongxianBase: String(val) })}
                options={TONGXIAN_BASE_OPTIONS}
              />
            )}

            {/* 定童限 */}
            <XQSelect
              label="定童限"
              value={fields.limitChildBase ?? 9}
              onChange={(val) => onFieldsChange({ limitChildBase: Number(val) })}
              options={[
                { value: 9, label: '九年起(默认)' },
                { value: 10, label: '十年起' },
              ]}
            />

            {/* 流派预设 */}
            <XQSelect
              label="流派预设"
              value={matchingGuolaoSchoolPreset(fields)}
              onChange={(val) => {
                const preset = GUOLAO_SCHOOL_PRESETS[val];
                if (preset) onFieldsChange(preset);
              }}
              options={SCHOOL_PRESET_OPTIONS}
            />

            {/* 大限年界 */}
            <XQSelect
              label="大限年界"
              value={fields.limitYearBoundary || 'gregorian'}
              onChange={(val) => onFieldsChange({ limitYearBoundary: String(val) })}
              options={[
                { value: 'gregorian', label: '公历元旦(Moira默认)', shortLabel: '公历元旦' },
                { value: 'lichun', label: '立春起' },
                { value: 'dongzhi', label: '冬至起' },
              ]}
            />

            {/* 分宫制 */}
            {showHouseSystem && <XQSelect
              label="分宫制"
              value={fields.hsys || 'P'}
              onChange={(val) => onFieldsChange({ hsys: String(val) })}
              options={HSYS_OPTIONS.map(([value, label]) => ({ value, label, shortLabel: label.split(' (')[0] }))}
            />}
          </div>
        </CardContent>
      </Card>
      {pick && <section className="horosa-side-section">
        <div className="horosa-side-section-header"><span>天星择日</span></div>
        <div className="horosa-side-section-body horosa-guolao-select-grid">
            <XQSelect label="动盘选择" className="full-span" value={fields.dynMode || 'horizon'}
              onChange={value => onFieldsChange({ dynMode: value })}
              options={[{ value: 'horizon', label: '地平动盘' }, { value: 'quick', label: '黄道动盘' }]} />
            <XQSelect label="度数显示" value={fields.degreeDisplay || 'mountain'} onChange={value => onFieldsChange({ degreeDisplay: value })}
              options={[{ value: 'mountain', label: '二十四山' }, { value: 'zodiac', label: '十二宫' }]} />
            <XQSelect label="子正" value={fields.ziZheng || 'true'} onChange={value => onFieldsChange({ ziZheng: value })}
              options={[{ value: 'true', label: '正北' }, { value: 'magnetic', label: '磁北' }]} />
            <XQSelect label="二十四山盘" value={fields.plate || 'di'} onChange={value => onFieldsChange({ plate: value })}
              options={[{ value: 'tian', label: '天盘' }, { value: 'di', label: '地盘' }, { value: 'ren', label: '人盘' }]} />
            <XQSelect label="山五行" value={fields.wuxing || 'main'} onChange={value => onFieldsChange({ wuxing: value })}
              options={[{ value: 'main', label: '正体五行' }, { value: 'combo', label: '化合五行' }]} />
            <XQSelect label="择日立命" className="full-span" value={fields.eleLifeMode || 'sunrise'}
              onChange={value => onFieldsChange({ eleLifeMode: value })}
              options={[
                { value: 'sunrise', label: '日出' }, { value: 'noon', label: '日中' },
                { value: 'sunset', label: '日落' }, { value: 'custom', label: '自定' },
              ]} />
            {fields.eleLifeMode === 'custom' && <FieldRow className="full-span" label="立命时刻" htmlFor={`${fieldId}-life-time`} density="compact">
              <ShadcnInput id={`${fieldId}-life-time`} type="time" step={1} value={fields.eleLifeCustomTime || '12:00:00'}
                onChange={event => onFieldsChange({ eleLifeCustomTime: event.target.value })} />
            </FieldRow>}
            <FieldRow className="full-span" label="坐山度数 °" htmlFor={`${fieldId}-mountain-angle`} density="compact">
              <ShadcnInput key={fields.zuoShanDeg} id={`${fieldId}-mountain-angle`} type="number" min={0} max={359.99} step={0.01} defaultValue={fields.zuoShanDeg ?? 0}
                onBlur={event => {
                  if (event.currentTarget.value && event.currentTarget.validity.valid) onFieldsChange({ zuoShanDeg: event.currentTarget.valueAsNumber });
                  else event.currentTarget.value = String(fields.zuoShanDeg ?? 0);
                }} />
            </FieldRow>
            <div className="full-span grid gap-2">
              <XQSwitch size="sm" label="子正在下" checked={fields.alignNorth !== false} onChange={value => onFieldsChange({ alignNorth: value })} />
              <XQSwitch size="sm" label="自动磁偏" checked={fields.adjNorth !== false} onChange={value => onFieldsChange({ adjNorth: value })} />
            </div>
            {fields.adjNorth !== false ? <p className="full-span m-0 text-xs text-xy-text-secondary">
              {magneticOffset ? `磁偏角 ${magneticOffset.declination.toFixed(2)}° · WMM ${magneticOffset.modelEpoch}${magneticOffset.outOfRange ? ` · 按 ${magneticOffset.clampedYear} 年估算` : ''}${magneticOffset.extrapolated ? ' · 模型外推' : ''}` : '磁偏角未取数'}
            </p> : <FieldRow className="full-span" label="磁偏角 °（东正西负）" htmlFor={`${fieldId}-magnetic-offset`} density="compact">
              <ShadcnInput key={fields.magShiftManual} id={`${fieldId}-magnetic-offset`} type="text" defaultValue={fields.magShiftManual ?? 0} placeholder="−4.5 或 5W30′00"
                onBlur={event => {
                  const offset = parseQizhengMagneticOffset(event.currentTarget.value);
                  event.currentTarget.value = String(offset ?? fields.magShiftManual ?? 0);
                  if (offset !== null && offset !== Number(fields.magShiftManual ?? 0)) onFieldsChange({ magShiftManual: offset });
                }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
            </FieldRow>}
        </div>
      </section>}
      </>}

      {!legacy && <Card as="section" variant="default" size="sm" aria-labelledby={displayTitleId} className="xy-workbench-section shrink-0 gap-0 border-xy-border bg-transparent py-0">
        <CardHeader className="border-b-1 border-xy-border px-2.5 py-2 md:px-2 md:py-1.5">
          <h3 id={displayTitleId} className="m-0 text-[13px] leading-snug font-semibold text-xy-text">盘面显示</h3>
        </CardHeader>
        <CardContent className="@container/qizheng-display grid min-w-0 gap-2.5 px-2.5 py-2.5 md:gap-2 md:px-2 md:py-2">
          {!pick && !classic && <div role="group" aria-label="相位类型" className="grid gap-1.5">
            <XQSwitch size="sm" className="qizheng-display-switch" label="显示相位"
              checked={display.showAspects !== false} onChange={value => onDisplayChange({ showAspects: value })} />
            <div className="flex items-center justify-between gap-2 text-xs text-xy-text-secondary">
              <span className="font-medium">相位类型</span>
              <span className="tabular-nums" title="已选相位">
                {GUOLAO_ALL_ASPECTS.filter(asp => enabledAspects.includes(asp)).length} / {GUOLAO_ALL_ASPECTS.length}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 @min-[320px]/qizheng-display:grid-cols-7 @min-[320px]/qizheng-display:gap-x-[2px]">
              {GUOLAO_ALL_ASPECTS.map(asp => (
                <ShadcnButton key={asp} type="button" variant="outline" size="field" className="qizheng-display-choice relative px-0"
                  aria-pressed={enabledAspects.includes(asp)} onClick={() => toggleAspect(asp)}>
                  {asp}
                </ShadcnButton>
              ))}
            </div>
          </div>}

          <div role="group" aria-label="星曜显隐" className="grid gap-1.5 border-t border-xy-border pt-2 first:border-t-0 first:pt-0">
            <div className="flex items-center justify-between gap-2 text-xs text-xy-text-secondary">
              <span className="font-medium">星曜显隐</span>
              <span className="tabular-nums" title="已启用星曜">
                {MOIRA_PLANET_DEFS.filter(def => !hiddenPlanets.includes(def.label)).length} / {MOIRA_PLANET_DEFS.length}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1 @min-[284px]/qizheng-display:grid-cols-6">
              {MOIRA_PLANET_DEFS.map(def => {
                const hidden = hiddenPlanets.includes(def.label);
                return <ShadcnButton key={def.id} type="button" variant="outline" size="field" className="qizheng-display-choice relative px-0"
                  aria-label={`${def.label} · ${def.fullName}`} aria-pressed={!hidden}
                  title={hidden ? `显示${def.fullName}` : `隐藏${def.fullName}`} onClick={() => togglePlanet(def.label)}>
                  {def.label}
                </ShadcnButton>;
              })}
            </div>
          </div>

          {!classic && <>
            <div role="group" aria-label="标注与环层" className="grid gap-1.5 border-t border-xy-border pt-2">
              <span className="text-xs font-medium text-xy-text-secondary">标注与环层</span>
              <div className="grid gap-1 @min-[18rem]/qizheng-display:grid-cols-2">
                <XQSwitch size="sm" className="qizheng-display-switch" label="庙旺标注" disabled={pick}
                  checked={display.dignity !== false} onChange={value => onDisplayChange({ dignity: value })} />
                {!pick && <>
                  <XQSwitch size="sm" className="qizheng-display-switch" label="年岁限度环"
                    checked={display.ageRing !== false} onChange={value => onDisplayChange({ ageRing: value })} />
                  <XQSwitch size="sm" className="qizheng-display-switch" label="流年神煞环"
                    checked={display.transitRing !== false} onChange={value => onDisplayChange({ transitRing: value })} />
                </>}
                <XQSwitch size="sm" className="qizheng-display-switch" label="西占宫位格"
                  checked={display.westernHouseGrid !== false} onChange={value => onDisplayChange({ westernHouseGrid: value })} />
              </div>
            </div>
            <ShadcnButton type="button" variant="outline" size="field" aria-haspopup="dialog"
              className="w-full justify-start gap-1.5"
              onClick={() => setShowGodFilterModal(true)}>
              <Icon name="filter" className="size-3.5 text-xy-text-muted" />
              <span className="flex-1 text-left">神煞与容许度筛选</span>
              <Icon name="chevron" className="size-3 text-xy-text-muted" />
            </ShadcnButton>
            <QiZhengReference />
          </>}
        </CardContent>
      </Card>}

      {/* 神煞与容许度筛选弹窗 */}
      {showGodFilterModal && (
        <TechniqueGlassDialog label="盘面显示与神煞筛选" className="qizheng-modal-content" backdropClassName="qizheng-modal-backdrop" onClose={() => setShowGodFilterModal(false)}>
            <div className="qizheng-modal-header">
              <h3>盘面显示与神煞筛选</h3>
              <ShadcnButton unstyled type="button" aria-label="关闭神煞筛选" onClick={() => setShowGodFilterModal(false)}>✕</ShadcnButton>
            </div>
            <div className="qizheng-modal-body grid gap-4">
              <div role="group" aria-label="相位容许度" style={{ marginBottom: 14 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 6 }}>相位容许度（度，清空恢复默认）</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
                  {MOIRA_ASPECT_DEFS.map((aspect) => (
                    <label key={aspect.key} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>{aspect.key}</span>
                      <ShadcnInput unstyled type="number" aria-label={`${aspect.key}相位容许度`} min="0" max="30" step="0.5"
                        value={display.aspectOrbs?.[aspect.key] ?? aspect.orb}
                        onChange={(event) => {
                          const next = { ...(display.aspectOrbs || {}) };
                          const value = event.currentTarget.value;
                          if (value === '') delete next[aspect.key];
                          else if (Number.isFinite(Number(value))) next[aspect.key] = Math.max(0, Math.min(30, Number(value)));
                          onDisplayChange({ aspectOrbs: next });
                        }} />
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid gap-2 border-t border-xy-border pt-3">
                <strong className="text-[13px] text-xy-text">年曜十神称谓</strong>
                <RadioGroup aria-label="年曜十神称谓" value={display.tenGodSeq === 'alt' ? 'alt' : 'org'}
                  onValueChange={value => onDisplayChange({ tenGodSeq: value })} className="grid-cols-2">
                  <RadioGroupItem variant="segment" value="org" nativeButton render={<button type="button" />}
                    title={TEN_GOD_ORG.join('、')} className="min-h-8 rounded-md border border-xy-border px-2 text-xs max-md:min-h-(--xy-touch) data-checked:border-xy-accent data-checked:bg-xy-accent-soft">原十神序</RadioGroupItem>
                  <RadioGroupItem variant="segment" value="alt" nativeButton render={<button type="button" />}
                    title={TEN_GOD_ALT.join('、')} className="min-h-8 rounded-md border border-xy-border px-2 text-xs max-md:min-h-(--xy-touch) data-checked:border-xy-accent data-checked:bg-xy-accent-soft">子平称谓</RadioGroupItem>
                </RadioGroup>
              </div>
              <GodFilterGroup label="本命神煞" defaults={MOIRA_BIRTH_GOD_ORDER} branches={birthGods} hidden={display.hiddenGodsBirth}
                tone="gold" onChange={hidden => onDisplayChange({ hiddenGodsBirth: hidden })} />
              <GodFilterGroup label="流年神煞" defaults={MOIRA_TRANSIT_GOD_ORDER} branches={transitGods} hidden={display.hiddenGodsTransit}
                tone="cyan" onChange={hidden => onDisplayChange({ hiddenGodsTransit: hidden })} />
            </div>
            <div className="qizheng-modal-footer">
              <ShadcnButton unstyled
                type="button"
                className="qizheng-action-btn"
                onClick={() => onDisplayChange({ hiddenGodsBirth: [], hiddenGodsTransit: [] })}
              >
                恢复全选
              </ShadcnButton>
              <ShadcnButton unstyled
                type="button"
                className="qizheng-action-btn active"
                onClick={() => setShowGodFilterModal(false)}
              >
                完成
              </ShadcnButton>
            </div>
        </TechniqueGlassDialog>
      )}
    </div>
  );
};
