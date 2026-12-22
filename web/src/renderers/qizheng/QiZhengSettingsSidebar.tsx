import { Button as ShadcnButton } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input as ShadcnInput } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { TabNavigation } from '@/components/ui/tab-navigation';
import { FieldRow } from '@/components/shared/FieldLayout';
import { ChevronRight, Compass, Sliders, Sparkles } from 'lucide-react';
import React, { useId, useRef, useState } from 'react';
import { AppModal, SwitchField, CheckboxField, FieldSelect, SidebarSection } from '../../components/shared';
import { shiftAstroCivilTime, type AstroCivilStep } from '../shared/civilTime';
import { QiZhengKinSettings } from './QiZhengKinSettings';
import type { QizhengMagneticResult } from './qizhengMagneticDeclination';
import type { QiZhengRingDensity } from './qizhengPlainGuide';
import {
  MOIRA_ASPECT_DEFS,
  MOIRA_BIRTH_GOD_ORDER,
  MOIRA_DEFAULT_ASPECTS,
  MOIRA_TRANSIT_GOD_ORDER,
  QIZHENG_CHART_STYLES,
  TEN_GOD_ALT,
  TEN_GOD_ORG,
} from './qizhengConstants';
import type { QizhengDisplayConfig, QizhengParams, QizhengRecord } from './qizhengTypes';
import { QiZhengMethodSettingsCard } from './QiZhengMethodSettingsCard';
import { QiZhengDisplaySettingsCard } from './QiZhengDisplaySettingsCard';

export interface QiZhengSettingsSidebarProps {
  fields: QizhengParams & {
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
    [key: string]: unknown;
  };
  display: QizhengDisplayConfig;
  onFieldsChange: (patch: QizhengRecord) => void;
  onDisplayChange: (patch: QizhengRecord) => void;
  onStepTime?: (deltaMinutes: number) => void;
  onCloseMobile?: () => void;
  timePlace?: React.ReactNode;
  transitTime?: React.ReactNode;
  planetaryHourMethod?: string;
  onKinDisplayChange?: (patch: QizhengRecord) => void;
  magneticOffset?: QizhengMagneticResult | null;
  birthGods?: Record<string, string[]>;
  transitGods?: Record<string, string[]>;
  viewMode?: 'plain' | 'pro';
  ringDensity?: QiZhengRingDensity;
  onRingDensityChange?: (density: QiZhengRingDensity) => void;
  onSwitchToPro?: () => void;
  inDrawer?: boolean;
  isDrawerMode?: boolean;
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
    ? [...defaults.filter((name) => actual.includes(name)), ...actual.filter((name) => !defaults.includes(name))]
    : defaults;
  const otherHidden = hidden.filter((name) => !names.includes(name));
  const visibleCount = names.filter((name) => !hidden.includes(name)).length;
  return (
    <div role="group" aria-label={label} className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <strong className="text-[13px] text-xy-text">{label}</strong>
        <span className="tabular-nums text-xs text-xy-text-muted" aria-live="polite">{visibleCount} / {names.length}</span>
        <div className="ml-auto flex flex-wrap gap-1">
          <ShadcnButton type="button" size="xs" variant="ghost" onClick={() => onChange(otherHidden)}>全选</ShadcnButton>
          <ShadcnButton type="button" size="xs" variant="ghost" onClick={() => onChange([...otherHidden, ...names])}>清空</ShadcnButton>
          <ShadcnButton type="button" size="xs" variant="ghost" onClick={() => onChange([...otherHidden, ...names.filter((name) => !defaults.includes(name))])}>恢复默认</ShadcnButton>
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(70px,1fr))] gap-x-1 gap-y-0.5">
        {names.map((name) => (
          <CheckboxField key={name} label={name} tone={tone} checked={!hidden.includes(name)}
            className="max-md:min-h-(--xy-touch)"
            onChange={(checked) => onChange(checked ? hidden.filter((god) => god !== name) : [...hidden, name])} />
        ))}
      </div>
    </div>
  );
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
  viewMode = 'pro',
  ringDensity = 'full',
  onRingDensityChange,
  onSwitchToPro,
  inDrawer = false,
  isDrawerMode = false,
}) => {
  const drawerHosted = Boolean(inDrawer || isDrawerMode);
  const [showGodFilterModal, setShowGodFilterModal] = useState(false);
  const godFilterTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [plainExpandedPro, setPlainExpandedPro] = useState(false);
  const [activeSegment, setActiveSegment] = useState<'time' | 'method' | 'display' | 'all'>('time');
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
  const showProView = viewMode === 'pro' || legacy || pick || plainExpandedPro;
  const showTime = activeSegment === 'all' || activeSegment === 'time';
  const showMethod = activeSegment === 'all' || activeSegment === 'method';
  const showDisplay = activeSegment === 'all' || activeSegment === 'display';
  const genderValue = fields.gender === -1 || fields.gender === 'unknown' ? -1 : fields.gender === 0 || fields.gender === 'female' ? 0 : 1;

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
    const steps: Record<number, [AstroCivilStep, number]> = { 4: ['4m', 1], 15: ['5m', 3], 60: ['1h', 1], 1440: ['1d', 1] };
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

  const clarityPillsCard = onRingDensityChange ? (
    <section className="qizheng-set-card qizheng-set-clarity-card" aria-label="星盘清晰度">
      <div className="qizheng-set-card-static-head">
        <span className="qizheng-set-title-with-icon"><Sliders size={14} aria-hidden="true" />星盘环层清晰度</span>
        <small>一键调疏密</small>
      </div>
      <div className="qizheng-set-preset-pills" role="group" aria-label="星盘环层档位">
        {([['clean', '净盘', '核心十一曜+宿度'], ['standard', '标准', '增本命神煞环'], ['full', '全环', '完整双神煞9环']] as const).map(([key, title, desc]) => (
          <button key={key} type="button" className={`qizheng-set-preset-pill ${ringDensity === key ? 'is-active' : ''}`}
            aria-pressed={ringDensity === key} onClick={() => onRingDensityChange(key)}>
            <strong>{title}</strong><span>{desc}</span>
          </button>
        ))}
      </div>
    </section>
  ) : null;

  const timePlaceSection = timePlace || (
    <SidebarSection title="时间与地点" collapsible={false}>
      <div className="grid min-w-0 gap-(--xy-space-2)">
        <FieldRow label="公历日期" htmlFor={`${fieldId}-date`} density="compact">
          <ShadcnInput id={`${fieldId}-date`} type="date" value={fields.date ?? ''} onChange={(e) => onFieldsChange({ date: e.target.value })} />
        </FieldRow>
        <FieldRow label="出生时间" htmlFor={`${fieldId}-time`} density="compact">
          <ShadcnInput id={`${fieldId}-time`} type="time" step="1" value={fields.time ?? ''} onChange={(e) => onFieldsChange({ time: e.target.value })} />
        </FieldRow>
        <div role="group" aria-label="快捷时间步进" className="grid grid-cols-4 gap-(--xy-space-1)">
          {QUICK_TIME_STEPS.map(([minutes, label, title]) => (
            <ShadcnButton key={minutes} variant="outline" size="field" type="button" title={title} onClick={() => stepTime(minutes)}>{label}</ShadcnButton>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-(--xy-space-2)">
          <FieldRow label="经度 (°E)" htmlFor={`${fieldId}-longitude`} density="compact">
            <ShadcnInput id={`${fieldId}-longitude`} type="number" step="0.01" value={fields.longitude ?? ''}
              onChange={(e) => onFieldsChange({ longitude: e.target.value === '' ? '' : Number(e.target.value) })} />
          </FieldRow>
          <FieldRow label="纬度 (°N)" htmlFor={`${fieldId}-latitude`} density="compact">
            <ShadcnInput id={`${fieldId}-latitude`} type="number" step="0.01" value={fields.latitude ?? ''}
              onChange={(e) => onFieldsChange({ latitude: e.target.value === '' ? '' : Number(e.target.value) })} />
          </FieldRow>
        </div>
      </div>
    </SidebarSection>
  );

  return (
    <div
      className={`xuanyu-guolao-input-stack qizheng-settings-v2 ${showProView ? 'is-pro-settings' : 'is-plain-settings'}${drawerHosted ? ' is-in-drawer' : ''}`}
      data-testid="qizheng-settings-sidebar"
    >
      {!drawerHosted ? (
        <div className="qizheng-set-header">
          <div>
            <div className="qizheng-set-title">{showProView ? '七政设置' : '常用设置'}</div>
            <div className="qizheng-set-subtitle">{showProView ? '星盘样式、仪制算法与环层显隐' : '调整生辰时空与星盘清爽度'}</div>
          </div>
          {viewMode === 'plain' && plainExpandedPro && !legacy && !pick && (
            <button type="button" className="qizheng-set-back-plain-btn" onClick={() => setPlainExpandedPro(false)}>返回常用</button>
          )}
          {onCloseMobile && (
            <ShadcnButton variant="ghost" size="icon-sm" type="button" className="self-start" aria-label="关闭七政设置" onClick={onCloseMobile}>✕</ShadcnButton>
          )}
        </div>
      ) : viewMode === 'plain' && plainExpandedPro && !legacy && !pick ? (
        <div className="qizheng-set-drawer-backbar">
          <span className="qizheng-set-subtitle">已展开专业仪制与流派参数</span>
          <button type="button" className="qizheng-set-back-plain-btn" onClick={() => setPlainExpandedPro(false)}>返回常用</button>
        </div>
      ) : null}

      {showProView && !legacy && (
        <div className="qizheng-set-segbar">
          <TabNavigation<'time' | 'method' | 'display' | 'all'> variant="segmented" shape="rounded"
            aria-label="七政设置分区" value={activeSegment} onValueChange={setActiveSegment}
            items={[{ value: 'time', label: '时空' }, { value: 'method', label: '仪制' }, { value: 'display', label: '显示' }, { value: 'all', label: '全部' }]} />
        </div>
      )}

      {!showProView ? (
        <>
          <Card as="section" variant="default" size="sm" aria-labelledby={chartProfileTitleId} className="xy-workbench-section shrink-0 gap-0 border-xy-border bg-transparent py-0">
            <CardHeader className="border-b-1 border-xy-border px-2.5 py-2 md:px-2 md:py-1.5">
              <h3 id={chartProfileTitleId} className="m-0 text-[13px] leading-snug font-semibold text-xy-text">基础档案</h3>
            </CardHeader>
            <CardContent className="min-w-0 px-2.5 py-2.5 md:px-2 md:py-2">
              <FieldSelect label="性别" value={genderValue} onChange={(value) => onFieldsChange({ gender: Number(value) })}
                options={[{ value: -1, label: '未知' }, { value: 0, label: '女' }, { value: 1, label: '男' }]} />
            </CardContent>
          </Card>

          {timePlaceSection}
          {clarityPillsCard}

          <section className="qizheng-set-card qizheng-set-plain-switches" aria-label="常用显示开关">
            <div className="qizheng-set-plain-switch-grid">
              <SwitchField size="sm" className="qizheng-display-switch" label="显示相位"
                checked={display.showAspects === true} onChange={(value) => onDisplayChange({ showAspects: value })} />
              <SwitchField size="sm" className="qizheng-display-switch" label="庙旺标注"
                checked={display.dignity !== false} onChange={(value) => onDisplayChange({ dignity: value })} />
              <SwitchField size="sm" className="qizheng-display-switch" label="年岁限度环"
                checked={display.ageRing !== false} onChange={(value) => onDisplayChange({ ageRing: value })} />
            </div>
          </section>

          <section className="qizheng-set-pro-gateway">
            <div className="qizheng-set-pro-gateway-copy">
              <strong><Sparkles size={13} aria-hidden="true" />需要调整宿度制、命度法与专业盘式？</strong>
              <p>支持四大盘式（传统星盘 / 经典原盘 / 天星择日 / 坚七政）、14+ 项历算仪制、16 星曜显隐与神煞容许度精筛。</p>
            </div>
            <div className="qizheng-set-pro-gateway-actions">
              <button type="button" className="qizheng-set-gateway-btn is-primary" onClick={() => { setPlainExpandedPro(true); setActiveSegment('method'); }}>
                <Compass size={13} aria-hidden="true" /><span>展开专业仪制与流派参数</span><ChevronRight size={13} aria-hidden="true" />
              </button>
              {onSwitchToPro && (
                <button type="button" className="qizheng-set-gateway-btn" onClick={() => { onSwitchToPro(); setActiveSegment('method'); }}>
                  直接切入专业研盘
                </button>
              )}
            </div>
          </section>
        </>
      ) : (
        <>
          {showTime && (
            <>
              <Card as="section" variant="default" size="sm" aria-labelledby={chartProfileTitleId} className="xy-workbench-section shrink-0 gap-0 border-xy-border bg-transparent py-0">
                <CardHeader className="border-b-1 border-xy-border px-2.5 py-2 md:px-2 md:py-1.5">
                  <h3 id={chartProfileTitleId} className="m-0 text-[13px] leading-snug font-semibold text-xy-text">星盘与档案</h3>
                </CardHeader>
                <CardContent className="@container/qizheng-profile min-w-0 px-2.5 py-2.5 md:px-2 md:py-2">
                  <div className="grid min-w-0 gap-2 [--xy-settings-inset:var(--xy-space-1)] @min-[11rem]/qizheng-profile:grid-cols-[minmax(0,1fr)_minmax(4rem,30%)] @min-[15rem]/qizheng-profile:[--xy-settings-inset:var(--xy-space-2)]">
                    <FieldSelect label="星盘样式" value={legacy ? 'qizhengkin' : fields.chartStyle || 'moira'}
                      onChange={(value) => onFieldsChange({ chartStyle: value })} options={QIZHENG_CHART_STYLES} />
                    <FieldSelect label="性别" value={genderValue} onChange={(value) => onFieldsChange({ gender: Number(value) })}
                      options={[{ value: -1, label: '未知' }, { value: 0, label: '女' }, { value: 1, label: '男' }]} />
                    {classic && (
                      <div className="col-span-full">
                        <FieldSelect label="盘式" value={String(fields.classicShape || 'square')}
                          onChange={(value) => onFieldsChange({ classicShape: value })}
                          options={[{ value: 'circle', label: '圆形盘' }, { value: 'square', label: '方形盘' }]} />
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
              {timePlaceSection}
              {transitTime}
            </>
          )}

          {(showMethod || legacy) && (legacy ? (
            <Card as="section" variant="default" size="sm" className="xy-workbench-section shrink-0 gap-0 border-xy-border bg-transparent py-0">
              <CardHeader className="border-b-1 border-xy-border px-2.5 py-2 md:px-2 md:py-1.5">
                <h3 className="m-0 text-[13px] leading-snug font-semibold text-xy-text">坚七政参数</h3>
              </CardHeader>
              <CardContent className="min-w-0 p-2.5 md:p-2">
                <QiZhengKinSettings values={{ ...fields, ...display }} birthDate={fields.date || ''} zone={fields.zone}
                  onChange={(patch) => (Object.keys(patch).some((key) => key.startsWith('show')) ? onKinDisplayChange?.(patch) : onFieldsChange(patch))} />
              </CardContent>
            </Card>
          ) : (
            <QiZhengMethodSettingsCard
              fields={fields} display={display} mode={mode} pick={pick} showHouseSystem={showHouseSystem}
              planetaryHourMethod={planetaryHourMethod} magneticOffset={magneticOffset}
              chartMethodsTitleId={chartMethodsTitleId} fieldId={fieldId}
              onFieldsChange={onFieldsChange} onDisplayChange={onDisplayChange}
            />
          ))}

          {showDisplay && !legacy && (
            <>
              {!classic && !pick && clarityPillsCard}
              <QiZhengDisplaySettingsCard
                displayTitleId={displayTitleId} pick={pick} classic={classic} display={display}
                enabledAspects={enabledAspects} hiddenPlanets={hiddenPlanets}
                godFilterTriggerRef={godFilterTriggerRef}
                onDisplayChange={onDisplayChange} onToggleAspect={toggleAspect}
                onTogglePlanet={togglePlanet} onOpenGodFilter={() => setShowGodFilterModal(true)}
              />
            </>
          )}
        </>
      )}

      {/* 神煞与容许度筛选弹窗 */}
      <AppModal
        open={showGodFilterModal}
        title="盘面显示与神煞筛选"
        width="min(560px, 94vw)"
        className="qizheng-god-filter-dialog"
        finalFocus={() => godFilterTriggerRef.current}
        onClose={() => setShowGodFilterModal(false)}
        footer={
          <>
            <ShadcnButton type="button" variant="outline" size="sm" onClick={() => onDisplayChange({ hiddenGodsBirth: [], hiddenGodsTransit: [] })}>恢复全选</ShadcnButton>
            <ShadcnButton type="button" variant="default" size="sm" onClick={() => setShowGodFilterModal(false)}>完成</ShadcnButton>
          </>
        }
      >
        <div className="qizheng-modal-body grid gap-4">
          <div role="group" aria-label="相位容许度" className="xy-ios-section">
            <div className="xy-ios-group-header">
              <span>相位容许度</span>
              <span className="xy-ios-micro-badge">度 · 清空恢复默认</span>
            </div>
            <div className="qizheng-orb-grid">
              {MOIRA_ASPECT_DEFS.map((aspect) => (
                <label key={aspect.key} className="qizheng-orb-tile">
                  <span className="qizheng-orb-tile-name">{aspect.key}</span>
                  <span className="qizheng-orb-tile-control">
                    <ShadcnInput className="w-[68px] text-right tabular-nums" type="number" aria-label={`${aspect.key}相位容许度`} min="0" max="30" step="0.5"
                      value={display.aspectOrbs?.[aspect.key] ?? aspect.orb}
                      onChange={(event) => {
                        const next: Record<string, number | string> = { ...(display.aspectOrbs || {}) as Record<string, number | string> };
                        const value = event.currentTarget.value;
                        if (value === '') delete next[aspect.key];
                        else if (Number.isFinite(Number(value))) next[aspect.key] = Math.max(0, Math.min(30, Number(value)));
                        onDisplayChange({ aspectOrbs: next });
                      }} />
                    <span className="text-xs text-xy-text-muted" aria-hidden="true">°</span>
                  </span>
                </label>
              ))}
            </div>
          </div>
          <div className="xy-ios-section">
            <div className="xy-ios-group-header">
              <span>年曜十神称谓</span>
            </div>
            <div className="xy-ios-group p-2.5">
              <RadioGroup aria-label="年曜十神称谓" value={display.tenGodSeq === 'alt' ? 'alt' : 'org'}
                onValueChange={(value) => onDisplayChange({ tenGodSeq: value })} className="grid-cols-2">
                <RadioGroupItem variant="segment" value="org" nativeButton render={<button type="button" />}
                  title={TEN_GOD_ORG.join('、')} className="min-h-8 rounded-lg border border-xy-border px-2 text-xs max-md:min-h-(--xy-touch) data-checked:border-xy-accent data-checked:bg-xy-accent-soft">原十神序</RadioGroupItem>
                <RadioGroupItem variant="segment" value="alt" nativeButton render={<button type="button" />}
                  title={TEN_GOD_ALT.join('、')} className="min-h-8 rounded-lg border border-xy-border px-2 text-xs max-md:min-h-(--xy-touch) data-checked:border-xy-accent data-checked:bg-xy-accent-soft">子平称谓</RadioGroupItem>
              </RadioGroup>
            </div>
          </div>
          <GodFilterGroup label="本命神煞" defaults={MOIRA_BIRTH_GOD_ORDER} branches={birthGods} hidden={display.hiddenGodsBirth}
            tone="gold" onChange={(hidden) => onDisplayChange({ hiddenGodsBirth: hidden })} />
          <GodFilterGroup label="流年神煞" defaults={MOIRA_TRANSIT_GOD_ORDER} branches={transitGods} hidden={display.hiddenGodsTransit}
            tone="cyan" onChange={(hidden) => onDisplayChange({ hiddenGodsTransit: hidden })} />
        </div>
      </AppModal>
    </div>
  );
};
