import { FieldRow } from "../../components/shared/FieldLayout";
import React from "react";
import { TextInput } from "../../components/shared";
export const TIEBAN_KE_LABELS = ["初刻","二刻","三刻","四刻","五刻","六刻","七刻","八刻","九刻","十刻","十一刻","十二刻"];
export const tiebanKeIndex = (value: string) => TIEBAN_KE_LABELS.indexOf(value) + 1 || Number(value) || 1;
export const TIEBAN_WITNESS_YEAR_MAX = 16799;
export const TIEBAN_WITNESS_YEAR_ERROR = `亲属年份须在 1 至 ${TIEBAN_WITNESS_YEAR_MAX} 之间，留空表示未知。`;
export const TIEBAN_WITNESS_YEAR_FIELDS = [
  ["fatherBirthYear", "父亲生年"],
  ["fatherDeathYear", "父亲卒年"],
  ["motherBirthYear", "母亲生年"],
  ["motherDeathYear", "母亲卒年"],
] as const;
export const TIEBAN_WITNESS_FIELDS = [...TIEBAN_WITNESS_YEAR_FIELDS, ["siblingsInfo", "兄弟信息"], ["maritalStatus", "婚姻状况"], ["childrenInfo", "子女信息"]] as const;
export type TiebanMainSettings = Record<"startAge" | "dayunSteps" | typeof TIEBAN_WITNESS_FIELDS[number][0], string>;
export function readTiebanMainSettings(options: Record<string, unknown>): TiebanMainSettings {
  return {startAge:String(options.startAge ?? 0),dayunSteps:String(options.dayunSteps ?? 8),...Object.fromEntries(TIEBAN_WITNESS_FIELDS.map(([k])=>[k,String(options[k] ?? "")]))} as TiebanMainSettings;
}
export function tiebanMainOptions(settings: TiebanMainSettings): {options: Record<string,string|number>; error: string} {
  const options: Record<string,string|number> = {};
  for (const [key,value] of Object.entries(settings)) {
    const text=value.trim();
    if (key === "startAge" || key === "dayunSteps" || key.endsWith("Year")) {
      const min=key === "startAge" ? 0 : 1;
      const max=key === "startAge" ? 120 : key === "dayunSteps" ? 12 : TIEBAN_WITNESS_YEAR_MAX;
      if (!text && key.endsWith("Year")) continue;
      const number=Number(text);
      if (!/^\d+$/.test(text) || !Number.isInteger(number) || number < min || number > max) return {options:{},error:key.endsWith("Year") ? TIEBAN_WITNESS_YEAR_ERROR : "起运年龄须在0至120岁，大运步数须在1至12之间。"};
      options[key]=number;
    } else if (text) options[key]=text;
  }
  return {options,error:""};
}
export function TiebanMainOptions({settings,setSettings,method}: {settings:TiebanMainSettings;setSettings:React.Dispatch<React.SetStateAction<TiebanMainSettings>>;method?:string}) {
  const field = ([key, label]: readonly [keyof TiebanMainSettings, string]) => {
    const witnessYear = key.endsWith("Year");
    return <FieldRow key={key} label={label} htmlFor={`tieban-${key}`}>
      <TextInput
        id={`tieban-${key}`}
        type={witnessYear || key === "startAge" || key === "dayunSteps" ? "number" : "text"}
        min={witnessYear ? 1 : undefined}
        max={witnessYear ? TIEBAN_WITNESS_YEAR_MAX : undefined}
        step={witnessYear ? 1 : undefined}
        disabled={method === "算盘打数" && witnessYear}
        value={settings[key]}
        onChange={event => setSettings(prev => ({ ...prev, [key]: event.target.value }))}
      />
    </FieldRow>;
  };
  return <>
    <div className="shusuan-options-pair shusuan-options-pair--short">
      {field(["startAge", "起运年龄"])}{field(["dayunSteps", "大运步数"])}
    </div>
    <div className="shusuan-options-pair shusuan-options-pair--short">{TIEBAN_WITNESS_YEAR_FIELDS.map(field)}</div>
    {TIEBAN_WITNESS_FIELDS.slice(TIEBAN_WITNESS_YEAR_FIELDS.length).map(field)}
  </>;
}

export function readTiebanFrameworkSettings(options: Record<string, unknown>) {
  const school=options.tiebanSchool === "north" || String(options.tiebanSchool).includes("北") ? "北派(中州)" : "南派(岭南)";
  const systems: Record<string,string> = {qing8:"清八刻",ming100:"明百刻",dou12:"十二刻斗宫"};
  const keSystem=systems[String(options.tiebanKeSystem)] || String(options.tiebanKeSystem || "清八刻");
  const index=tiebanKeIndex(String(options.tiebanKe ?? "初刻"));
  const ke=index >= 1 && index <= (keSystem === "十二刻斗宫" ? 12 : 8) ? TIEBAN_KE_LABELS[index-1]! : "初刻";
  const twins: Record<string,string> = {off:"不分",shang:"上分",zhong:"中分",xia:"下分"};
  return {school,keSystem,ke,twinFen:twins[String(options.tiebanTwinFen)] || String(options.tiebanTwinFen || "不分"),
    adopted:options.tiebanGuofang === true || options.tiebanGuofang === 1 || options.tiebanGuofang === "1"};
}
