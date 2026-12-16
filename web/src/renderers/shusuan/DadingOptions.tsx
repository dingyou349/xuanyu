import { Button } from "@/components/ui/button";
import { useState } from "react";
import { TextInput } from "../../components/shared";
import { dadingYearBounds, type DadingSettings } from "../../platform/shusuan/zhengchuanValidation";

export type { DadingSettings } from "../../platform/shusuan/zhengchuanValidation";
export function readDadingSettings(options: Record<string, unknown>): DadingSettings {
  return {
    year: String(options.zhengchuanDadingYear ?? ""), age: String(options.zhengchuanDadingAge ?? ""),
    dayun: String(options.zhengchuanDadingDayun ?? ""), xiaoyun: String(options.zhengchuanDadingXiaoyun ?? ""),
    suijun: String(options.zhengchuanDadingSuijun ?? ""),
  };
}
export function DadingOptions({ settings, setSettings, birthDate = "" }: {
  settings: DadingSettings; setSettings: React.Dispatch<React.SetStateAction<DadingSettings>>; birthDate?: string;
}) {
  const [open, setOpen] = useState(false);
  const yearBounds = dadingYearBounds(birthDate);
  const field = (key: keyof DadingSettings, label: string, numeric = false) => <label className="nanji-number-field" key={key}>
    <span className="shusuan-field-label">{label}</span><TextInput aria-label={label} type={numeric ? "number" : "text"}
      value={settings[key]} {...(numeric ? { min: key === "year" ? yearBounds?.min ?? 1 : 1,
        max: key === "year" ? yearBounds?.max : 120, step: 1 } : { maxLength: 2 })}
      onChange={(event) => setSettings((old) => ({ ...old, [key]: event.target.value }))} />
  </label>;
  return <>
    {field("year", "所推流年（余者自出）", true)}
    <p className="nanji-note">{yearBounds ? "择一年后，虚岁、大运、小运、岁君取自八字推运表；留空时取本命柱。" : "先定生辰，方可推年。"}</p>
    <Button size="sm" aria-expanded={open} onClick={() => setOpen(!open)} variant="outline" type="button">手订七位</Button>
    {open && <>{field("age", "虚岁（留空自出）", true)}{field("dayun", "大运（干支）")}
      {field("xiaoyun", "小运（干支）")}{field("suijun", "岁君（干支）")}</>}
  </>;
}
