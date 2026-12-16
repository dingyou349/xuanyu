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

export { isQizhengUnknownGender, qizhengKinDayBoundaryOptions } from '../../platform/qizheng/qizhengDayBoundary';
