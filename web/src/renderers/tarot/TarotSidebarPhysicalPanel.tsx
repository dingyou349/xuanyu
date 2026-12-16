import React from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { CheckboxField, FieldSelect } from "../../components/shared";
import {
  enforceSourceCaps,
  type SourceDeck,
  type SourceSpread,
  type StarqueSettings,
} from "./starqueNativeContract";
import { readingPool } from "./engine/pool.js";
import { displayNameCn, isTrumpArcana } from "./engine/cardSchema.js";
import { resolveSignificatorSid } from "./engine/significator.js";
import { SUIT_CN } from "./decks/correspondences.js";
import type { TarotCardRecord } from "./tarotTypes";

export interface PhysicalDrawnRowInput {
  sid?: string;
  reversed?: boolean;
}

export interface TarotSidebarPhysicalPanelProps {
  deck: SourceDeck;
  spreadId: string;
  selectedSpread: SourceSpread;
  settings: StarqueSettings;
  drawnInput: PhysicalDrawnRowInput[];
  setDrawnInput: (index: number, patch: Partial<PhysicalDrawnRowInput>) => void;
  addDrawnRow: () => void;
  removeDrawnRow: (index: number) => void;
  onExecuteDraw: () => void;
}

export function TarotSidebarPhysicalPanel({
  deck,
  spreadId,
  selectedSpread,
  settings,
  drawnInput,
  setDrawnInput,
  addDrawnRow,
  removeDrawnRow,
  onExecuteDraw,
}: TarotSidebarPhysicalPanelProps) {
  if (spreadId === "opening_of_key") {
    return (
      <p className="rounded-md border border-xy-hairline bg-xy-surface-raised p-2.5 text-xs text-xy-text-muted">
        开钥要整副七十八张逐次分堆计数，实体牌局报不全；请换别的牌阵，或改用随机 / 种子抽牌。
      </p>
    );
  }
  const eff = enforceSourceCaps(deck, settings, spreadId);
  const sigSid = deck.caps.significator ? resolveSignificatorSid(eff.sig) : null;
  const pool = (readingPool(deck, spreadId, eff) as TarotCardRecord[]).filter((c) => c.sid !== sigSid);
  const suitNames = SUIT_CN as Record<string, string>;
  const grouped: Array<{ header: string; options: Array<{ value: string; label: string; detail?: string }> }> = [];
  pool.forEach((c) => {
    const header = isTrumpArcana(c.arcana) ? "大牌" : ((c.suit && suitNames[c.suit]) || deck.title);
    let bucket = grouped.find((item) => item.header === header);
    if (!bucket) {
      bucket = { header, options: [] };
      grouped.push(bucket);
    }
    const sid = c.sid || "";
    const cn = displayNameCn(c, deck) || c.name_cn || sid;
    bucket.options.push({ value: sid, label: cn, detail: c.name_en || sid });
  });
  const isFirstRev = spreadId === "first_reversal";
  const rows = isFirstRev
    ? Array.from({ length: Math.max(1, drawnInput.length) }, (_, i) => ({
        key: `flip_${i}`,
        label: `第 ${i + 1} 张`,
        alwaysUpright: false,
      }))
    : selectedSpread.positions.map((pos, i) => ({
        key: pos.key || `p_${i}`,
        label: pos.label || `位 ${i + 1}`,
        alwaysUpright: Boolean(pos.alwaysUpright),
      }));

  return (
    <div className="grid gap-2 rounded-md border border-xy-hairline bg-xy-surface-raised p-2.5">
      <p className="text-xs text-xy-text-muted">
        {isFirstRev
          ? "按翻牌顺序逐张录入，录到第一张逆位牌为止（那一张勾选「逆」）。"
          : `用你的实体牌洗切、抽出，按牌阵位序录入这 ${rows.length} 张后点击「排出」。`}
      </p>
      <div className="grid max-h-[280px] gap-2 overflow-y-auto pr-0.5">
        {rows.map((row, idx) => {
          const entry = drawnInput[idx] || {};
          return (
            <div key={row.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-1.5">
              <FieldSelect
                label={`${idx + 1}. ${row.label}`}
                value={entry.sid || ""}
                onChange={(sid) => setDrawnInput(idx, { sid: sid || undefined })}
                searchable
                searchPlaceholder="搜中文/英文牌名…"
                groups={[
                  { header: "未选", options: [{ value: "", label: "请选择牌面…" }] },
                  ...grouped,
                ]}
              />
              <div className="flex items-center gap-1 pb-1">
                {eff.reversals && !row.alwaysUpright ? (
                  <CheckboxField
                    label="逆"
                    checked={Boolean(entry.reversed)}
                    onChange={(checked) => setDrawnInput(idx, { reversed: checked })}
                  />
                ) : null}
                {isFirstRev && rows.length > 1 ? (
                  <ShadcnButton
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => removeDrawnRow(idx)}
                  >
                    删
                  </ShadcnButton>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {isFirstRev ? (
          <ShadcnButton type="button" variant="outline" size="xs" onClick={addDrawnRow}>
            再翻一张
          </ShadcnButton>
        ) : null}
        <ShadcnButton type="button" variant="default" size="xs" onClick={onExecuteDraw}>
          排出
        </ShadcnButton>
      </div>
    </div>
  );
}
