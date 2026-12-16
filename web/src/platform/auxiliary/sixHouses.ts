/**
 * 六宫框（定局法 House Frameworks）—— 原版 Windows 项目的逐函数移植。
 *
 * 原版来源与对应关系（逐函数，无近似）：
 *   astropy/astrostudy/germany/houseframes.py
 *     compute_house_frames / _meridian_cusps / _equal_cusps / _house_of / _placements / _frame
 *   astrostudyui/src/utils/uranianDial.js
 *     equalHouseFramework / planetHouse（原版前端降级同式）
 *   astrostudyui/src/components/germany/UranianHouseFrames.js
 *     FRAME_OPTIONS / FRAME_DESC / collectPoints 的六框口径
 *
 * 本模块只读不写：不修改 chart / result，不发明任何固定星位。
 * 缺真实输入时由调用方显式「未取数」；本模块只返回可算出的框与缺失原因。
 */
import {
  SIX_HOUSE_FRAMES,
  ZODIAC_SIGNS,
  angularDifference,
  ascendantOf,
  deriveObliquityFromAnchors,
  eastPointFromMc,
  equalHouseFramework,
  formatZodiac,
  meanObliquity,
  meridianHouseCusps,
  norm360,
  planetHouse,
  raOfEcliptic,
  spreadAngles,
  vertexOf,
  type SixHouseFrame,
  type SixHouseFrameDef,
  type SixHouseFrameKey,
  type SixHouseMeta,
  type SixHousePoint,
  type SixHousesOptions,
  type SixHousesResult,
} from "./sixHousesMath";
import {
  asRecord,
  chartGeo,
  chartJd,
  collectSixHousePoints,
  findPoint,
  findRawPoint,
  firstNumber,
  unwrapChart,
} from "./sixHousesPoints";

export {
  SIX_HOUSE_FRAMES,
  ZODIAC_SIGNS,
  deriveObliquityFromAnchors,
  equalHouseFramework,
  formatZodiac,
  meridianHouseCusps,
  planetHouse,
  spreadAngles,
  vertexOf,
  type SixHouseFrame,
  type SixHouseFrameDef,
  type SixHouseFrameKey,
  type SixHouseMeta,
  type SixHousePoint,
  type SixHousesOptions,
  type SixHousesResult,
};

function placements(
  points: SixHousePoint[],
  cusps: number[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const point of points) {
    out[point.id] = planetHouse(point.lon, cusps);
  }
  return out;
}

function makeFrame(
  key: SixHouseFrameKey,
  cusps: number[],
  equal: boolean,
  points: SixHousePoint[],
  firstCusp?: number,
  tenthCusp?: number,
  anchorSource: SixHouseFrame["anchorSource"] = "chart",
): SixHouseFrame {
  const normalized = cusps.map(norm360);
  const definition = SIX_HOUSE_FRAMES.find((item) => item.key === key)!;
  return {
    key,
    label: definition.label,
    cusps: normalized,
    equal,
    firstCusp: norm360(firstCusp ?? normalized[0]),
    tenthCusp: norm360(tenthCusp ?? normalized[9]),
    placements: placements(points, normalized),
    anchorSource,
  };
}

/**
 * 六宫框总装。输入为宿主星盘（`{result:{chart}}` / `{chart}` / 裸 chart 均可）。
 * 缺真实输入时对应框进入 unavailable，绝不合成近似框。
 */
export function computeSixHouseFrames(
  source: unknown,
  options: SixHousesOptions = {},
): SixHousesResult {
  const envelope = unwrapChart(source);
  const meta: SixHouseMeta = {
    mc: null,
    asc: null,
    eastPoint: null,
    vertex: null,
    ic: null,
    antivertex: null,
    latitude: null,
    longitude: null,
    jd: null,
    obliquity: null,
    ramc: null,
    eastPointSource: null,
    obliquitySource: null,
    ascSource: null,
  };

  if (!envelope) {
    return {
      available: false,
      reason: "缺少星盘结果（暂无数据）",
      frames: {},
      unavailable: {},
      points: [],
      meta,
    };
  }

  const points = collectSixHousePoints(source, options.tnp);
  if (points.length === 0) {
    return {
      available: false,
      reason: "星盘缺少真实黄经点（暂无数据）",
      frames: {},
      unavailable: {},
      points: [],
      meta,
    };
  }

  const geo = chartGeo(envelope, options);
  meta.latitude = geo.latitude;
  meta.longitude = geo.longitude;
  meta.jd = chartJd(envelope);

  const mcPoint = findPoint(points, ["MC", "Midheaven", "Medium Coeli"]);
  const ascPoint = findPoint(points, ["Asc", "Ascendant", "Rising"]);
  const sunPoint = findPoint(points, ["Sun"]);
  const moonPoint = findPoint(points, ["Moon"]);
  const nodePoint = findPoint(points, [
    "North Node",
    "NorthNode",
    "True Node",
    "Mean Node",
    "Node",
    "Rahu",
  ]);

  const mc =
    firstNumber(
      envelope.chart.mc,
      envelope.root.mc,
      envelope.chart.angles && asRecord(envelope.chart.angles)?.mc,
    ) ?? (mcPoint ? mcPoint.lon : null);
  const ascChart =
    firstNumber(
      envelope.chart.asc,
      envelope.root.asc,
      envelope.chart.angles && asRecord(envelope.chart.angles)?.asc,
    ) ?? (ascPoint ? ascPoint.lon : null);
  meta.mc = mc === null ? null : norm360(mc);
  meta.asc = ascChart === null ? null : norm360(ascChart);
  if (meta.asc !== null) meta.ascSource = "chart";

  // —— 东点：星盘显式字段 → Asc.ra（原版/本机原生口径 ascmc[4]）→ MC + 平均交角 ——
  const eastPointRaw = findRawPoint(envelope, [
    "East Point",
    "EastPoint",
    "Equatorial Ascendant",
  ]);
  const explicitEastPoint = firstNumber(
    envelope.chart.eastPoint,
    envelope.root.eastPoint,
    envelope.source.eastPoint,
    eastPointRaw ? eastPointRaw.lon : null,
    eastPointRaw ? eastPointRaw.longitude : null,
  );
  const ascRaw = findRawPoint(envelope, ["Asc", "Ascendant", "Rising"]);
  const ascRa = ascRaw ? firstNumber(ascRaw.ra) : null;
  const meanEpsForFallback =
    meta.jd !== null ? meanObliquity(meta.jd) : null;
  const derivedEastPoint =
    meta.mc !== null && meanEpsForFallback !== null
      ? eastPointFromMc(meta.mc, meanEpsForFallback)
      : null;

  let eastPoint: number | null = null;
  if (explicitEastPoint !== null) {
    eastPoint = norm360(explicitEastPoint);
    meta.eastPointSource = "chart";
  } else if (
    ascRa !== null &&
    (derivedEastPoint === null ||
      angularDifference(ascRa, derivedEastPoint) <= 1)
  ) {
    eastPoint = norm360(ascRa);
    meta.eastPointSource = "asc-ra";
  } else if (derivedEastPoint !== null) {
    eastPoint = derivedEastPoint;
    meta.eastPointSource = "derived";
  }
  meta.eastPoint = eastPoint;

  // —— 黄赤交角 / RAMC / 派生 Asc / Vertex ——
  let eps: number | null = null;
  let ramc: number | null = null;
  if (meta.mc !== null && eastPoint !== null && meta.eastPointSource !== "derived") {
    eps = deriveObliquityFromAnchors(meta.mc, eastPoint);
    if (eps !== null) {
      ramc = raOfEcliptic(meta.mc, eps);
      meta.obliquitySource = "anchors";
    }
  }
  if (eps === null && meta.mc !== null && meta.jd !== null) {
    eps = meanObliquity(meta.jd);
    ramc = raOfEcliptic(meta.mc, eps);
    meta.obliquitySource = "mean-jd";
  }
  meta.obliquity = eps;
  meta.ramc = ramc;

  if (meta.asc === null && ramc !== null && eps !== null && meta.latitude !== null) {
    meta.asc = ascendantOf(ramc, meta.latitude, eps);
    meta.ascSource = "derived";
  }
  if (ramc !== null && eps !== null && meta.latitude !== null && Math.abs(meta.latitude) < 89.999) {
    meta.vertex = vertexOf(ramc, meta.latitude, eps);
    meta.antivertex = norm360(meta.vertex + 180);
  }
  meta.ic = meta.mc === null ? null : norm360(meta.mc + 180);

  const frames: Partial<Record<SixHouseFrameKey, SixHouseFrame>> = {};
  const unavailable: Partial<Record<SixHouseFrameKey, string>> = {};

  if (meta.mc !== null && eastPoint !== null) {
    const meridian = meridianHouseCusps(meta.mc, eastPoint, meta.jd);
    if (meridian) {
      frames.meridian = makeFrame(
        "meridian",
        meridian.cusps,
        false,
        points,
        eastPoint,
        meta.mc,
      );
      if (meta.obliquity === null) {
        meta.obliquity = meridian.eps;
        meta.obliquitySource = meridian.obliquitySource;
      }
    } else {
      unavailable.meridian = "子午局缺少可用黄赤交角或赤道分宫锚点（暂无数据）";
    }
  } else {
    unavailable.meridian = "子午局缺少中天或东点黄经，无法还原赤道分宫（暂无数据）";
  }

  if (meta.asc !== null) {
    frames.ascendant = makeFrame(
      "ascendant",
      equalHouseFramework(meta.asc),
      true,
      points,
      meta.asc,
      undefined,
      meta.ascSource === "derived" ? "derived" : "chart",
    );
  } else {
    unavailable.ascendant = "上升局缺少上升点黄经（暂无数据）";
  }

  if (sunPoint) {
    const first = norm360(sunPoint.lon - 90);
    frames.sun = makeFrame("sun", equalHouseFramework(first), true, points, first);
  } else {
    unavailable.sun = "太阳局缺少太阳真实黄经（暂无数据）";
  }

  if (moonPoint) {
    const first = norm360(moonPoint.lon + 90);
    frames.moon = makeFrame("moon", equalHouseFramework(first), true, points, first);
  } else {
    unavailable.moon = "月亮局缺少月亮真实黄经（暂无数据）";
  }

  if (nodePoint) {
    const first = norm360(nodePoint.lon);
    frames.node = makeFrame("node", equalHouseFramework(first), true, points, first);
  } else {
    unavailable.node = "交点局缺少北交点真实黄经（暂无数据）";
  }

  frames.earth = makeFrame(
    "earth",
    equalHouseFramework(180),
    true,
    points,
    180,
    undefined,
    "fixed",
  );

  const available = Object.keys(frames).length > 0;
  return {
    available,
    ...(available ? {} : { reason: "六宫框暂无可用星盘输入（暂无数据）" }),
    frames,
    unavailable,
    points,
    meta,
  };
}
