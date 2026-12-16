import React, { useId } from "react";
import { TextInput, FieldSelect } from "../../components/shared";

export interface BeijiSettings {
  beijiKeMode: string;
  beijiKe: number;
  beijiLookupCode: string;
  beijiKeyword: string;
}

export function readBeijiSettings(source: Record<string, unknown>): BeijiSettings {
  const ke = Number(source.beijiKe);
  return {
    beijiKeMode: source.beijiKeMode === "manual" ? "manual" : "auto",
    beijiKe: Number.isInteger(ke) && ke >= 1 && ke <= 8 ? ke : 1,
    beijiLookupCode: String(source.beijiLookupCode ?? "").replace(/\D/g, "").slice(0, 4),
    beijiKeyword: String(source.beijiKeyword ?? ""),
  };
}

export function BeijiOptions({ settings, setSettings }: {
  settings: BeijiSettings; setSettings: React.Dispatch<React.SetStateAction<BeijiSettings>>;
}) {
  const id = useId();
  const update = <K extends keyof BeijiSettings>(key: K, value: BeijiSettings[K]) =>
    setSettings((current) => ({ ...current, [key]: value }));
  const labels = ["初一刻", "初二刻", "初三刻", "初四刻", "正一刻", "正二刻", "正三刻", "正四刻"];
  return <>
    <FieldSelect label="刻法" value={settings.beijiKeMode} onChange={(value) => update("beijiKeMode", value)}
      options={[{ value:"auto", label:"自动换算" }, { value:"manual", label:"手动指定" }]} />
    {settings.beijiKeMode === "manual" && <FieldSelect label="刻" value={settings.beijiKe} onChange={(value) => update("beijiKe", value)}
      options={labels.map((label, index) => ({ value:index + 1, label }))} />}
    <div className="nanji-number-field"><label htmlFor={`${id}-code`}>条文码</label>
      <TextInput id={`${id}-code`} value={settings.beijiLookupCode} maxLength={4} placeholder="如：1111"
        onChange={(event) => update("beijiLookupCode", event.target.value.replace(/\D/g, "").slice(0, 4))} /></div>
    <div className="nanji-number-field" title="至少两字才检索，单字不检索"><label htmlFor={`${id}-keyword`}>关键词{settings.beijiKeyword.trim().length === 1 ? "（须 ≥2 字）" : ""}</label>
      <TextInput id={`${id}-keyword`} value={settings.beijiKeyword} maxLength={256} placeholder="如：属鼠、再婚（至少两字）"
        onChange={(event) => update("beijiKeyword", event.target.value)} /></div>
  </>;
}
