import { ResultFeedback } from "@/components/ui/feedback";
import { Table as SharedTable } from "@/components/ui/table";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import React from 'react';
import { FieldSelect } from '../../components/shared';
import { parseIndiaVariantObject } from './vedicChartDisplay';
import { asRecord, asRecordArray, asString, type VedicFields } from './vedicTypes';

type Props = {
  jyotish: unknown;
  chartParams?: VedicFields;
  onRecalculate?: (patch: { vargaVariant: string }) => void;
};

export function VedicVargaVariantsPanel({ jyotish, chartParams, onRecalculate }: Props) {
  const data = asRecord(asRecord(jyotish)?.vargaVariants);
  const charts = data?.available === true ? asRecordArray(data.charts) : [];
  if (!charts.length) return <ResultFeedback className="xuanyu-india-card-note" status={<>本次排盘未返回分盘流派对照。</>} />;
  const current: Record<string, string> = {};
  for (const chart of charts) {
    const selected = asString(chart.selected);
    if (selected && selected !== 'standard' && chart.chartnum != null) {
      current[String(chart.chartnum)] = selected;
    }
  }
  for (const [key, value] of Object.entries(parseIndiaVariantObject(chartParams?.vargaVariant))) {
    if (typeof value === 'string') current[key] = value;
  }
  const select = (chartnum: number, value: string) => {
    const variants = { ...current };
    if (value === 'standard') delete variants[String(chartnum)];
    else variants[String(chartnum)] = value;
    onRecalculate?.({ vargaVariant: JSON.stringify(variants) });
  };
  return <div className="xuanyu-india-stack" data-testid="vedic-varga-variants">
    <div className="xuanyu-india-card-note">各流派均以本命 D1 经度计算；选择流派后重新排盘。</div>
    {charts.map(chart => {
      const chartKey = String(chart.key ?? '');
      const chartnum = Number(chart.chartnum);
      const variants = asRecordArray(chart.variants);
      const planets = asRecordArray(chart.planets);
      return <SharedCard as="div" size="sm" className={`${INFO_CARD} xuanyu-info-card`} key={chartKey}>
        <SharedSectionHeader title={<>{String(chart.label ?? '')}</>} titleAs="h3" titleClassName="xuanyu-info-card-title" />
        <FieldSelect label={`D${chartnum} 分盘流派`}
          value={current[String(chartnum)] ?? asString(chart.selected) ?? 'standard'}
          disabled={!onRecalculate} onChange={value => select(chartnum, String(value))}
          options={variants.map((variant) => ({ value: String(variant.key ?? ''), label: String(variant.label ?? '') }))} />

        <SharedTable density="compact" containerProps={{ style: { overflowX: 'auto' } }} className="xuanyu-india-shad-table">
          <thead><tr><th>星曜</th>{variants.map((variant) => <th key={String(variant.key ?? '')}>{String(variant.label ?? '')}</th>)}</tr></thead>
          <tbody>{planets.map((row) => {
            const planet = String(row.planet ?? '');
            const cells = asRecordArray(row.cells);
            return <tr key={planet} data-testid={`varga-variant-${chartKey}-${planet}`}>
              <td>{planet}{row.differs ? ' · 有异' : ''}</td>
              {cells.map((cell, index) => <td key={String(cell.variant ?? index)}>{String(cell.signLabel ?? cell.sign ?? '—')}</td>)}
            </tr>;
          })}</tbody>
        </SharedTable>

      </SharedCard>;
    })}
  </div>;
}
