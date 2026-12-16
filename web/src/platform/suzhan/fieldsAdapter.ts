/**
 * 宿占（宿盘）字段包适配 —— 移动端外壳，非原版代码。
 *
 * 原版 SuZhanMain/SuZhanInput 以 moment.js 的 DateTime 实例作 `fields.date.value`，
 * 宿占纯逻辑（buildSuzhanSnapshotText 等，见 ./suzhanCore.js）只对它调用 `.format(...)`。
 * 移动端不随 moment，此处给出**同签名**最小适配：只实现宿占链路真正用到的两个格式串
 * （'YYYY-MM-DD' / 'HH:mm:ss'），其余格式串一律抛错——避免静默替用户编造时刻。
 */

export interface SuZhanBirth {
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm:ss */
  time: string;
  /** ±HH:MM（原生 Swiss 口径） */
  zone: string;
  /** 经度：原版 DMS 串（116e24）或十进制数（原生接口两者都收） */
  lon: string | number;
  /** 纬度：原版 DMS 串（39n54）或十进制数 */
  lat: string | number;
  /** 地点名称仅用于工作台展示与存档。 */
  cityName?: string;
  /** 原版宿盘性别：-1 未知、0 女、1 男。 */
  gender?: -1 | 0 | 1;
}

export interface SuZhanOptions {
  /** 外盘型 0..7（SZConst.SZChart_*） */
  szchart: number;
  /** 盘型 0=圆 1=方（SZConst.SZChart_Circle/Square） */
  szshape: number;
  /** 宿度制 0..8（原版 doubingSu28 九档；1=斗柄定房法） */
  doubingSu28: number;
  /** 人事十二宫起盘 0=八字公式 1=ASC */
  houseStartMode: number;
}

/** 出盘黄道与岁差口径，随请求和事件盘一起保留。 */
export type SuZhanChartOptions = SuZhanOptions & {
  hsys: number;
  zodiacal: number;
  siderealAyanamsa?: string;
  userAyanT0?: number;
  userAyanDeg?: number;
  after23NewDay?: boolean | number | string;
  lateZiHourUseNextDay?: boolean | number | string;
  /** 仅 ASC 起盘生效；旧事盘可缺少此字段。 */
  ascRaMode?: "improved" | "classic";
};

export interface SuZhanFields {
  date: { value: { format: (fmt: string) => string } };
  time: { value: { format: (fmt: string) => string } };
  ad: { value: boolean };
  zone: { value: string };
  lon: { value: string };
  lat: { value: string };
  gender: { value: number };
  szchart: { value: number };
  szshape: { value: number };
  doubingSu28: { value: number };
  houseStartMode: { value: number };
  [key: string]: unknown;
}

/** 与生成脚本 scripts/generate-suzhan-original-source-oracle.cjs 同式的格式串。 */
function formatSuzhanMoment(date: string, time: string, fmt: string): string {
  if (fmt === "YYYY-MM-DD") return date;
  if (fmt === "HH:mm:ss") return time;
  if (fmt === "YYYY-MM-DD HH:mm:ss") return `${date} ${time}`;
  throw new Error(`宿占字段适配未声明时刻格式 ${fmt}`);
}

function timeValue(date: string, time: string) {
  return { format: (fmt: string) => formatSuzhanMoment(date, time, fmt) };
}

export interface SuZhanPlainField {
  __suzhanField?: string;
  value?: unknown;
}

const isPlainField = (value: unknown): value is SuZhanPlainField =>
  Boolean(value) && typeof value === "object";

/** 金标夹具里字段包的 JSON 形态 → 运行期字段包（date/time 只暴露 format）。 */
export function rehydrateSuzhanFields(plain: Record<string, unknown>): SuZhanFields {
  const out: Record<string, unknown> = {};
  const dateField = isPlainField(plain?.date) ? plain.date : undefined;
  const timeField = isPlainField(plain?.time) ? plain.time : undefined;
  const date = `${dateField?.value ?? ""}`;
  const time = `${timeField?.value ?? ""}`;
  for (const [key, field] of Object.entries(plain || {})) {
    if (isPlainField(field) && field.__suzhanField === "date") out[key] = { value: timeValue(date, time) };
    else if (isPlainField(field) && field.__suzhanField === "time") out[key] = { value: timeValue(date, time) };
    else out[key] = { value: isPlainField(field) ? field.value : undefined };
  }
  return out as SuZhanFields;
}

/** 面板输入 → 原版字段包（与生成脚本同一 JSON 形态，供金标回放同源）。 */
function suzhanFieldsJson(
  birth: SuZhanBirth,
  options: SuZhanOptions,
  engineFacts?: { hsys?: number; zodiacal?: number },
): Record<string, SuZhanPlainField> {
  const plain = {
    date: birth.date,
    time: birth.time,
    zone: birth.zone,
    lon: birth.lon,
    lat: birth.lat,
    szchart: options.szchart,
    szshape: options.szshape,
    doubingSu28: options.doubingSu28,
    houseStartMode: options.houseStartMode,
    // 圆周盘 drawBirthInfo 读 hsys/zodiacal（回显引擎实际口径）与 name/pos（宿占无名氏/无方位，空串）。
    hsys: engineFacts?.hsys ?? 1,
    zodiacal: engineFacts?.zodiacal ?? 0,
    name: "",
    pos: "",
  };
  return {
    date: { __suzhanField: "date", value: plain.date },
    time: { __suzhanField: "time", value: plain.time },
    ad: { __suzhanField: "plain", value: true },
    zone: { __suzhanField: "plain", value: plain.zone },
    lon: { __suzhanField: "plain", value: plain.lon },
    lat: { __suzhanField: "plain", value: plain.lat },
    gender: { __suzhanField: "plain", value: birth.gender ?? -1 },
    szchart: { __suzhanField: "plain", value: plain.szchart },
    szshape: { __suzhanField: "plain", value: plain.szshape },
    doubingSu28: { __suzhanField: "plain", value: plain.doubingSu28 },
    houseStartMode: { __suzhanField: "plain", value: plain.houseStartMode },
    hsys: { __suzhanField: "plain", value: plain.hsys },
    zodiacal: { __suzhanField: "plain", value: plain.zodiacal },
    name: { __suzhanField: "plain", value: plain.name },
    pos: { __suzhanField: "plain", value: plain.pos },
  };
}

export function buildSuzhanFields(
  birth: SuZhanBirth,
  options: SuZhanOptions,
  engineFacts?: { hsys?: number; zodiacal?: number },
): SuZhanFields {
  return rehydrateSuzhanFields(suzhanFieldsJson(birth, options, engineFacts));
}
