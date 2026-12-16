import React, { useMemo } from "react";
import { ArrowLeft, Hand, Plus, Sparkles, Trash2 } from "lucide-react";
import { CheckboxField, FieldSelect } from "../../components/shared";
import {
  STARQUE_SPREADS,
  enforceSourceCaps,
  type SourceDeck,
  type StarqueSettings,
} from "./starqueNativeContract";
import { readingPool } from "./engine/pool.js";
import { displayNameCn, isTrumpArcana } from "./engine/cardSchema.js";
import { resolveSignificatorSid } from "./engine/significator.js";
import { SUIT_CN } from "./decks/correspondences.js";
import type { PhysicalDrawnRowInput } from "./TarotSidebarSettings";
import type { TarotCardRecord } from "./tarotTypes";

export interface TarotRitualPhysicalStepProps {
  deck: SourceDeck;
  spreadId: string;
  settings: StarqueSettings;
  drawnInput: PhysicalDrawnRowInput[];
  busy: boolean;
  onUpdateDrawnInput: (index: number, patch: Partial<PhysicalDrawnRowInput>) => void;
  onAddDrawnRow: () => void;
  onRemoveDrawnRow: (index: number) => void;
  onExecutePhysicalDraw: () => void;
  onBackToDigital: () => void;
}

/**
 * Guided altar-level physical deck entry when the user shuffles and draws real cards
 * on their desk, synchronized 1:1 with the sidebar physical draw state.
 */
export function TarotRitualPhysicalStep({
  deck,
  spreadId,
  settings,
  drawnInput,
  busy,
  onUpdateDrawnInput,
  onAddDrawnRow,
  onRemoveDrawnRow,
  onExecutePhysicalDraw,
  onBackToDigital,
}: TarotRitualPhysicalStepProps) {
  const spread = STARQUE_SPREADS[spreadId];
  const isOOK = spreadId === "opening_of_key";
  const isFirstRev = spreadId === "first_reversal";
  const eff = useMemo(() => enforceSourceCaps(deck, settings, spreadId), [deck, settings, spreadId]);

  const groupedOptions = useMemo(() => {
    if (isOOK) return [];
    const sigSid = deck.caps.significator ? resolveSignificatorSid(eff.sig) : null;
    const pool = (readingPool(deck, spreadId, eff) as TarotCardRecord[]).filter((c) => c.sid !== sigSid);
    const suitNames = SUIT_CN as Record<string, string>;
    const grouped: Array<{ header: string; options: Array<{ value: string; label: string; detail?: string }> }> = [];
    pool.forEach((c) => {
      const header = isTrumpArcana(c.arcana) ? "大牌" : (c.suit && suitNames[c.suit]) || deck.title;
      let bucket = grouped.find((item) => item.header === header);
      if (!bucket) {
        bucket = { header, options: [] };
        grouped.push(bucket);
      }
      const sid = c.sid || "";
      const cn = displayNameCn(c, deck) || c.name_cn || sid;
      bucket.options.push({ value: sid, label: cn, detail: c.name_en || sid });
    });
    return [{ header: "未选", options: [{ value: "", label: "请选择抽出的牌面…" }] }, ...grouped];
  }, [deck, spreadId, eff, isOOK]);

  if (isOOK) {
    return (
      <div className="tarot-ritual-step-body" data-testid="tarot-physical-step">
        <div className="tarot-ritual-lineage-badge">
          <Hand size={12} aria-hidden="true" />
          <span>实体牌逐位录入</span>
        </div>
        <h2 className="tarot-ritual-headline">开钥五操作需要整副 78 张分堆计数</h2>
        <p className="tarot-ritual-subtitle">
          实体牌局无法逐张录入全副 78 张排列；你可以切回线上开钥仪式完成五操作，或更换其他牌阵后录入实体牌。
        </p>
        <div className="tarot-altar-actions">
          <button type="button" className="tarot-altar-ghost-btn is-primary" onClick={onBackToDigital}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>切回线上开钥仪式</span>
          </button>
        </div>
      </div>
    );
  }

  const rows = isFirstRev
    ? Array.from({ length: Math.max(1, drawnInput.length) }, (_, i) => ({
        key: `flip_${i}`,
        label: `第 ${i + 1} 张翻牌`,
        alwaysUpright: false,
      }))
    : (spread?.positions || []).map((pos, i) => ({
        key: pos.key || `p_${i}`,
        label: pos.label || `牌位 ${i + 1}`,
        alwaysUpright: Boolean(pos.alwaysUpright),
      }));

  const filledCount = rows.reduce((acc, _, idx) => acc + (drawnInput[idx]?.sid ? 1 : 0), 0);

  return (
    <div className="tarot-ritual-step-body" data-testid="tarot-physical-step">
      <div className="tarot-ritual-lineage-badge">
        <Hand size={12} aria-hidden="true" />
        <span>
          实体牌录入 · {spread?.label || spreadId}（已录 {filledCount}/{rows.length}）
        </span>
      </div>
      <h2 className="tarot-ritual-headline">按你的实体牌面逐位填入，立即生成专业研盘</h2>
      <p className="tarot-ritual-subtitle">
        {isFirstRev
          ? "按现实中翻牌的先后逐张录入，录到第一张逆位牌时勾选「逆」即可排出。"
          : `请在现实中完成洗切与抽牌后，按牌阵位序选择对应的 ${rows.length} 张牌面。`}
      </p>

      <div className="tarot-physical-grid" role="region" aria-label="实体牌位录入网格">
        {rows.map((row, idx) => {
          const entry = drawnInput[idx] || {};
          return (
            <div key={row.key} className={`tarot-physical-slot${entry.sid ? " is-filled" : ""}`}>
              <div className="tarot-physical-slot-select">
                <FieldSelect
                  label={`${idx + 1}. ${row.label}`}
                  value={entry.sid || ""}
                  onChange={(sid) => onUpdateDrawnInput(idx, { sid: sid || undefined })}
                  searchable
                  searchPlaceholder="搜中文/英文牌名…"
                  groups={groupedOptions}
                />
              </div>
              <div className="tarot-physical-slot-controls">
                {eff.reversals && !row.alwaysUpright ? (
                  <CheckboxField
                    label="逆位"
                    checked={Boolean(entry.reversed)}
                    onChange={(checked) => onUpdateDrawnInput(idx, { reversed: checked })}
                  />
                ) : null}
                {isFirstRev && rows.length > 1 ? (
                  <button
                    type="button"
                    className="tarot-altar-ghost-btn"
                    aria-label={`移除第 ${idx + 1} 张`}
                    onClick={() => onRemoveDrawnRow(idx)}
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="tarot-altar-actions">
        <button type="button" className="tarot-altar-ghost-btn" onClick={onBackToDigital}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>切回线上沉浸仪式</span>
        </button>
        {isFirstRev ? (
          <button type="button" className="tarot-altar-ghost-btn" onClick={onAddDrawnRow}>
            <Plus size={14} aria-hidden="true" />
            <span>再翻一张</span>
          </button>
        ) : null}
        <button
          type="button"
          className="tarot-altar-ghost-btn is-primary"
          disabled={busy || filledCount === 0}
          onClick={onExecutePhysicalDraw}
        >
          <Sparkles size={14} aria-hidden="true" />
          <span>排出实体牌阵</span>
        </button>
      </div>
    </div>
  );
}
