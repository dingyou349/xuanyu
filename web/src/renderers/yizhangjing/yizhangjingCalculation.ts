import { Solar } from "lunar-javascript";
import { civilJdnOfYmd, parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { computeBazi } from "../../platform/offline/offlineBazi";
import { BRANCHES, buildYizhangjingModel, xiaoxianStarAtDir, type YiZhangJingModel } from "../../platform/yizhangjing";
import { genderBit, resolveYiZhangJingInputs, type YiZhangJingResolvedInputs } from "./yizhangjingCase";
import { readYiZhangJingSettings } from "./YiZhangJingSettings";
import type { YiZhangJingBaziLike, YiZhangJingChartInput, YiZhangJingTongxianRow } from "./yizhangjingTypes";

function isBaziLike(value: unknown): value is YiZhangJingBaziLike {
  return Boolean(value) && typeof value === "object" && "nongli" in (value as object) && "fourColumns" in (value as object)
    && Boolean((value as YiZhangJingBaziLike).nongli) && Boolean((value as YiZhangJingBaziLike).fourColumns);
}

export function calculateYiZhangJingModel(inputs: YiZhangJingResolvedInputs, chart?: YiZhangJingChartInput, useInputGender = false) {
  try {
    const resultObj = chart?.result && typeof chart.result === "object" ? (chart.result as { bazi?: YiZhangJingBaziLike }) : undefined;
    const candidates: unknown[] = [chart?.bazi, resultObj?.bazi, chart];
    let bazi: YiZhangJingBaziLike | undefined = candidates.find(isBaziLike);
    const gender = genderBit(inputs.gender);
    if (!bazi && inputs.date && inputs.time) {
      const { date, time, lon, timeAlg, zone, after23NewDay, lateZiHourUseNextDay } = inputs;
      bazi = computeBazi({ date, time, gender, lon, timeAlg, zone, after23NewDay, lateZiHourUseNextDay })?.bazi as YiZhangJingBaziLike | undefined;
    }
    if (!bazi) return null;
    return buildYizhangjingModel(useInputGender ? { ...bazi, gender: gender ? "Male" : "Female" } : bazi, inputs.opts);
  } catch {
    return null;
  }
}

export function calculateYiZhangJingBirth(birth: { date: string; time: string; zone: string; gender: string; longitude: number }) {
  return calculateYiZhangJingModel(resolveYiZhangJingInputs({
    dateStr: birth.date, timeStr: birth.time, zone: birth.zone, gender: birth.gender,
    lon: birth.longitude, opts: readYiZhangJingSettings(undefined),
  }));
}

export function yiZhangJingPeriodAt(model: YiZhangJingModel, birthDate: string, referenceDate: string) {
  const birth = parseCivilInputDate(birthDate);
  const target = parseCivilInputDate(referenceDate);
  if (!birth || !target || civilJdnOfYmd(target.year, target.month, target.day) < civilJdnOfYmd(birth.year, birth.month, birth.day)) {
    return null;
  }
  try {
    // 一掌经的岁首与本命年支同取正月初一。
    const natal = Solar.fromYmd(birth.year, birth.month, birth.day).getLunar();
    const current = Solar.fromYmd(target.year, target.month, target.day).getLunar();
    const age = current.getYear() - natal.getYear() + 1;
    const year = current.getYearInGanZhi();
    const branch = year.charAt(1);
    const yearIndex = BRANCHES.indexOf(branch);
    const limit = model.dayun.find(row => row.from <= age && age <= row.to);
    const childhood = (model.tongxian as YiZhangJingTongxianRow[]).find(row => row.age === age);
    const annual = model.annualMethod === "liunian"
      ? { label: `流年 ${year}`, text: model.liunianYunshi[branch] }
      : { label: `小限 ${xiaoxianStarAtDir(model.chart.xiaoStartIdx, model.chart.dir, age, model.xiaoDir)}`, text: "" };
    return { age, year, yearIndex, limit, childhood, annual };
  } catch {
    return null;
  }
}
