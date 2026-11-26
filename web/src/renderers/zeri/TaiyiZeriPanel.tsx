import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import * as TYSE from "../../platform/zeri/taiyiZeriScanEngine.js";
import * as TYSNAP from "../../platform/zeri/taiyiZeriSnapshot.js";
import { taiyiZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { TAIYI_ACCUM_OPTIONS } from "../../platform/taiyi/compute";
import { ConditionBuilder } from "./ConditionBuilder";
import { ZeriScanWorkbench, type ZeriScanFrozen } from "./ZeriScanWorkbench";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriSection, ZeriSelect } from "./zeriUi";
import { DEFAULT_ZERI_ZONE, notFetchedLine, useZeriAiSnapshot, useZeriConditionTree, zeriDateTimeOf, zeriGeoFromChart, zeriPreviewTime, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";

/**
 * 太乙择日分册（原版 TaiyiZeriMain + TaiyiZeriWorkbench 的移动端等价物）。
 *
 * 真实值来源：`taiyiZeriScanEngine.computeTaiyiScanPan`（buildLocalNongliLite → liteToTaiyiNongli
 * → calcTaiyi → applyTaiyiSchool 流派六轴；时计太乙恒 style=3，逐时找局对象）。
 * 找局工作台=scanTaiyi 逐时辰找局；结果行点击=本面板内按该时刻起盘预览（移动端不回写宿主）。
 * 缺时刻显式未取数。
 */

interface TaiyiPanelOptions {
  [key: string]: any;
  tn: number;
  after23NewDay: number;
  lateZiHourUseNextDay: number;
}

const TAIYI_DEFAULT_OPTIONS: TaiyiPanelOptions = { tn: 0, after23NewDay: 0, lateZiHourUseNextDay: 1 };

export function TaiyiZeriPanel(props: ZeriPanelProps & { compact?: boolean; initialScanOptions?: Record<string, unknown>; onPickSearch?: (payload: ZeriAdoptPayload, options: Record<string, unknown>) => void }) {
  const registry = ZERI_CONDITION_REGISTRIES.taiyi;
  const { tree, setTree, outcome } = useZeriConditionTree(registry);
  const [options, setOptions] = useState<TaiyiPanelOptions>(() => ({ ...TAIYI_DEFAULT_OPTIONS, ...(props.initialScanOptions || {}) }));
  const initialOptionsKey = JSON.stringify(props.initialScanOptions || {});
  useEffect(() => {
    if (props.compact) setOptions(previous => ({ ...previous, ...(props.initialScanOptions || {}) }));
  }, [initialOptionsKey, props.compact]);
  const [previewMoment, setPreviewMoment] = useState<string | null>(null);
  const [scanSnap, setScanSnap] = useState<string | null>(null);

  const hostCtx = zeriDateTimeOf(props);
  const preview = previewMoment ? zeriPreviewTime(previewMoment) : null;
  const ctx = useMemo(
    () => (preview ? zeriDateTimeOf({ dateStr: preview.dateStr, timeStr: preview.timeStr, zone: props.zone }) : hostCtx),
    [preview?.dateStr, preview?.timeStr, hostCtx, props.zone],
  );

  const pan = useMemo(() => {
    if (!ctx) return null;
    try {
      return TYSE.computeTaiyiScanPan({ zone: ctx.zone, ad: 1 }, options, ctx.dateStr, ctx.timeStr);
    } catch {
      return null;
    }
  }, [ctx, options]);

  useZeriAiSnapshot("择日·太乙", () => {
    if (!ctx) return scanSnap || "";
    const lines = [`时间：${ctx.dateStr} ${ctx.timeStr}（时区 ${ctx.zone}）`];
    if (previewMoment) {
      lines.push(`预览来源：找局结果行 ${previewMoment}（本面板内预览，未回写宿主）`);
    }
    if (pan) {
      const kook = pan.kook || {};
      lines.push(`局：${kook.text || ""}（理人 ${kook.year || "—"}）`);
      lines.push(`太乙落宫：${pan.taiyiPalace || "—"}（数 ${pan.taiyiNum ?? "—"}）`);
      lines.push(`文昌：${pan.skyeyes || "—"}　始击：${pan.sf || "—"}`);
      lines.push(`主算 ${pan.homeCal ?? "—"}　客算 ${pan.awayCal ?? "—"}　定算 ${pan.setCal ?? "—"}`);
      lines.push(`计神：${pan.jigod || "—"}　合神：${pan.hegod || "—"}`);
      lines.push(`大游 ${pan.bigyoNum ?? "—"}　小游 ${pan.smyoNum ?? "—"}　五福 ${pan.wufuNum ?? "—"}`);
      lines.push(`古法公式：${TAIYI_ACCUM_OPTIONS.find((o: any) => o.value === options.tn)?.label || options.tn}`);
    } else {
      lines.push(notFetchedLine("太乙盘", "该时刻起盘返回空（lunar 域外或供数失败）"));
    }
    lines.push(outcome.ok ? `择时条件（已编译）：${outcome.enabledLeaves} 条启用` : `择时条件：编译不通过——${outcome.error}`);
    if (scanSnap) {
      lines.push("", scanSnap);
    }
    return lines.join("\n");
  }, [ctx?.dateStr, ctx?.timeStr, pan, options, outcome.ok, outcome.error, previewMoment, scanSnap, props.compact], undefined, !props.compact);

  const paramSelects = (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
      <ZeriSelect value={options.tn} options={TAIYI_ACCUM_OPTIONS as any} onChange={(v) => setOptions((o) => ({ ...o, tn: Number(v) }))} width={150} />
    </div>
  );

  if (props.compact) {
    const pick = (moment: string, frozen?: ZeriScanFrozen) => {
      const parsed = zeriPreviewTime(moment);
      if (!parsed || !frozen || !props.onPickSearch) return;
      const lat = Number(frozen.geo.lat), lon = Number(frozen.geo.lon);
      props.onPickSearch({ moment, ...parsed, zone: frozen.geo.zone || props.zone || DEFAULT_ZERI_ZONE,
        ...(frozen.geo.lat !== "" && Number.isFinite(lat) ? { latitude: lat } : {}),
        ...(frozen.geo.lon !== "" && Number.isFinite(lon) ? { longitude: lon } : {}),
        ...(frozen.geo.pos ? { pos: frozen.geo.pos } : {}) }, frozen.options);
    };
    return <div className="taiyi-zeri-search">
      <div className="tianxing-search-options"><ZeriSelect label="找局古法公式" value={options.tn} options={TAIYI_ACCUM_OPTIONS as any}
        onChange={value => setOptions(previous => ({ ...previous, tn: Number(value) }))} width={180} /></div>
      <div className="tianxing-search-grid">
        <ZeriSection title="构造条件"><ConditionBuilder registry={registry} tree={tree} compact onChange={(next: ZeriUiNode) => setTree(next)} /></ZeriSection>
        <ZeriSection title="搜索与结果"><ZeriScanWorkbench label="太乙择日" registry={registry} uiTree={tree} options={options}
          defaultGeo={zeriGeoFromChart(props.chart)} zone={props.zone || DEFAULT_ZERI_ZONE} seedDate={props.dateStr} compact
          runScan={TYSE.scanTaiyi} explainAt={TYSE.explainTaiyiAt}
          badgeColumns={[{ label: "局", pick: row => String(row.juText || "—") }, { label: "落宫", pick: row => String(row.taiyiText || "—") }]}
          schemeStore={taiyiZeriSchemeStore} schemeFileLabel="太乙择日方案"
          onLoadScheme={rec => setOptions(previous => ({ ...previous, ...(rec?.config?.options || {}) }))}
          onTreeChange={next => setTree(next)} onPreviewMoment={pick}
          onAdoptMoment={(payload, frozen) => props.onPickSearch?.(payload, frozen?.options || {})}
          snapshotBuilder={f => TYSNAP.buildTaiyiZeriSnapshotExtra({ cfg: f.cfg, geo: f.geo, tree: f.uiTree,
            results: f.results, truncated: f.truncated, explainAt: f.explainAt })} onSnapshotText={setScanSnap} /></ZeriSection>
      </div>
    </div>;
  }

  return (
    <div style={{ padding: 12 }}>
      {previewMoment ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", border: `1px solid ${ZERI_C.accent}`, background: ZERI_C.chip, borderRadius: 8, padding: "6px 10px", marginBottom: 10, fontSize: 12 }}>
          <span style={{ color: ZERI_C.accent }}>找局预览：{previewMoment}（本面板内按该时刻起盘，未回写宿主）</span>
          <ShadcnButton unstyled type="button" onClick={() => setPreviewMoment(null)} style={{ fontSize: 12, padding: "2px 10px", borderRadius: 8, border: `1px solid ${ZERI_C.border}`, background: "transparent", color: ZERI_C.text, cursor: "pointer" }}>
            返回宿主时刻
          </ShadcnButton>
        </div>
      ) : null}

      <ZeriSection title="太乙盘（时计）" hint="calcTaiyi 本地引擎 + 流派六轴;缺时刻整块未取数">
        {!ctx ? (
          <ZeriNotFetched label="太乙盘" reason="缺 dateStr/timeStr 参数（需提供 dateStr/timeStr 参数）" />
        ) : !pan ? (
          <ZeriNotFetched label="太乙盘" reason="该时刻起盘返回空（lunar 域外或供数失败）" />
        ) : (
          <>
            {paramSelects}
            <ZeriKV label="时间" value={`${ctx.dateStr} ${ctx.timeStr}（${ctx.zone}）`} />
            <ZeriKV label="局" value={`${pan.kook?.text || ""}（${pan.kook?.year || ""}）`} />
            <ZeriKV label="太乙落宫" value={`${pan.taiyiPalace || "—"}（数 ${pan.taiyiNum ?? "—"}）`} />
            <ZeriKV label="文昌/始击" value={`${pan.skyeyes || "—"} / ${pan.sf || "—"}`} />
            <ZeriKV label="主/客/定算" value={`${pan.homeCal ?? "—"} / ${pan.awayCal ?? "—"} / ${pan.setCal ?? "—"}`} />
            <ZeriKV label="计神/合神" value={`${pan.jigod || "—"} / ${pan.hegod || "—"}`} />
            <ZeriKV label="大游/小游/五福" value={`${pan.bigyoNum ?? "—"} / ${pan.smyoNum ?? "—"} / ${pan.wufuNum ?? "—"}`} />
            <ZeriKV label="命式" value={pan.zhao || ""} />
          </>
        )}
      </ZeriSection>

      <ZeriSection title="十六宫布神" hint="palace16 实值（诸神落宫）">
        {pan && Array.isArray(pan.palace16) ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 4 }}>
            {pan.palace16.map((cell: any) => (
              <div key={cell.palace} style={{ fontSize: 11, color: cell.items && cell.items.length ? ZERI_C.text : ZERI_C.dim }}>
                {cell.palace}：{cell.items && cell.items.length ? cell.items.map((it: any) => it.name || it).join("、") : "—"}
              </div>
            ))}
          </div>
        ) : (
          <ZeriNotFetched label="十六宫布神" reason="未取到太乙盘" />
        )}
      </ZeriSection>

      <ZeriSection title="择时条件" hint="局/落宫/三算/格局/神煞 · 条件注册表">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="时间范围/地点/参数 → 逐时辰找局（本地引擎）→ 结果表 → 点击结果行本面板内起盘预览">
        <ZeriScanWorkbench
          label="太乙择日"
          registry={registry}
          uiTree={tree}
          options={options as unknown as Record<string, unknown>}
          paramsSlot={paramSelects}
          defaultGeo={zeriGeoFromChart(props.chart)}
          zone={ctx?.zone || props.zone || DEFAULT_ZERI_ZONE}
          seedDate={props.dateStr}
          runScan={TYSE.scanTaiyi}
          explainAt={TYSE.explainTaiyiAt}
          badgeColumns={[
            { label: "局", pick: (row) => String(row.juText || "—") },
            { label: "落宫", pick: (row) => String(row.taiyiText || "—") },
          ]}
          schemeStore={taiyiZeriSchemeStore}
          schemeFileLabel="太乙择日方案"
          onLoadScheme={(rec) => setOptions((o) => ({ ...o, ...(rec?.config?.options || {}) }))}
          onTreeChange={(next) => setTree(next)}
          onPreviewMoment={(moment) => setPreviewMoment(moment)}
          onAdoptMoment={props.onAdoptMoment}
          snapshotBuilder={(f) => TYSNAP.buildTaiyiZeriSnapshotExtra({
            cfg: f.cfg, geo: f.geo, tree: f.uiTree,
            results: f.results, truncated: f.truncated, explainAt: f.explainAt,
          })}
          onSnapshotText={setScanSnap}
        />
      </ZeriSection>
    </div>
  );
}
