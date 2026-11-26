import { TRUE_DIRECT_TIME_OPTIONS as TIME_ALG_OPTIONS } from "../../components/time/civilTimeOptions";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import * as QMSE from "../../platform/zeri/qimenScanEngine.js";
import * as QMCT from "../../platform/zeri/qimenConditionTypes.js";
import * as QMSNAP from "../../platform/zeri/qimenZeriSnapshot.js";
import { qimenZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { buildQimenWangShuai, PAIPAN_OPTIONS, QIJU_METHOD_OPTIONS, SCHOOL_OPTIONS,
  ZHISHI_OPTIONS, YUEJIA_QIJU_OPTIONS, KONG_MODE_OPTIONS, MA_MODE_OPTIONS, YIXING_OPTIONS, DAY_SWITCH_OPTIONS,
  qijuMethodOptionsFor, qijuMethodSelectValue } from "../../platform/qimen/DunJiaCalc.js";
import { JIGONG_MODE_OPTIONS, ZHIRUN_LEAP_OPTIONS } from "../../platform/qimen/DunJiaOptions.js";
import { ConditionBuilder } from "./ConditionBuilder";
import { ZeriScanWorkbench, type ZeriScanFrozen, type ZeriSearchArchiveControls } from "./ZeriScanWorkbench";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriSection, ZeriSelect } from "./zeriUi";
import { DEFAULT_ZERI_ZONE, notFetchedLine, useZeriAiSnapshot, useZeriConditionTree, zeriDateTimeOf, zeriGeoFromChart, zeriPreviewTime, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";

/**
 * 奇门择日分册（原版 QimenZeriMain + QimenZeriWorkbench 的移动端等价物）。
 *
 * 真实值来源：`qimenScanEngine.computeQimenScanPan`（纯本地零 HTTP：lite 四柱 + 原版
 * calcDunJia，与主页同引擎；时家/日家、转盘/飞盘/混合、置闰/拆补/茅山全参数可调）。
 * 找局工作台（ZeriScanWorkbench）：时间范围/地点/参数 → scanQimen 逐时辰找局（真实引擎，
 * 进度流式）→ 结果表 → 结果行点击=本面板内按该时刻起盘预览（移动端不回写宿主）。
 * 缺 dateStr/timeStr 时整块显式未取数，绝不填示例盘。
 */

interface QimenPanelOptions {
  [key: string]: any;
  paiPanType: number;
  school: string;
  qijuMethod: string;
  timeAlg: number;
  after23NewDay: number;
  lateZiHourUseNextDay: number;
}

const QIMEN_DEFAULT_OPTIONS: QimenPanelOptions = {
  paiPanType: 3, school: "转盘", qijuMethod: "zhirun", timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1,
};

export function QimenZeriPanel(props: ZeriPanelProps & ZeriSearchArchiveControls & { compact?: boolean; initialScanOptions?: Record<string, unknown>; onPickSearch?: (payload: ZeriAdoptPayload, options: Record<string, unknown>) => void }) {
  const registry = ZERI_CONDITION_REGISTRIES.qimen;
  const { tree, setTree, outcome } = useZeriConditionTree(registry, props.initialSavedSearch?.tree as ZeriUiNode | undefined);
  const [options, setOptions] = useState<QimenPanelOptions>(() => ({ ...QIMEN_DEFAULT_OPTIONS, ...props.initialScanOptions, ...props.initialSavedSearch?.options }));
  const [previewMoment, setPreviewMoment] = useState<string | null>(null);
  const [scanSnap, setScanSnap] = useState<string | null>(null);
  const initialOptionsKey = JSON.stringify(props.initialScanOptions || {});
  const lastOptionsKey = useRef(initialOptionsKey);
  useEffect(() => {
    if (props.compact && lastOptionsKey.current !== initialOptionsKey) {
      setOptions(previous => ({ ...previous, ...props.initialScanOptions }));
    }
    lastOptionsKey.current = initialOptionsKey;
  }, [initialOptionsKey, props.compact]);

  const hostCtx = zeriDateTimeOf(props);
  const preview = previewMoment ? zeriPreviewTime(previewMoment) : null;
  const ctx = useMemo(
    () => (preview ? zeriDateTimeOf({ dateStr: preview.dateStr, timeStr: preview.timeStr, zone: props.zone }) : hostCtx),
    [preview?.dateStr, preview?.timeStr, hostCtx, props.zone],
  );

  const pan = useMemo(() => {
    if (!ctx) return null;
    try {
      const seeds = QMSE.buildQimenScanSeeds(Number(ctx.dateStr.slice(0, 4)), Number(ctx.dateStr.slice(0, 4)), ctx.zone);
      return QMSE.computeQimenScanPan({ zone: ctx.zone, ad: 1 }, options, seeds, ctx.dateStr, ctx.timeStr);
    } catch {
      return null;
    }
  }, [ctx, options]);

  const wangShuai = useMemo(() => {
    if (!pan) return null;
    try {
      return buildQimenWangShuai(pan);
    } catch {
      return null;
    }
  }, [pan]);

  useZeriAiSnapshot("择日·奇门", () => {
    if (!ctx) return scanSnap || "";
    const lines = [`时间：${ctx.dateStr} ${ctx.timeStr}（时区 ${ctx.zone}）`];
    if (previewMoment) {
      lines.push(`预览来源：找局结果行 ${previewMoment}（本面板内预览，未回写宿主）`);
    }
    if (pan) {
      lines.push(`局：${pan.juText}（${pan.yinYangDun}遁·${pan.sanYuan}）`, `值符：${pan.zhiFu}　值使：${pan.zhiShi}`);
      lines.push(`干支：年${pan.ganzhi?.year || ""} 月${pan.ganzhi?.month || ""} 日${pan.ganzhi?.day || ""} 时${pan.ganzhi?.time || ""}`);
      lines.push(`旬首：${pan.xunShou || ""}　旬空：${pan.kongWang || ""}　驿马：${pan.yiMa || ""}　节气：${pan.jieqiText || ""}`);
      lines.push("九宫：");
      for (const cell of pan.cells || []) {
        const flags = [cell.isZhiFu ? "值符" : "", cell.isZhiShi ? "值使" : "", cell.hasJiXing ? "击刑" : "", cell.hasRuMu ? "入墓" : "", cell.hasMenPo ? "门迫" : "", cell.hasKongWang ? "空亡" : "", cell.isYiMa ? "驿马" : ""].filter(Boolean).join("·");
        lines.push(`· ${cell.palaceName}宫(${cell.palaceNum})：神 ${cell.god || "—"}；星 ${cell.tianXing || "—"}；门 ${cell.door || "—"}；天盘 ${cell.tianGan || "—"}；地盘 ${cell.diGan || "—"}${flags ? `；${flags}` : ""}`);
      }
    } else {
      lines.push(notFetchedLine("奇门盘", "该时刻起盘返回空（lunar 域外或供数失败）"));
    }
    lines.push(outcome.ok ? `择时条件（已编译）：${outcome.enabledLeaves} 条启用` : `择时条件：编译不通过——${outcome.error}`);
    if (scanSnap) {
      lines.push("", scanSnap);
    }
    return lines.join("\n");
  }, [ctx?.dateStr, ctx?.timeStr, ctx?.zone, pan, options, outcome.ok, outcome.error, previewMoment, scanSnap]);

  const optionLabel = (list: Array<{ value: string | number; label: string }>, value: unknown) =>
    list.find((o) => `${o.value}` === `${value}`)?.label || `${value ?? ""}`;

  const paramSelects = (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
      <ZeriSelect value={options.paiPanType} options={PAIPAN_OPTIONS} onChange={(v) => setOptions((o) => ({ ...o, paiPanType: Number(v) }))} width={124} />
      <ZeriSelect value={options.school} options={SCHOOL_OPTIONS} onChange={(v) => setOptions((o) => ({ ...o, school: String(v) }))} width={132} />
      <ZeriSelect value={options.qijuMethod} options={QIJU_METHOD_OPTIONS} onChange={(v) => setOptions((o) => ({ ...o, qijuMethod: String(v) }))} width={92} />
      <ZeriSelect value={options.timeAlg} options={TIME_ALG_OPTIONS} onChange={(v) => setOptions((o) => ({ ...o, timeAlg: Number(v) }))} width={104} />
    </div>
  );

  const pickSearchMoment = (moment: string, frozen?: ZeriScanFrozen) => {
    const parsed = zeriPreviewTime(moment);
    if (!parsed || !frozen || !props.onPickSearch) return;
    const lat = Number(frozen.geo.lat), lon = Number(frozen.geo.lon);
    props.onPickSearch({ moment, ...parsed, zone: frozen.geo.zone || props.zone || DEFAULT_ZERI_ZONE,
      ...(frozen.geo.lat && Number.isFinite(lat) ? { latitude: lat } : {}),
      ...(frozen.geo.lon && Number.isFinite(lon) ? { longitude: lon } : {}),
      ...(frozen.geo.pos ? { pos: frozen.geo.pos } : {}) }, frozen.options);
  };

  if (props.compact) {
    const setOption = (key: string, value: string | number) => setOptions(previous => ({ ...previous, [key]: value,
      ...(key === "paiPanType" ? { qijuMethod: qijuMethodSelectValue(value, previous.qijuMethod) } : {}) }));
    const fields: Array<{ key: string; label: string; choices: Array<{ value: string | number; label: string }>; fallback: string | number; disabled?: boolean }> = [
      { key: "paiPanType", label: "排盘", choices: PAIPAN_OPTIONS, fallback: 3 },
      { key: "qijuMethod", label: "起局", choices: qijuMethodOptionsFor(options.paiPanType), fallback: "zhirun" },
      { key: "zhirunLeapDays", label: "置闰天数", choices: ZHIRUN_LEAP_OPTIONS, fallback: 9 },
      { key: "school", label: "盘式", choices: SCHOOL_OPTIONS, fallback: "转盘" },
      { key: "zhiShiType", label: "值使", choices: ZHISHI_OPTIONS, fallback: 0 },
      { key: "jiGongMode", label: "中宫寄宫", choices: JIGONG_MODE_OPTIONS, fallback: "kun" },
      { key: "yueJiaQiJuType", label: "月家起局", choices: YUEJIA_QIJU_OPTIONS, fallback: 0, disabled: Number(options.paiPanType) !== 1 },
      { key: "kongMode", label: "空亡", choices: KONG_MODE_OPTIONS, fallback: "day" },
      { key: "yimaMode", label: "驿马", choices: MA_MODE_OPTIONS, fallback: "day" },
      { key: "shiftPalace", label: "移星", choices: YIXING_OPTIONS, fallback: 0 },
      { key: "timeAlg", label: "时间算法", choices: TIME_ALG_OPTIONS, fallback: 0 },
      { key: "after23NewDay", label: "日界", choices: DAY_SWITCH_OPTIONS, fallback: 1 },
      { key: "lateZiHourUseNextDay", label: "晚子时时干", choices: [{ value: 1, label: "次日时干" }, { value: 0, label: "当日时干" }], fallback: 1 },
    ];
    return <div className="qimen-zeri-search">
      <details className="qimen-zeri-params"><summary>编辑参数</summary>
        <div className="qimen-zeri-param-grid">{fields.map(field => <label key={field.key}>
          <span>{field.label}</span><ZeriSelect label={`找局${field.label}`} width="100%" disabled={field.disabled}
            value={field.key === "qijuMethod" ? qijuMethodSelectValue(options.paiPanType, options.qijuMethod) : options[field.key] ?? field.fallback}
            options={field.choices} onChange={value => setOption(field.key, value)} />
        </label>)}</div>
      </details>
      <div className="tianxing-search-grid">
        <ZeriSection title="构造条件"><ConditionBuilder registry={registry} tree={tree} compact onChange={(next: ZeriUiNode) => setTree(next)} /></ZeriSection>
        <ZeriSection title="搜索与结果"><ZeriScanWorkbench label="奇门择日" registry={registry} uiTree={tree} options={options}
          defaultGeo={zeriGeoFromChart(props.chart)} zone={props.zone || DEFAULT_ZERI_ZONE} compact
          initialSavedSearch={props.initialSavedSearch} onSavedSearchChange={props.onSavedSearchChange}
          runScan={QMSE.scanQimen} explainAt={QMSE.explainQimenAt}
          badgeColumns={[{ label: "局", pick: row => String(row.juText || "—") }]}
          schemeStore={qimenZeriSchemeStore} schemeFileLabel="奇门择日方案"
          onLoadScheme={rec => setOptions(previous => ({ ...previous, ...(rec?.config?.options || {}) }))}
          onTreeChange={next => setTree(next)} onPreviewMoment={pickSearchMoment}
          onAdoptMoment={(payload, frozen) => props.onPickSearch?.(payload, frozen?.options || {})}
          snapshotBuilder={f => QMSNAP.buildQimenZeriSnapshotExtra({ cfg: f.cfg, geo: f.geo, options: f.options, tree: f.uiTree,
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

      <ZeriSection title="奇门起盘" hint="逐时辰本地引擎（calcDunJia 同源）·缺时刻整块未取数">
        {!ctx ? (
          <ZeriNotFetched label="奇门盘" reason="缺 dateStr/timeStr 参数（需提供 dateStr/timeStr 参数）" />
        ) : !pan ? (
          <ZeriNotFetched label="奇门盘" reason="该时刻起盘返回空（lunar 域外或供数失败）" />
        ) : (
          <>
            {paramSelects}
            {options.timeAlg === 0 ? (
              <div style={{ fontSize: 11, color: ZERI_C.dim, marginBottom: 6 }}>
                真太阳时档需经纬度；面板未提供经纬度时退化为钟表口径（baziLunarLocal 校正跳过）。
              </div>
            ) : null}
            <ZeriKV label="时间" value={`${ctx.dateStr} ${ctx.timeStr}（${ctx.zone}）`} />
            <ZeriKV label="局" value={`${pan.juText}（${pan.yinYangDun}遁·${pan.sanYuan}）`} />
            <ZeriKV label="值符/值使" value={`${pan.zhiFu} / ${pan.zhiShi}`} />
            <ZeriKV label="干支" value={`年${pan.ganzhi?.year || ""} 月${pan.ganzhi?.month || ""} 日${pan.ganzhi?.day || ""} 时${pan.ganzhi?.time || ""}`} />
            <ZeriKV label="旬首/旬空/驿马" value={`${pan.xunShou || ""} / ${pan.kongWang || ""} / ${pan.yiMa || ""}`} />
            <ZeriKV label="节气" value={pan.jieqiText || ""} />
            <ZeriKV label="参数" value={`${optionLabel(PAIPAN_OPTIONS, options.paiPanType)}·${options.school}·${optionLabel(QIJU_METHOD_OPTIONS, options.qijuMethod)}·${optionLabel(TIME_ALG_OPTIONS, options.timeAlg)}`} />
          </>
        )}
      </ZeriSection>

      {pan ? (
        <ZeriSection title="九宫" hint="神/星/门/天盘/地盘（cells 逐宫实值）">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 6 }}>
            {[...(pan.cells || [])].sort((a: any, b: any) => a.palaceNum - b.palaceNum).map((cell: any) => (
              <div key={cell.palaceNum} style={{ border: `1px solid ${ZERI_C.border}`, borderRadius: 8, padding: "6px 8px", fontSize: 12, lineHeight: 1.6 }}>
                <div style={{ color: ZERI_C.accent, fontWeight: 700 }}>
                  {cell.palaceName}宫 {cell.palaceNum}
                  {cell.isZhiFu ? <span style={{ color: ZERI_C.ok }}> 符</span> : null}
                  {cell.isZhiShi ? <span style={{ color: ZERI_C.ok }}> 使</span> : null}
                </div>
                <div>神 {cell.god || "—"}　星 {cell.tianXing || "—"}</div>
                <div>门 {cell.door || "—"}　干 {cell.tianGan || "—"}/{cell.diGan || "—"}</div>
                <div style={{ color: ZERI_C.danger, fontSize: 11 }}>
                  {[cell.hasJiXing ? "击刑" : "", cell.hasRuMu ? "入墓" : "", cell.hasMenPo ? "门迫" : "", cell.hasKongWang ? "空亡" : "", cell.isYiMa ? "驿马" : ""].filter(Boolean).join("、")}
                </div>
              </div>
            ))}
          </div>
          {wangShuai ? (
            <div style={{ marginTop: 8 }}>
              <ZeriKV label="旺衰（月支）" value={`${wangShuai.monthBranch}（${wangShuai.monthElem}）`} />
              {(wangShuai.palaces || []).slice(0, 9).map((p: any) => (
                <ZeriKV key={p.palaceNum} label={`${p.palaceName}宫`} value={`星 ${p.star}${p.starWangShuai}·门 ${p.door}${p.doorWangShuai}·干 ${p.tianGan}${p.tianGanWangShuai}·地 ${p.diGan}${p.diGanWangShuai}`} />
              ))}
            </div>
          ) : null}
        </ZeriSection>
      ) : null}

      <ZeriSection title="择时条件" hint="与/或/异或 · 取反 · 停用 · 条件注册表校验">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
        <div style={{ marginTop: 6, fontSize: 11, color: ZERI_C.dim }}>
          条件类共 {Object.keys(QMCT.QIMEN_CONDITION_TYPES).length} 种（QIMEN_CONDITION_TYPES 单源）。
        </div>
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="时间范围/地点/参数 → 逐时辰找局（本地引擎）→ 结果表 → 点击结果行本面板内起盘预览">
        <ZeriScanWorkbench
          label="奇门择日"
          registry={registry}
          uiTree={tree}
          options={options as unknown as Record<string, unknown>}
          paramsSlot={paramSelects}
          defaultGeo={zeriGeoFromChart(props.chart)}
          zone={ctx?.zone || props.zone || DEFAULT_ZERI_ZONE}
          seedDate={props.dateStr}
          runScan={QMSE.scanQimen}
          explainAt={QMSE.explainQimenAt}
          badgeColumns={[{ label: "局", pick: (row) => String(row.juText || "—") }]}
          schemeStore={qimenZeriSchemeStore}
          schemeFileLabel="奇门择日方案"
          onLoadScheme={(rec) => setOptions((o) => ({ ...o, ...(rec?.config?.options || {}) }))}
          onTreeChange={(next) => setTree(next)}
          onPreviewMoment={(moment) => setPreviewMoment(moment)}
          onAdoptMoment={props.onAdoptMoment}
          snapshotBuilder={(f) => QMSNAP.buildQimenZeriSnapshotExtra({
            cfg: f.cfg, geo: f.geo, options: f.options, tree: f.uiTree,
            results: f.results, truncated: f.truncated, explainAt: f.explainAt,
          })}
          onSnapshotText={setScanSnap}
        />
      </ZeriSection>
    </div>
  );
}
