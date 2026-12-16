import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input as ShadcnInput } from '@/components/ui/input';
import { FieldRow } from '@/components/shared/FieldLayout';
import React from 'react';
import { FieldSelect, SwitchField } from '../../components/shared';
import { INDIA_AYANAMSA_OPTIONS } from '../astroClassical/astroConst.js';
import { ASC_RA_OPTIONS } from '../../platform/suzhan/ascRaMode';
import { parseQizhengMagneticOffset, type QizhengMagneticResult } from './qizhengMagneticDeclination';
import {
  BODY_CUSTOM_ZHI_OPTIONS,
  BODY_MODE_OPTIONS,
  EQ_TROPICAL_ANCHOR_OPTIONS,
  GUFA_PRECESS_OPTIONS,
  GUOLAO_SCHOOL_PRESETS,
  HSYS_OPTIONS,
  LIFE_CUSTOM_ZHI_OPTIONS,
  LIFE_MASTER_MODE_OPTIONS,
  LIFE_MODE_OPTIONS,
  LILITH_TYPE_OPTIONS,
  MINOR_LIMIT_TYPE_OPTIONS,
  NODE_TYPE_OPTIONS,
  SCHOOL_PRESET_OPTIONS,
  SU28_MODE_GROUPS,
  TONGXIAN_BASE_OPTIONS,
  TRUE_SOLAR_TIME_OPTIONS,
  TUIBIAN_METHOD_OPTIONS,
  matchingGuolaoSchoolPreset,
} from './qizhengConstants';
import type { QizhengDisplayConfig, QizhengParams, QizhengRecord } from './qizhengTypes';

export interface QiZhengMethodSettingsCardProps {
  fields: QizhengParams & QizhengRecord;
  display: QizhengDisplayConfig;
  mode: number;
  pick: boolean;
  showHouseSystem: boolean;
  planetaryHourMethod: string;
  magneticOffset?: QizhengMagneticResult | null;
  chartMethodsTitleId: string;
  fieldId: string;
  onFieldsChange: (patch: QizhengRecord) => void;
  onDisplayChange: (patch: QizhengRecord) => void;
}

export const QiZhengMethodSettingsCard: React.FC<QiZhengMethodSettingsCardProps> = ({
  fields,
  display,
  mode,
  pick,
  showHouseSystem,
  planetaryHourMethod,
  magneticOffset,
  chartMethodsTitleId,
  fieldId,
  onFieldsChange,
  onDisplayChange,
}) => (
  <>
    <Card as="section" variant="default" size="sm" aria-labelledby={chartMethodsTitleId} className="xy-workbench-section shrink-0 gap-0 border-xy-border bg-transparent py-0">
      <CardHeader className="border-b-1 border-xy-border px-2.5 py-2 md:px-2 md:py-1.5">
        <h3 id={chartMethodsTitleId} className="m-0 text-[13px] leading-snug font-semibold text-xy-text">起盘与方法</h3>
      </CardHeader>
      <CardContent className="@container/qizheng-methods min-w-0 p-2.5 md:p-2">
        <div className="qizheng-method-fields qizheng-set-single-col">
          <FieldSelect
            label="宿度制"
            value={fields.doubingSu28 ?? 0}
            onChange={(val) => onFieldsChange({ doubingSu28: Number(val) })}
            groups={SU28_MODE_GROUPS}
          />

          {mode !== 4 && (
            <FieldSelect
              label="上升取法"
              value={display.ascRaMode ?? 'improved'}
              onChange={(value) => onDisplayChange({ ascRaMode: value })}
              options={ASC_RA_OPTIONS}
            />
          )}

          {mode === 6 && (
            <>
              <FieldSelect label="推变法" value={String(fields.guolaoTuibianMethod || 'jiyuan')}
                onChange={(value) => onFieldsChange({ guolaoTuibianMethod: value })} options={TUIBIAN_METHOD_OPTIONS} />
              <FieldSelect label="古宿岁差" value={Number(fields.guolaoGufaPrecess ?? 0)}
                onChange={(value) => onFieldsChange({ guolaoGufaPrecess: value })} options={GUFA_PRECESS_OPTIONS} />
            </>
          )}

          {(mode === 7 || mode === 8) && (
            <FieldSelect label="回归锚点" value={String(fields.guolaoEqTropicalAnchor || 'dongzhi')}
              onChange={(value) => onFieldsChange({ guolaoEqTropicalAnchor: value })} options={EQ_TROPICAL_ANCHOR_OPTIONS} />
          )}

          <FieldSelect
            label="命度法"
            value={String(fields.guolaoLifeMode || 'asc')}
            onChange={(val) => onFieldsChange({ guolaoLifeMode: String(val) })}
            options={[...LIFE_MODE_OPTIONS, ...LIFE_CUSTOM_ZHI_OPTIONS]}
          />

          <FieldSelect
            label="罗计"
            value={String(fields.guolaoNodeMode || 'north_ketu')}
            onChange={(val) => onFieldsChange({ guolaoNodeMode: String(val) })}
            options={[
              { value: 'north_rahu', label: '北罗南计' },
              { value: 'north_ketu', label: '北计南罗' },
            ]}
          />

          {mode === 4 && (
            <FieldSelect
              label="恒星岁差"
              value={String(fields.guolaoAyanamsa ?? '')}
              onChange={(value) => onFieldsChange({ guolaoAyanamsa: String(value) })}
              searchable
              options={[{ value: '', label: '郑式(默认)' }, ...INDIA_AYANAMSA_OPTIONS]}
            />
          )}

          <FieldSelect
            label="罗计取法"
            value={String(fields.guolaoNodeType || 'mean')}
            onChange={(val) => onFieldsChange({ guolaoNodeType: String(val) })}
            options={NODE_TYPE_OPTIONS}
          />

          <FieldSelect
            label="月孛取法"
            value={String(fields.guolaoLilithType || 'mean')}
            onChange={(val) => onFieldsChange({ guolaoLilithType: String(val) })}
            options={LILITH_TYPE_OPTIONS}
          />

          <FieldSelect
            label="命主取法"
            value={String(fields.lifeMasterMode || 'gong')}
            onChange={(val) => onFieldsChange({ lifeMasterMode: String(val) })}
            options={LIFE_MASTER_MODE_OPTIONS}
          />

          <FieldSelect
            label="报时星"
            value={String(fields.guolaoTrueSolarTime || 'true')}
            disabled={planetaryHourMethod === 'sunrise'}
            title={planetaryHourMethod === 'sunrise' ? '日出起算的等长时下，三种太阳时的结果相同。' : undefined}
            onChange={(val) => onFieldsChange({ guolaoTrueSolarTime: String(val) })}
            options={TRUE_SOLAR_TIME_OPTIONS}
          />

          <FieldSelect
            label="身宫法"
            value={String(fields.guolaoBodyMode || 'taiyin')}
            onChange={(val) => onFieldsChange({ guolaoBodyMode: String(val) })}
            options={[...BODY_MODE_OPTIONS, ...BODY_CUSTOM_ZHI_OPTIONS]}
          />

          <FieldSelect
            label="行运法"
            value={String(fields.minorLimitType || '')}
            onChange={(val) => onFieldsChange({ minorLimitType: String(val) })}
            options={[
              { value: '', label: '古度限度法(默认)', shortLabel: '古度限度法' },
              ...MINOR_LIMIT_TYPE_OPTIONS,
            ]}
          />

          {fields.minorLimitType === 'tong' && (
            <FieldSelect
              label="童限基数"
              value={String(fields.tongxianBase || 'tong10')}
              onChange={(val) => onFieldsChange({ tongxianBase: String(val) })}
              options={TONGXIAN_BASE_OPTIONS}
            />
          )}

          <FieldSelect
            label="定童限"
            value={Number(fields.limitChildBase ?? 9)}
            onChange={(val) => onFieldsChange({ limitChildBase: Number(val) })}
            options={[
              { value: 9, label: '九年起(默认)' },
              { value: 10, label: '十年起' },
            ]}
          />

          <FieldSelect
            label="流派预设"
            value={matchingGuolaoSchoolPreset(fields)}
            onChange={(val) => {
              const preset = GUOLAO_SCHOOL_PRESETS[String(val)];
              if (preset) onFieldsChange(preset);
            }}
            options={SCHOOL_PRESET_OPTIONS}
          />

          <FieldSelect
            label="大限年界"
            value={String(fields.limitYearBoundary || 'gregorian')}
            onChange={(val) => onFieldsChange({ limitYearBoundary: String(val) })}
            options={[
              { value: 'gregorian', label: '公历元旦(Moira默认)', shortLabel: '公历元旦' },
              { value: 'lichun', label: '立春起' },
              { value: 'dongzhi', label: '冬至起' },
            ]}
          />

          {showHouseSystem && (
            <FieldSelect
              label="分宫制"
              value={String(fields.hsys || 'P')}
              onChange={(val) => onFieldsChange({ hsys: String(val) })}
              options={HSYS_OPTIONS.map(([value, label]) => ({ value, label, shortLabel: label.split(' (')[0] }))}
            />
          )}
        </div>
      </CardContent>
    </Card>

    {pick && (
      <Card as="section" variant="default" size="sm" className="xy-workbench-section shrink-0 gap-0 border-xy-border bg-transparent py-0">
        <CardHeader className="border-b-1 border-xy-border px-2.5 py-2 md:px-2 md:py-1.5">
          <h3 className="m-0 text-[13px] leading-snug font-semibold text-xy-text">天星择日</h3>
        </CardHeader>
        <CardContent className="min-w-0 p-2.5 md:p-2">
          <div className="qizheng-method-fields qizheng-set-single-col">
            <FieldSelect label="动盘选择" value={String(fields.dynMode || 'horizon')}
              onChange={(value) => onFieldsChange({ dynMode: value })}
              options={[{ value: 'horizon', label: '地平动盘' }, { value: 'quick', label: '黄道动盘' }]} />
            <FieldSelect label="度数显示" value={String(fields.degreeDisplay || 'mountain')} onChange={(value) => onFieldsChange({ degreeDisplay: value })}
              options={[{ value: 'mountain', label: '二十四山' }, { value: 'zodiac', label: '十二宫' }]} />
            <FieldSelect label="子正" value={String(fields.ziZheng || 'true')} onChange={(value) => onFieldsChange({ ziZheng: value })}
              options={[{ value: 'true', label: '正北' }, { value: 'magnetic', label: '磁北' }]} />
            <FieldSelect label="二十四山盘" value={String(fields.plate || 'di')} onChange={(value) => onFieldsChange({ plate: value })}
              options={[{ value: 'tian', label: '天盘' }, { value: 'di', label: '地盘' }, { value: 'ren', label: '人盘' }]} />
            <FieldSelect label="山五行" value={String(fields.wuxing || 'main')} onChange={(value) => onFieldsChange({ wuxing: value })}
              options={[{ value: 'main', label: '正体五行' }, { value: 'combo', label: '化合五行' }]} />
            <FieldSelect label="择日立命" value={String(fields.eleLifeMode || 'sunrise')}
              onChange={(value) => onFieldsChange({ eleLifeMode: value })}
              options={[
                { value: 'sunrise', label: '日出' }, { value: 'noon', label: '日中' },
                { value: 'sunset', label: '日落' }, { value: 'custom', label: '自定' },
              ]} />
            {fields.eleLifeMode === 'custom' && (
              <FieldRow label="立命时刻" htmlFor={`${fieldId}-life-time`} density="compact">
                <ShadcnInput id={`${fieldId}-life-time`} type="time" step={1} value={String(fields.eleLifeCustomTime || '12:00:00')}
                  onChange={(event) => onFieldsChange({ eleLifeCustomTime: event.target.value })} />
              </FieldRow>
            )}
            <FieldRow label="坐山度数 °" htmlFor={`${fieldId}-mountain-angle`} density="compact">
              <ShadcnInput key={String(fields.zuoShanDeg ?? '')} id={`${fieldId}-mountain-angle`} type="number" min={0} max={359.99} step={0.01}
                defaultValue={Number(fields.zuoShanDeg ?? 0)}
                onBlur={(event) => {
                  if (event.currentTarget.value && event.currentTarget.validity.valid) onFieldsChange({ zuoShanDeg: event.currentTarget.valueAsNumber });
                  else event.currentTarget.value = String(fields.zuoShanDeg ?? 0);
                }} />
            </FieldRow>
            <div className="grid gap-2 pt-0.5">
              <SwitchField size="sm" label="子正在下" checked={fields.alignNorth !== false} onChange={(value) => onFieldsChange({ alignNorth: value })} />
              <SwitchField size="sm" label="自动磁偏" checked={fields.adjNorth !== false} onChange={(value) => onFieldsChange({ adjNorth: value })} />
            </div>
            {fields.adjNorth !== false ? (
              <p className="m-0 text-xs text-xy-text-secondary">
                {magneticOffset ? `磁偏角 ${magneticOffset.declination.toFixed(2)}° · WMM ${magneticOffset.modelEpoch}${magneticOffset.outOfRange ? ` · 按 ${magneticOffset.clampedYear} 年估算` : ''}${magneticOffset.extrapolated ? ' · 模型外推' : ''}` : '磁偏角暂无数据'}
              </p>
            ) : (
              <FieldRow label="磁偏角 °（东正西负）" htmlFor={`${fieldId}-magnetic-offset`} density="compact">
                <ShadcnInput key={String(fields.magShiftManual ?? '')} id={`${fieldId}-magnetic-offset`} type="text"
                  defaultValue={String(fields.magShiftManual ?? 0)} placeholder="−4.5 或 5W30′00"
                  onBlur={(event) => {
                    const offset = parseQizhengMagneticOffset(event.currentTarget.value);
                    event.currentTarget.value = String(offset ?? fields.magShiftManual ?? 0);
                    if (offset !== null && offset !== Number(fields.magShiftManual ?? 0)) onFieldsChange({ magShiftManual: offset });
                  }}
                  onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }} />
              </FieldRow>
            )}
          </div>
        </CardContent>
      </Card>
    )}
  </>
);
