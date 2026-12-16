import { FieldRow } from "@/components/shared/FieldLayout";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Clock3, MapPin } from "lucide-react";
import { useState } from 'react';
import type { Chart } from '../types';
import { newLocalId } from '../archive/types';
import { CityPickerModal } from '../components/CityPickerModal';
import { chartZoneCurrentCivil } from '../renderers/astro/astroOriginalRadixParams';
import { parseCoordinateDegrees } from '../components/time/TimePlaceControls';
import { buildQuickMountSource, newQuickMountDraft, type QuickMountDraft, type QuickMountMode } from './quickMount';

export function AiQuickMountForm({ mode, source, preserveSourceTime = false, disabled, onApply, onCancel, onDirtyChange }: {
  mode: QuickMountMode; source: Chart | null; preserveSourceTime?: boolean; disabled: boolean; onApply: (chart: Chart) => void; onCancel: () => void; onDirtyChange?: (dirty: boolean) => void;
}) {
  const [draft, setDraft] = useState<QuickMountDraft>(() => {
    const fresh = newQuickMountDraft(source);
    const params = source?.params;
    if (!preserveSourceTime || !params) return fresh;
    return { ...fresh, date: params.date || fresh.date, time: params.time || fresh.time,
      name: source?.name === '即时起课' || source?.name === '即时命盘' ? '' : source?.name || '' };
  });
  const [error, setError] = useState('');
  const [picker, setPicker] = useState(false);
  const title = mode === 'natal' ? '命盘时间' : '起课时间';
  const subtitle = mode === 'natal' ? '即时起命盘' : '即时起式盘';
  const change = (patch: Partial<QuickMountDraft>) => { setDraft(previous => ({ ...previous, ...patch })); setError(''); onDirtyChange?.(true); };
  const submit = () => {
    try { const chart = buildQuickMountSource(mode, draft, newLocalId()); onApply(chart); onDirtyChange?.(false); }
    catch (failure) { setError(failure instanceof Error ? failure.message : '时间资料无效'); }
  };
  const formatCoord = (v: string | number | undefined, fallback: string) => {
    if (v === undefined || v === '') return fallback;
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n.toFixed(2) : String(v);
  };
  return <section className="ai-quick-mount" aria-label={title}>
    <div className="ai-quick-mount-head">
      <strong className="ai-quick-mount-title">{title} · {subtitle}</strong>
      <ShadcnButton type="button" variant="outline" size="xs" disabled={disabled} onClick={() => {
        try { change(chartZoneCurrentCivil(new Date(), draft.zone)); } catch { setError('时区无效，无法取得此刻。'); }
      }}>
        <Clock3 size={12} aria-hidden="true" />
        <span>此刻</span>
      </ShadcnButton>
    </div>
    <div className="ai-workspace-field-row ai-quick-mount-grid-3">
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>日期</>}><ShadcnInput className="ai-workspace-input" aria-label="日期" value={draft.date} onChange={event => change({ date: event.target.value })} placeholder="YYYY-MM-DD" /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>时间</>}><ShadcnInput className="ai-workspace-input" aria-label="时间" value={draft.time} onChange={event => change({ time: event.target.value })} placeholder="HH:mm:ss" /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>时区</>}><ShadcnInput className="ai-workspace-input" aria-label="时区" value={draft.zone} onChange={event => change({ zone: event.target.value })} placeholder="+08:00" /></FieldRow>
    </div>
    <div className="ai-quick-mount-place-row">
      <ShadcnButton type="button" variant="outline" size="xs" disabled={disabled} onClick={() => setPicker(true)}>
        <MapPin size={12} aria-hidden="true" />
        <span>选择地点</span>
      </ShadcnButton>
      <span className="ai-quick-mount-place-summary">
        {draft.cityName ? `${draft.cityName} · ` : ''}{formatCoord(draft.longitude, '未填经度')} · {formatCoord(draft.latitude, '未填纬度')} · UTC{draft.zone}
      </span>
    </div>
    <div className="ai-workspace-field-row">
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>经度</>}><ShadcnInput className="ai-workspace-input" aria-label="经度" value={draft.longitude} onChange={event => change({ longitude: event.target.value, cityName: '' })} placeholder="116e24" /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>纬度</>}><ShadcnInput className="ai-workspace-input" aria-label="纬度" value={draft.latitude} onChange={event => change({ latitude: event.target.value, cityName: '' })} placeholder="39n54" /></FieldRow>
    </div>
    <div className="ai-workspace-field-row">
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={mode === 'natal' ? '姓名' : '事由'}><ShadcnInput className="ai-workspace-input" aria-label={mode === 'natal' ? '姓名' : '事由'} value={draft.name} onChange={event => change({ name: event.target.value })} placeholder="可留空" maxLength={80} /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>性别</>}><ShadcnNativeSelect className="ai-workspace-input" aria-label="性别" value={draft.gender} onChange={event => change({ gender: event.target.value as 'male' | 'female' })}><option value="male">男</option><option value="female">女</option></ShadcnNativeSelect></FieldRow>
    </div>
    <div className="ai-workspace-inline-form ai-quick-mount-actions">
      <ShadcnButton type="button" variant="default" size="sm" disabled={disabled} onClick={submit}>挂载此时间</ShadcnButton>
      <ShadcnButton type="button" variant="ghost" size="sm" onClick={onCancel}>取消</ShadcnButton>
    </div>
    <p className="ai-workspace-field-hint">{mode === 'natal' ? '即时起命盘支持八字 / 紫微 / 星盘 / 各推运；确认无误后可一键保存为本机档案复用。' : '临时起课可直接计算六壬、金口诀、奇门、太乙、三式合一、六爻、神易数、太玄、荆诀、五兆、皇极经世、小六壬、小成图、飞宫、卜卦、择日、黄历和通书；其他技法未取得结果时会如实提示。'}</p>
    {error && <p role="alert">{error}</p>}
    <CityPickerModal staged isOpen={picker} resetOnReopen applySelectedZone timeZoneDate={draft.date}
      initialCityName={draft.cityName || '北京'} initialLatitude={parseCoordinateDegrees(draft.latitude, 'latitude')}
      initialLongitude={parseCoordinateDegrees(draft.longitude, 'longitude')} initialZone={draft.zone || undefined}
      onCancel={() => setPicker(false)} onConfirm={location => { setPicker(false); change({ latitude: location.latitude, longitude: location.longitude,
        zone: location.zone, cityName: location.fullName || location.city }); }} />
  </section>;
}
