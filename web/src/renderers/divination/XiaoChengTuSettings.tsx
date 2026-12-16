import type { CSSProperties, ReactNode } from "react";
import { FieldRow } from "@/components/shared/FieldLayout";
import { SidebarSection } from "@/components/shared";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { TimePlaceControls, type TimePlaceValue } from "../../components/time/TimePlaceControls";
import {
  DI_PAN,
  GONG_INFO,
  GONG_LIST,
  GUA8,
  PI_KOUJING_LABEL,
  QIGUA_FA_OPTIONS,
  STOCK_QI_GUA_TEXT,
  type KlineForm,
  type Koujing,
  type QiguaFa,
  type XiaoChengTuInput,
  type klineYongGong,
  type suggestGong,
} from "../../platform/xiaochengtu/adapter";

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

const muted: CSSProperties = { color: "var(--xy-text-secondary)", fontSize: 12, lineHeight: 1.6 };

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <FieldRow label={label} hint={hint} wrapControl density="compact">{children}</FieldRow>;
}

export interface XiaoChengTuSettingsProps {
  hasMoment: boolean;
  moment: TimePlaceValue;
  fa: QiguaFa;
  input: XiaoChengTuInput;
  yongGong: number;
  koujing: Koujing;
  askEvent: string;
  kline: KlineForm;
  klineHit: ReturnType<typeof klineYongGong>;
  suggest: ReturnType<typeof suggestGong>;
  hasQi: boolean;
  error: string;
  onChangeTimePlace: (next: TimePlaceValue) => void;
  onFaChange: (next: QiguaFa) => void;
  onPatchInput: (patch: Partial<XiaoChengTuInput>) => void;
  onYongGongChange: (next: number) => void;
  onKoujingChange: (next: Koujing) => void;
  onAskEventChange: (next: string) => void;
  onKlineChange: (updater: (prev: KlineForm) => KlineForm) => void;
  onDoQiGua: () => void;
}

export function XiaoChengTuSettings({
  hasMoment,
  moment,
  fa,
  input,
  yongGong,
  koujing,
  askEvent,
  kline,
  klineHit,
  suggest,
  hasQi,
  error,
  onChangeTimePlace,
  onFaChange,
  onPatchInput,
  onYongGongChange,
  onKoujingChange,
  onAskEventChange,
  onKlineChange,
  onDoQiGua,
}: XiaoChengTuSettingsProps) {
  const isStockFa = fa === "stock";
  return (
    <aside data-workbench-settings="" className="xy-workbench-side min-w-0 rounded-xl border border-xy-border p-2" aria-label="小成图设置">
      <h3 className="mb-2 text-sm font-semibold">小成图设置</h3>
      {hasMoment && (
        <SidebarSection title="占问时刻 · 地点" collapsible={false}>
          <TimePlaceControls
            label="小成图"
            value={moment}
            onChange={onChangeTimePlace}
            onApply={onChangeTimePlace}
            referenceView
            heading={null}
          />
        </SidebarSection>
      )}
      <SidebarSection title="起卦参数" storageKey="xct.controls">
        <section aria-label="起卦参数" className="xy-workbench-settings-stack">
          <Field label="起卦法">
            <ShadcnNativeSelect aria-label="起卦法" value={fa} onChange={(e) => onFaChange(e.target.value as QiguaFa)}>
              {QIGUA_FA_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </ShadcnNativeSelect>
          </Field>

          {fa === "manual" ? (
            <Field label="本卦(上/下卦)">
              <span className="grid grid-cols-2 gap-1.5 [&>*]:w-full">
                <ShadcnNativeSelect aria-label="上卦" value={input.up} onChange={(e) => onPatchInput({ up: e.target.value })}>
                  {GUA8.map((g) => <option key={g} value={g}>{g}</option>)}
                </ShadcnNativeSelect>
                <ShadcnNativeSelect aria-label="下卦" value={input.lo} onChange={(e) => onPatchInput({ lo: e.target.value })}>
                  {GUA8.map((g) => <option key={g} value={g}>{g}</option>)}
                </ShadcnNativeSelect>
              </span>
            </Field>
          ) : null}

          {fa === "dayan" || fa === "yaoqian" ? (
            <>
              <Field label="起卦种子" hint="一经起出即冻结,可复现;空=当下时刻作种">
                <ShadcnInput
                  aria-label="起卦种子"
                  inputMode="numeric"
                  placeholder="整数种子(空=当下时刻)"
                  value={input.seed}
                  onChange={(e) => onPatchInput({ seed: e.target.value })}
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
                      key={name}
                      aria-label={`手录 ${name}`}
                      value={input.counts[i] == null ? "" : String(input.counts[i])}
                      onChange={(e) => {
                        const next = input.counts.slice();
                        next[i] = e.target.value === "" ? null : Number(e.target.value);
                        onPatchInput({ counts: next });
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
                    aria-label="上数"
                    type="number"
                    min={1}
                    placeholder="上数"
                    value={input.upNum == null ? "" : input.upNum}
                    onChange={(e) => onPatchInput({ upNum: e.target.value === "" ? null : Number(e.target.value) })}
                  />
                  <ShadcnInput
                    aria-label="下数"
                    type="number"
                    min={1}
                    placeholder="下数"
                    value={input.loNum == null ? "" : input.loNum}
                    onChange={(e) => onPatchInput({ loNum: e.target.value === "" ? null : Number(e.target.value) })}
                  />
                </span>
              </Field>
              <Field label="配数流派">
                <ShadcnNativeSelect
                  aria-label="配数流派"
                  value={input.qiguaShu}
                  onChange={(e) => onPatchInput({ qiguaShu: e.target.value as XiaoChengTuInput["qiguaShu"] })}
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
                    aria-label="开盘价"
                    placeholder="开盘价"
                    value={input.open}
                    onChange={(e) => onPatchInput({ open: e.target.value })}
                  />
                  <ShadcnInput
                    aria-label="收盘价"
                    placeholder="收盘价"
                    value={input.close}
                    onChange={(e) => onPatchInput({ close: e.target.value })}
                  />
                </span>
              </Field>
              <Field label="K线形态" hint="按 K 线阴阳与上下影线定用宫(古法八分支);十字星阴阳莫辨须手动">
                <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {KLINE_BODY_OPTIONS.map((o) => (
                    <ShadcnButton
                      variant="outline"
                      size="field"
                      key={o.value || "none"}
                      type="button"
                      aria-pressed={kline.body === o.value}
                      onClick={() => onKlineChange((prev) => ({ ...prev, body: o.value }))}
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
                        <ShadcnButton
                          variant="outline"
                          size="field"
                          key={o.key}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onKlineChange((prev) => ({ ...prev, upper: o.upper, lower: o.lower }))}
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
                    : kline.body === "doji" ? "十字星阴阳莫辨,须手动择用宫(暂无数据)" : "暂无数据：K线形态未选"}
                </span>
                {klineHit ? (
                  <ShadcnButton variant="outline" size="field" type="button" className="mt-1" onClick={() => onYongGongChange(klineHit.gong)}>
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
                    <ShadcnButton
                      variant="outline"
                      size="field"
                      key={name}
                      type="button"
                      aria-label={`动爻 ${name}`}
                      aria-pressed={active}
                      onClick={() => onPatchInput({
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
            <ShadcnNativeSelect aria-label="用宫" value={yongGong} onChange={(e) => onYongGongChange(Number(e.target.value))}>
              {GONG_LIST.map((g) => (
                <option key={g} value={g}>
                  {`${g} ${DI_PAN[g]}宫${GONG_INFO[g] ? ` · ${GONG_INFO[g].zhu}` : ""}`}
                </option>
              ))}
            </ShadcnNativeSelect>
          </Field>

          <Field label="闢卦细判" hint={PI_KOUJING_LABEL[koujing]}>
            <span style={{ display: "flex", gap: 6 }}>
              <ShadcnButton variant="outline" size="field" type="button" aria-pressed={koujing === "zheng"} onClick={() => onKoujingChange("zheng")}>正传</ShadcnButton>
              <ShadcnButton variant="outline" size="field" type="button" aria-pressed={koujing === "yiwen"} onClick={() => onKoujingChange("yiwen")}>异文</ShadcnButton>
            </span>
          </Field>

          <Field label="问事" hint="仅入判读与荐宫提示,不改卦象">
            <ShadcnInput
              aria-label="问事"
              placeholder="所占何事"
              value={askEvent}
              onChange={(e) => onAskEventChange(e.target.value)}
            />
          </Field>

          {suggest && suggest.gong !== yongGong ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginBottom: 8 }}>
              <span className="text-xy-text-secondary">{`荐宫：${suggest.gong} ${suggest.gua}宫(宫主${suggest.zhu})`}</span>
              <ShadcnButton variant="outline" size="field" type="button" onClick={() => onYongGongChange(suggest.gong)}>用此宫</ShadcnButton>
            </div>
          ) : null}

          <ShadcnButton type="button" className="w-full" onClick={onDoQiGua}>
            起卦
          </ShadcnButton>
          {error ? <p role="alert" className="text-xs text-xy-danger">{error}</p> : null}
          {isStockFa && !hasQi ? <div style={muted}>{STOCK_QI_GUA_TEXT}</div> : null}
        </section>
      </SidebarSection>
    </aside>
  );
}
