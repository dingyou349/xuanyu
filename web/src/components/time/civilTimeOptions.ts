import type { AstroCivilStep } from "../../renderers/astroSettings/astroCivilStep";

const CIVIL_STEPS: { value: AstroCivilStep; label: string }[] = [
  {value:"1m",label:"一分钟"}, {value:"4m",label:"四分钟"},
  {value:"5m",label:"五分钟"}, {value:"10m",label:"十分钟"},
  {value:"15m",label:"十五分钟"}, {value:"30m",label:"半小时"},
  {value:"1h",label:"一小时"}, {value:"2h",label:"一时辰"},
  {value:"1d",label:"一天"}, {value:"1mo",label:"一月"}, {value:"1y",label:"一年"},
];

export const REFERENCE_CIVIL_STEPS = ["1y", "1mo", "1d", "1h", "4m"] as const;

export function civilStepOptions(supported: readonly AstroCivilStep[] = REFERENCE_CIVIL_STEPS, current?: AstroCivilStep) {
  const values = current && !supported.includes(current) ? [...supported, current] : supported;
  return values.flatMap(value => CIVIL_STEPS.filter(option => option.value === value));
}

/** These catalogs preserve wire values; never coerce one engine's protocol into another. */
export const TRUE_DIRECT_TIME_OPTIONS = [{value:0,label:"真太阳时"},{value:1,label:"直接时间"}];
export const NUMERIC_TIME_BASIS_OPTIONS: {value:number;label:string;disabled?:boolean}[] = [
  TRUE_DIRECT_TIME_OPTIONS[0], {value:3,label:"平太阳时"}, TRUE_DIRECT_TIME_OPTIONS[1],
  {value:2,label:"春分定卯时（未实现）",disabled:true},
];
export const DIRECT_TRUE_TIME_OPTIONS = [{value:"direct" as const,label:"直接时间"},{value:"trueSolar" as const,label:"真太阳时"}];
export const NUMERIC_GENDER_OPTIONS = [{value:1,label:"男"},{value:0,label:"女"}];
export const GENDER_OPTIONS = [{value:"male" as const,label:"男命"},{value:"female" as const,label:"女命"}];

export function numericTimeBasisOptions({meanSolar = true, legacy = true, hasLongitude = true} = {}) {
  return NUMERIC_TIME_BASIS_OPTIONS.filter(option => (meanSolar || option.value !== 3) && (legacy || option.value !== 2))
    .map(option => ({...option, disabled:Boolean(option.disabled || !hasLongitude && (option.value === 0 || option.value === 3))}));
}
