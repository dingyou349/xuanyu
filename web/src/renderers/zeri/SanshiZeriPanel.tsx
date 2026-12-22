import { TRUE_DIRECT_TIME_OPTIONS as TIME_ALG_OPTIONS } from "../../components/time/civilTimeOptions";
import { useMemo, useState } from "react";
import * as SSSE from "../../platform/zeri/sanshiZeriScanV3132.js";
import * as QMSE from "../../platform/zeri/qimenScanEngine.js";
import * as SSSNAP from "../../platform/zeri/sanshiZeriSnapshot.js";
import { parseCivilInputDate } from "../../platform/calendar/civilCalendar";
import { buildLrChartLite } from "../../platform/zeri/liurengLocal.js";
import { sanshiZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { TAIYI_ACCUM_OPTIONS } from "../../platform/taiyi/compute";
import { PAIPAN_OPTIONS, QIJU_METHOD_SHIJIA_OPTIONS, SCHOOL_OPTIONS, DAY_SWITCH_OPTIONS, qijuMethodOptionsFor, qijuMethodSelectValue, qijuMethodOptionPatch } from "../../platform/qimen/DunJiaCalc.js";
import { applyQimenZeriOption, qimenZeriCompactFields, zeriOptionLabel, type QimenZeriFieldSpec } from "./QimenZeriPanel";
import { ConditionBuilder } from "./ConditionBuilder";
import { pickZeriSearchMoment, ZeriScanWorkbench, type ZeriScanRow, type ZeriScanSchemeRecord, type ZeriSnapshotBuilderInput } from "./ZeriScanWorkbench";
import { restoreZeriNatalOptions, ZeriNatalSection, type ZeriNatalOptions, type ZeriNatalInput } from "./ZeriNatalSection";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriPreviewBanner, ZeriSection, ZeriSelect } from "./zeriUi";
import { DEFAULT_ZERI_ZONE, notFetchedLine, useZeriAiSnapshot, useZeriCompactOptions, useZeriConditionTree, useZeriPreviewContext, zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import type { ZeriSelectOption } from "./zeriTypes";

const TAIYI_ACCUM_CHOICES = TAIYI_ACCUM_OPTIONS as ZeriSelectOption[];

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
  [key: string]: unknown;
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
  const [options, setOptions] = useZeriCompactOptions<SanshiPanelOptions>(SANSHI_DEFAULT_OPTIONS, props.initialScanOptions, props.compact);
  const [previewMoment, setPreviewMoment] = useState<string | null>(null);
  const [scanSnap, setScanSnap] = useState<string | null>(null);
  const natalControls = <ZeriNatalSection title="用事人本命（六壬条件）" options={options} resolve={resolveNatal}
    onChange={patch => setOptions(previous => ({ ...previous, ...patch }))} />;

  const ctx = useZeriPreviewContext(props, previewMoment);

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
      lines.push(`六壬：${lr ? `${lr.sanChuan?.name || "—"}·${(lr.sanChuan?.cuang || []).join("→") || "—"}（月将${lr.yue || "—"}·${lr.diurnal ? "昼占" : "夜占"}）` : `暂无数据（${pan._famFail?.liureng || "暂未起盘"}）`}`);
      lines.push(`奇门：${qm ? `${qm.juText || "—"}·值符${qm.zhiFu || "—"}·值使${qm.zhiShi || "—"}` : `暂无数据（${pan._famFail?.qimen || "暂未起盘"}）`}`);
      lines.push(`太乙：${ty ? `${ty.kook?.text || "—"}·太乙落宫${ty.taiyiPalace || "—"}（数 ${ty.taiyiNum ?? "—"}）·文昌${ty.skyeyes || "—"}·始击${ty.sf || "—"}` : `暂无数据（${pan._famFail?.taiyi || "暂未起盘"}）`}`);
      lines.push(`口径：六壬贵人${options.guirengType}·月将${options.yueMode === "jieqi" ? "按节" : "中气"}；奇门${zeriOptionLabel(PAIPAN_OPTIONS, options.paiPanType)}·${options.school}·${zeriOptionLabel(QIJU_METHOD_SHIJIA_OPTIONS, options.qijuMethod)}；太乙${TAIYI_ACCUM_CHOICES.find((o) => o.value === options.taiyiAccum)?.label || options.taiyiAccum}；奇门时基钟表时·23点换日·晚子时用次日干`);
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
      <ZeriSelect value={options.taiyiAccum} options={TAIYI_ACCUM_CHOICES} onChange={(v) => setOptions((o) => ({ ...o, taiyiAccum: Number(v) }))} width={150} />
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
      <ZeriSelect value={qijuMethodSelectValue(options.paiPanType, options.qijuMethod)} options={qijuMethodOptionsFor(options.paiPanType)} onChange={(v) => setOptions((o) => ({ ...o, ...qijuMethodOptionPatch("qijuMethod", String(v), o) }))} width={118} />
    </div>
  );

  const workbenchProps = {
    label: "三式择日", registry, uiTree: tree, options: options as unknown as Record<string, unknown>,
    defaultGeo: zeriGeoFromChart(props.chart), seedDate: props.dateStr,
    runScan: SSSE.scanSanshi, explainAt: SSSE.explainSanshiAt,
    badgeColumns: [{ label: "三家", pick: (row: ZeriScanRow) => String(row.sanshiText || "—") }],
    schemeStore: sanshiZeriSchemeStore, schemeFileLabel: "三式择日方案",
    onLoadScheme: (rec: ZeriScanSchemeRecord) => setOptions(() => ({ ...SANSHI_DEFAULT_OPTIONS, ...(rec?.config?.options || {}), ...restoreZeriNatalOptions(rec.config) })),
    onTreeChange: (next: ZeriUiNode) => setTree(next),
    snapshotBuilder: (f: ZeriSnapshotBuilderInput) => SSSNAP.buildSanshiZeriSnapshotExtra({
      cfg: f.cfg, geo: f.geo, natal: f.options._natal || null, tree: f.uiTree,
      results: f.results, truncated: f.truncated, explainAt: f.explainAt,
    }),
    onSnapshotText: setScanSnap,
  };

  if (props.compact) {
    const fields: QimenZeriFieldSpec[] = [
      { key: "yueMode", label: "六壬换将", choices: [{ value: "zhongqi", label: "中气过宫" }, { value: "jieqi", label: "按节换将" }], fallback: "zhongqi" },
      { key: "guirengType", label: "六壬贵人体系", choices: ["六壬法贵人", "遁甲法贵人", "星占法贵人", "甲戊兼牛羊", "干合阳阴贵"].map((label, value) => ({ label, value })), fallback: 2 },
      { key: "yinyangSystem", label: "六壬昼夜阳阴归属", choices: [{ value: "danmu", label: "旦暮系" }, { value: "yinyang", label: "星历阳阴系" }], fallback: "danmu", disabled: Number(options.guirengType) !== 0 },
      ...qimenZeriCompactFields(options, "奇门"),
      { key: "taiyiAccum", label: "太乙古法公式", choices: TAIYI_ACCUM_CHOICES, fallback: 0 },
      { key: "timeAlg", label: "奇门时间算法", choices: TIME_ALG_OPTIONS, fallback: 0 },
      { key: "after23NewDay", label: "日界", choices: DAY_SWITCH_OPTIONS, fallback: 1 },
      { key: "lateZiHourUseNextDay", label: "晚子时干", choices: [{ value: 1, label: "次日干" }, { value: 0, label: "当日干" }], fallback: 1 },
    ];
    return <div className="qimen-zeri-search">
      <details className="qimen-zeri-params"><summary>编辑参数</summary><div className="qimen-zeri-param-grid">
        {fields.map(field => <label key={field.key}><span>{field.label}</span><ZeriSelect label={`找局${field.label}`} width="100%" disabled={field.disabled}
          value={field.key === "qijuMethod" ? qijuMethodSelectValue(options.paiPanType, options.qijuMethod) : options[field.key] ?? field.fallback}
          options={field.choices} onChange={value => setOptions(previous => applyQimenZeriOption(previous, field.key, value))} /></label>)}
      </div></details>
      {natalControls}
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
      <ZeriPreviewBanner moment={previewMoment} note="按该时刻临时起排三盘，未切换当前主盘时刻" onClear={() => setPreviewMoment(null)} />

      <ZeriSection title="三式合一（本时刻三盘）" hint="同时起排大六壬、奇门遁甲与太乙神数三盘">
        {!ctx ? (
          <ZeriNotFetched label="三式三盘" reason="请先填写日期与时刻" />
        ) : !pan ? (
          <ZeriNotFetched label="三式三盘" reason="所选日期超出支持范围或暂无法起盘" />
        ) : (
          <>
            {paramSelects}
            <ZeriKV label="时间" value={`${ctx.dateStr} ${ctx.timeStr}（${ctx.zone}）`} />
            <ZeriKV label="参数" value={`太乙${zeriOptionLabel(TAIYI_ACCUM_CHOICES, options.taiyiAccum)}·${zeriOptionLabel(PAIPAN_OPTIONS, options.paiPanType)}·${options.school}·${zeriOptionLabel(QIJU_METHOD_SHIJIA_OPTIONS, options.qijuMethod)}（奇门时基钟表时·23点换日·晚子时用次日干）`} />
          </>
        )}
      </ZeriSection>

      {pan ? (
        <ZeriSection title="三家盘面" hint="任一门暂不可起盘时保留标注，不影响其余门派显示">
          <ZeriKV
            label="六壬盘"
            value={pan.liureng
              ? `${pan.liureng.sanChuan?.name || "—"}·${(pan.liureng.sanChuan?.cuang || []).join("→") || "—"}（月将${pan.liureng.yue || "—"}·${pan.liureng.diurnal ? "昼占" : "夜占"}）`
              : `暂无数据（${pan._famFail?.liureng || "暂未起盘"}）`}
          />
          <ZeriKV
            label="奇门盘"
            value={pan.qimen
              ? `${pan.qimen.juText || "—"}·值符${pan.qimen.zhiFu || "—"}·值使${pan.qimen.zhiShi || "—"}`
              : `暂无数据（${pan._famFail?.qimen || "暂未起盘"}）`}
          />
          <ZeriKV
            label="太乙盘"
            value={pan.taiyi
              ? `${pan.taiyi.kook?.text || "—"}·太乙落宫${pan.taiyi.taiyiPalace || "—"}（数 ${pan.taiyi.taiyiNum ?? "—"}）·文昌${pan.taiyi.skyeyes || "—"}·始击${pan.taiyi.sf || "—"}`
              : `暂无数据（${pan._famFail?.taiyi || "暂未起盘"}）`}
          />
          {Object.keys(pan._famFail || {}).length ? (
            <div style={{ marginTop: 6, fontSize: 11, color: ZERI_C.danger }}>
              起盘提示：{Object.entries(pan._famFail || {}).map(([k, v]) => `${k}：${v}`).join("；")}
            </div>
          ) : null}
        </ZeriSection>
      ) : null}

      <ZeriSection title="择时条件" hint="合并大六壬、奇门与太乙三家条件的组合规则">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
        <div style={{ marginTop: 6, fontSize: 11, color: ZERI_C.dim }}>
          共支持 {Object.keys(registry.types).length} 类三式联合条件。
        </div>
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="设定起止时间、地点与条件，逐时辰筛选三式合吉局并预览三盘">
        <ZeriScanWorkbench
          {...workbenchProps}
          paramsSlot={<>{paramSelects}{natalControls}</>}
          zone={ctx?.zone || props.zone || DEFAULT_ZERI_ZONE}
          onPreviewMoment={(moment) => setPreviewMoment(moment)}
          onAdoptMoment={props.onAdoptMoment}
        />
      </ZeriSection>
    </div>
  );
}
