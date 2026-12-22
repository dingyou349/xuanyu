/**
 * 计算请求的**契约参数收敛**（`/charts/calculate` 与 `/api/v1/calculate` 共用，单一真值源）。
 *
 * 后端 `ModuleInput.validate` 对 `params` 做严格字段白名单：
 *   `date / time / zone / latitude / longitude / gender / hsys / zodiacal / options`
 * 且 `options` 只接受该 kind 在模块目录里声明的 `optionFields`
 * （`rust/xuanyu-contract/src/lib.rs:364 only_fields`：**多一个键即整体拒收**，
 * 返回 400 `INVALID_INPUT`「请求参数不正确」）。
 *
 * 前端内部参数远不止这 8 个（`lat`/`lon`/`cityName`/`place`/`birth`/`siderealAyanamsa`/
 * `userAyanT0`/`userAyanDeg` …，原生 Tauri 路径需要它们），所以**每一个 HTTP 出口**
 * 都必须先收敛：
 *   · `api.ts` 的 `/charts/calculate`（网页模式）
 *   · `tauriBridge.calculateChartNative` 的 `/api/v1/calculate`（网页模式）
 * 原生 Tauri 命令与离线兜底仍使用完整 body（那里不做白名单）。
 *
 * 与参考端的关系：参考端 `/chart` 的入参是**扁平大包**
 * （`astrostudyui/src/models/astro.js:480 fieldsToParams` 会把 lat/lon/gpsLat/gpsLon、
 * siderealAyanamsa、tradition、各 pd 开关、orbs 等一起发出），由 Java 侧自行取用；本仓的
 * Rust 契约是**刻意收窄**的（金标与 technique-dod 门都钉在这份契约上），因此以前端收敛为准，
 * 而不是把契约放宽到「什么都收」。
 */
import { COMPLETE_MODULE_DIRECTORY } from "../data/completeModuleDirectory";
import { indiaContractParams } from "./india/contractOptions";
import { CLASSICAL_PARAM_SPEC } from "../renderers/astroClassical/classicalParamSpec.js";

const MANTIC_DAY_BOUNDARY_KEYS = ["after23NewDay", "lateZiHourUseNextDay"] as const;
const classicalOptions = CLASSICAL_PARAM_SPEC.filter(field => field.send === "nonDefault");
const classicalOptionKeys = [
  ...classicalOptions.map(field => field.backendKey ?? field.key),
  "fixedStarOrb", "siderealAyanamsa", "userAyanT0", "userAyanDeg", "voidClassical",
  "tradition", "predictive", "customTermsDay", "customTermsNight",
];
const predictiveOptionKeys = [
  ...classicalOptionKeys, "asporb", "orbs", "orbScale",
  "nodeRetrograde", "southchart", "virtualPointReceiveAsp",
];

/** 计算端点 params 的严格白名单（backend `ModuleInput.validate`）。 */
export const CALCULATE_PARAM_KEYS = [
  "date",
  "time",
  "zone",
  "latitude",
  "longitude",
  "gender",
  "hsys",
  "zodiacal",
] as const;

/** 只保留白名单内的 params，并把 `options` 裁剪到该 kind 声明过的字段。 */
function sanitizeCalculateParams(
  params: unknown,
  allowedOptions: ReadonlySet<string>,
): Record<string, unknown> {
  const source = (params && typeof params === "object" ? params : {}) as Record<string, unknown>;
  const clean: Record<string, unknown> = {};
  for (const key of CALCULATE_PARAM_KEYS) {
    const value = source[key];
    if (value !== undefined && value !== null && value !== "") clean[key] = value;
  }
  // The radix editor uses text fields, while the HTTP contract requires
  // numeric coordinates. Leave invalid text intact for contract rejection.
  for (const key of ["latitude", "longitude"] as const) {
    const value = clean[key];
    if (typeof value === "string" && value.trim() !== "") {
      const number = Number(value);
      if (Number.isFinite(number)) clean[key] = number;
    }
  }
  if (clean.gender !== undefined) {
    const raw = String(clean.gender).toLowerCase();
    clean.gender =
      raw === "female" || raw === "0" || raw === "女" || raw === "坤造" ? "female" : "male";
  }
  // `date` 必须是 ISO：契约 `check_date`（rust/xuanyu-contract/src/lib.rs:376）要求
  // 第 5、8 字节为 '-'，长度正好 10 —— `1990/02/07` 一律 InvalidInput。
  // 前端内部参数（含 `buildVerifiedAstroRadix`）用的是斜杠形式，故在此归一。
  if (typeof clean.date === "string") {
    clean.date = clean.date.trim().replace(/[/.]/g, "-");
  }
  // `time` 统一成 HH:MM:SS（契约接受 HH:MM，但参考端发的就是带秒的形式）。
  if (typeof clean.time === "string") {
    const parts = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(clean.time.trim());
    if (parts) {
      clean.time = `${parts[1].padStart(2, "0")}:${parts[2]}:${parts[3] ?? "00"}`;
    }
  }
  const options = source.options;
  if (options && typeof options === "object" && !Array.isArray(options)) {
    const fields: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(options as Record<string, unknown>)) {
      if (allowedOptions.has(key) && value !== undefined && value !== null) fields[key] = value;
    }
    if (Object.keys(fields).length) clean.options = fields;
  }
  return clean;
}

// 工作台专用字段不必重复出现在模块入口表单，但 HTTP 出口仍须保留。
// 与 xuanyu-contract 中各模块的字段白名单保持一致。
const relativeOptionKeys = ["innerName", "secondName", "innerStrongRecption", "secondStrongRecption", "relativeExactCoordinates"];
const WORKBENCH_CONTRACT_OPTIONS: Record<string, readonly string[]> = {
  bazi: ["timeAlg", "after23NewDay", "lateZiHourUseNextDay"],
  ziwei: ["timeAlg", "after23NewDay", "lateZiHourUseNextDay", "sihua"],
  taiyi: ["timeBasis", "after23NewDay", "lateZiHourUseNextDay", "gameTheory", "includeDisplayMetadata", "yearBound", "dayConst"],
  jinkou: ["timeBasis", ...MANTIC_DAY_BOUNDARY_KEYS],
  wangji: ["historyYear", "classicKey", "xinyiMethod", "upperNum", "lowerNum", "upperStrokes", "lowerStrokes", "objectGua", "direction", ...MANTIC_DAY_BOUNDARY_KEYS],
  wuzhao: ["mode", "manual", "manualSplits", "shifaVariant", "qianThrows", "qianAuto", "zhaoNums", "xingshenMonth", "mingZhi", "gender", "castSeed", ...MANTIC_DAY_BOUNDARY_KEYS],
  taixuan: MANTIC_DAY_BOUNDARY_KEYS,
  "liureng-gods": ["timeAlg", "after23NewDay", "lateZiHourUseNextDay"],
  analysis: classicalOptionKeys,
  profection: predictiveOptionKeys,
  solararc: predictiveOptionKeys,
  planetaryarc: predictiveOptionKeys,
  solarreturn: predictiveOptionKeys,
  lunarreturn: predictiveOptionKeys,
  zodiacalrelease: [...predictiveOptionKeys, "exactCoordinates"],
  synastry: relativeOptionKeys,
  composite: relativeOptionKeys,
  germany: ["frames", "declination", "orb", "personalOrb", "school", "mpCoord", "siderealAyanamsa",
    "davisonDate", "davisonTime", "davisonZone", "davisonLatitude", "davisonLongitude", "davisonHsys"],
  harmonic: ["orb", "westNodeType", "siderealAyanamsa"],
  draconic: ["draconicHouses", "orb", "westNodeType", "siderealAyanamsa"],
  secondary: ["minorVariant", "orb"],
  xianqin: ["xianqinSex"],
  qizhengkin: ["qizhengkinSex", "qizhengkinExactCoordinates", "after23NewDay", "lateZiHourUseNextDay", "qizhengKinCurrentYear",
    "qizhengKinTransitMode", "qizhengKinTransitDate", "qizhengKinTransitTime", "qizhengKinElectionalStartDate",
    "qizhengKinElectionalCriteria", "qizhengKinElectionalDays"],
  shaozi: ["yearGz", "monthGz", "dayGz", "hourGz", "ke", "useKey", "shaoziSex", "after23NewDay", "lateZiHourUseNextDay"],
  tieban: ["yearGz", "monthGz", "dayGz", "hourGz", "fatherBirthYear", "fatherDeathYear", "motherBirthYear", "motherDeathYear", "siblingsInfo", "maritalStatus", "childrenInfo", "tiebanSex", "after23NewDay", "lateZiHourUseNextDay", "method", "startAge", "dayunSteps"],
  fendjing: ["stemOverride", "yearStem", "hourStem", "fendjingSex", "after23NewDay", "lateZiHourUseNextDay"],
  beiji: ["beijiSex", "beijiKeMode", "beijiKe", "beijiLookupCode", "beijiKeyword"],
  nanji: ["nanjiSex", "after23NewDay", "lateZiHourUseNextDay", "nanjiMode", "nanjiLunarYear", "nanjiSolarMonth", "nanjiHourZhi", "nanjiAfterLichun",
    "nanjiDayGan", "nanjiDayZhi", "nanjiSection", "nanjiJianchu", "nanjiXiu",
    "nanjiPasswordCode", "nanjiChart", "nanjiPalace", "nanjiDegree"],
  chunzi: ["chunziSex", "after23NewDay", "lateZiHourUseNextDay", "chunziKeMode", "chunziKe", "chunziLunarMode", "chunziLunarMonth", "chunziLunarDay",
    "chunziMansion", "chunziHourBranch", "chunziResultLimit", "chunziLookupCode", "chunziKeyword", "chunziTags"],
  shenyishu: ["hourSource", "manualHour", "seasonSource", "manualSeason", ...MANTIC_DAY_BOUNDARY_KEYS],
};

/** 模块表单与工作台允许传给计算契约的选项。 */
export function allowedOptionKeysForKind(kind: unknown): ReadonlySet<string> {
  const module = COMPLETE_MODULE_DIRECTORY.find((item) => item.kind === kind);
  const fields = (module?.optionFields ?? []).map((field) => field.key);
  // sex 是界面字段，契约使用顶层 gender，不接受 options.sex。
  const filtered = kind === "taiyi" ? fields.filter((key) => key !== "sex") : fields;
  return new Set([...filtered, ...(typeof kind === "string" ? WORKBENCH_CONTRACT_OPTIONS[kind] ?? [] : [])]);
}

/**
 * 收敛整个请求体（`{kind, name, params}`）：只裁剪 `params`，`kind`/`name` 原样保留。
 */
export function sanitizeCalculateBody(body: unknown): unknown {
  const raw = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const source = raw.kind === "shusuan" ? { ...raw, kind: "shaozi" } : raw;
  const rawParams = (source.params || {}) as Record<string, unknown>;
  let calculationParams = source.kind === "india" ? indiaContractParams(rawParams) : rawParams;
  if (typeof source.kind === "string" && ["analysis", "profection", "solararc", "planetaryarc", "solarreturn", "lunarreturn", "zodiacalrelease"].includes(source.kind)) {
    const fields = source.kind === "analysis" ? classicalOptionKeys : predictiveOptionKeys;
    const options = { ...(rawParams.options as Record<string, unknown> | undefined) };
    for (const key of fields) {
      if (rawParams[key] !== undefined && rawParams[key] !== null) options[key] = rawParams[key];
    }
    for (const field of classicalOptions) {
      const key = field.backendKey ?? field.key;
      if (field.backendKey && options[field.key] !== undefined) {
        options[key] ??= options[field.key];
      }
      if (field.valueType === "int" && typeof options[key] === "boolean") {
        options[key] = Number(options[key]);
      }
    }
    if (source.kind === "zodiacalrelease" && typeof rawParams.lat === "number" && typeof rawParams.lon === "number") {
      options.exactCoordinates ??= true;
    }
    calculationParams = { ...rawParams, options };
  }
  const params = sanitizeCalculateParams(calculationParams, allowedOptionKeysForKind(source.kind));
  if (source.kind === "bazi") encodeBaziContractFlags(params);
  if (source.kind === "ziwei") {
    const options = params.options as Record<string, unknown> | undefined;
    const sihua = options?.sihua;
    // The chart contract accepts JSON text for the original per-stem override table.
    if (options && sihua !== null && typeof sihua === "object" && !Array.isArray(sihua)) {
      options.sihua = JSON.stringify(sihua);
    }
  }
  // Keep the reference workbench's explicit gender separate from the legacy
  // Java adapter's historical default. The top-level field is authoritative.
  if (typeof source.kind === 'string' && ['shaozi', 'tieban', 'fendjing', 'beiji', 'nanji', 'chunzi', 'qizhengkin', 'xianqin'].includes(source.kind)
      && (params.gender === 'male' || params.gender === 'female')) {
    params.options = { ...(params.options as Record<string, unknown> || {}), [`${source.kind}Sex`]: params.gender };
  }
  if (source.kind === 'qizhengkin') {
    const options = (params.options || {}) as Record<string, unknown>;
    params.options = { qizhengkinExactCoordinates: true, ...options };
  }
  return {
    ...source,
    params,
  };
}

function encodeBaziContractFlags(params: Record<string, unknown>) {
  const options = params.options as Record<string, unknown> | undefined;
  if (!options) return;
  // Existing workbench and archive inputs encode these flags as 0/1.
  for (const key of ["after23NewDay", "lateZiHourUseNextDay", "adjustJieqi", "useZodicalLon", "withoutLuck"]) {
    const value = options[key];
    if (value === 0 || value === 1) options[key] = value === 1;
  }
}

const BAZI_WORKBENCH_OPTIONS = new Set([
  ...WORKBENCH_CONTRACT_OPTIONS.bazi,
  "phaseType", "godKeyPos", "minggongMethod", "southMonth", "jieqiFrame", "luRenGe", "guaScheme",
  "adjustJieqi", "useZodicalLon", "ad",
  "dayunPrecision", "cangVersion", "fenyeVersion", "tianyiSchool", "withoutLuck",
]);

/** Accept the original frontend options with the same priority as the native form. */
export function sanitizeBaziWorkbenchBody<T extends { params: Record<string, unknown> }>(body: T) {
  const input = body.params;
  const options = { ...(input?.options as Record<string, unknown> | undefined) };
  for (const key of BAZI_WORKBENCH_OPTIONS) {
    if (input?.[key] !== undefined && input[key] !== null) options[key] = input[key];
  }
  const params = sanitizeCalculateParams({ ...input, options }, BAZI_WORKBENCH_OPTIONS);
  encodeBaziContractFlags(params);
  return { ...body, params };
}
