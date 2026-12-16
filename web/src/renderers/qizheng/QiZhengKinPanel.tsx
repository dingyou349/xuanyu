import { useEffect, useId, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { InspectorTabStrip } from '@/components/workbench/InspectorTabStrip';
import { registerAiSnapshot } from '../../ai/snapshotRegistry';
import { saveTechniqueSnapshot } from '../../ai/techniqueSnapshots';
import { buildKinAstroSnapshotText, buildQizhengkinSections } from '../../ai/original/eastern';
import { formatHumanValue } from '../../ai/original/eastern/humanValueFormat';
import { isQizhengkinContract } from './qizhengNatalNormalize';
import { MOIRA_PLANET_DEFS } from './qizhengConstants';
import { QiZhengInspectorCard } from './QiZhengInspectorCard';
import type { QiZhengSelectedTarget } from './qizhengPlainGuide';
import { asBodyList, asRecord } from './qizhengRecordHelpers';
import type { QizhengHouseItem, QizhengRecord, QizhengRootResult } from './qizhengTypes';

type ResultSection = NonNullable<ReturnType<typeof buildQizhengkinSections>>['sections'][number];

type KinLeafTab = '概览' | '流时' | '星曜' | '宿度' | '宫位' | '神煞' | '年限' | '断语' | '择日';

interface KinTabGroup {
  key: string;
  label: string;
  items: Array<{ value: KinLeafTab; label: string }>;
}

const KIN_PLANET_SHORT: Record<string, string> = {
  太阳: '日', 太陽: '日', 日: '日',
  太阴: '月', 太陰: '月', 月: '月',
  水星: '水', 水: '水',
  金星: '金', 金: '金',
  火星: '火', 火: '火',
  木星: '木', 木: '木',
  土星: '土', 土: '土',
  罗睺: '罗', 羅睺: '罗', 罗: '罗',
  计都: '计', 計都: '计', 计: '计',
  紫气: '炁', 紫氣: '炁', 炁: '炁',
  月孛: '孛', 孛: '孛',
};

function kinDetailFields(value: unknown): Array<[string, unknown]> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return Object.entries(value);
  if (typeof value !== 'string') return null;
  // The solver serializes structured section rows as Chinese key/value pairs.
  const fields = value.split('；').map(part => /^\s*([\p{Script=Han}]{1,8})：(.+)$/u.exec(part));
  return fields.length > 1 && fields.every(match => match !== null)
    ? fields.map(match => [match![1], match![2]])
    : null;
}

function KinSection({
  title,
  rows,
  selectedTarget,
  onRowClick,
  isRowSelected,
}: ResultSection & {
  selectedTarget?: QiZhengSelectedTarget | null;
  onRowClick?: (label: string, value: unknown) => void;
  isRowSelected?: (label: string) => boolean;
}) {
  void selectedTarget;
  return <section className="xuanyu-guolao-moira-section">
    <h3 className="xuanyu-guolao-moira-section-title">{title}</h3>
    {rows.length ? <dl className="xuanyu-guolao-moira-kv-grid">
      {rows.map(({ label, value }, index) => {
        const fields = kinDetailFields(value);
        const clickable = Boolean(onRowClick);
        const selected = isRowSelected ? isRowSelected(label) : false;
        return <div
          className={`xuanyu-guolao-moira-kv ${fields || label === '宿界' ? 'col-span-full' : ''} ${clickable ? 'qizheng-clickable-kv' : ''} ${selected ? 'is-selected' : ''}`}
          key={`${label}-${index}`}
          onClick={clickable ? () => onRowClick?.(label, value) : undefined}
          role={clickable ? 'button' : undefined}
          tabIndex={clickable ? 0 : undefined}
          onKeyDown={clickable ? (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onRowClick?.(label, value);
            }
          } : undefined}
        >
          <dt className={fields ? 'mb-1 text-xs font-semibold text-xy-text' : 'text-[11px] text-xy-text-secondary'}>{label}</dt>
          <dd>{fields ? <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-xy-border pt-1.5">
            {fields.map(([name, detail]) => <div className="min-w-0" key={name}>
              <dt className="text-[11px] text-xy-text-secondary">{name}</dt>
              <dd><strong>{formatHumanValue(detail)}</strong></dd>
            </div>)}
          </dl> : <strong className="whitespace-pre-line">{formatHumanValue(value)}</strong>}</dd>
        </div>;
      })}
    </dl> : <p className="xuanyu-guolao-moira-empty">暂无内容</p>}
  </section>;
}

export function QiZhengKinPanel({
  result,
  display,
  snapshotSourceSignature,
  selectedTarget = null,
  onSelectTarget,
  onAskAi,
  hideInspector = false,
}: {
  result: QizhengRootResult | QizhengRecord | null | undefined;
  display: { showShensha?: boolean; showZhangguo?: boolean; showMingGong?: boolean };
  snapshotSourceSignature?: string;
  selectedTarget?: QiZhengSelectedTarget | null;
  onSelectTarget?: (target: QiZhengSelectedTarget | null) => void;
  onAskAi?: (prompt: string) => void;
  hideInspector?: boolean;
}) {
  const id = useId();
  const [selected, setSelected] = useState<KinLeafTab>('概览');
  const root = asRecord(result) as QizhengRootResult | null;
  const contract = isQizhengkinContract(result);
  const qizheng = contract ? root?.qizheng ?? null : null;
  const fallback = !contract ? asRecord(root?.qizhengkinContract) : null;
  const fallbackSections = fallback?.mode === 'natal-only' ? buildQizhengkinSections(result) : null;
  const sections: ResultSection[] = contract && Array.isArray(root?.sections) ? root.sections : fallbackSections?.sections ?? [];
  const snapshot = (contract ? buildKinAstroSnapshotText(result) : fallbackSections ? buildKinAstroSnapshotText(fallbackSections) : '').trim();

  useEffect(() => {
    if (!snapshot || !snapshotSourceSignature) return;
    try {
      saveTechniqueSnapshot('qizhengkin', snapshot, {
        tab: contract ? 'qizhengkin-contract' : 'qizhengkin-natal',
        endpoint: contract ? '/charts/calculate' : 'qizheng/natal',
        source: contract ? 'qizhengkin.snapshot' : 'ai/original/eastern/kinAstroSnapshot',
        sourceSignature: snapshotSourceSignature,
      });
    } catch { /* Storage availability does not affect the chart. */ }
    return registerAiSnapshot('qizhengkin.chart', () => ({
      id: 'qizhengkin.chart', title: '坚七政', text: snapshot, sourceSignature: snapshotSourceSignature,
    }));
  }, [contract, snapshot, snapshotSourceSignature]);

  const mansionSections = sections.filter(section => section.title.endsWith('宿度'));
  const groups = useMemo<KinTabGroup[]>(() => {
    const out: KinTabGroup[] = [
      {
        key: 'overview',
        label: '总览',
        items: [
          { value: '概览', label: '概览' },
          ...(qizheng?.transit ? [{ value: '流时' as const, label: '流时' }] : []),
        ],
      },
      {
        key: 'stars',
        label: '星宿',
        items: [
          { value: '星曜', label: '星曜' },
          ...(mansionSections.length > 0 ? [{ value: '宿度' as const, label: '宿度' }] : []),
        ],
      },
      {
        key: 'palaces',
        label: '宫煞',
        items: [
          { value: '宫位', label: '宫位' },
          ...(qizheng && display.showShensha !== false ? [{ value: '神煞' as const, label: '神煞' }] : []),
        ],
      },
    ];
    if (qizheng) {
      out.push({ key: 'dasha', label: '年限', items: [{ value: '年限', label: '年限' }] });
    }
    if (qizheng && display.showZhangguo !== false) {
      out.push({ key: 'zhangguo', label: '断语', items: [{ value: '断语', label: '断语' }] });
    }
    if (qizheng?.electional) {
      out.push({ key: 'electional', label: '择日', items: [{ value: '择日', label: '择日' }] });
    }
    return out;
  }, [qizheng, display.showShensha, display.showZhangguo, mansionSections.length]);

  const allLeafTabs = useMemo(() => groups.flatMap(group => group.items.map(item => item.value)), [groups]);
  const active: KinLeafTab = allLeafTabs.includes(selected) ? selected : '概览';
  const activeGroup = groups.find(group => group.items.some(item => item.value === active)) ?? groups[0];

  const sectionByTitle = new Map(sections.map(section => [section.title, section]));
  const transit = asRecord(qizheng?.transit);
  const dashaObj = asRecord(qizheng?.dasha);
  const currentDasha = asRecord(dashaObj?.current);
  const mingGong = asRecord(qizheng?.mingGong);
  const zhangguo = asRecord(qizheng?.zhangguo);
  const readings = sectionByTitle.get('张果断语')?.rows ?? [];
  const patternGroups = Object.entries(asRecord(zhangguo?.patternsByCategory) ?? {});
  const rawPlanets = asBodyList(qizheng?.planets);
  const rawHouses: QizhengHouseItem[] = Array.isArray(qizheng?.houses) ? qizheng.houses : [];

  const handlePlanetRowClick = (label: string) => {
    if (!onSelectTarget) return;
    const short = KIN_PLANET_SHORT[label] || label.slice(0, 1);
    const def = MOIRA_PLANET_DEFS.find(d => d.label === short || d.fullName === label);
    const matched = rawPlanets.find(p => p.name === label || (p.name && KIN_PLANET_SHORT[p.name] === short));
    const lon = Number(matched?.longitude);
    const branchMatch = String(matched?.signChinese || '').match(/^([子丑寅卯辰巳午未申酉戌亥])/);
    onSelectTarget({
      kind: 'planet',
      id: def?.id || label,
      label: short,
      fullName: def?.fullName || matched?.name || label,
      isTransit: false,
      degree: Number.isFinite(lon) ? lon : null,
      coordinate: '黄经',
      branch: branchMatch?.[1] ?? null,
      mansion: matched?.mansionText || (matched?.mansionName ? `${matched.mansionName}宿` : null),
      motion: matched?.status || (matched?.retrograde ? '逆行' : '顺行'),
    });
  };

  const handlePalaceRowClick = (label: string) => {
    if (!onSelectTarget) return;
    const matched = rawHouses.find(h => h?.name === label || `${h?.branchName}宫` === label || label.includes(String(h?.name || '')));
    const branchMatch = String(matched?.branchName || label).match(/([子丑寅卯辰巳午未申酉戌亥])/);
    onSelectTarget({
      kind: 'palace',
      branch: branchMatch?.[1] || matched?.branchName || label.slice(0, 1),
      houseName: matched?.name || label,
      houseNumber: matched?.index !== undefined ? String(Number(matched.index) + 1) : undefined,
    });
  };

  const renderSection = (title: string) => {
    if (title === '星曜' && onSelectTarget) {
      return <KinSection
        key={title}
        title={title}
        rows={sectionByTitle.get(title)?.rows ?? []}
        selectedTarget={selectedTarget}
        onRowClick={(label) => handlePlanetRowClick(label)}
        isRowSelected={(label) => {
          if (selectedTarget?.kind !== 'planet') return false;
          const short = KIN_PLANET_SHORT[label] || label.slice(0, 1);
          return selectedTarget.label === short || selectedTarget.fullName === label;
        }}
      />;
    }
    if (title === '十二宫' && onSelectTarget) {
      return <KinSection
        key={title}
        title={title}
        rows={sectionByTitle.get(title)?.rows ?? []}
        selectedTarget={selectedTarget}
        onRowClick={(label) => handlePalaceRowClick(label)}
        isRowSelected={(label) => {
          if (selectedTarget?.kind !== 'palace') return false;
          return label.includes(selectedTarget.houseName) || label.includes(selectedTarget.branch);
        }}
      />;
    }
    return <KinSection key={title} title={title} rows={sectionByTitle.get(title)?.rows ?? []} />;
  };

  if (!contract && !fallbackSections) return <p className="xuanyu-guolao-moira-empty" role="status">
    {fallback ? `坚七政计算失败：${String(fallback.fallbackReason || fallback.reason || '')}` : '请填写时间与地点后排盘。'}
  </p>;

  return <div className="xuanyu-guolao-moira-panel qizheng-pro-panel qizheng-kin-panel">
    <div className="qizheng-tab-header qizheng-pro-tab-header">
      <div className="qizheng-pro-group-tablist">
        <InspectorTabStrip<string>
          aria-label="坚七政判读主类"
          variant="auto"
          shape="rounded"
          value={activeGroup?.key ?? groups[0]?.key ?? 'overview'}
          onValueChange={(key) => {
            const target = groups.find((g) => g.key === key);
            if (target?.items[0]) setSelected(target.items[0].value);
          }}
          items={groups.map((group) => {
            const isSingleLeaf = group.items.length === 1;
            return {
              value: group.key,
              label: group.label,
              id: isSingleLeaf ? `${id}-${group.items[0].value}-tab` : `${id}-group-${group.key}-tab`,
              controlsId: isSingleLeaf ? `${id}-${group.items[0].value}-panel` : undefined,
            };
          })}
        />
      </div>
    </div>

    <div className={`qizheng-deck-body-stack ${selectedTarget ? 'has-inspector' : ''}`}>
      <div className="qizheng-deck-body-base">
        <div className="qizheng-tab-content">
          {activeGroup && activeGroup.items.length > 1 && (
            <div className="qizheng-pane-subtabs qizheng-pro-subtabs">
              <InspectorTabStrip<KinLeafTab>
                aria-label="坚七政判读页签"
                variant="sub-segmented"
                value={active}
                onValueChange={setSelected}
                items={activeGroup.items.map((item) => ({
                  value: item.value,
                  label: item.label,
                  id: `${id}-${item.value}-tab`,
                  controlsId: `${id}-${item.value}-panel`,
                }))}
              />
            </div>
          )}
          <div
            id={`${id}-${active}-panel`}
            aria-labelledby={`${id}-${active}-tab`}
            aria-label={active}
            role="tabpanel"
            tabIndex={0}
          >
          {fallback && <p className="xuanyu-guolao-moira-empty" role="status">坚七政扩展数据暂缺：{String(fallback.reason || '')}。下方展示本命盘信息。</p>}
          {active === '概览' ? <>
            {renderSection('起盘')}
            {sectionByTitle.has('四柱') && renderSection('四柱')}
            {display.showMingGong !== false && mingGong && <>
              <KinSection title="命宫" rows={[
                { label: '地支', value: mingGong.branch }, { label: '宫位', value: mingGong.house },
                { label: '入命星', value: mingGong.planets },
              ]} />
              {Array.isArray(mingGong.items) && mingGong.items.map((item: { title: string; text: string }, index: number) =>
                <article key={`${item.title}-${index}`} className="xuanyu-guolao-moira-section">
                  <h3 className="xuanyu-guolao-moira-section-title">{item.title}</h3>
                  <p className="text-xy-text-secondary text-sm leading-relaxed">{item.text}</p>
                </article>)}
            </>}
          </> : active === '断语' ? <>
            <section className="xuanyu-guolao-moira-section">
              <h3 className="xuanyu-guolao-moira-section-title">张果断语</h3>
              {readings.length ? <div className="qizheng-patterns-list">
                {readings.map(({ label, value }, index) => {
                  const line = formatHumanValue(value);
                  const separator = line.indexOf('｜');
                  const type = separator > 0 ? line.slice(0, separator) : '';
                  const body = separator > 0 ? line.slice(separator + 1) : line;
                  return <article className="qizheng-pattern-card" key={`${label}-${index}`}>
                    <div className="qizheng-pattern-head qizheng-kin-pattern-head">
                      <div className="qizheng-kin-pattern-title">
                        {type && <span className="qizheng-level-tag">{type}</span>}
                        <strong>{label}</strong>
                      </div>
                      {onAskAi && (
                        <button
                          type="button"
                          className="qizheng-kin-ai-mini"
                          onClick={() => onAskAi(`请结合我的坚七政命盘，深入解读张果古籍断语「${label}${type ? `（${type}）` : ''}」：${body}`)}
                        >
                          <Sparkles size={11} aria-hidden="true" />
                          AI 深解
                        </button>
                      )}
                    </div>
                    <p className="qizheng-pattern-body">{body}</p>
                  </article>;
                })}
              </div> : <p className="xuanyu-guolao-moira-empty">暂无断语</p>}
            </section>
            {patternGroups.length > 0 && <KinSection title="格局目录" rows={patternGroups.map(([label, patterns]) => ({
              label, value: `${Array.isArray(patterns) ? patterns.length : 0} 条`,
            }))} />}
          </> : active === '年限' && currentDasha ? <KinSection title="年限" rows={(sectionByTitle.get('年限')?.rows ?? []).map(row =>
            row.label === '当前大限' ? { ...row, value: {
              宫位: currentDasha.palace_name, 地支: currentDasha.branch_name, 主星: currentDasha.lord,
              岁数: `${currentDasha.start_age}–${currentDasha.end_age} 岁`, 年份: `${currentDasha.start_year}–${currentDasha.end_year} 年`,
            } } : row)} />
            : active === '流时' && transit ? <KinSection title="流时" rows={(sectionByTitle.get('流时')?.rows ?? []).map(row =>
              row.label === '流时' ? { ...row, value: `${transit.year}-${String(transit.month).padStart(2, '0')}-${String(transit.day).padStart(2, '0')} ${String(transit.hour).padStart(2, '0')}:${String(transit.minute).padStart(2, '0')}` } : row)} />
            : active === '宿度' ? mansionSections.map(section => <KinSection key={section.title} {...section} />)
            : renderSection(active === '宫位' ? '十二宫' : active)}
          </div>
        </div>
      </div>

      {selectedTarget && !hideInspector && (
        <div className="qizheng-deck-inspector-layer">
          <QiZhengInspectorCard
            target={selectedTarget}
            mode="pro"
            onClose={() => onSelectTarget?.(null)}
            onAskAi={onAskAi}
          />
        </div>
      )}
    </div>
  </div>;
}
