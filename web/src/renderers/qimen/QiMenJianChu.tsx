import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { FieldSelect } from "@/components/shared";
import { cn } from "@/design/cn";
import { jianChuText, type JianChuChart, type JianChuMark } from "@/platform/calendar/jianChu";

const visibility = [{ value: 0, label: "不显示" }, { value: 1, label: "显示" }];
const tones = { good: "text-xy-success", bad: "text-xy-danger", neutral: "text-xy-text-secondary" };

export function QiMenJianChuField({ show, onChange, ariaLabelPrefix = "" }: {
  show: boolean;
  onChange: (show: boolean) => void;
  ariaLabelPrefix?: string;
}) {
  return <FieldSelect label="十二建星" ariaLabel={`${ariaLabelPrefix}十二建星`} value={show ? 1 : 0}
    options={visibility} onChange={value => onChange(value === 1)} density="compact" />;
}

export function QiMenJianChuMark({ item }: { item: JianChuMark }) {
  return <span title={item.title} data-jianchu={item.jx} data-jianchu-day={item.isDay || undefined}
    className={cn("inline-flex items-center whitespace-nowrap rounded-xs text-[0.88em] leading-none",
      tones[item.jx], item.isDay && "outline outline-current")}>
    {item.name}
  </span>;
}

export function QiMenJianChuCard({ value }: { value?: Pick<JianChuChart, "day" | "hour"> | null }) {
  if (!value?.day && !value?.hour) return null;
  return <InspectorSection title="十二建星">
    <KeyValueRow label="日值" value={jianChuText(value.day)} />
    <KeyValueRow label="时值" value={jianChuText(value.hour)} />
    <p className="m-0 text-xs text-xy-text-secondary">日值从节气月建起算，交节当天采用新月建。时值从日支起算。</p>
  </InspectorSection>;
}
