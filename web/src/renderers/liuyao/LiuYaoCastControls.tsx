import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { FieldSelect } from "../../components/shared/FieldSelect";
import { Gua8, Gua64 } from "../../platform/liuyao/GuaConst.js";
import { createSharedPageSettingsStore } from "../../platform/sharedPageSettingsStore";
import { LiuYaoSelect } from "./LiuYaoSelect";

export const LIUYAO_LINE_NAMES = ["初", "二", "三", "四", "五", "上"];
const HEXAGRAMS = (Gua64 as Array<{ name: string; value: number[]; house: { name: string; elem: string } }>);
const HEXAGRAM_OPTIONS = [
  { value: -1, label: "请选择本卦", disabled: true },
  ...HEXAGRAMS.map((gua, value) => ({ value, label: `${gua.name} · ${gua.house.name}宫${gua.house.elem}`, shortLabel: gua.name })),
];
const TRIGRAMS = Gua8 as Array<{ name: string; elem?: string }>;

export const liuyaoMovingPreferences = createSharedPageSettingsStore<{ custom: number; number: number }>("xuanyu.liuyao.moving.v1", {
  custom: { label: "自定义动爻取法", def: -1, oneOf: [-1, -2, -3] },
  number: { label: "数字卦动爻取法", def: -1, oneOf: [-1, -2, -3] },
});

export function LiuYaoRailSection({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);
  return <details className="xy-liuyao-card xy-liuyao-rail-section xy-workbench-section" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="xy-liuyao-rail-summary">{title}</summary>
    <div className="xy-liuyao-rail-fields">{children}</div>
  </details>;
}

export function LiuYaoHexagramPicker({ index, moving, rolling, onPick, onToggle, onClear }: {
  index: number | null; moving: number[]; rolling: boolean;
  onPick: (lines: number[]) => void; onToggle: (position: number) => void; onClear: () => void;
}) {
  return <LiuYaoRailSection title="卦象与动爻" defaultOpen>
    <div className="xy-liuyao-picker">
      <FieldSelect ariaLabel="六十四卦" searchPlaceholder="搜索卦名或卦宫" searchable
        value={index ?? -1} options={HEXAGRAM_OPTIONS} onChange={value => {
          const gua = HEXAGRAMS[value];
          if (gua) onPick(gua.value);
        }} />
      <Button type="button" variant="outline" size="icon-sm" className="size-(--xy-settings-control-height) max-lg:size-(--xy-touch)"
        aria-label="清空卦象" title="清空卦象" disabled={index === null && !rolling} onClick={onClear}>
        <X className="size-4" aria-hidden="true" />
      </Button>
    </div>
    <fieldset className="xy-liuyao-line-toggles" aria-label="动爻选择">
      {LIUYAO_LINE_NAMES.map((name, indexInGua) => <label className="pd-checkbox-wrap" key={name}>
        <Checkbox aria-label={`${name}爻动`} disabled={index === null || rolling}
          checked={moving.includes(indexInGua + 1)} onCheckedChange={() => onToggle(indexInGua + 1)} />
        {name}爻
      </label>)}
    </fieldset>
  </LiuYaoRailSection>;
}

export function LiuYaoMovingSelect({ number = false, value, onChange }: { number?: boolean; value: number; onChange: (value: number) => void }) {
  return <div className="pd-tool-group">
    <span className="pd-label">动爻取法</span>
    <LiuYaoSelect aria-label={number ? "六爻数字卦动爻" : "六爻自定义动爻"}
      value={value === 0 ? -1 : value} onChange={next => onChange(Number(next))}>
      <option value={-1}>附加时辰决定动爻</option>
      <option value={-3}>{number ? "数字直接决定动爻" : "先天卦数直接决定动爻"}</option>
      <option value={-2}>附加一个随机数决定动爻</option>
      {LIUYAO_LINE_NAMES.map((name, index) => <option key={name} value={index + 1}>{name}爻</option>)}
    </LiuYaoSelect>
  </div>;
}

export function LiuYaoTrigramSelect({ label, value, onChange }: { label: "上卦" | "下卦"; value: number; onChange: (value: number) => void }) {
  return <div className="pd-tool-group">
    <span className="pd-label">{label}</span>
    <LiuYaoSelect aria-label={`六爻${label}`} value={value} onChange={next => onChange(Number(next))}>
      <option value={-1}>{`请选择${label}`}</option>
      {TRIGRAMS.map((gua, index) => <option key={gua.name} value={index}>{`${gua.name}${gua.elem ?? ""}`}</option>)}
    </LiuYaoSelect>
  </div>;
}
