import React, { useMemo, useState } from "react";
import { Check, Search, Sparkles, X } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { TabNavigation } from "@/components/ui/tab-navigation";
import { OverlayDialog } from "../../components/ui/adaptive-dialog";
import {
  STARQUE_DECK_GROUPS,
  availableSpreads,
  sourceSpreadCount,
  type SourceDeck,
  type SourceSpread,
} from "./starqueNativeContract";
import { sourceCardArtUrl, sourceDeckArtNote, sourceDeckArtTierMeta } from "./starqueCardArt";
import { getDeckCards } from "./engine/deckRegistry.js";
import { TarotCardArtImage } from "./TarotCardArtImage";
import { getDeckLineageBadges } from "./tarotRitualLineages";
import type { TarotCardRecord } from "./tarotTypes";

const DECK_SHOWCASE_SID: Record<string, string> = {
  rws: "the_star",
  tdm: "the_sun",
  thoth: "the_magician",
  golden_dawn: "the_sun",
  bota: "the_sun",
  etteilla: "the_fool",
  visconti: "the_sun",
  minchiate: "the_sun",
  wirth: "the_sun",
  egyptian: "the_sun",
  lenormand: "lenormand_01",
  kipper: "kipper_26",
  sibilla: "sibilla_hearts_01",
  cartomancy: "card_hearts_01",
};

function DeckSampleThumbnail({ deckId }: { deckId: string }) {
  const cards = getDeckCards(deckId) as TarotCardRecord[];
  const preferredSid = DECK_SHOWCASE_SID[deckId];
  const sample =
    (preferredSid ? cards.find((c) => c?.sid === preferredSid) : null) ||
    cards[0] ||
    null;
  const artUrl = sample ? sourceCardArtUrl(deckId, sample) : null;

  return (
    <span className="tarot-deck-thumb" aria-hidden="true">
      {sample ? (
        <TarotCardArtImage card={sample} deckId={deckId} artUrl={artUrl} compact />
      ) : null}
    </span>
  );
}

type IntentCategory = "all" | "starter" | "love" | "career" | "deep" | "time" | "classic";

const INTENT_CATEGORIES: readonly { id: IntentCategory; label: string }[] = [
  { id: "all", label: "全部牌阵" },
  { id: "starter", label: "快速上手" },
  { id: "love", label: "爱情关系" },
  { id: "career", label: "事业抉择" },
  { id: "deep", label: "深度全景" },
  { id: "time", label: "流年运势" },
  { id: "classic", label: "古法与专项" },
];

const STARTER_IDS = new Set([
  "single",
  "three",
  "three_sit",
  "three_mbs",
  "three_choice",
  "elements4",
  "croix",
  "horseshoe",
  "lenormand_3",
  "lenormand_box9",
  "grand_tableau",
  "yesno3",
]);

function matchesIntentCategory(id: string, spread: SourceSpread, groupName: string, cat: IntentCategory): boolean {
  if (cat === "all") return true;
  const text = `${id} ${spread.label} ${groupName}`;
  if (cat === "starter") return STARTER_IDS.has(id) || spread.count <= 4;
  if (cat === "love") return /爱|情|关系|恋|伴侣|婚姻|缘|双人|love|relation/i.test(text);
  if (cat === "career") return /抉择|二选一|选择|事业|工作|财|问题|决策|choice|problem|career|work/i.test(text);
  if (cat === "deep") return /凯尔特|十字|全景|生命树|英雄|潜能|世界|大牌阵|celtic|hero|world|latent|grand_tableau/i.test(text) || spread.count >= 10;
  if (cat === "time") return /年|月|流年|黄道|日历|周|四季|year|annual|calendar|month|week/i.test(text);
  if (cat === "classic") return /开钥|马赛|埃蒂拉|雷诺曼|古典|首逆|逆位|opening|etteilla|first_reversal|lenormand|tableau/i.test(text);
  return true;
}

function SpreadMiniGeometry({ id, spread }: { id: string; spread: SourceSpread }) {
  if (id === "opening_of_key") {
    return (
      <svg viewBox="0 0 40 40" className="tarot-spread-mini-svg" aria-hidden="true">
        {[7, 15, 23, 31].map((x) => (
          <rect key={x} x={x - 2.5} y="10" width="5" height="9" rx="1" fill="currentColor" fillOpacity="0.86" />
        ))}
        <rect x="13" y="24" width="14" height="6" rx="1.5" fill="currentColor" fillOpacity="0.45" />
      </svg>
    );
  }

  const pts = spread.positions.map((pos, idx) => {
    if (typeof pos.x === "number" && typeof pos.y === "number") {
      return { x: pos.x, y: pos.y, crossed: Boolean(pos.crossFixed) };
    }
    if (typeof pos.row === "number" && typeof pos.col === "number" && spread.matrix) {
      const cols = Math.max(1, spread.matrix.cols);
      const rows = Math.max(1, spread.matrix.rowLabels.length);
      return {
        x: cols === 1 ? 0.5 : pos.col / (cols - 1),
        y: rows === 1 ? 0.5 : pos.row / (rows - 1),
        crossed: false,
      };
    }
    const cols = Math.min(4, Math.max(1, spread.count));
    const rows = Math.ceil(Math.max(1, spread.count) / cols);
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    return {
      x: cols === 1 ? 0.5 : col / (cols - 1),
      y: rows === 1 ? 0.5 : row / (rows - 1),
      crossed: false,
    };
  });

  const xMin = pts.length ? Math.min(...pts.map((p) => p.x)) : 0;
  const xMax = pts.length ? Math.max(...pts.map((p) => p.x)) : 1;
  const yMin = pts.length ? Math.min(...pts.map((p) => p.y)) : 0;
  const yMax = pts.length ? Math.max(...pts.map((p) => p.y)) : 1;
  const xSpan = xMax - xMin || 1;
  const ySpan = yMax - yMin || 1;
  const compact = pts.length > 12;
  const w = compact ? 3.4 : pts.length > 6 ? 4.4 : 6;
  const h = compact ? 5 : pts.length > 6 ? 6.8 : 9.4;

  return (
    <svg viewBox="0 0 40 40" className="tarot-spread-mini-svg" aria-hidden="true">
      {pts.slice(0, 36).map((p, index) => {
        const cx = 7 + ((p.x - xMin) / xSpan) * 26;
        const cy = 7 + ((p.y - yMin) / ySpan) * 26;
        return (
          <rect
            key={index}
            x={cx - w / 2}
            y={cy - h / 2}
            width={w}
            height={h}
            rx="1"
            fill="currentColor"
            fillOpacity={p.crossed ? "0.95" : "0.78"}
            transform={p.crossed ? `rotate(90 ${cx} ${cy})` : undefined}
          />
        );
      })}
    </svg>
  );
}

export interface TarotDeckSpreadPickerProps {
  open: boolean;
  initialTab?: "spreads" | "decks";
  deck: SourceDeck;
  spreadId: string;
  onSelectDeck: (deckId: string) => void;
  onSelectSpread: (spreadId: string) => void;
  onClose: () => void;
}

/**
 * Searchable visual selector for all 14 StarQue Tarot/Oracle decks and 71
 * source spreads, grouped by intent with geometric silhouette previews.
 */
export function TarotDeckSpreadPicker({
  open,
  initialTab = "spreads",
  deck,
  spreadId,
  onSelectDeck,
  onSelectSpread,
  onClose,
}: TarotDeckSpreadPickerProps) {
  const [tab, setTab] = useState<"spreads" | "decks">(initialTab);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<IntentCategory>("all");

  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setQuery("");
    }
  }, [open, initialTab]);

  const spreadGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return availableSpreads(deck)
      .map((group) => ({
        group: group.group,
        items: group.items.filter((item) => {
          if (!matchesIntentCategory(item.id, item, group.group, category)) return false;
          if (!q) return true;
          const posText = item.positions.slice(0, 4).map((p) => p.label).join(" ");
          const countText = `${item.count} 张 ${item.count}张`;
          return `${item.label} ${item.id} ${group.group} ${countText} ${posText}`.toLowerCase().includes(q);
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [deck, query, category]);

  const deckGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return STARQUE_DECK_GROUPS.map((group) => ({
      group: group.group,
      items: group.items.filter((item) => {
        if (!q) return true;
        return `${item.title} ${item.id} ${item.summary} ${item.count}张 ${group.group}`.toLowerCase().includes(q);
      }),
    })).filter((group) => group.items.length > 0);
  }, [query]);

  return (
    <OverlayDialog
      open={open}
      onClose={onClose}
      label="选择塔罗牌阵与牌系"
      className="tarot-picker-dialog"
      backdropClassName="tarot-picker-backdrop"
    >
      <header className="tarot-picker-header">
        <div>
          <h3 className="tarot-picker-title">塔罗牌阵与经典牌系库</h3>
        </div>
        <ShadcnButton
          type="button"
          variant="ghost"
          size="icon-sm"
          className="xy-ios-close-orb size-8 rounded-full border border-xy-border/65 bg-xy-text/[0.08] text-xy-text-secondary hover:bg-xy-text/[0.14] hover:text-xy-text"
          onClick={onClose}
          aria-label="关闭牌阵选择器"
        >
          <X size={16} aria-hidden="true" />
        </ShadcnButton>
      </header>

      <div className="tarot-picker-toolbar">
        <div className="tarot-picker-tabs-row">
          <TabNavigation<"spreads" | "decks">
            variant="segmented"
            shape="rounded"
            fill={false}
            aria-label="选择器分类"
            value={tab}
            onValueChange={setTab}
            items={[
              { value: "spreads", label: `选择牌阵（${sourceSpreadCount(deck)}）` },
              { value: "decks", label: "选择牌系（14）" },
            ]}
          />
          <div className="tarot-picker-search-wrap relative min-w-[200px] flex-1 max-w-[300px]">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xy-text-muted" aria-hidden="true" />
            <ShadcnInput
              aria-label="搜索牌阵或牌系"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === "spreads" ? "按名称、场景或张数搜索…" : "搜索 14 套古典牌系…"}
              className="tarot-picker-search-input pl-8 pr-7 h-8 text-xs rounded-full"
            />
            {query ? (
              <button
                type="button"
                className="tarot-picker-search-clear"
                aria-label="清空搜索"
                onClick={() => setQuery("")}
              >
                <X size={12} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {tab === "spreads" ? (
          <div className="tarot-picker-cats" role="group" aria-label="按问事场景筛选">
            {INTENT_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`tarot-picker-cat-chip${category === cat.id ? " is-active" : ""}`}
                aria-pressed={category === cat.id}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="tarot-picker-body">
        {tab === "spreads" ? (
          spreadGroups.length > 0 ? (
            spreadGroups.map((group) => (
              <section key={group.group}>
                <h4 className="tarot-picker-group-title">{group.group}</h4>
                <div className="tarot-picker-grid">
                  {group.items.map((item) => {
                    const selected = item.id === spreadId;
                    const countText = item.id === "first_reversal"
                      ? "翻至首逆"
                      : item.id === "opening_of_key"
                        ? "五操作"
                        : `${item.count} 张`;
                    const previewPos = item.positions.slice(0, 3).map((p) => p.label).join(" · ");
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`tarot-picker-tile${selected ? " is-selected" : ""}`}
                        onClick={() => {
                          onSelectSpread(item.id);
                          onClose();
                        }}
                      >
                        <SpreadMiniGeometry id={item.id} spread={item} />
                        <span className="tarot-picker-tile-copy">
                          <span className="tarot-picker-tile-head">
                            <span className="tarot-picker-tile-name">{item.label}</span>
                            <span className="tarot-picker-tile-badges">
                              <span className="tarot-picker-trigger-badge">{countText}</span>
                              {selected ? (
                                <span className="tarot-picker-selected-check" aria-hidden="true">
                                  <Check size={11} />
                                </span>
                              ) : null}
                            </span>
                          </span>
                          {previewPos ? (
                            <span className="tarot-picker-tile-desc">{previewPos}</span>
                          ) : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          ) : (
            <p className="text-center text-sm text-xy-text-muted py-8">未找到匹配的牌阵，请换个关键词或分类试试。</p>
          )
        ) : deckGroups.length > 0 ? (
          deckGroups.map((group) => (
            <section key={group.group}>
              <h4 className="tarot-picker-group-title">{group.group}</h4>
              <div className="tarot-picker-grid">
                {deckGroups.length > 0 && group.items.map((item) => {
                  const selected = item.id === deck.id;
                  const tierMeta = sourceDeckArtTierMeta(item.id);
                  const note = sourceDeckArtNote(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`tarot-picker-tile tarot-deck-picker-tile${selected ? " is-selected" : ""}`}
                      onClick={() => {
                        onSelectDeck(item.id);
                        onClose();
                      }}
                    >
                      <DeckSampleThumbnail deckId={item.id} />
                      <span className="tarot-picker-tile-copy">
                        <span className="tarot-picker-tile-head">
                          <span className="tarot-picker-tile-name">{item.title}</span>
                          <span className="tarot-picker-tile-badges">
                            <span className="tarot-picker-trigger-badge">{item.count} 张</span>
                            {selected ? (
                              <span className="tarot-picker-selected-check" aria-hidden="true">
                                <Check size={11} />
                              </span>
                            ) : null}
                          </span>
                        </span>
                        <span className="tarot-picker-tile-desc">
                          <span className={`tarot-art-tier-pill is-${tierMeta.tier}`}>
                            <Sparkles size={10} className="inline mr-0.5 align-[-1px]" aria-hidden="true" />
                            {tierMeta.badge}
                          </span>
                          <span> · 支持 {sourceSpreadCount(item)} 阵</span>
                        </span>
                        <span className="tarot-picker-lineage-row">
                          {getDeckLineageBadges(item.id).map((badge) => (
                            <span key={badge} className="tarot-picker-lineage-pill">
                              {badge}
                            </span>
                          ))}
                        </span>
                        {note || item.summary ? (
                          <span className="tarot-picker-tile-desc">{note || item.summary}</span>
                        ) : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ))
        ) : (
          <p className="text-center text-sm text-xy-text-muted py-8">未找到匹配的古典牌系。</p>
        )}
      </div>
    </OverlayDialog>
  );
}
