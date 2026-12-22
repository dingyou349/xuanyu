import React from 'react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from 'lucide-react';
import { INDIA_VARGA_GRID_MAX, INDIA_VARGA_GRID_OPTIONS } from '../../platform/india/indiaVargaSet';
import { CheckboxField, FieldSelect, SidebarSection } from '../../components/shared';
import {
  INDIA_DASHA_VARIANT_SPECS,
  INDIA_HOUSE_SYSTEM_OPTIONS,
  INDIA_LAGNA_REF_OPTIONS,
  INDIA_NODE_TYPE_OPTIONS,
  INDIA_SCHOOL_OPTIONS,
  VARGA_LIST,
} from './vedicConstants';
import { asRecord, asString, type VedicFields, type VedicRecalculateHandler } from './vedicTypes';

export interface VedicSettingsProSectionsProps {
  fields: VedicFields;
  onFieldsChange: VedicRecalculateHandler;
  showSchool: boolean;
  showDisplay: boolean;
  showAlgo: boolean;
  sectionOptionsOpen: boolean;
  onSectionOptionsOpenChange: (open: boolean) => void;
  sectionAlgoOpen: boolean;
  onSectionAlgoOpenChange: (open: boolean) => void;
  sectionVariantsOpen: boolean;
  onSectionVariantsOpenChange: (open: boolean) => void;
  currentVarga: string;
  onVargaChange?: (vargaKey: string) => void;
  chartFrameMode: 'single' | 'quad';
  onChartFrameModeChange?: (mode: 'single' | 'quad') => void;
  vargaSet: number[];
  onVargaSetChange?: (fractals: number[]) => void;
  centerBadgeType: string;
  onCenterBadgeTypeChange?: (type: string) => void;
  overlayBB: boolean;
  onOverlayBBChange?: (enabled: boolean) => void;
  chartStyleControl: React.ReactNode;
  ayanamsaField: React.ReactNode;
  notationField: (label: string) => React.ReactNode;
  degreeField: React.ReactNode;
}

export const VedicSettingsProSections: React.FC<VedicSettingsProSectionsProps> = ({
  fields,
  onFieldsChange,
  showSchool,
  showDisplay,
  showAlgo,
  sectionOptionsOpen,
  onSectionOptionsOpenChange,
  sectionAlgoOpen,
  onSectionAlgoOpenChange,
  sectionVariantsOpen,
  onSectionVariantsOpenChange,
  currentVarga,
  onVargaChange,
  chartFrameMode,
  onChartFrameModeChange,
  vargaSet,
  onVargaSetChange,
  centerBadgeType,
  onCenterBadgeTypeChange,
  overlayBB,
  onOverlayBBChange,
  chartStyleControl,
  ayanamsaField,
  notationField,
  degreeField,
}) => {
  const rawLagnaRef = asString(fields.indiaLagnaRef);
  const lagnaRefValue = rawLagnaRef === 'sun' ? 'Sun' : rawLagnaRef === 'moon' ? 'Moon' : rawLagnaRef || 'asc';
  const dashaVariants = asRecord(fields.dashaVariants);

  return (
    <>
      {(showSchool || showDisplay) && (
        <SidebarSection title="选项" className="vedic-settings-section" open={sectionOptionsOpen} onOpenChange={onSectionOptionsOpenChange}>
          {sectionOptionsOpen && (
            <div className="grid min-w-0 gap-3 pt-1.5">
              {showSchool && (
                <div className="grid min-w-0 gap-2">
                  <h3 className="m-0 text-xs leading-snug font-semibold text-xy-text-secondary">起盘口径</h3>
                  <div className="vedic-calculation-fields grid min-w-0 grid-cols-1 gap-2">
                    <FieldSelect
                      label="流派"
                      value={asString(fields.indiaSchool) || 'parashari'}
                      onChange={(val) => onFieldsChange({ indiaSchool: String(val) })}
                      options={INDIA_SCHOOL_OPTIONS}
                    />
                    {ayanamsaField}
                    <FieldSelect
                      label="分宫制"
                      value={typeof fields.hsys === 'number' || typeof fields.hsys === 'string' ? fields.hsys : 0}
                      onChange={(val) => onFieldsChange({ hsys: Number(val), indiaHsys: Number(val) })}
                      options={INDIA_HOUSE_SYSTEM_OPTIONS.map((option) =>
                        option.value === 0 ? { ...option, shortLabel: '整宫制 Whole Sign' } : option,
                      )}
                    />
                    <FieldSelect
                      label="交点"
                      value={asString(fields.indiaNodeType) || 'mean'}
                      onChange={(val) => onFieldsChange({ indiaNodeType: String(val) })}
                      options={INDIA_NODE_TYPE_OPTIONS}
                    />
                  </div>
                </div>
              )}

              {showDisplay && (
                <div className={`vedic-display-fields grid min-w-0 grid-cols-1 gap-2${showSchool ? ' border-t border-xy-border pt-2.5' : ''}`}>
                  <h3 className="m-0 text-xs leading-snug font-semibold text-xy-text-secondary">盘面显示</h3>
                  {chartStyleControl}
                  <FieldSelect
                    label="默认分盘"
                    value={currentVarga}
                    onChange={(val) => onVargaChange?.(String(val))}
                    options={VARGA_LIST.map((v) => ({ value: v.key, label: `D${v.fractal} ${v.name}` }))}
                  />
                  <FieldSelect
                    label="分盘框"
                    disabled={!onChartFrameModeChange}
                    value={chartFrameMode}
                    onChange={(val) => onChartFrameModeChange?.(val as 'single' | 'quad')}
                    options={[{ value: 'single', label: '单盘' }, { value: 'quad', label: '并列(2x2)' }]}
                  />
                  <FieldSelect
                    label="中栏盘面"
                    value={centerBadgeType}
                    onChange={(val) => onCenterBadgeTypeChange?.(String(val))}
                    options={[
                      { value: 'single', label: '本命盘(北/南/东)', shortLabel: '本命盘' },
                      { value: 'sbc', label: '全吉盘 SBC(28 宿方阵)', shortLabel: '全吉盘 SBC' },
                      { value: 'tripataki', label: '三旗盘 Tri-patākī', shortLabel: '三旗盘' },
                    ]}
                  />
                  {chartFrameMode === 'quad' && (
                    <Collapsible className="xy-workbench-section rounded-lg border border-xy-border">
                      <CollapsibleTrigger render={<Button type="button" variant="ghost" size="field" />} className="group/varga w-full justify-between px-2 text-left">
                        选择分盘（{vargaSet.length}/{INDIA_VARGA_GRID_MAX}）
                        <ChevronDown className="size-3.5 text-xy-text-secondary transition-transform group-aria-expanded/varga:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <div className="grid gap-2 border-t border-xy-border p-2">
                          <p className="m-0 wrap-anywhere text-xs text-xy-text-secondary">{vargaSet.map((n) => `D${n}`).join(' → ')} · 右栏取第一张</p>
                          <div className="grid grid-cols-2 gap-1">
                            {INDIA_VARGA_GRID_OPTIONS.map((varga) => {
                              const selected = vargaSet.includes(varga.fractal);
                              return (
                                <CheckboxField
                                  key={varga.fractal}
                                  label={<span className="wrap-anywhere">D{varga.fractal} · {varga.name}</span>}
                                  checked={selected}
                                  disabled={!selected && vargaSet.length >= INDIA_VARGA_GRID_MAX}
                                  className="min-h-(--xy-field-height) min-w-0 gap-1 rounded-md px-1.5 has-data-checked:bg-xy-accent-soft"
                                  onChange={(checked) =>
                                    onVargaSetChange?.(
                                      checked ? [...vargaSet, varga.fractal] : vargaSet.filter((n) => n !== varga.fractal),
                                    )
                                  }
                                />
                              );
                            })}
                          </div>
                        </div>
                      </CollapsibleContent>
                    </Collapsible>
                  )}
                  {notationField('星体')}
                  {degreeField}
                  <FieldSelect
                    label="第1宫布盘"
                    value={lagnaRefValue}
                    onChange={(val) => onFieldsChange({ indiaLagnaRef: String(val) })}
                    options={INDIA_LAGNA_REF_OPTIONS}
                  />
                  <FieldSelect
                    label="显示方向"
                    value={asString(fields.indiaDirection) || 'anticlockwise'}
                    onChange={(val) => onFieldsChange({ indiaDirection: String(val) })}
                    options={[{ value: 'anticlockwise', label: '逆时针' }, { value: 'clockwise', label: '顺时针' }]}
                  />
                  <FieldSelect
                    label="盘面叠加"
                    value={overlayBB ? 'bb' : 'none'}
                    onChange={(value) => onOverlayBBChange?.(value === 'bb')}
                    options={[
                      { value: 'none', label: '无（默认）' },
                      { value: 'bb', label: 'Bhrigu Bindu 福德点' },
                    ]}
                  />
                </div>
              )}
            </div>
          )}
        </SidebarSection>
      )}

      {showAlgo && (
        <>
          <SidebarSection title="星盘与算法" className="vedic-settings-section" open={sectionAlgoOpen} onOpenChange={onSectionAlgoOpenChange}>
            {sectionAlgoOpen && (
              <div className="grid min-w-0 grid-cols-1 gap-2 pt-1">
                <FieldSelect
                  label="二十七/二十八宿口径"
                  value={asString(fields.indiaNakScheme) || '27'}
                  onChange={(val) => onFieldsChange({ indiaNakScheme: String(val) })}
                  options={[
                    { value: '27', label: '27 宿标准 (默认)' },
                    { value: '28', label: '28 宿 Abhijit' },
                  ]}
                />
                <FieldSelect
                  label="Chara Kāraka"
                  value={asString(fields.karakaScheme) || '8'}
                  onChange={(value) => onFieldsChange({ karakaScheme: String(value) })}
                  options={[
                    { value: '8', label: '8 卡拉卡（默认·含罗睺）' },
                    { value: '7', label: '7 卡拉卡（古典·无罗睺）' },
                  ]}
                />
                <FieldSelect
                  label="星曜战判据"
                  value={asString(fields.yuddhaCriterion) || 'latitude'}
                  onChange={(value) => onFieldsChange({ yuddhaCriterion: String(value) })}
                  options={[
                    { value: 'latitude', label: '纬度更北者胜（默认）' },
                    { value: 'longitude', label: '黄经较小者胜' },
                  ]}
                />
                <FieldSelect
                  label="右栏取盘"
                  hint="切到分盘（D9 等）时，右栏各项跟显示盘或取本命 D1；看 D1 时三档相同"
                  value={asString(fields.panelBasis) || 'display'}
                  onChange={(value) => onFieldsChange({ panelBasis: String(value) })}
                  options={[
                    { value: 'display', label: '跟显示盘（默认）' },
                    { value: 'time_d1', label: '出生时刻量取本命 D1' },
                    { value: 'd1', label: '全取本命 D1' },
                  ]}
                />
                <p className="vedic-settings-readonly-note">
                  自然大运算法当前固定采用 Varahamihira 经典年龄段（多口径切换暂未开放）。
                </p>
              </div>
            )}
          </SidebarSection>

          <SidebarSection
            title={`大运流派细项（${INDIA_DASHA_VARIANT_SPECS.length} 项）`}
            className="vedic-settings-section"
            open={sectionVariantsOpen}
            onOpenChange={onSectionVariantsOpenChange}
          >
            {sectionVariantsOpen && (
              <div className="grid min-w-0 gap-2 pt-1">
                <p className="m-0 text-xs leading-snug text-xy-text-secondary">
                  更改后会重新排盘，默认值沿用原始流派的口径。
                </p>
                <div className="grid min-w-0 divide-y divide-xy-border">
                  {INDIA_DASHA_VARIANT_SPECS.map((spec) => (
                    <div key={spec.key} className="min-w-0 py-2 first:pt-0 last:pb-0">
                      <FieldSelect
                        label={spec.affects}
                        hint={`${spec.key}${spec.docDefault ? ` · 文档推荐 ${spec.docDefault}` : ''}`}
                        value={asString(dashaVariants?.[spec.key]) ?? spec.default}
                        onChange={(val) => {
                          const variants: Record<string, unknown> = { ...(dashaVariants || {}) };
                          if (String(val) === spec.default) delete variants[spec.key];
                          else variants[spec.key] = String(val);
                          onFieldsChange({ dashaVariants: variants });
                        }}
                        options={spec.values.map((value) => ({
                          value,
                          label: value === spec.default ? `${value}（默认）` : value,
                        }))}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </SidebarSection>
        </>
      )}
    </>
  );
};
