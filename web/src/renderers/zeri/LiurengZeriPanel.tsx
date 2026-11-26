import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useState } from "react";
import * as LRSE from "../../platform/zeri/liurengZeriScanV3132.js";
import * as LRSNAP from "../../platform/zeri/liurengZeriSnapshot.js";
import { buildLrChartLite } from "../../platform/zeri/liurengLocal.js";
import { civilYmdExists } from "../../platform/calendar/civilCalendar";
import { liurengZeriSchemeStore } from "../../platform/zeri/schemeStore.js";
import { ConditionBuilder } from "./ConditionBuilder";
import { ZeriScanWorkbench, type ZeriScanFrozen } from "./ZeriScanWorkbench";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "./zeriRegistries";
import { ZERI_C, ZeriButton, ZeriKV, ZeriNotFetched, ZeriSection, ZeriSelect } from "./zeriUi";
import { IsoDateTimeField } from "../../components/time/IsoDateTimeField";
import { DEFAULT_ZERI_ZONE, notFetchedLine, useZeriAiSnapshot, useZeriConditionTree, zeriDateTimeOf, zeriGeoFromChart, zeriPreviewTime, type ZeriAdoptPayload, type ZeriPanelProps } from "./zeriPanelBits";

/**
 * 六壬择日分册（原版 LiurengZeriMain + LiurengZeriWorkbench 的移动端等价物）。
 *
 * 真实值来源：`liurengZeriScanEngine.computeLiurengScanPan`（buildLrChartLite 四柱 lite + 月将两档 +
 * 日出方程昼夜 + 主六壬页同一排盘函数族 buildLiuRengLayout/buildKeData/buildSanChuanData，涉害核同源）。
 * 找局工作台=scanLiureng 逐时辰找局；结果行点击=本面板内按该时刻起课预览（移动端不回写宿主）。
 * 与原版「显示盘」（主页 /chart 后端星历链）的三个供数差异窗（原版帮助明示）：
 *    ①月将换将时刻（lunar-js 中气 vs 后端星历，分钟级）②昼夜界（几何日出方程 vs 星历地平判，折射 2-3 分钟）
 *    ③四柱=bazi golden 满防。工作台预览用的正是本面板这一函数，判定与命中同源。
 * 缺 dateStr/timeStr / 供数返回空显式未取数。
 */

interface LiurengPanelOptions {
  [key: string]: any;
  guirengType: number;
  yueMode: string;
  yinyangSystem: string;
  after23NewDay: number;
  lateZiHourUseNextDay: number;
}

const LIURENG_DEFAULT_OPTIONS: LiurengPanelOptions = {
  guirengType: 2, yueMode: "zhongqi", yinyangSystem: "danmu", after23NewDay: 1, lateZiHourUseNextDay: 1,
};

type SearchNatal = {
  mingZhi: string; bornYear: number; male: boolean; label: string;
  birth?: { date: string; time: string; zone: string; gender: number };
};
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
function validSavedNatal(value: unknown): SearchNatal | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as any;
  if (typeof raw.mingZhi !== "string" || raw.mingZhi.length !== 1 || !BRANCHES.includes(raw.mingZhi) ||
      !Number.isInteger(raw.bornYear) || !raw.bornYear || typeof raw.male !== "boolean") return null;
  const birth = raw.birth && typeof raw.birth.date === "string" && typeof raw.birth.time === "string" && typeof raw.birth.zone === "string"
    ? { date: raw.birth.date, time: raw.birth.time, zone: raw.birth.zone, gender: raw.male ? 1 : 0 } : undefined;
  return { mingZhi: raw.mingZhi, bornYear: raw.bornYear, male: raw.male,
    label: `本命${raw.mingZhi} · 行年随候选年推（男寅顺女申逆）`, ...(birth ? { birth } : {}) };
}

export function LiurengZeriPanel(props: ZeriPanelProps & { compact?: boolean; initialScanOptions?: Record<string, unknown>; onPickSearch?: (payload: ZeriAdoptPayload, options: Record<string, unknown>) => void }) {
  const registry = ZERI_CONDITION_REGISTRIES.liureng;
  const { tree, setTree, outcome } = useZeriConditionTree(registry);
  const [options, setOptions] = useState<LiurengPanelOptions>(() => ({ ...LIURENG_DEFAULT_OPTIONS, ...(props.initialScanOptions || {}) }));
  const initialOptionsKey = JSON.stringify(props.initialScanOptions || {});
  useEffect(() => {
    if (props.compact) setOptions(previous => ({ ...previous, ...(props.initialScanOptions || {}) }));
  }, [initialOptionsKey, props.compact]);
  const [previewMoment, setPreviewMoment] = useState<string | null>(null);
  const [scanSnap, setScanSnap] = useState<string | null>(null);
  const [natalInput, setNatalInput] = useState({ date: "", time: "12:00", gender: "male" });
  const [natalError, setNatalError] = useState("");
  const natal = validSavedNatal(options._natal);
  const editNatal = (patch: Partial<typeof natalInput>) => {
    setNatalInput(previous => ({ ...previous, ...patch }));
    setOptions(previous => previous._natal ? { ...previous, _natal: null } : previous);
    setNatalError("");
  };
  const resolveNatal = () => {
    const date = /^(\d{1,4})-(\d{2})-(\d{2})$/.exec(natalInput.date);
    const time = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(natalInput.time);
    if (!date || !civilYmdExists(Number(date[1]), Number(date[2]), Number(date[3])) || !time ||
        Number(time[1]) > 23 || Number(time[2]) > 59 || Number(time[3] || 0) > 59) {
      setNatalError("请填写有效的本命出生日期和时间。"); return;
    }
    const zone = props.zone || DEFAULT_ZERI_ZONE;
    const timeText = `${time[1]}:${time[2]}:${time[3] || "00"}`;
    try {
      const lite = buildLrChartLite({ zone }, { after23NewDay: options.after23NewDay, lateZiHourUseNextDay: options.lateZiHourUseNextDay }, natalInput.date, timeText);
      const year = String(lite?.fourColumns?.year?.ganzi || lite?.fourColumns?.year?.ganZhi || "");
      const branch = year[1];
      if (!branch || !BRANCHES.includes(branch)) throw new Error("未能解析本命年支。");
      const male = natalInput.gender !== "female";
      const next: SearchNatal = { mingZhi: branch, bornYear: Number(date[1]), male,
        birth: { date: natalInput.date, time: timeText, zone, gender: male ? 1 : 0 },
        label: `本命${branch} · 行年随候选年推（男寅顺女申逆）` };
      setOptions(previous => ({ ...previous, _natal: next })); setNatalError("");
    } catch (error) { setOptions(previous => ({ ...previous, _natal: null })); setNatalError(error instanceof Error ? error.message : "无法解析本命。"); }
  };
  const loadScheme = (rec: any) => {
    const incoming = rec?.config?.options || {};
    const restored = validSavedNatal(incoming._natal);
    setOptions(previous => ({ ...previous, ...incoming, _natal: restored }));
    setNatalInput(restored?.birth ? { date: restored.birth.date, time: restored.birth.time.slice(0, 5), gender: restored.male ? "male" : "female" }
      : { date: "", time: "12:00", gender: "male" });
    setNatalError("");
  };

  const hostCtx = zeriDateTimeOf(props);
  const preview = previewMoment ? zeriPreviewTime(previewMoment) : null;
  const ctx = useMemo(
    () => (preview ? zeriDateTimeOf({ dateStr: preview.dateStr, timeStr: preview.timeStr, zone: props.zone }) : hostCtx),
    [preview?.dateStr, preview?.timeStr, hostCtx, props.zone],
  );

  const pan = useMemo(() => {
    if (!ctx) return null;
    try {
      return LRSE.computeLiurengScanPan({ zone: ctx.zone, ad: 1 }, options, ctx.dateStr, ctx.timeStr);
    } catch {
      return null;
    }
  }, [ctx, options]);

  useZeriAiSnapshot("择日·六壬", () => {
    if (!ctx) return scanSnap || "";
    const lines = [`时间：${ctx.dateStr} ${ctx.timeStr}（时区 ${ctx.zone}）`];
    if (previewMoment) {
      lines.push(`预览来源：找局结果行 ${previewMoment}（本面板内预览，未回写宿主）`);
    }
    if (pan) {
      const fc = pan.fourColumns || {};
      const gz = (k: string) => (fc[k] && (fc[k].ganzi || fc[k].ganZhi)) || "";
      const sc = pan.sanChuan || {};
      lines.push(`四柱：年${gz("year")} 月${gz("month")} 日${gz("day")} 时${gz("time")}`);
      lines.push(`月将：${pan.yue || "—"}　昼夜：${pan.diurnal ? "昼占" : "夜占"}　贵人：${pan.layout?.guizi || "—"}（${pan.layout?.guirenForward ? "顺布" : "逆布"}）`);
      lines.push(`课名：${sc.name || "—"}　三传：${(sc.cuang || []).join("→") || "—"}`);
      lines.push(`三传天将：${(sc.tianJiang || []).join("→") || "—"}　三传六亲：${(sc.liuQin || []).join("→") || "—"}`);
      lines.push(`旬：${pan.xun?.旬首 || "—"}　旬空：${pan.xun?.旬空 || "—"}　旬丁：${pan.xun?.旬丁 || "—"}`);
      lines.push(`口径：贵人体系 ${GUIRENG_OPTIONS.find((o) => o.value === options.guirengType)?.label || options.guirengType}·月将${options.yueMode === "jieqi" ? "按节换将" : "中气换将"}·${options.yinyangSystem === "yinyang" ? "阴阳系" : "旦暮系"}·${options.after23NewDay === 1 ? "23点换日" : "24点换日"}·晚子时${options.lateZiHourUseNextDay === 1 ? "用次日干" : "用当日干"}`);
    } else {
      lines.push(notFetchedLine("六壬课盘", "该时刻供数返回空（lunar 域外、贵人未命中或排盘失败）"));
    }
    lines.push(outcome.ok ? `择时条件（已编译）：${outcome.enabledLeaves} 条启用` : `择时条件：编译不通过——${outcome.error}`);
    if (scanSnap) {
      lines.push("", scanSnap);
    }
    return lines.join("\n");
  }, [ctx?.dateStr, ctx?.timeStr, pan, options, outcome.ok, outcome.error, previewMoment, scanSnap], undefined, true, !props.compact);

  const paramSelects = (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8, alignItems: "center" }}>
      <ZeriSelect label="找局贵人体系" value={options.guirengType} options={GUIRENG_OPTIONS} onChange={(v) => setOptions((o) => ({ ...o, guirengType: Number(v) }))} width={132} />
      <ZeriSelect
        label="找局换将"
        value={options.yueMode}
        options={[{ value: "zhongqi", label: "月将·中气（太阳过宫）" }, { value: "jieqi", label: "月将·按节换将" }]}
        onChange={(v) => setOptions((o) => ({ ...o, yueMode: String(v) }))}
        width={172}
      />
      <ZeriSelect
        label="找局昼夜阳阴归属"
        disabled={Number(options.guirengType) !== 0}
        value={options.yinyangSystem}
        options={[{ value: "danmu", label: "昼夜·旦暮系" }, { value: "yinyang", label: "昼夜·阴阳系" }]}
        onChange={(v) => setOptions((o) => ({ ...o, yinyangSystem: String(v) }))}
        width={130}
      />
      <ZeriSelect
        label="找局换日"
        value={options.after23NewDay}
        options={[{ value: 1, label: "23点算第二天" }, { value: 0, label: "24点算第二天" }]}
        onChange={(v) => setOptions((o) => ({ ...o, after23NewDay: Number(v) }))}
        width={124}
      />
      <ZeriSelect
        label="找局晚子时干"
        value={options.lateZiHourUseNextDay}
        options={[{ value: 1, label: "晚子时日干用次日" }, { value: 0, label: "晚子时日干用当日" }]}
        onChange={(v) => setOptions((o) => ({ ...o, lateZiHourUseNextDay: Number(v) }))}
        width={148}
      />
    </div>
  );

  const natalControls = <section className="zeri-natal" aria-label="用事人本命">
    <strong>用事人本命（本命·行年）</strong>
    <div className="zeri-natal-fields">
      <IsoDateTimeField label="本命出生" date={natalInput.date} time={natalInput.time}
        zone={props.zone || DEFAULT_ZERI_ZONE} placeholder="出生时间" onChange={editNatal} />
      <ZeriSelect label="本命性别" value={natalInput.gender} onChange={gender => editNatal({ gender: String(gender) })} width={92}
        options={[{ value: "male", label: "男" }, { value: "female", label: "女" }]} />
      <ZeriButton text="解析本命" disabled={!natalInput.date} onClick={resolveNatal} />
      {natal && <ZeriButton text="清除本命" onClick={() => { setOptions(previous => ({ ...previous, _natal: null })); setNatalError(""); }} />}
    </div>
    <p>{natal ? natal.label : "未设，本命组条件不会命中。"}</p>
    {natalError && <ResultFeedback  error={<>{natalError}</>} />}
  </section>;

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
    return <div className="liureng-zeri-search">
      <div className="tianxing-search-options">{paramSelects}{natalControls}</div>
      <div className="tianxing-search-grid">
        <ZeriSection title="构造条件"><ConditionBuilder registry={registry} tree={tree} compact onChange={(next: ZeriUiNode) => setTree(next)} /></ZeriSection>
        <ZeriSection title="搜索与结果"><ZeriScanWorkbench label="六壬择日" registry={registry} uiTree={tree} options={options}
          defaultGeo={zeriGeoFromChart(props.chart)} zone={props.zone || DEFAULT_ZERI_ZONE} seedDate={props.dateStr} compact
          runScan={LRSE.scanLiureng} explainAt={LRSE.explainLiurengAt}
          badgeColumns={[{ label: "课体", pick: row => String(row.keText || "—") }, { label: "三传", pick: row => String(row.chuanText || "—") }]}
          schemeStore={liurengZeriSchemeStore} schemeFileLabel="六壬择日方案"
          onLoadScheme={loadScheme}
          onTreeChange={next => setTree(next)} onPreviewMoment={pick}
          onAdoptMoment={(payload, frozen) => props.onPickSearch?.(payload, frozen?.options || {})}
          snapshotBuilder={f => LRSNAP.buildLiurengZeriSnapshotExtra({ cfg: f.cfg, geo: f.geo, natal: f.options._natal || null, tree: f.uiTree,
            results: f.results, truncated: f.truncated, explainAt: f.explainAt })} onSnapshotText={setScanSnap} /></ZeriSection>
      </div>
    </div>;
  }

  return (
    <div style={{ padding: 12 }}>
      {previewMoment ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", border: `1px solid ${ZERI_C.accent}`, background: ZERI_C.chip, borderRadius: 8, padding: "6px 10px", marginBottom: 10, fontSize: 12 }}>
          <span style={{ color: ZERI_C.accent }}>找局预览：{previewMoment}（本面板内按该时刻起课，未回写宿主）</span>
          <ShadcnButton unstyled type="button" onClick={() => setPreviewMoment(null)} style={{ fontSize: 12, padding: "2px 10px", borderRadius: 8, border: `1px solid ${ZERI_C.border}`, background: "transparent", color: ZERI_C.text, cursor: "pointer" }}>
            返回宿主时刻
          </ShadcnButton>
        </div>
      ) : null}

      <ZeriSection title="六壬课盘（本时刻）" hint="buildLrChartLite + 主页同排盘函数族（涉害核同源）·缺时刻整块未取数">
        {!ctx ? (
          <ZeriNotFetched label="六壬课盘" reason="缺 dateStr/timeStr 参数（需提供 dateStr/timeStr 参数）" />
        ) : !pan ? (
          <ZeriNotFetched label="六壬课盘" reason="该时刻供数返回空（lunar 域外、贵人未命中或排盘失败）" />
        ) : (
          <>
            {paramSelects}
            <ZeriKV label="时间" value={`${ctx.dateStr} ${ctx.timeStr}（${ctx.zone}）`} />
            <ZeriKV
              label="四柱"
              value={(["year", "month", "day", "time"] as const)
                .map((k) => (pan.fourColumns?.[k]?.ganzi || pan.fourColumns?.[k]?.ganZhi || ""))
                .join("　")}
            />
            <ZeriKV label="月将/昼夜" value={`${pan.yue || "—"} / ${pan.diurnal ? "昼占" : "夜占"}`} />
            <ZeriKV label="贵人" value={`${pan.layout?.guizi || "—"}（${pan.layout?.guirenForward ? "顺布" : "逆布"}）`} />
            <ZeriKV label="课名" value={pan.sanChuan?.name || "—"} />
            <ZeriKV label="三传" value={(pan.sanChuan?.cuang || []).join("→") || "—"} />
            <ZeriKV label="三传天将/六亲" value={`${(pan.sanChuan?.tianJiang || []).join("→") || "—"} / ${(pan.sanChuan?.liuQin || []).join("→") || "—"}`} />
            <ZeriKV label="旬首/旬空" value={`${pan.xun?.旬首 || "—"} / ${pan.xun?.旬空 || "—"}（旬丁 ${pan.xun?.旬丁 || "—"}）`} />
            <div style={{ marginTop: 8, fontSize: 11, color: ZERI_C.dim }}>
              显示盘供数与扫描判定的差异窗（说明）：月将换将时刻（中气 vs 星历，分钟级）／昼夜界（几何日出方程 vs 星历地平判，折射窗 2-3 分钟）／四柱 golden 满防。恒真太阳（主页 gods 固有口径），昼夜=日出方程自动判。
            </div>
          </>
        )}
      </ZeriSection>

      {pan && Array.isArray(pan.ke?.raw) ? (
        <ZeriSection title="四课（天将/上神/下神）" hint="ke.raw 逐课实值（主页同函数）">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 4 }}>
            {pan.ke.raw.map((row: any, i: number) => (
              <div key={i} style={{ fontSize: 12, color: ZERI_C.text, textAlign: "center" }}>
                <div style={{ color: ZERI_C.accent }}>{row[0]}</div>
                <div>{row[1]}</div>
                <div style={{ color: ZERI_C.dim }}>{row[2]}</div>
              </div>
            ))}
          </div>
        </ZeriSection>
      ) : null}

      <ZeriSection title="择时条件" hint="课体/三传/发用/盘式/四课/日时/神煞/本命 · 条件注册表">
        <ConditionBuilder registry={registry} tree={tree} onChange={(next: ZeriUiNode) => setTree(next)} />
      </ZeriSection>

      <ZeriSection title="找局工作台" hint="时间范围/地点/参数 → 逐时辰找课（本地引擎）→ 结果表 → 点击结果行本面板内起课预览">
        <ZeriScanWorkbench
          label="六壬择日"
          registry={registry}
          uiTree={tree}
          options={options as unknown as Record<string, unknown>}
          paramsSlot={<>{paramSelects}{natalControls}</>}
          defaultGeo={zeriGeoFromChart(props.chart)}
          zone={ctx?.zone || props.zone || DEFAULT_ZERI_ZONE}
          seedDate={props.dateStr}
          runScan={LRSE.scanLiureng}
          explainAt={LRSE.explainLiurengAt}
          badgeColumns={[
            { label: "课体", pick: (row) => String(row.keText || "—") },
            { label: "三传", pick: (row) => String(row.chuanText || "—") },
          ]}
          schemeStore={liurengZeriSchemeStore}
          schemeFileLabel="六壬择日方案"
          onLoadScheme={loadScheme}
          onTreeChange={(next) => setTree(next)}
          onPreviewMoment={(moment) => setPreviewMoment(moment)}
          onAdoptMoment={props.onAdoptMoment}
          snapshotBuilder={(f) => LRSNAP.buildLiurengZeriSnapshotExtra({
            cfg: f.cfg, geo: f.geo, natal: f.options._natal || null, tree: f.uiTree,
            results: f.results, truncated: f.truncated, explainAt: f.explainAt,
          })}
          onSnapshotText={setScanSnap}
        />
      </ZeriSection>
    </div>
  );
}

const GUIRENG_OPTIONS = [
  { value: 0, label: "贵人·六壬法" },
  { value: 1, label: "贵人·遁甲法" },
  { value: 2, label: "贵人·星占法（默认）" },
  { value: 3, label: "贵人·甲戊兼牛羊" },
  { value: 4, label: "贵人·干合阳阴贵" },
];
