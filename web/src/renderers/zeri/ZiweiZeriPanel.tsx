import { TRUE_DIRECT_TIME_OPTIONS } from "../../components/time/civilTimeOptions";
import { useMemo, useState } from "react";
import * as ZWSE from "../../platform/zeri/ziweiZeriScanEngine.js";
import * as ZWSNAP from "../../platform/zeri/ziweiZeriSnapshot.js";
import { ziweiZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { ConditionBuilder } from "./ConditionBuilder";
import { pickZeriSearchMoment, ZeriScanWorkbench, type ZeriScanRow, type ZeriScanSchemeRecord, type ZeriSnapshotBuilderInput } from "./ZeriScanWorkbench";
import { restoreZeriNatalOptions, ZeriNatalSection, type ZeriNatalOptions, type ZeriNatalInput } from "./ZeriNatalSection";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriPreviewBanner, ZeriSection, ZeriSelect } from "./zeriUi";
import { DEFAULT_ZERI_ZONE, notFetchedLine, useZeriAiSnapshot, useZeriCompactOptions, useZeriConditionTree, useZeriPreviewContext, zeriGeoFromChart, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";
import type { ZeriZiweiHouseLike, ZeriZiweiPanLike, ZeriZiweiStarLike } from "./zeriTypes";

const ZHI12 = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const SIHUA_KEYS = ["禄", "权", "科", "忌"] as const;

/**
 * 紫微择日分册（原版 ZiweiZeriMain + ZiweiZeriWorkbench 的移动端等价物）。
 *
 * 真实值来源：`ziweiZeriScanEngine.computeZiweiScanPan`（calcZiweiFromLite——与主紫微页同一
 * buildChartFromBazi 组装体；安星 13 步由输入元组完全决定）。扫描口径默认=Java 兼容三键
 * （yearBoundary=lunar_1_1 / ziweiLunarBasis=calendar / lifeMasterBy=year_branch，引擎内兜底）；
 * 面板参数区=工作台 16 键的移动端子集（时基/年界/晚子时/用事人性别），其余引擎键按默认档。
 * 找局工作台=scanZiwei 逐时辰找局；结果行点击=本面板内按该时刻起盘预览（移动端不回写宿主）。
 * 缺 dateStr/timeStr 显式未取数；起盘返回空（lunar 域外）同样显式未取数。
 */

interface ZiweiPanelOptions extends ZeriNatalOptions {
  [key: string]: unknown;
  timeAlg: number;
  yearBoundary: string;
  lateZi: string;
  gender: number;
}

const ZIWEI_DEFAULT_OPTIONS: ZiweiPanelOptions = { timeAlg: 1, yearBoundary: "lunar_1_1", lateZi: "zi_chu", gender: 1 };

function resolveNatal(input: ZeriNatalInput, options: ZiweiPanelOptions) {
  const pan = ZWSE.computeZiweiScanPan({ zone: input.zone, ad: input.date.startsWith("-") ? -1 : 1 },
    { ...options, gender: input.gender }, input.date, input.time);
  const mingZhi = pan && ZHI12[pan.lifeHouseIndex];
  return mingZhi ? { mingZhi, label: `命宫${mingZhi} · 命主${pan.lifeMaster || "？"}` } : null;
}

export function ZiweiZeriPanel(props: ZeriPanelProps & { compact?: boolean; initialScanOptions?: Record<string, unknown>; onPickSearch?: (payload: ZeriAdoptPayload, options: Record<string, unknown>) => void }) {
  const registry = ZERI_CONDITION_REGISTRIES.ziwei;
  const { tree, setTree, outcome } = useZeriConditionTree(registry);
  const [options, setOptions] = useZeriCompactOptions<ZiweiPanelOptions>(ZIWEI_DEFAULT_OPTIONS, props.initialScanOptions, props.compact);
  const [previewMoment, setPreviewMoment] = useState<string | null>(null);
  const [scanSnap, setScanSnap] = useState<string | null>(null);
  const natalControls = <ZeriNatalSection title="用事人本命（命宫）" options={options} resolve={input => resolveNatal(input, options)}
    onChange={patch => setOptions(previous => ({ ...previous, ...patch }))} />;

  const ctx = useZeriPreviewContext(props, previewMoment);

  const pan = useMemo(() => {
    if (!ctx) return null;
    try {
      return ZWSE.computeZiweiScanPan({ zone: ctx.zone, ad: 1 }, options, ctx.dateStr, ctx.timeStr);
    } catch {
      return null;
    }
  }, [ctx, options]);

  useZeriAiSnapshot("择日·紫微", () => {
    if (!ctx) return scanSnap || "";
    const lines = [`时间：${ctx.dateStr} ${ctx.timeStr}（时区 ${ctx.zone}）`];
    if (previewMoment) {
      lines.push(`预览来源：找局结果行 ${previewMoment}（本面板内预览，未回写宿主）`);
    }
    if (pan) {
      const fc = pan.fourColumns || {};
      const gz = (k: string) => (fc[k] && (fc[k].ganzi || fc[k].ganZhi)) || "";
      lines.push(`四柱：年${gz("year")} 月${gz("month")} 日${gz("day")} 时${gz("time")}`);
      lines.push(`命宫：${ZHI12[pan.lifeHouseIndex]}（${housesOf(pan)[pan.lifeHouseIndex]?.ganzi || ""}）　身宫：${ZHI12[pan.bodyHouseIndex]}`);
      lines.push(`五行局：${pan.wuxingJuText || "—"}　命主：${pan.lifeMaster || "—"}　身主：${pan.bodyMaster || "—"}　生年：${pan.yearGan || ""}${pan.yearZi || ""}`);
      const sh = pan.birthSihua || {};
      lines.push(`生年四化：${SIHUA_KEYS.map((k) => `${k}${sh[k] || "—"}`).join(" ")}　紫微：${pan.zidou || "—"}　天府：${pan.doujun || "—"}`);
      const nl = pan.nongli || {};
      lines.push(`农历：${nl.year || ""}年${nl.month || ""}${nl.day || ""}${nl.leap ? "（闰）" : ""}（${nl.jieqi || ""} ${nl.jiedelta || ""}）`);
      if (pan.quanshuHai) {
        lines.push("安星时辰：亥时（晚子时照《全书》：23 点段作亥时，不换日；四柱的时柱仍写子时）");
      }
      const lateZiText = options.lateZi === "zi_zheng"
        ? "子正换日"
        : options.lateZi === "midnight_split"
          ? "夜子折中"
          : options.lateZi === "quanshu_hai"
            ? "照《全书》：23 点作亥时"
            : options.lateZi === "dual"
              ? "双盘"
              : options.lateZi === "global"
                ? "跟随全局"
                : "子初换日";
      lines.push(`口径：${options.timeAlg === 0 ? "真太阳时" : "钟表时"}·年界${options.yearBoundary === "lichun" ? "立春" : "正月初一"}·晚子时${lateZiText}·用事人${options.gender === 0 ? "女" : "男"}`);
    } else {
      lines.push(notFetchedLine("紫微盘", "该时刻起盘返回空（lunar 域外或供数失败）"));
    }
    lines.push(outcome.ok ? `择时条件（已编译）：${outcome.enabledLeaves} 条启用` : `择时条件：编译不通过——${outcome.error}`);
    if (scanSnap) {
      lines.push("", scanSnap);
    }
    return lines.join("\n");
  }, [ctx?.dateStr, ctx?.timeStr, pan, options, outcome.ok, outcome.error, previewMoment, scanSnap, props.compact], undefined, !props.compact);

  const houses = housesOf(pan);
  const lifeHouse = pan ? houses[pan.lifeHouseIndex] : null;
  const bodyHouse = pan ? houses[pan.bodyHouseIndex] : null;

  const paramSelects = (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
      <ZeriSelect
        value={options.timeAlg}
        options={TRUE_DIRECT_TIME_OPTIONS}
        onChange={(v) => setOptions((o) => ({ ...o, timeAlg: Number(v) }))}
        width={100}
      />
      <ZeriSelect
        value={options.yearBoundary}
        options={[{ value: "lunar_1_1", label: "年界·正月初一" }, { value: "lichun", label: "年界·立春" }]}
        onChange={(v) => setOptions((o) => ({ ...o, yearBoundary: String(v) }))}
        width={138}
      />
      <ZeriSelect
        value={options.lateZi}
        options={[
          { value: "zi_chu", label: "晚子时·子初换日" },
          { value: "midnight_split", label: "晚子时·夜子折中" },
          { value: "zi_zheng", label: "晚子时·子正换日" },
          { value: "quanshu_hai", label: "晚子时·照《全书》：23 点作亥时" },
        ]}
        onChange={(v) => setOptions((o) => ({ ...o, lateZi: String(v) }))}
        width={210}
      />
      <ZeriSelect
        value={options.gender}
        options={[{ value: 1, label: "用事人·男" }, { value: 0, label: "用事人·女" }]}
        onChange={(v) => setOptions((o) => ({ ...o, gender: Number(v) }))}
        width={112}
      />
    </div>
  );

  const workbenchProps = {
    label: "紫微择日", registry, uiTree: tree, options: options as unknown as Record<string, unknown>,
    defaultGeo: zeriGeoFromChart(props.chart), seedDate: props.dateStr,
    runScan: ZWSE.scanZiwei, explainAt: ZWSE.explainZiweiAt,
    badgeColumns: [
      { label: "命宫", pick: (row: ZeriScanRow) => String(row.mingText || "—") },
      { label: "局/四化", pick: (row: ZeriScanRow) => String(row.juText || "—") },
    ],
    schemeStore: ziweiZeriSchemeStore, schemeFileLabel: "紫微择日方案",
    onLoadScheme: (rec: ZeriScanSchemeRecord) => setOptions(previous => ({ ...previous, ...restoreZeriNatalOptions(rec.config) })),
    onTreeChange: (next: ZeriUiNode) => setTree(next),
    snapshotBuilder: (f: ZeriSnapshotBuilderInput) => ZWSNAP.buildZiweiZeriSnapshotExtra({
      cfg: f.cfg, geo: f.geo, natal: f.options._natal || null, tree: f.uiTree,
      results: f.results, truncated: f.truncated, options: f.options, explainAt: f.explainAt,
    }),
    onSnapshotText: setScanSnap,
  };

  if (props.compact) {
    return <div className="ziwei-zeri-search">
      <div className="tianxing-search-options">
        <ZeriSelect label="性别" value={options.gender} options={[{ value: 1, label: "男" }, { value: 0, label: "女" }]}
          onChange={value => setOptions(previous => ({ ...previous, gender: Number(value) }))} width={155} />
        <ZeriSelect label="时间算法" value={options.timeAlg} options={TRUE_DIRECT_TIME_OPTIONS}
          onChange={value => setOptions(previous => ({ ...previous, timeAlg: Number(value) }))} width={155} />
      </div>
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
      <ZeriPreviewBanner moment={previewMoment} note="按该时刻临时起盘，未切换当前主盘时刻" onClear={() => setPreviewMoment(null)} />

      <ZeriSection title="紫微盘（本时刻）" hint="按所选时刻即时起排紫微斗数命盘">
        {!ctx ? (
          <ZeriNotFetched label="紫微盘" reason="请先填写日期与时刻" />
        ) : !pan ? (
          <ZeriNotFetched label="紫微盘" reason="所选日期超出支持范围或暂无法起盘" />
        ) : (
          <>
            {paramSelects}
            {options.timeAlg === 0 ? (
              <div style={{ fontSize: 11, color: ZERI_C.dim, marginBottom: 6 }}>
                真太阳时档需经纬度；未提供经纬度时暂按钟表时起盘。
              </div>
            ) : null}
            {pan.quanshuHai ? (
              <div className="mb-1.5 text-[11px]" style={{ color: ZERI_C.dim }} role="note">
                晚子时照《全书》：本盘生于 23 点段，安星按亥时（不换日）；四柱的时柱仍写子时。
              </div>
            ) : null}
            <ZeriKV label="时间" value={`${ctx.dateStr} ${ctx.timeStr}（${ctx.zone}）`} />
            <ZeriKV
              label="四柱"
              value={(["year", "month", "day", "time"] as const)
                .map((k) => (pan.fourColumns?.[k]?.ganzi || pan.fourColumns?.[k]?.ganZhi || ""))
                .join("　")}
            />
            <ZeriKV label="命宫" value={`${ZHI12[pan.lifeHouseIndex]}（${lifeHouse?.ganzi || ""}）`} />
            <ZeriKV label="身宫" value={`${ZHI12[pan.bodyHouseIndex]}（${bodyHouse?.ganzi || ""}）`} />
            <ZeriKV label="五行局" value={pan.wuxingJuText || "—"} />
            <ZeriKV label="命主/身主" value={`${pan.lifeMaster || "—"} / ${pan.bodyMaster || "—"}`} />
            <ZeriKV label="生年干支/时支" value={`${pan.yearGan || ""}${pan.yearZi || ""} / ${pan.timeZi || "—"}`} />
            <ZeriKV
              label="安星锚"
              value={pan.anchorMD ? `农历${pan.anchorMD.m}月${pan.anchorMD.d}日${pan.anchorMD.leap ? "（闰）" : ""}·${pan.anchorMD.yg || ""}` : "—"}
            />
            <ZeriKV
              label="生年四化"
              value={SIHUA_KEYS.map((k) => `${k}${(pan.birthSihua || {})[k] || "—"}`).join("　")}
            />
            <ZeriKV label="紫微/天府" value={`${pan.zidou || "—"} / ${pan.doujun || "—"}`} />
            <ZeriKV
              label="农历"
              value={`${pan.nongli?.year || ""}年${pan.nongli?.month || ""}${pan.nongli?.day || ""}${pan.nongli?.leap ? "（闰）" : ""}`}
            />
            <ZeriKV label="节气" value={`${pan.nongli?.jieqi || ""}　${pan.nongli?.jiedelta || ""}`} />
            <div style={{ marginTop: 8, fontSize: 11, color: ZERI_C.dim }}>
              此面板可调时基、年界、晚子时与用事人；其余安星规则默认按正月初一换年、日历日安星、生年支定命主。
            </div>
          </>
        )}
      </ZeriSection>

      {pan ? (
        <ZeriSection title="十二宫主星" hint="逐宫列出宫名、宫干支与主星四化">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 4 }}>
            {houses.map((h: ZeriZiweiHouseLike, i: number) => (
              <div key={`${h.name}-${i}`} style={{ fontSize: 11, color: (h.starsMain || []).length ? ZERI_C.text : ZERI_C.dim }}>
                {h.name}
                {h.isLife ? "·命" : ""}
                {h.isBody ? "·身" : ""}
                ：{h.ganzi} {(h.starsMain || []).map((s: ZeriZiweiStarLike) => `${s.name}${s.sihua ? `(${s.sihua})` : ""}`).join("") || "—"}
              </div>
            ))}
          </div>
        </ZeriSection>
      ) : null}

      <ZeriSection title="择时条件" hint="局式、命身、安星、四化、庙旺与格局条件组合">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="设定起止时间、地点与条件，逐时辰筛选吉局并预览盘面">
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

function housesOf(pan: ZeriZiweiPanLike | null | undefined): ZeriZiweiHouseLike[] {
  return pan && Array.isArray(pan.houses) ? pan.houses : [];
}
