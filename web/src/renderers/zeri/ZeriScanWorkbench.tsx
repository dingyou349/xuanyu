import { useEffect, useMemo, useRef, useState } from "react";
import { finishZeriSavedSearch, freezeZeriSavedSearch } from "../../platform/zeri/zeriCase";
import { ZeriTab } from "./zeriUi";
import { Tabs, TabsContent, TabsList } from "../../components/ui/tabs";
import { compileUiTree, filterEnabled, type ZeriUiNode } from "./zeriRegistries";
import {
  addDays, BEIJING_SCAN_GEO, createAbort, defaultZeriSearchRange, geoParamsOf,
  pickStart, pickZeriSearchMoment, scanPresetsFor, schemeConfigOf, todayStr,
  uiJsonOf, zeriScanAdoptPayload, ZONE_FALLBACK,
  type ZeriScanCfg, type ZeriScanFrozen, type ZeriScanGeo, type ZeriScanRow,
  type ZeriScanSchemeRecord, type ZeriScanWorkbenchProps, type ZeriSchemeHistoryEntry,
  type ZeriSchemeStore, type ZeriSearchArchiveControls, type ZeriSnapshotBuilderInput,
} from "./zeriScanHelpers";
import { ZeriScanResultsTab } from "./ZeriScanResultsTab";
import { useZeriScanSchemes, ZeriScanSchemesTab } from "./ZeriScanSchemesTab";
import { ZeriScanSettingsTab } from "./ZeriScanSettingsTab";
import {
  asZeriRecord, isAbortError, isZeriRecord, zeriErrorMessage,
  type ZeriAbortHandle, type ZeriExplainEntry, type ZeriExplainNode, type ZeriScanProgress,
} from "./zeriTypes";

export {
  defaultZeriSearchRange, geoParamsOf, pickZeriSearchMoment, zeriScanAdoptPayload,
  type ZeriScanCfg, type ZeriScanFrozen, type ZeriScanGeo, type ZeriScanRow,
  type ZeriScanSchemeRecord, type ZeriScanWorkbenchProps, type ZeriSchemeHistoryEntry,
  type ZeriSchemeStore, type ZeriSearchArchiveControls, type ZeriSnapshotBuilderInput,
};

/**
 * 择日「找局工作台」（移动端等价物；原版 QimenZeriWorkbench 等十分册工作台）。
 *
 * 真实值纪律：扫描/判读只走各分册随包引擎（runScan/explainAt 由面板注入同一引擎函数），
 * 本组件零判据、零示例行；空结果/失败/条件编译不通过一律显式上屏。
 * 冻结纪律（原版同律）：点「找局」瞬间冻结 cfg/geo/options/编译树/UI 树（frozenRef），
 * 结果行起盘预览与「详情▼」判读恒用冻结值；此后改动输入只标「上一次找局」警示。
 */
export function ZeriScanWorkbench(props: ZeriScanWorkbenchProps) {
  const {
    label, registry, uiTree, options, paramsSlot, optionsSummary, defaultGeo, zone,
    step = "hourly", presetProfile = step === "daily" ? "huangli" : "standard", needsGeo = true,
    seedDate, initialSpanDays = 1, compact = false, runScan, explainAt, badgeColumns, durationOf,
    schemeStore, schemeFileLabel, onPreviewMoment, rowPreview, onAdoptMoment, onLoadScheme, onTreeChange,
  } = props;
  const onSnapshotTextRef = useRef(props.onSnapshotText);
  onSnapshotTextRef.current = props.onSnapshotText;
  const snapshotBuilderRef = useRef(props.snapshotBuilder);
  snapshotBuilderRef.current = props.snapshotBuilder;
  const explainAtRef = useRef(explainAt);
  explainAtRef.current = explainAt;
  const runScanRef = useRef(runScan);
  runScanRef.current = runScan;
  const onSavedSearchRef = useRef(props.onSavedSearchChange);
  onSavedSearchRef.current = props.onSavedSearchChange;

  const [savedSearch] = useState(() => props.initialSavedSearch);
  const referenceDefaults = compact ? registry.scanDefaults : undefined;
  const initialGeo = referenceDefaults?.location === "beijing" ? BEIJING_SCAN_GEO : defaultGeo;
  const [cfg, setCfg] = useState<ZeriScanCfg>(() =>
    savedSearch?.cfg ?? defaultZeriSearchRange(referenceDefaults ? undefined : seedDate, initialSpanDays));
  const [geo, setGeo] = useState<ZeriScanGeo>(() => {
    const savedGeo = savedSearch?.geo;
    return {
      ...initialGeo,
      lat: String(savedGeo?.gpsLat ?? savedGeo?.lat ?? initialGeo?.lat ?? ""),
      lon: String(savedGeo?.gpsLon ?? savedGeo?.lon ?? initialGeo?.lon ?? ""),
      ...(typeof savedGeo?.lonDms === "string" ? { lonDms: savedGeo.lonDms } : {}),
      pos: savedGeo?.pos ?? initialGeo?.pos ?? "",
      zone: savedGeo?.zone || initialGeo?.zone || zone || ZONE_FALLBACK,
    };
  });
  const [pickerOpen, setPickerOpen] = useState(false);

  // 宿主盘经纬度后到（chart 异步就绪）时补种，不覆盖用户已填值
  useEffect(() => {
    if (!initialGeo || referenceDefaults?.location === "beijing") return;
    setGeo((g) => {
      const next = { ...g };
      let changed = false;
      if ((next.lat === undefined || next.lat === "") && initialGeo.lat) { next.lat = initialGeo.lat; changed = true; }
      if ((next.lon === undefined || next.lon === "") && initialGeo.lon) { next.lon = initialGeo.lon; changed = true; }
      if (!next.pos && initialGeo.pos) { next.pos = initialGeo.pos; changed = true; }
      return changed ? next : g;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialGeo?.lat, initialGeo?.lon, initialGeo?.pos, referenceDefaults?.location]);

  const [initialFrozen] = useState<ZeriScanFrozen | null>(() => {
    if (!savedSearch?.results) return null;
    const compiled = compileUiTree(registry, uiTree);
    if (!compiled.ok) return null;
    return { cfg, geo, options, tree: compiled.compiled, uiTree, uiJson: uiJsonOf(cfg, geo, options, uiTree) };
  });
  const frozenRef = useRef(initialFrozen);
  const abortRef = useRef<ZeriAbortHandle | null>(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; hits: number } | null>(null);
  const [results, setResults] = useState<ZeriScanRow[] | null>(() => (initialFrozen ? savedSearch!.results : null));
  const [truncated, setTruncated] = useState(() => !!(initialFrozen && savedSearch?.truncated));
  const [scanErr, setScanErr] = useState("");
  const [adoptMsg, setAdoptMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [scanEpoch, setScanEpoch] = useState(0);
  const [tab, setTab] = useState<"scan" | "result" | "schemes">(() => (initialFrozen ? "result" : "scan"));
  const [expandKey, setExpandKey] = useState("");
  const [explainMap, setExplainMap] = useState<Record<string, ZeriExplainEntry>>(() =>
    Object.fromEntries((savedSearch?.explanations ?? []).flatMap((entry, i) => (entry ? [[`0:${i}`, entry]] : []))));

  const outcome = useMemo(() => compileUiTree(registry, uiTree), [registry, uiTree]);
  const frozen = frozenRef.current;
  const resultsStale = !!(frozen && frozen.uiJson !== uiJsonOf(cfg, geo, options, uiTree));

  const schemeState = useZeriScanSchemes({
    schemeStore, registry, cfg, geo, options, uiTree, scanEpoch,
    setCfg, setGeo, onLoadScheme, onTreeChange, onSchemeLoaded: () => setTab("scan"),
  });

  const explainFrozenRow = (source: ZeriScanFrozen, row: ZeriScanRow) => explainAtRef.current?.({
    cfg: source.cfg, geoParams: geoParamsOf(source.geo, zone || ""), options: source.options, tree: source.tree,
    t: pickStart(row),
  });

  useEffect(() => {
    const saveSearch = onSavedSearchRef.current;
    if (!saveSearch) return;
    const source = results && !scanning ? frozenRef.current : null;
    const savedGeo = source?.geo ?? geo;
    const explanations = source && results === savedSearch?.results ? savedSearch.explanations : undefined;
    const search = freezeZeriSavedSearch({
      cfg: source?.cfg ?? cfg,
      geo: { ...savedGeo, ...geoParamsOf(savedGeo, zone || "") },
      options: source?.options ?? options,
      tree: source?.uiTree ?? filterEnabled(uiTree) ?? uiTree,
      results: source ? results : null,
      truncated: Boolean(source && truncated),
      explanations,
    });
    const finish = source && !explanations && explainAtRef.current
      ? () => finishZeriSavedSearch(search, (row) => explainFrozenRow(source, row))
      : undefined;
    saveSearch({ search, finish });
  }, [cfg, geo, options, uiTree, zone, results, truncated, scanning]);

  // ── 快照上抛（有真实结果才报；无扫描回 null） ──
  useEffect(() => {
    const report = onSnapshotTextRef.current;
    if (!report) return;
    const fz = frozenRef.current;
    const builder = snapshotBuilderRef.current;
    if (!fz || results == null || !builder) { report(null); return; }
    let text: string | null = null;
    try {
      text = builder({
        ...fz, results, truncated,
        explainAt: (row: ZeriScanRow) => {
          try { return explainFrozenRow(fz, row) ?? null; }
          catch { return null; }
        },
      }) || null;
    } catch { text = null; }
    report(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [results, truncated, scanEpoch]);

  const cancelScan = () => {
    try { abortRef.current?.abort(); } catch { /* 忽略 */ }
  };

  const runScanNow = async () => {
    if (scanning) return;
    const compiled = outcome;
    if (!compiled.ok) {
      setScanErr(`请修正搜索条件：${compiled.error}`);
      setTab("result");
      return;
    }
    let frozenUiTree: ZeriUiNode;
    try {
      const filtered = filterEnabled(uiTree);
      frozenUiTree = structuredClone(filtered || uiTree);
    } catch {
      frozenUiTree = structuredClone(uiTree);
    }
    const fz: ZeriScanFrozen = {
      cfg: { ...cfg }, geo: { ...geo, zone: geo.zone || zone || ZONE_FALLBACK }, options: { ...options },
      tree: compiled.compiled, uiTree: frozenUiTree, uiJson: uiJsonOf(cfg, geo, options, uiTree),
    };
    frozenRef.current = fz;
    try {
      schemeStore.pushHistory(schemeConfigOf(fz.cfg, fz.geo, fz.options), fz.uiTree);
      schemeState.bumpSchemes();
    } catch { /* 历史落盘失败不阻断找局 */ }
    const abortHandle = createAbort();
    abortRef.current = abortHandle;
    setScanning(true); setProgress(null); setResults(null); setTruncated(false); setScanErr("");
    setAdoptMsg(null); setExpandKey(""); setExplainMap({});
    setScanEpoch((e) => e + 1);
    setTab("result");
    try {
      const res = await runScanRef.current({
        cfg: step === "daily" ? { startDate: fz.cfg.startDate, endDate: fz.cfg.endDate } : fz.cfg,
        geoParams: geoParamsOf(fz.geo, zone || ""),
        options: fz.options,
        tree: fz.tree,
        signal: abortHandle.signal,
        onProgress: (p: ZeriScanProgress | null | undefined) => {
          if (!p) return;
          setProgress({ done: p.done, total: p.total, hits: p.hits });
          if (Array.isArray(p.partial) && p.partial.length) setResults(p.partial.slice());
        },
      });
      const resRec = asZeriRecord(res);
      setResults(Array.isArray(resRec?.intervals) ? (resRec.intervals as ZeriScanRow[]) : []);
      setTruncated(Boolean(resRec?.truncated));
      setScanning(false); setProgress(null);
    } catch (e: unknown) {
      setScanning(false); setProgress(null);
      if (!isAbortError(e)) setScanErr(zeriErrorMessage(e, "找局失败"));
    }
  };

  const previewAt = (moment: string) => {
    const fz = frozenRef.current;
    if (fz) onPreviewMoment?.(moment, fz);
  };

  const openExplain = (index: number, row: ZeriScanRow) => {
    const ck = `${scanEpoch}:${index}`;
    if (expandKey === ck) { setExpandKey(""); return; }
    setExpandKey(ck);
    if (explainMap[ck] || !explainAtRef.current) return;
    const fz = frozenRef.current;
    if (!fz) return;
    setExplainMap((m) => ({ ...m, [ck]: { loading: true } }));
    Promise.resolve()
      .then(() => explainFrozenRow(fz, row))
      .then((rsp) => {
        const rec = asZeriRecord(rsp);
        const tree = isZeriRecord(rec?.tree) ? (rec.tree as ZeriExplainNode) : null;
        const err = typeof rec?.err === "string" ? rec.err : "";
        setExplainMap((m) => ({ ...m, [ck]: { tree, err } }));
      })
      .catch((e: unknown) => setExplainMap((m) => ({ ...m, [ck]: { err: zeriErrorMessage(e, "判读失败") } })));
  };

  const adoptRow = (row: ZeriScanRow) => {
    if (!onAdoptMoment) return;
    const fz = frozenRef.current;
    if (!fz) { setAdoptMsg({ ok: false, text: "请重新找局后再采用。" }); return; }
    const moment = pickStart(row);
    const payload = zeriScanAdoptPayload(moment, fz.geo, zone);
    if (!payload) { setAdoptMsg({ ok: false, text: "这一局的时刻无效，请重新找局。" }); return; }
    try {
      onAdoptMoment(payload, fz);
      onPreviewMoment?.("");
      setAdoptMsg({ ok: true, text: `已采用 ${payload.dateStr} ${payload.timeStr}（时区 ${payload.zone}）。` });
    } catch {
      setAdoptMsg({ ok: false, text: "采用失败，请重试。" });
    }
  };

  const applyPreset = (days: number) => {
    const startDate = todayStr();
    setCfg((c) => ({
      ...c, startDate, startTime: step === "daily" ? c.startTime : "00:00",
      endDate: addDays(startDate, days), endTime: step === "daily" ? c.endTime : "23:59",
    }));
  };

  return (
    <Tabs unstyled value={tab} onValueChange={(value) => setTab(value as typeof tab)}>
      <div className="zeri-scan-tabs-bar">
        <TabsList variant="segmented" shape="rounded" activateOnFocus aria-label="找局工作台" className="zeri-scan-tabs-list">
          <ZeriTab value="scan" text="扫描设置" active={tab === "scan"} />
          <ZeriTab value="result" text={results ? `找局结果(${results.length})` : "找局结果"} active={tab === "result"} />
          <ZeriTab value="schemes" text={`方案库(${schemeState.schemes.length})`} active={tab === "schemes"} />
        </TabsList>
        <span className="zeri-scan-spacer" />
        <span className="zeri-scan-title-tag">{label}</span>
      </div>
      <TabsContent unstyled keepMounted value="scan">
        {tab === "scan" ? (
          <ZeriScanSettingsTab
            compact={compact} step={step} needsGeo={needsGeo} zone={zone}
            cfg={cfg} setCfg={setCfg} geo={geo} setGeo={setGeo}
            presets={scanPresetsFor(presetProfile)} onApplyPreset={applyPreset}
            paramsSlot={paramsSlot} optionsSummary={optionsSummary} outcome={outcome}
            scanning={scanning} hasReferenceDefaults={Boolean(referenceDefaults)}
            onRunScan={() => { void runScanNow(); }} onCancelScan={cancelScan}
            scanErr={scanErr} pickerOpen={pickerOpen} setPickerOpen={setPickerOpen}
          />
        ) : null}
      </TabsContent>
      <TabsContent unstyled keepMounted value="result">
        {tab === "result" ? (
          <ZeriScanResultsTab
            compact={compact} step={step} scanning={scanning} progress={progress}
            results={results} truncated={truncated} scanErr={scanErr} adoptMsg={adoptMsg}
            resultsStale={resultsStale} scanEpoch={scanEpoch} expandKey={expandKey}
            explainMap={explainMap} frozen={frozen} uiTree={uiTree} registry={registry}
            badgeColumns={badgeColumns} durationOf={durationOf} rowPreview={rowPreview}
            canAdopt={Boolean(onAdoptMoment)} onCancelScan={cancelScan}
            onPreviewAt={previewAt} onOpenExplain={openExplain} onAdoptRow={adoptRow}
          />
        ) : null}
      </TabsContent>
      <TabsContent unstyled keepMounted value="schemes">
        {tab === "schemes" ? (
          <ZeriScanSchemesTab
            schemeName={schemeState.schemeName} setSchemeName={schemeState.setSchemeName}
            schemeMsg={schemeState.schemeMsg} schemes={schemeState.schemes} history={schemeState.history}
            schemeFileLabel={schemeFileLabel} schemeStore={schemeStore}
            renameId={schemeState.renameId} setRenameId={schemeState.setRenameId}
            renameText={schemeState.renameText} setRenameText={schemeState.setRenameText}
            onSaveCurrent={schemeState.onSaveCurrent} onImportFile={schemeState.onImportFile}
            onApplyScheme={schemeState.onApplyScheme} onCommitRename={schemeState.onCommitRename}
            onDeleteScheme={schemeState.onDeleteScheme}
          />
        ) : null}
      </TabsContent>
    </Tabs>
  );
}
