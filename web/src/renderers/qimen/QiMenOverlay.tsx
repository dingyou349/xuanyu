import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { FieldSelect } from "@/components/shared";
import {
  jiGanRows, tuiYanRows, TUIYAN_GONG_OPTIONS, TUIYAN_VIEW_OPTIONS,
  type QimenCellOverlayData, type QimenOverlayOptions, type QimenOverlayPan,
} from "@/platform/qimen/qimenOverlays";

const visibility = [{ value: 0, label: "不显示" }, { value: 1, label: "显示" }];

export function QiMenOverlayControls({ options, onOptionChange, fieldClassName, ariaLabelPrefix = "" }: {
  options: Partial<QimenOverlayOptions> & { school?: string; mixXing?: string };
  onOptionChange: <Key extends keyof QimenOverlayOptions>(key: Key, value: QimenOverlayOptions[Key]) => void;
  fieldClassName?: string;
  ariaLabelPrefix?: string;
}) {
  const view = options.tuiYanView || "off";
  const visibilityField = (key: "showJiGan" | "showTianQin", label: string) => (
    <FieldSelect label={label} ariaLabel={ariaLabelPrefix + label} className={fieldClassName} density="compact"
      value={options[key] ? 1 : 0} options={visibility} onChange={value => onOptionChange(key, value === 1)} />
  );
  return <>
    {options.school !== "飞盘" && visibilityField("showJiGan", "寄干")}
    {options.school !== "飞盘" && !(options.school === "混合" && options.mixXing === "fei") &&
      visibilityField("showTianQin", "天禽")}
    <FieldSelect label="推演显示" ariaLabel={ariaLabelPrefix + "推演显示"} className={fieldClassName} density="compact"
      value={view} options={TUIYAN_VIEW_OPTIONS} onChange={value => onOptionChange("tuiYanView", value)} />
    {view !== "off" && <FieldSelect label="推演用神宫" ariaLabel={ariaLabelPrefix + "推演用神宫"}
      className={fieldClassName} density="compact" value={options.tuiYanGong || "shigan"}
      options={TUIYAN_GONG_OPTIONS} onChange={value => onOptionChange("tuiYanGong", value)} />}
  </>;
}

export function QiMenCellOverlay({ cell }: { cell?: QimenCellOverlayData }) {
  const marks = [
    cell?.jiTianGan && { kind: "sky-stem", text: "天寄 " + cell.jiTianGan },
    cell?.jiDiGan && { kind: "earth-stem", text: "地寄 " + cell.jiDiGan },
    cell?.tianQin && { kind: "tian-qin", text: "天禽" },
    ...(cell?.tuiYanTags || []).map(text => ({ kind: "deduction", text })),
  ].filter((mark): mark is { kind: string; text: string } => Boolean(mark));
  if (!marks.length) return null;
  return <span data-qimen-overlay="cell" className="flex max-w-full flex-wrap items-center justify-center gap-x-1 gap-y-0.5">
    {marks.map(({ text, kind }) => <span key={kind + text} data-qimen-overlay-mark={kind}
      className="whitespace-nowrap rounded-xs bg-xy-accent-soft px-0.5 text-[0.68rem] font-semibold leading-tight text-xy-accent">
      {text === "用" ? "用神" : text}
    </span>)}
  </span>;
}

export function QiMenOverlayCards({ pan }: { pan?: QimenOverlayPan | null }) {
  const placements = jiGanRows(pan?.jiGan);
  const deduction = tuiYanRows(pan?.tuiYan);
  const rows = (items: [string, string][]) => items.map(([label, value]) => <KeyValueRow as="div" key={label} label={label} value={value} />);
  return <>
    {deduction && <InspectorSection title={deduction.title}>
      <dl>{rows(deduction.rows)}</dl>
      {deduction.note && <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">{deduction.note}</p>}
    </InspectorSection>}
    {placements.length > 0 && <InspectorSection title="寄干 · 天禽"><dl>{rows(placements)}</dl></InspectorSection>}
  </>;
}
