import { BookmarkPlus, Check, Compass, Download, Settings, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ChartAnchorRef } from "../provenanceContracts";
import type { AgentActionChip, SynthesisCard } from "../agent/types";
import styles from "./agent-hub.module.css";

export interface AgentSynthesisCardProps {
  cards: SynthesisCard[];
  turnMarkdown: string;
  onFocusAnchor: (anchor?: ChartAnchorRef, kind?: string) => void;
  onSaveArchive: () => void;
  onExportSummary: (card: SynthesisCard) => void;
  onActionChip: (chip: AgentActionChip) => void;
}

/**
 * 素笺多维合参印鉴带：
 * 去除重框与多层胶囊堆叠，用细发丝线、朱砂菱印与青/朱双栏竖标收束各术数共识与留意点。
 */
export function AgentSynthesisCard({
  cards,
  onFocusAnchor,
  onSaveArchive,
  onExportSummary,
  onActionChip,
}: AgentSynthesisCardProps) {
  if (!cards.length) return null;

  return (
    <div className="flex flex-col gap-3">
      {cards.map((card, cardIdx) => {
        const hasFocusAction = card.actions.some((a) => a.kind === "focus_chart");
        const hasSaveAction = card.actions.some((a) => a.kind === "save_archive");

        return (
          <section key={card.id} className={styles.synthesisLedger} aria-label={card.title}>
            <div className={styles.synthesisLedgerHead}>
              <h4 className={styles.synthesisLedgerTitle}>
                <span className={styles.synthesisSealMark} aria-hidden="true" />
                <span>{card.title}</span>
              </h4>
              <span className={styles.synthesisMetaTag}>
                {card.isFallback ? "实算综述" : "多维合参"}
              </span>
            </div>

            {card.summary ? <p className={styles.synthesisSummary}>{card.summary}</p> : null}

            {card.badges.length > 0 && (
              <div className={styles.badgeStrip} role="group" aria-label="本轮实算术数徽章">
                {card.badges.map((badge) => {
                  const statusText =
                    badge.status === "computed"
                      ? "已实算"
                      : badge.status === "unverified"
                        ? "待核实"
                        : "尚未成盘";

                  return badge.anchor && badge.status === "computed" ? (
                    <Button
                      key={`${badge.key}-${badge.label}`}
                      unstyled
                      type="button"
                      className={styles.synthesisTechBtn}
                      onClick={() => onFocusAnchor(badge.anchor, badge.kind)}
                    >
                      <Check className="size-3 text-xy-success" aria-hidden="true" />
                      <span>{badge.label}</span>
                      <span className={styles.synthesisTechBtnStatus}>{statusText}</span>
                    </Button>
                  ) : (
                    <span
                      key={`${badge.key}-${badge.label}`}
                      className={styles.synthesisTechBtn}
                    >
                      <span>{badge.label}</span>
                      <span className={styles.synthesisTechBtnStatus}>{statusText}</span>
                    </span>
                  );
                })}
              </div>
            )}

            {(card.consensus.length > 0 || card.divergence.length > 0) && (
              <div className={styles.synthesisColumns}>
                {card.consensus.length > 0 && (
                  <div className={styles.synthesisSection}>
                    <div className={styles.synthesisSectionTitle}>跨体系共识</div>
                    <ul className={styles.synthesisList}>
                      {card.consensus.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {card.divergence.length > 0 && (
                  <div className={`${styles.synthesisSection} ${styles.synthesisSectionCaution}`}>
                    <div className={styles.synthesisSectionTitle}>分歧与留意点</div>
                    <ul className={styles.synthesisList}>
                      {card.divergence.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {card.missing.length > 0 && (
              <div className="text-xs text-xy-text-secondary">
                <strong className="text-xy-text">尚未成盘：</strong>
                {card.missing.join("；")}
              </div>
            )}

            {cardIdx === 0 && (
              <div className={styles.actionRow} role="group" aria-label="研判闭环操作">
                {card.actions.map((chip) => {
                  const ChipIcon =
                    chip.kind === "focus_chart"
                      ? Compass
                      : chip.kind === "save_archive"
                        ? BookmarkPlus
                        : chip.kind === "select_partner"
                          ? Users
                          : chip.kind === "select_self"
                            ? UserPlus
                            : chip.kind === "configure_model"
                              ? Settings
                              : Compass;
                  return (
                    <Button
                      key={chip.id}
                      type="button"
                      variant={chip.kind === "focus_chart" ? "default" : "outline"}
                      size="xs"
                      onClick={() => onActionChip(chip)}
                    >
                      <ChipIcon className="size-3.5" aria-hidden="true" />
                      <span>{chip.label}</span>
                    </Button>
                  );
                })}

                {!hasFocusAction && card.badges.some((b) => b.status === "computed" && b.anchor) && (
                  <Button
                    type="button"
                    variant="default"
                    size="xs"
                    onClick={() => {
                      const first = card.badges.find((b) => b.status === "computed" && b.anchor);
                      if (first) onFocusAnchor(first.anchor, first.kind);
                    }}
                  >
                    <Compass className="size-3.5" aria-hidden="true" />
                    <span>在右侧查看盘面</span>
                  </Button>
                )}

                {!hasSaveAction && (
                  <Button type="button" variant="outline" size="xs" onClick={onSaveArchive}>
                    <BookmarkPlus className="size-3.5" aria-hidden="true" />
                    <span>存入档案</span>
                  </Button>
                )}

                <Button type="button" variant="ghost" size="xs" onClick={() => onExportSummary(card)}>
                  <Download className="size-3.5" aria-hidden="true" />
                  <span>导出摘要</span>
                </Button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
