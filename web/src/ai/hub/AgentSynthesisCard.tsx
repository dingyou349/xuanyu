import { BookmarkPlus, Check, Compass, Download, Sparkles, Users, UserPlus, Settings } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
          <Card key={card.id} size="sm" className={styles.synthesisCard} aria-label={card.title}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="inline-flex items-center gap-1.5 text-sm">
                  <Sparkles className="size-4 text-xy-accent" aria-hidden="true" />
                  <span>{card.title}</span>
                </CardTitle>
                <Badge variant={card.isFallback ? "secondary" : "default"} size="xs">
                  {card.isFallback ? "实算综述" : "多维合参"}
                </Badge>
              </div>
              <p className="m-0 text-xs leading-relaxed text-xy-text-secondary">{card.summary}</p>
            </CardHeader>

            <CardContent className="flex flex-col gap-3">
              {card.badges.length > 0 && (
                <div className={styles.badgeStrip} role="group" aria-label="本轮实算术数徽章">
                  {card.badges.map((badge) => {
                    const statusText =
                      badge.status === "computed"
                        ? "已实算"
                        : badge.status === "unverified"
                          ? "待核实"
                          : "尚未成盘";
                    const variant =
                      badge.status === "computed"
                        ? "success"
                        : badge.status === "unverified"
                          ? "warning"
                          : "secondary";

                    return badge.anchor && badge.status === "computed" ? (
                      <Button
                        key={`${badge.key}-${badge.label}`}
                        type="button"
                        variant="outline"
                        size="xs"
                        className="h-auto min-h-7 rounded-full px-2.5 py-1"
                        onClick={() => onFocusAnchor(badge.anchor, badge.kind)}
                      >
                        <Check className="size-3 text-xy-success" aria-hidden="true" />
                        <span>{badge.label}</span>
                        <Badge variant={variant} size="xs">
                          {statusText}
                        </Badge>
                      </Button>
                    ) : (
                      <Badge key={`${badge.key}-${badge.label}`} variant={variant} size="sm">
                        {badge.label} · {statusText}
                      </Badge>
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
                    <div className={styles.synthesisSection}>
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
                <div className="rounded-md border border-xy-hairline bg-xy-surface-sunken px-3 py-2 text-xs text-xy-text-secondary">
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
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
