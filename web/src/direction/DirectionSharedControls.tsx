import { Button as ShadcnButton } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input as ShadcnInput } from '@/components/ui/input';
import type { ReactNode } from 'react';
import { appendPlanetHouseInfoById, splitPlanetHouseInfoText } from '../ai/original/astro/planetHouseInfo';
import { CityPickerModal } from '../components/CityPickerModal';
import { FieldSelect } from '../components/shared/FieldSelect';
import { PlanetIcon } from '../components/shared/PlanetIcon';
import { bodyMeaning, meaningLabel, type AstroMeaningTip } from '../renderers/astro/AstroMeaningTooltip';
import { ORIGINAL_PROGRESSION_ASPECTS } from './astroProgressionAspectsOriginal';
import { coordinateParts, coordinateText } from './returnInputs';
import type { DirectionChartLike, UnknownRecord } from './directionTypes';
// @ts-expect-error reference JavaScript label maps
import { AstroMsg, AstroTxtMsg } from '../renderers/astroClassical/astroText';

type MeaningTrigger = {
  trigger: <T extends Element = SVGElement>(payload: AstroMeaningTip | null, label: string) => UnknownRecord;
};

export function DirectionPlanetBadge({ id, natal, showHouse, meaning }: {
  id: string; natal: DirectionChartLike; showHouse: boolean; meaning: MeaningTrigger;
}) {
  const name = meaningLabel(id), cn = AstroTxtMsg[id] || id, glyph = AstroMsg[id] || id;
  const { info } = splitPlanetHouseInfoText(appendPlanetHouseInfoById(cn, natal, id, showHouse));
  return <span className="balbillus-planet"><span className="balbillus-glyph" role="img" aria-label={name}
    {...meaning.trigger<HTMLSpanElement>(bodyMeaning(id), name)}><PlanetIcon planet={id} size="1.05em" fallback={<span aria-hidden="true">{glyph}</span>} /></span>
    <span>{cn}{info ? `(${info})` : ''}</span></span>;
}

export function ReturnCoordinateFields({
  prefix, latValue, lonValue, zone, pickerOpen, pickerLat, pickerLon,
  submitDisabled, actionsClassName, submitButton,
  onSetCoordinate, onCommitPicker, onOpenPicker, onCancelPicker, onConfirmLocation, onSubmit,
}: {
  prefix: string; latValue: string; lonValue: string; zone: string;
  pickerOpen: boolean; pickerLat: number; pickerLon: number;
  submitDisabled: boolean; actionsClassName?: string;
  submitButton?: 'unstyled' | 'small';
  onSetCoordinate: (lat: boolean, patch: Partial<{ direction: string; degree: number; minute: number }>) => void;
  onCommitPicker: () => void; onOpenPicker: () => void; onCancelPicker: () => void;
  onConfirmLocation: (latText: string, lonText: string, coords: { latitude: number; longitude: number }) => void;
  onSubmit: () => void;
}) {
  return <div className="return-coordinate-fields" onChangeCapture={() => { if (!pickerOpen) onCommitPicker(); }}>
    {([true, false] as const).map((lat) => {
      const name = lat ? '纬度' : '经度', p = coordinateParts(lat ? latValue : lonValue, lat);
      return <div className="return-coordinate-row" key={name}>
        <span>{name}</span><FieldSelect ariaLabel={`${prefix}${name}方向`} value={p.direction}
          onChange={(value) => { onCommitPicker(); onSetCoordinate(lat, { direction: value }); }}
          options={lat ? [{ value: 'n', label: '北纬' }, { value: 's', label: '南纬' }] : [{ value: 'e', label: '东经' }, { value: 'w', label: '西经' }]} />
        <ShadcnInput aria-label={`${prefix}${name}度数`} type="number" min={0} max={lat ? 90 : 180} value={p.degree}
          onChange={(e) => { if (e.target.value !== '' && Number.isFinite(e.target.valueAsNumber)) onSetCoordinate(lat, { degree: e.target.valueAsNumber }); }} /><span>度</span>
        <FieldSelect ariaLabel={`${prefix}${name}分数`} value={String(p.minute).padStart(2, '0')}
          onChange={(value) => { onCommitPicker(); onSetCoordinate(lat, { minute: Number(value) }); }}
          options={Array.from({ length: 60 }, (_, i) => { const v = String(i).padStart(2, '0'); return { value: v, label: v }; })} /><span>分</span>
      </div>;
    })}
    <div className={actionsClassName || 'return-location-actions'}>
      <ShadcnButton variant="outline" size="sm" type="button" aria-label={`${prefix}地点选择`} onClick={onOpenPicker}>经纬度选择</ShadcnButton>
      <ShadcnButton variant={submitButton === 'small' ? 'default' : 'outline'} size="sm" type="button"
        className={submitButton === 'small' ? undefined : 'action-pill-btn'}
        aria-label={`提交${prefix}设置`} disabled={submitDisabled} onClick={onSubmit}>按此地点重算</ShadcnButton>
    </div>
    <CityPickerModal staged isOpen={pickerOpen} initialCityName="当前坐标" initialLatitude={pickerLat} initialLongitude={pickerLon} initialZone={zone}
      onCancel={onCancelPicker} onConfirm={(location) => onConfirmLocation(
        coordinateText(location.latitude, true), coordinateText(location.longitude, false),
        { latitude: location.latitude, longitude: location.longitude },
      )} />
  </div>;
}

export function ProgressionAspectControls({
  prefix, legend, orb, onOrbChange, aspects, onAspectsChange, additionalAspects, onAdditionalChange,
}: {
  prefix: string; legend: string; orb: string; onOrbChange: (v: string) => void;
  aspects: number[]; onAspectsChange: (fn: (old: number[]) => number[]) => void;
  additionalAspects: string; onAdditionalChange: (v: string) => void;
}) {
  return <>
    <div className="pd-tool-group">
      <span className="pd-label">{prefix === '次限' ? '相位容许度' : '容许度'}</span>
      <ShadcnInput aria-label={`${prefix}相位容许度`} className="pd-number-input" type="number" min={0} max={10} step={0.5} value={orb} onChange={(e) => onOrbChange(e.target.value)} />
    </div>
    <fieldset aria-label={`${prefix}相位集合`} className="m-0 flex flex-wrap gap-2 rounded-sm border border-[var(--xy-border-strong,rgba(255,255,255,0.15))] px-2 py-1">
      <legend className="text-[11px] text-xy-text-secondary">{legend}</legend>
      {ORIGINAL_PROGRESSION_ASPECTS.map((a) => <label key={a.degree} className="pd-checkbox-wrap">
        <Checkbox aria-label={`${prefix}相位${a.degree}度`} checked={aspects.includes(a.degree)}
          onCheckedChange={(checked) => onAspectsChange((old) => checked ? [...old, a.degree] : old.filter((n) => n !== a.degree))} />
        {a.label}</label>)}
    </fieldset>
    <div className="pd-tool-group">
      <span className="pd-label">自定义相位角</span>
      <ShadcnInput aria-label={`${prefix}自定义相位角`} className="pd-text-input" type="text" value={additionalAspects}
        placeholder="30,45,135,150" onChange={(e) => onAdditionalChange(e.target.value)} />
    </div>
  </>;
}

export function DirectionSelectField<T extends string | number>({
  label, ariaLabel, value, options, onChange, children,
}: {
  label: string; ariaLabel: string; value: T;
  options: Array<{ value: T; label: string; disabled?: boolean }>;
  onChange: (value: T) => void; children?: ReactNode;
}) {
  return <div className="direction-selection-control"><span>{label}</span>
    <FieldSelect ariaLabel={ariaLabel} selectClassName="direction-selection-trigger" value={value} options={options} onChange={onChange} />
    {children}</div>;
}
