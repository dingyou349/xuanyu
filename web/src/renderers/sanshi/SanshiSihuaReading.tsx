import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { FieldSelect } from "@/components/shared";
import { buildDaxianItems, buildLiunianItems } from "../ziwei/ziweiLuck";

export interface SanshiSihuaSelection {
  daxianIdx: number;
  liunianIdx: number;
}

export function SanshiSihuaReading({ body, chart, selection, onChange }: {
  body: string;
  chart: unknown;
  selection: SanshiSihuaSelection;
  onChange: (value: SanshiSihuaSelection) => void;
}) {
  const daxianOptions = buildDaxianItems(chart);
  const liunianOptions = buildLiunianItems(chart, daxianOptions[selection.daxianIdx] ?? null);
  const lines = body.split("\n").filter(line => line.trim());

  return <section className="sanshi-deck-panel" aria-label="三式分论·紫微四化">
    {lines.map((line, index) => {
      const match = /^◆ (生年四化|大运四化|流年四化)（(.*?)）：(.+)$/.exec(line);
      if (!match) return <p className="sanshi-reading-text text-xy-text-secondary" key={index}>{line}</p>;
      const [, title, period, fields] = match;
      const control = title === "大运四化" ? <FieldSelect ariaLabel="三式四化大运" value={selection.daxianIdx}
        options={daxianOptions.map((item, value) => ({ value, label: `${item.top}　${item.sub}` }))}
        onChange={daxianIdx => onChange({ daxianIdx, liunianIdx: 0 })} />
        : title === "流年四化" ? <FieldSelect ariaLabel="三式四化流年" value={selection.liunianIdx}
          options={liunianOptions.map((item, value) => ({ value, label: `${item.top}　${item.sub}` }))}
          onChange={liunianIdx => onChange({ ...selection, liunianIdx })} /> : null;
      return <InspectorSection title={title} description={control ? undefined : period} key={title}>
        {control}
        <div className="sanshi-info-grid sanshi-pair-grid">
          {fields.split("；").map(field => <KeyValueRow key={field} layout="stacked" label={field.charAt(0)} value={field.slice(1)} />)}
        </div>
      </InspectorSection>;
    })}
  </section>;
}
