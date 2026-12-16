import {
  ASP_COLORS,
  UNICODE_FALLBACK,
  ZODIAC_SIGNS,
  splitDeg,
} from "./astroConstants";
import { astroWheelHouseNumber } from "./astroWheelPresentation";
import type { AspectDisplaySelection } from "./astroWheelMath";
import { asRecord, type AstroWheelSettings } from "./astroTypes";
import {
  ASPECT_ZH_LABELS,
  CORE_MATRIX_ORDER,
  SIGN_RULERS_MAP,
  astroBodyLabelZh,
  extractAspectEdges,
  extractChartObjectsAndAxes,
  formatCompactOrb,
  normLon,
  normalizeAstroBodyId,
  phaseLabelZh,
  phasePriority,
  resolveAspectHandedness,
  resolveClassicalTermAndDecan,
  resolveHouseNameZh,
  visibleBodyAllowed,
  type AspectHandedness,
  type FocusedPlanetAspectRow,
  type FocusedPlanetReportVM,
  type MatrixBodyVM,
  type MobileAspectMatrixCell,
  type MobileAspectMatrixVM,
  type RawAspectEdge,
} from "./astroMobileAspectHelpers";

export {
  SIGN_RULERS_MAP,
  ASPECT_ZH_LABELS,
  normalizeAstroBodyId,
  astroBodyLabelZh,
  resolveAspectHandedness,
  formatCompactOrb,
  type AspectHandedness,
  type MatrixBodyVM,
  type MobileAspectMatrixCell,
  type MobileAspectMatrixVM,
  type FocusedPlanetAspectRow,
  type FocusedPlanetReportVM,
};

/**
 * Build lower-triangular mobile aspect matrix strictly from real backend data.
 */
export function buildMobileAspectMatrix(
  chartData: unknown,
  options?: { visibleStars?: string[]; aspectSelection?: AspectDisplaySelection },
): MobileAspectMatrixVM {
  const { bodyMap } = extractChartObjectsAndAxes(chartData);
  const { hasSource, edges } = extractAspectEdges(chartData, options?.aspectSelection);

  const bodies: MatrixBodyVM[] = [];
  for (const id of CORE_MATRIX_ORDER) {
    if (
      bodies.length >= 13 &&
      ![
        "Sun",
        "Moon",
        "Mercury",
        "Venus",
        "Mars",
        "Jupiter",
        "Saturn",
        "Uranus",
        "Neptune",
        "Pluto",
        "North Node",
        "Asc",
        "MC",
      ].includes(id)
    ) {
      continue;
    }
    const found = bodyMap.get(id);
    if (!found) continue;
    if (!visibleBodyAllowed(id, options?.visibleStars) && id !== "Asc" && id !== "MC") continue;
    const signIdx = Math.floor(found.lon / 30) % 12;
    const signObj = ZODIAC_SIGNS[signIdx] || ZODIAC_SIGNS[0];
    bodies.push({
      id,
      zh: astroBodyLabelZh(id),
      lon: found.lon,
      signId: signObj.id,
      signColor: signObj.color,
    });
  }

  const pairLookup = new Map<string, RawAspectEdge>();
  for (const edge of edges) {
    const key = [edge.p1, edge.p2].sort().join("::");
    const existing = pairLookup.get(key);
    if (!existing) {
      pairLookup.set(key, edge);
      continue;
    }
    if (phasePriority(edge.phaseFromP1) < phasePriority(existing.phaseFromP1)) {
      pairLookup.set(key, edge);
    }
  }

  const cells: Array<Array<MobileAspectMatrixCell | null>> = [];
  let aspectCount = 0;

  for (let rIdx = 0; rIdx < bodies.length; rIdx++) {
    const rowBody = bodies[rIdx];
    const rowCells: Array<MobileAspectMatrixCell | null> = [];
    for (let cIdx = 0; cIdx < rIdx; cIdx++) {
      const colBody = bodies[cIdx];
      const key = [rowBody.id, colBody.id].sort().join("::");
      const edge = pairLookup.get(key);
      if (!edge) {
        rowCells.push(null);
        continue;
      }
      aspectCount += 1;
      const handedness = resolveAspectHandedness(rowBody.lon, colBody.lon, edge.aspDeg);
      const aspectLabel = ASPECT_ZH_LABELS[edge.aspDeg] || `${edge.aspDeg}°`;
      const color = ASP_COLORS[edge.aspDeg] || "#d7a94f";
      rowCells.push({
        rowId: rowBody.id,
        colId: colBody.id,
        rowZh: rowBody.zh,
        colZh: colBody.zh,
        aspDeg: edge.aspDeg,
        aspectLabel,
        orb: edge.orb,
        phase: edge.phaseFromP1,
        compactOrb: formatCompactOrb(edge.orb, edge.phaseFromP1),
        color,
        handedness,
        pair: [rowBody.id, colBody.id],
      });
    }
    cells.push(rowCells);
  }

  return { bodies, cells, aspectCount, hasAspectSource: hasSource };
}

/**
 * Build focused planet modal view-model with sign, house, ruled houses, term/decan, and full aspects.
 */
export function buildFocusedPlanetReport(
  planetId: string,
  chartData: unknown,
  settings?: AstroWheelSettings,
): FocusedPlanetReportVM {
  const canonicalId = normalizeAstroBodyId(planetId);
  const { bodyMap, houses } = extractChartObjectsAndAxes(chartData, { synthesizeHouseAxes: true });
  const found = bodyMap.get(canonicalId) ?? bodyMap.get(planetId);
  const lon = found?.lon ?? null;

  const signObj = lon !== null ? ZODIAC_SIGNS[Math.floor(lon / 30) % 12] || ZODIAC_SIGNS[0] : null;
  const signLon = typeof found?.raw.signlon === "number" ? found.raw.signlon : lon !== null ? lon % 30 : null;
  const [deg, min] = signLon !== null ? splitDeg(signLon) : [null, null];
  const signZh = signObj ? `${signObj.zh}座` : null;
  const coordText =
    signZh && deg !== null && min !== null ? `${signZh} ${deg}°${String(min).padStart(2, "0")}′` : "";

  const houseNum = lon !== null ? astroWheelHouseNumber(found?.raw.house, lon, houses) : null;
  const houseName = resolveHouseNameZh(houseNum);
  const isRetrograde = Boolean(
    found?.raw.movedir === "Retrograde" ||
      (typeof found?.raw.lonspeed === "number" && found.raw.lonspeed < 0),
  );

  // Compute houses ruled by this planet from real 12 house cusps
  const ruledHouses: number[] = [];
  if (houses.length === 12) {
    houses.forEach((h, idx) => {
      if (typeof h?.lon !== "number" || !Number.isFinite(h.lon)) return;
      const cuspSign = ZODIAC_SIGNS[Math.floor(normLon(h.lon) / 30) % 12]?.id;
      const rulers = cuspSign ? SIGN_RULERS_MAP[cuspSign] || [] : [];
      if (rulers[0] === canonicalId || rulers.includes(canonicalId)) {
        const num = Number(String(h.house ?? h.num ?? h.id ?? "").replace(/[^0-9]/g, "")) || idx + 1;
        if (!ruledHouses.includes(num)) ruledHouses.push(num);
      }
    });
  }

  const { termRuler, decanRuler } =
    lon !== null
      ? resolveClassicalTermAndDecan(lon, chartData, settings)
      : { termRuler: null, decanRuler: null };

  const settingsRec = asRecord(settings);
  const aspectSelection = settingsRec.aspectSelection as AspectDisplaySelection | undefined;
  const { hasSource, edges } = extractAspectEdges(chartData, aspectSelection);
  const rowsByTarget = new Map<string, FocusedPlanetAspectRow>();

  for (const edge of edges) {
    if (edge.p1 !== canonicalId && edge.p2 !== canonicalId) continue;
    const isP1Subject = edge.p1 === canonicalId;
    const targetId = isP1Subject ? edge.p2 : edge.p1;
    if (targetId === canonicalId) continue;
    const targetBody = bodyMap.get(targetId);
    const targetSignIdx = targetBody ? Math.floor(targetBody.lon / 30) % 12 : 0;
    const targetSignColor = targetBody
      ? ZODIAC_SIGNS[targetSignIdx]?.color || "var(--xy-gold)"
      : "var(--xy-gold)";

    const phase = edge.phaseFromP1;
    const handedness =
      lon !== null && targetBody ? resolveAspectHandedness(lon, targetBody.lon, edge.aspDeg) : null;
    const [orbDeg, orbMin] = edge.orb !== null ? splitDeg(edge.orb) : [null, null];
    const orbText =
      orbDeg !== null && orbMin !== null ? `${orbDeg}°${String(orbMin).padStart(2, "0")}′` : "--";
    const row: FocusedPlanetAspectRow = {
      key: `${canonicalId}-${targetId}-${edge.aspDeg}`,
      targetId,
      targetZh: astroBodyLabelZh(targetId),
      targetGlyph: UNICODE_FALLBACK.planets[targetId] || "✦",
      targetSignColor,
      aspDeg: edge.aspDeg,
      aspectLabel: ASPECT_ZH_LABELS[edge.aspDeg] || `${edge.aspDeg}°`,
      handedness,
      phase,
      phaseLabel: phaseLabelZh(phase),
      orb: edge.orb,
      orbText,
      compactOrb: formatCompactOrb(edge.orb, phase),
      color: ASP_COLORS[edge.aspDeg] || "#d7a94f",
      pair: [canonicalId, targetId],
    };

    const existing = rowsByTarget.get(`${targetId}-${edge.aspDeg}`);
    if (!existing || isP1Subject) {
      rowsByTarget.set(`${targetId}-${edge.aspDeg}`, row);
    }
  }

  const aspects = Array.from(rowsByTarget.values()).sort(
    (a, b) => (a.orb ?? Infinity) - (b.orb ?? Infinity),
  );

  return {
    id: canonicalId,
    zh: astroBodyLabelZh(canonicalId),
    lon,
    signId: signObj?.id ?? null,
    signZh,
    signColor: signObj?.color ?? "var(--xy-accent)",
    deg,
    min,
    coordText,
    houseNum,
    houseName,
    isRetrograde,
    ruledHouses,
    termRuler,
    termRulerZh: termRuler ? astroBodyLabelZh(termRuler) : null,
    decanRuler,
    decanRulerZh: decanRuler ? astroBodyLabelZh(decanRuler) : null,
    hasAspectSource: hasSource,
    aspects,
  };
}
