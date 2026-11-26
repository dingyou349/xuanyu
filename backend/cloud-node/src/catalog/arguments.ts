// ModuleArguments 的 TS 移植（backend/src/main/java/com/horosa/mobile/ModuleArguments.java）。
// 只做「已校验目录输入 → 核心 Java/Python 参数」的适配，不含任何算法。
import { asDouble, asInt, asText, getField, isRawJsonNumber, isTextual } from "../lib/jsonTree.js";
import { parseLocalDateOrNull, type ValidatedModuleInput } from "./input.js";

export type CoreArguments = Record<string, unknown>;

const ZONE_TIME_PATTERN = /^(\d{2}):(\d{2}):(\d{2})$/;

/** ModuleArguments.direction：十进制度 → 核心的「度分+半球」写法（60 进制向下取整到分）。 */
export function direction(value: number, lat: boolean): string {
  const minutes = Math.round(Math.abs(value) * 60);
  const hemisphere = lat ? (value < 0 ? "s" : "n") : (value < 0 ? "w" : "e");
  const seconds = String(minutes % 60).padStart(2, "0");
  return String(Math.trunc(minutes / 60)) + hemisphere + seconds;
}

function common(params: Record<string, unknown>, prefix: string): CoreArguments {
  const key = (field: string): string => (prefix.length === 0 ? field : prefix + field.charAt(0).toUpperCase() + field.slice(1));
  const out: CoreArguments = {
    date: asText(getField(params, key("date"))),
    time: asText(getField(params, key("time"))),
    zone: asText(getField(params, key("zone"))),
    lat: direction(asDouble(getField(params, key("latitude"))), true),
    lon: direction(asDouble(getField(params, key("longitude"))), false),
    gender: asText(getField(params, key("gender"))) === "male",
    hsys: asInt(getField(params, "hsys"), 0),
    zodiacal: asInt(getField(params, "zodiacal"), 0),
    ad: 1,
  };
  return out;
}

export function mapModuleArguments(input: ValidatedModuleInput): CoreArguments {
  const params = input.params;
  const options = input.options;
  const kind = input.module.metadata.kind;
  let args = common(params, "");
  if (input.module.python) {
    const dateText = asText(getField(params, "date"));
    const timeText = asText(getField(params, "time"));
    const [rawYear, rawMonth, rawDay] = dateText.replace(/^-/, "").split("-");
    const year = Number(rawYear) * (dateText.startsWith("-") ? -1 : 1);
    const month = Number(rawMonth);
    const day = Number(rawDay);
    if (parseLocalDateOrNull(dateText) === null) throw new Error("validated date lost");
    const matched = ZONE_TIME_PATTERN.exec(timeText);
    if (matched === null) throw new Error("validated time lost");
    args.year = year;
    args.month = month;
    args.day = day;
    args.hour = Number(matched[1]);
    args.minute = Number(matched[2]);
    args.second = Number(matched[3]);
  }
  switch (kind) {
    case "relocation": {
      args.relocLat = direction(asDouble(getField(options, "relocationLatitude")), true);
      args.relocLon = direction(asDouble(getField(options, "relocationLongitude")), false);
      return args;
    }
    case "synastry":
    case "composite": {
      const inner = args;
      const outer = common(options, "second");
      outer.hsys = asInt(getField(params, "hsys"), 0);
      outer.zodiacal = asInt(getField(params, "zodiacal"), 0);
      args = {};
      args.inner = inner;
      args.outer = outer;
      args.relative = kind === "synastry" ? 2 : 1;
      args.hsys = asInt(getField(params, "hsys"), 0);
      args.zodiacal = asInt(getField(params, "zodiacal"), 0);
      return args;
    }
    case "profection":
    case "solararc":
    case "solarreturn":
    case "lunarreturn":
    case "planetaryarc": {
      const targetDate = asText(getField(options, "targetDate"));
      const targetTime = asText(getField(options, "targetTime"));
      args.datetime = targetDate + " " + targetTime;
      const targetZone = asText(getField(options, "targetZone"));
      args.dirZone = targetZone.length > 0 ? targetZone : asText(getField(params, "zone"));
      const targetLatitude = getField(options, "targetLatitude");
      args.dirLat = direction(targetLatitude === undefined ? asDouble(getField(params, "latitude")) : asDouble(targetLatitude), true);
      const targetLongitude = getField(options, "targetLongitude");
      args.dirLon = direction(targetLongitude === undefined ? asDouble(getField(params, "longitude")) : asDouble(targetLongitude), false);
      if (kind === "planetaryarc") args.arcSource = getField(options, "arcSource");
      return args;
    }
    default:
      break;
  }
  for (const key of Object.keys(options)) args[key] = options[key];
  if (kind === "taiyi") args.sex = asText(getField(params, "gender")) === "male" ? "男" : "女";
  if (kind === "geomancy") {
    const seed = getField(options, "seed");
    const defaultMethod = isRawJsonNumber(seed) ? "manual" : "rng";
    args.castMethod = getField(options, "castMethod") ?? (getField(options, "castNumbers") === undefined ? defaultMethod : "numbers");
    if (args.castMethod === "time" && isRawJsonNumber(seed)) {
      delete args.seed;
      args.timeSeed = seed;
    } else if (args.castMethod !== "manual" && asInt(seed, -1) === 0) {
      // The reference service checks `seed or manualSeed`; the string "0" keeps zero explicit.
      args.seed = "0";
    }
    args.questionType = "custom";
  }
  return args;
}

/** 计算端点回显的 params：Java 用 n.path("params")（原样节点），这里返回同一解析树引用。 */
export function echoedParams(input: ValidatedModuleInput): Record<string, unknown> { return input.params; }

export function isOpaqueNode(value: unknown): boolean { return isRawJsonNumber(value) || isTextual(value); }
