import { numericTimeBasisOptions, TRUE_DIRECT_TIME_OPTIONS } from "../../components/time/civilTimeOptions";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import * as BZSE from "../../platform/zeri/baziZeriScanEngine.js";
import * as BZSNAP from "../../platform/zeri/baziZeriSnapshot.js";
import { buildLocalBaziResult } from "../../platform/zeri/baziLunarLocal.js";
import { baziZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { ConditionBuilder } from "./ConditionBuilder";
import { geoParamsOf, zeriScanAdoptPayload, ZeriScanWorkbench, type ZeriScanFrozen } from "./ZeriScanWorkbench";
import { restoreZeriNatalOptions, ZeriNatalSection, type ZeriNatalOptions, type ZeriNatalInput } from "./ZeriNatalSection";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriSection, ZeriSelect } from "./zeriUi";
import { DEFAULT_ZERI_ZONE, notFetchedLine, useZeriAiSnapshot, useZeriConditionTree, zeriDateTimeOf, zeriGeoFromChart, zeriPreviewTime, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";

/**
 * 八字择日分册（原版 BaziZeriMain + BaziZeriWorkbench 的移动端等价物）。
 *
 * 真实值来源：`baziZeriScanEngine.computeBaziScanPan`（buildLocalNongliLite 轻量四柱，
 * 与八字主盘同一引擎同一口径：真太阳时/晚子时三方案/goalKeyPos/节气换月全在引擎内）。
 * 找局工作台=scanBazi 逐时辰找局；结果行点击=本面板内按该时刻起盘预览（移动端不回写宿主）。
 * 缺 dateStr/timeStr 显式未取数。
 */

interface BaziPanelOptions extends ZeriNatalOptions {
  [key: string]: any;
  timeAlg: number;
  after23NewDay: number;
  lateZiHourUseNextDay: number;
  godKeyPos: string;
  tianyiSchool: "xieji" | "ziping";
  phaseType?: number;
}

const BAZI_DEFAULT_OPTIONS: BaziPanelOptions = { timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1, godKeyPos: "年", tianyiSchool: "xieji" };

const ELEMENT_NAMES: Record<string, string> = { Metal: "金", Wood: "木", Water: "水", Fire: "火", Earth: "土" };
function resolveNatal(input: ZeriNatalInput) {
  const bazi = buildLocalBaziResult({ ...input, ad: input.date.startsWith("-") ? -1 : 1 })?.bazi;
  const four = bazi?.fourColumns;
  if (!four) return null;
  const year = four.year?.ganzi || four.year?.ganZhi || "";
  const day = four.day?.ganzi || four.day?.ganZhi || "";
  if (year.length < 2 || day.length < 2) return null;
  const elements = bazi.gejuYongShen?.yongshen?.xi;
  const xiyong = Array.isArray(elements) ? elements.filter(Boolean).map(element => ELEMENT_NAMES[element] || element) : [];
  return { yearZhi: year.charAt(1), dayGan: day.charAt(0), dayZhi: day.charAt(1), xiyong,
    label: `${year}年 ${day}日${xiyong.length ? ` 喜${xiyong.join("")}` : ""}` };
}

export function restoreBaziZeriOptions(current: Partial<BaziPanelOptions>, saved: Record<string, unknown> | null | undefined): BaziPanelOptions {
  // Legacy saved schemes predate this option and use the historical default.
  // An absent scheme is an ordinary state update and retains the live option.
  const tianyiSchool = (saved == null ? current.tianyiSchool : saved.tianyiSchool) === "ziping" ? "ziping" : "xieji";
  return { ...BAZI_DEFAULT_OPTIONS, ...current, ...(saved || {}), tianyiSchool } as BaziPanelOptions;
}

export function BaziZeriPanel(props: ZeriPanelProps & { compact?: boolean; initialScanOptions?: Record<string, unknown>; onPickSearch?: (payload: ZeriAdoptPayload, options: Record<string, unknown>) => void }) {
  const registry = ZERI_CONDITION_REGISTRIES.bazi;
  const { tree, setTree, outcome } = useZeriConditionTree(registry);
  const [options, setOptions] = useState<BaziPanelOptions>(() => restoreBaziZeriOptions(BAZI_DEFAULT_OPTIONS, props.initialScanOptions));
  const initialOptionsKey = JSON.stringify(props.initialScanOptions || {});
  useEffect(() => {
    if (props.compact) setOptions(previous => restoreBaziZeriOptions(previous, props.initialScanOptions));
  }, [initialOptionsKey, props.compact]);
  const [previewState, setPreviewState] = useState<{ moment: string; geo: ZeriScanFrozen["geo"]; options: Record<string, unknown> } | null>(null);
  const previewMoment = previewState?.moment ?? null;
  const [scanSnap, setScanSnap] = useState<string | null>(null);
  const natalControls = <ZeriNatalSection title="用事人本命" options={options} resolve={resolveNatal}
    onChange={patch => setOptions(previous => ({ ...previous, ...patch }))} />;

  const hostCtx = zeriDateTimeOf(props);
  const hostGeo = useMemo(() => zeriGeoFromChart(props.chart), [props.chart]);
  const preview = previewMoment ? zeriPreviewTime(previewMoment) : null;
  const ctx = useMemo(
    () => (preview ? zeriDateTimeOf({ dateStr: preview.dateStr, timeStr: preview.timeStr, zone: previewState?.geo.zone || props.zone }) : hostCtx),
    [preview?.dateStr, preview?.timeStr, previewState?.geo.zone, hostCtx, props.zone],
  );
  const effectiveOptions = useMemo(
    () => previewState ? restoreBaziZeriOptions(BAZI_DEFAULT_OPTIONS, previewState.options) : options,
    [previewState, options],
  );
  const calculationGeo = previewState?.geo ?? hostGeo;

  const pan = useMemo(() => {
    if (!ctx) return null;
    try {
      return BZSE.computeBaziScanPan(geoParamsOf(calculationGeo, ctx.zone), effectiveOptions, ctx.dateStr, ctx.timeStr);
    } catch {
      return null;
    }
  }, [ctx, calculationGeo, effectiveOptions]);

  useZeriAiSnapshot("择日·八字", () => {
    if (!ctx) return scanSnap || "";
    const lines = [`时间：${ctx.dateStr} ${ctx.timeStr}（时区 ${ctx.zone}）`];
    if (previewMoment) {
      lines.push(`预览来源：找局结果行 ${previewMoment}（本面板内预览，未回写宿主）`);
    }
    if (pan) {
      const four = pan.four || {};
      const gz = (k: string) => (four[k] && (four[k].ganzi || four[k].ganZhi)) || "";
      lines.push(`四柱：年${gz("year")} 月${gz("month")} 日${gz("day")} 时${gz("time")}`);
      for (const zhu of ["year", "month", "day", "time"]) {
        const item = four[zhu];
        if (!item) continue;
        lines.push(`· ${item.zhu || zhu}柱 ${gz(zhu)}：纳音 ${item.naying || "—"}；旬空 ${item.xunEmpty || "—"}；神煞 ${(item.shenSha || []).join("、") || "—"}`);
      }
      const nl = pan.nongli || {};
      lines.push(`农历：${nl.year || ""}年${nl.month || ""}${nl.day || ""}（${nl.jieqi || ""} ${nl.jiedelta || ""}）`);
      lines.push(`口径：${effectiveOptions.timeAlg === 0 ? "真太阳时" : "直接时间"}·${effectiveOptions.after23NewDay === 1 ? "23点换日" : "24点换日"}·晚子时${effectiveOptions.lateZiHourUseNextDay === 1 ? "用次日干" : "用当日干"}·贵人查法 ${effectiveOptions.godKeyPos}·天医 ${effectiveOptions.tianyiSchool === "ziping" ? "子平" : "协纪"}`);
    } else {
      lines.push(notFetchedLine("八字四柱", "该时刻供数返回空（lunar 域外或参数非法）"));
    }
    lines.push(outcome.ok ? `择时条件（已编译）：${outcome.enabledLeaves} 条启用` : `择时条件：编译不通过——${outcome.error}`);
    if (scanSnap) {
      lines.push("", scanSnap);
    }
    return lines.join("\n");
  }, [ctx?.dateStr, ctx?.timeStr, ctx?.zone, pan, effectiveOptions, outcome.ok, outcome.error, previewMoment, scanSnap, props.compact], undefined, !props.compact);

  const paramSelects = (value: BaziPanelOptions, locked = false, prefix = "") => (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
      <ZeriSelect
        disabled={locked}
        label={`${prefix}时间算法`}
        value={value.timeAlg}
        options={TRUE_DIRECT_TIME_OPTIONS}
        onChange={(v) => setOptions((o) => ({ ...o, timeAlg: Number(v) }))}
        width={104}
      />
      <ZeriSelect
        disabled={locked}
        label={`${prefix}换日规则`}
        value={value.after23NewDay}
        options={[{ value: 1, label: "23点算第二天" }, { value: 0, label: "24点算第二天" }]}
        onChange={(v) => setOptions((o) => ({ ...o, after23NewDay: Number(v) }))}
        width={124}
      />
      <ZeriSelect
        disabled={locked}
        label={`${prefix}晚子时日干`}
        value={value.lateZiHourUseNextDay}
        options={[{ value: 1, label: "晚子时日干用次日" }, { value: 0, label: "晚子时日干用当日" }]}
        onChange={(v) => setOptions((o) => ({ ...o, lateZiHourUseNextDay: Number(v) }))}
        width={148}
      />
      <ZeriSelect
        disabled={locked}
        label={`${prefix}神煞查柱`}
        value={value.godKeyPos}
        options={[{ value: "年", label: "神煞查年柱" }, { value: "日", label: "神煞查日柱" }, { value: "年日", label: "年日互查" }]}
        onChange={(v) => setOptions((o) => ({ ...o, godKeyPos: String(v) }))}
        width={118}
      />
      <ZeriSelect
        disabled={locked}
        label={`${prefix}天医口径`}
        value={value.tianyiSchool}
        options={[{ value: "xieji", label: "天医·协纪" }, { value: "ziping", label: "天医·子平" }]}
        onChange={(v) => setOptions((o) => ({ ...o, tianyiSchool: v === "ziping" ? "ziping" : "xieji" }))}
        width={118}
      />
    </div>
  );

  if (props.compact) {
    const fields: Array<{ key: keyof BaziPanelOptions; label: string; choices: Array<{ value: string | number; label: string; disabled?: boolean }>; fallback: string | number }> = [
      { key: "timeAlg", label: "时间算法", choices: numericTimeBasisOptions(), fallback: 0 },
      { key: "after23NewDay", label: "换日", choices: [{ value: 1, label: "23点算第二天" }, { value: 0, label: "24点算第二天" }], fallback: 1 },
      { key: "lateZiHourUseNextDay", label: "晚子时干", choices: [{ value: 1, label: "次日干" }, { value: 0, label: "当日干" }], fallback: 1 },
      { key: "godKeyPos", label: "神煞查法", choices: [{ value: "年", label: "按年柱查" }, { value: "日", label: "按日柱查" }, { value: "年日", label: "年日互查" }], fallback: "年" },
      { key: "phaseType", label: "长生", choices: [{ value: 0, label: "火土同（阴阳同序）" }, { value: 1, label: "水土同（阴阳同序）" }, { value: 2, label: "阳顺阴逆" }], fallback: 0 },
      { key: "tianyiSchool", label: "天医口径", choices: [{ value: "xieji", label: "协纪" }, { value: "ziping", label: "子平" }], fallback: "xieji" },
    ];
    const pick = (moment: string, frozen?: ZeriScanFrozen) => {
      if (!frozen) return;
      const payload = zeriScanAdoptPayload(moment, frozen.geo, props.zone);
      if (payload) props.onPickSearch?.(payload, frozen.options);
    };
    return <div className="bazi-zeri-search">
      <details className="qimen-zeri-params"><summary>编辑参数</summary><div className="qimen-zeri-param-grid">
        {fields.map(field => <label key={String(field.key)}><span>{field.label}</span><ZeriSelect label={`找局${field.label}`} width="100%"
          value={options[field.key] ?? field.fallback} options={field.choices}
          onChange={value => setOptions(previous => ({ ...previous, [field.key]: value }))} /></label>)}
      </div></details>
      {natalControls}
      <div className="tianxing-search-grid">
        <ZeriSection title="构造条件"><ConditionBuilder registry={registry} tree={tree} compact onChange={(next: ZeriUiNode) => setTree(next)} /></ZeriSection>
        <ZeriSection title="搜索与结果"><ZeriScanWorkbench label="八字择日" registry={registry} uiTree={tree} options={options}
          defaultGeo={hostGeo} zone={props.zone || DEFAULT_ZERI_ZONE} seedDate={props.dateStr} compact
          runScan={BZSE.scanBazi} explainAt={BZSE.explainBaziAt} badgeColumns={[{ label: "柱", pick: row => String(row.pillarText || "—") }]}
          schemeStore={baziZeriSchemeStore} schemeFileLabel="八字择日方案"
          onLoadScheme={rec => setOptions(previous => restoreBaziZeriOptions(previous, restoreZeriNatalOptions(rec.config)))}
          onTreeChange={next => setTree(next)} onPreviewMoment={pick}
          onAdoptMoment={(payload, frozen) => props.onPickSearch?.(payload, frozen?.options || {})}
          snapshotBuilder={f => BZSNAP.buildBaziZeriSnapshotExtra({ cfg: f.cfg, geo: f.geo, natal: f.options._natal || null, tree: f.uiTree,
            results: f.results, truncated: f.truncated, explainAt: f.explainAt })} onSnapshotText={setScanSnap} /></ZeriSection>
      </div>
    </div>;
  }

  return (
    <div style={{ padding: 12 }}>
      {previewMoment ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", border: `1px solid ${ZERI_C.accent}`, background: ZERI_C.chip, borderRadius: 8, padding: "6px 10px", marginBottom: 10, fontSize: 12 }}>
          <span style={{ color: ZERI_C.accent }}>找局预览：{previewMoment}（沿用当次扫描的口径和地点，未回写宿主）</span>
          <ShadcnButton unstyled type="button" onClick={() => setPreviewState(null)} style={{ fontSize: 12, padding: "2px 10px", borderRadius: 8, border: `1px solid ${ZERI_C.border}`, background: "transparent", color: ZERI_C.text, cursor: "pointer" }}>
            返回宿主时刻
          </ShadcnButton>
        </div>
      ) : null}

      <ZeriSection title="八字四柱" hint="buildLocalNongliLite 本地引擎（与八字主盘同源）">
        {!ctx ? (
          <ZeriNotFetched label="八字四柱" reason="缺 dateStr/timeStr 参数（需提供 dateStr/timeStr 参数）" />
        ) : !pan ? (
          <ZeriNotFetched label="八字四柱" reason="该时刻供数返回空（lunar 域外或参数非法）" />
        ) : (
          <>
            {paramSelects(effectiveOptions, !!previewState)}
            {effectiveOptions.timeAlg === 0 ? (
              <div style={{ fontSize: 11, color: ZERI_C.dim, marginBottom: 6 }}>
                真太阳时档需经纬度；面板未提供经纬度时退化为钟表口径。
              </div>
            ) : null}
            <ZeriKV label="时间" value={`${ctx.dateStr} ${ctx.timeStr}（${ctx.zone}）`} />
            {(["year", "month", "day", "time"] as const).map((zhu) => {
              const item = (pan.four || {})[zhu];
              const gz = (item && (item.ganzi || item.ganZhi)) || "";
              return (
                <ZeriKV
                  key={zhu}
                  label={`${(item && item.zhu) || zhu}柱`}
                  value={`${gz}　纳音 ${item?.naying || "—"}　旬空 ${item?.xunEmpty || "—"}　神煞 ${(item?.shenSha || []).join("、") || "—"}`}
                />
              );
            })}
            <ZeriKV label="农历" value={`${pan.nongli?.year || ""}年${pan.nongli?.month || ""}${pan.nongli?.day || ""}${pan.nongli?.leap ? "（闰）" : ""}`} />
            <ZeriKV label="节气" value={`${pan.nongli?.jieqi || ""}　${pan.nongli?.jiedelta || ""}`} />
            <ZeriKV label="相位类型" value={pan.phaseType ?? "—"} />
          </>
        )}
      </ZeriSection>

      <ZeriSection title="择时条件" hint="四柱/神煞/长生/旬空/纳音 · 条件注册表">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="时间范围/地点/参数 → 逐时辰找局（本地引擎）→ 结果表 → 点击结果行本面板内起盘预览">
        <ZeriScanWorkbench
          label="八字择日"
          registry={registry}
          uiTree={tree}
          options={options as unknown as Record<string, unknown>}
          paramsSlot={<>{paramSelects(options, false, "找局")}{natalControls}</>}
          defaultGeo={hostGeo}
          zone={ctx?.zone || props.zone || DEFAULT_ZERI_ZONE}
          seedDate={props.dateStr}
          runScan={BZSE.scanBazi}
          explainAt={BZSE.explainBaziAt}
          badgeColumns={[{ label: "柱", pick: (row) => String(row.pillarText || "—") }]}
          schemeStore={baziZeriSchemeStore}
          schemeFileLabel="八字择日方案"
          onLoadScheme={rec => setOptions(previous => restoreBaziZeriOptions(previous, restoreZeriNatalOptions(rec.config)))}
          onTreeChange={(next) => setTree(next)}
          onPreviewMoment={(moment, frozen) => setPreviewState(moment && frozen ? {
            moment, geo: { ...frozen.geo }, options: { ...frozen.options },
          } : null)}
          onAdoptMoment={props.onAdoptMoment}
          snapshotBuilder={(f) => BZSNAP.buildBaziZeriSnapshotExtra({
            cfg: f.cfg, geo: f.geo, natal: f.options._natal || null, tree: f.uiTree,
            results: f.results, truncated: f.truncated, explainAt: f.explainAt,
          })}
          onSnapshotText={setScanSnap}
        />
      </ZeriSection>
    </div>
  );
}
