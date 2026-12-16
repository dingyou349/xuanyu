import React from "react";
import { Button } from "@/components/ui/button";
import { TiebanMainOptions, TIEBAN_KE_LABELS, tiebanKeIndex } from "./TiebanOptions";
import { BirthGenderControl, CivilTimeGroup, CivilTimeStepper } from "../../components/time/CivilTimeControls";
import { DivinationTimeField, type DivinationMoment } from "../shared/DivinationTimeField";
import { FieldSelect, SwitchField } from "../../components/shared";
import { TECHNIQUE_CONFIG, type ShuSuanSchool } from "./shusuanConstants";
import { chartZoneCurrentCivil, shiftAstroCivilTime, type AstroCivilStep } from "../shared/civilTime";
import { NanjiOptions } from "./NanjiOptions";
import { ChunziOptions } from "./ChunziOptions";
import { BeijiOptions } from "./BeijiOptions";
import { HeluoOptions } from "./HeluoOptions";
import { ZhengchuanOptionsSection } from "./ZhengchuanOptionsSection";
import {
  ShuSuanOptionsGroup,
  ShuSuanPillarOverrideFields,
  countHeluoAdvancedMods,
  countTiebanAdvancedMods,
} from "./ShuSuanOptionsGroup";
import type { ShuSuanOptionsPanelProps } from "./shusuanOptionsPanelTypes";

export type { ShuSuanOptionsPanelProps } from "./shusuanOptionsPanelTypes";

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
  tiebanMainSettings,
  setTiebanMainSettings,
  tiebanError,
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
  const currentSchool: ShuSuanSchool = activeSchool || (method !== undefined ? "tieban" : "shaozi");
  const effectiveMethod = tiebanMethod ?? method ?? "扣入法";
  const effectiveSchool = tiebanSchool ?? sect ?? "南派(岭南)";
  const effectiveKeSystem = tiebanKeSystem ?? keSystem ?? "清八刻";
  const effectiveTwin = tiebanTwinFen ?? twinOption ?? "不分";
  const effectiveGuofang = tiebanGuofang ?? adopted ?? false;

  const currentMoment = React.useRef<DivinationMoment>({ date: dateStr, time: timeStr, zone });
  currentMoment.current = { date: dateStr, time: timeStr, zone };
  const changeMoment = (next: DivinationMoment) => {
    currentMoment.current = next;
    setTimeError("");
    setDateStr(next.date);
    setTimeStr(next.time);
    onMomentChange?.(next);
  };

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

  const shaoziAdvancedCount = Number(!useKey) + Number(pillarOverride);
  const tiebanAdvancedCount = countTiebanAdvancedMods({
    effectiveSchool,
    effectiveTwin,
    effectiveGuofang,
    pillarOverride,
    tiebanMainSettings,
  });
  const heluoAdvancedCount = countHeluoAdvancedMods(heluoSettings);

  const pillarOverrideBlock = (currentSchool === "tieban" || currentSchool === "shaozi") ? (
    <ShuSuanPillarOverrideFields
      pillarOverride={pillarOverride}
      pillarOverrideError={pillarOverrideError}
      setPillarOverride={setPillarOverride}
      overridePillars={overridePillars}
      setOverridePillars={setOverridePillars}
    />
  ) : null;

  const content = (
    <aside data-workbench-settings="" className="shusuan-options-container" aria-label="数算设置">
      <div className="shusuan-options-scroll">
        <div className="shusuan-options-title">
          <span />
          <span>数算设置</span>
        </div>

        <div className="shusuan-time-section">
          <CivilTimeGroup
            zone={zone}
            error={timeError}
            stepper={
              <CivilTimeStepper
                label="数算"
                step={timeStep}
                onStepChange={setTimeStep}
                onShift={handleStepMinutes}
                onNow={handleSetNow}
                onApply={onExecute}
              />
            }
          >
            <DivinationTimeField
              label="数算"
              value={{ date: dateStr, time: timeStr, zone }}
              onCommit={changeMoment}
              onDraftChange={changeMoment}
              onQuickCommit={changeMoment}
              step={timeStep}
              onStepChange={setTimeStep}
              onShift={handleStepMinutes}
              onNow={handleSetNow}
            />
          </CivilTimeGroup>
        </div>

        <div className="shusuan-options-divider" />

        <h3 className="shusuan-section-title">{TECHNIQUE_CONFIG[currentSchool]?.techniqueLabel || "数算"}参数</h3>

        <BirthGenderControl
          label={currentSchool === "fendjing" ? "性别（仅标注）" : "起盘性别"}
          value={gender}
          onChange={(value) => setGender(value as "male" | "female")}
        />

        {currentSchool !== "canping" && currentSchool !== "nanji" && currentSchool !== "chunzi" && currentSchool !== "beiji" && currentSchool !== "fendjing" && currentSchool !== "heluo" && currentSchool !== "zhengchuan" && currentSchool !== "zhengguan" && (
          <FieldSelect
            label="刻数"
            value={ke}
            onChange={(k) => setKe(k)}
            options={TIEBAN_KE_LABELS.slice(0, currentSchool === "tieban" && effectiveKeSystem === "十二刻斗宫" ? 12 : 8).map((value) => ({ value, label: value }))}
          />
        )}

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

        {currentSchool === "shaozi" && (
          <ShuSuanOptionsGroup
            title="进阶校刻与古法细调"
            modifiedCount={shaoziAdvancedCount}
            forceOpen={Boolean(pillarOverrideError || pillarOverride)}
          >
            <FieldSelect
              label="64钥匙细调"
              value={useKey ? "1" : "0"}
              onChange={(v) => setUseKey(v === "1")}
              options={[
                { value: "1", label: "启用" },
                { value: "0", label: "关闭" },
              ]}
            />
            {pillarOverrideBlock}
          </ShuSuanOptionsGroup>
        )}

        {currentSchool === "tieban" && (
          <>
            <FieldSelect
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
            <FieldSelect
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
                { value: "明初刻", label: "明初刻（本版不提供）", disabled: true },
                { value: "宋九刻", label: "宋九刻（本版不提供）", disabled: true },
                { value: "十二刻斗宫", label: "十二刻斗宫" },
              ]}
            />
            <ShuSuanOptionsGroup
              title="进阶校刻与古法细调"
              modifiedCount={tiebanAdvancedCount}
              forceOpen={Boolean(tiebanError || pillarOverrideError || pillarOverride)}
            >
              <FieldSelect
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
              <FieldSelect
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
              {tiebanMainSettings && setTiebanMainSettings && (
                <TiebanMainOptions method={effectiveMethod} settings={tiebanMainSettings} setSettings={setTiebanMainSettings} />
              )}
              {tiebanError && <p role="alert">{tiebanError}</p>}
              <SwitchField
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
              {pillarOverrideBlock}
            </ShuSuanOptionsGroup>
          </>
        )}

        {activeSchool === "fendjing" && (
          <>
            <FieldSelect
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
                <FieldSelect
                  label="年干"
                  value={fendjingYearStem}
                  onChange={(s) => setFendjingYearStem(s)}
                  options={["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"].map((s) => ({ value: s, label: s }))}
                />
                <FieldSelect
                  label="时干"
                  value={fendjingHourStem}
                  onChange={(s) => setFendjingHourStem(s)}
                  options={["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"].map((s) => ({ value: s, label: s }))}
                />
              </div>
            )}
          </>
        )}

        {activeSchool === "canping" && (
          <>
            <FieldSelect
              label="取法"
              value={canpingMethod}
              onChange={(m) => setCanpingMethod(m)}
              options={[
                { value: "ming", label: "明法（月支反向）" },
                { value: "gu", label: "古法（八字日支）" },
              ]}
            />
            <FieldSelect
              label="大运排法"
              value={canpingDayun}
              onChange={(d) => setCanpingDayun(d)}
              options={[
                { value: "mingGongQiyun", label: "命宫顺行 · 生日推起运" },
                { value: "mingGongOne", label: "命宫顺行 · 恒一岁起" },
                { value: "baziStyle", label: "八字大运法" },
              ]}
            />
          </>
        )}

        {activeSchool === "heluo" && (
          <>
            <FieldSelect
              label="取数法"
              value={heluoZiShu}
              onChange={(z) => setHeluoZiShu(z)}
              options={[
                { value: "pair", label: "成对全取" },
                { value: "single", label: "每支取一" },
              ]}
            />
            {heluoSettings && setHeluoSettings && (
              <ShuSuanOptionsGroup title="进阶古法细调" modifiedCount={heluoAdvancedCount}>
                <HeluoOptions settings={heluoSettings} setSettings={setHeluoSettings} />
              </ShuSuanOptionsGroup>
            )}
          </>
        )}

        {(activeSchool === "zhengchuan" || activeSchool === "zhengguan") && (
          <ZhengchuanOptionsSection
            dateStr={dateStr}
            zhengchuanSchool={zhengchuanSchool}
            setZhengchuanSchool={setZhengchuanSchool}
            zhengchuanAskGz={zhengchuanAskGz}
            setZhengchuanAskGz={setZhengchuanAskGz}
            zhengchuanFatherAge={zhengchuanFatherAge}
            setZhengchuanFatherAge={setZhengchuanFatherAge}
            zhengchuanMotherAge={zhengchuanMotherAge}
            setZhengchuanMotherAge={setZhengchuanMotherAge}
            zhengchuanYuan={zhengchuanYuan}
            setZhengchuanYuan={setZhengchuanYuan}
            liuqinHour={liuqinHour}
            setLiuqinHour={setLiuqinHour}
            birthHourBranch={birthHourBranch}
            liuqinEnv={liuqinEnv}
            setLiuqinEnv={setLiuqinEnv}
            dadingSettings={dadingSettings}
            setDadingSettings={setDadingSettings}
            xinyiSettings={xinyiSettings}
            setXinyiSettings={setXinyiSettings}
          />
        )}
      </div>
      <footer className="shusuan-options-actions">
        <Button variant="default" className="shusuan-gold-submit-btn" loading={calculating} onClick={onExecute} type="button">
          起盘
        </Button>
      </footer>
    </aside>
  );
  return <div className="shusuan-options-shell">{content}</div>;
}
