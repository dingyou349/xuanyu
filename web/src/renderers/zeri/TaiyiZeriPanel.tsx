import { useMemo, useState } from "react";
import * as TYSE from "../../platform/zeri/taiyiZeriScanEngine.js";
import * as TYSNAP from "../../platform/zeri/taiyiZeriSnapshot.js";
import { taiyiZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { TAIYI_ACCUM_OPTIONS } from "../../platform/taiyi/compute";
import { ConditionBuilder } from "./ConditionBuilder";
import { pickZeriSearchMoment, ZeriScanWorkbench, type ZeriScanRow, type ZeriScanSchemeRecord, type ZeriSnapshotBuilderInput } from "./ZeriScanWorkbench";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriPreviewBanner, ZeriSection, ZeriSelect } from "./zeriUi";
import { DEFAULT_ZERI_ZONE, notFetchedLine, useZeriAiSnapshot, useZeriCompactOptions, useZeriConditionTree, useZeriPreviewContext, zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import type { ZeriSelectOption, ZeriTaiyiPalaceCell, ZeriTaiyiPalaceItem } from "./zeriTypes";

const TAIYI_ACCUM_CHOICES = TAIYI_ACCUM_OPTIONS as ZeriSelectOption[];

/**
 * 太乙择日分册（原版 TaiyiZeriMain + TaiyiZeriWorkbench 的移动端等价物）。
 *
 * 真实值来源：`taiyiZeriScanEngine.computeTaiyiScanPan`（buildLocalNongliLite → liteToTaiyiNongli
 * → calcTaiyi → applyTaiyiSchool 流派六轴；时计太乙恒 style=3，逐时找局对象）。
 * 找局工作台=scanTaiyi 逐时辰找局；结果行点击=本面板内按该时刻起盘预览（移动端不回写宿主）。
 * 缺时刻显式未取数。
 */

interface TaiyiPanelOptions {
  [key: string]: unknown;
  tn: number;
  after23NewDay: number;
  lateZiHourUseNextDay: number;
}

const TAIYI_DEFAULT_OPTIONS: TaiyiPanelOptions = { tn: 0, after23NewDay: 0, lateZiHourUseNextDay: 1 };

export function TaiyiZeriPanel(props: ZeriPanelProps & { compact?: boolean; initialScanOptions?: Record<string, unknown>; onPickSearch?: (payload: ZeriAdoptPayload, options: Record<string, unknown>) => void }) {
  const registry = ZERI_CONDITION_REGISTRIES.taiyi;
  const { tree, setTree, outcome } = useZeriConditionTree(registry);
  const [options, setOptions] = useZeriCompactOptions<TaiyiPanelOptions>(TAIYI_DEFAULT_OPTIONS, props.initialScanOptions, props.compact);
  const [previewMoment, setPreviewMoment] = useState<string | null>(null);
  const [scanSnap, setScanSnap] = useState<string | null>(null);

  const ctx = useZeriPreviewContext(props, previewMoment);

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
      lines.push(`古法公式：${TAIYI_ACCUM_CHOICES.find((o) => o.value === options.tn)?.label || options.tn}`);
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
      <ZeriSelect value={options.tn} options={TAIYI_ACCUM_CHOICES} onChange={(v) => setOptions((o) => ({ ...o, tn: Number(v) }))} width={150} />
    </div>
  );

  const workbenchProps = {
    label: "太乙择日", registry, uiTree: tree, options: options as unknown as Record<string, unknown>,
    defaultGeo: zeriGeoFromChart(props.chart), seedDate: props.dateStr,
    runScan: TYSE.scanTaiyi, explainAt: TYSE.explainTaiyiAt,
    badgeColumns: [
      { label: "局", pick: (row: ZeriScanRow) => String(row.juText || "—") },
      { label: "落宫", pick: (row: ZeriScanRow) => String(row.taiyiText || "—") },
    ],
    schemeStore: taiyiZeriSchemeStore, schemeFileLabel: "太乙择日方案",
    onLoadScheme: (rec: ZeriScanSchemeRecord) => setOptions(() => ({ ...TAIYI_DEFAULT_OPTIONS, ...(rec?.config?.options || {}) })),
    onTreeChange: (next: ZeriUiNode) => setTree(next),
    snapshotBuilder: (f: ZeriSnapshotBuilderInput) => TYSNAP.buildTaiyiZeriSnapshotExtra({
      cfg: f.cfg, geo: f.geo, tree: f.uiTree,
      results: f.results, truncated: f.truncated, explainAt: f.explainAt,
    }),
    onSnapshotText: setScanSnap,
  };

  if (props.compact) {
    return <div className="taiyi-zeri-search">
      <div className="tianxing-search-options"><ZeriSelect label="找局古法公式" value={options.tn} options={TAIYI_ACCUM_CHOICES}
        onChange={value => setOptions(previous => ({ ...previous, tn: Number(value) }))} width={180} /></div>
      <div className="tianxing-search-grid">
        <ZeriSection title="构造条件"><ConditionBuilder registry={registry} tree={tree} compact onChange={(next: ZeriUiNode) => setTree(next)} /></ZeriSection>
        <ZeriSection title="搜索与结果"><ZeriScanWorkbench {...workbenchProps} zone={props.zone || DEFAULT_ZERI_ZONE} compact
          onPreviewMoment={(moment, frozen) => pickZeriSearchMoment(moment, frozen, props.zone, props.onPickSearch)}
          onAdoptMoment={(payload, frozen) => props.onPickSearch?.(payload, frozen?.options || {})} /></ZeriSection>
      </div>
    </div>;
  }

  return (
    <div style={{ padding: 12 }}>
      <ZeriPreviewBanner moment={previewMoment} note="按该时刻临时起盘，未切换当前主盘时刻" onClear={() => setPreviewMoment(null)} />

      <ZeriSection title="太乙盘（时计）" hint="即时起排太乙神数时计盘与各轴参数">
        {!ctx ? (
          <ZeriNotFetched label="太乙盘" reason="请先填写日期与时刻" />
        ) : !pan ? (
          <ZeriNotFetched label="太乙盘" reason="所选日期超出支持范围或暂无法起盘" />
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

      <ZeriSection title="十六宫布神" hint="诸神落宫分布">
        {pan && Array.isArray(pan.palace16) ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 4 }}>
            {pan.palace16.map((cell: ZeriTaiyiPalaceCell) => (
              <div key={cell.palace} style={{ fontSize: 11, color: cell.items && cell.items.length ? ZERI_C.text : ZERI_C.dim }}>
                {cell.palace}：{cell.items && cell.items.length ? cell.items.map((it: ZeriTaiyiPalaceItem | string) => (typeof it === "string" ? it : it.name || String(it))).join("、") : "—"}
              </div>
            ))}
          </div>
        ) : (
          <ZeriNotFetched label="十六宫布神" reason="请先排定太乙盘" />
        )}
      </ZeriSection>

      <ZeriSection title="择时条件" hint="格局、落宫、三算与神煞条件组合">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="设定起止时间、地点与条件，逐时辰筛选吉局并预览盘面">
        <ZeriScanWorkbench
          {...workbenchProps}
          paramsSlot={paramSelects}
          zone={ctx?.zone || props.zone || DEFAULT_ZERI_ZONE}
          onPreviewMoment={(moment) => setPreviewMoment(moment)}
          onAdoptMoment={props.onAdoptMoment}
        />
      </ZeriSection>
    </div>
  );
}
