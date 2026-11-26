import { TRUE_DIRECT_TIME_OPTIONS as TIME_ALG_OPTIONS } from "../../components/time/civilTimeOptions";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import * as SSSE from "../../platform/zeri/sanshiZeriScanV3132.js";
import * as QMSE from "../../platform/zeri/qimenScanEngine.js";
import * as SSSNAP from "../../platform/zeri/sanshiZeriSnapshot.js";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { buildLrChartLite } from "../../platform/zeri/liurengLocal.js";
import { sanshiZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { TAIYI_ACCUM_OPTIONS } from "../../platform/taiyi/compute";
import { PAIPAN_OPTIONS, QIJU_METHOD_OPTIONS, SCHOOL_OPTIONS, ZHISHI_OPTIONS, YUEJIA_QIJU_OPTIONS, KONG_MODE_OPTIONS, MA_MODE_OPTIONS, YIXING_OPTIONS, DAY_SWITCH_OPTIONS, qijuMethodOptionsFor, qijuMethodSelectValue } from "../../platform/qimen/DunJiaCalc.js";
import { JIGONG_MODE_OPTIONS, ZHIRUN_LEAP_OPTIONS } from "../../platform/qimen/DunJiaOptions.js";
import { ConditionBuilder } from "./ConditionBuilder";
import { ZeriScanWorkbench, type ZeriScanFrozen } from "./ZeriScanWorkbench";
import { restoreZeriNatalOptions, ZeriNatalSection, type ZeriNatalOptions, type ZeriNatalInput } from "./ZeriNatalSection";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriSection, ZeriSelect } from "./zeriUi";
import { DEFAULT_ZERI_ZONE, notFetchedLine, useZeriAiSnapshot, useZeriConditionTree, zeriDateTimeOf, zeriGeoFromChart, zeriPreviewTime, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";

/**
 * 三式择日分册（原版 SanshiZeriMain + SanshiZeriWorkbench 的移动端等价物）。
 *
 * 真实值来源：`sanshiZeriScanEngine.computeSanshiScanPan`——每样本起三盘（六壬 Z5 本地链 +
 * 奇门 Z0 同函数 + 太乙 Z3 本地链），options=merged 平铺形经 splitSanshiOptions 单源拆分；
 * 某家起盘失败：样本不弃，该家条件全部判否 + actual 注记（本面板如实逐家显示失败原因）。
 * 找局工作台=scanSanshi 逐时辰找局（三式合一）；结果行点击=本面板内按该时刻起三盘预览。
 * 缺 dateStr/timeStr 显式未取数；三家全失败=整块未取数。
 */

interface SanshiPanelOptions extends ZeriNatalOptions {
  [key: string]: any;
  taiyiAccum: number;
  guirengType: number;
  yueMode: string;
  paiPanType: number;
  qijuMethod: string;
  school: string;
  timeAlg: number;
  after23NewDay: number;
  lateZiHourUseNextDay: number;
}

const SANSHI_DEFAULT_OPTIONS: SanshiPanelOptions = {
  taiyiAccum: 0, guirengType: 2, yueMode: "zhongqi",
  paiPanType: 3, qijuMethod: "zhirun", school: "转盘",
  timeAlg: 1, after23NewDay: 1, lateZiHourUseNextDay: 1,
};

function resolveNatal(input: ZeriNatalInput) {
  const birth = parseCivilInputDate(input.date);
  if (!birth) return null;
  const lite = buildLrChartLite({ zone: input.zone }, {}, input.date, input.time);
  const year = lite?.fourColumns?.year;
  const mingZhi = (year?.ganzi || year?.ganZhi || "").charAt(1);
  return mingZhi ? { mingZhi, bornYear: birth.year, male: input.gender !== 0,
    label: `本命${mingZhi} · 行年随候选年推（男寅顺女申逆）` } : null;
}

export function SanshiZeriPanel(props: ZeriPanelProps & { compact?: boolean; initialScanOptions?: Record<string, unknown>; onPickSearch?: (payload: ZeriAdoptPayload, options: Record<string, unknown>) => void }) {
  const registry = ZERI_CONDITION_REGISTRIES.sanshi;
  const { tree, setTree, outcome } = useZeriConditionTree(registry);
  const [options, setOptions] = useState<SanshiPanelOptions>(() => ({ ...SANSHI_DEFAULT_OPTIONS, ...(props.initialScanOptions || {}) }));
  const initialOptionsKey = JSON.stringify(props.initialScanOptions || {});
  useEffect(() => {
    if (props.compact) setOptions(previous => ({ ...previous, ...(props.initialScanOptions || {}) }));
  }, [initialOptionsKey, props.compact]);
  const [previewMoment, setPreviewMoment] = useState<string | null>(null);
  const [scanSnap, setScanSnap] = useState<string | null>(null);
  const natalControls = <ZeriNatalSection title="用事人本命（六壬条件）" options={options} resolve={resolveNatal}
    onChange={patch => setOptions(previous => ({ ...previous, ...patch }))} />;

  const hostCtx = zeriDateTimeOf(props);
  const preview = previewMoment ? zeriPreviewTime(previewMoment) : null;
  const ctx = useMemo(
    () => (preview ? zeriDateTimeOf({ dateStr: preview.dateStr, timeStr: preview.timeStr, zone: props.zone }) : hostCtx),
    [preview?.dateStr, preview?.timeStr, hostCtx, props.zone],
  );

  const optionLabel = (list: Array<{ value: string | number; label: string }>, value: unknown) =>
    list.find((o) => `${o.value}` === `${value}`)?.label || `${value ?? ""}`;

  const pan = useMemo(() => {
    if (!ctx) return null;
    try {
      const year = Number(ctx.dateStr.slice(0, 4));
      const seeds = QMSE.buildQimenScanSeeds(year, year, ctx.zone);
      return SSSE.computeSanshiScanPan({ seeds, natal: null }, { zone: ctx.zone, ad: 1 }, options, ctx.dateStr, ctx.timeStr);
    } catch {
      return null;
    }
  }, [ctx, options]);

  useZeriAiSnapshot("择日·三式", () => {
    if (!ctx) return scanSnap || "";
    const lines = [`时间：${ctx.dateStr} ${ctx.timeStr}（时区 ${ctx.zone}）`];
    if (previewMoment) {
      lines.push(`预览来源：找局结果行 ${previewMoment}（本面板内预览，未回写宿主）`);
    }
    if (pan) {
      const lr = pan.liureng;
      const qm = pan.qimen;
      const ty = pan.taiyi;
      lines.push(`六壬：${lr ? `${lr.sanChuan?.name || "—"}·${(lr.sanChuan?.cuang || []).join("→") || "—"}（月将${lr.yue || "—"}·${lr.diurnal ? "昼占" : "夜占"}）` : `未取数（起盘失败：${pan._famFail?.liureng || "供数返回空"}）`}`);
      lines.push(`奇门：${qm ? `${qm.juText || "—"}·值符${qm.zhiFu || "—"}·值使${qm.zhiShi || "—"}` : `未取数（起盘失败：${pan._famFail?.qimen || "供数返回空"}）`}`);
      lines.push(`太乙：${ty ? `${ty.kook?.text || "—"}·太乙落宫${ty.taiyiPalace || "—"}（数 ${ty.taiyiNum ?? "—"}）·文昌${ty.skyeyes || "—"}·始击${ty.sf || "—"}` : `未取数（起盘失败：${pan._famFail?.taiyi || "供数返回空"}）`}`);
      lines.push(`口径：六壬贵人${options.guirengType}·月将${options.yueMode === "jieqi" ? "按节" : "中气"}；奇门${optionLabel(PAIPAN_OPTIONS, options.paiPanType)}·${options.school}·${optionLabel(QIJU_METHOD_OPTIONS, options.qijuMethod)}；太乙${TAIYI_ACCUM_OPTIONS.find((o: any) => o.value === options.taiyiAccum)?.label || options.taiyiAccum}；奇门时基钟表时·23点换日·晚子时用次日干`);
    } else {
      lines.push(notFetchedLine("三式三盘", "该时刻三家起盘全部返回空（lunar 域外或供数失败）"));
    }
    lines.push(outcome.ok ? `择时条件（已编译）：${outcome.enabledLeaves} 条启用` : `择时条件：编译不通过——${outcome.error}`);
    if (scanSnap) {
      lines.push("", scanSnap);
    }
    return lines.join("\n");
  }, [ctx?.dateStr, ctx?.timeStr, pan, options, outcome.ok, outcome.error, previewMoment, scanSnap], undefined, true, !props.compact);

  const paramSelects = (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
      <ZeriSelect value={options.taiyiAccum} options={TAIYI_ACCUM_OPTIONS as any} onChange={(v) => setOptions((o) => ({ ...o, taiyiAccum: Number(v) }))} width={150} />
      <ZeriSelect
        value={options.guirengType}
        options={[
          { value: 0, label: "六壬·贵人法" }, { value: 1, label: "六壬·遁甲法" }, { value: 2, label: "六壬·星占法" },
          { value: 3, label: "六壬·甲戊兼牛羊" }, { value: 4, label: "六壬·干合阳阴贵" },
        ]}
        onChange={(v) => setOptions((o) => ({ ...o, guirengType: Number(v) }))}
        width={132}
      />
      <ZeriSelect
        value={options.yueMode}
        options={[{ value: "zhongqi", label: "六壬·月将中气" }, { value: "jieqi", label: "六壬·按节换将" }]}
        onChange={(v) => setOptions((o) => ({ ...o, yueMode: String(v) }))}
        width={130}
      />
      <ZeriSelect value={options.paiPanType} options={PAIPAN_OPTIONS} onChange={(v) => setOptions((o) => ({ ...o, paiPanType: Number(v) }))} width={110} />
      <ZeriSelect value={options.school} options={SCHOOL_OPTIONS} onChange={(v) => setOptions((o) => ({ ...o, school: String(v) }))} width={120} />
      <ZeriSelect value={options.qijuMethod} options={QIJU_METHOD_OPTIONS} onChange={(v) => setOptions((o) => ({ ...o, qijuMethod: String(v) }))} width={92} />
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
      { key: "yueMode", label: "六壬换将", choices: [{value:"zhongqi",label:"中气过宫"},{value:"jieqi",label:"按节换将"}], fallback: "zhongqi" },
      { key: "guirengType", label: "六壬贵人体系", choices: ["六壬法贵人","遁甲法贵人","星占法贵人","甲戊兼牛羊","干合阳阴贵"].map((label,value)=>({label,value})), fallback: 2 },
      { key: "yinyangSystem", label: "六壬昼夜阳阴归属", choices: [{value:"danmu",label:"旦暮系"},{value:"yinyang",label:"星历阳阴系"}], fallback:"danmu", disabled:Number(options.guirengType)!==0 },
      { key: "paiPanType", label: "奇门排盘", choices: PAIPAN_OPTIONS, fallback: 3 },
      { key: "qijuMethod", label: "奇门起局", choices: qijuMethodOptionsFor(options.paiPanType), fallback: "zhirun" },
      { key: "zhirunLeapDays", label: "奇门置闰天数", choices: ZHIRUN_LEAP_OPTIONS, fallback: 9 },
      { key: "school", label: "奇门盘式", choices: SCHOOL_OPTIONS, fallback: "转盘" },
      { key: "zhiShiType", label: "奇门值使", choices: ZHISHI_OPTIONS, fallback: 0 },
      { key: "jiGongMode", label: "奇门中宫寄宫", choices: JIGONG_MODE_OPTIONS, fallback: "kun" },
      { key: "yueJiaQiJuType", label: "奇门月家起局", choices: YUEJIA_QIJU_OPTIONS, fallback: 0, disabled:Number(options.paiPanType)!==1 },
      { key: "kongMode", label: "奇门空亡", choices: KONG_MODE_OPTIONS, fallback: "day" },
      { key: "yimaMode", label: "奇门驿马", choices: MA_MODE_OPTIONS, fallback: "day" },
      { key: "shiftPalace", label: "奇门移星", choices: YIXING_OPTIONS, fallback: 0 },
      { key: "taiyiAccum", label: "太乙古法公式", choices: TAIYI_ACCUM_OPTIONS as any, fallback: 0 },
      { key: "timeAlg", label: "奇门时间算法", choices: TIME_ALG_OPTIONS, fallback: 0 },
      { key: "after23NewDay", label: "日界", choices: DAY_SWITCH_OPTIONS, fallback: 1 },
      { key: "lateZiHourUseNextDay", label: "晚子时干", choices: [{value:1,label:"次日干"},{value:0,label:"当日干"}], fallback: 1 },
    ];
    return <div className="qimen-zeri-search">
      <details className="qimen-zeri-params"><summary>编辑参数</summary><div className="qimen-zeri-param-grid">
        {fields.map(field => <label key={field.key}><span>{field.label}</span><ZeriSelect label={`找局${field.label}`} width="100%" disabled={field.disabled}
          value={field.key === "qijuMethod" ? qijuMethodSelectValue(options.paiPanType, options.qijuMethod) : options[field.key] ?? field.fallback}
          options={field.choices} onChange={value => setOption(field.key, value)} /></label>)}
      </div></details>
      {natalControls}
      <div className="tianxing-search-grid">
        <ZeriSection title="构造条件"><ConditionBuilder registry={registry} tree={tree} compact onChange={(next: ZeriUiNode) => setTree(next)} /></ZeriSection>
        <ZeriSection title="搜索与结果"><ZeriScanWorkbench label="三式择日" registry={registry} uiTree={tree} options={options}
          defaultGeo={zeriGeoFromChart(props.chart)} zone={props.zone || DEFAULT_ZERI_ZONE} seedDate={props.dateStr} compact
          runScan={SSSE.scanSanshi} explainAt={SSSE.explainSanshiAt}
          badgeColumns={[{ label:"三家", pick:row=>String(row.sanshiText || "—") }]}
          schemeStore={sanshiZeriSchemeStore} schemeFileLabel="三式择日方案"
          onLoadScheme={rec=>setOptions(previous=>({...previous,...restoreZeriNatalOptions(rec.config)}))}
          onTreeChange={next=>setTree(next)} onPreviewMoment={pickSearchMoment}
          onAdoptMoment={(payload,frozen)=>props.onPickSearch?.(payload,frozen?.options || {})}
          snapshotBuilder={f=>SSSNAP.buildSanshiZeriSnapshotExtra({cfg:f.cfg,geo:f.geo,natal:f.options._natal || null,tree:f.uiTree,
            results:f.results,truncated:f.truncated,explainAt:f.explainAt})} onSnapshotText={setScanSnap} /></ZeriSection>
      </div>
    </div>;
  }

  return (
    <div style={{ padding: 12 }}>
      {previewMoment ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", border: `1px solid ${ZERI_C.accent}`, background: ZERI_C.chip, borderRadius: 8, padding: "6px 10px", marginBottom: 10, fontSize: 12 }}>
          <span style={{ color: ZERI_C.accent }}>找局预览：{previewMoment}（本面板内按该时刻起三盘，未回写宿主）</span>
          <ShadcnButton unstyled type="button" onClick={() => setPreviewMoment(null)} style={{ fontSize: 12, padding: "2px 10px", borderRadius: 8, border: `1px solid ${ZERI_C.border}`, background: "transparent", color: ZERI_C.text, cursor: "pointer" }}>
            返回宿主时刻
          </ShadcnButton>
        </div>
      ) : null}

      <ZeriSection title="三式合一（本时刻三盘）" hint="六壬+奇门+太乙 本地引擎（splitSanshiOptions 单源拆分）·缺时刻整块未取数">
        {!ctx ? (
          <ZeriNotFetched label="三式三盘" reason="缺 dateStr/timeStr 参数（需提供 dateStr/timeStr 参数）" />
        ) : !pan ? (
          <ZeriNotFetched label="三式三盘" reason="该时刻三家起盘全部返回空（lunar 域外或供数失败）" />
        ) : (
          <>
            {paramSelects}
            <ZeriKV label="时间" value={`${ctx.dateStr} ${ctx.timeStr}（${ctx.zone}）`} />
            <ZeriKV label="参数" value={`太乙${optionLabel(TAIYI_ACCUM_OPTIONS as any, options.taiyiAccum)}·${optionLabel(PAIPAN_OPTIONS, options.paiPanType)}·${options.school}·${optionLabel(QIJU_METHOD_OPTIONS, options.qijuMethod)}（奇门时基钟表时·23点换日·晚子时用次日干）`} />
          </>
        )}
      </ZeriSection>

      {pan ? (
        <ZeriSection title="三家盘面" hint="某家起盘失败=该家显式未取数（判否并注记，不弃样本）">
          <ZeriKV
            label="六壬盘"
            value={pan.liureng
              ? `${pan.liureng.sanChuan?.name || "—"}·${(pan.liureng.sanChuan?.cuang || []).join("→") || "—"}（月将${pan.liureng.yue || "—"}·${pan.liureng.diurnal ? "昼占" : "夜占"}）`
              : `未取数（起盘失败：${pan._famFail?.liureng || "供数返回空"}）`}
          />
          <ZeriKV
            label="奇门盘"
            value={pan.qimen
              ? `${pan.qimen.juText || "—"}·值符${pan.qimen.zhiFu || "—"}·值使${pan.qimen.zhiShi || "—"}`
              : `未取数（起盘失败：${pan._famFail?.qimen || "供数返回空"}）`}
          />
          <ZeriKV
            label="太乙盘"
            value={pan.taiyi
              ? `${pan.taiyi.kook?.text || "—"}·太乙落宫${pan.taiyi.taiyiPalace || "—"}（数 ${pan.taiyi.taiyiNum ?? "—"}）·文昌${pan.taiyi.skyeyes || "—"}·始击${pan.taiyi.sf || "—"}`
              : `未取数（起盘失败：${pan._famFail?.taiyi || "供数返回空"}）`}
          />
          {Object.keys(pan._famFail || {}).length ? (
            <div style={{ marginTop: 6, fontSize: 11, color: ZERI_C.danger }}>
              起盘失败注记：{Object.entries(pan._famFail || {}).map(([k, v]) => `${k}：${v}`).join("；")}
            </div>
          ) : null}
        </ZeriSection>
      ) : null}

      <ZeriSection title="择时条件" hint="六壬·/奇门·/太乙· 三家条件合并树（SANSHI_CONDITION_TYPES 单源）">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
        <div style={{ marginTop: 6, fontSize: 11, color: ZERI_C.dim }}>
          条件类共 {Object.keys(registry.types).length} 种（三家注册表程序化合并）。
        </div>
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="时间范围/地点/参数 → 逐时辰三式合一找局（本地引擎）→ 结果表 → 点击结果行本面板内起三盘预览">
        <ZeriScanWorkbench
          label="三式择日"
          registry={registry}
          uiTree={tree}
          options={options as unknown as Record<string, unknown>}
          paramsSlot={<>{paramSelects}{natalControls}</>}
          defaultGeo={zeriGeoFromChart(props.chart)}
          zone={ctx?.zone || props.zone || DEFAULT_ZERI_ZONE}
          seedDate={props.dateStr}
          runScan={SSSE.scanSanshi}
          explainAt={SSSE.explainSanshiAt}
          badgeColumns={[{ label: "三家", pick: (row) => String(row.sanshiText || "—") }]}
          schemeStore={sanshiZeriSchemeStore}
          schemeFileLabel="三式择日方案"
          onLoadScheme={rec => setOptions(previous => ({ ...previous, ...restoreZeriNatalOptions(rec.config) }))}
          onTreeChange={(next) => setTree(next)}
          onPreviewMoment={(moment) => setPreviewMoment(moment)}
          onAdoptMoment={props.onAdoptMoment}
          snapshotBuilder={(f) => SSSNAP.buildSanshiZeriSnapshotExtra({
            cfg: f.cfg, geo: f.geo, natal: f.options._natal || null, tree: f.uiTree,
            results: f.results, truncated: f.truncated, explainAt: f.explainAt,
          })}
          onSnapshotText={setScanSnap}
        />
      </ZeriSection>
    </div>
  );
}
