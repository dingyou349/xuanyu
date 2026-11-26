import { TiebanMainOptions, TIEBAN_KE_LABELS, tiebanKeIndex, type TiebanMainSettings } from "./TiebanOptions";
import { BirthGenderControl, CivilTimeGroup, CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { DivinationTimeField, type DivinationMoment } from "../horary/DivinationTimeField";
import { Button } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React from "react";
import { XQInput, XQSegmentedControl, XQSelect, XQSwitch } from "../../components/xq-ui";
import { TECHNIQUE_CONFIG, type ShuSuanSchool } from "./shusuanConstants";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { shiftAstroCivilTime, type AstroCivilStep } from "../astroSettings/astroCivilStep";
import { NanjiOptions, type NanjiSettings } from "./NanjiOptions";
import { ChunziOptions, type ChunziSettings } from "./ChunziOptions";
import { BeijiOptions, type BeijiSettings } from "./BeijiOptions";
import { HeluoOptions, type HeluoSettings } from "./HeluoOptions";
import { DadingOptions, type DadingSettings } from "./DadingOptions";
import { XinyiOptions } from "./XinyiOptions";

export interface ShuSuanOptionsPanelProps {
  activeSchool?: ShuSuanSchool;
  zone?: string;
  dateStr?: string;
  setDateStr?: (d: string) => void;
  timeStr?: string;
  setTimeStr?: (t: string) => void;
  onMomentChange?: (moment: DivinationMoment) => void;
  gender: "male" | "female";
  setGender: (g: "male" | "female") => void;
  ke?: string;
  setKe?: (k: string) => void;
  useKey?: boolean;
  setUseKey?: (u: boolean) => void;
  pillarOverride?: boolean;
  pillarOverrideError?: string;
  setPillarOverride?: (o: boolean) => void;
  overridePillars?: {
    year: string;
    month: string;
    day: string;
    hour: string;
  };
  setOverridePillars?: React.Dispatch<
    React.SetStateAction<{
      year: string;
      month: string;
      day: string;
      hour: string;
    }>
  >;
  tiebanMainSettings?: TiebanMainSettings;
  setTiebanMainSettings?: React.Dispatch<React.SetStateAction<TiebanMainSettings>>;
  tiebanError?: string;
  // 铁板选项
  tiebanMethod?: string;
  setTiebanMethod?: (m: string) => void;
  tiebanSchool?: string;
  setTiebanSchool?: (s: string) => void;
  tiebanKeSystem?: string;
  setTiebanKeSystem?: (k: string) => void;
  tiebanTwinFen?: string;
  setTiebanTwinFen?: (t: string) => void;
  tiebanGuofang?: boolean;
  setTiebanGuofang?: (g: boolean) => void;
  // 兼容旧版 props (apple-hig 测试)
  method?: string;
  setMethod?: (m: string) => void;
  sect?: string;
  setSect?: (s: string) => void;
  keSystem?: string;
  setKeSystem?: (k: string) => void;
  kePhase?: string;
  setKePhase?: (k: string) => void;
  twinOption?: string;
  setTwinOption?: (t: string) => void;
  adopted?: boolean;
  setAdopted?: (a: boolean) => void;
  // 其他专属选项
  fendjingManual?: boolean;
  setFendjingManual?: (m: boolean) => void;
  fendjingYearStem?: string;
  setFendjingYearStem?: (s: string) => void;
  fendjingHourStem?: string;
  setFendjingHourStem?: (s: string) => void;
  canpingMethod?: string;
  setCanpingMethod?: (m: string) => void;
  canpingDayun?: string;
  setCanpingDayun?: (d: string) => void;
  heluoZiShu?: string;
  setHeluoZiShu?: (z: string) => void;
  heluoSettings?: HeluoSettings;
  setHeluoSettings?: React.Dispatch<React.SetStateAction<HeluoSettings>>;
  zhengchuanSchool?: string;
  setZhengchuanSchool?: (s: string) => void;
  zhengchuanAskGz?: string;
  setZhengchuanAskGz?: (s: string) => void;
  zhengchuanFatherAge?: string;
  setZhengchuanFatherAge?: (s: string) => void;
  zhengchuanMotherAge?: string;
  setZhengchuanMotherAge?: (s: string) => void;
  zhengchuanYuan?: string;
  setZhengchuanYuan?: (s: string) => void;
  liuqinHour?: string;
  birthHourBranch?: string;
  setLiuqinHour?: (s: string) => void;
  liuqinEnv?: string;
  setLiuqinEnv?: (s: string) => void;
  xinyiSettings?: import("./XinyiOptions").XinyiSettings;
  setXinyiSettings?: React.Dispatch<React.SetStateAction<import("./XinyiOptions").XinyiSettings>>;
  dadingSettings?: DadingSettings;
  setDadingSettings?: React.Dispatch<React.SetStateAction<DadingSettings>>;
  nanjiSettings?: NanjiSettings;
  setNanjiSettings?: React.Dispatch<React.SetStateAction<NanjiSettings>>;
  nanjiError?: string;
  chunziSettings?: ChunziSettings;
  setChunziSettings?: React.Dispatch<React.SetStateAction<ChunziSettings>>;
  chunziError?: string;
  beijiSettings?: BeijiSettings;
  setBeijiSettings?: React.Dispatch<React.SetStateAction<BeijiSettings>>;
  onExecute?: () => void;
  calculating?: boolean;
}

export function ShuSuanOptionsPanel({
  activeSchool,
  zone = "+08:00",
  dateStr = "",
  setDateStr = () => {},
  timeStr = "",
  setTimeStr = () => {},
  onMomentChange,
  gender,
  setGender,
  ke = "初刻",
  setKe = () => {},
  useKey = true,
  setUseKey = () => {},
  pillarOverride = false,
  pillarOverrideError = "",
  setPillarOverride = () => {},
  overridePillars = { year: "", month: "", day: "", hour: "" },
  setOverridePillars = () => {},
  tiebanMainSettings, setTiebanMainSettings, tiebanError,
  tiebanMethod,
  setTiebanMethod,
  tiebanSchool,
  setTiebanSchool,
  tiebanKeSystem,
  setTiebanKeSystem,
  tiebanTwinFen,
  setTiebanTwinFen,
  tiebanGuofang,
  setTiebanGuofang,
  method,
  setMethod,
  sect,
  setSect,
  keSystem,
  setKeSystem,
  kePhase,
  setKePhase,
  twinOption,
  setTwinOption,
  adopted,
  setAdopted,
  fendjingManual = false,
  setFendjingManual = () => {},
  fendjingYearStem = "甲",
  setFendjingYearStem = () => {},
  fendjingHourStem = "甲",
  setFendjingHourStem = () => {},
  canpingMethod = "两头钳",
  setCanpingMethod = () => {},
  canpingDayun = "顺排",
  setCanpingDayun = () => {},
  heluoZiShu = "天一地二",
  setHeluoZiShu = () => {},
  heluoSettings,
  setHeluoSettings,
  zhengchuanSchool = "tieban",
  setZhengchuanSchool = () => {},
  zhengchuanAskGz = "",
  setZhengchuanAskGz = () => {},
  zhengchuanFatherAge = "27",
  setZhengchuanFatherAge = () => {},
  zhengchuanMotherAge = "26",
  setZhengchuanMotherAge = () => {},
  zhengchuanYuan = "zhong",
  setZhengchuanYuan = () => {},
  liuqinHour = "",
  setLiuqinHour = () => {},
  birthHourBranch = "",
  liuqinEnv = "",
  setLiuqinEnv = () => {},
  xinyiSettings,
  setXinyiSettings,
  dadingSettings,
  setDadingSettings,
  nanjiSettings,
  setNanjiSettings,
  nanjiError = "",
  chunziSettings,
  setChunziSettings,
  chunziError = "",
  beijiSettings,
  setBeijiSettings,
  onExecute = () => {},
  calculating = false,
}: ShuSuanOptionsPanelProps) {
  const [timeError, setTimeError] = React.useState("");
  const [timeStep, setTimeStep] = React.useState<AstroCivilStep>("4m");
  const currentSchool: ShuSuanSchool =
    activeSchool || (method !== undefined ? "tieban" : "shaozi");
  const effectiveMethod = tiebanMethod ?? method ?? "扣入法";
  const effectiveSchool = tiebanSchool ?? sect ?? "南派(岭南)";
  const effectiveKeSystem = tiebanKeSystem ?? keSystem ?? "清八刻";
  const effectiveTwin = tiebanTwinFen ?? twinOption ?? "不分";
  const effectiveGuofang = tiebanGuofang ?? adopted ?? false;
  const effectiveLiuqinHour = liuqinHour || birthHourBranch;
  const liuqinDay = !effectiveLiuqinHour || "卯辰巳午未申".includes(effectiveLiuqinHour);
  const liuqinNight = !effectiveLiuqinHour || !liuqinDay;
  const liuqinSkyOptions = [
    { value: "", label: "（按时辰取首项）" },
    ...(liuqinDay ? [{ value: "晴", label: "晴" }, { value: "陰", label: "阴" }] : []),
    ...(liuqinNight ? [{ value: "明", label: "明（见月光）" }, { value: "晦", label: "晦（无月光）" }] : []),
    { value: "雨", label: "雨" }, { value: "雪", label: "雪" },
  ];

  const currentMoment = React.useRef<DivinationMoment>({ date: dateStr, time: timeStr, zone });
  currentMoment.current = { date: dateStr, time: timeStr, zone };
  const changeMoment = (next: DivinationMoment) => {
    currentMoment.current = next;
    setTimeError(""); setDateStr(next.date); setTimeStr(next.time); onMomentChange?.(next);
  };

  // 当地时间步进控制（加减 4 分钟、此时）
  const handleStepMinutes = (deltaMinutes: number) => {
    try {
      const current = currentMoment.current;
      changeMoment({ ...current, ...shiftAstroCivilTime(current.date, current.time, timeStep, deltaMinutes < 0 ? -1 : 1) });
    } catch {
      setTimeError("日期或时间无效，无法步进。");
    }
  };

  const handleSetNow = () => {
    let current;
    try { current = chartZoneCurrentCivil(new Date(), currentMoment.current.zone); }
    catch { setTimeError("时区无效，无法取此刻。请检查时区后重试。"); return; }
    changeMoment({ ...current, zone: currentMoment.current.zone });
  };

  const content = (
    <aside data-workbench-settings="" className="shusuan-options-container" aria-label="数算设置">
      <div className="shusuan-options-title">
        <span></span>
        <span>数算设置</span>
      </div>

      <div className="shusuan-time-section">
        <CivilTimeGroup zone={zone} error={timeError} stepper={
          <CivilTimeStepper label="数算" step={timeStep} onStepChange={setTimeStep} onShift={handleStepMinutes}
            onNow={handleSetNow} onApply={onExecute} />}>
          <DivinationTimeField label="数算" value={{date:dateStr,time:timeStr,zone}} onCommit={changeMoment}
            onDraftChange={changeMoment} onQuickCommit={changeMoment}
            step={timeStep} onStepChange={setTimeStep} onShift={handleStepMinutes} onNow={handleSetNow} />
        </CivilTimeGroup>
      </div>

      <div className="shusuan-options-divider" />

      <h3 className="shusuan-section-title">{TECHNIQUE_CONFIG[currentSchool]?.techniqueLabel || "数算"}参数</h3>

      {/* 性别选择（全技法通用） */}
      <BirthGenderControl label={currentSchool === "fendjing" ? "性别（仅标注）" : "起盘性别"}
        value={gender} onChange={value => setGender(value as "male" | "female")} />

      {currentSchool !== "canping" && currentSchool !== "nanji" && currentSchool !== "chunzi" && currentSchool !== "beiji" && currentSchool !== "fendjing" && currentSchool !== "heluo" && currentSchool !== "zhengchuan" && currentSchool !== "zhengguan" && <XQSelect
        label="刻数"
        value={ke}
        onChange={(k) => setKe(k)}
        options={TIEBAN_KE_LABELS.slice(0, currentSchool === "tieban" && effectiveKeSystem === "十二刻斗宫" ? 12 : 8).map(value => ({value,label:value}))}
      />}

      {currentSchool === "nanji" && nanjiSettings && setNanjiSettings && (
        <NanjiOptions settings={nanjiSettings} setSettings={setNanjiSettings} />
      )}
      {currentSchool === "nanji" && nanjiError && <p role="alert" className="shusuan-native-setting-hint">{nanjiError}</p>}
      {currentSchool === "chunzi" && chunziSettings && setChunziSettings && (
        <ChunziOptions settings={chunziSettings} setSettings={setChunziSettings} />
      )}
      {currentSchool === "chunzi" && chunziError && <p role="alert" className="shusuan-native-setting-hint">{chunziError}</p>}
      {currentSchool === "beiji" && beijiSettings && setBeijiSettings && (
        <BeijiOptions settings={beijiSettings} setSettings={setBeijiSettings} />
      )}

      {/* 邵子神数专属选项 */}
      {currentSchool === "shaozi" && (
        <>
          <XQSelect
            label="64钥匙细调"
            value={useKey ? "1" : "0"}
            onChange={(v) => setUseKey(v === "1")}
            options={[
              { value: "1", label: "启用" },
              { value: "0", label: "关闭" },
            ]}
          />
        </>
      )}

      {/* 铁板神数专属选项 */}
      {currentSchool === "tieban" && (
        <>
          <XQSelect
            label="核心演算法"
            value={effectiveMethod}
            onChange={(m) => {
              setTiebanMethod?.(m);
              setMethod?.(m);
            }}
            options={[
              { value: "扣入法", label: "扣入法 (坤集钥匙)" },
              { value: "算盘打数", label: "算盘打数 (四位加减)" },
            ]}
          />

          <div className="shusuan-options-pair">
            <XQSelect
              label="流派说明"
              value={effectiveSchool}
              onChange={(s) => {
                setTiebanSchool?.(s);
                setSect?.(s);
              }}
              options={[
                { value: "南派(岭南)", label: "南派 (岭南)" },
                { value: "北派(中州)", label: "北派 (中州)" },
              ]}
            />
            <XQSelect
              label="刻制"
              value={effectiveKeSystem}
              onChange={(k) => {
                if (k !== "十二刻斗宫" && tiebanKeIndex(ke) > 8) setKe("初刻");
                setTiebanKeSystem?.(k);
                setKeSystem?.(k);
              }}
              options={[
                { value: "清八刻", label: "清八刻" },
                { value: "明百刻", label: "明百刻" },
                // 原版框架层只登记清八刻/明百刻/十二刻斗宫；此二制无真实算法可依
                // （参考工程同为 0 命中，本版不提供），禁用而非静默按清八刻冒充。
                { value: "明初刻", label: "明初刻（本版不提供）", disabled: true },
                { value: "宋九刻", label: "宋九刻（本版不提供）", disabled: true },
                { value: "十二刻斗宫", label: "十二刻斗宫" },
              ]}
            />
          </div>

          <XQSelect
            label="双胞胎分"
            value={effectiveTwin}
            onChange={(t) => {
              setTiebanTwinFen?.(t);
              setTwinOption?.(t);
            }}
            options={[
              { value: "不分", label: "不分" },
              { value: "上分", label: "上分" },
              { value: "中分", label: "中分" },
              { value: "下分", label: "下分" },
            ]}
          />

          {tiebanMainSettings && setTiebanMainSettings && <TiebanMainOptions method={effectiveMethod} settings={tiebanMainSettings} setSettings={setTiebanMainSettings} />}
          {tiebanError && <p role="alert">{tiebanError}</p>}
          <XQSwitch
            size="sm"
            checked={effectiveGuofang}
            onChange={(g) => {
              setTiebanGuofang?.(g);
              setAdopted?.(g);
            }}
            label="过房 / 养子"
            subtitle="在框架中标注过房对条"
            tone="gold"
          />
        </>
      )}

      {/* 主邵子和铁板共用逐柱覆写；空或非法值按参考回退自动值。 */}
      {(currentSchool === "tieban" || currentSchool === "shaozi") && (
        <>
          <XQSelect
            label="四柱覆写"
            value={pillarOverride ? "1" : "0"}
            onChange={(v) => setPillarOverride(v === "1")}
            options={[
              { value: "0", label: "自动换算" },
              { value: "1", label: "手动覆写" },
            ]}
          />
          {pillarOverrideError && <p role="alert">{pillarOverrideError}</p>}
          {pillarOverride && (
            <>
              <p className="shusuan-native-setting-hint">
                每格一位天干 + 一位地支；留空或非干支文字回退自动值，阴阳不配的组合须修正。
              </p>
              <div className="shusuan-pillar-fields">
                {(["year", "month", "day", "hour"] as const).map((k) => (
                  <ShadcnInput unstyled
                    key={k}
                    type="text"
                    className="shusuan-pillar-field"
                    maxLength={2}
                    aria-label={`四柱覆写${k === "year" ? "年柱" : k === "month" ? "月柱" : k === "day" ? "日柱" : "时柱"}`}
                    value={overridePillars[k]}
                    onChange={(e) =>
                      setOverridePillars((prev) => ({
                        ...prev,
                        [k]: e.target.value,
                      }))
                    }
                    placeholder={k === "year" ? "年柱" : k === "month" ? "月柱" : k === "day" ? "日柱" : "时柱"}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}

      {/* 鬼谷分定经专属选项 */}
      {activeSchool === "fendjing" && (
        <>
          <XQSelect
            label="两头钳"
            value={fendjingManual ? "1" : "0"}
            onChange={(v) => setFendjingManual(v === "1")}
            options={[
              { value: "0", label: "自动换算" },
              { value: "1", label: "手动指定" },
            ]}
          />
          {fendjingManual && (
            <div className="shusuan-options-pair shusuan-options-pair--short">
              <XQSelect
                label="年干"
                value={fendjingYearStem}
                onChange={(s) => setFendjingYearStem(s)}
                options={["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"].map((s) => ({ value: s, label: s }))}
              />
              <XQSelect
                label="时干"
                value={fendjingHourStem}
                onChange={(s) => setFendjingHourStem(s)}
                options={["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"].map((s) => ({ value: s, label: s }))}
              />
            </div>
          )}
        </>
      )}

      {/* 邵子参评数专属选项 */}
      {activeSchool === "canping" && (
        <>
          <XQSelect
            label="取法"
            value={canpingMethod}
            onChange={(m) => setCanpingMethod(m)}
            options={[
              { value: "ming", label: "明法（月支反向）" },
              { value: "gu", label: "古法（八字日支）" },
            ]}
          />
          <XQSelect
            label="大运排法"
            value={canpingDayun}
            onChange={(d) => setCanpingDayun(d)}
            options={[
              { value: "mingGongQiyun", label: "命宫顺行 · 生日推起运" },
              { value: "mingGongOne", label: "命宫顺行 · 恒一岁起" },
              { value: "baziStyle", label: "八字大运法（同源）" },
            ]}
          />
        </>
      )}

      {/* 河洛理数专属选项 */}
      {activeSchool === "heluo" && (
        <>
          <XQSelect
            label="取数法"
            value={heluoZiShu}
            onChange={(z) => setHeluoZiShu(z)}
            options={[
              { value: "pair", label: "成对全取" },
              { value: "single", label: "每支取一" },
            ]}
          />
          {heluoSettings && setHeluoSettings && <HeluoOptions settings={heluoSettings} setSettings={setHeluoSettings} />}
        </>
      )}

      {/* 神数正传专属选项 */}
      {(activeSchool === "zhengchuan" || (activeSchool as any) === "zhengguan") && (
        <>
        <XQSelect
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
        {zhengchuanSchool === "tieban" && <label className="nanji-number-field">
          <span className="shusuan-field-label">求测时辰（干支，留空取本人时柱）</span>
          <XQInput aria-label="求测时辰（干支，留空取本人时柱）" value={zhengchuanAskGz}
            maxLength={2} onChange={(event) => setZhengchuanAskGz(event.target.value)} />
        </label>}
        {zhengchuanSchool === "shaozi" && <>
          <div className="shusuan-options-pair shusuan-options-pair--short">
            <label className="nanji-number-field"><span className="shusuan-field-label">父生我时年龄</span>
              <XQInput aria-label="父生我时年龄" type="number" min={12} max={99} step={1}
                value={zhengchuanFatherAge} onChange={(event) => setZhengchuanFatherAge(event.target.value)} />
            </label>
            <label className="nanji-number-field"><span className="shusuan-field-label">母生我时年龄</span>
              <XQInput aria-label="母生我时年龄" type="number" min={12} max={99} step={1}
                value={zhengchuanMotherAge} onChange={(event) => setZhengchuanMotherAge(event.target.value)} />
            </label>
          </div>
          <XQSelect label="元运（先天命卦余五特例）" value={zhengchuanYuan} onChange={setZhengchuanYuan}
            options={[{value:"shang",label:"上元"},{value:"zhong",label:"中元"},{value:"xia",label:"下元"}]} />
        </>}
        {zhengchuanSchool === "dading" && dadingSettings && setDadingSettings &&
          <DadingOptions birthDate={dateStr} settings={dadingSettings} setSettings={setDadingSettings} />}
        {zhengchuanSchool === "liuqin" && <>
          <XQSelect label="演算时辰（留空取本人时支）" value={liuqinHour} onChange={next => { setLiuqinHour(next); setLiuqinEnv(""); }}
            options={[{ value: "", label: "（取本人时支）" }, ...Array.from("子丑寅卯辰巳午未申酉戌亥", (zhi) => ({
              value: zhi, label: `${zhi} 时（${"卯辰巳午未申".includes(zhi) ? "白天·天四象" : "昼夜·地四象"}）`,
            }))]} />
          <XQSelect label="演算时天象" value={liuqinSkyOptions.some(option => option.value === liuqinEnv) ? liuqinEnv : ""}
            onChange={setLiuqinEnv} options={liuqinSkyOptions} />
        </>}
        {zhengchuanSchool === "xinyi" && xinyiSettings && setXinyiSettings && <XinyiOptions settings={xinyiSettings} setSettings={setXinyiSettings} />}
        </>
      )}

      <footer className="shusuan-options-actions">
        <Button variant="default" className="shusuan-gold-submit-btn" loading={calculating} onClick={onExecute} type="button">
          起盘
        </Button>
      </footer>
    </aside>
  );
  return <div className="shusuan-options-shell">{content}</div>;
}
