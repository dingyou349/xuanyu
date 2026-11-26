import { FieldRow } from "@/components/shared/FieldLayout";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { TechniqueQuickFunctions } from "../components/result/TechniqueQuickFunctions";
import { InspectorSection } from "@/components/workbench/InspectorSection";
import { ResponsiveWorkbench } from "@/components/workbench/ResponsiveWorkbench";
import { XQSideSection } from "@/components/xq-ui";
import { WorkbenchInfoTabs } from "../components/workbench/WorkbenchInfoTabs";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  castXiaoChengTu,
  buildXiaoChengTuView,
  siXiangOf,
  klineYongGong,
  klineOpt,
  suggestGong,
  zhengTuiText,
  DEFAULT_INPUT,
  QIGUA_FA_OPTIONS,
  GUA8,
  GONG_LIST,
  DI_PAN,
  GONG_INFO,
  GONG_ZHU,
  SI_XIANG_BASE,
  PI_KOUJING_LABEL,
  PANG_TUI_ZONG_TEXT,
  ZHENG_TUI_TEXT,
  TUI_XUN_TEXT,
  PANG_TUI_TEXT,
  SI_XIANG_DEF_TEXT,
  HUI_LIN_TEXT,
  QU_BI_TEXT,
  SHENG_JIANG_TEXT,
  ZHU_YAO_TEXT,
  ZHANG_DIE_NOTE,
  ZHONG_GONG_NOTE,
  BU_JU_TEXT,
  WU_DONG_YAO_TEXT,
  QI_GUA_TIANDI_TEXT,
  TIAN_DI_SHU_GAN,
  TIAN_DI_SHU_GUA,
  XIAN_TIAN_GUA,
  STOCK_QI_GUA_TEXT,
  YAN_PAN_RULES,
  KLINE_YONG_GONG_TEXT,
  type QiguaFa,
  type Koujing,
  type KlineForm,
  type XiaoChengTuInput,
  type XiaoChengTuQi,
} from "../platform/xiaochengtu/adapter";
import { buildXiaoChengTuSnapshotText } from "../ai/original/mantic/xiaochengtuSnapshot";
import { invalidateTechniqueSnapshot, saveTechniqueSnapshot } from "../ai/techniqueSnapshots";
import { readSmallDivinationWorkspace, smallDivinationSourceKey, smallDivinationSnapshotMeta, smallDivinationTimeLines } from "../platform/smallDivinationCase";
import { LiuYaoTimePlace, type LiuYaoTimePlaceValue } from "./liuyao/LiuYaoTimePlace";
import { XiaoChengTuBoard } from "./mundane/XiaoChengTuBoard";

/**
 * 小成图工作台（起卦参数 + 洛书九宫天盘 + 推演判读）。
 *
 * 全部数值出自 `platform/xiaochengtu` 的原版逐字节内核（金标 = 未改动的原版内核直接执行）；
 * 原版字段一律照出，取不到即显式「未取数」，绝不静默补造。
 * 若宿主下传 `chart.result.qi`（存档/挂载的冻结之卦），本面板按冻结值回放、绝不重起。
 */
export interface XiaoChengTuPanelProps {
  /** 宿主命盘对象；`result.qi` 为存档/挂载的冻结之卦（回放不重起）。 */
  chart?: {
    kind?: string;
    params?: unknown;
    result?: unknown;
  };
}

const ZI_NAMES = ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"];
const COUNT_OPTIONS = [
  { value: "", label: "—" },
  { value: 6, label: "老阴 6" },
  { value: 7, label: "少阳 7" },
  { value: 8, label: "少阴 8" },
  { value: 9, label: "老阳 9" },
];
const KLINE_BODY_OPTIONS = [
  { value: "", label: "不用" },
  { value: "阳", label: "阳线" },
  { value: "阴", label: "阴线" },
  { value: "doji", label: "十字星" },
] as const;
const SHADOW_OPTIONS = [
  { key: "none", label: "无影", upper: false, lower: false },
  { key: "u", label: "仅上影", upper: true, lower: false },
  { key: "l", label: "仅下影", upper: false, lower: true },
  { key: "ul", label: "双影", upper: true, lower: true },
] as const;

const muted: React.CSSProperties = { color: "var(--xy-text-secondary)", fontSize: 12, lineHeight: 1.6 };

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <FieldRow label={label} hint={hint} wrapControl density="compact">{children}</FieldRow>;
}
function Row({ k, v }: { k: string; v: ReactNode }) {
  return <KeyValueRow label={k} value={v} />;
}

/** 宿主 result 里冻结之卦（存档/挂载回放）：有则回放，绝不重起。 */
function frozenFromChart(chart: XiaoChengTuPanelProps["chart"]) {
  const workspace = readSmallDivinationWorkspace(chart);
  if (workspace?.kind === "xiaochengtu") {
    const s = workspace.state;
    return { qi: s.qi as XiaoChengTuQi, options: { yongGong: s.yongGong, piKoujing: s.koujing }, askEvent: s.askEvent as string, state: s };
  }
  const result = chart && typeof chart === "object" && chart.result && typeof chart.result === "object"
    ? (chart.result as Record<string, unknown>)
    : null;
  const qi = result?.qi && typeof result.qi === "object" && (result.qi as XiaoChengTuQi).ben
    ? (result.qi as XiaoChengTuQi)
    : null;
  const options = result?.options && typeof result.options === "object"
    ? (result.options as Record<string, unknown>)
    : {};
  return { qi, options, askEvent: typeof result?.askEvent === "string" ? (result.askEvent as string) : "", state: undefined as Record<string, any> | undefined };
}

export function XiaoChengTuPanel({ chart }: XiaoChengTuPanelProps) {
  return <XiaoChengTuWorkspace key={chart ? smallDivinationSourceKey(chart) : "standalone"} chart={chart} />;
}
function XiaoChengTuWorkspace({ chart }: XiaoChengTuPanelProps) {
  const frozen = useMemo(() => frozenFromChart(chart), [chart]);
  const frozenKey = frozen.qi ? JSON.stringify(frozen.qi) : "";
  const sourceParams = chart?.params && typeof chart.params === "object" ? chart.params as Record<string, any> : {};
  const [moment, setMoment] = useState<LiuYaoTimePlaceValue>(() => {
    const initial = frozen.state?.moment || {
      date:String(sourceParams.date || ""), time:String(sourceParams.time || ""), zone:String(sourceParams.zone || ""),
      latitude:sourceParams.latitude ?? sourceParams.lat, longitude:sourceParams.longitude ?? sourceParams.lon,
      cityName:String(sourceParams.cityName || sourceParams.place || ""),
    };
    const date = String(initial.date || "");
    return { ...initial, date: date && !date.startsWith("-") && Number(sourceParams.ad) < 0 ? `-${date.replace(/^\+/, "")}` : date };
  });
  // Older frozen readings had no time lines. Preserve their body until the user edits the context.
  const [includeMoment, setIncludeMoment] = useState(() => !frozen.qi || Boolean(frozen.state?.moment));
  const hasMoment = Boolean(moment.date && moment.time && moment.zone);
  const changeTimePlace = (next: LiuYaoTimePlaceValue) => { setMoment(next); setIncludeMoment(true); };

  const [fa, setFa] = useState<QiguaFa>(frozen.state?.fa || frozen.qi?.mode || "manual");
  const [input, setInput] = useState<XiaoChengTuInput>(() => frozen.state?.input || { ...DEFAULT_INPUT, ...(frozen.qi ? { up: frozen.qi.ben.up, lo: frozen.qi.ben.lo, dongYaos: frozen.qi.dongYaos || [], counts: frozen.qi.counts || DEFAULT_INPUT.counts } : {}) });
  const [yongGong, setYongGong] = useState<number>(Number(frozen.options.yongGong) || 1);
  const [koujing, setKoujing] = useState<Koujing>(frozen.options.piKoujing === "yiwen" ? "yiwen" : "zheng");
  const [askEvent, setAskEvent] = useState<string>(frozen.askEvent);
  const [kline, setKline] = useState<KlineForm>(frozen.state?.kline || { body: "", upper: false, lower: false });
  const [qi, setQi] = useState<XiaoChengTuQi | null>(frozen.qi);
  const [error, setError] = useState("");
  const [tabKey, setTabKey] = useState(frozen.state?.tabKey || "tuidao");
  const appliedKey = useRef(frozenKey);

  // 宿主换发新冻结之卦(存档回放/挂载) → 回放之；用户自己起的卦不受影响。
  useEffect(() => {
    if (!frozen.qi || appliedKey.current === frozenKey) return;
    appliedKey.current = frozenKey;
    setQi(frozen.qi);
    setYongGong(Number(frozen.options.yongGong) || 1);
    setKoujing(frozen.options.piKoujing === "yiwen" ? "yiwen" : "zheng");
    setAskEvent(frozen.askEvent);
    setError("");
  }, [frozen, frozenKey]);

  const view = useMemo(
    () => (qi ? buildXiaoChengTuView({ qi, yongGong, piKoujing: koujing, askEvent, kline }) : null),
    [qi, yongGong, koujing, askEvent, kline],
  );

  // AI 快照（原版 components/xiaochengtu/XiaoChengTuMain.js:61-135 的 buildXiaoChengTuSnapshotText，逐字移植）：
  // 只有本地引擎 buildXiaoChengTuView 产出真实盘面（view.pan/view.qi 齐备）才落库；
  // 未起卦/盘面非法 → 空串 → saveTechniqueSnapshot 不写、不覆盖旧值。
  // 时地只记录占问上下文，不参与任何起卦方式；旧事盘没有时地时保留原正文。
  useEffect(() => {
    if (!view || !view.pan || !view.qi) { invalidateTechniqueSnapshot("xiaochengtu"); return; }
    const text = buildXiaoChengTuSnapshotText(view.pan, view.qi, {
      yongGong: view.yongGong,
      piKoujing: koujing,
      askEvent,
      kline: klineOpt(kline),
      timeLines: includeMoment && hasMoment ? smallDivinationTimeLines({moment}) : [],
    });
    saveTechniqueSnapshot("xiaochengtu", text, {
      tab: "xiaochengtu",
      builder: "buildXiaoChengTuSnapshotText",
      source: "ai/original/mantic/xiaochengtuSnapshot",
      ...(chart?.kind === "xiaochengtu" ? smallDivinationSnapshotMeta(chart, { fa, input, qi, yongGong, koujing, askEvent, kline, tabKey,
        ...(includeMoment && hasMoment ? {moment} : {}) }, text) : {}),
    });
  }, [chart, view, fa, input, yongGong, koujing, askEvent, kline, tabKey, moment, includeMoment, hasMoment]);

  const patch = (p: Partial<XiaoChengTuInput>) => setInput((prev) => ({ ...prev, ...p }));
  const doQiGua = () => {
    const result = castXiaoChengTu(fa, input);
    if (!result.ok || !result.qi) {
      setError(result.error || "起卦失败");
      setQi(null);
      invalidateTechniqueSnapshot("xiaochengtu");
      return;
    }
    setError("");
    setQi(result.qi);
  };

  const klineHit = klineYongGong(kline);
  const suggest = suggestGong(askEvent);
  const isStockFa = fa === "stock";
  const tabs = useMemo(() => {
    const list = ["tuidao", "sixiang", "yingqi", "gongyi"];
    if (qi && qi.mode === "stock") list.push("stock");
    list.push("qigua");
    return list;
  }, [qi]);
  const activeTab = tabs.indexOf(tabKey) >= 0 ? tabKey : "tuidao";
  const tabLabel: Record<string, string> = {
    tuidao: "推导", sixiang: "四象", yingqi: "应期", gongyi: "宫义", stock: "股市", qigua: "起卦",
  };
  const g0 = view?.yongGong ?? yongGong;

  const settings = <aside data-workbench-settings="" className="xy-workbench-side min-w-0 rounded-xl border border-xy-border p-2" aria-label="小成图设置">
    <h3 className="mb-2 text-sm font-semibold">小成图设置</h3>
    {hasMoment && <XQSideSection title="占问时刻 · 地点" collapsible={false}>
      <LiuYaoTimePlace label="小成图" value={moment} onChange={changeTimePlace} onApply={changeTimePlace}
        referenceView heading={null} />
    </XQSideSection>}
    <XQSideSection title="起卦参数" storageKey="xct.controls">
      <section aria-label="起卦参数" className="xy-workbench-settings-stack">
        <Field label="起卦法">
          <ShadcnNativeSelect aria-label="起卦法" value={fa} onChange={(e) => setFa(e.target.value as QiguaFa)}>
            {QIGUA_FA_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </ShadcnNativeSelect>
        </Field>

        {fa === "manual" ? (
          <Field label="本卦(上/下卦)">
            <span className="grid grid-cols-2 gap-1.5 [&>*]:w-full">
              <ShadcnNativeSelect aria-label="上卦" value={input.up} onChange={(e) => patch({ up: e.target.value })}>
                {GUA8.map((g) => <option key={g} value={g}>{g}</option>)}
              </ShadcnNativeSelect>
              <ShadcnNativeSelect aria-label="下卦" value={input.lo} onChange={(e) => patch({ lo: e.target.value })}>
                {GUA8.map((g) => <option key={g} value={g}>{g}</option>)}
              </ShadcnNativeSelect>
            </span>
          </Field>
        ) : null}

        {fa === "dayan" || fa === "yaoqian" ? (
          <>
            <Field label="起卦种子" hint="一经起出即冻结,可复现;空=当下时刻作种">
              <ShadcnInput
                aria-label="起卦种子" inputMode="numeric" placeholder="整数种子(空=当下时刻)"
                value={input.seed} onChange={(e) => patch({ seed: e.target.value })}
              />
            </Field>
            <Field
              label="手录六爻(自下而上)"
              hint={fa === "yaoqian"
                ? "选填:六爻全填才按摇钱手录(三背老阳9/三字老阴6),否则用种子派生"
                : "选填:六爻全填才按蓍草手录(老阳9/少阳7/少阴8/老阴6),否则用种子派生"}
            >
              <span className="grid grid-cols-2 gap-1.5 [&>*]:w-full">
                {ZI_NAMES.map((name, i) => (
                  <ShadcnNativeSelect
                    key={name} aria-label={`手录 ${name}`}
                    value={input.counts[i] == null ? "" : String(input.counts[i])}
                    onChange={(e) => {
                      const next = input.counts.slice();
                      next[i] = e.target.value === "" ? null : Number(e.target.value);
                      patch({ counts: next });
                    }}
                  >
                    {COUNT_OPTIONS.map((o) => <option key={o.label} value={o.value}>{o.label}</option>)}
                  </ShadcnNativeSelect>
                ))}
              </span>
            </Field>
          </>
        ) : null}

        {fa === "number" ? (
          <>
            <Field label="两数">
              <span className="grid grid-cols-2 gap-1.5">
                <ShadcnInput
                  aria-label="上数" type="number" min={1} placeholder="上数"
                  value={input.upNum == null ? "" : input.upNum}
                  onChange={(e) => patch({ upNum: e.target.value === "" ? null : Number(e.target.value) })}
                />
                <ShadcnInput
                  aria-label="下数" type="number" min={1} placeholder="下数"
                  value={input.loNum == null ? "" : input.loNum}
                  onChange={(e) => patch({ loNum: e.target.value === "" ? null : Number(e.target.value) })}
                />
              </span>
            </Field>
            <Field label="配数流派">
              <ShadcnNativeSelect
                aria-label="配数流派" value={input.qiguaShu}
                onChange={(e) => patch({ qiguaShu: e.target.value as XiaoChengTuInput["qiguaShu"] })}
              >
                <option value="tiandi">天地数</option>
                <option value="xiantian">先天数</option>
              </ShadcnNativeSelect>
            </Field>
          </>
        ) : null}

        {fa === "stock" ? (
          <>
            <Field label="开/收盘价">
              <span className="grid grid-cols-2 gap-1.5">
                <ShadcnInput
                  aria-label="开盘价" placeholder="开盘价" value={input.open}
                  onChange={(e) => patch({ open: e.target.value })}
                />
                <ShadcnInput
                  aria-label="收盘价" placeholder="收盘价" value={input.close}
                  onChange={(e) => patch({ close: e.target.value })}
                />
              </span>
            </Field>
            <Field label="K线形态" hint="按 K 线阴阳与上下影线定用宫(古法八分支);十字星阴阳莫辨须手动">
              <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {KLINE_BODY_OPTIONS.map((o) => (
                  <ShadcnButton variant="outline" size="field"
                    key={o.value || "none"} type="button" aria-pressed={kline.body === o.value}
                    onClick={() => setKline((prev) => ({ ...prev, body: o.value }))}
                  >
                    {o.label}
                  </ShadcnButton>
                ))}
              </span>
              {kline.body === "阳" || kline.body === "阴" ? (
                <span style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                  {SHADOW_OPTIONS.map((o) => {
                    const active = kline.upper === o.upper && kline.lower === o.lower;
                    return (
                      <ShadcnButton variant="outline" size="field"
                        key={o.key} type="button" aria-pressed={active}
                        onClick={() => setKline((prev) => ({ ...prev, upper: o.upper, lower: o.lower }))}
                      >
                        {o.label}
                      </ShadcnButton>
                    );
                  })}
                </span>
              ) : null}
              <span style={{ ...muted, display: "block", marginTop: 4 }}>
                {klineHit
                  ? `定用宫:${klineHit.gua}(${klineHit.gong}宫)${klineHit.inferred ? "·推补" : ""}`
                  : kline.body === "doji" ? "十字星阴阳莫辨,须手动择用宫(未取数)" : "未取数:K线形态未选"}
              </span>
              {klineHit ? (
                <ShadcnButton variant="outline" size="field" type="button" className="mt-1" onClick={() => setYongGong(klineHit.gong)}>
                  用此宫
                </ShadcnButton>
              ) : null}
            </Field>
          </>
        ) : null}

        {fa === "manual" || fa === "number" ? (
          <Field label="动爻">
            <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {ZI_NAMES.map((name, i) => {
                const yaos = i + 1;
                const active = input.dongYaos.indexOf(yaos) >= 0;
                return (
                  <ShadcnButton variant="outline" size="field"
                    key={name} type="button" aria-label={`动爻 ${name}`} aria-pressed={active}
                    onClick={() => patch({
                      dongYaos: active
                        ? input.dongYaos.filter((n) => n !== yaos)
                        : input.dongYaos.concat(yaos).sort((a, b) => a - b),
                    })}
                  >
                    {name}
                  </ShadcnButton>
                );
              })}
            </span>
          </Field>
        ) : null}

        <Field label="用宫" hint="推演起点(天地同卦则伏位,依旁推)">
          <ShadcnNativeSelect aria-label="用宫" value={yongGong} onChange={(e) => setYongGong(Number(e.target.value))}>
            {GONG_LIST.map((g) => (
              <option key={g} value={g}>
                {`${g} ${DI_PAN[g]}宫${GONG_INFO[g] ? ` · ${GONG_INFO[g].zhu}` : ""}`}
              </option>
            ))}
          </ShadcnNativeSelect>
        </Field>

        <Field label="闢卦细判" hint={PI_KOUJING_LABEL[koujing]}>
          <span style={{ display: "flex", gap: 6 }}>
            <ShadcnButton variant="outline" size="field" type="button" aria-pressed={koujing === "zheng"} onClick={() => setKoujing("zheng")}>正传</ShadcnButton>
            <ShadcnButton variant="outline" size="field" type="button" aria-pressed={koujing === "yiwen"} onClick={() => setKoujing("yiwen")}>异文</ShadcnButton>
          </span>
        </Field>

        <Field label="问事" hint="仅入判读与荐宫提示,不改卦象">
          <ShadcnInput
            aria-label="问事" placeholder="所占何事"
            value={askEvent} onChange={(e) => setAskEvent(e.target.value)}
          />
        </Field>

        {suggest && suggest.gong !== yongGong ? (
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginBottom: 8 }}>
            <span className="text-xy-text-secondary">{`荐宫：${suggest.gong} ${suggest.gua}宫(宫主${suggest.zhu})`}</span>
            <ShadcnButton variant="outline" size="field" type="button" onClick={() => setYongGong(suggest.gong)}>用此宫</ShadcnButton>
          </div>
        ) : null}

        <ShadcnButton type="button" className="w-full" onClick={doQiGua}>
          起卦
        </ShadcnButton>
        {error ? <p role="alert" className="text-xs text-xy-danger">{error}</p> : null}
        {isStockFa && !qi ? <div style={muted}>{STOCK_QI_GUA_TEXT}</div> : null}
      </section>
    </XQSideSection>
  </aside>;

  const stage = <main className="xy-chart-side-stage flex min-h-48 min-w-0 flex-col rounded-xl border border-xy-border bg-xy-surface p-3 lg:min-h-0" aria-label="小成图盘面">
      {!qi || !view ? (
        <div className="m-auto text-center text-sm text-xy-text-muted">
          未起卦：择起卦法并点「起卦」后出盘。
        </div>
      ) : <XiaoChengTuBoard view={view} />}
  </main>;

  const details = <aside data-workbench-inspector="pane" className="min-w-0 rounded-xl border border-xy-border p-2" aria-label="推演判读">
    <h3 data-inspector-title className="mb-2">推演判读</h3>
    <WorkbenchInfoTabs label="推演判读分目" panelClassName="mt-2 min-w-0" items={tabs.map(value => ({ value, label: tabLabel[value] }))} value={activeTab} onChange={setTabKey}>
      {qi && view ? <InspectorSection title={tabLabel[activeTab]}>
            {activeTab === "tuidao" ? (
              <div>
                {view.gongInfo ? (
                  <Row k="用宫所主" v={`${g0}宫${view.gongInfo.gua}(${view.gongInfo.fangwei}·${view.gongInfo.yue}) · 宫主${view.gongInfo.zhu}`} />
                ) : null}
                <Row k={`用宫 ${g0}${DI_PAN[g0]}`} v={view.tui.fuWei ? "天地盘同卦,伏位不动" : (view.tuiText || "未取数")} />
                {view.pang ? <Row k="旁推" v={zhengTuiText(view.pang) || "未取数"} /> : null}
                {!view.tui.fuWei
                  ? (view.tui.steps || []).map((s, i) => (
                      <Row key={`${s.gong}-${i}`} k={`第${i + 1}步`} v={`${s.diGua}宫见天盘${s.tianGua}(宫数${s.shu})`} />
                    ))
                  : null}
                <div style={{ ...muted, marginTop: 6 }}>{PANG_TUI_ZONG_TEXT}</div>
                <div style={{ ...muted, marginTop: 4 }}>{ZHENG_TUI_TEXT}{TUI_XUN_TEXT}{PANG_TUI_TEXT}</div>
                <div style={{ ...muted, marginTop: 4 }}>{BU_JU_TEXT}{WU_DONG_YAO_TEXT}</div>
              </div>
            ) : null}

            {activeTab === "sixiang" ? (
              <div>
                {view.siXiang.ben ? (
                  <Row
                    k={`本卦${qi.ben.name}`}
                    v={`${view.siXiang.ben.type}(${SI_XIANG_BASE[view.siXiang.ben.type] || ""}) · ${view.siXiang.ben.yi} · 上${view.siXiang.ben.up}${view.siXiang.ben.sheng.up === "升" ? "↑" : "↓"}下${view.siXiang.ben.lo}${view.siXiang.ben.sheng.lo === "升" ? "↑" : "↓"} · ${view.siXiang.ben.dePei ? "得配" : "失配"}为${view.siXiang.ben.qingWei}:${view.siXiang.ben.ci}`}
                  />
                ) : null}
                {view.siXiang.zhi ? (
                  <Row
                    k={`之卦${qi.zhi.name}`}
                    v={`${view.siXiang.zhi.type}(${SI_XIANG_BASE[view.siXiang.zhi.type] || ""}) · ${view.siXiang.zhi.yi} · 上${view.siXiang.zhi.up}${view.siXiang.zhi.sheng.up === "升" ? "↑" : "↓"}下${view.siXiang.zhi.lo}${view.siXiang.zhi.sheng.lo === "升" ? "↑" : "↓"} · ${view.siXiang.zhi.dePei ? "得配" : "失配"}为${view.siXiang.zhi.qingWei}:${view.siXiang.zhi.ci}`}
                  />
                ) : null}
                <Row k="细判口径" v={PI_KOUJING_LABEL[view.siXiang.koujing]} />
                <details style={{ marginTop: 6 }}>
                  <summary style={{ fontSize: 12.5, cursor: "pointer" }}>六十四式总表(上卦 × 下卦,由判式派生)</summary>
                  <div style={{ overflowX: "auto", marginTop: 6 }}>
                    <table aria-label="六十四式总表" style={{ borderCollapse: "collapse", fontSize: 11.5 }}>
                      <thead>
                        <tr>
                          <th scope="col" style={{ padding: "2px 6px" }}>上＼下</th>
                          {GUA8.map((g) => <th key={g} scope="col" style={{ padding: "2px 6px" }}>{g}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {GUA8.map((up) => (
                          <tr key={up}>
                            <th scope="row" style={{ padding: "2px 6px" }}>{up}</th>
                            {GUA8.map((lo) => {
                              const s = siXiangOf(up, lo, view.siXiang.koujing);
                              const cur = view.siXiang.ben
                                && view.siXiang.ben.up === up && view.siXiang.ben.lo === lo;
                              return (
                                <td
                                  key={lo}
                                  style={{
                                    padding: "2px 6px", border: "1px solid var(--xy-border)",
                                    background: cur ? "var(--xy-accent-soft)" : "transparent",
                                  }}
                                >
                                  {s ? s.type : "未取数"}
                                  <em className="not-italic text-xy-text-secondary">{s ? s.ci : ""}</em>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
                <div style={{ ...muted, marginTop: 6 }}>
                  <div>阖辟往来:阖吉、辟凶、往悔、來吝(四象配断之纲)。</div>
                  <div style={{ marginTop: 4 }}>{SI_XIANG_DEF_TEXT}</div>
                  <div style={{ marginTop: 4 }}>{HUI_LIN_TEXT}</div>
                  <div style={{ marginTop: 4 }}>{QU_BI_TEXT}</div>
                </div>
              </div>
            ) : null}

            {activeTab === "yingqi" ? (
              <div>
                <Row
                  k="数占"
                  v={view.shuZhan && view.shuZhan.sum != null
                    ? `正推链宫数相加 = ${view.shuZhan.sum}(问数以数应)`
                    : view.shuZhan && view.shuZhan.fuWei ? "伏位无链和,参旁推" : "未取数"}
                />
                <Row k="三分·旬" v={view.sanFen ? `用宫得 ${view.sanFen.gua} 卦 → ${view.sanFen.xun}旬(上/中/下旬)` : "未取数"} />
                <Row k="两分·半月(升降)" v={view.liangFen ? `用宫得 ${view.liangFen.gua} 卦 → ${view.liangFen.ban}月(${view.liangFen.yy})` : "未取数"} />
                <Row k="两分·阴阳(定支)" v={view.liangFenZhi ? `用宫得 ${view.liangFenZhi.gua} 卦 → 属${view.liangFenZhi.yy}支` : "未取数"} />
                {view.yingQi && view.yingQi.summary ? (
                  <div style={{ marginTop: 8 }}>
                    <Row k="应期推演" v={<strong>{view.yingQi.summary}</strong>} />
                    <ol style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12, lineHeight: 1.75 }}>
                      {(view.yingQi.steps || []).map((s, i) => (
                        <li key={i}><b style={{ fontWeight: 600 }}>{s.label}</b>:{s.text}</li>
                      ))}
                    </ol>
                    <div style={{ ...muted, marginTop: 4 }}>(系载例归纳:非书中另立之明文总则,仅供推寻参照)</div>
                  </div>
                ) : (
                  <Row k="应期推演" v="未取数(本局正推链未归纳出日/月)" />
                )}
                <div style={{ ...muted, marginTop: 8 }}>
                  三分法定上/中/下旬,两分法有二用:定前/后半月(升降)与定月建之支(阴阳);应期卦取用宫天盘卦(与股市幅度/涨跌分治)。
                </div>
              </div>
            ) : null}

            {activeTab === "gongyi" ? (
              <div>
                <div style={{ fontSize: 12, lineHeight: 1.85 }}>
                  {[9, 8, 7, 6, 4, 3, 2, 1].map((g) => (
                    <div
                      key={g}
                      style={{
                        padding: "3px 6px", borderRadius: 6,
                        background: g === g0 ? "var(--xy-accent-soft)" : "transparent",
                      }}
                    >
                      <b style={{ fontWeight: 600 }}>{`${g}宫`}</b> {GONG_ZHU[g]}
                      {g === g0 ? " ← 用宫" : ""}
                    </div>
                  ))}
                </div>
                <div style={{ ...muted, marginTop: 8 }}>
                  <div>{SHENG_JIANG_TEXT}</div>
                  <div style={{ marginTop: 4 }}>{ZHU_YAO_TEXT}</div>
                  <div style={{ marginTop: 4 }}>{ZHONG_GONG_NOTE}</div>
                </div>
              </div>
            ) : null}

            {activeTab === "stock" && view.stock ? (
              <div>
                <Row
                  k="幅度三分"
                  v={view.stock.benUpFuDu
                    ? `${view.stock.benUpFuDu.gua} 主爻位 ${view.stock.benUpFuDu.zhuYao} · 幅度${view.stock.benUpFuDu.fudu}`
                    : "未取数"}
                />
                <Row k="涨跌两分" v={view.stock.benUpZhangDie ? `上卦${qi.ben.up} → ${view.stock.benUpZhangDie}` : "未取数"} />
                <Row
                  k="K线定用宫"
                  v={klineHit
                    ? `${klineHit.key} → ${klineHit.gua}宫(${klineHit.gong})${klineHit.inferred ? "·推补" : ""}`
                    : kline.body === "doji" ? "十字星阴阳莫辨,须手动择用宫 → 未取数" : "未取数:K线形态未选"}
                />
                <Row
                  k="研判·开盘"
                  v={view.stock.openGua
                    ? `用宫天盘${view.stock.openGua} → ${view.stock.openZhangDie || "未取数"}(幅度${view.stock.openFuDu || "未取数"})`
                    : "未取数"}
                />
                <Row
                  k="研判·收盘"
                  v={view.stock.closeGua
                    ? `正推末卦${view.stock.closeGua} → ${view.stock.closeZhangDie || "未取数"}(幅度${view.stock.closeFuDu || "未取数"})`
                    : "未取数"}
                />
                <div style={{ ...muted, marginTop: 8 }}>{YAN_PAN_RULES.slice(0, 4).join(" ")}</div>
                <div style={{ ...muted, marginTop: 4 }}>{ZHANG_DIE_NOTE}{KLINE_YONG_GONG_TEXT}</div>
                <div style={{ ...muted, marginTop: 4, whiteSpace: "pre-wrap" }}>{STOCK_QI_GUA_TEXT}</div>
              </div>
            ) : null}

            {activeTab === "qigua" ? (
              <div>
                {(qi.steps || []).map((s, i) => (
                  <Row key={`${s.label}-${i}`} k={s.label} v={`${s.detail} → ${String(s.value)}`} />
                ))}
                {!(qi.steps || []).length ? (
                  <Row k="起卦" v={`手动:${qi.ben.name} 动 ${(qi.dongYaos || []).join("、") || "无"}`} />
                ) : null}
                {qi.mode === "number" ? (
                  <div style={{ ...muted, marginTop: 8 }}>
                    <div>
                      天地数:{TIAN_DI_SHU_GAN.map((gan, i) => `${gan}${i + 1}${TIAN_DI_SHU_GUA[i]}`).join(" ")}
                      (十为模,奇阳偶阴;乾坤二卦重出)
                    </div>
                    <div>先天数:{XIAN_TIAN_GUA.map((g, i) => `${i + 1}${g}`).join(" ")} (八为模)</div>
                    <div style={{ marginTop: 4 }}>{QI_GUA_TIANDI_TEXT}</div>
                  </div>
                ) : null}
                <div style={{ ...muted, marginTop: 8 }}>
                  {`起卦法:${QIGUA_FA_OPTIONS.find((o) => o.value === qi.mode)?.label || qi.mode}`}
                  {qi.mode === "dayan" || qi.mode === "yaoqian" ? ` · 六爻数 ${(qi.counts || []).join("、")}` : ""}
                  {qi.qiguaShu ? ` · 配数:${qi.qiguaShu === "xiantian" ? "先天数" : "天地数"}` : ""}
                </div>
              </div>
            ) : null}
      </InspectorSection> : <p data-inspector-status>起卦后显示推演判读。</p>}
    </WorkbenchInfoTabs>
    <details className="mt-3">
        <summary style={{ fontSize: 12.5, cursor: "pointer" }}>小成图理法(古籍原文)</summary>
        <div style={{ ...muted, marginTop: 6 }}>{SI_XIANG_DEF_TEXT}</div>
    </details>
  </aside>;

  return (
    <div className="flex min-h-0 flex-col gap-2 lg:h-full">
      <TechniqueQuickFunctions kind="xiaochengtu" label="小成图" save hasResult={Boolean(view && qi)}
        actions={[{ label: "起卦", desktopOnly: true, onClick: doQiGua }]} />
      <ResponsiveWorkbench desktopColumns="standard" desktopFill title="小成图" className="min-h-0 flex-1"
        workspaceLabel="小成图工作台" settings={settings} details={details}
        desktopContent={<>{settings}{stage}{details}</>}
        stage={<div className="min-w-0">
          <ShadcnButton type="button" className="mb-2 w-full" onClick={doQiGua}>起卦</ShadcnButton>
          {error ? <p role="alert" className="mb-2 text-xs text-xy-danger">{error}</p> : null}
          {stage}
        </div>} />
    </div>
  );
}

export default XiaoChengTuPanel;
