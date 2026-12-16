import { useState } from "react";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { fetchFailed, notFetched } from "../degradeCopy";
import { nativeCardName } from "./tarotCardFields";
import {
  fetchTarotTiming,
  fetchTarotVerdict,
  type TarotVerdictBundle,
} from "../../platform/tarot/nativeFineGrained";
import {
  coreCardLabel,
  Empty,
  errorText,
  fieldText,
  Missing,
  Panel,
} from "./starqueInsightPrimitives";
import type {
  TarotBirthCardSlot,
  TarotBirthCardsData,
  TarotComboHint,
  TarotDraw,
  TarotQuintResult,
  TarotTimingData,
  TarotVerdictData,
} from "./tarotTypes";

export const YESNO_MODE_LABEL: Record<string, string> = {
  majority: "多数",
  orientation: "朝向",
  single: "首牌",
  numeric: "数字阈值",
  polarity: "极性",
  weighted_center: "中位加权",
  anchor: "答案锚位",
  single3: "单张三态",
};

export interface StarqueVerdictStructuredInput {
  verdict?: TarotVerdictData | null;
  quint?: TarotQuintResult | null;
  timing?: TarotTimingData | null;
  comboHints?: TarotComboHint[] | null;
}

/** 原生 structured verdict/quint/timing/comboHints，绝不前端代算。 */
export function StarqueVerdict({
  structured,
}: {
  structured: StarqueVerdictStructuredInput | null | undefined;
}) {
  const verdict = structured?.verdict;
  if (!verdict) {
    return <Empty message="当前牌组暂不提供定局判断。" />;
  }
  const quint = structured?.quint || verdict.quint;
  const timing = structured?.timing;
  const hints = Array.isArray(structured?.comboHints) ? structured.comboHints : [];
  const theo = verdict.theosophical;
  const theoLabels: Record<string, string> = {
    total: "底层",
    outer: "外显",
    left: "左/承受",
    right: "右/主动",
  };
  const theoSlot = (key: string) => {
    const slot = theo?.[key];
    if (!slot) return null;
    return (
      <>
        {" "}
        {theoLabels[key]}：{slot.card ? nativeCardName(slot.card) : fieldText(slot.number)}
      </>
    );
  };
  const modeKey = typeof verdict.mode === "string" ? verdict.mode : "";

  return (
    <div className="starque-insight-stack">
      <Panel title="定局判断">
        <p>
          Yes/No：<b>{fieldText(verdict.label)}</b>
          （{fieldText(YESNO_MODE_LABEL[modeKey] || verdict.mode)}，分值 {fieldText(verdict.score)}）
        </p>
        {verdict.note ? <p>注：{fieldText(verdict.note)}</p> : null}
        <p>
          精华牌：
          {quint?.card ? (
            `${nativeCardName(quint.card)}（${verdict.quintMode === "fool22" ? "愚人廿二口径" : "通行口径"}）`
          ) : (
            <Missing />
          )}
        </p>
        {theo ? (
          <p>
            数值加法：
            {["total", "outer", "left", "right"].map((key) => {
              const node = theoSlot(key);
              return node ? (
                <span key={key}>
                  {node}
                  {key === "right" ? "" : " · "}
                </span>
              ) : null;
            })}
          </p>
        ) : null}
      </Panel>
      <Panel title="应期计时">
        {!timing ? (
          <p>
            <Missing />
          </p>
        ) : (
          <>
            <p>计时法：{fieldText(timing.label || timing.method)}</p>
            {Array.isArray(timing.lines) && timing.lines.length ? (
              timing.lines.map((line, i) => <p key={i}>{fieldText(line)}</p>)
            ) : (
              <p>—</p>
            )}
          </>
        )}
      </Panel>
      <Panel title="组合征象">
        {hints.length ? (
          hints.map((hint, i) => (
            <div key={i}>
              <p>
                征象：{fieldText(hint.theme)}（{(hint.matched || []).map(fieldText).join("、") || "—"}）——
                {fieldText(hint.hint)}
              </p>
              {hint.guard ? <p className="starque-insight-note">{fieldText(hint.guard)}</p> : null}
            </div>
          ))
        ) : (
          <p>—</p>
        )}
      </Panel>
    </div>
  );
}

type VerdictProbeState =
  | { status: "idle" | "pending" }
  | { status: "error"; error: string }
  | { status: "ok"; data: TarotVerdictBundle };

/**
 * tarot/verdict 全量判定：对 full-report 的同一组真实 draws 调用 Rust 八法引擎。
 * 主链 full-report 只返回当前所选一种 verdictMode，这里额外给出全部八法与四口径精华牌；
 * 不重新洗牌、不重复 full-report 请求。
 */
export function StarqueVerdictProbe({
  draws,
  settings,
}: {
  draws: TarotDraw[];
  settings: Record<string, unknown> | null | undefined;
}) {
  const [state, setState] = useState<VerdictProbeState>({ status: "idle" });
  const selectedMode = typeof settings?.verdictMode === "string" ? settings.verdictMode : "majority";
  const run = async () => {
    if (!Array.isArray(draws) || draws.length === 0) {
      setState({ status: "error", error: "当前尚未抽牌，暂无法进行定局判断" });
      return;
    }
    setState({ status: "pending" });
    try {
      const data = await fetchTarotVerdict(
        draws.map((draw) => ({
          cardId: Number(draw?.cardId),
          isReversed: draw?.isReversed === true,
          position: draw?.position ?? undefined,
        })),
      );
      setState({ status: "ok", data });
    } catch (error) {
      setState({ status: "error", error: errorText(error) });
    }
  };
  const data = state.status === "ok" ? state.data : null;
  const theoLabels: Record<string, string> = {
    total: "底层",
    outer: "外显",
    left: "左/承受",
    right: "右/主动",
  };
  return (
    <div className="starque-insight-stack" role="region" aria-label="八法全判定">
      <Panel title="八种定局法对照">
        <p>
          用同一牌阵比较八种定局法与四种精华牌口径。当前采用「{YESNO_MODE_LABEL[selectedMode] || selectedMode}」。
        </p>
        <ShadcnButton
          variant="outline"
          size="sm"
          type="button"
          disabled={state.status === "pending"}
          onClick={() => void run()}
        >
          {state.status === "pending" ? "推算中…" : "运行八法全判定"}
        </ShadcnButton>
        {state.status === "error" ? <p role="alert">{fetchFailed(state.error)}</p> : null}
        {data ? (
          <>
            <SharedTable
              density="compact"
              containerProps={{ role: "region", tabIndex: 0, "aria-label": "数据表，可横向滚动" }}
              className="starque-verdict-modes-table"
            >
              <thead>
                <tr>
                  <th>判定法</th>
                  <th>结果</th>
                  <th>分值</th>
                  <th>注</th>
                </tr>
              </thead>
              <tbody>
                {data.yesNo.map((row) => (
                  <tr key={row.mode} className={row.mode === selectedMode ? "is-selected" : ""}>
                    <td>{YESNO_MODE_LABEL[row.mode] || row.mode}</td>
                    <td>{fieldText(row.result.verdict)}</td>
                    <td>{fieldText(row.result.score)}</td>
                    <td>{fieldText(row.result.note)}</td>
                  </tr>
                ))}
              </tbody>
            </SharedTable>
            <p>
              精华牌四口径：
              {data.quint
                .map(
                  (row) =>
                    `${row.mode === "fool22" ? "愚人廿二" : "通行"}·${row.includeCourts ? "含宫廷" : "不含宫廷"}：${row.cardId === null ? "暂无数据" : coreCardLabel(row.cardId)}`,
                )
                .join("；")}
            </p>
            {data.theosophical ? (
              <p>
                数值加法：
                {(["total", "outer", "left", "right"] as const)
                  .map((key) => {
                    const slot = data.theosophical?.[key];
                    return `${theoLabels[key]}：${slot ? coreCardLabel(slot.cardId) : "暂无数据"}`;
                  })
                  .join(" · ")}
              </p>
            ) : null}
          </>
        ) : null}
      </Panel>
    </div>
  );
}

const TIMING_METHOD_OPTIONS = [
  { id: "suit_unit", label: "花色单位" },
  { id: "major_number", label: "大牌数字" },
  { id: "major_zodiac", label: "大牌星座" },
  { id: "decan_full", label: "旬星全谱" },
  { id: "ace_hunt", label: "翻至王牌" },
] as const;

type TimingProbeRow = { method: string; label: string; lines?: string[]; error?: string };
type TimingProbeState =
  | { status: "idle" | "pending" }
  | { status: "done"; rows: TimingProbeRow[] };

/**
 * tarot/timing 五法对照：以当前 full-report 的同一 seed/deck/spread 独立请求五种计时法。
 * full-report 只返回当前所选一法；本面板不改动主链结果，仅为附加对照。
 */
export function StarqueTimingProbe({
  seed,
  deckId,
  spreadType,
  settings,
}: {
  seed: string;
  deckId: string;
  spreadType: string;
  settings: Record<string, unknown> | null | undefined;
}) {
  const [state, setState] = useState<TimingProbeState>({ status: "idle" });
  const unit = typeof settings?.timingUnit === "string" ? settings.timingUnit : "周";
  const run = async () => {
    setState({ status: "pending" });
    const rows = await Promise.all(
      TIMING_METHOD_OPTIONS.map(async (method) => {
        try {
          const result = await fetchTarotTiming({
            seed,
            deckId,
            spreadType,
            settings: { ...(settings || {}), timingMethod: method.id, timingUnit: unit },
          });
          return { method: method.id, label: method.label, lines: result.lines };
        } catch (error) {
          return { method: method.id, label: method.label, error: errorText(error) };
        }
      }),
    );
    setState({ status: "done", rows });
  };
  return (
    <div className="starque-insight-stack" role="region" aria-label="五法计时">
      <Panel title="五种计时法对照">
        <p>沿用本次抽牌种子，比较不同计时法的结果。数字计时以「{fieldText(unit)}」为单位。</p>
        <ShadcnButton
          variant="outline"
          size="sm"
          type="button"
          disabled={state.status === "pending"}
          onClick={() => void run()}
        >
          {state.status === "pending" ? "推算中…" : "运行五法计时"}
        </ShadcnButton>
        {state.status === "done"
          ? state.rows.map((row) => (
              <div key={row.method}>
                <p>
                  <b>{row.label}</b>
                </p>
                {row.error ? (
                  <p role="alert">{fetchFailed(row.error)}</p>
                ) : (
                  (row.lines || []).map((line, index) => <p key={index}>{fieldText(line)}</p>)
                )}
              </div>
            ))
          : null}
      </Panel>
    </div>
  );
}

/** 原生生命牌/灵魂牌/流年牌（structural slot；无对应大牌时原版回落到数字）。 */
export function StarqueBirthCards({ value }: { value: TarotBirthCardsData | null | undefined }) {
  if (!value) {
    return <Empty message={notFetched("填写出生年月日后可推算生命牌；该牌组无对应大牌时保持缺省")} />;
  }
  const slot = (label: string, item: TarotBirthCardSlot | null | undefined) =>
    item ? (
      <p key={label}>
        {label}：{item.card ? nativeCardName(item.card) : fieldText(item.number)}（数 {fieldText(item.number)}）
      </p>
    ) : null;
  return (
    <div className="starque-insight-stack">
      <Panel title="生命牌与灵魂牌">
        {slot("人格", value.personality)}
        {slot("灵魂", value.soul)}
        {value.year ? slot(`${fieldText(value.year.year)} 流年`, value.year) : null}
      </Panel>
    </div>
  );
}
