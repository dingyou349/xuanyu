import { useState, type ReactNode } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { fetchFailed } from "../degradeCopy";
import { drawOrientation } from "./tarotCardFields";
import {
  fetchTarotOpeningOfKey,
  type TarotOpeningResult,
  type TarotOpeningSourceError,
} from "../../platform/tarot/nativeFineGrained";
import {
  Empty,
  errorText,
  field,
  fieldText,
  nameForDeck,
  nativeDeck,
  Panel,
} from "./starqueInsightPrimitives";
import type {
  TarotCardHolder,
  TarotDraw,
  TarotGrandTableauAnchor,
  TarotLenormandData,
  TarotOpeningData,
  TarotPairsData,
  TarotReadingRecord,
} from "./tarotTypes";

export function StarqueSpecialDraws({ reading }: { reading: TarotReadingRecord | null | undefined }) {
  if (!reading) return null;
  const rows: ReactNode[] = [];
  const deck = nativeDeck(reading.deckId);
  const pushCard = (label: string, holder: TarotCardHolder | null | undefined) => {
    if (!holder?.card) return;
    rows.push(
      <div key={label} className="starque-special-row">
        <span>{label}</span>
        <b>{nameForDeck(holder.card, deck)}</b>（{drawOrientation(holder)}）
      </div>,
    );
  };
  pushCard("指示牌", reading.significator);
  pushCard("切牌(心态)", reading.cutCard);
  pushCard("牌底牌(基调)", reading.bottomCard);

  const first = reading.firstReversal;
  if (first) {
    rows.push(
      <div key="first-reversal" className="starque-special-row">
        <span>首逆</span>
        {first.error ? (
          <span>{fieldText(first.error)}</span>
        ) : (
          <span>
            翻至第 <b>{fieldText(first.count)}</b> 张现逆位 → <b>{fieldText(first.level)}</b>；
            {fieldText(first.note)}
          </span>
        )}
      </div>,
    );
  }

  const overlays = (Array.isArray(reading.draws) ? reading.draws : []).filter(
    (draw: TarotDraw) => Boolean(draw?.overlay?.card),
  );
  overlays.forEach((draw, index) => {
    if (!draw.overlay?.card) return;
    rows.push(
      <div key={`overlay-${index}`} className="starque-special-row">
        <span>覆盖牌 · {fieldText(draw.position?.label || `牌位${index + 1}`)}</span>
        <b>{nameForDeck(draw.overlay.card, deck)}</b>（{drawOrientation(draw.overlay)}）
      </div>,
    );
  });

  if (!rows.length) return null;
  return <Panel title="特殊牌位">{rows}</Panel>;
}

export function StarqueLenormand({ value }: { value: TarotLenormandData | null | undefined }) {
  if (!value) return <Empty message="当前牌阵暂未生成雷诺曼 / Kipper 专属组合解读。" />;
  if (value.kind === "pair") {
    return (
      <Panel title="成句（名词 × 修饰）">
        <p>{field(value.pair)}</p>
      </Panel>
    );
  }
  if (value.kind === "box9") {
    return (
      <Panel title="9 宫盒">
        <p>焦点：{field(value.box9?.center?.name_cn)}</p>
        <p>
          环绕：
          {(value.box9?.around || [])
            .map((x) => x?.name_cn)
            .filter(Boolean)
            .join("、") || "—"}
        </p>
      </Panel>
    );
  }
  if (value.kind === "gt") {
    const gt = value.gt || {};
    const loc = (pos: TarotGrandTableauAnchor | null | undefined) =>
      pos ? `行${Number(pos.row) + 1} 列${Number(pos.col) + 1}` : "未在阵中";
    const lineLabels: Record<string, string> = {
      past: "过去",
      future: "未来",
      above: "显意",
      below: "潜意",
    };
    return (
      <div className="starque-insight-stack">
        <Panel title="Grand Tableau · 指示牌定位">
          <p>
            男（{gt.manName || "本人"}）：{loc(gt.man)}；女（{gt.womanName || "本人"}）：{loc(gt.woman)}
          </p>
        </Panel>
        {gt.manLines && (
          <Panel title="男 · 贯穿线">
            {(["past", "future", "above", "below"] as const).map((key) => (
              <p key={key}>
                {lineLabels[key]}：{(gt.manLines?.[key] || []).join("、") || "—"}
              </p>
            ))}
          </Panel>
        )}
        <Panel title="跳马 / 四角">
          <p>跳马：{(gt.manKnight || []).join("、") || "—"}</p>
          <p>四角：{(gt.corners || []).join("、") || "—"}</p>
        </Panel>
        {Array.isArray(gt.houses) && (
          <Panel title="宫位叠读">
            {gt.houses.slice(0, 12).map((house, index) => (
              <p key={index}>
                {house.pos}. {house.read}
              </p>
            ))}
          </Panel>
        )}
      </div>
    );
  }
  return <Empty message="暂无可展示的牌阵判读。" />;
}

export function StarquePairs({ pairs }: { pairs: TarotPairsData | null | undefined }) {
  if (!pairs) return <Empty message="当前牌阵暂未产生对读关系。" />;
  const majors = pairs.majors || [];
  const adjacent = pairs.adjacent || [];
  const couples = pairs.couples || [];
  return (
    <div className="starque-insight-stack">
      {majors.length > 0 && (
        <Panel title="大牌对流">
          {majors.map((item, index) => (
            <p key={index}>
              <b>{item.name}</b>：{item.text}
              {item.decNote && ` — ${item.decNote}`}
            </p>
          ))}
        </Panel>
      )}
      {adjacent.length > 0 && (
        <Panel title="相邻对读">
          {adjacent.map((item, index) => (
            <p key={index}>
              <b>
                {item.a} × {item.b}
              </b>
              ：{[item.relation, item.couple, item.gaze].filter(Boolean).join("；")}
            </p>
          ))}
        </Panel>
      )}
      {couples.length > 0 && (
        <Panel title="配偶对">
          {couples.map((item, index) => (
            <p key={index}>
              {item.a} 与 {item.b}：{item.text}
            </p>
          ))}
        </Panel>
      )}
      {!majors.length && !adjacent.length && !couples.length && (
        <Empty message="本阵未形成需要特别标出的对读关系。" />
      )}
    </div>
  );
}

type OpeningValue = TarotOpeningData | TarotOpeningResult | TarotOpeningSourceError | null | undefined;

function OpeningOperations({ value, deckId }: { value: OpeningValue; deckId?: string }) {
  if (!value) return <Empty message="当前暂不可行开钥推演：仅限金色黎明 / 透特牌系且选定有效指示牌时可用。" />;
  if ("error" in value && value.error) return <p role="status">{value.error}</p>;
  const data = value as TarotOpeningData;
  const deck = nativeDeck(deckId);
  return (
    <>
      {(data.operations || []).map((operation, index) => (
        <Panel key={index} title={`操作${operation.op} · ${operation.name} · ${operation.pileLabel}`}>
          <p>堆牌 {operation.pileSize} 张</p>
          <p>
            计数链：
            {(operation.chain || [])
              .map((link) => nameForDeck(link.card, deck))
              .filter(Boolean)
              .join(" → ") || "—"}
          </p>
          <p>
            首尾配对：
            {(operation.pairs || [])
              .slice(0, 5)
              .map((pair) => {
                const first = nameForDeck(pair.a, deck);
                const strength = pair.strength ? `·${String(pair.strength)}` : "";
                return first
                  ? `${first}${pair.b ? `／${nameForDeck(pair.b, deck)}` : "(中心)"}${strength}`
                  : "";
              })
              .filter(Boolean)
              .join("　") || "—"}
          </p>
        </Panel>
      ))}
      {data.op5?.summary && (
        <Panel title="收束 Op5">
          <p>{data.op5.summary}</p>
        </Panel>
      )}
    </>
  );
}

export interface StarqueOpeningNativeContext {
  deckId: string;
  seed: string;
  sigId: number | null;
  table: "standard" | "sephira";
  includeBlank: boolean;
}

type OpeningProbeState =
  | { status: "idle" | "pending" }
  | { status: "ok"; value: TarotOpeningResult | TarotOpeningSourceError }
  | { status: "error"; error: string };

/** 开钥页签：主链 reading.ook 原样展示；可选按标准表/生命树表独立重算（tarot/opening-of-key）。 */
export function StarqueOpening({
  value,
  nativeContext,
  deckId,
}: {
  value: OpeningValue;
  nativeContext?: StarqueOpeningNativeContext;
  deckId?: string;
}) {
  const [table, setTable] = useState<"standard" | "sephira">(nativeContext?.table || "standard");
  const [probe, setProbe] = useState<OpeningProbeState>({ status: "idle" });
  const sameAsMain = !nativeContext || table === nativeContext.table;
  const run = async () => {
    if (!nativeContext || table === nativeContext.table) return;
    setProbe({ status: "pending" });
    try {
      const result = await fetchTarotOpeningOfKey({
        deckId: nativeContext.deckId,
        seed: nativeContext.seed,
        sigId: nativeContext.sigId,
        table,
        includeBlank: nativeContext.includeBlank,
      });
      setProbe({ status: "ok", value: result });
    } catch (error) {
      setProbe({ status: "error", error: errorText(error) });
    }
  };
  return (
    <div className="starque-insight-stack">
      <OpeningOperations value={value} deckId={deckId || nativeContext?.deckId} />
      {nativeContext ? (
        <Panel title="换表重算">
          <p>上方结果沿用牌阵主配置；此处可切换标准计数表或生命树计数表单独试算对照。</p>
          <label className="setting-field">
            开钥计数表（重算）
            <ShadcnNativeSelect
              unstyled
              aria-label="开钥计数表（重算）"
              value={table}
              onChange={(event) => setTable(event.target.value === "sephira" ? "sephira" : "standard")}
            >
              <option value="standard">标准计数表</option>
              <option value="sephira">生命树计数表</option>
            </ShadcnNativeSelect>
          </label>
          <ShadcnButton
            unstyled
            type="button"
            className="pd-btn"
            disabled={probe.status === "pending" || sameAsMain}
            onClick={() => void run()}
          >
            {probe.status === "pending" ? "推算中…" : "按所选计数表重算"}
          </ShadcnButton>
          {sameAsMain ? (
            <p className="starque-insight-note">
              当前与上方所用计数表一致；切换另一计数表后可重新试算。
            </p>
          ) : null}
          {probe.status === "error" ? <p role="alert">{fetchFailed(probe.error)}</p> : null}
          {probe.status === "ok" ? (
            <div role="region" aria-label="重算开钥结果">
              <OpeningOperations value={probe.value} deckId={deckId || nativeContext?.deckId} />
            </div>
          ) : null}
        </Panel>
      ) : null}
    </div>
  );
}
