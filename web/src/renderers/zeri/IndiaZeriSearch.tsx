import { useCallback, useEffect, useMemo, useState } from "react";
import { XQSelect } from "../../components/xq-ui";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { IN_NAK27, IN_SIGNS } from "../../platform/zeri/indiaZeriConditionTypes.js";
import { indiaZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { chartZoneCurrentCivil } from "../astroOriginalRadixParams";
import { INDIA_AYANAMSA_OPTIONS, normalizeIndiaAyanamsa } from "../vedic/vedicConstants";
import { ConditionBuilder } from "./ConditionBuilder";
import { ZeriScanWorkbench, type ZeriScanFrozen, type ZeriScanRow } from "./ZeriScanWorkbench";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZeriSection } from "./zeriUi";
import { useZeriAiSnapshot, useZeriConditionTree, zeriGeoFromChart, zeriPreviewTime, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";

export type IndiaSearchOptions = { ayanamsa: string; nodeType: string };
type Options = IndiaSearchOptions & { moonNak: number; moonSign: number };

type IndiaSearchProps = ZeriPanelProps & {
  initialScanOptions: IndiaSearchOptions;
  onPickSearch: (payload: ZeriAdoptPayload, options: IndiaSearchOptions) => void;
  active?: boolean;
};

function searchPayload(args: any) {
  const latitude = args.geoParams?.gpsLat, longitude = args.geoParams?.gpsLon;
  if (typeof latitude !== "number" || !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      typeof longitude !== "number" || !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    throw new Error("请选择有效的搜索地点和经纬度。");
  }
  const zone = String(args.geoParams?.zone || "");
  chartZoneCurrentCivil(new Date(), zone);
  const options = args.options as Options;
  const natal = {
    ...(Number.isInteger(options.moonNak) && options.moonNak >= 1 && options.moonNak <= 27 ? { moonNak: options.moonNak } : {}),
    ...(Number.isInteger(options.moonSign) && options.moonSign >= 1 && options.moonSign <= 12 ? { moonSign: options.moonSign - 1 } : {}),
  };
  return { zone, gpsLat: latitude, gpsLon: longitude, ayanamsa: options.ayanamsa, nodeType: options.nodeType,
    conditions: args.tree, ...(Object.keys(natal).length ? { natal } : {}) };
}

function responseResult(response: any, label: string) {
  if (response?.ResultCode !== 0) {
    const error = response?.Result;
    throw new Error(error?.detail ? `${error.err || label}: ${error.detail}` : String(error?.err || `${label}失败`));
  }
  return response.Result;
}

function intervalDuration(row: ZeriScanRow): number | undefined {
  const start = Date.parse(`${row.start.replace(" ", "T")}Z`), end = Date.parse(`${row.end.replace(" ", "T")}Z`);
  return Number.isFinite(start) && Number.isFinite(end) && end >= start ? (end - start) / 60000 : undefined;
}

/** India search keeps its own natal Moon inputs and sends the frozen basis back to the chart. */
export function IndiaZeriSearch({ chart, dateStr, zone, initialScanOptions, onPickSearch, active = true }: IndiaSearchProps) {
  const registry = ZERI_CONDITION_REGISTRIES.india;
  const { tree, setTree } = useZeriConditionTree(registry);
  const [options, setOptions] = useState<Options>(() => ({ ayanamsa: normalizeIndiaAyanamsa(initialScanOptions.ayanamsa),
    nodeType: initialScanOptions.nodeType === "true" ? "true" : "mean", moonNak: 0, moonSign: 0 }));
  const initialOptionsKey = JSON.stringify(initialScanOptions);
  useEffect(() => {
    setOptions(previous => ({ ...previous, ayanamsa: normalizeIndiaAyanamsa(initialScanOptions.ayanamsa),
      nodeType: initialScanOptions.nodeType === "true" ? "true" : "mean" }));
    // Only the host's changed options should reset the search defaults.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOptionsKey]);
  const geo = useMemo(() => zeriGeoFromChart(chart), [chart]);
  const [scanSnapshot, setScanSnapshot] = useState<string | null>(null);
  useZeriAiSnapshot("择日·印度", () => scanSnapshot || "", [scanSnapshot], undefined, false, active);

  const runScan = useCallback(async (args: any) => {
    const base = searchPayload(args);
    const response: any = await invokeUniversalBackendRpc("indiaelectionscan/scan", { ...base, ...args.cfg }, { signal: args.signal });
    if (args.signal?.aborted) throw Object.assign(new Error("扫描已取消"), { name: "AbortError" });
    const result = responseResult(response, "扫描");
    if (!result || !Array.isArray(result.intervals)) throw new Error("搜索未返回有效的命中时段。");
    return { ...result, intervals: result.intervals.map((row: ZeriScanRow) => ({ ...row, durationMin: intervalDuration(row) })) };
  }, []);
  const explainAt = useCallback(async (args: any) => {
    const response: any = await invokeUniversalBackendRpc("indiaelectionscan/explain", { ...searchPayload(args), t: args.t });
    const result = responseResult(response, "判读");
    if (!result?.tree) throw new Error("未返回判读详情。");
    return result;
  }, []);
  const choose = (moment: string, frozen?: ZeriScanFrozen) => {
    if (!moment || !frozen) return;
    const parsed = zeriPreviewTime(moment);
    if (!parsed) return;
    const lat = frozen.geo.lat === "" || frozen.geo.lat == null ? undefined : Number(frozen.geo.lat);
    const lon = frozen.geo.lon === "" || frozen.geo.lon == null ? undefined : Number(frozen.geo.lon);
    onPickSearch({ moment, ...parsed, zone: frozen.geo.zone || zone || "+08:00",
      ...(lat !== undefined && Number.isFinite(lat) ? { latitude: lat } : {}),
      ...(lon !== undefined && Number.isFinite(lon) ? { longitude: lon } : {}),
      ...(frozen.geo.pos ? { pos: frozen.geo.pos } : {}) },
      { ayanamsa: String(frozen.options.ayanamsa), nodeType: String(frozen.options.nodeType) });
  };
  return <div>
    <div className="tianxing-search-options">
      <XQSelect label="搜索岁差制" value={options.ayanamsa} searchable options={INDIA_AYANAMSA_OPTIONS}
        onChange={value => setOptions(previous => ({ ...previous, ayanamsa: String(value) }))} />
      <XQSelect label="搜索交点" value={options.nodeType} options={[{ value: "mean", label: "平交点" }, { value: "true", label: "真交点" }]}
        onChange={value => setOptions(previous => ({ ...previous, nodeType: value }))} />
      <XQSelect label="本命月宿" value={options.moonNak} options={[{ value: 0, label: "未设" }, ...IN_NAK27.map((name: string, index: number) => ({ value: index + 1, label: `${index + 1}. ${name}` }))]}
        onChange={value => setOptions(previous => ({ ...previous, moonNak: Number(value) }))} />
      <XQSelect label="本命月座" value={options.moonSign} options={[{ value: 0, label: "未设" }, ...IN_SIGNS.map((name: string, index: number) => ({ value: index + 1, label: name }))]}
        onChange={value => setOptions(previous => ({ ...previous, moonSign: Number(value) }))} />
    </div>
    <div className="tianxing-search-grid">
      <ZeriSection title="构造条件"><ConditionBuilder compact registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} /></ZeriSection>
      <ZeriSection title="搜索与结果">
        <ZeriScanWorkbench label="印度择日" registry={registry} uiTree={tree} options={options} defaultGeo={geo} zone={zone}
          seedDate={dateStr} initialSpanDays={1} compact needsGeo runScan={runScan} explainAt={explainAt}
          schemeStore={indiaZeriSchemeStore as any} schemeFileLabel="印度择日方案" onTreeChange={setTree}
          onLoadScheme={record => {
            const loaded = record.config?.options;
            if (loaded) setOptions(previous => ({ ...previous, ...loaded } as Options));
          }}
          onPreviewMoment={choose}
          onAdoptMoment={(payload, frozen) => onPickSearch(payload, { ayanamsa: String(frozen?.options.ayanamsa), nodeType: String(frozen?.options.nodeType) })}
          snapshotBuilder={frozen => `印度择日：${frozen.cfg.startDate} ${frozen.cfg.startTime} 至 ${frozen.cfg.endDate} ${frozen.cfg.endTime}，时区 ${frozen.geo.zone}，地点 ${frozen.geo.pos || ""}（${frozen.geo.lat}, ${frozen.geo.lon}），岁差 ${frozen.options.ayanamsa}，交点 ${frozen.options.nodeType}；命中 ${frozen.results.length} 段${frozen.truncated ? "（已截断）" : ""}。\n${frozen.results.slice(0, 20).map(row => `${row.start} — ${row.end}`).join("\n")}`}
          onSnapshotText={setScanSnapshot} />
      </ZeriSection>
    </div>
  </div>;
}
