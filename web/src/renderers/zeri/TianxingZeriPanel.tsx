import { useCallback, useMemo, useState } from "react";
import * as SO from "../../platform/zeri/scanOrchestrator.js";
import * as SCHEMES from "../../platform/zeri/schemeStore.js";
import { fetchElectionExplain, fetchElectionScan } from "../../platform/zeri/shims/electionScan.js";
import { tianxingSearchRequest } from "../../platform/election/electionNative";
import { ConditionBuilder } from "./ConditionBuilder";
import { ZeriScanWorkbench, type ZeriScanFrozen, type ZeriSearchArchiveControls } from "./ZeriScanWorkbench";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriSection } from "./zeriUi";
import { notFetchedLine, useZeriAiSnapshot, useZeriConditionTree, zeriGeoFromChart, zeriPreviewTime, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import { XQSelect } from "../../components/xq-ui";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";

/**
 * 天星择日分册（原版 TianxingElectionMain 的移动端等价物；西占征象搜索）。
 *
 * 真实值链：条件注册表编译（原版 compileTree 产后端条件树）→ 原生 Rust
 * `universal_backend_rpc` 端点族 electionscan/scan|conditiontypes|explain
 * （引擎已全量随包：election_scan_engine + support/leaves/ext_leaves，
 * 与原版 astropy election_scan.py 家族同源、金标逐例逐字段比对）。
 * 找局=runSegmentedRemoteScan（原版 scanOrchestrator：按自然月分段 → 段界无缝拼接 → 流式进度）；
 * 桌面与网页走同一通道：shim 调 tauriBridge.invokeUniversalBackendRpc（桌面 invoke /
 * 网页 POST /api/v1/predict/native），失败把后端/传输真实错误原文上屏，绝不产估算值。
 * 「选中时刻星盘正文」段依赖 astroAiSnapshot 快照模块：参考工程有 utils/astroAiSnapshot.js，
 * 本仓未随包该模块、也无对应后端能力，故本版不提供该段（不产估算值）。
 */
export function TianxingZeriPanel(props: ZeriPanelProps & ZeriSearchArchiveControls & { compact?: boolean; initialScanOptions?: Record<string, unknown>; onPickSearch?: (payload: ZeriAdoptPayload, options: Record<string, unknown>) => void }) {
  const registry = ZERI_CONDITION_REGISTRIES.tianxing;
  const { tree, setTree, outcome } = useZeriConditionTree(registry, props.initialSavedSearch?.tree as ZeriUiNode | undefined);
  const [scanSnap, setScanSnap] = useState<string | null>(null);
  const [scanOptions, setScanOptions] = useState<Record<string, unknown>>(() => ({ ...props.initialScanOptions, ...props.initialSavedSearch?.options }));

  const compileJson = useMemo(() => {
    if (!outcome.ok) return "";
    try {
      return JSON.stringify(outcome.compiled, null, 2);
    } catch {
      return "";
    }
  }, [outcome.ok, outcome.compiled]);

  const defaultGeo = useMemo(() => zeriGeoFromChart(props.chart), [props.chart]);
  const previewSearchMoment = (moment: string, frozen?: ZeriScanFrozen) => {
    const parsed = zeriPreviewTime(moment);
    if (!parsed || !frozen || !props.onPickSearch) return;
    const lat = Number(frozen.geo.lat), lon = Number(frozen.geo.lon);
    props.onPickSearch({ moment, ...parsed, zone: frozen.geo.zone || props.zone || "+08:00",
      ...(frozen.geo.lat && Number.isFinite(lat) ? { latitude: lat } : {}),
      ...(frozen.geo.lon && Number.isFinite(lon) ? { longitude: lon } : {}),
      ...(frozen.geo.pos ? { pos: frozen.geo.pos } : {}) }, frozen.options);
  };

  const runScan = useCallback(async (args: any) => {
    const payload = tianxingSearchRequest(args.cfg, args.geoParams, args.options, args.tree);
    return await SO.runSegmentedRemoteScan({
      payload,
      fetchFn: fetchElectionScan,
      onProgress: args.onProgress,
      signal: args.signal,
    });
  }, []);

  const explainAt = useCallback(async (args: any) => {
    const payload = tianxingSearchRequest(args.cfg, args.geoParams, args.options, args.tree);
    return await fetchElectionExplain({
      ...payload,
      t: `${args.t || ""}`,
    });
  }, []);

  useZeriAiSnapshot("择日·天星", () => {
    const lines: string[] = [];
    const geo = defaultGeo;
    if (props.dateStr) {
      lines.push(`搜索起点：${props.dateStr} ${props.timeStr || ""}（时区 ${props.zone || "+08:00"}）`);
    } else {
      lines.push(notFetchedLine("搜索时间", "缺 dateStr 参数"));
    }
    lines.push(geo.lat && geo.lon
      ? `搜索地点：经度 ${geo.lon}　纬度 ${geo.lat}${geo.pos ? `（${geo.pos}）` : ""}`
      : notFetchedLine("搜索地点", "缺实测经纬度（面板输入或宿主 chart.params）"));
    lines.push(outcome.ok
      ? `征象条件（compileTree 产物，${outcome.enabledLeaves} 条启用）：${compileJson.replace(/\s+/g, " ").slice(0, 400)}`
      : `征象条件：编译不通过——${outcome.error}`);
    if (scanSnap && scanSnap.trim()) {
      lines.push("", scanSnap);
    } else {
      lines.push(notFetchedLine("命中区间", "本次未执行找局（面板为按需实算，未点「找局」）"));
    }
    return lines.join("\n");
  }, [props.dateStr, props.timeStr, props.zone, outcome.ok, outcome.error, compileJson, defaultGeo.lat, defaultGeo.lon, scanSnap]);

  return (
    <div style={{ padding: props.compact ? 0 : 12 }}>
      {!props.dateStr || !props.timeStr ? (
        <div role="status" style={{ marginBottom: 8, fontSize: 12, color: ZERI_C.danger }}>
          未取数：请先填写搜索的起止时间和地点。
        </div>
      ) : null}
      {props.compact && <div className="tianxing-search-options">
        <XQSelect label="搜索黄道" value={Number(scanOptions.zodiacal) === 1 ? `sidereal:${scanOptions.siderealAyanamsa || "lahiri"}` : "tropical"}
          onChange={value => setScanOptions(previous => value === "tropical" ? { ...previous, zodiacal: 0, siderealAyanamsa: "" } : { ...previous, zodiacal: 1, siderealAyanamsa: value.slice(9) })}
          options={[{ value: "tropical", label: "回归黄道" }, ...ASTRO_SIDEREAL_AYANAMSA_OPTIONS.map(item => ({ value: `sidereal:${item.value}`, label: `恒星黄道 · ${item.label}` }))]} />
        <XQSelect label="搜索宫制" value={Number(scanOptions.hsys ?? 0)} onChange={value => setScanOptions(previous => ({ ...previous, hsys: value }))} options={ASTRO_FULL_HOUSE_SYSTEMS.map(item => ({ value: item.value, label: item.label }))} />
      </div>}
      <div className={props.compact ? "tianxing-search-grid" : undefined}>
      <ZeriSection title={props.compact ? "构造征象" : "征象搜索"} hint={props.compact ? undefined : "西占征象条件 → 找局扫描按当前条件实算"}>
        <ConditionBuilder registry={registry} tree={tree} compact={props.compact} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      {!props.compact && <ZeriSection title="搜索窗口">
        <ZeriKV label="起始" value={props.dateStr ? `${props.dateStr} ${props.timeStr || ""}` : null} />
        <ZeriKV label="时区" value={props.zone || "+08:00"} />
        <ZeriKV label="跨段上限" value={`${SO.MAX_SPAN_DAYS_TOTAL} 天（约 5 年）`} />
        <ZeriKV label="命中上限" value={`${SO.MAX_TOTAL_HITS} 条`} />
      </ZeriSection>}

      <ZeriSection
        title={props.compact ? "搜索与结果" : "找局工作台（逐月分段扫描）与命中区间"}
      >
        <ZeriScanWorkbench
          label="天星择日"
          registry={registry}
          uiTree={tree}
          options={scanOptions}
          step="hourly"
          presetProfile="none"
          needsGeo
          defaultGeo={defaultGeo}
          zone={props.zone}
          seedDate={props.dateStr}
          initialSpanDays={props.compact ? 31 : 1}
          compact={props.compact}
          initialSavedSearch={props.initialSavedSearch}
          onSavedSearchChange={props.onSavedSearchChange}
          runScan={runScan}
          explainAt={explainAt}
          durationOf={(row) => (Number(row.durationMin) >= 90 ? `${(Number(row.durationMin) / 60).toFixed(1)}小时` : `${Math.round(Number(row.durationMin) || 0)}分`)}
          schemeStore={SCHEMES as any}
          schemeFileLabel="天星择日方案"
          onLoadScheme={record => { if (record.config?.options) setScanOptions(record.config.options); }}
          onTreeChange={(next) => setTree(next)}
          snapshotBuilder={(f) => {
            // AI 快照 [命中区间] 段：仅在**真实**找局结果时产段（空结果/未执行一律不产，绝不填示例）。
            if (!f.results || !f.results.length) return "";
            const lines = [`天星择日找局（原生 electionscan/scan）：${f.results.length} 个命中窗${f.truncated ? "（已达上限截断）" : ""}`];
            for (const row of f.results.slice(0, 20)) {
              const d = Number(row.durationMin);
              lines.push(`· ${row.start} — ${row.end}；候选时刻 ${row.pick || row.start}（${Number.isFinite(d) && d >= 90 ? `${(d / 60).toFixed(1)}小时` : `${Math.round(d) || 0}分`}）`);
            }
            if (f.results.length > 20) {
              lines.push(`…共 ${f.results.length} 行（仅列前 20）`);
            }
            return lines.join("\n");
          }}
          onSnapshotText={setScanSnap}
          onPreviewMoment={props.onPickSearch ? previewSearchMoment : undefined}
          onAdoptMoment={props.onPickSearch ? (payload, frozen) => props.onPickSearch?.(payload, frozen?.options || {}) : props.onAdoptMoment}
        />
      </ZeriSection>
      </div>
    </div>
  );
}
