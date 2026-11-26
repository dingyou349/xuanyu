import { classicalGlobalValue } from '../astroClassical/classicalChartGlobals.js';
import { readGlobalSettings } from '../../shell/globalSettings';
import { dayBoundaryToAfter23NewDay, lateZiHourModeToBit } from '../../platform/yizhangjing/dayBoundary.js';

/** Defaults shared by the Guolao workbench and its automatic AI calculation. */
export function readGuolaoGlobals() {
  const settings = readGlobalSettings();
  return {
    sunrise: classicalGlobalValue('sunriseMode'),
    planetaryHourMethod: classicalGlobalValue('planetaryHourMethod'),
    after23NewDay: dayBoundaryToAfter23NewDay(settings.dayBoundary),
    lateZiHourUseNextDay: lateZiHourModeToBit(settings.lateZiHourMode),
  };
}

export function isQizhengUnknownGender(value: unknown): boolean {
  return value === -1 || value === '-1' || value === 'unknown';
}

export function qizhengKinDayBoundaryOptions(params: Record<string, any>) {
  const defaults = readGuolaoGlobals();
  const bit = (value: unknown, fallback: number) => {
    if (value === true || value === 1 || value === '1' || value === 'true') return true;
    if (value === false || value === 0 || value === '0' || value === 'false') return false;
    return fallback === 1;
  };
  return {
    after23NewDay: bit(params.after23NewDay ?? params.options?.after23NewDay, defaults.after23NewDay),
    lateZiHourUseNextDay: bit(params.lateZiHourUseNextDay ?? params.options?.lateZiHourUseNextDay, defaults.lateZiHourUseNextDay),
  };
}
