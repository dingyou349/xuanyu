import { TRUE_DIRECT_TIME_OPTIONS } from "../../components/time/civilTimeOptions";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import * as ZWSE from "../../platform/zeri/ziweiZeriScanEngine.js";
import * as ZWSNAP from "../../platform/zeri/ziweiZeriSnapshot.js";
import { ziweiZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { ConditionBuilder } from "./ConditionBuilder";
import { ZeriScanWorkbench, type ZeriScanFrozen } from "./ZeriScanWorkbench";
import { restoreZeriNatalOptions, ZeriNatalSection, type ZeriNatalOptions, type ZeriNatalInput } from "./ZeriNatalSection";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriKV, ZeriNotFetched, ZeriSection, ZeriSelect } from "./zeriUi";
import { DEFAULT_ZERI_ZONE, notFetchedLine, useZeriAiSnapshot, useZeriConditionTree, zeriDateTimeOf, zeriGeoFromChart, zeriPreviewTime, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";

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
  [key: string]: any;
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
  const [options, setOptions] = useState<ZiweiPanelOptions>(() => ({ ...ZIWEI_DEFAULT_OPTIONS, ...(props.initialScanOptions || {}) }));
  const initialOptionsKey = JSON.stringify(props.initialScanOptions || {});
  useEffect(() => {
    if (props.compact) setOptions(previous => ({ ...previous, ...(props.initialScanOptions || {}) }));
  }, [initialOptionsKey, props.compact]);
  const [previewMoment, setPreviewMoment] = useState<string | null>(null);
  const [scanSnap, setScanSnap] = useState<string | null>(null);
  const natalControls = <ZeriNatalSection title="用事人本命（命宫）" options={options} resolve={input => resolveNatal(input, options)}
    onChange={patch => setOptions(previous => ({ ...previous, ...patch }))} />;

  const hostCtx = zeriDateTimeOf(props);
  const preview = previewMoment ? zeriPreviewTime(previewMoment) : null;
  const ctx = useMemo(
    () => (preview ? zeriDateTimeOf({ dateStr: preview.dateStr, timeStr: preview.timeStr, zone: props.zone }) : hostCtx),
    [preview?.dateStr, preview?.timeStr, hostCtx, props.zone],
  );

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
      lines.push(`口径：${options.timeAlg === 0 ? "真太阳时" : "钟表时"}·年界${options.yearBoundary === "lichun" ? "立春" : "正月初一"}·晚子时${options.lateZi === "zi_zheng" ? "子正换日" : options.lateZi === "midnight_split" ? "夜子折中" : "子初换日"}·用事人${options.gender === 0 ? "女" : "男"}`);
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
        ]}
        onChange={(v) => setOptions((o) => ({ ...o, lateZi: String(v) }))}
        width={160}
      />
      <ZeriSelect
        value={options.gender}
        options={[{ value: 1, label: "用事人·男" }, { value: 0, label: "用事人·女" }]}
        onChange={(v) => setOptions((o) => ({ ...o, gender: Number(v) }))}
        width={112}
      />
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
        <ZeriSection title="搜索与结果"><ZeriScanWorkbench label="紫微择日" registry={registry} uiTree={tree} options={options}
          defaultGeo={zeriGeoFromChart(props.chart)} zone={props.zone || DEFAULT_ZERI_ZONE} seedDate={props.dateStr} compact
          runScan={ZWSE.scanZiwei} explainAt={ZWSE.explainZiweiAt}
          badgeColumns={[{ label: "命宫", pick: row => String(row.mingText || "—") }, { label: "局/四化", pick: row => String(row.juText || "—") }]}
          schemeStore={ziweiZeriSchemeStore} schemeFileLabel="紫微择日方案"
          onLoadScheme={rec => setOptions(previous => ({ ...previous, ...restoreZeriNatalOptions(rec.config) }))}
          onTreeChange={next => setTree(next)} onPreviewMoment={pick}
          onAdoptMoment={(payload, frozen) => props.onPickSearch?.(payload, frozen?.options || {})}
          snapshotBuilder={f => ZWSNAP.buildZiweiZeriSnapshotExtra({ cfg: f.cfg, geo: f.geo, natal: f.options._natal || null, tree: f.uiTree,
            results: f.results, truncated: f.truncated, options: f.options as any, explainAt: f.explainAt })} onSnapshotText={setScanSnap} /></ZeriSection>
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

      <ZeriSection title="紫微盘（本时刻）" hint="calcZiweiFromLite 本地引擎（与主紫微页同安星链）·缺时刻整块未取数">
        {!ctx ? (
          <ZeriNotFetched label="紫微盘" reason="缺 dateStr/timeStr 参数（需提供 dateStr/timeStr 参数）" />
        ) : !pan ? (
          <ZeriNotFetched label="紫微盘" reason="该时刻起盘返回空（lunar 域外或供数失败）" />
        ) : (
          <>
            {paramSelects}
            {options.timeAlg === 0 ? (
              <div style={{ fontSize: 11, color: ZERI_C.dim, marginBottom: 6 }}>
                真太阳时档需经纬度；面板未提供经纬度时退化为钟表口径（baziLunarLocal 校正跳过）。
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
              参数区为工作台 16 键的移动端子集（时基/年界/晚子时/用事人）；其余引擎键按扫描引擎默认（Java 兼容三键：正月初一年界·日历日安星·生年支命主）。
            </div>
          </>
        )}
      </ZeriSection>

      {pan ? (
        <ZeriSection title="十二宫（安星实值）" hint="houses 逐宫：宫名/宫干支/主星（含生年四化）">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 4 }}>
            {houses.map((h: any, i: number) => (
              <div key={`${h.name}-${i}`} style={{ fontSize: 11, color: (h.starsMain || []).length ? ZERI_C.text : ZERI_C.dim }}>
                {h.name}
                {h.isLife ? "·命" : ""}
                {h.isBody ? "·身" : ""}
                ：{h.ganzi} {(h.starsMain || []).map((s: any) => `${s.name}${s.sihua ? `(${s.sihua})` : ""}`).join("") || "—"}
              </div>
            ))}
          </div>
        </ZeriSection>
      ) : null}

      <ZeriSection title="择时条件" hint="局式/命身/安星/四化/庙旺/格局 · 条件注册表">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="时间范围/地点/参数 → 逐时辰找局（本地引擎）→ 结果表 → 点击结果行本面板内起盘预览">
        <ZeriScanWorkbench
          label="紫微择日"
          registry={registry}
          uiTree={tree}
          options={options as unknown as Record<string, unknown>}
          paramsSlot={<>{paramSelects}{natalControls}</>}
          defaultGeo={zeriGeoFromChart(props.chart)}
          zone={ctx?.zone || props.zone || DEFAULT_ZERI_ZONE}
          seedDate={props.dateStr}
          runScan={ZWSE.scanZiwei}
          explainAt={ZWSE.explainZiweiAt}
          badgeColumns={[
            { label: "命宫", pick: (row) => String(row.mingText || "—") },
            { label: "局/四化", pick: (row) => String(row.juText || "—") },
          ]}
          schemeStore={ziweiZeriSchemeStore}
          schemeFileLabel="紫微择日方案"
          onLoadScheme={rec => setOptions(previous => ({ ...previous, ...restoreZeriNatalOptions(rec.config) }))}
          onTreeChange={(next) => setTree(next)}
          onPreviewMoment={(moment) => setPreviewMoment(moment)}
          onAdoptMoment={props.onAdoptMoment}
          snapshotBuilder={(f) => ZWSNAP.buildZiweiZeriSnapshotExtra({
            cfg: f.cfg, geo: f.geo, natal: f.options._natal || null, tree: f.uiTree,
            results: f.results, truncated: f.truncated, options: f.options as any, explainAt: f.explainAt,
          })}
          onSnapshotText={setScanSnap}
        />
      </ZeriSection>
    </div>
  );
}

function housesOf(pan: any): any[] {
  return pan && Array.isArray(pan.houses) ? pan.houses : [];
}
