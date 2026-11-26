import { useCallback, useEffect, useMemo, useState } from "react";
import { XQSelect } from "../../components/xq-ui";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import { qizhengZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { ConditionBuilder } from "./ConditionBuilder";
import { ZeriScanWorkbench, type ZeriScanCfg, type ZeriScanFrozen, type ZeriScanRow } from "./ZeriScanWorkbench";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZeriSection } from "./zeriUi";
import { jdOfLocal, zoneOffsetMinutes } from "./qizhengZeriTime";
import { useZeriAiSnapshot, useZeriConditionTree, zeriGeoFromChart, zeriPreviewTime, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";

export type QizhengSearchOptions = { su28Mode: number; nodeType: string; lilithType: string };
type Props = ZeriPanelProps & { initialScanOptions?: Partial<QizhengSearchOptions>; onPickSearch: (payload: ZeriAdoptPayload, options: QizhengSearchOptions) => void; active?: boolean };

function requestBasis(args: any) {
  const lat = args.geoParams?.gpsLat, lon = args.geoParams?.gpsLon;
  if (typeof lat !== "number" || !Number.isFinite(lat) || Math.abs(lat) > 90 || typeof lon !== "number" || !Number.isFinite(lon) || Math.abs(lon) > 180) {
    throw new Error("请选择有效的搜索地点和经纬度。");
  }
  const zone = String(args.geoParams?.zone || "");
  const offset = zoneOffsetMinutes(zone);
  if (offset === null) throw new Error("搜索时区须为 ±HH:MM 格式。");
  const { su28Mode, nodeType, lilithType } = args.options as QizhengSearchOptions;
  if (su28Mode !== 2 && su28Mode !== 3) throw new Error("当前宿度制暂不能用于找局，请选择回归今宿或开禧古制。");
  return { zone, offset, gpsLat: lat, gpsLon: lon, su28Mode, nodeType, lilithType, conditions: args.tree };
}

function checkedResult(response: any, label: string) {
  if (response?.ResultCode !== 0 || response?.Result?.err) {
    throw new Error(String(response?.Result?.detail || response?.Result?.err || `${label}失败，请重试。`));
  }
  return response.Result;
}

function requestWindow(cfg: ZeriScanCfg) {
  const start = zeriPreviewTime(`${cfg.startDate} ${cfg.startTime}`);
  const end = zeriPreviewTime(`${cfg.endDate} ${cfg.endTime}`);
  if (!start || !end) throw new Error("起止时间无效，结束时间须晚于开始时间。");
  return { startDate: start.dateStr, startTime: `${start.timeStr.slice(0, 5)}:00`, endDate: end.dateStr, endTime: `${end.timeStr.slice(0, 5)}:59` };
}

export function QizhengZeriSearch({ chart, dateStr, zone, initialScanOptions, onPickSearch, active = true }: Props) {
  const registry = ZERI_CONDITION_REGISTRIES.qizheng;
  const { tree, setTree } = useZeriConditionTree(registry);
  const [options, setOptions] = useState<QizhengSearchOptions>(() => ({ su28Mode: initialScanOptions?.su28Mode ?? 2, nodeType: initialScanOptions?.nodeType === "true" ? "true" : "mean", lilithType: initialScanOptions?.lilithType === "true" ? "true" : "mean" }));
  const optionsKey = JSON.stringify(initialScanOptions || {});
  useEffect(() => {
    setOptions({ su28Mode: initialScanOptions?.su28Mode ?? 2, nodeType: initialScanOptions?.nodeType === "true" ? "true" : "mean", lilithType: initialScanOptions?.lilithType === "true" ? "true" : "mean" });
    // Only changes in the host chart reset the search defaults.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionsKey]);
  const geo = useMemo(() => zeriGeoFromChart(chart), [chart]);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  useZeriAiSnapshot("择日·七政", () => snapshot || "", [snapshot], undefined, false, active);

  const runScan = useCallback(async (args: any) => {
    const { offset, ...basis } = requestBasis(args);
    const scanWindow = requestWindow(args.cfg);
    const startJd = jdOfLocal(scanWindow.startDate, scanWindow.startTime, offset);
    const endJd = jdOfLocal(scanWindow.endDate, scanWindow.endTime, offset);
    if (startJd === null || endJd === null || endJd <= startJd) throw new Error("起止时间无效，结束时间须晚于开始时间。");
    if (endJd - startJd > 93) throw new Error("单次找局不能超过 93 天，请缩小时间范围。");
    const response: any = await invokeUniversalBackendRpc("qizhengelectionscan/scan", { ...basis, ...scanWindow }, { signal: args.signal });
    if (args.signal?.aborted) throw Object.assign(new Error("找局已取消"), { name: "AbortError" });
    const result = checkedResult(response, "找局");
    if (!Array.isArray(result?.intervals)) throw new Error("找局未返回有效时段。");
    const rows = result.intervals.map((row: ZeriScanRow) => {
      const startMoment = typeof row?.start === "string" && zeriPreviewTime(row.start);
      const endMoment = typeof row?.end === "string" && zeriPreviewTime(row.end);
      const pickMoment = typeof row?.pick === "string" && zeriPreviewTime(row.pick);
      if (!startMoment || !endMoment || !pickMoment) throw new Error("找局未返回有效时段。");
      const wallMs = (value: { dateStr: string; timeStr: string }) => Date.parse(`${value.dateStr}T${value.timeStr}Z`);
      const start = wallMs(startMoment), end = wallMs(endMoment), pick = wallMs(pickMoment);
      if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isFinite(pick) || end < start || pick < start || pick > end) throw new Error("找局未返回有效时段。");
      return { ...row, durationMin: (end - start) / 60000 };
    });
    return { intervals: rows, truncated: !!result.truncated };
  }, []);
  const explainAt = useCallback(async (args: any) => {
    const { offset, ...basis } = requestBasis(args);
    const moment = zeriPreviewTime(String(args.t || ""));
    if (!moment || jdOfLocal(moment.dateStr, moment.timeStr, offset) === null) throw new Error("无法解析该时刻。");
    const result = checkedResult(await invokeUniversalBackendRpc("qizhengelectionscan/explain", { ...basis, ...requestWindow(args.cfg), t: `${moment.dateStr} ${moment.timeStr.slice(0, 5)}` }), "判读");
    if (!result?.tree) throw new Error("未返回判读详情。");
    return result;
  }, []);
  const pickOptions = (frozen?: ZeriScanFrozen): QizhengSearchOptions => ({ su28Mode: Number(frozen?.options.su28Mode), nodeType: String(frozen?.options.nodeType), lilithType: String(frozen?.options.lilithType) });
  const choose = (moment: string, frozen?: ZeriScanFrozen) => {
    if (!moment || !frozen) return;
    const parsed = zeriPreviewTime(moment);
    if (!parsed) return;
    const latitude = frozen.geo.lat === "" || frozen.geo.lat == null ? undefined : Number(frozen.geo.lat);
    const longitude = frozen.geo.lon === "" || frozen.geo.lon == null ? undefined : Number(frozen.geo.lon);
    onPickSearch({ moment, ...parsed, zone: frozen.geo.zone || zone || "+08:00", ...(Number.isFinite(latitude) ? { latitude } : {}), ...(Number.isFinite(longitude) ? { longitude } : {}), ...(frozen.geo.pos ? { pos: frozen.geo.pos } : {}) }, pickOptions(frozen));
  };

  return <div>
    <div className="tianxing-search-options">
      <XQSelect label="七政宿度制" value={options.su28Mode} options={[...(options.su28Mode !== 2 && options.su28Mode !== 3 ? [{ value: options.su28Mode, label: "当前宿制暂不支持" }] : []), { value: 2, label: "宿制·回归今宿" }, { value: 3, label: "宿制·开禧古制" }]} onChange={value => setOptions(previous => ({ ...previous, su28Mode: Number(value) }))} />
      <XQSelect label="七政罗计取法" value={options.nodeType} options={[{ value: "mean", label: "平交点" }, { value: "true", label: "真交点" }]} onChange={value => setOptions(previous => ({ ...previous, nodeType: String(value) }))} />
      <XQSelect label="七政月孛取法" value={options.lilithType} options={[{ value: "mean", label: "平远地点" }, { value: "true", label: "真远地点" }]} onChange={value => setOptions(previous => ({ ...previous, lilithType: String(value) }))} />
    </div>
    <div className="tianxing-search-grid">
      <ZeriSection title="构造条件"><ConditionBuilder compact registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} /></ZeriSection>
      <ZeriSection title="搜索与结果">
        <ZeriScanWorkbench label="七政择日" registry={registry} uiTree={tree} options={options} defaultGeo={geo} zone={zone} seedDate={dateStr} initialSpanDays={1} compact needsGeo runScan={runScan} explainAt={explainAt}
          schemeStore={qizhengZeriSchemeStore as any} schemeFileLabel="七政择日方案" onTreeChange={setTree}
          onLoadScheme={record => { const loaded = record.config?.options; if (loaded) setOptions(previous => ({ ...previous, ...loaded } as QizhengSearchOptions)); }}
          onPreviewMoment={choose} onAdoptMoment={(payload, frozen) => { if (frozen) onPickSearch(payload, pickOptions(frozen)); }}
          snapshotBuilder={frozen => `七政择日：${frozen.cfg.startDate} ${frozen.cfg.startTime} 至 ${frozen.cfg.endDate} ${frozen.cfg.endTime}，时区 ${frozen.geo.zone}，地点 ${frozen.geo.pos || ""}（${frozen.geo.lat}, ${frozen.geo.lon}）；命中 ${frozen.results.length} 段${frozen.truncated ? "（已截断）" : ""}。\n${frozen.results.slice(0, 20).map(row => `${row.start} — ${row.end}`).join("\n")}`}
          onSnapshotText={setSnapshot} />
      </ZeriSection>
    </div>
  </div>;
}
