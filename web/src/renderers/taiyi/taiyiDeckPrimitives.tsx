import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "../../components/workbench/InspectorSection";
import * as Shuli from "../../platform/taiyi/taiyiShuli.js";
import { formatTaiyiDisplayValue } from "./TaiyiBoardSvg";
import { displayText, type TaiyiSectionRow } from "./taiyiTypes";

export function Kv({
  label,
  value,
  stacked = false,
  className,
}: {
  label: string;
  value: unknown;
  stacked?: boolean;
  className?: string;
}) {
  const text = displayText(value);
  const fullWidth = stacked || label.length > 12 || text.length > 20 || text.includes("\n");
  return <KeyValueRow label={label} value={text} layout={fullWidth ? "stacked" : "inline"} className={className} />;
}

export function ShuliTags({ tags }: { tags?: unknown }) {
  if (!Array.isArray(tags) || tags.length === 0) {
    return (
      <span className="taiyi-native-tag" data-tone="neutral">
        暂无数据
      </span>
    );
  }
  return (
    <span className="taiyi-native-tag-list">
      {tags.map((tag, index) => {
        const text = String(tag);
        const tone = typeof Shuli.shuliTone === "function" ? String(Shuli.shuliTone(text)) : "neutral";
        return (
          <span key={`${text}-${index}`} className="taiyi-native-tag" data-tone={tone}>
            {text}
          </span>
        );
      })}
    </span>
  );
}

export function CalcRow({
  label,
  value,
  tags,
  metric = false,
}: {
  label: string;
  value: unknown;
  tags?: unknown;
  metric?: boolean;
}) {
  return (
    <KeyValueRow
      label={label}
      value={
        <span className={metric ? "taiyi-native-metric-value" : "flex flex-wrap items-start gap-1.5"}>
          <strong>{displayText(value)}</strong>
          <ShuliTags tags={tags} />
        </span>
      }
    />
  );
}

export function PalaceOccupants({ items, empty }: { items: unknown; empty: string }) {
  if (!Array.isArray(items) || items.length === 0) return <span className="text-xy-text-muted">{empty}</span>;
  return (
    <>
      {items.map((item, index) => (
        <span className="inline-block max-w-full" key={`${String(item)}-${index}`}>
          {String(item ?? "")}
          {index < items.length - 1 && "、"}
        </span>
      ))}
    </>
  );
}

export function SectionCard({
  title,
  rows,
  compact = false,
  lead = false,
  listFields = [],
}: {
  title: string;
  rows?: TaiyiSectionRow[];
  compact?: boolean;
  lead?: boolean;
  listFields?: readonly string[];
}) {
  if (!rows?.length) return null;
  return (
    <InspectorSection title={title} className={lead ? "taiyi-native-lead" : undefined}>
      <div className={compact ? "taiyi-native-field-grid" : "taiyi-native-fields"}>
        {rows.map((row, index) => {
          const label = displayText(row.label);
          const value = formatTaiyiDisplayValue(row.value);
          const key = `${String(row.sourceKey ?? row.label)}-${index}`;
          const entries = listFields.includes(label) ? value.split("、") : [];
          if (entries.length > 1 && entries.every(Boolean)) {
            return (
              <KeyValueRow
                key={key}
                label={label}
                layout="stacked"
                value={
                  <ul className="taiyi-native-entry-grid" role="list">
                    {entries.map((entry, itemIndex) => (
                      <li key={`${entry}-${itemIndex}`}>{entry}</li>
                    ))}
                  </ul>
                }
              />
            );
          }
          if (compact && label.length <= 7 && value.length <= 12) {
            return <KeyValueRow key={key} label={label} value={value} layout="stacked" />;
          }
          return <Kv key={key} label={label} value={value} className={compact ? "col-span-full" : undefined} />;
        })}
      </div>
    </InspectorSection>
  );
}
