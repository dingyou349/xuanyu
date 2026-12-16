import type React from "react";
import { FieldSelect, TextInput } from "../../components/shared";
import { DadingOptions, type DadingSettings } from "./DadingOptions";
import { XinyiOptions, type XinyiSettings } from "./XinyiOptions";

export interface ZhengchuanOptionsSectionProps {
  dateStr: string;
  zhengchuanSchool: string;
  setZhengchuanSchool: (s: string) => void;
  zhengchuanAskGz: string;
  setZhengchuanAskGz: (s: string) => void;
  zhengchuanFatherAge: string;
  setZhengchuanFatherAge: (s: string) => void;
  zhengchuanMotherAge: string;
  setZhengchuanMotherAge: (s: string) => void;
  zhengchuanYuan: string;
  setZhengchuanYuan: (s: string) => void;
  liuqinHour: string;
  setLiuqinHour: (s: string) => void;
  birthHourBranch: string;
  liuqinEnv: string;
  setLiuqinEnv: (s: string) => void;
  dadingSettings?: DadingSettings;
  setDadingSettings?: React.Dispatch<React.SetStateAction<DadingSettings>>;
  xinyiSettings?: XinyiSettings;
  setXinyiSettings?: React.Dispatch<React.SetStateAction<XinyiSettings>>;
}

export function ZhengchuanOptionsSection({
  dateStr,
  zhengchuanSchool,
  setZhengchuanSchool,
  zhengchuanAskGz,
  setZhengchuanAskGz,
  zhengchuanFatherAge,
  setZhengchuanFatherAge,
  zhengchuanMotherAge,
  setZhengchuanMotherAge,
  zhengchuanYuan,
  setZhengchuanYuan,
  liuqinHour,
  setLiuqinHour,
  birthHourBranch,
  liuqinEnv,
  setLiuqinEnv,
  dadingSettings,
  setDadingSettings,
  xinyiSettings,
  setXinyiSettings,
}: ZhengchuanOptionsSectionProps) {
  const effectiveLiuqinHour = liuqinHour || birthHourBranch;
  const liuqinDay = !effectiveLiuqinHour || "卯辰巳午未申".includes(effectiveLiuqinHour);
  const liuqinNight = !effectiveLiuqinHour || !liuqinDay;
  const liuqinSkyOptions = [
    { value: "", label: "（按时辰取首项）" },
    ...(liuqinDay ? [{ value: "晴", label: "晴" }, { value: "陰", label: "阴" }] : []),
    ...(liuqinNight ? [{ value: "明", label: "明（见月光）" }, { value: "晦", label: "晦（无月光）" }] : []),
    { value: "雨", label: "雨" },
    { value: "雪", label: "雪" },
  ];

  return (
    <>
      <FieldSelect
        label="正传流派"
        value={zhengchuanSchool}
        onChange={(s) => setZhengchuanSchool(s)}
        options={[
          { value: "tieban", label: "铁板神数" },
          { value: "shaozi", label: "邵子神数" },
          { value: "dading", label: "大定神数" },
          { value: "liuqin", label: "六亲属相姓氏断" },
          { value: "xinyi", label: "铁算心易（查询）" },
        ]}
      />
      {zhengchuanSchool === "tieban" && (
        <label className="nanji-number-field">
          <span className="shusuan-field-label">求测时辰（干支，留空取本人时柱）</span>
          <TextInput
            aria-label="求测时辰（干支，留空取本人时柱）"
            value={zhengchuanAskGz}
            maxLength={2}
            onChange={(event) => setZhengchuanAskGz(event.target.value)}
          />
        </label>
      )}
      {zhengchuanSchool === "shaozi" && (
        <>
          <div className="shusuan-options-pair shusuan-options-pair--short">
            <label className="nanji-number-field">
              <span className="shusuan-field-label">父生我时年龄</span>
              <TextInput
                aria-label="父生我时年龄"
                type="number"
                min={12}
                max={99}
                step={1}
                value={zhengchuanFatherAge}
                onChange={(event) => setZhengchuanFatherAge(event.target.value)}
              />
            </label>
            <label className="nanji-number-field">
              <span className="shusuan-field-label">母生我时年龄</span>
              <TextInput
                aria-label="母生我时年龄"
                type="number"
                min={12}
                max={99}
                step={1}
                value={zhengchuanMotherAge}
                onChange={(event) => setZhengchuanMotherAge(event.target.value)}
              />
            </label>
          </div>
          <FieldSelect
            label="元运（先天命卦余五特例）"
            value={zhengchuanYuan}
            onChange={setZhengchuanYuan}
            options={[
              { value: "shang", label: "上元" },
              { value: "zhong", label: "中元" },
              { value: "xia", label: "下元" },
            ]}
          />
        </>
      )}
      {zhengchuanSchool === "dading" && dadingSettings && setDadingSettings && (
        <DadingOptions birthDate={dateStr} settings={dadingSettings} setSettings={setDadingSettings} />
      )}
      {zhengchuanSchool === "liuqin" && (
        <>
          <FieldSelect
            label="演算时辰（留空取本人时支）"
            value={liuqinHour}
            onChange={(next) => {
              setLiuqinHour(next);
              setLiuqinEnv("");
            }}
            options={[
              { value: "", label: "（取本人时支）" },
              ...Array.from("子丑寅卯辰巳午未申酉戌亥", (zhi) => ({
                value: zhi,
                label: `${zhi} 时（${"卯辰巳午未申".includes(zhi) ? "白天·天四象" : "昼夜·地四象"}）`,
              })),
            ]}
          />
          <FieldSelect
            label="演算时天象"
            value={liuqinSkyOptions.some((option) => option.value === liuqinEnv) ? liuqinEnv : ""}
            onChange={setLiuqinEnv}
            options={liuqinSkyOptions}
          />
        </>
      )}
      {zhengchuanSchool === "xinyi" && xinyiSettings && setXinyiSettings && (
        <XinyiOptions settings={xinyiSettings} setSettings={setXinyiSettings} />
      )}
    </>
  );
}
