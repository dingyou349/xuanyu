// 预测代理域运行时（B8-4）：PredictiveController.java 的两条通用代理端点。
// 只做"白名单参数搬运 + 坐标/日期格式归一"，不做任何本地近似计算；未配置核心时 503。
import { direction } from "../catalog/arguments.js";
import { inputFields, inputText, parseLocalDateOrNull } from "../catalog/input.js";
import { apiErrors, ApiError } from "../errors.js";
import { readJsonBody, rawJsonRoute } from "../http/jsonBody.js";
import { nodeToString } from "../lib/canonical.js";
import { codepointLength, getField, hasOwn, isJsonObject } from "../lib/jsonTree.js";
import { isRawJsonNumber, jsonNumberDouble } from "../lib/jsonRaw.js";
import { respondJson } from "../lib/rawJson.js";
import type { CalculationAdmission } from "../services/admission.js";
import type { CoreProxy } from "../services/coreProxy.js";
import type { RawBodyRouteHandler, RouteHandler } from "../routes/contract.js";

export const PREDICT_ROUTE_KEYS = [
  "POST /api/v1/predict/pd",
  "POST /api/v1/predict/native",
] as const;

/** PredictiveController.java:24-27 —— 与 PC 契约 astro.chart 中 pd* 字段同名的白名单。 */
export const PD_KEYS = new Set<string>([
  "pdMethod", "pdProjection", "pdFramework", "pdtype", "pdTimeKey", "pdTimeKeyCustom",
  "pdSignificators", "pdPromissorTypes", "pdRaptParallel", "pdParallel", "pdaspects",
  "pdFrame", "zodiacal", "siderealAyanamsa", "hsys", "ad", "after23NewDay",
  "lateZiHourUseNextDay", "gender",
]);

/** PredictiveController.java:143-158 —— 原生面板方法 → 核心路径（fail-closed）。 */
export const METHOD_PATHS: Readonly<Record<string, string>> = {
  primary_direction: "/predict/pd",
  solar_return: "/predict/solarreturn",
  lunar_return: "/predict/lunarreturn",
  planetary_arc: "/predict/planetaryarc",
  profection: "/predict/profection",
  solar_arc: "/predict/solararc",
  transits: "/predict/givenyear",
  planetreturn: "/astroextra/planetreturn",
  primary_directed_chart: "/predict/pdchart",
  pd_sky_geometry: "/predict/pd3d",
};

/** PredictiveController.java:160-170 */
export const ENDPOINT_PATHS: Readonly<Record<string, string>> = {
  "astroextra/ephemeris": "/astroextra/ephemeris",
  "astroextra/progressions": "/astroextra/progressions",
  chart3d: "/chart3d/state",
  "astro/secondary-source": "/planetarium/state",
};

const PARAM_KEY = /^[A-Za-z][A-Za-z0-9_]{0,39}$/;
const ZONE_PATTERN = /^[+-]\d{2}:\d{2}$/;
const TIME_PATTERN = /^(\d{2}):(\d{2})(?::(\d{2}))?$/;
const TARGET_PATHS = ["/predict/solarreturn", "/predict/lunarreturn", "/predict/profection", "/predict/solararc", "/predict/planetaryarc"];

export interface PredictRuntimeOptions {
  readonly core: CoreProxy;
  readonly admission: CalculationAdmission;
}

export interface PredictRuntime {
  readonly handlers: Readonly<Record<string, RouteHandler | RawBodyRouteHandler>>;
}

function coordinate(node: Record<string, unknown>, key: string, max: number): number {
  const value = getField(node, key);
  if (!isRawJsonNumber(value)) throw apiErrors.invalidInput();
  const parsed = jsonNumberDouble(value);
  if (!Number.isFinite(parsed) || Math.abs(parsed) > max) throw apiErrors.invalidInput();
  return parsed;
}

function timeOf(raw: string): string {
  const matched = TIME_PATTERN.exec(raw);
  if (matched === null) throw apiErrors.invalidInput();
  const hour = Number(matched[1]);
  const minute = Number(matched[2]);
  const second = matched[3] === undefined ? 0 : Number(matched[3]);
  if (hour > 23 || minute > 59 || second > 59) throw apiErrors.invalidInput();
  return raw;
}

function asTextOrEmpty(value: unknown): string {
  if (typeof value === "string") return value;
  if (isRawJsonNumber(value)) return value.raw;
  if (value === true) return "true";
  if (value === false) return "false";
  return "";
}

function copyCoordinate(args: Record<string, unknown>, params: Record<string, unknown>, shortKey: string, longKey: string, lat: boolean): void {
  const value = hasOwn(params, shortKey) ? getField(params, shortKey) : getField(params, longKey);
  if (value === undefined) return;
  const max = lat ? 90 : 180;
  if (isRawJsonNumber(value)) {
    const parsed = jsonNumberDouble(value);
    if (Number.isFinite(parsed) && Math.abs(parsed) <= max) {
      args[shortKey] = direction(parsed, lat);
      return;
    }
  }
  if (typeof value === "string" && value.length <= 20) args[shortKey] = value;
}

function copyDirection(args: Record<string, unknown>, params: Record<string, unknown>, dirKey: string, sourceKey: string, lat: boolean): void {
  let value = getField(params, sourceKey);
  if (value === undefined) value = lat ? getField(params, "latitude") : getField(params, "longitude");
  if (value === undefined) value = lat ? getField(params, "lat") : getField(params, "lon");
  if (value === undefined) return;
  if (isRawJsonNumber(value)) {
    const parsed = jsonNumberDouble(value);
    if (Number.isFinite(parsed)) {
      args[dirKey] = direction(parsed, lat);
      return;
    }
  }
  if (typeof value === "string" && value.length <= 20) args[dirKey] = value;
}

/** PredictiveController.java:75-103 */
function applyTargetArgs(args: Record<string, unknown>, params: Record<string, unknown>): void {
  const targetDate = asTextOrEmpty(getField(params, "targetDate")).replace(/\//g, "-");
  const targetTime = asTextOrEmpty(getField(params, "targetTime"));
  if (targetDate.length > 0) {
    args.datetime = targetTime.length === 0 ? targetDate : targetDate + " " + targetTime;
  }
  let dirZone = asTextOrEmpty(getField(params, "returnZone"));
  if (dirZone.length === 0) dirZone = asTextOrEmpty(getField(params, "zone"));
  if (dirZone.length > 0) args.dirZone = dirZone;
  copyDirection(args, params, "dirLat", "returnLat", true);
  copyDirection(args, params, "dirLon", "returnLon", false);
  const variant = asTextOrEmpty(getField(params, "solarReturnVariant"));
  if (variant.length > 0) args.solarReturnVariant = variant;
  const latMode = asTextOrEmpty(getField(params, "returnLatitudeMode"));
  if (latMode.length > 0) args.returnLatitudeMode = latMode;
  const arcSource = asTextOrEmpty(getField(params, "arcSource"));
  if (arcSource.length > 0) args.arcSource = arcSource;
}

/** PredictiveController.java:186-210 */
export function predictiveArgs(params: Record<string, unknown>): Record<string, unknown> {
  const args: Record<string, unknown> = {};
  const date = getField(params, "date");
  const time = getField(params, "time");
  const zone = getField(params, "zone");
  if (typeof date === "string") args.date = date.replace(/-/g, "/");
  if (typeof time === "string") args.time = time;
  if (typeof zone === "string") args.zone = zone;
  copyCoordinate(args, params, "lat", "latitude", true);
  copyCoordinate(args, params, "lon", "longitude", false);
  args.ad = 1;
  for (const key of Object.keys(params)) {
    if (key === "date" || key === "time" || key === "zone" || key === "lat" || key === "lon" || key === "latitude" || key === "longitude") continue;
    if (!PARAM_KEY.test(key)) continue;
    const value = params[key];
    if (typeof value === "string" && codepointLength(value) > 200) continue;
    if ((Array.isArray(value) || isJsonObject(value)) && nodeToString(value).length > 8000) continue;
    args[key] = value;
  }
  return args;
}

export function createPredictRuntime(options: PredictRuntimeOptions): PredictRuntime {
  const core = options.core;
  const admission = options.admission;

  const pd: RouteHandler = async (request, reply) => {
    const body = inputFields(readJsonBody(request), ["date", "time", "zone", "latitude", "longitude", "gender", "pd"]);
    const permit = admission.acquire(request.ip);
    try {
      const date = inputText(body, "date", 8, 10).replace(/\//g, "-");
      if (parseLocalDateOrNull(date) === null) throw apiErrors.invalidInput();
      const coreDate = date.replace(/-/g, "/");
      const time = timeOf(inputText(body, "time", 5, 8));
      const zone = inputText(body, "zone", 6, 6);
      if (!ZONE_PATTERN.test(zone)) throw apiErrors.invalidInput();
      const lat = coordinate(body, "latitude", 90);
      const lon = coordinate(body, "longitude", 180);
      const args: Record<string, unknown> = {
        date: coreDate,
        time,
        zone,
        lat: direction(lat, true),
        lon: direction(lon, false),
        ad: 1,
      };
      const pdNode = getField(body, "pd");
      if (isJsonObject(pdNode)) {
        for (const key of Object.keys(pdNode)) {
          if (PD_KEYS.has(key)) args[key] = pdNode[key];
        }
      }
      const envelope = await core.postFixed("/predict/pd", args, false);
      respondJson(reply, envelope.tree);
    } finally {
      permit.release();
    }
  };

  const native: RouteHandler = async (request, reply) => {
    const body = inputFields(readJsonBody(request), ["endpoint", "method", "params"]);
    const permit = admission.acquire(request.ip);
    try {
      const endpoint = inputText(body, "endpoint", 3, 60);
      const params = getField(body, "params");
      if (!isJsonObject(params)) throw apiErrors.invalidInput();
      let path: string | undefined;
      if (endpoint === "astro_predictive_native") {
        const method = inputText(body, "method", 3, 60);
        if (method === "solar_lunar_return") {
          const returnType = asTextOrEmpty(getField(params, "returnType"));
          path = returnType === "lunar" ? "/predict/lunarreturn" : "/predict/solarreturn";
        } else {
          path = METHOD_PATHS[method];
        }
      } else {
        path = ENDPOINT_PATHS[endpoint];
      }
      if (path === undefined) throw apiErrors.invalidInput();
      const args = predictiveArgs(params);
      if (TARGET_PATHS.some((prefix) => path.startsWith(prefix))) applyTargetArgs(args, params);
      const envelope = await core.postFixed(path, args, false);
      respondJson(reply, envelope.tree);
    } finally {
      permit.release();
    }
  };

  return {
    handlers: {
      "POST /api/v1/predict/pd": rawJsonRoute(pd),
      "POST /api/v1/predict/native": rawJsonRoute(native),
    },
  };
}

export { ApiError };
