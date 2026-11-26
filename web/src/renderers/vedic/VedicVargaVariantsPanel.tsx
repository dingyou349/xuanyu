import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import React from 'react';
import { XQSelect } from '../../components/xq-ui';

type Props = {
  jyotish: any;
  chartParams?: Record<string, any>;
  onRecalculate?: (patch: Record<string, any>) => void;
};

function parseVariants(raw: unknown): Record<string, string> {
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : {};
  } catch { return {}; }
}

export function VedicVargaVariantsPanel({ jyotish, chartParams, onRecalculate }: Props) {
  const data = jyotish?.vargaVariants;
  const charts: any[] = data?.available === true && Array.isArray(data.charts) ? data.charts : [];
  if (!charts.length) return <ResultFeedback className="horosa-india-card-note" status={<>本次排盘未返回分盘流派对照。</>} />;
  const current = { ...Object.fromEntries(charts.filter(chart => chart.selected && chart.selected !== 'standard')
    .map(chart => [String(chart.chartnum), chart.selected])), ...parseVariants(chartParams?.vargaVariant) };
  const select = (chartnum: number, value: string) => {
    const variants = { ...current };
    if (value === 'standard') delete variants[String(chartnum)];
    else variants[String(chartnum)] = value;
    onRecalculate?.({ vargaVariant: JSON.stringify(variants) });
  };
  return <div className="horosa-india-stack" data-testid="vedic-varga-variants">
    <div className="horosa-india-card-note">各流派均以本命 D1 经度计算；选择流派后重新排盘。</div>
    {charts.map(chart => <SharedCard as="div" size="sm" className={`${INFO_CARD} horosa-info-card`} key={chart.key}>
      <SharedSectionHeader title={<>{chart.label}</>} titleAs="h3" titleClassName="horosa-info-card-title" />
      <XQSelect label={`D${chart.chartnum} 分盘流派`}
          value={current[String(chart.chartnum)] ?? chart.selected ?? 'standard'}
          disabled={!onRecalculate} onChange={value => select(chart.chartnum, value)}
          options={(Array.isArray(chart.variants) ? chart.variants : []).map((variant: any) => ({ value: variant.key, label: variant.label }))} />
      
        <SharedTable density="compact" containerProps={{"style":{ overflowX: 'auto' }}} className="horosa-india-shad-table">
          <thead><tr><th>星曜</th>{(chart.variants ?? []).map((variant: any) => <th key={variant.key}>{variant.label}</th>)}</tr></thead>
          <tbody>{(Array.isArray(chart.planets) ? chart.planets : []).map((row: any) =>
            <tr key={row.planet} data-testid={`varga-variant-${chart.key}-${row.planet}`}>
              <td>{row.planet}{row.differs ? ' · 有异' : ''}</td>
              {(Array.isArray(row.cells) ? row.cells : []).map((cell: any, index: number) => <td key={cell?.variant ?? index}>{cell?.signLabel ?? cell?.sign ?? '—'}</td>)}
            </tr>)}</tbody>
        </SharedTable>
      
    </SharedCard>)}
  </div>;
}
