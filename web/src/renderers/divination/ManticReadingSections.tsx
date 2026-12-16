import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { object } from "../../utils/resultValue";

export function ManticReadingSections({ sections, format }: {
  sections: Array<{ title?: unknown; rows?: unknown }>;
  format: (value: unknown) => string;
}) {
  if (!sections.length) return <p className="wangji-empty">暂无数据</p>;
  return <div className="wangji-info-cards">
    {sections.map(({ title, rows }, index) => <InspectorSection key={index} title={format(title)} className="classical-mantic-section">
      {Array.isArray(rows) && rows.map((entry, rowIndex) => {
        const row = object(entry);
        return <KeyValueRow key={rowIndex} label={format(row.label)} value={format(row.value)} />;
      })}
    </InspectorSection>)}
  </div>;
}
