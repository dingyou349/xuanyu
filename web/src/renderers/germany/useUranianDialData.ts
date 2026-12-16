import { useEffect, useMemo, useState } from "react";
import { archiveRepository } from "../../archive/repository";
import { pairSourceChart } from "../../ai/pairContext";
import { calculateChartNative } from "../../platform/tauriBridge";
import { buildVerifiedAstroRadix } from "../astro/astroOriginalRadixParams";
import { invokeAstroPredictiveNative } from "../../direction/astroPredictiveNativeRpc";
import { germanyMidpointRequestParams, personalSetForSchool, SCHOOL_OPTIONS } from "../../ai/original/astro/UranianSchools";
import { buildDial90PlainModel } from "../auxiliary/auxPlainInsights";
import {
  midpointTree, midpointHubs, midpointList, planetaryPictures, spiegelContacts,
  solarArcDirections, crossContacts, compositeChart,
} from "../../platform/relative/uranianDial.js";
import { solveFormula } from "./uranian/uranianFormula.js";
import {
  BODY_IDS, TNP_IDS, currentInput, germanyChartParams, isImportantMidpoint, isRecord,
  partnerParams, pointsFrom, tnpWarning, transitCoordinate, uranianName,
  validDeclinationContact, validLon, validTnpRows,
  type DeclinationContact, type DirectionRow, type DirectionSort, type FormulaResult,
  type MidpointListRow, type MidpointTreeRow, type MirrorContactRow, type PlanetaryPictureRow,
  type QuantLoad, type SchoolOption, type SynLoad, type UranianDisplayState, type UranianLoad,
  type UranianPerson, type UranianPoint, type UranianQuantResult, type UranianRecord,
  type UranianRing, type UranianTabId,
} from "./uranianDialModel";

interface NativeQuantResponse {
  result?: UranianQuantResult;
}

interface NativeProgressedMethod {
  method?: string;
  positions?: Array<{ id?: unknown; lon?: unknown; lonspeed?: unknown }>;
  progressedDate?: { date?: unknown };
}

interface NativeProgressedResponse {
  methods?: NativeProgressedMethod[];
}

export interface UseUranianDialDataArgs {
  natal: unknown;
  params: UranianRecord;
  loading: boolean;
  active: boolean;
  display: UranianDisplayState;
  transitTime: string;
  progressedTime: string;
  location: { key: string; lat: string; lon: string };
  activeTab: UranianTabId;
  directionSort: DirectionSort;
  declinationSort: "none" | "ascending" | "descending";
}

export function useUranianDialData({
  natal, params, loading, active, display, transitTime, progressedTime,
  location, activeTab, directionSort, declinationSort,
}: UseUranianDialDataArgs) {
  const [transit, setTransit] = useState<UranianLoad | null>(null);
  const [quantLoad, setQuantLoad] = useState<QuantLoad | null>(null);
  const [progressed, setProgressed] = useState<UranianLoad | null>(null);
  const [people, setPeople] = useState<UranianPerson[]>([]);
  const [peopleError, setPeopleError] = useState("");
  const [synLoads, setSynLoads] = useState<Record<string, SynLoad>>({});

  const paramsKey = JSON.stringify(params || {});
  const radix = useMemo(() => buildVerifiedAstroRadix(natal, params), [natal, paramsKey]);
  const base = Number(display.dialBase) || 90;
  const school = display.school || "classic";
  const personal = useMemo(() => new Set<string>(Array.from(personalSetForSchool(school) as Iterable<string>)), [school]);
  const selectedIds: string[] = Array.isArray(display.synastryPeople) ? display.synastryPeople.slice(0, 4) : [];
  const selectionKey = JSON.stringify(selectedIds);
  const baseOptions = germanyMidpointRequestParams(display, null);
  const optionsKey = JSON.stringify(baseOptions);
  const synKey = JSON.stringify([paramsKey, selectionKey, optionsKey]);
  const currentSyn = (id: string) => (synLoads[id]?.key === synKey ? synLoads[id] : null);

  let ownParams: UranianRecord | null = null;
  try { ownParams = partnerParams({ params }); } catch { /* no valid current-person candidate */ }
  const firstId = selectedIds[0];
  const firstPerson = firstId === "cur" && ownParams
    ? { params: ownParams } : firstId ? currentSyn(firstId) : null;
  const midpointOptions = germanyMidpointRequestParams(display, display.showDavison ? firstPerson?.params : null);
  const quantOptionsKey = JSON.stringify(midpointOptions);
  const quantKey = JSON.stringify([paramsKey, quantOptionsKey]);
  const quantInput = germanyChartParams(params);
  const hasQuantInput = [
    quantInput.date, quantInput.time, quantInput.zone,
    quantInput.lat ?? quantInput.latitude, quantInput.lon ?? quantInput.longitude,
  ].every((value) => value !== undefined && value !== null && String(value).trim() !== "");

  const currentQuant = quantLoad?.key === quantKey ? quantLoad.result : undefined;
  const currentQuantError = quantLoad?.key === quantKey ? quantLoad.error : "";
  const currentDavisonError = quantLoad?.key === quantKey ? quantLoad.davisonError : "";
  const usableDavison = Array.isArray(currentQuant?.davison?.points) ? currentQuant.davison : null;
  const currentQuantWarning = currentQuant ? tnpWarning(currentQuant.tnp, school) : "";

  const natalPoints = useMemo(() => {
    const data = currentQuant;
    const all = pointsFrom(natal, Array.isArray(data?.tnp) ? data.tnp : [], true);
    if (display.showEastPoint && validLon(data?.houseFrames?.eastPoint)) {
      all.push({ id: "EastPoint", lon: data.houseFrames.eastPoint });
    }
    if (display.showVertex && validLon(data?.houseFrames?.vertex)) {
      all.push({ id: "Vertex", lon: data.houseFrames.vertex });
    }
    return display.showTnp && school !== "cosmo" ? all : all.filter((p) => !TNP_IDS.has(p.id));
  }, [natal, currentQuant, display.showTnp, display.showEastPoint, display.showVertex, school]);
  const ready = natalPoints.some((p) => BODY_IDS.has(p.id));

  const requestKey = JSON.stringify([paramsKey, transitTime, optionsKey, location.lat, location.lon]);
  const currentTransit = display.showTransit && transit?.key === requestKey ? transit : null;
  const progressedKey = JSON.stringify([paramsKey, progressedTime]);
  const currentProgressed = display.showProgressed && (!loading || radix.hasBirth) && progressed?.key === progressedKey
    ? progressed : null;

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    archiveRepository.listLocal({ recordType: "chart" }).then((rows) => {
      if (cancelled) return;
      const used: Record<string, number> = {};
      const list: UranianPerson[] = rows.filter((row) => row.recordType === "chart" && row.chart)
        .map((row) => {
          const baseName = row.name || "未命名";
          used[baseName] = (used[baseName] || 0) + 1;
          return { id: `lib:${row.id}`, label: used[baseName] === 1 ? baseName : `${baseName} ·${used[baseName]}`, source: "library" };
        });
      setPeople(list);
      setPeopleError("");
    }).catch((reason) => {
      if (!cancelled) setPeopleError(reason instanceof Error ? reason.message : String(reason));
    });
    return () => { cancelled = true; };
  }, [active]);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    for (const id of JSON.parse(selectionKey) as string[]) {
      if (id !== "cur" && !id.startsWith("lib:")) continue;
      setSynLoads((old) => ({ ...old, [id]: { key: synKey } }));
      (async () => {
        let person = ownParams;
        if (id !== "cur") {
          const record = await archiveRepository.getLocal(id.slice(4));
          if (cancelled) return;
          if (!record || record.recordType !== "chart" || !record.chart) throw new Error("命盘库中找不到完整命盘");
          person = partnerParams(pairSourceChart(record.chart));
        }
        if (!person) throw new Error("当前盘缺少有效出生资料");
        if (!cancelled) setSynLoads((old) => ({ ...old, [id]: { key: synKey, params: person } }));
        const [chart, mp] = await Promise.all([
          calculateChartNative<UranianRecord>({ kind: "astrology", name: "量化盘叠盘人", params: person, fullAstrology: true }),
          calculateChartNative<NativeQuantResponse>({
            kind: "germany", name: "量化盘叠盘人中点",
            params: { ...germanyChartParams(person), ...(JSON.parse(optionsKey) as UranianRecord) }, fullGermany: true,
          }),
        ]);
        const tnpRows = mp?.result?.tnp;
        if (!validTnpRows(tnpRows)) throw new Error("叠盘人中点结果缺少有效虚星");
        const points = pointsFrom(chart, tnpRows, false);
        if (!points.some((p) => BODY_IDS.has(p.id))) throw new Error("叠盘人没有返回星体位置");
        if (!cancelled) {
          setSynLoads((old) => ({ ...old, [id]: { key: synKey, points, params: person, warning: tnpWarning(tnpRows, school) } }));
        }
      })().catch((reason) => {
        if (!cancelled) {
          setSynLoads((old) => ({
            ...old,
            [id]: { ...(old[id]?.key === synKey ? old[id] : {}), key: synKey, error: reason instanceof Error ? reason.message : String(reason) },
          }));
        }
      });
    }
    return () => { cancelled = true; };
  }, [active, synKey]);

  useEffect(() => {
    let cancelled = false;
    if (!active || !hasQuantInput) return;
    const values: UranianRecord = { ...germanyChartParams(params), ...(JSON.parse(quantOptionsKey) as UranianRecord) };
    delete values.cityName; delete values.place; delete values.birth;
    setQuantLoad({ key: quantKey });
    Promise.resolve()
      .then(() => calculateChartNative<NativeQuantResponse>({
        kind: "germany", name: "量化盘", params: values, fullGermany: true, allowPartialDavison: !!values.davison,
      }))
      .then((response) => {
        const result = response?.result;
        const decl = result?.declination;
        if (!Array.isArray(result?.midpoints) || !validTnpRows(result?.tnp) ||
          (values.declination && (!decl || !isRecord(decl.decls) ||
            !Object.values(decl.decls).every(validLon) || !Array.isArray(decl.parallel) ||
            !Array.isArray(decl.contraParallel) || !decl.parallel.every(validDeclinationContact) ||
            !decl.contraParallel.every(validDeclinationContact)))) {
          throw new Error("结果缺少或包含无效的中点、虚星或赤纬接触");
        }
        const davisonError = values.davison && !Array.isArray(result?.davison?.points)
          ? (typeof result?.davisonError === "string" && result.davisonError || "没有返回戴维森盘") : undefined;
        if (!cancelled) setQuantLoad({ key: quantKey, result, davisonError });
      }).catch((reason) => {
        if (!cancelled) setQuantLoad({ key: quantKey, error: reason instanceof Error ? reason.message : String(reason) });
      });
    return () => { cancelled = true; };
  }, [active, quantKey]);

  useEffect(() => {
    if (!active || !display.showTransit) return;
    let cancelled = false;
    let target: string;
    try { target = transitTime || currentInput(String(params.zone || "")); }
    catch (reason) {
      setTransit({ key: requestKey, error: reason instanceof Error ? reason.message : String(reason) });
      return;
    }
    const [date, rawTime] = target.split("T");
    if (!date || !rawTime) return;
    const time = rawTime.length === 5 ? `${rawTime}:00` : rawTime;
    const nextParams: UranianRecord = { ...params, date, time };
    if (location.lat !== "" && location.lon !== "") {
      const lat = Number(location.lat), lon = Number(location.lon);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        Object.assign(nextParams, {
          latitude: lat, longitude: lon,
          lat: transitCoordinate(lat, true), lon: transitCoordinate(lon, false), gpsLat: lat, gpsLon: lon,
        });
      }
    }
    delete nextParams.cityName; delete nextParams.place;
    setTransit({ key: requestKey, target });
    Promise.all([
      calculateChartNative<UranianRecord>({ kind: "astrology", name: "量化盘行运", params: nextParams, fullAstrology: true }),
      calculateChartNative<NativeQuantResponse>({
        kind: "germany", name: "量化盘行运中点",
        params: { ...germanyChartParams(nextParams), ...(JSON.parse(optionsKey) as UranianRecord) }, fullGermany: true,
      }),
    ]).then(([chart, mp]) => {
      const tnpRows = mp?.result?.tnp;
      if (!validTnpRows(tnpRows)) throw new Error("行运中点结果缺少有效虚星");
      const pts = pointsFrom(chart, tnpRows, false);
      if (!pts.some((p) => BODY_IDS.has(p.id))) throw new Error("行运没有返回星体位置");
      if (!cancelled) setTransit({ key: requestKey, target, points: pts, warning: tnpWarning(tnpRows, school) });
    }).catch((reason) => {
      if (!cancelled) setTransit({ key: requestKey, target, error: reason instanceof Error ? reason.message : String(reason) });
    });
    return () => { cancelled = true; };
  }, [active, display.showTransit, transitTime, requestKey]);

  useEffect(() => {
    if (!active || !display.showProgressed) return;
    let cancelled = false;
    let target: string;
    try { target = progressedTime || currentInput(String(params.zone || "")); }
    catch (reason) {
      setProgressed({ key: progressedKey, error: reason instanceof Error ? reason.message : String(reason) });
      return;
    }
    const [targetDate, rawTime] = target.split("T");
    if (!targetDate || !rawTime) return;
    if (!radix.hasBirth) {
      if (loading) return;
      setProgressed({ key: progressedKey, error: radix.reason || "缺少完整出生资料" });
      return;
    }
    const targetTime = rawTime.length === 5 ? `${rawTime}:00` : rawTime;
    setProgressed({ key: progressedKey, target });
    invokeAstroPredictiveNative<NativeProgressedResponse>("astro_predictive_native", {
      method: "progressions", params: { ...radix.params, targetDate, targetTime, orb: 1.5 },
    }).then((result) => {
      const secondary = result?.methods?.find((item) => item.method === "secondary");
      const positions = secondary?.positions;
      if (!Array.isArray(positions)) throw new Error("次限推运结果缺少位置");
      const points: UranianPoint[] = positions
        .filter((p): p is { id: string; lon: number; lonspeed?: unknown } =>
          Boolean(p && typeof p.id === "string" && validLon(p.lon)))
        .map((p) => ({
          id: p.id, lon: ((p.lon % 360) + 360) % 360,
          speed: validLon(p.lonspeed) ? p.lonspeed : null,
        }));
      if (!points.length) throw new Error("次限推运结果没有可用位置");
      const progressedDate = typeof secondary?.progressedDate?.date === "string" ? secondary.progressedDate.date : undefined;
      if (!cancelled) setProgressed({ key: progressedKey, target, progressedDate, points });
    }).catch((reason) => {
      if (!cancelled) setProgressed({ key: progressedKey, target, error: reason instanceof Error ? reason.message : String(reason) });
    });
    return () => { cancelled = true; };
  }, [active, display.showProgressed, progressedTime, progressedKey, radix, loading]);

  const personLabels = useMemo(() => Object.fromEntries(people.map((person) => [person.id, person.label])), [people]);
  const synPeople = selectedIds.map((id, index) => {
    const loaded = currentSyn(id);
    const points = loaded?.points && (display.showTnp && school !== "cosmo"
      ? loaded.points : loaded.points.filter((p) => !TNP_IDS.has(p.id)));
    return { id, index, label: id === "cur" ? "当前盘（当前）" : personLabels[id] || id, load: loaded, points };
  });
  const firstSynReady = Boolean(synPeople[0]?.points?.length);

  const rings = useMemo<UranianRing[]>(() => {
    const next: UranianRing[] = [{ key: "natal", label: "本命", points: natalPoints }];
    if (display.showTransit && currentTransit?.points) {
      next.push({
        key: "transit", label: "行运",
        points: display.showTnp && school !== "cosmo"
          ? currentTransit.points : currentTransit.points.filter((p) => !TNP_IDS.has(p.id)),
      });
    }
    if (display.showProgressed && currentProgressed?.points) {
      next.push({ key: "progressed", label: "次限推运", points: currentProgressed.points });
    }
    if (display.showSolarArc) next.push({ key: "solararc", label: "太阳弧", points: natalPoints });
    synPeople.forEach((person) => {
      if (person.points?.length) next.push({ key: `syn${person.index}`, label: person.label, points: person.points, synastry: true });
    });
    const first = synPeople[0];
    if (display.showComposite && first?.points?.length) {
      const points = compositeChart(natalPoints, first.points) as UranianPoint[];
      if (points.length) next.push({ key: "composite", label: "组合盘", points });
    }
    if (display.showDavison && firstPerson?.params && usableDavison) {
      const davison = usableDavison;
      const angleRows = Object.entries(davison.angles || {}).map(([id, lon]) => ({ id, lon }));
      const points = pointsFrom({ chart: { objects: [...(davison.points || []), ...angleRows] } }, davison.points || [], true);
      const filtered = display.showTnp && school !== "cosmo" ? points : points.filter((p) => !TNP_IDS.has(p.id));
      if (filtered.length) next.push({ key: "davison", label: "戴维森", points: filtered });
    }
    return next;
  }, [natalPoints, display.showTransit, display.showProgressed, display.showSolarArc, display.showTnp,
    display.showComposite, display.showDavison, currentTransit, currentProgressed, school, synKey, synLoads, personLabels, currentQuant]);

  const tree = useMemo<Record<string, MidpointTreeRow[]>>(() => (display.showPicture
    ? midpointTree(natalPoints, base, display.orb, { personal, onlyPersonal: display.onlyPersonal, orbPersonal: display.orbPersonal }) as Record<string, MidpointTreeRow[]>
    : {}),
  [natalPoints, base, display.showPicture, display.orb, display.onlyPersonal, display.orbPersonal, personal]);
  const hubIds = useMemo(() => new Set<string>(display.showPicture
    ? (midpointHubs(natalPoints, base, display.orb, { personal, onlyPersonal: display.onlyPersonal, orbPersonal: display.orbPersonal }) as Array<{ id: string }>)
      .slice(0, 3).map((hub) => hub.id) : []),
  [natalPoints, base, display.showPicture, display.orb, display.onlyPersonal, display.orbPersonal, personal]);
  const scans = useMemo(() => ({ personal, uranian: TNP_IDS, orbPersonal: display.orbPersonal }), [personal, display.orbPersonal]);
  const focus = natalPoints.some((point) => point.id === display.focusFactor) ? display.focusFactor : "";
  const selectedFocus = !ready && display.focusFactor ? display.focusFactor : focus;
  const formulaResult = useMemo<FormulaResult | null>(() => (activeTab === "midpoint" && display.formula && ready
    ? solveFormula(display.formula, natalPoints, base, display.orb, { focus }) as FormulaResult : null),
  [activeTab, display.formula, natalPoints, base, display.orb, focus, ready]);
  const mids = useMemo<MidpointListRow[]>(() => (display.showMidpointList && activeTab === "midpoint"
    ? midpointList(natalPoints, base, scans) as MidpointListRow[] : []),
  [natalPoints, base, scans, display.showMidpointList, activeTab]);
  const orderedMids = useMemo(() => [
    ...mids.filter(isImportantMidpoint), ...mids.filter((row) => !isImportantMidpoint(row)),
  ], [mids]);
  const pictures = useMemo<PlanetaryPictureRow[]>(() => {
    if (!display.showPlanetPicture || activeTab !== "midpoint") return [];
    const rows = planetaryPictures(natalPoints, base, display.orb, { ...scans, limit: focus ? 100000 : 40 }) as PlanetaryPictureRow[];
    return focus ? rows.filter((p) => [p.a, p.b, p.c, p.d].includes(focus)).slice(0, 40) : rows;
  }, [natalPoints, base, display.orb, scans, display.showPlanetPicture, activeTab, focus]);
  const mirrors = useMemo<MirrorContactRow[]>(() => (display.showAntiscia && activeTab === "midpoint"
    ? spiegelContacts(natalPoints, base, display.orb, { ...scans, extendedAxes: display.extendedAxes }) as MirrorContactRow[] : []),
  [natalPoints, base, display.orb, scans, display.showAntiscia, display.extendedAxes, activeTab]);
  const directions = useMemo<DirectionRow[]>(() => (display.showDiffList && activeTab === "solararc"
    ? solarArcDirections(natalPoints, base, { saKey: display.saKey, targetAge: display.diffTargetAge, win: 1, maxAge: 120 }) as DirectionRow[] : []),
  [natalPoints, base, display.showDiffList, display.saKey, display.diffTargetAge, activeTab]);
  const sortedDirections = useMemo(() => directions.toSorted((a, b) =>
    (a[directionSort.column] - b[directionSort.column]) * (directionSort.ascending ? 1 : -1)), [directions, directionSort]);
  const declination = useMemo(() => {
    const value = currentQuant?.declination;
    const values = value?.decls;
    if (!isRecord(values) || !Array.isArray(value?.parallel) || !Array.isArray(value?.contraParallel)) return null;
    const points = Object.entries(values).filter(([id, v]) => validLon(v) && (school !== "cosmo" || !TNP_IDS.has(id))) as [string, number][];
    return { points, parallel: value.parallel as DeclinationContact[], contra: value.contraParallel as DeclinationContact[] };
  }, [currentQuant, school]);
  const sortedDeclinations = useMemo(() => {
    if (!declination) return [];
    if (declinationSort === "none") return declination.points;
    const direction = declinationSort === "ascending" ? 1 : -1;
    return declination.points.toSorted((a, b) => (a[1] - b[1]) * direction);
  }, [declination, declinationSort]);
  const synContacts = activeTab === "contact" ? synPeople.filter((person) => person.points?.length).map((person) => ({
    ...person, rows: crossContacts(natalPoints, person.points, base, display.orb) as Array<{ a1: string; a2: string | null; b: string; sep: number }>,
  })) : [];

  const schoolOptions = SCHOOL_OPTIONS as SchoolOption[];
  const schoolLabel = schoolOptions.find((item) => item.value === school)?.label || school;
  const dialPlainModel = useMemo(
    () => buildDial90PlainModel({
      base, orb: display.orb, hubsCount: hubIds.size, picturesCount: pictures.length,
      topHubs: [...hubIds].slice(0, 4).map((id) => ({ id, count: Array.isArray(tree[id]) ? tree[id].length : undefined })),
      schoolLabel,
    }),
    [base, display.orb, hubIds, pictures.length, tree, schoolLabel],
  );
  const getDialSummary = useMemo(
    () => () => [
      `【汉堡 ${base}° 中点盘摘要】流派：${schoolLabel} · 容许 ${display.orb}° · 行星图 ${pictures.length} 组 · 枢纽 ${hubIds.size} 处`,
      ...pictures.slice(0, 12).map((p) => `  ${uranianName(p.a)}+${uranianName(p.b)}−${uranianName(p.c)}=${uranianName(p.d)} (Δ${p.sep.toFixed(2)}°)`),
    ].join("\n"),
    [base, schoolLabel, display.orb, pictures, hubIds.size],
  );

  return {
    radix, base, school, personal, selectedIds, ownParams, firstId, firstPerson,
    quantKey, hasQuantInput, currentQuant, currentQuantError, currentDavisonError,
    usableDavison, currentQuantWarning, natalPoints, ready, currentTransit, currentProgressed,
    people, peopleError, synPeople, firstSynReady, rings, tree, hubIds, selectedFocus,
    formulaResult, mids, orderedMids, pictures, mirrors, directions, sortedDirections,
    declination, sortedDeclinations, synContacts, schoolOptions, schoolLabel, dialPlainModel, getDialSummary,
  };
}
