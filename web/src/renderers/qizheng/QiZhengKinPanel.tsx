import { useEffect, useId, useState } from 'react';
import { TabNavigation } from '@/components/ui/tab-navigation';
import { registerAiSnapshot } from '../../ai/snapshotRegistry';
import { saveTechniqueSnapshot } from '../../ai/techniqueSnapshots';
import { buildKinAstroSnapshotText, buildQizhengkinSections } from '../../ai/original/eastern';
import { formatHumanValue } from '../../ai/original/eastern/humanValueFormat';
import { isQizhengkinContract } from './qizhengNatalNormalize';

type ResultSection = NonNullable<ReturnType<typeof buildQizhengkinSections>>['sections'][number];

function kinDetailFields(value: unknown): Array<[string, unknown]> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) return Object.entries(value);
  if (typeof value !== 'string') return null;
  // The solver serializes structured section rows as Chinese key/value pairs.
  const fields = value.split('；').map(part => /^\s*([\p{Script=Han}]{1,8})：(.+)$/u.exec(part));
  return fields.length > 1 && fields.every(match => match !== null)
    ? fields.map(match => [match![1], match![2]])
    : null;
}

function KinSection({ title, rows }: ResultSection) {
  return <section className="horosa-guolao-moira-section">
    <h3 className="horosa-guolao-moira-section-title">{title}</h3>
    {rows.length ? <dl className="horosa-guolao-moira-kv-grid">
      {rows.map(({ label, value }, index) => {
        const fields = kinDetailFields(value);
        return <div className={`horosa-guolao-moira-kv ${fields || label === '宿界' ? 'col-span-full' : ''}`} key={`${label}-${index}`}>
          <dt className={fields ? 'mb-1 text-xs font-semibold text-xy-text' : 'text-[11px] text-xy-text-secondary'}>{label}</dt>
          <dd>{fields ? <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-xy-border pt-1.5">
            {fields.map(([name, detail]) => <div className="min-w-0" key={name}>
              <dt className="text-[11px] text-xy-text-secondary">{name}</dt>
              <dd><strong>{formatHumanValue(detail)}</strong></dd>
            </div>)}
          </dl> : <strong className="whitespace-pre-line">{formatHumanValue(value)}</strong>}</dd>
        </div>;
      })}
    </dl> : <p className="horosa-guolao-moira-empty">暂无内容</p>}
  </section>;
}

export function QiZhengKinPanel({ result, display, snapshotSourceSignature }: {
  result: any;
  display: { showShensha?: boolean; showZhangguo?: boolean; showMingGong?: boolean };
  snapshotSourceSignature?: string;
}) {
  const id = useId();
  const [selected, setSelected] = useState('概览');
  const contract = isQizhengkinContract(result);
  const qizheng = contract ? result.qizheng : null;
  const fallback = !contract && result?.qizhengkinContract;
  const fallbackSections = fallback?.mode === 'natal-only' ? buildQizhengkinSections(result) : null;
  const sections: ResultSection[] = contract && Array.isArray(result.sections) ? result.sections : fallbackSections?.sections ?? [];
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
  const tabs = [
    '概览', '星曜', '宫位',
    qizheng && display.showShensha !== false && '神煞',
    qizheng && '年限',
    qizheng && display.showZhangguo !== false && '断语',
    qizheng?.transit && '流时', qizheng?.electional && '择日',
    mansionSections.length > 0 && '宿度',
  ].filter((tab): tab is string => typeof tab === 'string');
  const active = tabs.includes(selected) ? selected : '概览';
  const sectionByTitle = new Map(sections.map(section => [section.title, section]));
  const renderSection = (title: string) => <KinSection key={title} title={title} rows={sectionByTitle.get(title)?.rows ?? []} />;
  const transit = qizheng?.transit;
  const currentDasha = qizheng?.dasha?.current;
  const mingGong = qizheng?.mingGong;
  const readings = sectionByTitle.get('张果断语')?.rows ?? [];
  const patternGroups = Object.entries(qizheng?.zhangguo?.patternsByCategory ?? {});

  if (!contract && !fallbackSections) return <p className="horosa-guolao-moira-empty" role="status">
    {fallback ? `坚七政计算失败：${fallback.fallbackReason || fallback.reason}` : '请填写时间与地点后排盘。'}
  </p>;

  return <div className="horosa-guolao-moira-panel">
    <div className="qizheng-tab-header qizheng-kin-tab-header">
      <TabNavigation aria-label="坚七政判读页签" value={active} items={tabs.map(label => ({
        value: label, label, id: `${id}-${label}-tab`, controlsId: `${id}-${label}-panel`,
      }))} onValueChange={setSelected} />
    </div>
    {tabs.map(label => <div key={label} id={`${id}-${label}-panel`} aria-labelledby={`${id}-${label}-tab`}
      role="tabpanel" hidden={label !== active} tabIndex={label === active ? 0 : undefined} className="qizheng-tab-content">
      {label === active && <>
        {fallback && <p className="horosa-guolao-moira-empty" role="status">坚七政完整盘未取数：{fallback.reason}。下方为本命数据。</p>}
        {active === '概览' ? <>
          {renderSection('起盘')}
          {sectionByTitle.has('四柱') && renderSection('四柱')}
          {display.showMingGong !== false && mingGong && <>
            <KinSection title="命宫" rows={[
              { label: '地支', value: mingGong.branch }, { label: '宫位', value: mingGong.house },
              { label: '入命星', value: mingGong.planets },
            ]} />
            {Array.isArray(mingGong.items) && mingGong.items.map((item: { title: string; text: string }, index: number) =>
              <article key={`${item.title}-${index}`} className="horosa-guolao-moira-section">
                <h3 className="horosa-guolao-moira-section-title">{item.title}</h3>
                <p className="text-xy-text-secondary text-sm leading-relaxed">{item.text}</p>
              </article>)}
          </>}
        </> : active === '断语' ? <>
          <section className="horosa-guolao-moira-section">
            <h3 className="horosa-guolao-moira-section-title">张果断语</h3>
            {readings.length ? <div className="qizheng-patterns-list">
              {readings.map(({ label, value }, index) => {
                const line = formatHumanValue(value);
                const separator = line.indexOf('｜');
                const type = separator > 0 ? line.slice(0, separator) : '';
                return <article className="qizheng-pattern-card" key={`${label}-${index}`}>
                  <div className="qizheng-pattern-head">
                    {type && <span className="qizheng-level-tag">{type}</span>}
                    <strong>{label}</strong>
                  </div>
                  <p className="qizheng-pattern-body">{separator > 0 ? line.slice(separator + 1) : line}</p>
                </article>;
              })}
            </div> : <p className="horosa-guolao-moira-empty">暂无断语</p>}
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
      </>}
    </div>)}
  </div>;
}
