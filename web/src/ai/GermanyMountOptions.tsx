import { useId, useSyncExternalStore } from 'react';
import { IsoDateTimeField } from '../components/time/IsoDateTimeField';
import { Button } from '../components/ui/button';
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '../components/ui/field';
import { Input } from '../components/ui/input';
import { FieldSelect } from '../components/shared/FieldSelect';
import { graphicEphemerisRange } from '../platform/germany/graphicEphemeris';
import { getStoredUranianDisplay, URANIAN_DIAL_BASES } from './original/astro/UranianDialStyle';
import { configuredGermanyMountTimeOptions, readGermanyMountTimeOptions, setGermanyMountTimeOptions, subscribeGermanyMountTimeOptions } from './germanyMountComputation';

export function GermanyMountOptions({ source, label, disabled }: {
  source: Record<string, unknown>;
  label: string;
  disabled: boolean;
}) {
  const id = useId();
  const transient = useSyncExternalStore(subscribeGermanyMountTimeOptions, () => readGermanyMountTimeOptions(source));
  const options = configuredGermanyMountTimeOptions(source, transient);
  const [date = '', time = '12:00'] = (options.transitAt || '').split(/[ T]/);
  const ephemStart = options.ephemStart || '';
  const ephemEnd = options.ephemEnd || '';
  const ephemRange = graphicEphemerisRange(ephemStart, ephemEnd);
  const showDirections = options.showDiffList ? options.showDiffList === '1' : getStoredUranianDisplay().showDiffList;
  const save = (patch: Parameters<typeof setGermanyMountTimeOptions>[1]) => {
    if (!disabled) setGermanyMountTimeOptions(source, patch);
  };
  return (
    <FieldSet disabled={disabled}>
      <FieldLegend>{label}量化盘时间层</FieldLegend>
      <FieldGroup>
        <Field>
          <IsoDateTimeField label={`${label}行运时刻`} date={date.replaceAll('/', '-')} time={time} zone={typeof (source.params as Record<string, unknown> | undefined)?.zone === 'string' ? (source.params as Record<string, unknown>).zone as string : undefined}
            showStep={false} onChange={next => save({ transitAt: `${next.date} ${next.time}` })} />
          {date && <Button type="button" variant="outline" size="sm" onClick={() => save({ transitAt: '' })}>清除{label}行运时刻</Button>}
        </Field>
        <Field>
          <FieldSelect
            id={`${id}-diff`}
            label="差值表（太阳弧到期）"
            density="compact"
            disabled={disabled}
            value={options.showDiffList}
            onChange={next => save({ showDiffList: next })}
            options={[
              { value: '', label: '随全局' },
              { value: '1', label: '显示' },
              { value: '0', label: '隐藏' },
            ]}
          />
        </Field>
        {showDirections && <>
          <Field>
            <FieldLabel htmlFor={`${id}-age`}>差值表目标年龄</FieldLabel>
            <Input id={`${id}-age`} type="number" min={0} max={120} step={1} value={options.diffTargetAge}
              placeholder="随全局" onChange={event => save({ diffTargetAge: event.target.value })} />
          </Field>
          <Field>
            <FieldSelect
              id={`${id}-rate`}
              label="太阳弧换算"
              density="compact"
              disabled={disabled}
              value={options.saKey}
              onChange={next => save({ saKey: next })}
              options={[
                { value: '', label: '随全局' },
                { value: 'naibod', label: '均日弧' },
                { value: 'oneDeg', label: '1°/年' },
                { value: 'cardan', label: '59′12″/年' },
              ]}
            />
          </Field>
        </>}
        <Field>
          <FieldLabel htmlFor={`${id}-ephem-start`}>图形星历起始日期</FieldLabel>
          <Input id={`${id}-ephem-start`} type="date" value={ephemStart.replaceAll('/', '-')}
            onChange={event => save({ ephemStart: event.target.value })} />
        </Field>
        {ephemStart && <Field>
          <FieldLabel htmlFor={`${id}-ephem-end`}>图形星历结束日期</FieldLabel>
          <Input id={`${id}-ephem-end`} type="date" value={ephemEnd.replaceAll('/', '-')}
            aria-invalid={ephemEnd && !ephemRange ? true : undefined}
            aria-describedby={(ephemEnd && !ephemRange) || ephemRange?.truncated ? `${id}-ephem-status` : undefined}
            onChange={event => save({ ephemEnd: event.target.value })} />
          {ephemEnd && !ephemRange && <small id={`${id}-ephem-status`} role="status">请选择等于或晚于起始日期的结束日期。</small>}
          {ephemRange?.truncated && <small id={`${id}-ephem-status`} role="status">起止相隔最多 366 天，本次截至 {ephemRange.end}。</small>}
        </Field>}
        {(date || showDirections || ephemStart) && <Field>
          <FieldSelect
            id={`${id}-base`}
            label="盘基"
            density="compact"
            disabled={disabled}
            value={options.dialBase}
            onChange={next => save({ dialBase: next })}
            options={[
              { value: '', label: '随全局' },
              ...URANIAN_DIAL_BASES.map(base => ({ value: String(base), label: `${base}°` })),
            ]}
          />
        </Field>}
      </FieldGroup>
    </FieldSet>
  );
}
