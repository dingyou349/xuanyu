import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { useState, type ReactNode } from "react";
import { fetchFailed } from "../degradeCopy";
import { READING_ONLY_TEXT, sourceDeck } from "./starqueNativeContract";
import {
  drawOrientation,
  nativeCardAstro,
  nativeCardKeywords,
  nativeCardManualMeaning,
  nativeCardName,
} from "./tarotCardFields";
import {
  fetchTarotCardMeaning,
  fetchTarotOpeningOfKey,
  fetchTarotTiming,
  fetchTarotVerdict,
  type TarotVerdictBundle,
} from "../../platform/tarot/nativeFineGrained";
import { getCard } from "./decks/core78.js";
import { displayNameCn } from "./engine/cardSchema.js";

/** Display original Rust/source reading fields; never recalculate divination in React. */
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} starque-insight gap-1.5`}><SectionHeader title={title} titleAs="h5" />{children}</SharedCard>;
}
function Empty({ message }: { message: string }) {
  return <p className="starque-insight-empty">{message}</p>;
}
function Missing() {
  return <span className="starque-field-missing">未取数</span>;
}
/** Missing / explicitly-null native fields are always shown as 未取数. */
function field(value: unknown): ReactNode {
  if (value === undefined || value === null) return <Missing />;
  if (value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}
function fieldText(value: unknown): string {
  if (value === undefined || value === null) return "未取数";
  if (value === "") return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function errorText(value: unknown): string {
  return value instanceof Error ? value.message : String(value);
}

/** CORE78 id → 原版牌名（仅用于 Rust 返回的 cardId 展示，不参与判定）。 */
function coreCardLabel(cardId: unknown): string {
  if (typeof cardId !== "number" || !Number.isInteger(cardId)) return "未取数";
  const card = getCard(cardId);
  const name = card?.name_cn || card?.name_en || card?.sid;
  return name ? `${name}（#${cardId}）` : `#${cardId}`;
}

export function StarqueReadingOnlyNotice({ what = "综合", deckTitle }: {
  what?: string; deckTitle?: string;
}) {
  return (
    <p className="starque-reading-only" role="status">
      <b>{READING_ONLY_TEXT}</b>{deckTitle ? `（${deckTitle}）` : ""}；
      {what}、定局、精华牌与计时字段均不在前端代算。
    </p>
  );
}

function elementInteractionText(value: any): ReactNode {
  if (value === undefined || value === null) return <Missing />;
  const cn: Record<string, string> = { fire: "火", water: "水", air: "风", earth: "土" };
  const parts: string[] = [];
  const improve = Array.isArray(value.improve) ? value.improve : [];
  const worsen = Array.isArray(value.worsen) ? value.worsen : [];
  const missing = Array.isArray(value.missing) ? value.missing : [];
  if (improve.length) parts.push(`同类同现 ${improve.join("/")}=气机相生`);
  if (worsen.length) parts.push(`异类同现 ${worsen.join("/")}=相制费力`);
  if (missing.length && missing.length < 4) {
    parts.push(`缺${missing.map((item: string) => cn[item] || item).join("、")}=缺该性质`);
  }
  return parts.length ? parts.join("；") : "—";
}

export function StarqueSynthesis({ summary, readingOnly = false, deckTitle }: {
  summary: any; readingOnly?: boolean; deckTitle?: string;
}) {
  if (!summary) {
    return <div className="starque-insight-stack">
      {readingOnly
        ? <StarqueReadingOnlyNotice what="综合" deckTitle={deckTitle} />
        : <Empty message="此牌组的 Rust 原生计算未返回综合分析，不生成替代推演。" />}
    </div>;
  }

  const suits = summary.suitCount;
  const elems = summary.elemCount;
  const total = typeof summary.total === "number" ? summary.total : null;
  const majors = typeof summary.majors === "number" ? summary.majors : null;
  const pct = total !== null && total > 0 && majors !== null
    ? Math.round(100 * majors / total) : null;
  const repKeys = summary.repeats && typeof summary.repeats === "object"
    ? Object.keys(summary.repeats) : null;
  const mode = summary.modeCount;
  const planetGroups = summary.planetGroups;
  const signGroups = summary.signGroups;
  const oddEven = summary.oddEven;
  const phase = summary.phaseTally;
  const activePassive = summary.activePassive;
  const reversalDiagnosis = summary.reversalDiagnosis;

  return <div className="starque-insight-stack">
    <Panel title="花色 / 元素分布">
      <p>
        权杖 {field(suits?.wands)} · 圣杯 {field(suits?.cups)} · 宝剑 {field(suits?.swords)} · 钱币 {field(suits?.pentacles)}
      </p>
      <p>大牌 {field(summary.majors)} · 宫廷 {field(summary.courts)} · 逆位 {field(summary.reversed)}</p>
      <p>
        火 {field(elems?.fire)} · 水 {field(elems?.water)} · 风 {field(elems?.air)} · 土 {field(elems?.earth)}
      </p>
      <p>总牌数 {field(summary.total)}</p>
    </Panel>

    <Panel title="主导与重点">
      <p>
        主导元素：{summary.domElement
          ? `${fieldText(summary.domElementCn || summary.domElement)}（${({
            fire: "行动/意志", water: "情感/关系", air: "思维/沟通", earth: "物质/现实",
          } as Record<string, string>)[summary.domElement] || "未取数"}）`
          : field(summary.domElement)}
      </p>
      <p>
        大牌占比：{pct !== null
          ? `${pct}%${pct >= 50 ? "（命运/重大主题）" : ""}`
          : respectingMissing(summary.total, summary.majors)}
      </p>
      <p>大牌比例注：{field(summary.majorRatioNote)}</p>
      <p>
        正位 {total !== null && typeof summary.reversed === "number" ? total - summary.reversed : field(undefined)}
        {" · "}逆位 {field(summary.reversed)}
      </p>
      <p>逆位诊断：{field(reversalDiagnosis?.note)}</p>
      <p>
        极性：{activePassive
          ? `阳(火风) ${fieldText(activePassive.yang)} · 阴(水土) ${fieldText(activePassive.yin)} → ${fieldText(activePassive.verdict)}`
          : field(activePassive)}
      </p>
      <p>
        重复数字：{repKeys === null
          ? field(summary.repeats)
          : repKeys.length
            ? `${repKeys.map((key) => `${key}×${fieldText(summary.repeats[key])}`).join("、")}（该数字原型被强调）`
            : "—"}
      </p>
    </Panel>

    <Panel title="占星与四要素判定">
      <p>
        三态：{mode
          ? `本位(发起) ${fieldText(mode["本位"])} · 固定(坚持) ${fieldText(mode["固定"])} · 变动(变通) ${fieldText(mode["变动"])}`
          : field(mode)}
      </p>
      <p>
        行星主题线：{planetGroups === undefined ? <Missing /> : Array.isArray(planetGroups)
          ? (planetGroups.length
            ? planetGroups.map((group: any) => `${fieldText(group.cn)}×${fieldText(group.count)}（${fieldText(group.theme)}）`).join("、")
            : "—")
          : field(planetGroups)}
      </p>
      <p>
        星座聚集：{signGroups === undefined ? <Missing /> : Array.isArray(signGroups)
          ? (signGroups.length
            ? signGroups.map((group: any) => `${fieldText(group.cn)}×${fieldText(group.count)}（${fieldText(group.brief)}）`).join("、")
            : "—")
          : field(signGroups)}
      </p>
      <p>
        奇偶：{oddEven
          ? `奇(行动) ${fieldText(oddEven.odd)} · 偶(承受) ${fieldText(oddEven.even)}`
          : field(oddEven)}
      </p>
      <p>
        旬相：{phase
          ? `初发 ${fieldText(phase["上升(初发)"])} · 全盛 ${fieldText(phase["续座(全盛)"])} · 收变 ${fieldText(phase["下降(收变)"])}`
          : field(phase)}
      </p>
      <p>四要素互动(简法)：{elementInteractionText(summary.elementInteraction)}</p>
    </Panel>
  </div>;
}

function respectingMissing(total: unknown, majors: unknown): ReactNode {
  return total === undefined || majors === undefined ? <Missing /> : "—";
}

type MeaningProbeRow = { status: "pending" | "ok" | "error"; meaning?: string; error?: string };
const WAITE_REFERENCE_DECKS = new Set([
  "rws", "tdm", "thoth", "golden_dawn", "bota", "wirth", "egyptian", "etteilla", "visconti", "minchiate",
]);

/** 牌义页：展示全部抽牌，字段严格取原生 keywords_* / meaningsManual / astro。
 *  nativeMeaning 存在时额外提供 tarot/card-meaning 的「当前系统 + 逆位读法」逐牌释义；
 *  该数据 full-report 只以文本表格出现、没有结构化字段，故不属于重复请求。 */
export function StarqueMeanings({
  draws, showReversals = true, showCorrespondence = true, showDignities = false,
  onOpenDetail, nativeMeaning, displayRows, deckId,
}: {
  draws: any[];
  deckId?: string;
  showReversals?: boolean;
  showCorrespondence?: boolean;
  showDignities?: boolean;
  onOpenDetail?: (card: any) => void;
  nativeMeaning?: { settings: Record<string, any> } | null;
  displayRows?: { cardId: number; nameCn: string; nameEn: string; meaning: string;
    correspondence: string; overlayMeaning: string | null }[];
}) {
  const [meaningProbe, setMeaningProbe] = useState<Record<number, MeaningProbeRow>>({});
  const [meaningBusy, setMeaningBusy] = useState(false);
  if (!Array.isArray(draws) || draws.length === 0) {
    return <Empty message="尚未抽牌。" />;
  }
  const effective = nativeMeaning?.settings || {};
  const system = typeof effective.meaningSystem === "string" ? effective.meaningSystem : "manual";
  const reversalMode = typeof effective.reversalMode === "string" ? effective.reversalMode : "stored";
  const runMeanings = async () => {
    if (!nativeMeaning || meaningBusy) return;
    setMeaningBusy(true);
    setMeaningProbe(Object.fromEntries(
      draws.map((_, index) => [index, { status: "pending" as const }]),
    ));
    await Promise.all(draws.map(async (draw, index) => {
      const cardId = Number(draw?.cardId ?? draw?.card?.id);
      if (!Number.isInteger(cardId)) {
        setMeaningProbe((prev) => ({ ...prev, [index]: { status: "error", error: "缺少合法 cardId" } }));
        return;
      }
      try {
        const result = await fetchTarotCardMeaning({
          cardId, system, reversalMode, reversed: draw?.isReversed === true,
        });
        setMeaningProbe((prev) => ({ ...prev, [index]: { status: "ok", meaning: result.meaning } }));
      } catch (error) {
        setMeaningProbe((prev) => ({
          ...prev, [index]: { status: "error", error: errorText(error) },
        }));
      }
    }));
    setMeaningBusy(false);
  };
  return <div className="starque-meanings">
    <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="starque-meanings-table">
      <thead>
        <tr>
          <th>牌</th>
          {showReversals ? <th>正逆</th> : null}
          {showCorrespondence ? <th>对应</th> : null}
          {showDignities ? <th>尊位</th> : null}
          <th>关键义</th>
        </tr>
      </thead>
      <tbody>
        {draws.map((draw: any, index: number) => {
          const card = draw?.card || {};
          const reversed = draw?.isReversed === true;
          const keywords = nativeCardKeywords(card, reversed);
          const manual = nativeCardManualMeaning(card, reversed);
          const astro = nativeCardAstro(card);
          const orientation = drawOrientation(draw);
          const overlay = draw?.overlay;
          const row = displayRows?.[index];
          const display = row && row.cardId === card.id ? row : undefined;
          return (
            <tr key={`native-meaning-${index}-${draw?.cardId ?? card.id ?? index}`}>
              <td>
                <ShadcnButton unstyled
                  type="button"
                  className="tarot-card-name-link"
                  onClick={() => onOpenDetail?.(card)}
                  title="打开此牌全景档案"
                >
                  {display?.nameCn || nativeCardName(card)}{card.symbol ? ` ${card.symbol}` : ""}
                </ShadcnButton>
                {overlay?.card ? (
                  <div className="starque-overlay-row">
                    盖：{nameForDeck(overlay.card, nativeDeck(deckId))}（{drawOrientation(overlay)}）— {
                      display?.overlayMeaning || nativeCardKeywords(overlay.card, overlay.isReversed === true).join("、")
                      || nativeCardManualMeaning(overlay.card, overlay.isReversed === true)
                      || "未取数"
                    }
                  </div>
                ) : null}
              </td>
              {showReversals ? <td className={reversed ? "is-reversed" : ""}>{orientation}</td> : null}
              {showCorrespondence ? (
                <td>{display ? display.correspondence : <>{astro || <Missing />}{card.element ? ` · ${card.element}` : ""}</>}</td>
              ) : null}
              {showDignities ? <td>{field(draw?.dignity?.strength)}</td> : null}
              <td>
                <div className="starque-meaning-kws">
                  {display ? display.meaning || "—" : keywords.length ? keywords.join("、") : <Missing />}
                </div>
                {!display && <div className="starque-meaning-manual">
                  逐牌义：{manual || <Missing />}
                </div>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </SharedTable>
    {nativeMeaning ? (
      <div className="starque-insight-stack" aria-label="Rust 原生逐牌释义" style={{ marginTop: 10 }}>
        <Panel title="Rust 逐牌释义（tarot/card-meaning）">
          <p>
            当前读法：{fieldText(system)} · {fieldText(reversalMode)}
            （含 13 种逆位读法；由 Rust 按实际正逆位现算，非前端代算）
          </p>
          <ShadcnButton unstyled type="button" className="pd-btn" disabled={meaningBusy} onClick={() => void runMeanings()}>
            {meaningBusy ? "取数中…" : "Rust 逐牌释义（当前读法）"}
          </ShadcnButton>
          {draws.map((draw, index) => {
            const row = meaningProbe[index];
            const name = `${nameForDeck(draw?.card, nativeDeck(deckId))}（${drawOrientation(draw)}）`;
            if (!row) return null;
            return (
              <p key={`native-meaning-probe-${index}-${draw?.cardId ?? index}`}>
                <b>{name}</b>：
                {row.status === "pending" ? "取数中…" : null}
                {row.status === "error" ? `未取数——${row.error}` : null}
                {row.status === "ok" ? (row.meaning || "未取数") : null}
              </p>
            );
          })}
        </Panel>
      </div>
    ) : null}
    {deckId && <p className="tarot-meaning-source">{WAITE_REFERENCE_DECKS.has(deckId)
      ? "牌义来自本项目内置牌库。部分基础释义参考 A.E. Waite《The Pictorial Key to the Tarot》(1911)。"
      : "牌义来自本项目内置牌库。"}</p>}
  </div>;
}

/** 总览/牌位共用的 specials：切牌、底牌、指示牌、首逆、覆盖牌。 */
function nativeDeck(deckId: unknown): ReturnType<typeof sourceDeck> | null {
  try { return typeof deckId === "string" ? sourceDeck(deckId) : null; }
  catch { return null; }
}
function nameForDeck(card: any, deck: ReturnType<typeof sourceDeck> | null): string {
  if (!card) return "";
  return deck?.caps.readingMethod === "tarot"
    ? displayNameCn(card, deck) || nativeCardName(card) : nativeCardName(card);
}

export function StarqueSpecialDraws({ reading }: { reading: any }) {
  if (!reading) return null;
  const rows: ReactNode[] = [];
  const deck = nativeDeck(reading.deckId);
  const pushCard = (label: string, holder: any) => {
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
        {first.error
          ? <span>{fieldText(first.error)}</span>
          : <span>翻至第 <b>{fieldText(first.count)}</b> 张现逆位 → <b>{fieldText(first.level)}</b>；{fieldText(first.note)}</span>}
      </div>,
    );
  }

  const overlays = (Array.isArray(reading.draws) ? reading.draws : [])
    .filter((draw: any) => draw?.overlay?.card);
  overlays.forEach((draw: any, index: number) => {
    rows.push(
      <div key={`overlay-${index}`} className="starque-special-row">
        <span>覆盖牌 · {fieldText(draw.position?.label || `牌位${index + 1}`)}</span>
        <b>{nameForDeck(draw.overlay.card, deck)}</b>（{drawOrientation(draw.overlay)}）
      </div>,
    );
  });

  if (!rows.length) return null;
  return <Panel title="特殊牌位（原生 reading）">{rows}</Panel>;
}

export function StarqueLenormand({ value }: { value: any }) {
  if (!value) return <Empty message="此牌阵尚无原生雷诺曼 / Kipper 专属组合结果。" />;
  if (value.kind === "pair") return <Panel title="成句（名词 × 修饰）"><p>{field(value.pair)}</p></Panel>;
  if (value.kind === "box9") return <Panel title="9 宫盒">
    <p>焦点：{field(value.box9?.center?.name_cn)}</p>
    <p>环绕：{(value.box9?.around || []).map((x: any) => x?.name_cn).filter(Boolean).join("、") || "—"}</p>
  </Panel>;
  if (value.kind === "gt") {
    const gt = value.gt || {}, loc = (pos: any) => pos ? `行${Number(pos.row) + 1} 列${Number(pos.col) + 1}` : "未在阵中";
    return <div className="starque-insight-stack">
      <Panel title="Grand Tableau · 指示牌定位">
        <p>男（{gt.manName || "本人"}）：{loc(gt.man)}；女（{gt.womanName || "本人"}）：{loc(gt.woman)}</p>
      </Panel>
      {gt.manLines && <Panel title="男 · 贯穿线">
        {["past", "future", "above", "below"].map((key) => <p key={key}>{({
          past: "过去", future: "未来", above: "显意", below: "潜意",
        } as Record<string, string>)[key]}：{(gt.manLines[key] || []).join("、") || "—"}</p>)}
      </Panel>}
      <Panel title="跳马 / 四角">
        <p>跳马：{(gt.manKnight || []).join("、") || "—"}</p>
        <p>四角：{(gt.corners || []).join("、") || "—"}</p>
      </Panel>
      {Array.isArray(gt.houses) && <Panel title="宫位叠读">
        {gt.houses.slice(0, 12).map((house: any, index: number) => <p key={index}>{house.pos}. {house.read}</p>)}
      </Panel>}
    </div>;
  }
  return <Empty message="暂无可展示的牌阵判读。" />;
}

export function StarquePairs({ pairs }: { pairs: any }) {
  if (!pairs) return <Empty message="当前原生结果没有对读数据；不生成虚假的牌间关系。" />;
  return <div className="starque-insight-stack">
    {pairs.majors?.length > 0 && <Panel title="大牌对流">
      {pairs.majors.map((item: any, index: number) => <p key={index}><b>{item.name}</b>：{item.text}{item.decNote && ` — ${item.decNote}`}</p>)}
    </Panel>}
    {pairs.adjacent?.length > 0 && <Panel title="相邻对读">
      {pairs.adjacent.map((item: any, index: number) => <p key={index}><b>{item.a} × {item.b}</b>：{[item.relation, item.couple, item.gaze].filter(Boolean).join("；")}</p>)}
    </Panel>}
    {pairs.couples?.length > 0 && <Panel title="配偶对">
      {pairs.couples.map((item: any, index: number) => <p key={index}>{item.a} 与 {item.b}：{item.text}</p>)}
    </Panel>}
    {!pairs.majors?.length && !pairs.adjacent?.length && !pairs.couples?.length &&
      <Empty message="原生排盘没有形成需要显示的对读关系。" />}
  </div>;
}

function OpeningOperations({ value, deckId }: { value: any; deckId?: string }) {
  if (!value) return <Empty message="开钥尚不可用：仅 Golden Dawn / Thoth 与有效指示牌可执行原生开钥。" />;
  if (value.error) return <p role="status">{value.error}</p>;
  const deck = nativeDeck(deckId);
  return <>
    {(value.operations || []).map((operation: any, index: number) => <Panel key={index}
      title={`操作${operation.op} · ${operation.name} · ${operation.pileLabel}`}>
      <p>堆牌 {operation.pileSize} 张</p>
      <p>计数链：{(operation.chain || []).map((link: any) => nameForDeck(link.card, deck)).filter(Boolean).join(" → ") || "—"}</p>
      <p>首尾配对：{(operation.pairs || []).slice(0, 5).map((pair: any) => {
        const first = nameForDeck(pair.a, deck);
        return first ? `${first}${pair.b ? `／${nameForDeck(pair.b, deck)}` : "(中心)"}${pair.strength ? `·${pair.strength}` : ""}` : "";
      }).filter(Boolean).join("　") || "—"}</p>
    </Panel>)}
    {value.op5?.summary && <Panel title="收束 Op5"><p>{value.op5.summary}</p></Panel>}
  </>;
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
  | { status: "ok"; value: any }
  | { status: "error"; error: string };

/** 开钥页签：主链 reading.ook 原样展示；可选按标准表/生命树表独立重算（tarot/opening-of-key）。 */
export function StarqueOpening({ value, nativeContext, deckId }: {
  value: any; nativeContext?: StarqueOpeningNativeContext; deckId?: string;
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
  return <div className="starque-insight-stack">
    <OpeningOperations value={value} deckId={deckId || nativeContext?.deckId} />
    {nativeContext ? <Panel title="换表重算（tarot/opening-of-key）">
      <p>
        主链开钥沿用完整报告配置；此处可独立按标准计数表 / 生命树计数表重算，
        不改写上方主链结果，也不重新请求完整报告。
      </p>
      <label className="setting-field">开钥计数表（重算）
        <ShadcnNativeSelect unstyled aria-label="开钥计数表（重算）" value={table}
          onChange={(event) => setTable(event.target.value === "sephira" ? "sephira" : "standard")}>
          <option value="standard">标准计数表</option>
          <option value="sephira">生命树计数表</option>
        </ShadcnNativeSelect>
      </label>
      <ShadcnButton unstyled type="button" className="pd-btn" disabled={probe.status === "pending" || sameAsMain}
        onClick={() => void run()}>
        {probe.status === "pending" ? "取数中…" : "按所选计数表重算"}
      </ShadcnButton>
      {sameAsMain ? <p className="starque-insight-note">
        当前选择与主链相同；切换计数表后可独立重算，避免重复请求同一数据。
      </p> : null}
      {probe.status === "error" ? <p role="alert">{fetchFailed(probe.error)}</p> : null}
      {probe.status === "ok"
        ? <div role="region" aria-label="重算开钥结果"><OpeningOperations value={probe.value} deckId={deckId || nativeContext?.deckId} /></div>
        : null}
    </Panel> : null}
  </div>;
}

export const YESNO_MODE_LABEL: Record<string, string> = {
  majority: "多数", orientation: "朝向", single: "首牌", numeric: "数字阈值",
  polarity: "极性", weighted_center: "中位加权", anchor: "答案锚位", single3: "单张三态",
};

/** 原生 structured verdict/quint/timing/comboHints，绝不前端代算。 */
export function StarqueVerdict({ structured }: { structured: any }) {
  const verdict = structured?.verdict;
  if (!verdict) {
    return <Empty message="该牌组的原生 Rust 结果没有定局数据；不生成替代推演。" />;
  }
  const quint = structured?.quint || verdict.quint;
  const timing = structured?.timing;
  const hints = Array.isArray(structured?.comboHints) ? structured.comboHints : [];
  const theo = verdict.theosophical;
  const theoSlot = (key: string) => {
    const slot = theo?.[key];
    if (!slot) return null;
    return <> {({ total: "底层", outer: "外显", left: "左/承受", right: "右/主动" } as Record<string, string>)[key]}
      ：{slot.card ? nativeCardName(slot.card) : fieldText(slot.number)}</>;
  };
  return <div className="starque-insight-stack">
    <Panel title="定局（原生 Rust）">
      <p>
        Yes/No：<b>{fieldText(verdict.label)}</b>
        （{fieldText(YESNO_MODE_LABEL[verdict.mode] || verdict.mode)}，score {fieldText(verdict.score)}）
      </p>
      {verdict.note ? <p>注：{fieldText(verdict.note)}</p> : null}
      <p>
        精华牌：{quint?.card
          ? `${nativeCardName(quint.card)}（${verdict.quintMode === "fool22" ? "愚人廿二口径" : "通行口径"}）`
          : <Missing />}
      </p>
      {theo ? <p>数值加法：{["total", "outer", "left", "right"].map((key) => {
        const node = theoSlot(key);
        return node ? <span key={key}>{node}{key === "right" ? "" : " · "}</span> : null;
      })}</p> : null}
    </Panel>
    <Panel title="计时（原生 Rust）">
      {!timing ? <p><Missing /></p> : <>
        <p>计时法：{fieldText(timing.label || timing.method)}</p>
        {Array.isArray(timing.lines) && timing.lines.length
          ? timing.lines.map((line: string, i: number) => <p key={i}>{fieldText(line)}</p>)
          : <p>—</p>}
      </>}
    </Panel>
    <Panel title="组合征象（原生 Rust）">
      {hints.length ? hints.map((hint: any, i: number) => (
        <div key={i}>
          <p>征象：{fieldText(hint.theme)}（{(hint.matched || []).map(fieldText).join("、") || "—"}）——{fieldText(hint.hint)}</p>
          {hint.guard ? <p className="starque-insight-note">{fieldText(hint.guard)}</p> : null}
        </div>
      )) : <p>—</p>}
    </Panel>
  </div>;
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
export function StarqueVerdictProbe({ draws, settings }: {
  draws: any[]; settings: Record<string, any> | null | undefined;
}) {
  const [state, setState] = useState<VerdictProbeState>({ status: "idle" });
  const selectedMode = typeof settings?.verdictMode === "string" ? settings.verdictMode : "majority";
  const run = async () => {
    if (!Array.isArray(draws) || draws.length === 0) {
      setState({ status: "error", error: "当前没有可判定的真实抽牌" });
      return;
    }
    setState({ status: "pending" });
    try {
      const data = await fetchTarotVerdict(draws.map((draw) => ({
        cardId: Number(draw?.cardId),
        isReversed: draw?.isReversed === true,
        position: draw?.position,
      })));
      setState({ status: "ok", data });
    } catch (error) {
      setState({ status: "error", error: errorText(error) });
    }
  };
  const data = state.status === "ok" ? state.data : null;
  return <div className="starque-insight-stack" role="region" aria-label="原生八法全判定">
    <Panel title="八种定局法对照">
      <p>用同一牌阵比较八种定局法与四种精华牌口径。当前采用「{YESNO_MODE_LABEL[selectedMode] || selectedMode}」。</p>
      <ShadcnButton variant="outline" size="sm" type="button" disabled={state.status === "pending"}
        onClick={() => void run()}>
        {state.status === "pending" ? "取数中…" : "运行八法全判定"}
      </ShadcnButton>
      {state.status === "error" ? <p role="alert">{fetchFailed(state.error)}</p> : null}
      {data ? <>
        <SharedTable density="compact" containerProps={{role:"region",tabIndex:0,"aria-label":"数据表，可横向滚动"}} className="starque-verdict-modes-table">
          <thead><tr><th>判定法</th><th>结果</th><th>score</th><th>注</th></tr></thead>
          <tbody>
            {data.yesNo.map((row) => <tr key={row.mode}
              className={row.mode === selectedMode ? "is-selected" : ""}>
              <td>{YESNO_MODE_LABEL[row.mode] || row.mode}</td>
              <td>{fieldText(row.result.verdict)}</td>
              <td>{fieldText(row.result.score)}</td>
              <td>{fieldText(row.result.note)}</td>
            </tr>)}
          </tbody>
        </SharedTable>
        <p>
          精华牌四口径：{data.quint.map((row) =>
            `${row.mode === "fool22" ? "愚人廿二" : "通行"}·${row.includeCourts ? "含宫廷" : "不含宫廷"}：${row.cardId === null ? "未取数" : coreCardLabel(row.cardId)}`,
          ).join("；")}
        </p>
        {data.theosophical ? <p>
          数值加法：{(["total", "outer", "left", "right"] as const).map((key) => {
            const slot = data.theosophical?.[key];
            const label = ({ total: "底层", outer: "外显", left: "左/承受", right: "右/主动" } as Record<string, string>)[key];
            return `${label}：${slot ? coreCardLabel(slot.cardId) : "未取数"}`;
          }).join(" · ")}
        </p> : null}
      </> : null}
    </Panel>
  </div>;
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
export function StarqueTimingProbe({ seed, deckId, spreadType, settings }: {
  seed: string; deckId: string; spreadType: string;
  settings: Record<string, any> | null | undefined;
}) {
  const [state, setState] = useState<TimingProbeState>({ status: "idle" });
  const unit = typeof settings?.timingUnit === "string" ? settings.timingUnit : "周";
  const run = async () => {
    setState({ status: "pending" });
    const rows = await Promise.all(TIMING_METHOD_OPTIONS.map(async (method) => {
      try {
        const result = await fetchTarotTiming({
          seed, deckId, spreadType,
          settings: { ...(settings || {}), timingMethod: method.id, timingUnit: unit },
        });
        return { method: method.id, label: method.label, lines: result.lines };
      } catch (error) {
        return { method: method.id, label: method.label, error: errorText(error) };
      }
    }));
    setState({ status: "done", rows });
  };
  return <div className="starque-insight-stack" role="region" aria-label="原生五法计时">
    <Panel title="五种计时法对照">
      <p>沿用本次抽牌种子，比较不同计时法的结果。数字计时以「{fieldText(unit)}」为单位。</p>
      <ShadcnButton variant="outline" size="sm" type="button" disabled={state.status === "pending"}
        onClick={() => void run()}>
        {state.status === "pending" ? "取数中…" : "运行五法计时"}
      </ShadcnButton>
      {state.status === "done" ? state.rows.map((row) => <div key={row.method}>
        <p><b>{row.label}（{row.method}）</b></p>
        {row.error ? <p role="alert">{fetchFailed(row.error)}</p> : (row.lines || []).map((line, index) =>
          <p key={index}>{fieldText(line)}</p>)}
      </div>) : null}
    </Panel>
  </div>;
}

/** 原生生命牌/灵魂牌/流年牌（structural slot；无对应大牌时原版回落到数字）。 */
export function StarqueBirthCards({ value }: { value: any }) {
  if (!value) return <Empty message="未取数：请填入出生年/月/日后由 Rust 重新推算；该牌组无对应大牌时保持缺省。" />;
  const slot = (label: string, item: any) => item ? <p key={label}>{label}：
    {item.card ? nativeCardName(item.card) : fieldText(item.number)}（数 {fieldText(item.number)}）</p> : null;
  return <div className="starque-insight-stack">
    <Panel title="生命牌（原生 Rust）">
      {slot("人格", value.personality)}
      {slot("灵魂", value.soul)}
      {value.year ? slot(`${fieldText(value.year.year)} 流年`, value.year) : null}
    </Panel>
  </div>;
}

export function StarqueSingleCard({ draw, onOpenDetail }: { draw: any; onOpenDetail?: (card: any) => void }) {
  if (!draw?.card) return <Empty message="请先在牌阵中选牌。" />;
  const card = draw.card;
  const reversed = draw.isReversed === true;
  const keywords = nativeCardKeywords(card, reversed);
  const manual = nativeCardManualMeaning(card, reversed);
  const astro = nativeCardAstro(card);
  return <div className="starque-insight-stack">
    <Panel title={nativeCardName(card, "牌名")}>
      <p>{card.name_en} · {drawOrientation(draw)} · {draw.position?.label}</p>
      {onOpenDetail && (
        <p style={{ marginTop: 6, marginBottom: 6 }}>
          <ShadcnButton size="sm"
            type="button"
            className="h-auto whitespace-normal text-left"
            style={{ fontSize: 11.5, padding: "3px 10px" }}
            onClick={() => onOpenDetail(card)}
          >
            ✦ 打开单卡全景详情 (对应 / 四轨 / 主题 / 笔记)
          </ShadcnButton>
        </p>
      )}
      <p>牌位象征：{draw.position?.meaning || "—"}</p>
      <p>关键语：{keywords.length ? keywords.join("、") : <Missing />}</p>
      <p>逐牌义：{manual || <Missing />}</p>
      {astro && <p>占星对应：{astro}</p>}
      <p>元素：{field(card.element)}</p>
    </Panel>
  </div>;
}
