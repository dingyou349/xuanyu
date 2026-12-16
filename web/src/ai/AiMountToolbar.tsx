import { Button as ShadcnButton } from "@/components/ui/button";
import { useMemo, useState, type ReactNode } from 'react';
import { Combobox as ComboboxPrimitive } from '@base-ui/react/combobox';
import { ChevronDownIcon, Clock3, Settings2, XIcon } from 'lucide-react';
import type { Chart } from '../types';
import { ORIGINAL_COVERED_BY_CORE, SUPPORTED_TECHNIQUES } from '../aiTechniqueContext';
import { ANALYSIS_CASE_TECHNIQUES, ANALYSIS_CHART_TECHNIQUES, TIME_CASTABLE_DIVINATION, originalTechniqueLabel } from './originalTechniqueRegistry';
import { FieldSelect } from '../components/shared/FieldSelect';
import { Combobox, ComboboxCollection, ComboboxContent, ComboboxEmpty, ComboboxGroup, ComboboxItem, ComboboxLabel, ComboboxList } from '../components/ui/combobox';
import { matchesUserQuery } from '../locale/scriptMode';
import { getChartAiSource, type PairSourceOption } from './pairSources';
import { TIMEPOINT_COMPUTABLE_TECHNIQUES } from './caseTechniqueComputation';
import { mountTechniqueDisplayName } from './mountTechniqueNames';

// Reference's TIMEPOINT_CASTABLE_SET also includes these time-based entries.
const TIMEPOINT_TECHNIQUES = [...TIME_CASTABLE_DIVINATION, 'sixyao', 'huangji', 'taixuan', 'jingjue', 'wuzhao', 'shenyishu', 'xiaoliuren', 'feigong', 'xiaochengtu', 'guice', 'huangli', 'tongshu'];
const directionKeys = new Set(ANALYSIS_CHART_TECHNIQUES.slice(ANALYSIS_CHART_TECHNIQUES.indexOf('primarydirect'), ANALYSIS_CHART_TECHNIQUES.indexOf('bazi')));
const westernChartKeys = new Set(['astrochart', 'astrochart_like', 'hellenastro', 'dwadasamsa', 'transformchart', 'zodiacsystems', 'harmonic', 'draconic', 'relocation', 'germany', 'babylon', 'relative']);
const westernCaseKeys = new Set(['horary', 'election', 'tianxing', 'mundane']);
const chineseCaseKeys = new Set(['suzhan']);
const supportedKeys = new Set(SUPPORTED_TECHNIQUES.map(item => item.key));
const computedTimepointKeys = new Set(TIMEPOINT_COMPUTABLE_TECHNIQUES);

type TechniqueOption = { value: string; key: string; label: string; disabled: boolean; hint?: string };
type TechniqueGroup = { value: string; items: TechniqueOption[] };

export function mountTechniqueGroups(chart: Chart): TechniqueGroup[] {
  const isCase = chart.recordType === 'case';
  const isTimepoint = isCase && getChartAiSource(chart)?.namespace === 'quick';
  const keys = isTimepoint ? TIMEPOINT_TECHNIQUES : isCase ? ANALYSIS_CASE_TECHNIQUES : ANALYSIS_CHART_TECHNIQUES;
  const groups: TechniqueGroup[] = ['西方占星', '星运推运', '中式命理', '占卜术数'].map(value => ({ value, items: [] }));
  for (const value of keys) {
    const key = ORIGINAL_COVERED_BY_CORE[value] || value;
    const group = isCase ? (westernCaseKeys.has(value) ? 0 : chineseCaseKeys.has(value) ? 2 : 3)
      : westernChartKeys.has(value) ? 0 : directionKeys.has(value) ? 1 : value === 'huangji' ? 3 : 2;
    const disabled = !supportedKeys.has(key);
    groups[group].items.push({ value, key, label: originalTechniqueLabel(value), disabled,
      hint: disabled ? '暂未支持' : isTimepoint && !computedTimepointKeys.has(key) ? '即时计算暂未支持' : undefined });
  }
  return groups.filter(group => group.items.length);
}

export function AiTechniqueMenu({ chart, disabled, selectedTechniques, onToggleTechnique, onClearTechniques }: {
  chart: Chart; disabled: boolean; selectedTechniques: string[]; onToggleTechnique: (key: string) => void; onClearTechniques?: () => void;
}) {
  const groups = useMemo(() => mountTechniqueGroups(chart), [chart]);
  const [query, setQuery] = useState('');
  const allOptions = groups.flatMap(group => group.items);
  const selected = allOptions.filter(option => selectedTechniques.includes(option.key));
  // Selections from presets or older sessions may not belong to this source's menu.
  // Show and allow removal of those values without putting them in the reference list.
  const selectedDisplay = selectedTechniques.map(key => {
    const technique = SUPPORTED_TECHNIQUES.find(item => item.key === key);
    return { key, label: allOptions.find(option => option.key === key)?.label || (technique ? mountTechniqueDisplayName(technique) : key) };
  });
  const selectedLabel = selectedDisplay.map(item => item.label).join('、');
  const typeName = chart.recordType === 'case' ? '事盘' : '命盘';
  return <Combobox<TechniqueOption, true> multiple items={groups} value={selected} disabled={disabled}
    inputValue={query} onInputValueChange={setQuery}
    onOpenChange={(open, details) => { if (!open && details.reason === 'item-press') details.cancel(); }}
    itemToStringLabel={item => item.label} itemToStringValue={item => item.value}
    isItemEqualToValue={(a, b) => a.value === b.value}
    filter={(item, query) => !query.trim() || matchesUserQuery(item.label, query.trim(), { ci: false })}
    onValueChange={(next, details) => {
      // Escape closes the list; it must not erase a previously mounted selection.
      if (details.reason === 'escape-key') return;
      const previous = new Set(selected.map(item => item.value));
      const nextValues = new Set(next.map(item => item.value));
      const changed = next.find(item => !previous.has(item.value)) || selected.find(item => !nextValues.has(item.value));
      if (changed) onToggleTechnique(changed.key);
      if (details.reason === 'item-press') setQuery('');
    }}>
    <ComboboxPrimitive.InputGroup className="ai-mount-technique-input-group" title={selectedLabel || `选择${typeName}技法`}>
      {selectedDisplay.length > 0 && <span className="ai-mount-technique-chip">
        <span className="ai-mount-technique-chip-label">{selectedDisplay[0].label}</span>
        <ShadcnButton unstyled type="button" disabled={disabled} aria-label={`移除技法 ${selectedDisplay[0].label}`}
          onMouseDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); onToggleTechnique(selectedDisplay[0].key); }}>
          <XIcon size={12} aria-hidden="true" />
        </ShadcnButton>
      </span>}
      {selectedDisplay.length > 1 && <span className="ai-mount-technique-count" aria-label={`另有 ${selectedDisplay.length - 1} 门已选择`}>+ {selectedDisplay.length - 1}</span>}
      <ComboboxPrimitive.Input className="ai-mount-technique-input" aria-label={`选择${typeName}技法`}
        placeholder={selectedDisplay.length ? '' : `选择${typeName}技法`} />
      {onClearTechniques && selectedDisplay.length > 0 && <ShadcnButton unstyled type="button" className="ai-mount-technique-icon" disabled={disabled} aria-label="清空技法"
        onMouseDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); onClearTechniques(); }}>
        <XIcon size={13} aria-hidden="true" />
      </ShadcnButton>}
      <ComboboxPrimitive.Trigger className="ai-mount-technique-icon" aria-label={`展开${typeName}技法选项`}>
        <ChevronDownIcon size={14} aria-hidden="true" />
      </ComboboxPrimitive.Trigger>
    </ComboboxPrimitive.InputGroup>
    <ComboboxContent className="ai-mount-technique-popup w-[max(368px,var(--anchor-width))] max-w-[calc(100vw-16px)] rounded-lg" aria-label={`${typeName}技法选项`}>
      <ComboboxEmpty>暂无数据</ComboboxEmpty>
      <ComboboxList className="max-h-[min(260px,var(--available-height))] py-1">{(group: TechniqueGroup) => <ComboboxGroup key={group.value} items={group.items}>
        <ComboboxLabel>{group.value}</ComboboxLabel><ComboboxCollection>{(item: TechniqueOption) =>
          <ComboboxItem key={item.value} value={item} disabled={item.disabled}>{item.label}{item.hint ? `（${item.hint}）` : ''}</ComboboxItem>}
        </ComboboxCollection>
      </ComboboxGroup>}</ComboboxList>
    </ComboboxContent>
  </Combobox>;
}

export function AiMountToolbar({ chart, choices, sourceKey, disabled, selectedTechniques, onSource, onToggleTechnique, onClearTechniques, onOpenSettings, onEditTime, details }: {
  chart: Chart | null; choices: PairSourceOption[]; sourceKey: string; disabled: boolean; selectedTechniques: string[];
  onSource: (key: string) => void; onToggleTechnique: (key: string) => void; onClearTechniques?: () => void; onOpenSettings: () => void; onEditTime: () => void;
  details?: ReactNode;
}) {
  const quick = getChartAiSource(chart)?.namespace === 'quick';
  const currentKey = quick ? (chart?.recordType === 'case' ? 'quick:event' : 'quick:natal') : sourceKey;
  const sourceOptions = [
    { value: '', label: '不关联案例' },
    { value: 'quick:event', label: '起课时间（此刻 / 自定义）' },
    { value: 'quick:natal', label: '命盘时间（此刻 / 自定义）' },
    ...choices.map(item => ({ value: item.key, label: `${item.name} · ${item.label} · ${item.recordType === 'case' ? '事盘' : '命盘'}${item.birth ? ` · ${item.birth}` : ''}`, shortLabel: item.name })),
  ];
  if (currentKey && !sourceOptions.some(option => option.value === currentKey)) sourceOptions.push({ value: currentKey, label: chart?.name || '已选案例' });
  const params = chart?.params;
  const coordinate = (value: unknown) => typeof value === 'number' ? value.toFixed(2) : String(value ?? '');
  const place = params?.cityName || `${coordinate(params?.latitude ?? params?.lat)}, ${coordinate(params?.longitude ?? params?.lon)}`;

  return <section className="ai-mount-toolbar" aria-label="案例与技法选择">
    <span className="ai-mount-label" aria-hidden="true">案例</span>
    <div className="ai-mount-source-select">
      <FieldSelect value={currentKey} options={sourceOptions} onChange={onSource} disabled={disabled} searchable ariaLabel="选择案例" searchPlaceholder="搜索案例" />
    </div>
    {chart && <div className="ai-mount-technique-select">
      <AiTechniqueMenu chart={chart} disabled={disabled} selectedTechniques={selectedTechniques} onToggleTechnique={onToggleTechnique} onClearTechniques={onClearTechniques} />
    </div>}
    {quick && <ShadcnButton unstyled type="button" className="ai-workspace-btn ai-mount-action" disabled={disabled}
      aria-label="编辑时间" title="编辑时间" onClick={onEditTime}>
      <Clock3 size={14} aria-hidden="true" /><span className="ai-mount-action-text">编辑时间</span>
    </ShadcnButton>}
    <ShadcnButton type="button" variant="ghost" size="sm" className="ai-mount-action"
      aria-label={chart ? `关联设置 (${selectedTechniques.length})` : "关联设置"}
      title="关联设置：案例、技法与参考资料" onClick={onOpenSettings}>
      <Settings2 size={14} aria-hidden="true" /><span className="ai-mount-action-text">关联设置{chart ? ` (${selectedTechniques.length})` : ''}</span>
    </ShadcnButton>
    {details}
    {quick && params && <small className="ai-mount-source-detail">{params.date} {params.time} · {params.zone} · {place}</small>}
  </section>;
}
